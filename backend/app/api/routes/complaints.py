"""Staff side of the Worker Complaint Portal (complaints.novarisesa.com/staff).

Who sees what:
* Viewer  - reads cases; never sees who the worker is.
* Handler - works cases (reply, assign to self, status, corrective actions); sees the worker's identity
            unless the worker asked for confidentiality.
* Admin   - everything, including restricted (sensitive) cases, confidential identities, reports, sites,
            categories, archive/delete and assigning anyone.
Restricted cases (harassment, discrimination, bribery, ...) are invisible to everyone except admins and the
handler a case is assigned to.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session

from app.api.routes.complaints_public import ComplaintSubmit, read_evidence
from app.core.complaints_access import (
    LEVEL_LABELS,
    complaints_level,
    complaints_permissions,
    require_complaints,
)
from app.core.database import get_db
from app.models import (
    Complaint,
    ComplaintAction,
    ComplaintCategory,
    ComplaintEvent,
    ComplaintFile,
    ComplaintSite,
    Role,
    User,
)
from app.services.complaints_core import (
    ACTION_TYPES,
    DONE_STATUSES,
    OPEN_STATUSES,
    OUTCOMES,
    PRIORITIES,
    SOURCES,
    STATUSES,
    case_no,
    compute_due,
    compute_stats,
    is_overdue,
    log_event,
    new_tracking_code,
    response_overdue,
    utcnow,
)

router = APIRouter(prefix="/complaints")
DBSession = Annotated[Session, Depends(get_db)]
Viewer = Annotated[User, Depends(require_complaints("complaints.view"))]
Handler = Annotated[User, Depends(require_complaints("complaints.manage"))]
Admin = Annotated[User, Depends(require_complaints("complaints.admin"))]

PRIORITY_RANK = {name: index for index, name in enumerate(PRIORITIES)}


# ------------------------------------------------------------------ visibility rules


def _is_admin(user: User) -> bool:
    return "complaints.admin" in complaints_permissions(user)


def _is_handler(user: User) -> bool:
    return "complaints.manage" in complaints_permissions(user)


def _visible_clause(user: User):
    """SQL filter: what this person may see at all."""
    if _is_admin(user):
        return True
    return or_(Complaint.restricted.is_(False), Complaint.assigned_to_id == user.id)


def _can_see(user: User, c: Complaint) -> bool:
    return _is_admin(user) or not c.restricted or c.assigned_to_id == user.id


def _identity_allowed(user: User, c: Complaint) -> bool:
    if c.visibility == "anonymous":
        return False
    if _is_admin(user):
        return True
    return c.visibility == "named" and _is_handler(user)


def _load_case(db: Session, user: User, case_id: uuid.UUID, *, for_update: bool = False) -> Complaint:
    c = db.get(Complaint, case_id, with_for_update=for_update)
    if c is None or not _can_see(user, c):
        # Restricted cases look exactly like missing ones to people who may not see them.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Complaint not found")
    return c


def _names(db: Session, ids: set[uuid.UUID | None]) -> dict[uuid.UUID, str]:
    wanted = {i for i in ids if i}
    if not wanted:
        return {}
    return {u.id: u.full_name for u in db.scalars(select(User).where(User.id.in_(wanted)))}


def _reporter_label(user: User, c: Complaint) -> str:
    if c.visibility == "anonymous":
        return "Anonymous worker"
    if _identity_allowed(user, c):
        return c.reporter_name or "Worker"
    return "Identity protected"


# ------------------------------------------------------------------ serializers


def _row(user: User, c: Complaint, names: dict[uuid.UUID, str], now: datetime) -> dict[str, Any]:
    return {
        "id": str(c.id),
        "case_no": case_no(c.seq),
        "status": c.status,
        "priority": c.priority,
        "category": c.category,
        "site_id": str(c.site_id) if c.site_id else None,
        "site_name": c.site_name,
        "subject": c.subject,
        "snippet": (c.description or "")[:160],
        "accused_name": c.accused_name,
        "accused_role": c.accused_role,
        "visibility": c.visibility,
        "reporter": _reporter_label(user, c),
        "restricted": c.restricted,
        "source": c.source,
        "tags": list(c.tags or []),
        "assigned_to": {"id": str(c.assigned_to_id), "name": names.get(c.assigned_to_id, "Unknown")} if c.assigned_to_id else None,
        "created_at": c.created_at.isoformat(),
        "last_activity_at": c.last_activity_at.isoformat(),
        "due_at": c.due_at.isoformat() if c.due_at else None,
        "response_due_at": c.response_due_at.isoformat() if c.response_due_at else None,
        "first_response_at": c.first_response_at.isoformat() if c.first_response_at else None,
        "resolved_at": c.resolved_at.isoformat() if c.resolved_at else None,
        "overdue": is_overdue(c, now),
        "response_overdue": response_overdue(c, now),
        "reporter_replied": c.reporter_replied and c.status in OPEN_STATUSES,
        "escalation_level": c.escalation_level,
        "safety_risk": c.safety_risk,
        "is_ongoing": c.is_ongoing,
        "has_evidence": c.has_evidence,
        "reopen_count": c.reopen_count,
        "satisfaction_rating": c.satisfaction_rating,
        "outcome": c.outcome,
        "archived": c.archived_at is not None,
    }


def _event(e: ComplaintEvent) -> dict[str, Any]:
    return {
        "id": str(e.id),
        "kind": e.kind,
        "actor": e.actor_label,
        "body": e.body,
        "public": e.is_public,
        "meta": e.meta or {},
        "at": e.created_at.isoformat(),
    }


def _action(a: ComplaintAction, names: dict[uuid.UUID, str], today: date) -> dict[str, Any]:
    return {
        "id": str(a.id),
        "complaint_id": str(a.complaint_id),
        "title": a.title,
        "description": a.description,
        "type": a.action_type,
        "owner": {"id": str(a.owner_id), "name": names.get(a.owner_id, "Unknown")} if a.owner_id else None,
        "due_date": a.due_date.isoformat() if a.due_date else None,
        "status": a.status,
        "overdue": bool(a.due_date and a.due_date < today and a.status in ("open", "in_progress")),
        "completed_at": a.completed_at.isoformat() if a.completed_at else None,
        "created_at": a.created_at.isoformat(),
    }


def _detail(db: Session, user: User, c: Complaint) -> dict[str, Any]:
    now = utcnow()
    events = list(db.scalars(select(ComplaintEvent).where(ComplaintEvent.complaint_id == c.id).order_by(ComplaintEvent.created_at)))
    actions = list(db.scalars(select(ComplaintAction).where(ComplaintAction.complaint_id == c.id).order_by(ComplaintAction.created_at)))
    files = db.execute(
        select(ComplaintFile.id, ComplaintFile.filename, ComplaintFile.mime, ComplaintFile.size, ComplaintFile.uploaded_by, ComplaintFile.created_at)
        .where(ComplaintFile.complaint_id == c.id)
        .order_by(ComplaintFile.created_at)
    ).all()
    names = _names(db, {c.assigned_to_id, *(a.owner_id for a in actions)})
    identity = None
    allowed = _identity_allowed(user, c)
    if allowed:
        identity = {
            "name": c.reporter_name,
            "employee_id": c.employee_id,
            "phone": c.phone,
            "nationality": c.nationality,
            "job_title": c.job_title,
        }
        if c.visibility == "confidential":
            _log_identity_view(db, c, user)
    related = _related(db, user, c, names)
    detail = _row(user, c, names, now)
    detail.update(
        {
            "description": c.description,
            "witnesses": c.witnesses,
            "desired_outcome": c.desired_outcome,
            "incident_date": c.incident_date.isoformat() if c.incident_date else None,
            "incident_location": c.incident_location,
            "language": c.language,
            "identity": identity,
            "identity_allowed": allowed,
            "identity_note": None
            if allowed
            else ("The worker chose to stay anonymous." if c.visibility == "anonymous" else "Only a complaints admin can see who this worker is."),
            "reporter_summary": c.reporter_summary,
            "resolution_summary": c.resolution_summary,
            "satisfaction_comment": c.satisfaction_comment,
            "closed_at": c.closed_at.isoformat() if c.closed_at else None,
            "escalated_at": c.escalated_at.isoformat() if c.escalated_at else None,
            "duplicate_of": case_no(db.get(Complaint, c.duplicate_of_id).seq) if c.duplicate_of_id and db.get(Complaint, c.duplicate_of_id) else None,
            "events": [_event(e) for e in events],
            "actions": [_action(a, names, now.date()) for a in actions],
            "files": [
                {"id": str(f.id), "filename": f.filename, "mime": f.mime, "size": f.size, "by": f.uploaded_by, "at": f.created_at.isoformat()}
                for f in files
            ],
            "related": related,
            "can": {
                "manage": _is_handler(user),
                "admin": _is_admin(user),
                "see_identity": allowed,
            },
        }
    )
    db.commit()
    return detail


def _log_identity_view(db: Session, c: Complaint, user: User) -> None:
    """Every look at a confidential worker's identity leaves a trace (at most one per person per hour)."""
    recent = db.scalar(
        select(func.count())
        .select_from(ComplaintEvent)
        .where(
            ComplaintEvent.complaint_id == c.id,
            ComplaintEvent.kind == "identity_viewed",
            ComplaintEvent.actor_id == user.id,
            ComplaintEvent.created_at > utcnow() - timedelta(hours=1),
        )
    )
    if not recent:
        db.add(
            ComplaintEvent(
                complaint_id=c.id, kind="identity_viewed", actor_id=user.id, actor_label=user.full_name,
                body="Viewed the worker's identity", is_public=False, meta={},
            )
        )


