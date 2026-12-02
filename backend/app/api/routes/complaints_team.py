"""Who may use the Worker Complaint Portal. Only a complaints Super Admin sees or changes this.

New people are added by email + password and get a complaints-only role. Someone who already has a
dashboard account can be given a complaints level too (it overrides what their dashboard role would give
them here, and never changes their dashboard rights). Account-wide actions on dashboard people stay in the
NOVARISE Control Center.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.routes.cms import audit, revoke_user_sessions
from app.core.complaints_access import (
    COMPLAINT_ROLES,
    LEVEL_LABELS,
    complaints_level,
    complaints_override_role,
    complaints_permissions,
    require_complaints,
)
from app.core.database import get_db
from app.core.security import hash_password, verify_password
from app.models import Permission, Role, User

router = APIRouter(prefix="/complaints/team")
DBSession = Annotated[Session, Depends(get_db)]
TeamAdmin = Annotated[User, Depends(require_complaints("complaints.super"))]
ROLE_ORDER = {name: index for index, name in enumerate(COMPLAINT_ROLES)}
SUPER_ROLE = "complaints_super_admin"


class TeamUserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(default="", max_length=128)
    role: str = Field(default="complaints_handler", max_length=40)


class TeamUserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    role: str | None = Field(default=None, max_length=40)
    is_active: bool | None = None


class PasswordReset(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


def _is_dashboard_member(user: User) -> bool:
    return any(role.name not in COMPLAINT_ROLES for role in user.roles)


def _is_super(user: User) -> bool:
    return "complaints.super" in complaints_permissions(user)


def _load(db: Session, item_id: uuid.UUID) -> User:
    item = db.scalar(select(User).options(selectinload(User.roles).selectinload(Role.permissions)).where(User.id == item_id))
    if item is None or item.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    return item


def _serialize(item: User) -> dict[str, Any]:
    level = complaints_level(item)
    return {
        "id": str(item.id),
        "email": item.email,
        "full_name": item.full_name,
        "role": level,
        "role_label": LEVEL_LABELS.get(level or "", "No access"),
        "source": "override" if complaints_override_role(item) else ("dashboard" if _is_dashboard_member(item) else "none"),
        "dashboard": _is_dashboard_member(item),
        "status": "active" if item.is_active else "suspended",
        "last_login_at": item.last_login_at.isoformat() if item.last_login_at else None,
        "created_at": item.created_at.isoformat(),
    }


def _set_level(db: Session, item: User, role_name: str) -> None:
    role = db.scalar(select(Role).where(Role.name == role_name))
    if role is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Role is not set up yet; redeploy the API")
    item.roles = [r for r in item.roles if r.name not in COMPLAINT_ROLES] + [role]


def _other_supers(db: Session, exclude: uuid.UUID) -> int:
    people = db.scalars(
        select(User).options(selectinload(User.roles).selectinload(Role.permissions)).where(
            User.is_active.is_(True), User.deleted_at.is_(None), User.id != exclude
        )
    )
    return sum(1 for p in people if _is_super(p))


@router.get("")
def overview(db: DBSession, actor: TeamAdmin) -> dict[str, Any]:
    roles = list(db.scalars(select(Role).options(selectinload(Role.permissions)).where(Role.name.in_(COMPLAINT_ROLES))))
    roles.sort(key=lambda r: ROLE_ORDER[r.name])
    users = list(
        db.scalars(
            select(User)
            .options(selectinload(User.roles).selectinload(Role.permissions))
            .where(
                User.deleted_at.is_(None),
                or_(
                    User.roles.any(Role.name.in_(COMPLAINT_ROLES)),
                    User.roles.any(Role.permissions.any(Permission.code.like("complaints.%"))),
                ),
            )
            .order_by(User.created_at.desc())
        )
    )
    users.sort(key=lambda u: ROLE_ORDER.get(complaints_level(u) or "", 9))
    return {
        "roles": [
            {
                "name": r.name,
                "label": LEVEL_LABELS[r.name],
                "description": r.description,
                "permissions": sorted(p.code for p in r.permissions),
            }
            for r in roles
        ],
        "users": [_serialize(u) for u in users],
        "me": {"id": str(actor.id)},
    }


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(payload: TeamUserCreate, request: Request, db: DBSession, actor: TeamAdmin) -> dict[str, Any]:
    if payload.role not in COMPLAINT_ROLES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a role")
    email = payload.email.lower()
    existing = db.scalar(select(User).options(selectinload(User.roles).selectinload(Role.permissions)).where(User.email == email))
    if existing is not None and existing.deleted_at is None:
        if existing.id == actor.id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot change your own role")
        _set_level(db, existing, payload.role)
        revoke_user_sessions(db, existing.id)
        audit(db, request, actor, "complaints.access_granted", "users", existing.id, after={"email": existing.email, "role": payload.role})
        db.commit()
        return {**_serialize(existing), "existing_account": True}
    if len(payload.password) < 8:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Password must be at least 8 characters")
    item = existing or User(email=email)
    item.password_hash = hash_password(payload.password)
    item.full_name = payload.full_name.strip()
    item.is_active = True
    item.is_verified = True
    item.must_change_password = False
    item.password_changed_at = datetime.now(UTC)
    item.suspended_at = None
    item.created_by_id = actor.id
    item.deleted_at = None
    item.roles = []
    _set_level(db, item, payload.role)
    db.add(item)
    db.flush()
    audit(db, request, actor, "complaints.user_created", "users", item.id, after={"email": item.email, "role": payload.role})
    db.commit()
    return {**_serialize(item), "existing_account": False}


@router.patch("/users/{item_id}")
def update_user(item_id: uuid.UUID, payload: TeamUserUpdate, request: Request, db: DBSession, actor: TeamAdmin) -> dict[str, Any]:
    item = _load(db, item_id)
    current = complaints_level(item) or "complaints_viewer"
    final_role = payload.role or current
    final_active = payload.is_active if payload.is_active is not None else item.is_active
    if final_role not in COMPLAINT_ROLES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a role")
    if item.id == actor.id and (final_role != current or not final_active):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot change your own role or suspend yourself")
    if _is_dashboard_member(item) and (payload.is_active is not None or payload.full_name):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This person has a dashboard account. Manage them in the NOVARISE Control Center.")
    if _is_super(item) and (final_role != SUPER_ROLE or not final_active) and _other_supers(db, item.id) == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "At least one active Super Admin is required")
    before = {"full_name": item.full_name, "role": current, "is_active": item.is_active}
    if payload.full_name:
        item.full_name = payload.full_name.strip()
    if payload.is_active is not None:
        item.is_active = payload.is_active
        item.suspended_at = None if payload.is_active else datetime.now(UTC)
    if final_role != current:
        _set_level(db, item, final_role)
    if payload.is_active is not None or final_role != current:
        revoke_user_sessions(db, item.id)
    audit(db, request, actor, "complaints.user_updated", "users", item.id, before=before, after={"full_name": item.full_name, "role": final_role, "is_active": item.is_active})
    db.commit()
    return _serialize(item)


@router.post("/users/{item_id}/reset-password")
def reset_password(item_id: uuid.UUID, payload: PasswordReset, request: Request, db: DBSession, actor: TeamAdmin) -> dict[str, Any]:
    if not verify_password(payload.current_password, actor.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your password is incorrect")
    if item_id == actor.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot reset your own password here")
    item = _load(db, item_id)
    if _is_dashboard_member(item):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This person has a dashboard account. Manage them in the NOVARISE Control Center.")
    item.password_hash = hash_password(payload.new_password)
    item.must_change_password = False
    item.password_changed_at = datetime.now(UTC)
    revoked = revoke_user_sessions(db, item.id)
    audit(db, request, actor, "complaints.user_password_reset", "users", item.id, after={"sessions_revoked": revoked})
    db.commit()
    return {"ok": True, "sessions_revoked": revoked}


@router.post("/users/{item_id}/remove-access")
def remove_access(item_id: uuid.UUID, request: Request, db: DBSession, actor: TeamAdmin) -> dict[str, Any]:
    """Takes the complaints level away. A complaints-only person is switched off; a dashboard person simply
    falls back to whatever their dashboard role gives them."""
    item = _load(db, item_id)
    if item.id == actor.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot remove your own access")
    if _is_super(item) and _other_supers(db, item.id) == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "At least one active Super Admin is required")
    item.roles = [r for r in item.roles if r.name not in COMPLAINT_ROLES]
    if not _is_dashboard_member(item):
        item.is_active = False
        item.suspended_at = datetime.now(UTC)
    revoke_user_sessions(db, item.id)
    audit(db, request, actor, "complaints.access_removed", "users", item.id)
    db.commit()
    return _serialize(item)
