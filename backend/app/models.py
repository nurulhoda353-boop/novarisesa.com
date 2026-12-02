import secrets
import uuid
from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Identity,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class PublishStatus(StrEnum):
    DRAFT = "draft"
    PUBLISHED = "published"
    ARCHIVED = "archived"


class SubmissionStatus(StrEnum):
    NEW = "new"
    IN_REVIEW = "in_review"
    CONTACTED = "contacted"
    QUALIFIED = "qualified"
    CLOSED = "closed"
    SPAM = "spam"


class RequirementStatus(StrEnum):
    DRAFT = "draft"
    ACTIVE = "active"
    URGENT = "urgent"
    CLOSED = "closed"


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class UUIDMixin:
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )


user_roles = Table(
    "user_roles",
    Base.metadata,
    Column("user_id", UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("role_id", UUID(as_uuid=True), ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
)

role_permissions = Table(
    "role_permissions",
    Base.metadata,
    Column("role_id", UUID(as_uuid=True), ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
    Column(
        "permission_id",
        UUID(as_uuid=True),
        ForeignKey("permissions.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)

post_tags = Table(
    "post_tags",
    Base.metadata,
    Column("post_id", UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", UUID(as_uuid=True), ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class User(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str]
    full_name: Mapped[str] = mapped_column(String(160))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false"), nullable=False
    )
    password_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    roles: Mapped[list["Role"]] = relationship(secondary=user_roles, back_populates="users")


class Role(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "roles"

    name: Mapped[str] = mapped_column(String(80), unique=True)
    description: Mapped[str | None] = mapped_column(Text)
    is_system: Mapped[bool] = mapped_column(Boolean, default=False)
    users: Mapped[list[User]] = relationship(secondary=user_roles, back_populates="roles")
    permissions: Mapped[list["Permission"]] = relationship(secondary=role_permissions, back_populates="roles")


class Permission(UUIDMixin, Base):
    __tablename__ = "permissions"

    code: Mapped[str] = mapped_column(String(120), unique=True)
    description: Mapped[str | None] = mapped_column(Text)
    roles: Mapped[list[Role]] = relationship(secondary=role_permissions, back_populates="permissions")


class RefreshToken(UUIDMixin, Base):
    __tablename__ = "refresh_tokens"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    ip_address: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None] = mapped_column(Text)


class MailAccount(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "mail_accounts"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True
    )
    address: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(160), default="")
    avatar_url: Mapped[str | None] = mapped_column(String(1000))
    credential_ciphertext: Mapped[str] = mapped_column(Text)
    credential_type: Mapped[str] = mapped_column(String(32), default="app_password")
    hostinger_order_id: Mapped[str | None] = mapped_column(String(80), index=True)
    hostinger_mailbox_id: Mapped[str | None] = mapped_column(String(80), index=True)
    cache_ttl_days: Mapped[int] = mapped_column(Integer, default=30)
    signature: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_connected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # "admin" mailboxes can switch into any "member" mailbox without its
    # password, reset any member's password/profile, and see every
    # mailbox's audit trail. A "member" mailbox can only read/send its own
    # mail and must route password/name/avatar changes through a
    # MailChangeRequest for an admin to approve. See docs/NOVARISE_MAIL.md.
    role: Mapped[str] = mapped_column(String(20), default="member")
    # A member's day-to-day Novamail login secret, separate from
    # credential_ciphertext (the real Hostinger mailbox password IMAP/SMTP
    # actually uses). Null until an admin sets one via the admin panel -
    # until then, login() falls back to verifying the real Hostinger
    # password directly, same as before this existed. Once set, resetting
    # it never touches the real mailbox password, so the admin can hand
    # out a fresh Novamail login without disturbing the mailbox's real
    # credential (which mail_client still uses to actually fetch/send).
    novamail_password_hash: Mapped[str | None] = mapped_column(Text)
    # Which real mailbox service this address's IMAP/SMTP traffic actually
    # goes to - "hostinger" (the default; hostinger_order_id/mailbox_id are
    # only meaningful for these) or "google" (a Google Workspace mailbox on
    # the same domain, connected via an app password - credential_ciphertext
    # holds that instead of a Hostinger mailbox password, and Hostinger-only
    # admin features like aliases/forwarders/autoreply don't apply).
    provider: Mapped[str] = mapped_column(String(20), default="hostinger")


class MailChangeRequest(UUIDMixin, Base):
    """A member-submitted password/display-name/avatar change awaiting
    admin approval - members can't apply these directly. `payload_ciphertext`
    holds an encrypted pending password (same cipher as mailbox credentials);
    `payload_text` holds a pending display name; `payload_url` holds an
    already-uploaded pending avatar file. Exactly one of the three is set,
    matching `request_type`."""

    __tablename__ = "mail_change_requests"

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="CASCADE"), index=True
    )
    request_type: Mapped[str] = mapped_column(String(20))
    payload_ciphertext: Mapped[str | None] = mapped_column(Text)
    payload_text: Mapped[str | None] = mapped_column(String(500))
    payload_url: Mapped[str | None] = mapped_column(String(1000))
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    rejection_reason: Mapped[str | None] = mapped_column(String(500))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by_account_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class MailAuditLog(UUIDMixin, Base):
    """Every admin action against a mailbox - a switch, a password reset, a
    change-request decision - so the admin panel can show "who did what to
    whom, when" across all mailboxes, not just the acting admin's own."""

    __tablename__ = "mail_audit_log"

    actor_account_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="SET NULL"), index=True
    )
    target_account_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="SET NULL"), index=True
    )
    action: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class MailMessageCache(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "mail_message_cache"
    __table_args__ = (
        UniqueConstraint("account_id", "folder", "remote_uid", name="uq_mail_cache_remote_message"),
        Index("ix_mail_cache_account_received", "account_id", "received_at"),
    )

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="CASCADE"), index=True
    )
    folder: Mapped[str] = mapped_column(String(500))
    remote_uid: Mapped[int] = mapped_column(BigInteger)
    message_id: Mapped[str | None] = mapped_column(String(1000), index=True)
    subject: Mapped[str] = mapped_column(Text, default="")
    sender: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    recipients: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    preview: Mapped[str] = mapped_column(Text, default="")
    flags: Mapped[list[str]] = mapped_column(JSONB, default=list)
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    size_bytes: Mapped[int | None] = mapped_column(BigInteger)
    body_ciphertext: Mapped[str | None] = mapped_column(Text)
    retained_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)


class MailContact(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "mail_contacts"
    __table_args__ = (UniqueConstraint("account_id", "email", name="uq_mail_contact_email"),)

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="CASCADE"), index=True
    )
    email: Mapped[str] = mapped_column(String(320))
    display_name: Mapped[str] = mapped_column(String(160), default="")
    phone: Mapped[str | None] = mapped_column(String(40))
    company: Mapped[str | None] = mapped_column(String(255))
    avatar_url: Mapped[str | None] = mapped_column(String(1000))
    is_favorite: Mapped[bool] = mapped_column(Boolean, default=False)


class MailDraft(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "mail_drafts"

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="CASCADE"), index=True
    )
    recipients: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    subject: Mapped[str] = mapped_column(Text, default="")
    text_body: Mapped[str] = mapped_column(Text, default="")
    html_body: Mapped[str | None] = mapped_column(Text)
    attachments: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)


class MailSnooze(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "mail_snoozes"

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="CASCADE"), index=True
    )
    message_id: Mapped[str] = mapped_column(String(1000))
    subject: Mapped[str] = mapped_column(String(998), default="")
    original_folder: Mapped[str] = mapped_column(String(500))
    snoozed_folder: Mapped[str] = mapped_column(String(500))
    wake_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    # Set both on a real wake (last_error NULL) and once the poll loop gives
    # up retrying (last_error set) - either way it stops being retried; see
    # mail_snooze.MAX_WAKE_ATTEMPTS.
    woken_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(Text)


