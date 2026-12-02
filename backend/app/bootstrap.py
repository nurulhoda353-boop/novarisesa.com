from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import engine
from app.core.security import hash_password
from app.services.complaints_seed import ensure_complaint_seed
from app.models import (
    Permission,
    Requirement,
    RequirementContact,
    RequirementStatus,
    RequirementTranslation,
    Role,
    User,
)

CMS_PERMISSIONS = {
    "cms.view": "View the CMS dashboard",
    "cms.publish": "Publish website content",
    "cms.manage_content": "Create and edit website content",
    "cms.manage_media": "Upload and manage media assets",
    "cms.manage_inbox": "Manage contact, RFQ, and application submissions",
    "cms.manage_settings": "Manage website configuration",
    "cms.manage_users": "Manage dashboard users and roles",
    "cms.manage_security": "Reset passwords and revoke dashboard sessions",
    "cms.view_audit": "View security and account activity logs",
    "novafin.view": "View the NovaFin accounting dashboard",
    "novafin.manage": "Create and edit NovaFin items, customers, vendors, invoices, and purchases",
    "novafin.payroll": "View and run NovaFin payroll (employees, salary slips)",
    "novafin.close_period": "Lock accounting months, close fiscal years and write off bad debts",
    "novafin.reopen_period": "Unlock a locked month or reopen a closed fiscal year",
    "muqeem.view": "View Muqeem resident records",
    "muqeem.manage": "Enter, edit and archive Muqeem resident records",
    "muqeem.admin": "Permanently delete, bulk-import and view the history of Muqeem records, and manage Muqeem Editors and Admins",
    "muqeem.super": "Create and manage Muqeem Super Admins",
    "complaints.view": "View worker complaints (identity of the reporter stays hidden)",
    "complaints.manage": "Handle worker complaints: assign, reply, change status, record actions",
    "complaints.admin": "See restricted complaints and reporter identity, configure sites and categories, reports, archive and delete",
    "complaints.super": "Manage who can use the Worker Complaint Portal",
}

ROLE_PERMISSIONS = {
    "super_admin": set(CMS_PERMISSIONS),
    "admin": {
        "cms.view",
        "cms.publish",
        "cms.manage_content",
        "cms.manage_media",
        "cms.manage_inbox",
        "cms.manage_settings",
        "cms.manage_users",
        "novafin.view",
        "novafin.manage",
        "novafin.payroll",
        "novafin.close_period",
        "novafin.reopen_period",
        "muqeem.view",
        "muqeem.manage",
        "muqeem.admin",
        "complaints.view",
        "complaints.manage",
        "complaints.admin",
    },
    "accountant": {
        "novafin.view",
        "novafin.manage",
    },
    "finance_manager": {
        "novafin.view",
        "novafin.manage",
        "novafin.close_period",
    },
    "editor": {
        "cms.view",
        "cms.manage_content",
        "cms.manage_media",
    },
    "muqeem_editor": {"muqeem.view", "muqeem.manage"},
    "muqeem_admin": {"muqeem.view", "muqeem.manage", "muqeem.admin"},
    "muqeem_super_admin": {"muqeem.view", "muqeem.manage", "muqeem.admin", "muqeem.super"},
    "complaints_viewer": {"complaints.view"},
    "complaints_handler": {"complaints.view", "complaints.manage"},
    "complaints_admin": {"complaints.view", "complaints.manage", "complaints.admin"},
    "complaints_super_admin": {"complaints.view", "complaints.manage", "complaints.admin", "complaints.super"},
}

ROLE_DESCRIPTIONS = {
    "super_admin": "Full developer-level access, security and team administration",
    "admin": "Publish content, manage enquiries, settings, and Admin or Editor accounts",
    "editor": "Create and edit website content and media without publishing",
    "accountant": "NovaFin: enter invoices, bills, receipts and vouchers (no payroll, no period closing)",
    "finance_manager": "NovaFin: everything an Accountant does, plus lock months, close years and write off bad debts",
    "muqeem_editor": "Muqeem Control Editor: view, enter, edit and archive resident reports",
    "muqeem_admin": "Muqeem Control Admin: everything an Editor does, plus import, history, permanent delete and adding Editors and Admins",
    "muqeem_super_admin": "Muqeem Control Super Admin: everything an Admin does, plus creating and managing Super Admins",
    "complaints_viewer": "Worker Complaints Viewer: read-only, reporter identity hidden",
    "complaints_handler": "Worker Complaints Handler: reply to workers, change status, record corrective actions",
    "complaints_admin": "Worker Complaints Admin: restricted cases, reporter identity, reports, sites, categories",
    "complaints_super_admin": "Worker Complaints Super Admin: everything an Admin does, plus managing the team",
}

