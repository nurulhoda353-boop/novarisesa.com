export type Lang = "en" | "bn" | "hi" | "ur" | "ar";

export type Status =
  | "new"
  | "in_review"
  | "investigating"
  | "awaiting_reporter"
  | "action_pending"
  | "resolved"
  | "closed"
  | "rejected";
export type Priority = "low" | "medium" | "high" | "critical";
export type Visibility = "named" | "confidential" | "anonymous";

export interface PublicSite {
  code: string;
  name: string;
  region: string;
  coordinators: string[];
}
export interface PublicCategory {
  key: string;
  labels: Partial<Record<Lang, string>>;
  icon: string;
  sensitive: boolean;
}
export interface PublicConfig {
  sites: PublicSite[];
  categories: PublicCategory[];
  limits: { max_files: number; max_file_mb: number };
}

export interface TrackEvent {
  kind: string;
  body: string;
  at: string;
  by: "you" | "management";
  status: Status | null;
}
export interface TrackView {
  tracking_code: string;
  status: Status;
  category: string;
  category_labels: Partial<Record<Lang, string>>;
  site_name: string;
  subject: string;
  created_at: string;
  updated_at: string;
  visibility: Visibility;
  needs_reply: boolean;
  can_reply: boolean;
  can_rate: boolean;
  can_reopen: boolean;
  rating: number | null;
  resolution: string | null;
  events: TrackEvent[];
  files: { filename: string; size: number; at: string }[];
}

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  permissions: string[];
  must_change_password?: boolean;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  level: string;
}

export interface CaseRow {
  id: string;
  case_no: string;
  status: Status;
  priority: Priority;
  category: string;
  site_id: string | null;
  site_name: string;
  subject: string;
  snippet: string;
  accused_name: string | null;
  accused_role: string | null;
  visibility: Visibility;
  reporter: string;
  restricted: boolean;
  source: string;
  tags: string[];
  assigned_to: { id: string; name: string } | null;
  created_at: string;
  last_activity_at: string;
  due_at: string | null;
  response_due_at: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  overdue: boolean;
  response_overdue: boolean;
  reporter_replied: boolean;
  escalation_level: number;
  safety_risk: boolean;
  is_ongoing: boolean;
  has_evidence: boolean;
  reopen_count: number;
  satisfaction_rating: number | null;
  outcome: string | null;
  archived: boolean;
}

export interface CaseEvent {
  id: string;
  kind: string;
  actor: string;
  body: string;
  public: boolean;
  meta: Record<string, unknown>;
  at: string;
}

export interface CaseAction {
  id: string;
  complaint_id: string;
  title: string;
  description: string;
  type: string;
  owner: { id: string; name: string } | null;
  due_date: string | null;
  status: "open" | "in_progress" | "done" | "cancelled";
  overdue: boolean;
  completed_at: string | null;
  created_at: string;
  case_no?: string;
  case_subject?: string;
  site_name?: string;
}

export interface CaseDetail extends CaseRow {
  description: string;
  witnesses: string | null;
  desired_outcome: string | null;
  incident_date: string | null;
  incident_location: string | null;
  language: string;
  identity: { name: string | null; employee_id: string | null; phone: string | null; nationality: string | null; job_title: string | null } | null;
  identity_allowed: boolean;
  identity_note: string | null;
  reporter_summary: string | null;
  resolution_summary: string | null;
  satisfaction_comment: string | null;
  closed_at: string | null;
  escalated_at: string | null;
  duplicate_of: string | null;
  events: CaseEvent[];
  actions: CaseAction[];
  files: { id: string; filename: string; mime: string; size: number; by: string; at: string }[];
  related: { id: string; case_no: string; subject: string; status: Status; site_name: string; accused_name: string | null; same_person: boolean; created_at: string }[];
  can: { manage: boolean; admin: boolean; see_identity: boolean };
}

export interface Stats {
  range: { from: string; to: string };
  totals: Record<string, number>;
  rates: {
    avg_first_response_hours: number | null;
    avg_resolution_hours: number | null;
    sla_met_pct: number | null;
    resolution_rate_pct: number | null;
    satisfaction_avg: number | null;
    satisfaction_count: number;
  };
  by_status: { key: string; count: number }[];
  by_priority: { key: string; count: number }[];
  by_source: { key: string; count: number }[];
  by_visibility: { key: string; count: number }[];
  by_outcome: { key: string; count: number }[];
  by_category: { key: string; total: number; open: number; overdue: number }[];
  by_site: { name: string; total: number; open: number; overdue: number; critical: number; resolved: number }[];
  by_day: { date: string; created: number; resolved: number }[];
  by_month: { month: string; count: number }[];
  by_weekday: { day: number; count: number }[];
  aging: { bucket: string; count: number }[];
  by_handler: { id: string; name: string; open: number; resolved: number; overdue: number }[];
  by_accused?: { name: string; role: string | null; total: number; open: number; substantiated: number; sites: string[] }[];
}

export interface Notifications {
  new_unassigned: number;
  overdue: number;
  worker_replied: number;
  mine: number;
  escalated: number;
  critical: number;
}

export interface SiteConfig {
  id: string;
  name: string;
  code: string;
  region: string;
  coordinators: string[];
  is_active: boolean;
  complaints: number;
}
export interface CategoryConfig {
  id: string;
  key: string;
  labels: Partial<Record<Lang, string>>;
  icon: string;
  default_priority: Priority;
  response_hours: number;
  resolve_hours: number;
  is_sensitive: boolean;
  is_active: boolean;
  complaints: number;
}

export interface TeamUser {
  id: string;
  email: string;
  full_name: string;
  role: string | null;
  role_label: string;
  source: "override" | "dashboard" | "none";
  dashboard: boolean;
  status: "active" | "suspended";
  last_login_at: string | null;
  created_at: string;
}
export interface TeamOverview {
  roles: { name: string; label: string; description: string | null; permissions: string[] }[];
  users: TeamUser[];
  me: { id: string };
}

export interface ActivityItem extends CaseEvent {
  case_id: string;
  case_no: string;
  site_name: string;
}

export interface CaseFilters {
  q?: string;
  status?: string;
  priority?: string;
  category?: string;
  site?: string;
  assigned?: string;
  view?: string;
  source?: string;
  visibility?: string;
  accused?: string;
  from?: string;
  to?: string;
  sort?: string;
  order?: string;
  limit?: number;
  offset?: number;
}
