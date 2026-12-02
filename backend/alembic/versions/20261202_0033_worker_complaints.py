"""Worker Complaint Portal: sites, categories, complaints, timeline, corrective actions, evidence files.

Revision ID: 20261202_0033
Revises: 20261123_0032
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261202_0033"
down_revision: str | None = "20261123_0032"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)
JSONB = postgresql.JSONB(astext_type=sa.Text())


def _base_columns() -> list[sa.Column]:
    return [
        sa.Column("id", UUID, primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "complaint_sites",
        *_base_columns(),
        sa.Column("name", sa.String(160), nullable=False, unique=True),
        sa.Column("code", sa.String(32), nullable=False, unique=True),
        sa.Column("region", sa.String(120), nullable=False, server_default=""),
        sa.Column("coordinators", JSONB, nullable=False, server_default="[]"),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer, nullable=False, server_default="0"),
    )
    op.create_index("ix_complaint_sites_code", "complaint_sites", ["code"])

    op.create_table(
        "complaint_categories",
        *_base_columns(),
        sa.Column("key", sa.String(40), nullable=False, unique=True),
        sa.Column("labels", JSONB, nullable=False, server_default="{}"),
        sa.Column("icon", sa.String(30), nullable=False, server_default="message"),
        sa.Column("default_priority", sa.String(10), nullable=False, server_default="medium"),
        sa.Column("response_hours", sa.Integer, nullable=False, server_default="24"),
        sa.Column("resolve_hours", sa.Integer, nullable=False, server_default="168"),
        sa.Column("is_sensitive", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer, nullable=False, server_default="0"),
    )

    op.create_table(
        "complaints",
        *_base_columns(),
        sa.Column("seq", sa.BigInteger, sa.Identity(always=False), nullable=False, unique=True),
        sa.Column("tracking_code", sa.String(16), nullable=False, unique=True),
        sa.Column("visibility", sa.String(14), nullable=False, server_default="named"),
        sa.Column("reporter_name", sa.String(160)),
        sa.Column("employee_id", sa.String(40)),
        sa.Column("phone", sa.String(40)),
        sa.Column("nationality", sa.String(60)),
        sa.Column("job_title", sa.String(80)),
        sa.Column("language", sa.String(5), nullable=False, server_default="en"),
        sa.Column("site_id", UUID, sa.ForeignKey("complaint_sites.id", ondelete="SET NULL")),
        sa.Column("site_name", sa.String(160), nullable=False, server_default=""),
        sa.Column("category", sa.String(40), nullable=False, server_default="other"),
        sa.Column("subject", sa.String(200), nullable=False, server_default=""),
        sa.Column("description", sa.Text, nullable=False, server_default=""),
        sa.Column("accused_name", sa.String(160)),
        sa.Column("accused_role", sa.String(40)),
        sa.Column("incident_date", sa.Date),
        sa.Column("incident_location", sa.String(200)),
        sa.Column("witnesses", sa.Text),
        sa.Column("desired_outcome", sa.Text),
        sa.Column("is_ongoing", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("safety_risk", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("has_evidence", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("priority", sa.String(10), nullable=False, server_default="medium"),
        sa.Column("status", sa.String(20), nullable=False, server_default="new"),
        sa.Column("restricted", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("source", sa.String(14), nullable=False, server_default="web"),
        sa.Column("tags", JSONB, nullable=False, server_default="[]"),
        sa.Column("assigned_to_id", UUID, sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("response_due_at", sa.DateTime(timezone=True)),
        sa.Column("due_at", sa.DateTime(timezone=True)),
        sa.Column("first_response_at", sa.DateTime(timezone=True)),
        sa.Column("resolved_at", sa.DateTime(timezone=True)),
        sa.Column("closed_at", sa.DateTime(timezone=True)),
        sa.Column("last_activity_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reporter_replied", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("escalation_level", sa.Integer, nullable=False, server_default="0"),
        sa.Column("escalated_at", sa.DateTime(timezone=True)),
        sa.Column("outcome", sa.String(30)),
        sa.Column("resolution_summary", sa.Text),
        sa.Column("reporter_summary", sa.Text),
        sa.Column("satisfaction_rating", sa.Integer),
        sa.Column("satisfaction_comment", sa.Text),
        sa.Column("reopen_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("duplicate_of_id", UUID, sa.ForeignKey("complaints.id", ondelete="SET NULL")),
        sa.Column("ip_hash", sa.String(64)),
        sa.Column("archived_at", sa.DateTime(timezone=True)),
        sa.Column("created_by_id", UUID),
    )
    op.create_index("ix_complaints_status", "complaints", ["status"])
    op.create_index("ix_complaints_created_at", "complaints", ["created_at"])
    op.create_index("ix_complaints_assigned_to_id", "complaints", ["assigned_to_id"])

    op.create_table(
        "complaint_events",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("complaint_id", UUID, sa.ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(24), nullable=False),
        sa.Column("actor_id", UUID),
        sa.Column("actor_label", sa.String(160), nullable=False, server_default="System"),
        sa.Column("body", sa.Text, nullable=False, server_default=""),
        sa.Column("is_public", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("meta", JSONB, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_complaint_events_complaint_id", "complaint_events", ["complaint_id"])

    op.create_table(
        "complaint_actions",
        *_base_columns(),
        sa.Column("complaint_id", UUID, sa.ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text, nullable=False, server_default=""),
        sa.Column("action_type", sa.String(30), nullable=False, server_default="other"),
        sa.Column("owner_id", UUID, sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("due_date", sa.Date),
        sa.Column("status", sa.String(14), nullable=False, server_default="open"),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.Column("created_by_id", UUID),
    )
    op.create_index("ix_complaint_actions_complaint_id", "complaint_actions", ["complaint_id"])

    op.create_table(
        "complaint_files",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("complaint_id", UUID, sa.ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False),
        sa.Column("filename", sa.String(200), nullable=False),
        sa.Column("mime", sa.String(80), nullable=False),
        sa.Column("size", sa.Integer, nullable=False),
        sa.Column("data", sa.LargeBinary, nullable=False),
        sa.Column("uploaded_by", sa.String(10), nullable=False, server_default="reporter"),
        sa.Column("uploader_id", UUID),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_complaint_files_complaint_id", "complaint_files", ["complaint_id"])


def downgrade() -> None:
    op.drop_table("complaint_files")
    op.drop_table("complaint_actions")
    op.drop_table("complaint_events")
    op.drop_table("complaints")
    op.drop_table("complaint_categories")
    op.drop_table("complaint_sites")