INITIAL_REQUIREMENTS = [
    {
        "code": "6g-welder-madina",
        "position": "6G Welder",
        "headcount": 10,
        "location": "Madinah Region, KSA",
        "project_name": "Madina Aramco Project",
        "approval": "Aramco Approved",
        "documents": ["Valid Iqama", "Medical Insurance"],
    },
    {
        "code": "multi-welder-madina",
        "position": "Multi Welder",
        "headcount": 10,
        "location": "Madinah Region, KSA",
        "project_name": "Madina Aramco Project",
        "approval": "Aramco Approved",
        "documents": ["Valid Iqama", "Medical Insurance"],
    },
    {
        "code": "electrical-grounding-foreman-qassim",
        "position": "Electrical Grounding Foreman",
        "headcount": 2,
        "location": "Qassim Region, KSA",
        "project_name": "Qassim-1 Project",
        "approval": None,
        "documents": ["Valid Iqama"],
    },
]


def seed_requirements(db: Session) -> None:
    for seed in INITIAL_REQUIREMENTS:
        existing = db.scalar(select(Requirement).where(Requirement.code == seed["code"]))
        if existing is not None:
            continue
        item = Requirement(
            code=seed["code"],
            status=RequirementStatus.URGENT,
            headcount=seed["headcount"],
            location=seed["location"],
            project_name=seed["project_name"],
            rate_currency="SAR",
            rate_unit="hour",
        )
        db.add(item)
        db.flush()
        db.add(
            RequirementTranslation(
                requirement_id=item.id,
                locale="en",
                position=seed["position"],
                approval=seed["approval"],
                duration="Long Term",
                salary_cycle="Monthly",
                food="Provided by company",
                accommodation="Provided by company",
                documents=seed["documents"],
            )
        )
        for number in ("966578753016", "966569727122"):
            db.add(
                RequirementContact(
                    requirement_id=item.id,
                    display_phone=f"+{number}",
                    phone_e164=number,
                    has_whatsapp=True,
                )
            )


def bootstrap() -> None:
    with Session(engine) as db, db.begin():
        permissions: list[Permission] = []
        for code, description in CMS_PERMISSIONS.items():
            permission = db.scalar(select(Permission).where(Permission.code == code))
            if permission is None:
                permission = Permission(code=code, description=description)
                db.add(permission)
                db.flush()
            permissions.append(permission)

        legacy_owner = db.scalar(select(Role).where(Role.name == "owner"))
        super_admin = db.scalar(select(Role).where(Role.name == "super_admin"))
        if legacy_owner is not None and super_admin is None:
            legacy_owner.name = "super_admin"
            super_admin = legacy_owner

        roles: dict[str, Role] = {}
        for role_name, description in ROLE_DESCRIPTIONS.items():
            role = db.scalar(select(Role).where(Role.name == role_name))
            if role is None:
                role = Role(name=role_name, description=description, is_system=True)
                db.add(role)
                db.flush()
            role.description = description
            role.is_system = True
            role.permissions = [item for item in permissions if item.code in ROLE_PERMISSIONS[role_name]]
            roles[role_name] = role
        seed_requirements(db)
        ensure_complaint_seed(db)

        if not settings.INITIAL_ADMIN_EMAIL or not settings.INITIAL_ADMIN_PASSWORD:
            return

        admin = db.scalar(select(User).where(User.email == settings.INITIAL_ADMIN_EMAIL.lower()))
        if admin is None:
            admin = User(
                email=settings.INITIAL_ADMIN_EMAIL.lower(),
                password_hash=hash_password(settings.INITIAL_ADMIN_PASSWORD),
                full_name="NOVARISE Owner",
                is_active=True,
                is_verified=True,
            )
            db.add(admin)
            db.flush()
        elif settings.INITIAL_ADMIN_RESET_PASSWORD:
            admin.password_hash = hash_password(settings.INITIAL_ADMIN_PASSWORD)
            admin.is_active = True
        if roles["super_admin"] not in admin.roles:
            admin.roles = [roles["super_admin"]]


if __name__ == "__main__":
    bootstrap()