class MailScheduledSend(UUIDMixin, TimestampMixin, Base):
    """A compose that hasn't gone out over SMTP yet - either because the
    user picked "Send later" (send_at in the future) or because it's still
    inside the client-side "Undo send" delay window (send_at a few seconds
    out). scheduled_send_loop (app.services.mail_scheduled_send) polls for
    due, not-yet-sent rows the same way mail_snooze's loop wakes snoozed
    messages."""

    __tablename__ = "mail_scheduled_sends"

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="CASCADE"), index=True
    )
    subject: Mapped[str] = mapped_column(String(998), default="")
    to_addresses: Mapped[list[str]] = mapped_column(JSONB, default=list)
    # The full SendMailRequest (to/cc/bcc/subject/text_body/html_body/
    # reply_to_message_id/attachments/from_address) as JSON, replayed
    # as-is into HostingerMailboxClient.send() once due.
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB)
    send_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Bumped on every failed send attempt; once it reaches
    # mail_scheduled_send.MAX_SEND_ATTEMPTS the poll loop sets cancelled_at
    # itself (distinguishable from a user cancel by last_error being set)
    # instead of retrying a permanently-broken credential every 5s forever.
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(Text)


class MailRule(UUIDMixin, TimestampMixin, Base):
    """A filter applied to new INBOX mail by the IMAP watcher (see
    mail_watcher.MailboxWatcher._apply_rules) — first enabled rule whose
    conditions match wins and the message is moved to destination_folder."""

    __tablename__ = "mail_rules"

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(160), default="")
    from_contains: Mapped[str | None] = mapped_column(String(255))
    subject_contains: Mapped[str | None] = mapped_column(String(255))
    destination_folder: Mapped[str] = mapped_column(String(500))
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class MailDevice(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "mail_devices"
    __table_args__ = (UniqueConstraint("account_id", "installation_id", name="uq_mail_device_installation"),)

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("mail_accounts.id", ondelete="CASCADE"), index=True
    )
    installation_id: Mapped[str] = mapped_column(String(255))
    platform: Mapped[str] = mapped_column(String(32))
    device_name: Mapped[str | None] = mapped_column(String(255))
    apns_token: Mapped[str | None] = mapped_column(Text)
    notifications_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RateLimitEvent(UUIDMixin, Base):
    __tablename__ = "rate_limit_events"
    __table_args__ = (
        Index("ix_rate_limit_events_lookup", "scope", "key_hash", "created_at"),
        Index("ix_rate_limit_events_created_at", "created_at"),
    )

    scope: Mapped[str] = mapped_column(String(80))
    key_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class MediaAsset(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "media_assets"

    storage_key: Mapped[str] = mapped_column(String(500), unique=True)
    public_url: Mapped[str] = mapped_column(String(1000))
    file_name: Mapped[str] = mapped_column(String(255))
    mime_type: Mapped[str] = mapped_column(String(150))
    size_bytes: Mapped[int] = mapped_column(Integer)
    width: Mapped[int | None]
    height: Mapped[int | None]
    alt_text: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)
    folder: Mapped[str | None] = mapped_column(String(255), index=True)
    uploaded_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class AppRelease(UUIDMixin, TimestampMixin, Base):
    """The current build for one distributed app (Novamail, and whatever
    comes after it), keyed by a slug. One row per slug — uploading a new
    build replaces the previous file and row in place rather than
    accumulating history, matching the "always the latest" apps page."""

    __tablename__ = "app_releases"

    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160))
    version: Mapped[str] = mapped_column(String(40))
    platform: Mapped[str] = mapped_column(String(20), default="android")
    storage_key: Mapped[str] = mapped_column(String(500))
    file_url: Mapped[str] = mapped_column(String(1000))
    file_size: Mapped[int] = mapped_column(Integer)
    release_notes: Mapped[str | None] = mapped_column(Text)


class SiteSetting(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "site_settings"
    __table_args__ = (UniqueConstraint("group_name", "key", name="uq_site_settings_group_key"),)

    group_name: Mapped[str] = mapped_column(String(80), index=True)
    key: Mapped[str] = mapped_column(String(120))
    value: Mapped[Any] = mapped_column(JSONB)
    is_public: Mapped[bool] = mapped_column(Boolean, default=True)


class Page(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "pages"

    slug: Mapped[str] = mapped_column(String(180), unique=True)
    template: Mapped[str] = mapped_column(String(80), default="standard")
    status: Mapped[PublishStatus] = mapped_column(
        Enum(PublishStatus, name="publish_status", values_callable=lambda e: [x.value for x in e]),
        default=PublishStatus.DRAFT,
    )
    sections: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    translations: Mapped[list["PageTranslation"]] = relationship(
        back_populates="page", cascade="all, delete-orphan"
    )


class PageTranslation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "page_translations"
    __table_args__ = (UniqueConstraint("page_id", "locale", name="uq_page_translation_locale"),)

    page_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("pages.id", ondelete="CASCADE"))
    locale: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(255))
    meta_title: Mapped[str | None] = mapped_column(String(255))
    meta_description: Mapped[str | None] = mapped_column(Text)
    content: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    page: Mapped[Page] = relationship(back_populates="translations")


class NavigationItem(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "navigation_items"

    location: Mapped[str] = mapped_column(String(40), index=True)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("navigation_items.id", ondelete="CASCADE"))
    label: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)
    url: Mapped[str] = mapped_column(String(500))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_visible: Mapped[bool] = mapped_column(Boolean, default=True)


class Service(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "services"

    slug: Mapped[str] = mapped_column(String(180), unique=True)
    number: Mapped[str | None] = mapped_column(String(20))
    icon: Mapped[str | None] = mapped_column(String(80))
    hero_media_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )
    status: Mapped[PublishStatus] = mapped_column(
        Enum(
            PublishStatus,
            name="publish_status",
            create_type=False,
            values_callable=lambda e: [x.value for x in e],
        ),
        default=PublishStatus.DRAFT,
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    stats: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    capabilities: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    process: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    certifications: Mapped[list[str]] = mapped_column(JSONB, default=list)
    portfolio: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    translations: Mapped[list["ServiceTranslation"]] = relationship(
        back_populates="service", cascade="all, delete-orphan"
    )


class ServiceTranslation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "service_translations"
    __table_args__ = (UniqueConstraint("service_id", "locale", name="uq_service_translation_locale"),)

    service_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"))
    locale: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(255))
    eyebrow: Mapped[str | None] = mapped_column(String(255))
    tagline: Mapped[str | None] = mapped_column(Text)
    lead: Mapped[str | None] = mapped_column(Text)
    intro: Mapped[str | None] = mapped_column(Text)
    meta_title: Mapped[str | None] = mapped_column(String(255))
    meta_description: Mapped[str | None] = mapped_column(Text)
    sub_services: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    faqs: Mapped[list[dict[str, str]]] = mapped_column(JSONB, default=list)
    service: Mapped[Service] = relationship(back_populates="translations")


class ServiceDraft(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "service_drafts"
    __table_args__ = (UniqueConstraint("service_id", name="uq_service_draft_service"),)

    service_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("services.id", ondelete="CASCADE"), nullable=False
    )
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)


