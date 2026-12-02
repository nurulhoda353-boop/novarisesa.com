"""Who may do what inside the Worker Complaint Portal.

Four levels, highest first: Super Admin / Admin / Handler / Viewer. Like Muqeem, a complaints role given
in the portal's own settings is an *override* of whatever the person's dashboard role would give them;
otherwise the complaints permissions on their dashboard role (global Super Admin -> all, Admin -> admin).
"""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status

from app.core.auth import CurrentUser, user_permission_codes
from app.models import Role, User

COMPLAINT_ROLES = ("complaints_super_admin", "complaints_admin", "complaints_handler", "complaints_viewer")
LEVEL_LABELS = {
    "complaints_super_admin": "Super Admin",
    "complaints_admin": "Admin",
    "complaints_handler": "Handler",
    "complaints_viewer": "Viewer",
}


def complaints_override_role(user: User) -> Role | None:
    names = {role.name: role for role in user.roles}
    for name in COMPLAINT_ROLES:
        if name in names:
            return names[name]
    return None


def complaints_permissions(user: User) -> set[str]:
    role = complaints_override_role(user)
    if role is not None:
        return {p.code for p in role.permissions if p.code.startswith("complaints.")}
    return {code for code in user_permission_codes(user) if code.startswith("complaints.")}


def complaints_level(user: User) -> str | None:
    perms = complaints_permissions(user)
    if "complaints.super" in perms:
        return "complaints_super_admin"
    if "complaints.admin" in perms:
        return "complaints_admin"
    if "complaints.manage" in perms:
        return "complaints_handler"
    if "complaints.view" in perms:
        return "complaints_viewer"
    return None


def require_complaints(*codes: str) -> Callable[[User], User]:
    def dependency(user: CurrentUser) -> User:
        if getattr(user, "must_change_password", False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Password change required before using the dashboard",
            )
        if not complaints_permissions(user).intersection(codes):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action",
            )
        return user

    return dependency


ComplaintsViewer = Annotated[User, Depends(require_complaints("complaints.view"))]
ComplaintsHandler = Annotated[User, Depends(require_complaints("complaints.manage"))]
ComplaintsAdmin = Annotated[User, Depends(require_complaints("complaints.admin"))]
ComplaintsSuper = Annotated[User, Depends(require_complaints("complaints.super"))]
