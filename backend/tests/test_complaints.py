from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace

from app.core.complaints_access import complaints_level, complaints_permissions
from app.services.complaints_core import (
    case_no,
    compute_due,
    compute_stats,
    format_tracking_code,
    is_overdue,
    new_tracking_code,
    normalize_tracking_code,
)


def _category(priority="medium", response=24, resolve=168):
    return SimpleNamespace(default_priority=priority, response_hours=response, resolve_hours=resolve)


def _case(**kw):
    now = datetime(2026, 12, 1, 9, tzinfo=UTC)
    base = dict(
        status="new", priority="medium", category="salary", site_name="Madina", source="web", visibility="named",
        outcome=None, created_at=now, resolved_at=None, first_response_at=None, due_at=now + timedelta(days=30),
        assigned_to_id=None, reporter_replied=False, escalation_level=0, safety_risk=False, reopen_count=0,
        satisfaction_rating=None, accused_name=None, accused_role=None, response_due_at=now + timedelta(days=1),
    )
    base.update(kw)
    return SimpleNamespace(**base)


def test_tracking_codes_are_unambiguous_and_round_trip() -> None:
    raw = new_tracking_code()
    assert len(raw) == 12 and not set(raw) & set("01ILO")
    shown = format_tracking_code(raw)
    assert shown.count("-") == 2
    assert normalize_tracking_code(shown.lower() + " ") == raw
    assert case_no(42) == "NC-00042"


def test_sla_scales_with_priority_against_the_category_default() -> None:
    start = datetime(2026, 12, 1, tzinfo=UTC)
    category = _category("medium", response=24, resolve=168)
    assert compute_due(category, "medium", start) == (start + timedelta(hours=24), start + timedelta(hours=168))
    response, due = compute_due(category, "critical", start)
    assert response == start + timedelta(hours=6) and due == start + timedelta(hours=42)
    _, low_due = compute_due(category, "low", start)
    assert low_due == start + timedelta(hours=336)
    # a category that is already high priority is not shortened again for a high-priority case
    high = _category("high", response=24, resolve=120)
    assert compute_due(high, "high", start)[1] == start + timedelta(hours=120)


def test_overdue_only_counts_open_cases() -> None:
    now = datetime(2026, 12, 10, tzinfo=UTC)
    assert is_overdue(_case(due_at=now - timedelta(hours=1)), now)
    assert not is_overdue(_case(status="resolved", due_at=now - timedelta(hours=1)), now)
    assert not is_overdue(_case(due_at=now + timedelta(hours=1)), now)


def test_stats_summarise_cases_and_repeat_names() -> None:
    now = datetime(2026, 12, 10, 12, tzinfo=UTC)
    rows = [
        _case(accused_name="Rahim", status="in_review", priority="high"),
        _case(accused_name=" rahim ", status="new", due_at=now - timedelta(days=1)),
        _case(
            status="resolved", outcome="substantiated", resolved_at=datetime(2026, 12, 2, 9, tzinfo=UTC),
            first_response_at=datetime(2026, 12, 1, 12, tzinfo=UTC), satisfaction_rating=5,
        ),
        _case(visibility="anonymous", status="closed", resolved_at=datetime(2026, 12, 8, tzinfo=UTC)),
    ]
    stats = compute_stats(rows, now=now, names={}, start=date(2026, 12, 1), end=date(2026, 12, 10), include_people=True)
    assert stats["totals"]["total"] == 4 and stats["totals"]["open"] == 2
    assert stats["totals"]["overdue"] == 1 and stats["totals"]["anonymous"] == 1
    assert stats["rates"]["avg_first_response_hours"] == 3.0
    assert stats["rates"]["satisfaction_avg"] == 5.0
    assert stats["by_accused"][0]["name"] == "Rahim" and stats["by_accused"][0]["total"] == 2
    assert len(stats["by_day"]) == 10


def test_complaint_levels_come_from_permissions() -> None:
    def user(*codes: str):
        return SimpleNamespace(roles=[SimpleNamespace(name="x", permissions=[SimpleNamespace(code=c) for c in codes])])

    assert complaints_level(user("complaints.view")) == "complaints_viewer"
    assert complaints_level(user("complaints.view", "complaints.manage")) == "complaints_handler"
    assert complaints_level(user("complaints.view", "complaints.manage", "complaints.admin")) == "complaints_admin"
    assert complaints_level(user("complaints.super", "complaints.admin")) == "complaints_super_admin"
    assert complaints_level(user("muqeem.view")) is None
    assert complaints_permissions(user("cms.view", "complaints.view")) == {"complaints.view"}