class Project(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "projects"

    slug: Mapped[str] = mapped_column(String(180), unique=True)
    client_name: Mapped[str | None] = mapped_column(String(255))
    location: Mapped[str | None] = mapped_column(String(255))
    started_on: Mapped[date | None] = mapped_column(Date)
    completed_on: Mapped[date | None] = mapped_column(Date)
    status: Mapped[PublishStatus] = mapped_column(
        Enum(
            PublishStatus,
            name="publish_status",
            create_type=False,
            values_callable=lambda e: [x.value for x in e],
        ),
        default=PublishStatus.DRAFT,
    )
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    featured_media_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )
    hero_media_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )
    facts: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    translations: Mapped[list["ProjectTranslation"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )


class ProjectTranslation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "project_translations"
    __table_args__ = (UniqueConstraint("project_id", "locale", name="uq_project_translation_locale"),)

    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    locale: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(255))
    summary: Mapped[str | None] = mapped_column(Text)
    scope: Mapped[str | None] = mapped_column(Text)
    body: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    meta_title: Mapped[str | None] = mapped_column(String(255))
    meta_description: Mapped[str | None] = mapped_column(Text)
    project: Mapped[Project] = relationship(back_populates="translations")


class ProjectMedia(UUIDMixin, Base):
    __tablename__ = "project_media"
    __table_args__ = (UniqueConstraint("project_id", "media_id", name="uq_project_media"),)

    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    media_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("media_assets.id", ondelete="CASCADE"))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class ProjectDraft(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "project_drafts"
    __table_args__ = (UniqueConstraint("project_id", name="uq_project_draft_project"),)

    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)


class Category(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "categories"

    slug: Mapped[str] = mapped_column(String(180), unique=True)
    name: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)


class Tag(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "tags"

    slug: Mapped[str] = mapped_column(String(180), unique=True)
    name: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)


class Post(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "posts"

    slug: Mapped[str] = mapped_column(String(180), unique=True)
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("categories.id", ondelete="SET NULL"), index=True
    )
    author_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    featured_media_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )
    status: Mapped[PublishStatus] = mapped_column(
        Enum(
            PublishStatus,
            name="publish_status",
            create_type=False,
            values_callable=lambda e: [x.value for x in e],
        ),
        default=PublishStatus.DRAFT,
    )
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    tags: Mapped[list[Tag]] = relationship(secondary=post_tags)
    category: Mapped["Category | None"] = relationship()
    translations: Mapped[list["PostTranslation"]] = relationship(
        back_populates="post", cascade="all, delete-orphan"
    )


class PostTranslation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "post_translations"
    __table_args__ = (UniqueConstraint("post_id", "locale", name="uq_post_translation_locale"),)

    post_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("posts.id", ondelete="CASCADE"))
    locale: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(255))
    excerpt: Mapped[str | None] = mapped_column(Text)
    body: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    meta_title: Mapped[str | None] = mapped_column(String(255))
    meta_description: Mapped[str | None] = mapped_column(Text)
    post: Mapped[Post] = relationship(back_populates="translations")


class PostDraft(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "post_drafts"
    __table_args__ = (UniqueConstraint("post_id", name="uq_post_draft_post"),)

    post_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("posts.id", ondelete="CASCADE"), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)


class Event(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "events"

    slug: Mapped[str] = mapped_column(String(180), unique=True)
    featured_media_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )
    starts_on: Mapped[date | None] = mapped_column(Date)
    ends_on: Mapped[date | None] = mapped_column(Date)
    status: Mapped[PublishStatus] = mapped_column(
        Enum(
            PublishStatus,
            name="publish_status",
            create_type=False,
            values_callable=lambda e: [x.value for x in e],
        ),
        default=PublishStatus.DRAFT,
    )
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    translations: Mapped[list["EventTranslation"]] = relationship(
        back_populates="event", cascade="all, delete-orphan"
    )


class EventTranslation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "event_translations"
    __table_args__ = (UniqueConstraint("event_id", "locale", name="uq_event_translation_locale"),)

    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    locale: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(255))
    event_type: Mapped[str | None] = mapped_column(String(40))
    location: Mapped[str | None] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(Text)
    date_display: Mapped[str | None] = mapped_column(String(120))
    body: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    meta_title: Mapped[str | None] = mapped_column(String(255))
    meta_description: Mapped[str | None] = mapped_column(Text)
    event: Mapped[Event] = relationship(back_populates="translations")


class EventDraft(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "event_drafts"
    __table_args__ = (UniqueConstraint("event_id", name="uq_event_draft_event"),)

    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)


class FaqItem(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "faq_items"

    slug: Mapped[str] = mapped_column(String(180), unique=True)
    status: Mapped[PublishStatus] = mapped_column(
        Enum(
            PublishStatus,
            name="publish_status",
            create_type=False,
            values_callable=lambda e: [x.value for x in e],
        ),
        default=PublishStatus.DRAFT,
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    translations: Mapped[list["FaqItemTranslation"]] = relationship(
        back_populates="faq_item", cascade="all, delete-orphan"
    )


class FaqItemTranslation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "faq_item_translations"
    __table_args__ = (UniqueConstraint("faq_item_id", "locale", name="uq_faq_item_translation_locale"),)

    faq_item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("faq_items.id", ondelete="CASCADE"))
    locale: Mapped[str] = mapped_column(String(10))
    question: Mapped[str] = mapped_column(String(500))
    answer: Mapped[str] = mapped_column(Text)
    faq_item: Mapped[FaqItem] = relationship(back_populates="translations")


class Requirement(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "requirements"

    code: Mapped[str] = mapped_column(String(80), unique=True)
    status: Mapped[RequirementStatus] = mapped_column(
        Enum(
            RequirementStatus,
            name="requirement_status",
            values_callable=lambda e: [x.value for x in e],
        ),
        default=RequirementStatus.DRAFT,
    )
    headcount: Mapped[int] = mapped_column(Integer)
    rate_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    rate_currency: Mapped[str] = mapped_column(String(3), default="SAR")
    rate_unit: Mapped[str | None] = mapped_column(String(40))
    location: Mapped[str | None] = mapped_column(String(255))
    project_name: Mapped[str | None] = mapped_column(String(255))
    opens_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closes_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    translations: Mapped[list["RequirementTranslation"]] = relationship(
        back_populates="requirement", cascade="all, delete-orphan"
    )
    contacts: Mapped[list["RequirementContact"]] = relationship(
        back_populates="requirement", cascade="all, delete-orphan"
    )
    applications: Mapped[list["RequirementApplication"]] = relationship(back_populates="requirement")


class RequirementTranslation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "requirement_translations"
    __table_args__ = (UniqueConstraint("requirement_id", "locale", name="uq_requirement_translation_locale"),)

    requirement_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("requirements.id", ondelete="CASCADE"))
    locale: Mapped[str] = mapped_column(String(10))
    position: Mapped[str] = mapped_column(String(255))
    approval: Mapped[str | None] = mapped_column(String(255))
    duration: Mapped[str | None] = mapped_column(String(120))
    salary_cycle: Mapped[str | None] = mapped_column(String(120))
    food: Mapped[str | None] = mapped_column(String(255))
    accommodation: Mapped[str | None] = mapped_column(String(255))
    documents: Mapped[list[str]] = mapped_column(JSONB, default=list)
    description: Mapped[str | None] = mapped_column(Text)
    requirement: Mapped[Requirement] = relationship(back_populates="translations")


class RequirementContact(UUIDMixin, Base):
    __tablename__ = "requirement_contacts"

    requirement_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("requirements.id", ondelete="CASCADE"), index=True
    )
    display_phone: Mapped[str] = mapped_column(String(40))
    phone_e164: Mapped[str] = mapped_column(String(20))
    has_whatsapp: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    requirement: Mapped[Requirement] = relationship(back_populates="contacts")


class RequirementDraft(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "requirement_drafts"
    __table_args__ = (UniqueConstraint("requirement_id", name="uq_requirement_draft_requirement"),)

    requirement_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("requirements.id", ondelete="CASCADE"), nullable=False
    )
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)


