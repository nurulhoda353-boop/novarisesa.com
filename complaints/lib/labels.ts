import type { Priority, Status } from "./types";

export const STATUS_ORDER: Status[] = ["new", "in_review", "investigating", "awaiting_reporter", "action_pending", "resolved", "closed", "rejected"];
export const OPEN_STATUSES: Status[] = ["new", "in_review", "investigating", "awaiting_reporter", "action_pending"];
export const BOARD_COLUMNS: Status[] = ["new", "in_review", "investigating", "awaiting_reporter", "action_pending", "resolved"];

export const STATUS: Record<Status, { label: string; tone: string; hint: string }> = {
  new: { label: "New", tone: "blue", hint: "Just received, nobody has looked at it yet" },
  in_review: { label: "In review", tone: "violet", hint: "A handler is reading and checking the facts" },
  investigating: { label: "Investigating", tone: "amber", hint: "Gathering evidence, speaking to people" },
  awaiting_reporter: { label: "Waiting for worker", tone: "orange", hint: "We asked the worker a question" },
  action_pending: { label: "Action in progress", tone: "teal", hint: "Corrective actions are being carried out" },
  resolved: { label: "Resolved", tone: "green", hint: "An outcome has been reached" },
  closed: { label: "Closed", tone: "gray", hint: "Finished and filed" },
  rejected: { label: "No action", tone: "slate", hint: "Not valid, duplicate or outside scope" },
};

export const PRIORITY: Record<Priority, { label: string; tone: string; rank: number }> = {
  low: { label: "Low", tone: "gray", rank: 0 },
  medium: { label: "Medium", tone: "blue", rank: 1 },
  high: { label: "High", tone: "orange", rank: 2 },
  critical: { label: "Critical", tone: "red", rank: 3 },
};

export const OUTCOMES: Record<string, string> = {
  substantiated: "Substantiated",
  partially_substantiated: "Partly substantiated",
  unsubstantiated: "Not substantiated",
  no_action_needed: "No action needed",
  referred: "Referred elsewhere",
  withdrawn: "Withdrawn by worker",
};

export const SOURCES: Record<string, string> = {
  web: "Website",
  qr: "QR code",
  whatsapp: "WhatsApp",
  phone: "Phone call",
  in_person: "In person",
  manual: "Entered by staff",
};

export const ACTION_TYPES: Record<string, string> = {
  warning: "Warning issued",
  training: "Training",
  transfer: "Transfer / reassignment",
  payment_correction: "Payment correction",
  facility_fix: "Fix facility / camp",
  policy_change: "Policy change",
  disciplinary: "Disciplinary action",
  counselling: "Counselling",
  other: "Other",
};

export const ACCUSED_ROLES: Record<string, string> = {
  coordinator: "Site coordinator",
  supervisor: "Supervisor",
  foreman: "Foreman",
  camp_boss: "Camp in-charge",
  driver: "Driver",
  colleague: "Colleague",
  company: "The company",
  other: "Someone else",
};

export const VISIBILITY: Record<string, { label: string; hint: string }> = {
  named: { label: "Named", hint: "Management may see who the worker is" },
  confidential: { label: "Confidential", hint: "Only a complaints admin can see who the worker is" },
  anonymous: { label: "Anonymous", hint: "The worker gave no identity at all" },
};

export const EVENT_LABEL: Record<string, string> = {
  created: "Complaint received",
  status: "Status changed",
  assigned: "Assignment",
  note: "Internal note",
  message_out: "Message to worker",
  message_in: "Worker replied",
  priority: "Priority changed",
  escalation: "Escalated",
  action: "Corrective action",
  file: "Evidence",
  reopen: "Reopened by worker",
  rating: "Worker feedback",
  edit: "Case edited",
  archive: "Archive",
  identity_viewed: "Identity viewed",
};

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function titleCase(value: string): string {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