def _related(db: Session, user: User, c: Complaint, names: dict[uuid.UUID, str]) -> list[dict[str, Any]]:
    conditions = []
    if c.accused_name:
        conditions.append(func.lower(Complaint.accused_name) == " ".join(c.accused_name.lower().split()))
    if c.site_name:
        conditions.append(
            and_(
                Complaint.site_name == c.site_name,
                Complaint.category == c.category,
                Complaint.created_at > c.created_at - timedelta(days=45),
            )
        )
    if not conditions:
        return []
    rows = db.scalars(
        select(Complaint)
        .where(Complaint.id != c.id, or_(*conditions), _visible_clause(user), Complaint.archived_at.is_(None))
        .order_by(Complaint.created_at.desc())
        .limit(8)
    ).all()
    now = utcnow()
    return [
        {
            "id": str(r.id),
            "case_no": case_no(r.seq),
            "subject": r.subject or (r.description or "")[:80],
            "status": r.status,
            "site_name": r.site_name,
            "accused_name": r.accused_name,
            "same_person": bool(c.accused_name and r.accused_name and r.accused_name.lower().split() == c.accused_name.lower().split()),
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


# ------------------------------------------------------------------ access / people


@router.get("/access")
def my_access(user: Viewer) -> dict[str, Any]:
    level = complaints_level(user)
    return {"level": level, "label": LEVEL_LABELS.get(level or "", ""), "permissions": sorted(complaints_permissions(user))}


@router.get("/people")
def people(db: DBSession, user: Viewer) -> list[dict[str, Any]]:
    """Everyone who can handle complaints (for the assign menu)."""
    from sqlalchemy.orm import selectinload

    users = db.scalars(
        select(User).options(selectinload(User.roles).selectinload(Role.permissions)).where(User.is_active.is_(True), User.deleted_at.is_(None))
    )
    out = []
    for u in users:
        perms = complaints_permissions(u)
        if "complaints.manage" in perms:
            out.append({"id": str(u.id), "name": u.full_name, "email": u.email, "level": LEVEL_LABELS.get(complaints_level(u) or "", "")})
    out.sort(key=lambda r: r["name"].lower())
    return out


@router.get("/notifications")
def notifications(db: DBSession, user: Viewer) -> dict[str, Any]:
    now = utcnow()
    base = [Complaint.archived_at.is_(None), Complaint.status.in_(OPEN_STATUSES), _visible_clause(user)]

    def n(*extra) -> int:
        return db.scalar(select(func.count()).select_from(Complaint).where(*base, *extra)) or 0

    return {
        "new_unassigned": n(Complaint.status == "new", Complaint.assigned_to_id.is_(None)),
        "overdue": n(Complaint.due_at < now),
        "worker_replied": n(Complaint.reporter_replied.is_(True)),
        "mine": n(Complaint.assigned_to_id == user.id),
        "escalated": n(Complaint.escalation_level > 0),
        "critical": n(Complaint.priority == "critical"),
    }


# ------------------------------------------------------------------ list / stats


def _split(value: str | None) -> list[str]:
    return [v for v in (value or "").split(",") if v]


@router.get("")
def list_cases(
    db: DBSession,
    user: Viewer,
    q: str | None = Query(default=None, max_length=120),
    status_in: str | None = Query(default=None, alias="status"),
    priority: str | None = None,
    category: str | None = None,
    site: str | None = Query(default=None, max_length=160),
    assigned: str | None = Query(default=None, max_length=40),  # me | unassigned | <user id>
    view: str | None = Query(default=None, max_length=24),  # open | overdue | escalated | replied | done | archived | all
    source: str | None = None,
    visibility: str | None = None,
    accused: str | None = Query(default=None, max_length=160),
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    sort: Literal["created_at", "priority", "due_at", "last_activity_at"] = "last_activity_at",
    order: Literal["asc", "desc"] = "desc",
    limit: int = Query(default=50, ge=1, le=2000),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    now = utcnow()
    where = [_visible_clause(user)]
    if view == "archived":
        where.append(Complaint.archived_at.is_not(None))
    else:
        where.append(Complaint.archived_at.is_(None))
    if view == "open":
        where.append(Complaint.status.in_(OPEN_STATUSES))
    elif view == "done":
        where.append(Complaint.status.in_(DONE_STATUSES))
    elif view == "overdue":
        where += [Complaint.status.in_(OPEN_STATUSES), Complaint.due_at < now]
    elif view == "escalated":
        where += [Complaint.status.in_(OPEN_STATUSES), Complaint.escalation_level > 0]
    elif view == "replied":
        where += [Complaint.status.in_(OPEN_STATUSES), Complaint.reporter_replied.is_(True)]
    elif view == "unassigned":
        where += [Complaint.status.in_(OPEN_STATUSES), Complaint.assigned_to_id.is_(None)]
    if statuses := _split(status_in):
        where.append(Complaint.status.in_(statuses))
    if priority:
        where.append(Complaint.priority.in_(_split(priority)))
    if category:
        where.append(Complaint.category.in_(_split(category)))
    if site:
        where.append(Complaint.site_name == site)
    if source:
        where.append(Complaint.source == source)
    if visibility:
        where.append(Complaint.visibility == visibility)
    if accused:
        where.append(func.lower(Complaint.accused_name) == " ".join(accused.lower().split()))
    if assigned == "me":
        where.append(Complaint.assigned_to_id == user.id)
    elif assigned == "unassigned":
        where.append(Complaint.assigned_to_id.is_(None))
    elif assigned:
        try:
            where.append(Complaint.assigned_to_id == uuid.UUID(assigned))
        except ValueError:
            pass
    if date_from:
        where.append(Complaint.created_at >= datetime.combine(date_from, datetime.min.time(), UTC))
    if date_to:
        where.append(Complaint.created_at < datetime.combine(date_to + timedelta(days=1), datetime.min.time(), UTC))
    if q:
        term = q.strip()
        like = f"%{term}%"
        clauses = [
            Complaint.subject.ilike(like),
            Complaint.description.ilike(like),
            Complaint.accused_name.ilike(like),
            Complaint.site_name.ilike(like),
        ]
        digits = "".join(ch for ch in term if ch.isdigit())
        if term.upper().startswith("NC") and digits:
            clauses.append(Complaint.seq == int(digits))
        if _is_admin(user):  # searching by name would otherwise leak identities to people who must not see them
            clauses += [Complaint.reporter_name.ilike(like), Complaint.employee_id.ilike(like), Complaint.phone.ilike(like)]
        where.append(or_(*clauses))

    total = db.scalar(select(func.count()).select_from(Complaint).where(*where)) or 0
    if sort == "priority":
        rank = case(PRIORITY_RANK, value=Complaint.priority, else_=0)
        order_by = [rank.desc() if order == "desc" else rank.asc(), Complaint.created_at.desc()]
    else:
        column = getattr(Complaint, sort)
        order_by = [column.desc().nulls_last() if order == "desc" else column.asc().nulls_last()]
    rows = list(db.scalars(select(Complaint).where(*where).order_by(*order_by).offset(offset).limit(limit)))
    names = _names(db, {c.assigned_to_id for c in rows})
    return {"total": total, "items": [_row(user, c, names, now) for c in rows]}


@router.get("/stats")
def stats(
    db: DBSession,
    user: Viewer,
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    site: str | None = Query(default=None, max_length=160),
    category: str | None = None,
) -> dict[str, Any]:
    now = utcnow()
    where = [_visible_clause(user), Complaint.archived_at.is_(None)]
    if date_from:
        where.append(Complaint.created_at >= datetime.combine(date_from, datetime.min.time(), UTC))
    if date_to:
        where.append(Complaint.created_at < datetime.combine(date_to + timedelta(days=1), datetime.min.time(), UTC))
    if site:
        where.append(Complaint.site_name == site)
    if category:
        where.append(Complaint.category == category)
    rows = list(db.scalars(select(Complaint).where(*where)))
    names = _names(db, {c.assigned_to_id for c in rows})
    return compute_stats(rows, now=now, names=names, start=date_from, end=date_to, include_people=_is_handler(user))


@router.get("/insights/people")
def accused_people(db: DBSession, user: Handler) -> list[dict[str, Any]]:
    """Everyone named in complaints, with how many cases they appear in (repeat-subject radar)."""
    rows = list(db.scalars(select(Complaint).where(_visible_clause(user), Complaint.accused_name.is_not(None), Complaint.archived_at.is_(None))))
    return compute_stats(rows, now=utcnow(), names={}, start=None, end=None, include_people=True).get("by_accused", [])


# ------------------------------------------------------------------ create / edit


class CaseCreate(ComplaintSubmit):
    source: str = "manual"
    priority: str | None = None
    assigned_to_id: uuid.UUID | None = None

    @field_validator("source")
    @classmethod
    def _source(cls, value: str) -> str:
        return value if value in SOURCES else "manual"

    @field_validator("priority")
    @classmethod
    def _priority(cls, value: str | None) -> str | None:
        if value is not None and value not in PRIORITIES:
            raise ValueError("Unknown priority")
        return value


@router.post("", status_code=status.HTTP_201_CREATED)
def create_case(payload: CaseCreate, db: DBSession, user: Handler) -> dict[str, Any]:
    """A handler records a complaint received by phone, WhatsApp or in person."""
    named = payload.visibility != "anonymous"
    name = " ".join((payload.reporter_name or "").split())
    if named and len(name) < 2:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Enter the worker's name, or mark the complaint anonymous")
    site = db.scalar(select(ComplaintSite).where(ComplaintSite.code == payload.site_code)) if payload.site_code else None
    category = db.scalar(select(ComplaintCategory).where(ComplaintCategory.key == payload.category)) or db.scalar(
        select(ComplaintCategory).where(ComplaintCategory.key == "other")
    )
    priority = payload.priority or (category.default_priority if category else "medium")
    if payload.safety_risk:
        priority = "critical"
    now = utcnow()
    response_due, due = compute_due(category, priority, now)
    assignee = None
    if payload.assigned_to_id:
        assignee = db.get(User, payload.assigned_to_id)
        if assignee is None or "complaints.manage" not in complaints_permissions(assignee):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That person cannot handle complaints")
    complaint = Complaint(
        tracking_code=new_tracking_code(),
        visibility=payload.visibility,
        reporter_name=name if named else None,
        employee_id=(payload.employee_id or None) if named else None,
        phone=(payload.phone or None) if named else None,
        nationality=(payload.nationality or None) if named else None,
        job_title=(payload.job_title or None) if named else None,
        language=payload.language,
        site_id=site.id if site else None,
        site_name=site.name if site else (payload.site_other or ""),
        category=category.key if category else "other",
        subject=payload.subject or "",
        description=payload.description.strip(),
        accused_name=payload.accused_name or None,
        accused_role=payload.accused_role,
        incident_date=payload.incident_date,
        incident_location=payload.incident_location,
        witnesses=payload.witnesses,
        desired_outcome=payload.desired_outcome,
        is_ongoing=payload.is_ongoing,
        safety_risk=payload.safety_risk,
        priority=priority,
        status="new",
        restricted=bool(category and category.is_sensitive),
        source=payload.source,
        tags=[t for t, on in (("ongoing", payload.is_ongoing), ("safety-risk", payload.safety_risk), ("anonymous", not named)) if on],
        response_due_at=response_due,
        due_at=due,
        assigned_to_id=assignee.id if assignee else None,
        created_by_id=user.id,
    )
    db.add(complaint)
    db.flush()
    log_event(db, complaint, "created", actor_id=user.id, actor_label=user.full_name, body=f"Recorded by staff ({payload.source})", public=True, meta={"source": payload.source})
    if assignee:
        log_event(db, complaint, "assigned", actor_id=user.id, actor_label=user.full_name, body=f"Assigned to {assignee.full_name}", meta={"to": str(assignee.id)})
    db.commit()
    return _detail(db, user, complaint)


class CaseUpdate(BaseModel):
    subject: str | None = Field(default=None, max_length=200)
    category: str | None = Field(default=None, max_length=40)
    site_code: str | None = Field(default=None, max_length=32)
    site_other: str | None = Field(default=None, max_length=160)
    priority: str | None = None
    accused_name: str | None = Field(default=None, max_length=160)
    accused_role: str | None = Field(default=None, max_length=40)
    incident_date: date | None = None
    incident_location: str | None = Field(default=None, max_length=200)
    tags: list[str] | None = None
    restricted: bool | None = None
    visibility: str | None = None


@router.get("/{case_id}")
def get_case(case_id: uuid.UUID, db: DBSession, user: Viewer) -> dict[str, Any]:
    return _detail(db, user, _load_case(db, user, case_id))


@router.patch("/{case_id}")
def update_case(case_id: uuid.UUID, payload: CaseUpdate, db: DBSession, user: Handler) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    changes: list[str] = []
    data = payload.model_dump(exclude_unset=True)
    if "priority" in data and data["priority"] and data["priority"] != c.priority:
        if data["priority"] not in PRIORITIES:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown priority")
        category = db.scalar(select(ComplaintCategory).where(ComplaintCategory.key == c.category))
        old = c.priority
        c.priority = data["priority"]
        if c.status in OPEN_STATUSES:
            c.response_due_at, c.due_at = (
                (c.response_due_at if c.first_response_at else compute_due(category, c.priority, c.created_at)[0]),
                compute_due(category, c.priority, c.created_at)[1],
            )
        log_event(db, c, "priority", actor_id=user.id, actor_label=user.full_name, body=f"Priority {old} -> {c.priority}", meta={"from": old, "to": c.priority})
    if data.get("category") and data["category"] != c.category:
        category = db.scalar(select(ComplaintCategory).where(ComplaintCategory.key == data["category"]))
        if category is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown category")
        changes.append(f"category {c.category} -> {category.key}")
        c.category = category.key
        if category.is_sensitive and not c.restricted:
            c.restricted = True
    if "site_code" in data and data["site_code"]:
        site = db.scalar(select(ComplaintSite).where(ComplaintSite.code == data["site_code"]))
        if site is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown site")
        if site.name != c.site_name:
            changes.append(f"site {c.site_name or '-'} -> {site.name}")
        c.site_id, c.site_name = site.id, site.name
    elif data.get("site_other"):
        c.site_id, c.site_name = None, data["site_other"].strip()
    for field in ("subject", "accused_name", "accused_role", "incident_date", "incident_location"):
        if field in data and data[field] != getattr(c, field):
            changes.append(field.replace("_", " "))
            setattr(c, field, data[field] or None)
    if data.get("tags") is not None:
        c.tags = sorted({t.strip().lower()[:30] for t in data["tags"] if t.strip()})[:12]
    if "restricted" in data and data["restricted"] is not None and data["restricted"] != c.restricted:
        if not _is_admin(user):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a complaints admin can change who may see this case")
        c.restricted = data["restricted"]
        changes.append("restricted" if c.restricted else "unrestricted")
    if data.get("visibility") and data["visibility"] != c.visibility:
        if not _is_admin(user):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a complaints admin can change identity protection")
        if data["visibility"] not in ("named", "confidential") or c.visibility == "anonymous":
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Cannot change that")
        c.visibility = data["visibility"]
        changes.append(f"identity protection: {c.visibility}")
    if changes:
        log_event(db, c, "edit", actor_id=user.id, actor_label=user.full_name, body="Edited " + ", ".join(changes))
    db.commit()
    return _detail(db, user, c)


# ------------------------------------------------------------------ workflow


class StatusChange(BaseModel):
    status: str
    public_note: str | None = Field(default=None, max_length=3000)  # shown to the worker
    internal_note: str | None = Field(default=None, max_length=4000)
    outcome: str | None = None
    resolution_summary: str | None = Field(default=None, max_length=6000)  # internal write-up
    reporter_summary: str | None = Field(default=None, max_length=3000)  # what the worker is told


def apply_status(db: Session, c: Complaint, user: User, payload: StatusChange) -> None:
    new = payload.status
    if new not in STATUSES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown status")
    if new == c.status and not (payload.public_note or payload.internal_note):
        return
    now = utcnow()
    if new in ("resolved", "closed") and c.status not in ("resolved", "closed"):
        outcome = payload.outcome or c.outcome
        if outcome not in OUTCOMES:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose the outcome before resolving or closing")
        c.outcome = outcome
    if payload.outcome in OUTCOMES:
        c.outcome = payload.outcome
    if payload.resolution_summary is not None:
        c.resolution_summary = payload.resolution_summary.strip() or None
    if payload.reporter_summary is not None:
        c.reporter_summary = payload.reporter_summary.strip() or None
    old = c.status
    reopening = old in DONE_STATUSES and new in OPEN_STATUSES
    c.status = new
    if reopening:
        c.reopen_count += 1
        c.resolved_at = None
        c.closed_at = None
    if new in ("resolved", "closed", "rejected"):
        c.resolved_at = c.resolved_at or now
        if new in ("closed", "rejected"):
            c.closed_at = now
    if c.first_response_at is None:
        c.first_response_at = now
    c.reporter_replied = False
    if new == "awaiting_reporter" and not payload.public_note:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Write the question the worker should answer")
    if old != new or payload.public_note:
        log_event(
            db, c, "status", actor_id=user.id, actor_label=user.full_name,
            body=(payload.public_note or "").strip(), public=True, meta={"status": new, "from": old},
        )
    if payload.internal_note and payload.internal_note.strip():
        log_event(db, c, "note", actor_id=user.id, actor_label=user.full_name, body=payload.internal_note.strip())


@router.post("/{case_id}/status")
def change_status(case_id: uuid.UUID, payload: StatusChange, db: DBSession, user: Handler) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    apply_status(db, c, user, payload)
    db.commit()
    return _detail(db, user, c)


class Assign(BaseModel):
    user_id: uuid.UUID | None = None
    note: str | None = Field(default=None, max_length=1000)


@router.post("/{case_id}/assign")
def assign_case(case_id: uuid.UUID, payload: Assign, db: DBSession, user: Handler) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    target = None
    if payload.user_id:
        target = db.get(User, payload.user_id)
        if target is None or not target.is_active or "complaints.manage" not in complaints_permissions(target):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That person cannot handle complaints")
    if not _is_admin(user):
        if target is None and c.assigned_to_id != user.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Only an admin can unassign someone else's case")
        if target is not None and target.id != user.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You can take a case yourself; only an admin assigns it to others")
        if target is not None and c.assigned_to_id not in (None, user.id):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "This case is already assigned to someone else")
    c.assigned_to_id = target.id if target else None
    if target and c.status == "new":
        c.status = "in_review"
        if c.first_response_at is None:
            c.first_response_at = utcnow()
        log_event(db, c, "status", actor_id=user.id, actor_label=user.full_name, public=True, meta={"status": "in_review", "from": "new"})
    log_event(
        db, c, "assigned", actor_id=user.id, actor_label=user.full_name,
        body=(f"Assigned to {target.full_name}" if target else "Unassigned") + (f" - {payload.note.strip()}" if payload.note else ""),
        meta={"to": str(target.id) if target else None},
    )
    db.commit()
    return _detail(db, user, c)


class Message(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    to_worker: bool = False


@router.post("/{case_id}/messages")
def add_message(case_id: uuid.UUID, payload: Message, db: DBSession, user: Handler) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    if payload.to_worker:
        log_event(db, c, "message_out", actor_id=user.id, actor_label=user.full_name, body=payload.body.strip(), public=True)
        c.reporter_replied = False
        if c.first_response_at is None:
            c.first_response_at = utcnow()
    else:
        log_event(db, c, "note", actor_id=user.id, actor_label=user.full_name, body=payload.body.strip())
    db.commit()
    return _detail(db, user, c)


class Escalate(BaseModel):
    reason: str = Field(min_length=3, max_length=2000)


@router.post("/{case_id}/escalate")
def escalate(case_id: uuid.UUID, payload: Escalate, db: DBSession, user: Handler) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    if c.status not in OPEN_STATUSES:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only open cases can be escalated")
    if c.escalation_level >= 3:
        raise HTTPException(status.HTTP_409_CONFLICT, "Already at the highest escalation level")
    c.escalation_level += 1
    c.escalated_at = utcnow()
    if PRIORITY_RANK[c.priority] < PRIORITY_RANK["high"]:
        c.priority = "high"
    log_event(
        db, c, "escalation", actor_id=user.id, actor_label=user.full_name,
        body=payload.reason.strip(), meta={"level": c.escalation_level},
    )
    db.commit()
    return _detail(db, user, c)


class DuplicateMark(BaseModel):
    duplicate_of: str = Field(max_length=20)  # a case number, NC-00012


@router.post("/{case_id}/duplicate")
def mark_duplicate(case_id: uuid.UUID, payload: DuplicateMark, db: DBSession, user: Handler) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    digits = "".join(ch for ch in payload.duplicate_of if ch.isdigit())
    original = db.scalar(select(Complaint).where(Complaint.seq == int(digits))) if digits else None
    if original is None or original.id == c.id or not _can_see(user, original):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Original case not found")
    c.duplicate_of_id = original.id
    apply_status(
        db, c, user,
        StatusChange(status="closed", outcome="no_action_needed", reporter_summary="This matches another complaint that is already being handled.",
                     internal_note=f"Marked as a duplicate of {case_no(original.seq)}"),
    )
    log_event(db, original, "note", actor_id=user.id, actor_label=user.full_name, body=f"{case_no(c.seq)} was merged into this case as a duplicate")
    db.commit()
    return _detail(db, user, c)


@router.post("/{case_id}/archive")
def archive_case(case_id: uuid.UUID, db: DBSession, user: Admin) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    c.archived_at = utcnow()
    log_event(db, c, "archive", actor_id=user.id, actor_label=user.full_name, body="Archived")
    db.commit()
    return {"ok": True}


@router.post("/{case_id}/restore")
def restore_case(case_id: uuid.UUID, db: DBSession, user: Admin) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    c.archived_at = None
    log_event(db, c, "archive", actor_id=user.id, actor_label=user.full_name, body="Restored from the archive")
    db.commit()
    return {"ok": True}


@router.delete("/{case_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_case(case_id: uuid.UUID, db: DBSession, user: Admin) -> None:
    if "complaints.super" not in complaints_permissions(user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a Super Admin can erase a case for good")
    c = _load_case(db, user, case_id)
    if c.archived_at is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Archive the case first")
    db.delete(c)
    db.commit()


class Bulk(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=200)
    action: Literal["assign", "status", "priority", "archive", "restore"]
    value: str | None = Field(default=None, max_length=60)


@router.post("/bulk")
def bulk(payload: Bulk, db: DBSession, user: Handler) -> dict[str, Any]:
    changed = 0
    for case_id in payload.ids:
        c = db.get(Complaint, case_id)
        if c is None or not _can_see(user, c):
            continue
        if payload.action == "assign":
            if not _is_admin(user) and payload.value not in (str(user.id), None, ""):
                raise HTTPException(status.HTTP_403_FORBIDDEN, "Only an admin assigns cases to others")
            if payload.value:
                target = db.get(User, uuid.UUID(payload.value))
                if target is None or "complaints.manage" not in complaints_permissions(target):
                    raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "That person cannot handle complaints")
                c.assigned_to_id = target.id
                label = f"Assigned to {target.full_name}"
                if c.status == "new":
                    c.status = "in_review"
                    c.first_response_at = c.first_response_at or utcnow()
            else:
                c.assigned_to_id, label = None, "Unassigned"
            log_event(db, c, "assigned", actor_id=user.id, actor_label=user.full_name, body=label)
        elif payload.action == "status":
            if payload.value in ("resolved", "closed"):
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Resolve or close cases one by one so each gets an outcome")
            apply_status(db, c, user, StatusChange(status=payload.value or ""))
        elif payload.action == "priority":
            if payload.value not in PRIORITIES:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown priority")
            old, c.priority = c.priority, payload.value
            log_event(db, c, "priority", actor_id=user.id, actor_label=user.full_name, body=f"Priority {old} -> {c.priority}")
        elif payload.action in ("archive", "restore"):
            if not _is_admin(user):
                raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a complaints admin can archive")
            c.archived_at = utcnow() if payload.action == "archive" else None
            log_event(db, c, "archive", actor_id=user.id, actor_label=user.full_name, body="Archived" if payload.action == "archive" else "Restored")
        changed += 1
    db.commit()
    return {"changed": changed}


# ------------------------------------------------------------------ corrective actions


class ActionIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=3000)
    type: str = "other"
    owner_id: uuid.UUID | None = None
    due_date: date | None = None


class ActionPatch(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=3000)
    type: str | None = None
    owner_id: uuid.UUID | None = None
    due_date: date | None = None
    status: Literal["open", "in_progress", "done", "cancelled"] | None = None


@router.get("/actions/all")
def all_actions(
    db: DBSession,
    user: Viewer,
    state: str = Query(default="active", max_length=12),  # active | overdue | done | all
    mine: bool = False,
) -> dict[str, Any]:
    today = utcnow().date()
    stmt = select(ComplaintAction, Complaint).join(Complaint, Complaint.id == ComplaintAction.complaint_id).where(_visible_clause(user), Complaint.archived_at.is_(None))
    if state == "active":
        stmt = stmt.where(ComplaintAction.status.in_(("open", "in_progress")))
    elif state == "overdue":
        stmt = stmt.where(ComplaintAction.status.in_(("open", "in_progress")), ComplaintAction.due_date < today)
    elif state == "done":
        stmt = stmt.where(ComplaintAction.status.in_(("done", "cancelled")))
    if mine:
        stmt = stmt.where(ComplaintAction.owner_id == user.id)
    rows = db.execute(stmt.order_by(ComplaintAction.due_date.asc().nulls_last(), ComplaintAction.created_at.desc()).limit(500)).all()
    names = _names(db, {a.owner_id for a, _ in rows})
    items = [{**_action(a, names, today), "case_no": case_no(c.seq), "case_subject": c.subject or (c.description or "")[:70], "site_name": c.site_name} for a, c in rows]
    return {"items": items}


@router.post("/{case_id}/actions", status_code=status.HTTP_201_CREATED)
def add_action(case_id: uuid.UUID, payload: ActionIn, db: DBSession, user: Handler) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    if payload.type not in ACTION_TYPES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown action type")
    action = ComplaintAction(
        complaint_id=c.id, title=payload.title.strip(), description=payload.description.strip(), action_type=payload.type,
        owner_id=payload.owner_id or user.id, due_date=payload.due_date, created_by_id=user.id,
    )
    db.add(action)
    if c.status in ("new", "in_review", "investigating"):
        c.status = "action_pending"
        c.first_response_at = c.first_response_at or utcnow()
        log_event(db, c, "status", actor_id=user.id, actor_label=user.full_name, public=True, meta={"status": "action_pending"})
    log_event(db, c, "action", actor_id=user.id, actor_label=user.full_name, body=f"Action added: {action.title}")
    db.commit()
    return _detail(db, user, c)


@router.patch("/actions/{action_id}")
def update_action(action_id: uuid.UUID, payload: ActionPatch, db: DBSession, user: Handler) -> dict[str, Any]:
    action = db.get(ComplaintAction, action_id)
    c = db.get(Complaint, action.complaint_id) if action else None
    if action is None or c is None or not _can_see(user, c):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Action not found")
    data = payload.model_dump(exclude_unset=True)
    if "type" in data and data["type"] not in ACTION_TYPES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown action type")
    for src, dst in (("title", "title"), ("description", "description"), ("type", "action_type"), ("owner_id", "owner_id"), ("due_date", "due_date")):
        if src in data:
            setattr(action, dst, data[src])
    if data.get("status") and data["status"] != action.status:
        action.status = data["status"]
        action.completed_at = utcnow() if data["status"] == "done" else None
        log_event(db, c, "action", actor_id=user.id, actor_label=user.full_name, body=f"Action '{action.title}' marked {data['status'].replace('_', ' ')}")
    db.commit()
    return _action(action, _names(db, {action.owner_id}), utcnow().date())


@router.delete("/actions/{action_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_action(action_id: uuid.UUID, db: DBSession, user: Handler) -> None:
    action = db.get(ComplaintAction, action_id)
    c = db.get(Complaint, action.complaint_id) if action else None
    if action is None or c is None or not _can_see(user, c):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Action not found")
    log_event(db, c, "action", actor_id=user.id, actor_label=user.full_name, body=f"Action removed: {action.title}")
    db.delete(action)
    db.commit()


# ------------------------------------------------------------------ evidence files


@router.post("/{case_id}/files")
async def upload_files(
    case_id: uuid.UUID, db: DBSession, user: Handler, files: Annotated[list[UploadFile], File()]
) -> dict[str, Any]:
    c = _load_case(db, user, case_id)
    evidence = await read_evidence(files)
    if not evidence:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a file")
    for filename, mime, data in evidence:
        db.add(ComplaintFile(complaint_id=c.id, filename=filename, mime=mime, size=len(data), data=data, uploaded_by="staff", uploader_id=user.id))
    c.has_evidence = True
    log_event(db, c, "file", actor_id=user.id, actor_label=user.full_name, body=f"Attached {len(evidence)} file(s)")
    db.commit()
    return _detail(db, user, c)


@router.get("/files/{file_id}")
def download_file(file_id: uuid.UUID, db: DBSession, user: Viewer, download: bool = False) -> Response:
    f = db.get(ComplaintFile, file_id)
    c = db.get(Complaint, f.complaint_id) if f else None
    if f is None or c is None or not _can_see(user, c):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found")
    safe = f.filename.replace('"', "").replace("\n", " ")
    disposition = "attachment" if download or f.mime not in ("image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "video/mp4", "video/webm") else "inline"
    return Response(
        content=f.data,
        media_type=f.mime,
        headers={
            "Content-Disposition": f'{disposition}; filename="{safe}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'",
        },
    )


# ------------------------------------------------------------------ configuration (sites, categories)


class SiteIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    code: str | None = Field(default=None, max_length=32, pattern=r"^[a-z0-9][a-z0-9-]*$")
    region: str = Field(default="", max_length=120)
    coordinators: list[str] = Field(default_factory=list, max_length=40)
    is_active: bool = True


def _slug(name: str) -> str:
    import re

    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:32] or uuid.uuid4().hex[:8]


def _site_out(db: Session, s: ComplaintSite) -> dict[str, Any]:
    total = db.scalar(select(func.count()).select_from(Complaint).where(Complaint.site_id == s.id)) or 0
    return {
        "id": str(s.id), "name": s.name, "code": s.code, "region": s.region, "coordinators": list(s.coordinators or []),
        "is_active": s.is_active, "complaints": total,
    }


@router.get("/config/sites")
def list_sites(db: DBSession, user: Viewer) -> list[dict[str, Any]]:
    return [_site_out(db, s) for s in db.scalars(select(ComplaintSite).order_by(ComplaintSite.sort_order, ComplaintSite.name))]


@router.post("/config/sites", status_code=status.HTTP_201_CREATED)
def create_site(payload: SiteIn, db: DBSession, user: Admin) -> dict[str, Any]:
    code = payload.code or _slug(payload.name)
    if db.scalar(select(ComplaintSite).where(or_(ComplaintSite.code == code, ComplaintSite.name == payload.name.strip()))):
        raise HTTPException(status.HTTP_409_CONFLICT, "A site with that name or code already exists")
    count = db.scalar(select(func.count()).select_from(ComplaintSite)) or 0
    site = ComplaintSite(
        name=payload.name.strip(), code=code, region=payload.region.strip(),
        coordinators=[n.strip() for n in payload.coordinators if n.strip()], is_active=payload.is_active, sort_order=count,
    )
    db.add(site)
    db.commit()
    return _site_out(db, site)


@router.put("/config/sites/{site_id}")
def update_site(site_id: uuid.UUID, payload: SiteIn, db: DBSession, user: Admin) -> dict[str, Any]:
    site = db.get(ComplaintSite, site_id)
    if site is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Site not found")
    clash = db.scalar(select(ComplaintSite).where(ComplaintSite.id != site.id, ComplaintSite.name == payload.name.strip()))
    if clash:
        raise HTTPException(status.HTTP_409_CONFLICT, "Another site already has that name")
    if payload.name.strip() != site.name:  # keep old cases consistent with the new name
        for c in db.scalars(select(Complaint).where(Complaint.site_id == site.id)):
            c.site_name = payload.name.strip()
    site.name = payload.name.strip()
    site.region = payload.region.strip()
    site.coordinators = [n.strip() for n in payload.coordinators if n.strip()]
    site.is_active = payload.is_active
    db.commit()
    return _site_out(db, site)


@router.delete("/config/sites/{site_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_site(site_id: uuid.UUID, db: DBSession, user: Admin) -> None:
    site = db.get(ComplaintSite, site_id)
    if site is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Site not found")
    if db.scalar(select(func.count()).select_from(Complaint).where(Complaint.site_id == site.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "This site has complaints. Switch it off instead of deleting it.")
    db.delete(site)
    db.commit()


class CategoryIn(BaseModel):
    key: str | None = Field(default=None, max_length=40, pattern=r"^[a-z0-9_]+$")
    labels: dict[str, str]
    icon: str = Field(default="message", max_length=30)
    default_priority: str = "medium"
    response_hours: int = Field(default=24, ge=1, le=720)
    resolve_hours: int = Field(default=168, ge=1, le=4320)
    is_sensitive: bool = False
    is_active: bool = True

    @field_validator("default_priority")
    @classmethod
    def _p(cls, value: str) -> str:
        if value not in PRIORITIES:
            raise ValueError("Unknown priority")
        return value

    @field_validator("labels")
    @classmethod
    def _labels(cls, value: dict[str, str]) -> dict[str, str]:
        if not (value.get("en") or "").strip():
            raise ValueError("An English name is required")
        return {k: v.strip()[:120] for k, v in value.items() if k in ("en", "bn", "hi", "ur", "ar") and v.strip()}


def _cat_out(db: Session, c: ComplaintCategory) -> dict[str, Any]:
    total = db.scalar(select(func.count()).select_from(Complaint).where(Complaint.category == c.key)) or 0
    return {
        "id": str(c.id), "key": c.key, "labels": c.labels, "icon": c.icon, "default_priority": c.default_priority,
        "response_hours": c.response_hours, "resolve_hours": c.resolve_hours, "is_sensitive": c.is_sensitive,
        "is_active": c.is_active, "complaints": total,
    }


@router.get("/config/categories")
def list_categories(db: DBSession, user: Viewer) -> list[dict[str, Any]]:
    return [_cat_out(db, c) for c in db.scalars(select(ComplaintCategory).order_by(ComplaintCategory.sort_order))]


@router.post("/config/categories", status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryIn, db: DBSession, user: Admin) -> dict[str, Any]:
    key = payload.key or _slug(payload.labels["en"]).replace("-", "_")
    if db.scalar(select(ComplaintCategory).where(ComplaintCategory.key == key)):
        raise HTTPException(status.HTTP_409_CONFLICT, "A category with that key already exists")
    count = db.scalar(select(func.count()).select_from(ComplaintCategory)) or 0
    item = ComplaintCategory(
        key=key, labels=payload.labels, icon=payload.icon, default_priority=payload.default_priority,
        response_hours=payload.response_hours, resolve_hours=payload.resolve_hours, is_sensitive=payload.is_sensitive,
        is_active=payload.is_active, sort_order=count,
    )
    db.add(item)
    db.commit()
    return _cat_out(db, item)


@router.put("/config/categories/{category_id}")
def update_category(category_id: uuid.UUID, payload: CategoryIn, db: DBSession, user: Admin) -> dict[str, Any]:
    item = db.get(ComplaintCategory, category_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Category not found")
    item.labels = payload.labels
    item.icon = payload.icon
    item.default_priority = payload.default_priority
    item.response_hours = payload.response_hours
    item.resolve_hours = payload.resolve_hours
    item.is_sensitive = payload.is_sensitive
    item.is_active = payload.is_active
    db.commit()
    return _cat_out(db, item)


# ------------------------------------------------------------------ audit trail


@router.get("/activity/feed")
def activity_feed(db: DBSession, user: Admin, limit: int = Query(default=150, ge=1, le=500), kind: str | None = None) -> list[dict[str, Any]]:
    stmt = select(ComplaintEvent, Complaint).join(Complaint, Complaint.id == ComplaintEvent.complaint_id)
    if kind:
        stmt = stmt.where(ComplaintEvent.kind == kind)
    rows = db.execute(stmt.order_by(ComplaintEvent.created_at.desc()).limit(limit)).all()
    return [{**_event(e), "case_id": str(c.id), "case_no": case_no(c.seq), "site_name": c.site_name} for e, c in rows]