class ContactSubmission(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "contact_submissions"

    name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(320), index=True)
    company: Mapped[str | None] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(40))
    subject: Mapped[str | None] = mapped_column(String(255))
    message: Mapped[str] = mapped_column(Text)
    status: Mapped[SubmissionStatus] = mapped_column(
        Enum(
            SubmissionStatus,
            name="submission_status",
            values_callable=lambda e: [x.value for x in e],
        ),
        default=SubmissionStatus.NEW,
        index=True,
    )
    source: Mapped[str] = mapped_column(String(80), default="website")
    locale: Mapped[str] = mapped_column(String(10), default="en")
    assigned_to_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    operational_status: Mapped[str] = mapped_column(String(24), default="pending", index=True)
    notification_status: Mapped[str] = mapped_column(String(32), default="not_required")
    notification_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    follow_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    response_summary: Mapped[str | None] = mapped_column(Text)
    converted_rfq_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("rfq_submissions.id", ondelete="SET NULL"), index=True
    )
    internal_notes: Mapped[str | None] = mapped_column(Text)
    ip_address: Mapped[str | None] = mapped_column(INET)
    # Set once a sales/CMS user links this enquiry to a NovaFin customer
    # record (see cms.py's link_novafin_customer) - lets the inbox show
    # "already in NovaFin" instead of a lead silently needing to be
    # re-typed by hand into the accounting system.
    novafin_customer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("novafin_customers.id", ondelete="SET NULL"), index=True
    )
    assigned_to: Mapped[User | None] = relationship(foreign_keys=[assigned_to_id])
    converted_rfq: Mapped["RFQSubmission | None"] = relationship(foreign_keys=[converted_rfq_id])
    novafin_customer: Mapped["NovaFinCustomer | None"] = relationship(foreign_keys=[novafin_customer_id])


class RFQSubmission(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "rfq_submissions"

    reference: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(320), index=True)
    company: Mapped[str] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(40))
    service: Mapped[str] = mapped_column(String(180))
    location: Mapped[str | None] = mapped_column(String(255))
    budget: Mapped[str | None] = mapped_column(String(120))
    timeline: Mapped[str | None] = mapped_column(String(120))
    scope: Mapped[str] = mapped_column(Text)
    attachments: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    status: Mapped[SubmissionStatus] = mapped_column(
        Enum(
            SubmissionStatus,
            name="submission_status",
            create_type=False,
            values_callable=lambda e: [x.value for x in e],
        ),
        default=SubmissionStatus.NEW,
        index=True,
    )
    assigned_to_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    operational_status: Mapped[str] = mapped_column(String(24), default="pending", index=True)
    commercial_stage: Mapped[str] = mapped_column(String(32), default="new", index=True)
    notification_status: Mapped[str] = mapped_column(String(32), default="not_required")
    notification_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    follow_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    meeting_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    qualification: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    proposal: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    internal_notes: Mapped[str | None] = mapped_column(Text)
    novafin_customer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("novafin_customers.id", ondelete="SET NULL"), index=True
    )
    assigned_to: Mapped[User | None] = relationship(foreign_keys=[assigned_to_id])
    novafin_customer: Mapped["NovaFinCustomer | None"] = relationship(foreign_keys=[novafin_customer_id])


class InboxActivity(UUIDMixin, Base):
    __tablename__ = "inbox_activities"
    __table_args__ = (Index("ix_inbox_activities_entity", "entity_type", "entity_id"),)

    entity_type: Mapped[str] = mapped_column(String(24))
    entity_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    action: Mapped[str] = mapped_column(String(80))
    note: Mapped[str | None] = mapped_column(Text)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class RequirementApplication(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "requirement_applications"

    requirement_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("requirements.id", ondelete="RESTRICT"), index=True
    )
    name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str | None] = mapped_column(String(320), index=True)
    phone: Mapped[str] = mapped_column(String(40))
    nationality: Mapped[str | None] = mapped_column(String(120))
    iqama_number: Mapped[str | None] = mapped_column(String(40))
    years_experience: Mapped[int | None]
    message: Mapped[str | None] = mapped_column(Text)
    resume_media_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )
    status: Mapped[SubmissionStatus] = mapped_column(
        Enum(
            SubmissionStatus,
            name="submission_status",
            create_type=False,
            values_callable=lambda e: [x.value for x in e],
        ),
        default=SubmissionStatus.NEW,
        index=True,
    )
    assigned_to_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    application_stage: Mapped[str] = mapped_column(String(40), default="new", index=True)
    operational_status: Mapped[str] = mapped_column(String(24), default="pending", index=True)
    notification_status: Mapped[str] = mapped_column(String(32), default="not_required")
    notification_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    internal_notes: Mapped[str | None] = mapped_column(Text)
    follow_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    interview_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    documents: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    requirement: Mapped[Requirement] = relationship(back_populates="applications")
    assigned_to: Mapped[User | None] = relationship(foreign_keys=[assigned_to_id])
    activities: Mapped[list["ApplicationActivity"]] = relationship(
        back_populates="application", cascade="all, delete-orphan"
    )


class ApplicationActivity(UUIDMixin, Base):
    __tablename__ = "application_activities"

    application_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("requirement_applications.id", ondelete="CASCADE"), index=True
    )
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    action: Mapped[str] = mapped_column(String(80))
    note: Mapped[str | None] = mapped_column(Text)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    application: Mapped[RequirementApplication] = relationship(back_populates="activities")


class NewsletterSubscriber(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "newsletter_subscribers"

    email: Mapped[str] = mapped_column(String(320), unique=True)
    locale: Mapped[str] = mapped_column(String(10), default="en")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    subscribed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    unsubscribed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    consent_ip: Mapped[str | None] = mapped_column(INET)


class AuditLog(UUIDMixin, Base):
    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_entity", "entity_type", "entity_id"),
        Index("ix_audit_logs_created_at", "created_at"),
    )

    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    action: Mapped[str] = mapped_column(String(80))
    entity_type: Mapped[str] = mapped_column(String(120))
    entity_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    before: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    after: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    ip_address: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# --- NovaFin (accounting / ERP module) ---


class NovaFinItemKind(StrEnum):
    PRODUCT = "product"
    SERVICE = "service"


class NovaFinInvoiceStatus(StrEnum):
    DRAFT = "draft"
    POSTED = "posted"
    CANCELLED = "cancelled"


