"""Public side of the Worker Complaint Portal: no sign-in. Workers submit a complaint and follow it with a
private tracking code. Nothing here ever returns another worker's data or any staff-only note."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import BaseModel, Field, ValidationError, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import enforce_rate_limit, rate_key, record_rate_event
from app.core.request import client_ip
from app.core.storage import content_matches_mime
from app.models import Complaint, ComplaintCategory, ComplaintEvent, ComplaintFile, ComplaintSite
from app.services.complaints_core import (
    ACCUSED_ROLES,
    DONE_STATUSES,
    OPEN_STATUSES,
    VISIBILITIES,
    compute_due,
    format_tracking_code,
    log_event,
    new_tracking_code,
    normalize_tracking_code,
    utcnow,
)

router = APIRouter(prefix="/complaints/public")
DBSession = Annotated[Session, Depends(get_db)]

MAX_FILES = 5
# Phone videos are big: allow a short clip, but not unbounded.
MAX_FILE_BYTES = 25 * 1024 * 1024
MAX_TOTAL_BYTES = 60 * 1024 * 1024
LANGUAGES = ("en", "bn", "hi", "ur", "ar")
EVIDENCE_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".pdf": "application/pdf",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",  # iPhone videos
    ".3gp": "video/3gpp",  # older Android phones
}
REOPEN_WINDOW_DAYS = 30


def _clean(value: str | None, limit: int) -> str | None:
    if value is None:
        return None
    value = " ".join(value.split())
    return value[:limit] or None


class ComplaintSubmit(BaseModel):
    visibility: str = "named"
    reporter_name: str | None = Field(default=None, max_length=160)
    employee_id: str | None = Field(default=None, max_length=40)
    phone: str | None = Field(default=None, max_length=40)
    nationality: str | None = Field(default=None, max_length=60)
    job_title: str | None = Field(default=None, max_length=80)
    language: str = "en"
    site_code: str | None = Field(default=None, max_length=32)
    site_other: str | None = Field(default=None, max_length=160)
    category: str = Field(max_length=40)
    subject: str | None = Field(default=None, max_length=200)
    description: str = Field(min_length=10, max_length=6000)
    accused_name: str | None = Field(default=None, max_length=160)
    accused_role: str | None = Field(default=None, max_length=40)
    incident_date: date | None = None
    incident_location: str | None = Field(default=None, max_length=200)
    witnesses: str | None = Field(default=None, max_length=1500)
    desired_outcome: str | None = Field(default=None, max_length=1500)
    is_ongoing: bool = False
    safety_risk: bool = False
    source: str = "web"
    website: str | None = Field(default=None, max_length=200)  # honeypot: real people never fill this in

    @field_validator("visibility")
    @classmethod
    def _visibility(cls, value: str) -> str:
        if value not in VISIBILITIES:
            raise ValueError("Unknown visibility")
        return value

    @field_validator("language")
    @classmethod
    def _language(cls, value: str) -> str:
        return value if value in LANGUAGES else "en"

    @field_validator("source")
    @classmethod
    def _source(cls, value: str) -> str:
        return value if value in ("web", "qr") else "web"

    @field_validator("accused_role")
    @classmethod
    def _role(cls, value: str | None) -> str | None:
        return value if value in ACCUSED_ROLES else None

    @field_validator("incident_date")
    @classmethod
    def _date(cls, value: date | None) -> date | None:
        if value and value > date.today() + timedelta(days=1):
            raise ValueError("The incident date cannot be in the future")
        return value


async def read_evidence(files: list[UploadFile]) -> list[tuple[str, str, bytes]]:
    """Validates and reads uploaded evidence. Returns (filename, mime, bytes)."""
    files = [f for f in files if f and f.filename]
    if len(files) > MAX_FILES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"You can attach up to {MAX_FILES} files")
    out: list[tuple[str, str, bytes]] = []
    total = 0
    for upload in files:
        name = (upload.filename or "file").rsplit("/", 1)[-1].rsplit("\\", 1)[-1]
        suffix = "." + name.rsplit(".", 1)[-1].lower() if "." in name else ""
        mime = EVIDENCE_TYPES.get(suffix)
        if mime is None:
            raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Only photos, PDF and videos can be attached")
        data = await upload.read(MAX_FILE_BYTES + 1)
        await upload.close()
        if not data:
            continue
        if len(data) > MAX_FILE_BYTES:
            raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Each file must be {MAX_FILE_BYTES // (1024 * 1024)} MB or smaller")
        if not _looks_like(data, mime):
            raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "A file does not look like what its name says")
        total += len(data)
        if total > MAX_TOTAL_BYTES:
            raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"The files are too large together ({MAX_TOTAL_BYTES // (1024 * 1024)} MB max)")
        out.append((name[:200], mime, data))
    return out


def _looks_like(data: bytes, mime: str) -> bool:
    # QuickTime and 3GP are MP4-family containers: an 'ftyp' box right after the 4-byte size.
    if mime in ("video/quicktime", "video/3gpp"):
        return len(data) >= 12 and data[4:8] == b"ftyp"
    return content_matches_mime(data, mime)


def _find(db: Session, code: str) -> Complaint | None:
    normalized = normalize_tracking_code(code)
    if len(normalized) != 12:
        return None
    return db.scalar(select(Complaint).where(Complaint.tracking_code == normalized, Complaint.archived_at.is_(None)))


def _guard_lookup(request: Request, db: Session, *, failed: bool = False) -> None:
    key = rate_key("complaint.track", client_ip(request))
    enforce_rate_limit(db, scope="complaints.track", key_hash=key, maximum=25, window=timedelta(minutes=30))
    if failed:
        record_rate_event(db, scope="complaints.track", key_hash=key)


@router.get("/config")
def public_config(db: DBSession) -> dict[str, Any]:
    sites = db.scalars(select(ComplaintSite).where(ComplaintSite.is_active.is_(True)).order_by(ComplaintSite.sort_order, ComplaintSite.name))
    categories = db.scalars(
        select(ComplaintCategory).where(ComplaintCategory.is_active.is_(True)).order_by(ComplaintCategory.sort_order)
    )
    return {
        "sites": [
            {"code": s.code, "name": s.name, "region": s.region, "coordinators": list(s.coordinators or [])} for s in sites
        ],
        "categories": [
            {"key": c.key, "labels": c.labels, "icon": c.icon, "sensitive": c.is_sensitive} for c in categories
        ],
        "limits": {"max_files": MAX_FILES, "max_file_mb": MAX_FILE_BYTES // (1024 * 1024)},
    }


@router.post("/submit", status_code=status.HTTP_201_CREATED)
async def submit_complaint(
    request: Request,
    db: DBSession,
    data: Annotated[str, Form()],
    files: Annotated[list[UploadFile] | None, File()] = None,
) -> dict[str, Any]:
    key = rate_key("complaint.submit", client_ip(request))
    # Generous on purpose: a whole camp can sit behind one shared connection.
    enforce_rate_limit(db, scope="complaints.submit", key_hash=key, maximum=20, window=timedelta(hours=1))
    try:
        payload = ComplaintSubmit.model_validate(json.loads(data))
    except (json.JSONDecodeError, ValidationError) as exc:
        message = "Please check the form and try again"
        if isinstance(exc, ValidationError):
            first = exc.errors()[0]
            message = f"{'.'.join(str(p) for p in first['loc'])}: {first['msg'].replace('Value error, ', '')}"
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, message) from exc
    if payload.website:  # a bot filled the hidden field: say thanks, store nothing
        return {"tracking_code": format_tracking_code(new_tracking_code()), "received": True}

    named = payload.visibility != "anonymous"
    name = _clean(payload.reporter_name, 160)
    if named and (not name or len(name) < 2):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Please write your name, or choose to stay anonymous")
    evidence = await read_evidence(files or [])
    record_rate_event(db, scope="complaints.submit", key_hash=key)

    site = None
    if payload.site_code:
        site = db.scalar(select(ComplaintSite).where(ComplaintSite.code == payload.site_code))
    category = db.scalar(select(ComplaintCategory).where(ComplaintCategory.key == payload.category))
    if category is None:
        category = db.scalar(select(ComplaintCategory).where(ComplaintCategory.key == "other"))

    priority = category.default_priority if category else "medium"
    if payload.safety_risk:
        priority = "critical"
    now = utcnow()
    response_due, due = compute_due(category, priority, now)

    tags: list[str] = []
    if payload.is_ongoing:
        tags.append("ongoing")
    if payload.safety_risk:
        tags.append("safety-risk")
    if evidence:
        tags.append("has-evidence")
    if not named:
        tags.append("anonymous")

    for _ in range(5):
        code = new_tracking_code()
        if db.scalar(select(func.count()).select_from(Complaint).where(Complaint.tracking_code == code)) == 0:
            break
    complaint = Complaint(
        tracking_code=code,
        visibility=payload.visibility,
        reporter_name=name if named else None,
        employee_id=_clean(payload.employee_id, 40) if named else None,
        phone=_clean(payload.phone, 40) if named else None,
        nationality=_clean(payload.nationality, 60) if named else None,
        job_title=_clean(payload.job_title, 80) if named else None,
        language=payload.language,
        site_id=site.id if site else None,
        site_name=site.name if site else (_clean(payload.site_other, 160) or ""),
        category=category.key if category else "other",
        subject=_clean(payload.subject, 200) or "",
        description=payload.description.strip(),
        accused_name=_clean(payload.accused_name, 160),
        accused_role=payload.accused_role,
        incident_date=payload.incident_date,
        incident_location=_clean(payload.incident_location, 200),
        witnesses=_clean(payload.witnesses, 1500),
        desired_outcome=_clean(payload.desired_outcome, 1500),
        is_ongoing=payload.is_ongoing,
        safety_risk=payload.safety_risk,
        has_evidence=bool(evidence),
        priority=priority,
        status="new",
        restricted=bool(category and category.is_sensitive),
        source=payload.source,
        tags=tags,
        response_due_at=response_due,
        due_at=due,
        # No IP or device detail is stored on the complaint itself - nothing that could unmask an anonymous worker.
        ip_hash=None,
    )
    db.add(complaint)
    db.flush()
    log_event(
        db, complaint, "created", actor_label="Worker" if named else "Anonymous worker",
        body="Complaint received", public=True, meta={"source": payload.source},
    )
    for filename, mime, content in evidence:
        db.add(ComplaintFile(complaint_id=complaint.id, filename=filename, mime=mime, size=len(content), data=content, uploaded_by="reporter"))
    db.commit()
    return {"tracking_code": format_tracking_code(complaint.tracking_code), "received": True}


class TrackRequest(BaseModel):
    code: str = Field(min_length=6, max_length=40)


class RateRequest(TrackRequest):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)


class ReopenRequest(TrackRequest):
    reason: str = Field(min_length=5, max_length=1500)


def _public_view(db: Session, c: Complaint) -> dict[str, Any]:
    events = db.scalars(
        select(ComplaintEvent)
        .where(ComplaintEvent.complaint_id == c.id, ComplaintEvent.is_public.is_(True))
        .order_by(ComplaintEvent.created_at)
    )
    files = db.execute(
        select(ComplaintFile.filename, ComplaintFile.size, ComplaintFile.uploaded_by, ComplaintFile.created_at)
        .where(ComplaintFile.complaint_id == c.id, ComplaintFile.uploaded_by == "reporter")
        .order_by(ComplaintFile.created_at)
    ).all()
    category = db.scalar(select(ComplaintCategory).where(ComplaintCategory.key == c.category))
    done = c.status in DONE_STATUSES
    recent = c.resolved_at is not None and utcnow() - c.resolved_at <= timedelta(days=REOPEN_WINDOW_DAYS)
    return {
        "tracking_code": format_tracking_code(c.tracking_code),
        "status": c.status,
        "category": c.category,
        "category_labels": category.labels if category else {},
        "site_name": c.site_name,
        "subject": c.subject,
        "created_at": c.created_at.isoformat(),
        "updated_at": c.last_activity_at.isoformat(),
        "visibility": c.visibility,
        "needs_reply": c.status == "awaiting_reporter",
        "can_reply": not done or recent,
        "can_rate": done and c.satisfaction_rating is None,
        "can_reopen": done and recent and c.status != "rejected",
        "rating": c.satisfaction_rating,
        "resolution": c.reporter_summary if done else None,
        "events": [
            {
                "kind": e.kind,
                "body": e.body,
                "at": e.created_at.isoformat(),
                "by": "you" if e.kind in ("created", "message_in", "reopen", "rating") else "management",
                "status": (e.meta or {}).get("status"),
            }
            for e in events
        ],
        "files": [{"filename": f.filename, "size": f.size, "at": f.created_at.isoformat()} for f in files],
    }


@router.post("/track")
def track(payload: TrackRequest, request: Request, db: DBSession) -> dict[str, Any]:
    _guard_lookup(request, db)
    complaint = _find(db, payload.code)
    if complaint is None:
        _guard_lookup(request, db, failed=True)
        db.commit()
        raise HTTPException(status.HTTP_404_NOT_FOUND, "We could not find a complaint with that code")
    return _public_view(db, complaint)


@router.post("/track/reply")
async def reply(
    request: Request,
    db: DBSession,
    code: Annotated[str, Form()],
    body: Annotated[str, Form()],
    files: Annotated[list[UploadFile] | None, File()] = None,
) -> dict[str, Any]:
    _guard_lookup(request, db)
    complaint = _find(db, code)
    if complaint is None:
        _guard_lookup(request, db, failed=True)
        db.commit()
        raise HTTPException(status.HTTP_404_NOT_FOUND, "We could not find a complaint with that code")
    text = (body or "").strip()
    if len(text) < 2 or len(text) > 4000:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Please write your message")
    if complaint.status in DONE_STATUSES and not (
        complaint.resolved_at and utcnow() - complaint.resolved_at <= timedelta(days=REOPEN_WINDOW_DAYS)
    ):
        raise HTTPException(status.HTTP_409_CONFLICT, "This complaint is closed. You can open a new one.")
    evidence = await read_evidence(files or [])
    sent_key = rate_key("complaint.reply", complaint.tracking_code)
    enforce_rate_limit(db, scope="complaints.reply", key_hash=sent_key, maximum=12, window=timedelta(hours=1))
    record_rate_event(db, scope="complaints.reply", key_hash=sent_key)
    log_event(
        db, complaint, "message_in",
        actor_label="Worker" if complaint.visibility != "anonymous" else "Anonymous worker",
        body=text, public=True, meta={"files": len(evidence)},
    )
    complaint.reporter_replied = True
    if complaint.status == "awaiting_reporter":
        complaint.status = "in_review"
        log_event(db, complaint, "status", body="Worker replied; case is back in review", public=False, meta={"status": "in_review"})
    for filename, mime, content in evidence:
        db.add(ComplaintFile(complaint_id=complaint.id, filename=filename, mime=mime, size=len(content), data=content, uploaded_by="reporter"))
    if evidence:
        complaint.has_evidence = True
    db.commit()
    return _public_view(db, complaint)


@router.post("/track/rate")
def rate(payload: RateRequest, request: Request, db: DBSession) -> dict[str, Any]:
    _guard_lookup(request, db)
    complaint = _find(db, payload.code)
    if complaint is None:
        _guard_lookup(request, db, failed=True)
        db.commit()
        raise HTTPException(status.HTTP_404_NOT_FOUND, "We could not find a complaint with that code")
    if complaint.status not in DONE_STATUSES:
        raise HTTPException(status.HTTP_409_CONFLICT, "You can rate once the complaint is resolved")
    if complaint.satisfaction_rating is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Thank you - you already rated this")
    complaint.satisfaction_rating = payload.rating
    complaint.satisfaction_comment = (payload.comment or "").strip() or None
    log_event(db, complaint, "rating", actor_label="Worker", body=f"Rated {payload.rating}/5", public=True, meta={"rating": payload.rating})
    db.commit()
    return _public_view(db, complaint)


@router.post("/track/reopen")
def reopen(payload: ReopenRequest, request: Request, db: DBSession) -> dict[str, Any]:
    _guard_lookup(request, db)
    complaint = _find(db, payload.code)
    if complaint is None:
        _guard_lookup(request, db, failed=True)
        db.commit()
        raise HTTPException(status.HTTP_404_NOT_FOUND, "We could not find a complaint with that code")
    within = complaint.resolved_at is not None and utcnow() - complaint.resolved_at <= timedelta(days=REOPEN_WINDOW_DAYS)
    if complaint.status not in ("resolved", "closed") or not within:
        raise HTTPException(status.HTTP_409_CONFLICT, "This complaint cannot be reopened. Please open a new one.")
    complaint.status = "in_review"
    complaint.reopen_count += 1
    complaint.resolved_at = None
    complaint.closed_at = None
    complaint.reporter_replied = True
    complaint.satisfaction_rating = None
    # The clock restarts: a reopened case gets a fresh, shorter resolution window.
    category = db.scalar(select(ComplaintCategory).where(ComplaintCategory.key == complaint.category))
    _, due = compute_due(category, "high" if complaint.priority in ("low", "medium") else complaint.priority, datetime.now(UTC))
    complaint.due_at = due
    if complaint.priority in ("low", "medium"):
        complaint.priority = "high"
    log_event(db, complaint, "reopen", actor_label="Worker", body=payload.reason.strip(), public=True, meta={"status": "in_review"})
    db.commit()
    return _public_view(db, complaint)
