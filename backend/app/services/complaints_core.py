"""Shared rules for the Worker Complaint Portal: statuses, SLA clocks, tracking codes, the case timeline
and the statistics behind the dashboard and reports."""

from __future__ import annotations

import secrets
import uuid
from collections import Counter, defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy.orm import Session

from app.models import Complaint, ComplaintCategory, ComplaintEvent

STATUSES = (
    "new",
    "in_review",
    "investigating",
    "awaiting_reporter",
    "action_pending",
    "resolved",
    "closed",
    "rejected",
)
OPEN_STATUSES = ("new", "in_review", "investigating", "awaiting_reporter", "action_pending")
DONE_STATUSES = ("resolved", "closed", "rejected")
PRIORITIES = ("low", "medium", "high", "critical")
VISIBILITIES = ("named", "confidential", "anonymous")
OUTCOMES = (
    "substantiated",
    "partially_substantiated",
    "unsubstantiated",
    "no_action_needed",
    "referred",
    "withdrawn",
)
SOURCES = ("web", "qr", "whatsapp", "phone", "in_person", "manual")
ACTION_TYPES = (
    "warning",
    "training",
    "transfer",
    "payment_correction",
    "facility_fix",
    "policy_change",
    "disciplinary",
    "counselling",
    "other",
)
ACCUSED_ROLES = ("coordinator", "supervisor", "foreman", "camp_boss", "driver", "colleague", "company", "other")

# Tracking codes avoid look-alike characters (no 0/O, 1/I/L) because workers copy them by hand.
_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
_PRIORITY_FACTOR = {"critical": 0.25, "high": 0.5, "medium": 1.0, "low": 2.0}


def new_tracking_code() -> str:
    raw = "".join(secrets.choice(_ALPHABET) for _ in range(12))
    return raw


def format_tracking_code(raw: str) -> str:
    return "-".join(raw[i : i + 4] for i in range(0, len(raw), 4))


def normalize_tracking_code(value: str) -> str:
    return "".join(ch for ch in value.upper() if ch.isalnum())


def case_no(seq: int) -> str:
    return f"NC-{seq:05d}"


def utcnow() -> datetime:
    return datetime.now(UTC)


def compute_due(
    category: ComplaintCategory | None, priority: str, start: datetime
) -> tuple[datetime, datetime]:
    """(response due, resolution due). A category's hours are for its default priority; a higher or lower
    priority scales them (critical = a quarter of the time, low = double)."""
    response_hours = category.response_hours if category else 24
    resolve_hours = category.resolve_hours if category else 168
    base = _PRIORITY_FACTOR.get(category.default_priority if category else "medium", 1.0)
    factor = _PRIORITY_FACTOR.get(priority, 1.0) / base
    return (
        start + timedelta(hours=max(2.0, response_hours * factor)),
        start + timedelta(hours=max(12.0, resolve_hours * factor)),
    )


def is_open(c: Complaint) -> bool:
    return c.status in OPEN_STATUSES


def is_overdue(c: Complaint, now: datetime | None = None) -> bool:
    now = now or utcnow()
    return is_open(c) and c.due_at is not None and c.due_at < now


def response_overdue(c: Complaint, now: datetime | None = None) -> bool:
    now = now or utcnow()
    return is_open(c) and c.first_response_at is None and c.response_due_at is not None and c.response_due_at < now


def log_event(
    db: Session,
    complaint: Complaint,
    kind: str,
    *,
    actor_id: uuid.UUID | None = None,
    actor_label: str = "System",
    body: str = "",
    public: bool = False,
    meta: dict[str, Any] | None = None,
) -> ComplaintEvent:
    event = ComplaintEvent(
        complaint_id=complaint.id,
        kind=kind,
        actor_id=actor_id,
        actor_label=actor_label,
        body=body,
        is_public=public,
        meta=meta or {},
    )
    db.add(event)
    complaint.last_activity_at = utcnow()
    return event


# --------------------------------------------------------------------------- statistics


def _hours(a: datetime | None, b: datetime | None) -> float | None:
    if a is None or b is None:
        return None
    return max(0.0, (b - a).total_seconds() / 3600)


def _avg(values: list[float]) -> float | None:
    return round(sum(values) / len(values), 1) if values else None