class NovaFinCompanyProfile(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_company_profile"

    name: Mapped[str] = mapped_column(String(200), default="NOVARISE Trading and Contracting Company")
    vat_number: Mapped[str | None] = mapped_column(String(40))
    cr_number: Mapped[str | None] = mapped_column(String(40))
    phone: Mapped[str | None] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(String(320))
    address: Mapped[str | None] = mapped_column(Text)
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    vat_filing_frequency: Mapped[str] = mapped_column(String(12), default="quarterly")  # monthly | quarterly


class NovaFinItem(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_items"

    name: Mapped[str] = mapped_column(String(200), index=True)
    kind: Mapped[NovaFinItemKind] = mapped_column(
        Enum(NovaFinItemKind, name="novafin_item_kind", values_callable=lambda e: [x.value for x in e]),
        default=NovaFinItemKind.PRODUCT,
    )
    unit: Mapped[str] = mapped_column(String(40), default="Piece")
    cost: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    price: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    opening_qty: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=Decimal("0"))
    min_level: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=Decimal("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    stock_moves: Mapped[list["NovaFinStockMove"]] = relationship(back_populates="item")


class NovaFinCustomer(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_customers"

    name: Mapped[str] = mapped_column(String(200), index=True)
    phone: Mapped[str | None] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(String(320))
    city: Mapped[str | None] = mapped_column(String(120))
    vat_number: Mapped[str | None] = mapped_column(String(40))
    credit_limit: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    opening_balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # ZATCA standard (B2B) invoices need the buyer's registered details.
    name_ar: Mapped[str | None] = mapped_column(String(200))
    cr_number: Mapped[str | None] = mapped_column(String(40))
    street: Mapped[str | None] = mapped_column(String(200))
    building_no: Mapped[str | None] = mapped_column(String(20))
    district: Mapped[str | None] = mapped_column(String(120))
    postal_code: Mapped[str | None] = mapped_column(String(20))
    country: Mapped[str] = mapped_column(String(2), default="SA")
    payment_terms_days: Mapped[int] = mapped_column(Integer, default=0)


class NovaFinVendor(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_vendors"

    name: Mapped[str] = mapped_column(String(200), index=True)
    phone: Mapped[str | None] = mapped_column(String(40))
    city: Mapped[str | None] = mapped_column(String(120))
    vat_number: Mapped[str | None] = mapped_column(String(40))
    opening_balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    name_ar: Mapped[str | None] = mapped_column(String(200))
    cr_number: Mapped[str | None] = mapped_column(String(40))
    street: Mapped[str | None] = mapped_column(String(200))
    building_no: Mapped[str | None] = mapped_column(String(20))
    district: Mapped[str | None] = mapped_column(String(120))
    postal_code: Mapped[str | None] = mapped_column(String(20))
    country: Mapped[str] = mapped_column(String(2), default="SA")
    payment_terms_days: Mapped[int] = mapped_column(Integer, default=0)


class NovaFinInvoice(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_invoices"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_invoices_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_customers.id", ondelete="RESTRICT"), index=True
    )
    invoice_date: Mapped[date] = mapped_column(Date)
    mode: Mapped[str] = mapped_column(String(10), default="cash")
    status: Mapped[NovaFinInvoiceStatus] = mapped_column(
        Enum(
            NovaFinInvoiceStatus,
            name="novafin_invoice_status",
            values_callable=lambda e: [x.value for x in e],
        ),
        default=NovaFinInvoiceStatus.POSTED,
    )
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    tax_category: Mapped[str] = mapped_column(String(20), default="standard")  # standard | zero | exempt | out_of_scope
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    notes: Mapped[str | None] = mapped_column(Text)
    project_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_projects.id", ondelete="RESTRICT"), index=True)
    cost_center_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_cost_centers.id", ondelete="RESTRICT"))
    branch_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_branches.id", ondelete="RESTRICT"))
    corrects_invoice_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_invoices.id", ondelete="RESTRICT"))

    customer: Mapped[NovaFinCustomer] = relationship()
    lines: Mapped[list["NovaFinInvoiceLine"]] = relationship(
        back_populates="invoice", cascade="all, delete-orphan"
    )


class NovaFinInvoiceLine(UUIDMixin, Base):
    __tablename__ = "novafin_invoice_lines"

    invoice_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_invoices.id", ondelete="CASCADE"), index=True
    )
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    rate: Mapped[Decimal] = mapped_column(Numeric(14, 2))

    invoice: Mapped[NovaFinInvoice] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


class NovaFinPurchase(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_purchases"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_purchases_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    vendor_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_vendors.id", ondelete="RESTRICT"), index=True
    )
    purchase_date: Mapped[date] = mapped_column(Date)
    mode: Mapped[str] = mapped_column(String(10), default="cash")
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    tax_category: Mapped[str] = mapped_column(String(20), default="standard")  # standard | zero | exempt | out_of_scope
    supplier_invoice_no: Mapped[str | None] = mapped_column(String(60))
    supplier_invoice_date: Mapped[date | None] = mapped_column(Date)
    vat_recoverable: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    notes: Mapped[str | None] = mapped_column(Text)
    project_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_projects.id", ondelete="RESTRICT"), index=True)
    cost_center_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_cost_centers.id", ondelete="RESTRICT"))
    branch_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_branches.id", ondelete="RESTRICT"))

    vendor: Mapped[NovaFinVendor] = relationship()
    lines: Mapped[list["NovaFinPurchaseLine"]] = relationship(
        back_populates="purchase", cascade="all, delete-orphan"
    )


class NovaFinPurchaseLine(UUIDMixin, Base):
    __tablename__ = "novafin_purchase_lines"

    purchase_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_purchases.id", ondelete="CASCADE"), index=True
    )
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    rate: Mapped[Decimal] = mapped_column(Numeric(14, 2))

    purchase: Mapped[NovaFinPurchase] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


class NovaFinStockMove(UUIDMixin, Base):
    __tablename__ = "novafin_stock_moves"

    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="CASCADE"), index=True)
    delta: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    move_date: Mapped[date] = mapped_column(Date)
    reference: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    item: Mapped[NovaFinItem] = relationship(back_populates="stock_moves")


# --- NovaFin: sales flow (quotes / orders / deliveries / returns / credit notes) ---


class NovaFinQuote(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_quotes"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_quotes_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_customers.id", ondelete="RESTRICT"))
    quote_date: Mapped[date] = mapped_column(Date)
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    status: Mapped[str] = mapped_column(String(16), default="open")

    customer: Mapped[NovaFinCustomer] = relationship()
    lines: Mapped[list["NovaFinQuoteLine"]] = relationship(back_populates="quote", cascade="all, delete-orphan")


class NovaFinQuoteLine(UUIDMixin, Base):
    __tablename__ = "novafin_quote_lines"

    quote_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_quotes.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    rate: Mapped[Decimal] = mapped_column(Numeric(14, 2))

    quote: Mapped[NovaFinQuote] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


class NovaFinOrder(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_orders"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_orders_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_customers.id", ondelete="RESTRICT"))
    quote_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_quotes.id", ondelete="SET NULL"))
    order_date: Mapped[date] = mapped_column(Date)
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    status: Mapped[str] = mapped_column(String(16), default="open")

    customer: Mapped[NovaFinCustomer] = relationship()
    lines: Mapped[list["NovaFinOrderLine"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class NovaFinOrderLine(UUIDMixin, Base):
    __tablename__ = "novafin_order_lines"

    order_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_orders.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    rate: Mapped[Decimal] = mapped_column(Numeric(14, 2))

    order: Mapped[NovaFinOrder] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


class NovaFinDelivery(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_deliveries"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_deliveries_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_customers.id", ondelete="RESTRICT"))
    order_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_orders.id", ondelete="SET NULL"))
    delivery_date: Mapped[date] = mapped_column(Date)

    customer: Mapped[NovaFinCustomer] = relationship()
    lines: Mapped[list["NovaFinDeliveryLine"]] = relationship(back_populates="delivery", cascade="all, delete-orphan")


class NovaFinDeliveryLine(UUIDMixin, Base):
    __tablename__ = "novafin_delivery_lines"

    delivery_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_deliveries.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))

    delivery: Mapped[NovaFinDelivery] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


class NovaFinSalesReturn(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_sales_returns"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_sales_returns_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_invoices.id", ondelete="SET NULL"))
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_customers.id", ondelete="RESTRICT"))
    return_date: Mapped[date] = mapped_column(Date)
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))

    customer: Mapped[NovaFinCustomer] = relationship()
    lines: Mapped[list["NovaFinSalesReturnLine"]] = relationship(back_populates="sales_return", cascade="all, delete-orphan")


class NovaFinSalesReturnLine(UUIDMixin, Base):
    __tablename__ = "novafin_sales_return_lines"

    sales_return_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_sales_returns.id", ondelete="CASCADE"), index=True
    )
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    rate: Mapped[Decimal] = mapped_column(Numeric(14, 2))

    sales_return: Mapped[NovaFinSalesReturn] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


class NovaFinCreditNote(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_credit_notes"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_credit_notes_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_customers.id", ondelete="RESTRICT"))
    note_date: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))  # grand total (VAT included)
    reason: Mapped[str | None] = mapped_column(Text)
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_invoices.id", ondelete="RESTRICT"), index=True)
    subtotal: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))  # NULL on legacy notes that carried no VAT split
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("0"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    reason_code: Mapped[str | None] = mapped_column(String(30))

    customer: Mapped[NovaFinCustomer] = relationship()


# --- NovaFin: purchasing flow (RFQ / purchase orders / purchase returns) ---


class NovaFinRfq(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_rfqs"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_rfqs_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    rfq_date: Mapped[date] = mapped_column(Date)
    deadline: Mapped[date | None] = mapped_column(Date)
    vendor_names: Mapped[list[str]] = mapped_column(JSONB, default=list)

    lines: Mapped[list["NovaFinRfqLine"]] = relationship(back_populates="rfq", cascade="all, delete-orphan")


class NovaFinRfqLine(UUIDMixin, Base):
    __tablename__ = "novafin_rfq_lines"

    rfq_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_rfqs.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    max_price: Mapped[Decimal] = mapped_column(Numeric(14, 2))

    rfq: Mapped[NovaFinRfq] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


class NovaFinPurchaseOrder(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_purchase_orders"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_purchase_orders_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    vendor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_vendors.id", ondelete="RESTRICT"))
    order_date: Mapped[date] = mapped_column(Date)
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    status: Mapped[str] = mapped_column(String(16), default="open")

    vendor: Mapped[NovaFinVendor] = relationship()
    lines: Mapped[list["NovaFinPurchaseOrderLine"]] = relationship(back_populates="purchase_order", cascade="all, delete-orphan")


class NovaFinPurchaseOrderLine(UUIDMixin, Base):
    __tablename__ = "novafin_purchase_order_lines"

    purchase_order_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_purchase_orders.id", ondelete="CASCADE"), index=True
    )
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    rate: Mapped[Decimal] = mapped_column(Numeric(14, 2))

    purchase_order: Mapped[NovaFinPurchaseOrder] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


class NovaFinPurchaseReturn(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_purchase_returns"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_purchase_returns_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    purchase_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_purchases.id", ondelete="SET NULL"))
    vendor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_vendors.id", ondelete="RESTRICT"))
    return_date: Mapped[date] = mapped_column(Date)
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))

    vendor: Mapped[NovaFinVendor] = relationship()
    lines: Mapped[list["NovaFinPurchaseReturnLine"]] = relationship(back_populates="purchase_return", cascade="all, delete-orphan")


class NovaFinPurchaseReturnLine(UUIDMixin, Base):
    __tablename__ = "novafin_purchase_return_lines"

    purchase_return_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_purchase_returns.id", ondelete="CASCADE"), index=True
    )
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_items.id", ondelete="RESTRICT"))
    name_snapshot: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(40))
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 3))
    rate: Mapped[Decimal] = mapped_column(Numeric(14, 2))

    purchase_return: Mapped[NovaFinPurchaseReturn] = relationship(back_populates="lines")
    item: Mapped[NovaFinItem] = relationship()


# --- NovaFin: banking & cash ---