def compute_stats(
    rows: list[Complaint],
    *,
    now: datetime,
    names: dict[uuid.UUID, str],
    start: date | None,
    end: date | None,
    include_people: bool,
) -> dict[str, Any]:
    open_rows = [c for c in rows if is_open(c)]
    resolved_rows = [c for c in rows if c.resolved_at is not None]
    first_response = [h for c in rows if (h := _hours(c.created_at, c.first_response_at)) is not None]
    resolution = [h for c in resolved_rows if (h := _hours(c.created_at, c.resolved_at)) is not None]
    met = [c for c in resolved_rows if c.due_at is not None and c.resolved_at is not None and c.resolved_at <= c.due_at]
    with_due = [c for c in resolved_rows if c.due_at is not None]
    ratings = [c.satisfaction_rating for c in rows if c.satisfaction_rating]

    totals = {
        "total": len(rows),
        "open": len(open_rows),
        "new": sum(1 for c in rows if c.status == "new"),
        "overdue": sum(1 for c in rows if is_overdue(c, now)),
        "response_overdue": sum(1 for c in rows if response_overdue(c, now)),
        "awaiting_staff": sum(1 for c in open_rows if c.reporter_replied),
        "resolved": sum(1 for c in rows if c.status == "resolved"),
        "closed": sum(1 for c in rows if c.status == "closed"),
        "rejected": sum(1 for c in rows if c.status == "rejected"),
        "escalated": sum(1 for c in open_rows if c.escalation_level > 0),
        "unassigned": sum(1 for c in open_rows if c.assigned_to_id is None),
        "critical_open": sum(1 for c in open_rows if c.priority == "critical"),
        "anonymous": sum(1 for c in rows if c.visibility == "anonymous"),
        "safety_risk": sum(1 for c in rows if c.safety_risk),
        "reopened": sum(1 for c in rows if c.reopen_count > 0),
    }
    done = totals["resolved"] + totals["closed"] + totals["rejected"]
    rates = {
        "avg_first_response_hours": _avg(first_response),
        "avg_resolution_hours": _avg(resolution),
        "sla_met_pct": round(100 * len(met) / len(with_due)) if with_due else None,
        "resolution_rate_pct": round(100 * done / len(rows)) if rows else None,
        "satisfaction_avg": round(sum(ratings) / len(ratings), 2) if ratings else None,
        "satisfaction_count": len(ratings),
    }

    def count(key) -> list[dict[str, Any]]:
        counter = Counter(key(c) for c in rows)
        return [{"key": k, "count": v} for k, v in counter.most_common()]

    by_site: dict[str, dict[str, Any]] = {}
    for c in rows:
        name = c.site_name or "Unspecified"
        row = by_site.setdefault(
            name, {"name": name, "total": 0, "open": 0, "overdue": 0, "critical": 0, "resolved": 0}
        )
        row["total"] += 1
        row["open"] += int(is_open(c))
        row["overdue"] += int(is_overdue(c, now))
        row["critical"] += int(c.priority == "critical")
        row["resolved"] += int(c.status in ("resolved", "closed"))

    by_category: dict[str, dict[str, Any]] = {}
    for c in rows:
        row = by_category.setdefault(c.category, {"key": c.category, "total": 0, "open": 0, "overdue": 0})
        row["total"] += 1
        row["open"] += int(is_open(c))
        row["overdue"] += int(is_overdue(c, now))

    # Daily flow: created vs resolved, over the selected range (default: the last 30 days).
    last = end or now.date()
    first = start or (last - timedelta(days=29))
    if (last - first).days > 120:
        first = last - timedelta(days=120)
    created_by_day = Counter(c.created_at.date() for c in rows)
    resolved_by_day = Counter(c.resolved_at.date() for c in rows if c.resolved_at)
    by_day = []
    day = first
    while day <= last:
        by_day.append({"date": day.isoformat(), "created": created_by_day.get(day, 0), "resolved": resolved_by_day.get(day, 0)})
        day += timedelta(days=1)

    months: dict[str, int] = defaultdict(int)
    for c in rows:
        months[c.created_at.strftime("%Y-%m")] += 1
    weekdays = Counter(c.created_at.weekday() for c in rows)

    aging = {"0-2d": 0, "3-7d": 0, "8-14d": 0, "15-30d": 0, "30d+": 0}
    for c in open_rows:
        days = (now - c.created_at).days
        key = "0-2d" if days <= 2 else "3-7d" if days <= 7 else "8-14d" if days <= 14 else "15-30d" if days <= 30 else "30d+"
        aging[key] += 1

    result: dict[str, Any] = {
        "range": {"from": first.isoformat(), "to": last.isoformat()},
        "totals": totals,
        "rates": rates,
        "by_status": count(lambda c: c.status),
        "by_priority": count(lambda c: c.priority),
        "by_source": count(lambda c: c.source),
        "by_visibility": count(lambda c: c.visibility),
        "by_outcome": [item for item in count(lambda c: c.outcome or "") if item["key"]],
        "by_category": sorted(by_category.values(), key=lambda r: -r["total"]),
        "by_site": sorted(by_site.values(), key=lambda r: -r["total"]),
        "by_day": by_day,
        "by_month": [{"month": m, "count": months[m]} for m in sorted(months)[-12:]],
        "by_weekday": [{"day": d, "count": weekdays.get(d, 0)} for d in range(7)],
        "aging": [{"bucket": k, "count": v} for k, v in aging.items()],
    }
    if include_people:
        people: dict[str, dict[str, Any]] = {}
        for c in rows:
            if not c.accused_name:
                continue
            key = " ".join(c.accused_name.lower().split())
            row = people.setdefault(
                key,
                {"name": c.accused_name.strip(), "role": c.accused_role, "total": 0, "open": 0, "substantiated": 0, "sites": set()},
            )
            row["total"] += 1
            row["open"] += int(is_open(c))
            row["substantiated"] += int(c.outcome in ("substantiated", "partially_substantiated"))
            if c.site_name:
                row["sites"].add(c.site_name)
        result["by_accused"] = sorted(
            ({**v, "sites": sorted(v["sites"])} for v in people.values()), key=lambda r: (-r["total"], r["name"])
        )[:25]
    handlers: dict[str, dict[str, Any]] = {}
    for c in rows:
        if c.assigned_to_id is None:
            continue
        row = handlers.setdefault(
            str(c.assigned_to_id),
            {"id": str(c.assigned_to_id), "name": names.get(c.assigned_to_id, "Former handler"), "open": 0, "resolved": 0, "overdue": 0},
        )
        row["open"] += int(is_open(c))
        row["resolved"] += int(c.status in ("resolved", "closed"))
        row["overdue"] += int(is_overdue(c, now))
    result["by_handler"] = sorted(handlers.values(), key=lambda r: -(r["open"] + r["resolved"]))
    return result