class NovaFinBank(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_banks"

    name: Mapped[str] = mapped_column(String(150))
    branch: Mapped[str | None] = mapped_column(String(150))
    account_no: Mapped[str | None] = mapped_column(String(60))
    opening_balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class NovaFinBranch(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_branches"

    name: Mapped[str] = mapped_column(String(150))
    city: Mapped[str | None] = mapped_column(String(120))


class NovaFinCashMove(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_cash_moves"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_cash_moves_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # receipt | payment
    party_name: Mapped[str | None] = mapped_column(String(200))
    customer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_customers.id", ondelete="SET NULL"))
    vendor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_vendors.id", ondelete="SET NULL"))
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    move_date: Mapped[date] = mapped_column(Date)
    method: Mapped[str] = mapped_column(String(60), default="cash")  # "cash" or "bank:<uuid>"
    is_reconciled: Mapped[bool] = mapped_column(Boolean, default=False)

    customer: Mapped[NovaFinCustomer | None] = relationship()
    vendor: Mapped[NovaFinVendor | None] = relationship()


class NovaFinCheque(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_cheques"

    cheque_no: Mapped[str] = mapped_column(String(60))
    bank_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_banks.id", ondelete="SET NULL"))
    kind: Mapped[str] = mapped_column(String(10))  # inward | outward
    party_name: Mapped[str | None] = mapped_column(String(200))
    due_date: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending | cleared | bounced
    cheque_date: Mapped[date] = mapped_column(Date)
    is_reconciled: Mapped[bool] = mapped_column(Boolean, default=False)
    customer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_customers.id", ondelete="SET NULL"))
    vendor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_vendors.id", ondelete="SET NULL"))

    bank: Mapped[NovaFinBank | None] = relationship()


class NovaFinIncomeCategory(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_income_categories"
    name: Mapped[str] = mapped_column(String(150))


class NovaFinExpenseCategory(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_expense_categories"
    name: Mapped[str] = mapped_column(String(150))


class NovaFinIncomeVoucher(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_income_vouchers"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_income_vouchers_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    category_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_income_categories.id", ondelete="RESTRICT"))
    voucher_date: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    method: Mapped[str] = mapped_column(String(60), default="cash")
    note: Mapped[str | None] = mapped_column(Text)

    category: Mapped[NovaFinIncomeCategory] = relationship()


class NovaFinExpenseVoucher(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_expense_vouchers"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_expense_vouchers_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    category_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_expense_categories.id", ondelete="RESTRICT"))
    voucher_date: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    method: Mapped[str] = mapped_column(String(60), default="cash")
    note: Mapped[str | None] = mapped_column(Text)

    category: Mapped[NovaFinExpenseCategory] = relationship()


class NovaFinCapitalMove(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_capital_moves"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_capital_moves_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # capital | drawings
    move_date: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    method: Mapped[str] = mapped_column(String(60), default="cash")
    note: Mapped[str | None] = mapped_column(Text)


class NovaFinContra(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_contras"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_contras_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    contra_date: Mapped[date] = mapped_column(Date)
    from_method: Mapped[str] = mapped_column(String(60))
    to_method: Mapped[str] = mapped_column(String(60))
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    note: Mapped[str | None] = mapped_column(Text)


# --- NovaFin: accounting core ---


class NovaFinAccount(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_accounts"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_accounts_code"),)

    code: Mapped[str] = mapped_column(String(80))
    name: Mapped[str] = mapped_column(String(150))
    account_type: Mapped[str] = mapped_column(String(20))  # asset | liability | equity | income | expense
    is_system: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    number: Mapped[str | None] = mapped_column(String(20), unique=True)  # the human-facing chart number, e.g. 1130
    name_ar: Mapped[str | None] = mapped_column(String(200))
    parent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_accounts.id", ondelete="SET NULL"))
    is_group: Mapped[bool] = mapped_column(Boolean, default=False)  # header row, cannot be posted to


class NovaFinJournalVoucher(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_journal_vouchers"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_journal_vouchers_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    voucher_date: Mapped[date] = mapped_column(Date)
    narration: Mapped[str | None] = mapped_column(Text)
    reversal_of_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("novafin_journal_vouchers.id", ondelete="RESTRICT"), unique=True
    )

    lines: Mapped[list["NovaFinJournalVoucherLine"]] = relationship(back_populates="voucher", cascade="all, delete-orphan")


class NovaFinJournalVoucherLine(UUIDMixin, Base):
    __tablename__ = "novafin_journal_voucher_lines"

    voucher_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_journal_vouchers.id", ondelete="CASCADE"), index=True
    )
    account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_accounts.id", ondelete="RESTRICT"))
    debit: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    credit: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    # Dimensions: who / which job / which branch this amount belongs to.
    customer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_customers.id", ondelete="RESTRICT"), index=True)
    vendor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_vendors.id", ondelete="RESTRICT"), index=True)
    project_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_projects.id", ondelete="RESTRICT"), index=True)
    cost_center_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_cost_centers.id", ondelete="RESTRICT"))
    branch_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_branches.id", ondelete="RESTRICT"))

    voucher: Mapped[NovaFinJournalVoucher] = relationship(back_populates="lines")
    account: Mapped[NovaFinAccount] = relationship()


class NovaFinAsset(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_assets"

    name: Mapped[str] = mapped_column(String(200))
    cost: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    purchase_date: Mapped[date] = mapped_column(Date)
    depreciation_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("0"))
    funding_method: Mapped[str] = mapped_column(String(60), default="cash")  # "cash" or "bank:<uuid>"
    last_depreciation_period: Mapped[str | None] = mapped_column(String(7))  # "YYYY-MM"
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


# --- NovaFin: HR & payroll ---


class NovaFinDepartment(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_departments"
    name: Mapped[str] = mapped_column(String(150))


class NovaFinDesignation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_designations"
    name: Mapped[str] = mapped_column(String(150))


class NovaFinEmployee(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_employees"

    name: Mapped[str] = mapped_column(String(150))
    phone: Mapped[str | None] = mapped_column(String(40))
    department_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_departments.id", ondelete="SET NULL"))
    designation_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_designations.id", ondelete="SET NULL"))
    basic_salary: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    department: Mapped[NovaFinDepartment | None] = relationship()
    designation: Mapped[NovaFinDesignation | None] = relationship()


class NovaFinSalarySlip(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_salary_slips"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_salary_slips_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    employee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_employees.id", ondelete="RESTRICT"))
    month: Mapped[str] = mapped_column(String(20))
    basic: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    allowance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    deduction: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    net: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    is_paid: Mapped[bool] = mapped_column(Boolean, default=False)
    paid_date: Mapped[date | None] = mapped_column(Date)

    employee: Mapped[NovaFinEmployee] = relationship()


# --- NovaFin: administration ---


class NovaFinFiscalYear(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_fiscal_years"

    label: Mapped[str] = mapped_column(String(40))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(10), default="open")  # open | closed
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    net_profit_snapshot: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    closing_voucher_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_journal_vouchers.id", ondelete="RESTRICT"))


class NovaFinBankClear(UUIDMixin, Base):
    __tablename__ = "novafin_bank_clears"
    __table_args__ = (UniqueConstraint("journal_voucher_line_id", name="uq_novafin_bank_clears_line"),)

    bank_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_banks.id", ondelete="CASCADE"), index=True)
    journal_voucher_line_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("novafin_journal_voucher_lines.id", ondelete="CASCADE")
    )
    cleared_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


# --- NovaFin: foundation (gapless numbering, idempotent saves) ---


class NovaFinSequence(Base):
    """One row per document prefix. Row-locked (SELECT ... FOR UPDATE) while a
    number is handed out so two simultaneous saves can never get the same code,
    and rolled back with the surrounding transaction so numbers stay gapless."""

    __tablename__ = "novafin_sequences"

    prefix: Mapped[str] = mapped_column(String(20), primary_key=True)
    last_number: Mapped[int] = mapped_column(Integer, default=0)


class NovaFinIdempotencyKey(Base):
    """Remembers the response of a NovaFin write so a repeated request carrying
    the same Idempotency-Key (double-click, network retry) replays it instead of
    creating a second document."""

    __tablename__ = "novafin_idempotency_keys"

    key_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    method: Mapped[str] = mapped_column(String(10))
    path: Mapped[str] = mapped_column(String(300))
    status_code: Mapped[int | None] = mapped_column(Integer)
    content_type: Mapped[str | None] = mapped_column(String(100))
    response_body: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


# --- NovaFin: phase 1 (dimensions, corrections, allocations, period locks) ---


class NovaFinProject(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_projects"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_projects_code"),)

    code: Mapped[str] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(255))
    name_ar: Mapped[str | None] = mapped_column(String(255))
    client_name: Mapped[str | None] = mapped_column(String(255))
    customer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_customers.id", ondelete="SET NULL"))
    website_slug: Mapped[str | None] = mapped_column(String(180))  # the matching page on novarisesa.com, if any
    start_date: Mapped[date | None] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date)
    budget: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | on_hold | completed
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class NovaFinCostCenter(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_cost_centers"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_cost_centers_code"),)

    code: Mapped[str] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(150))
    name_ar: Mapped[str | None] = mapped_column(String(150))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class NovaFinDebitNote(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novafin_debit_notes"
    __table_args__ = (UniqueConstraint("code", name="uq_novafin_debit_notes_code"),)

    code: Mapped[str] = mapped_column(String(40), index=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("novafin_customers.id", ondelete="RESTRICT"))
    invoice_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("novafin_invoices.id", ondelete="RESTRICT"), index=True)
    note_date: Mapped[date] = mapped_column(Date)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    vat_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    vat_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    grand_total: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    reason: Mapped[str | None] = mapped_column(Text)

    customer: Mapped[NovaFinCustomer] = relationship()


class NovaFinAllocation(UUIDMixin, Base):
    """Says exactly which receipt/payment/credit note settled how much of which invoice/bill."""

    __tablename__ = "novafin_allocations"

    source_type: Mapped[str] = mapped_column(String(20))  # receipt | payment | credit_note | sales_return | purchase_return
    source_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True)
    target_type: Mapped[str] = mapped_column(String(20))  # invoice | purchase
    target_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    alloc_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class NovaFinPeriodLock(UUIDMixin, Base):
    """A row means that calendar month is locked: nothing can be posted dated inside it."""

    __tablename__ = "novafin_period_locks"
    __table_args__ = (UniqueConstraint("year", "month", name="uq_novafin_period_locks_month"),)

    year: Mapped[int] = mapped_column(Integer)
    month: Mapped[int] = mapped_column(Integer)
    locked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    locked_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    note: Mapped[str | None] = mapped_column(Text)


class NovaFinVatReturn(UUIDMixin, Base):
    """A filed VAT return: the figures exactly as they stood when it was filed, plus how it was paid."""

    __tablename__ = "novafin_vat_returns"
    __table_args__ = (UniqueConstraint("period_start", "period_end", name="uq_novafin_vat_returns_period"),)

    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    frequency: Mapped[str] = mapped_column(String(12))  # monthly | quarterly
    output_vat: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    input_vat: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    net_vat: Mapped[Decimal] = mapped_column(Numeric(14, 2))  # positive = payable to ZATCA, negative = refundable
    snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    filed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    filed_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    note: Mapped[str | None] = mapped_column(Text)
    settlement_voucher_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("novafin_journal_vouchers.id", ondelete="RESTRICT")
    )
    settled_on: Mapped[date | None] = mapped_column(Date)


class MuqeemRecord(UUIDMixin, TimestampMixin, Base):
    """One Muqeem Resident Information report, entered by hand.

    Every date is stored as the text printed on the report (Hijri, e.g. "1448-05-25")
    because Hijri dates are not Gregorian dates and must never be converted or re-parsed.
    """

    __tablename__ = "muqeem_records"
    __table_args__ = (Index("ix_muqeem_records_iqama_number", "iqama_number"),)

    report_date: Mapped[str] = mapped_column(String(10))
    operator_id: Mapped[str] = mapped_column(String(20), default="")
    location: Mapped[str] = mapped_column(String(60), default="Muqeem Portal")
    iqama_number: Mapped[str] = mapped_column(String(20))
    version_number: Mapped[str] = mapped_column(String(6), default="1")
    gender: Mapped[str] = mapped_column(String(12), default="Male")
    name: Mapped[str] = mapped_column(String(120))
    translated_name: Mapped[str] = mapped_column(String(120), default="")
    birth_date: Mapped[str] = mapped_column(String(10), default="")
    birth_country: Mapped[str] = mapped_column(String(60), default="")
    marital_status: Mapped[str] = mapped_column(String(30), default="")
    religion: Mapped[str] = mapped_column(String(30), default="")
    occupation: Mapped[str] = mapped_column(String(80), default="")
    status: Mapped[str] = mapped_column(String(30), default="Valid")
    entry_date: Mapped[str] = mapped_column(String(10), default="")
    entry_location: Mapped[str] = mapped_column(String(80), default="")
    passport_number: Mapped[str] = mapped_column(String(30), default="")
    passport_nationality: Mapped[str] = mapped_column(String(60), default="")
    passport_issue_date: Mapped[str] = mapped_column(String(10), default="")
    passport_expiry_date: Mapped[str] = mapped_column(String(10), default="")
    passport_issue_location: Mapped[str] = mapped_column(String(80), default="")
    iqama_issue_date: Mapped[str] = mapped_column(String(10), default="")
    iqama_expiry_date: Mapped[str] = mapped_column(String(10), default="")
    iqama_issue_location: Mapped[str] = mapped_column(String(80), default="")
    employer_number: Mapped[str] = mapped_column(String(20), default="")
    employer_name: Mapped[str] = mapped_column(String(160), default="")
    # Random public code printed as a QR on the PDF; lets anyone verify the report without logging in.
    verify_code: Mapped[str] = mapped_column(String(16), unique=True, default=lambda: secrets.token_urlsafe(8)[:10])
    # Soft delete: archived records are hidden from the main list and can be restored.
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))


# ---------------------------------------------------------------------------
# Worker Complaint Portal (complaints.novarisesa.com)
# ---------------------------------------------------------------------------


class ComplaintSite(UUIDMixin, TimestampMixin, Base):
    """A work site / camp. `code` is the short slug used in site-specific QR links."""

    __tablename__ = "complaint_sites"

    name: Mapped[str] = mapped_column(String(160), unique=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    region: Mapped[str] = mapped_column(String(120), default="")
    # Names of the coordinators / supervisors working at this site (offered in the "against whom" list).
    coordinators: Mapped[list[str]] = mapped_column(JSONB, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class ComplaintCategory(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "complaint_categories"

    key: Mapped[str] = mapped_column(String(40), unique=True)
    # {"en": ..., "bn": ..., "hi": ..., "ur": ..., "ar": ...}
    labels: Mapped[dict[str, str]] = mapped_column(JSONB, default=dict)
    icon: Mapped[str] = mapped_column(String(30), default="message")
    default_priority: Mapped[str] = mapped_column(String(10), default="medium")
    response_hours: Mapped[int] = mapped_column(Integer, default=24)
    resolve_hours: Mapped[int] = mapped_column(Integer, default=168)
    # Sensitive complaints (harassment, abuse, ...) are restricted to admins and their assigned handler.
    is_sensitive: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class Complaint(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "complaints"
    __table_args__ = (
        Index("ix_complaints_status", "status"),
        Index("ix_complaints_created_at", "created_at"),
    )

    # Human case number for staff (NC-00042). Not a secret.
    seq: Mapped[int] = mapped_column(BigInteger, Identity(always=False), unique=True)
    # The reporter's private key to follow up (shown once on submit). Treat as a secret.
    tracking_code: Mapped[str] = mapped_column(String(16), unique=True)

    # named | confidential | anonymous
    visibility: Mapped[str] = mapped_column(String(14), default="named")
    reporter_name: Mapped[str | None] = mapped_column(String(160))
    employee_id: Mapped[str | None] = mapped_column(String(40))
    phone: Mapped[str | None] = mapped_column(String(40))
    nationality: Mapped[str | None] = mapped_column(String(60))
    job_title: Mapped[str | None] = mapped_column(String(80))
    language: Mapped[str] = mapped_column(String(5), default="en")

    site_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("complaint_sites.id", ondelete="SET NULL"))
    site_name: Mapped[str] = mapped_column(String(160), default="")
    category: Mapped[str] = mapped_column(String(40), default="other")
    subject: Mapped[str] = mapped_column(String(200), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    accused_name: Mapped[str | None] = mapped_column(String(160))
    accused_role: Mapped[str | None] = mapped_column(String(40))
    incident_date: Mapped[date | None] = mapped_column(Date)
    incident_location: Mapped[str | None] = mapped_column(String(200))
    witnesses: Mapped[str | None] = mapped_column(Text)
    desired_outcome: Mapped[str | None] = mapped_column(Text)
    is_ongoing: Mapped[bool] = mapped_column(Boolean, default=False)
    safety_risk: Mapped[bool] = mapped_column(Boolean, default=False)
    has_evidence: Mapped[bool] = mapped_column(Boolean, default=False)

    priority: Mapped[str] = mapped_column(String(10), default="medium")
    status: Mapped[str] = mapped_column(String(20), default="new")
    restricted: Mapped[bool] = mapped_column(Boolean, default=False)
    source: Mapped[str] = mapped_column(String(14), default="web")
    tags: Mapped[list[str]] = mapped_column(JSONB, default=list)

    assigned_to_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    response_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    first_response_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # The worker wrote back and nobody on staff has answered yet.
    reporter_replied: Mapped[bool] = mapped_column(Boolean, default=False)
    escalation_level: Mapped[int] = mapped_column(Integer, default=0)
    escalated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    outcome: Mapped[str | None] = mapped_column(String(30))
    resolution_summary: Mapped[str | None] = mapped_column(Text)
    reporter_summary: Mapped[str | None] = mapped_column(Text)  # what the worker is told about the result
    satisfaction_rating: Mapped[int | None] = mapped_column(Integer)
    satisfaction_comment: Mapped[str | None] = mapped_column(Text)
    reopen_count: Mapped[int] = mapped_column(Integer, default=0)

    duplicate_of_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("complaints.id", ondelete="SET NULL"))
    ip_hash: Mapped[str | None] = mapped_column(String(64))
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))


class ComplaintEvent(UUIDMixin, Base):
    """The case timeline: status changes, notes, messages to / from the worker, assignments, ..."""

    __tablename__ = "complaint_events"

    complaint_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(24))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    actor_label: Mapped[str] = mapped_column(String(160), default="System")
    body: Mapped[str] = mapped_column(Text, default="")
    # Visible to the worker on the tracking page?
    is_public: Mapped[bool] = mapped_column(Boolean, default=False)
    meta: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ComplaintAction(UUIDMixin, TimestampMixin, Base):
    """A corrective / follow-up action decided for a complaint (warning, training, transfer, ...)."""

    __tablename__ = "complaint_actions"

    complaint_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    action_type: Mapped[str] = mapped_column(String(30), default="other")
    owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    due_date: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(14), default="open")  # open | in_progress | done | cancelled
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))


class ComplaintFile(UUIDMixin, Base):
    """Evidence. Stored in the database, not under /media, so it is never reachable without signing in."""

    __tablename__ = "complaint_files"

    complaint_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"), index=True
    )
    filename: Mapped[str] = mapped_column(String(200))
    mime: Mapped[str] = mapped_column(String(80))
    size: Mapped[int] = mapped_column(Integer)
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    uploaded_by: Mapped[str] = mapped_column(String(10), default="reporter")  # reporter | staff
    uploader_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
