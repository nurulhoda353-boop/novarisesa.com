import type {
  ActivityItem,
  CaseAction,
  CaseDetail,
  CaseFilters,
  CaseRow,
  CategoryConfig,
  Notifications,
  Person,
  PublicConfig,
  SessionUser,
  SiteConfig,
  Stats,
  TeamOverview,
  TeamUser,
  TrackView,
} from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://api.novarisesa.com/api/v1";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let refreshRequest: Promise<boolean> | null = null;

async function timedFetch(input: string, init: RequestInit, timeoutMs = 25_000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(408, "The request timed out. Please try again.");
    }
    throw new ApiError(0, "Could not reach the server. Check your connection.");
  } finally {
    window.clearTimeout(timer);
  }
}

function refreshSession(): Promise<boolean> {
  if (!refreshRequest) {
    refreshRequest = timedFetch(`${API_URL}/auth/refresh`, { method: "POST", credentials: "include" })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshRequest = null;
      });
  }
  return refreshRequest;
}

function detailOf(body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const msg = typeof item === "object" && item && "msg" in item ? String((item as { msg: unknown }).msg) : String(item);
        return msg.replace(/^Value error, /, "");
      })
      .join("; ");
  }
  return "Something went wrong";
}

async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isForm && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await timedFetch(`${API_URL}${path}`, { ...init, credentials: "include", headers }, isForm ? 90_000 : 25_000);
  if (response.status === 401 && retry && path !== "/auth/login" && path !== "/auth/refresh") {
    if (await refreshSession()) return api<T>(path, init, false);
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, detailOf(body));
  return body as T;
}

/** Workers are never signed in: these calls carry no cookies. */
async function publicApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isForm && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await timedFetch(`${API_URL}/complaints/public${path}`, { ...init, credentials: "omit", headers }, isForm ? 120_000 : 25_000);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, detailOf(body));
  return body as T;
}

export const auth = {
  me: () => api<SessionUser>("/auth/me"),
  login: (email: string, password: string) =>
    api<{ user: SessionUser }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => api<void>("/auth/logout", { method: "POST" }),
};

export const pub = {
  config: () => publicApi<PublicConfig>("/config"),
  submit: (data: Record<string, unknown>, files: File[]) => {
    const form = new FormData();
    form.append("data", JSON.stringify(data));
    files.forEach((file) => form.append("files", file));
    return publicApi<{ tracking_code: string; received: boolean }>("/submit", { method: "POST", body: form });
  },
  track: (code: string) => publicApi<TrackView>("/track", { method: "POST", body: JSON.stringify({ code }) }),
  reply: (code: string, body: string, files: File[]) => {
    const form = new FormData();
    form.append("code", code);
    form.append("body", body);
    files.forEach((file) => form.append("files", file));
    return publicApi<TrackView>("/track/reply", { method: "POST", body: form });
  },
  rate: (code: string, rating: number, comment: string) =>
    publicApi<TrackView>("/track/rate", { method: "POST", body: JSON.stringify({ code, rating, comment }) }),
  reopen: (code: string, reason: string) =>
    publicApi<TrackView>("/track/reopen", { method: "POST", body: JSON.stringify({ code, reason }) }),
};

function query(filters: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

const json = (body: unknown) => JSON.stringify(body);

export const cases = {
  access: () => api<{ level: string | null; label: string; permissions: string[] }>("/complaints/access"),
  people: () => api<Person[]>("/complaints/people"),
  notifications: () => api<Notifications>("/complaints/notifications"),
  list: (filters: CaseFilters = {}) => api<{ total: number; items: CaseRow[] }>(`/complaints${query(filters)}`),
  stats: (filters: { from?: string; to?: string; site?: string; category?: string } = {}) =>
    api<Stats>(`/complaints/stats${query(filters)}`),
  get: (id: string) => api<CaseDetail>(`/complaints/${id}`),
  create: (body: Record<string, unknown>) => api<CaseDetail>("/complaints", { method: "POST", body: json(body) }),
  update: (id: string, body: Record<string, unknown>) => api<CaseDetail>(`/complaints/${id}`, { method: "PATCH", body: json(body) }),
  setStatus: (id: string, body: Record<string, unknown>) => api<CaseDetail>(`/complaints/${id}/status`, { method: "POST", body: json(body) }),
  assign: (id: string, user_id: string | null, note?: string) =>
    api<CaseDetail>(`/complaints/${id}/assign`, { method: "POST", body: json({ user_id, note }) }),
  message: (id: string, body: string, to_worker: boolean) =>
    api<CaseDetail>(`/complaints/${id}/messages`, { method: "POST", body: json({ body, to_worker }) }),
  escalate: (id: string, reason: string) => api<CaseDetail>(`/complaints/${id}/escalate`, { method: "POST", body: json({ reason }) }),
  duplicate: (id: string, duplicate_of: string) =>
    api<CaseDetail>(`/complaints/${id}/duplicate`, { method: "POST", body: json({ duplicate_of }) }),
  archive: (id: string) => api<{ ok: boolean }>(`/complaints/${id}/archive`, { method: "POST" }),
  restore: (id: string) => api<{ ok: boolean }>(`/complaints/${id}/restore`, { method: "POST" }),
  remove: (id: string) => api<void>(`/complaints/${id}`, { method: "DELETE" }),
  bulk: (ids: string[], action: string, value?: string) =>
    api<{ changed: number }>("/complaints/bulk", { method: "POST", body: json({ ids, action, value }) }),
  addAction: (id: string, body: Record<string, unknown>) =>
    api<CaseDetail>(`/complaints/${id}/actions`, { method: "POST", body: json(body) }),
  updateAction: (actionId: string, body: Record<string, unknown>) =>
    api<CaseAction>(`/complaints/actions/${actionId}`, { method: "PATCH", body: json(body) }),
  deleteAction: (actionId: string) => api<void>(`/complaints/actions/${actionId}`, { method: "DELETE" }),
  allActions: (state = "active", mine = false) =>
    api<{ items: CaseAction[] }>(`/complaints/actions/all${query({ state, mine })}`),
  upload: (id: string, files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    return api<CaseDetail>(`/complaints/${id}/files`, { method: "POST", body: form });
  },
  fileUrl: (fileId: string, download = false) => `${API_URL}/complaints/files/${fileId}${download ? "?download=true" : ""}`,
  /** Fetches evidence with the session cookie and returns an object URL (the API never serves files publicly). */
  fileBlob: async (fileId: string): Promise<{ url: string; type: string }> => {
    const response = await timedFetch(`${API_URL}/complaints/files/${fileId}`, { credentials: "include" }, 60_000);
    if (!response.ok) throw new ApiError(response.status, "Could not open the file");
    const blob = await response.blob();
    return { url: URL.createObjectURL(blob), type: blob.type };
  },
  accusedPeople: () => api<NonNullable<Stats["by_accused"]>>("/complaints/insights/people"),
  sites: () => api<SiteConfig[]>("/complaints/config/sites"),
  saveSite: (body: Partial<SiteConfig>, id?: string) =>
    api<SiteConfig>(`/complaints/config/sites${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body: json(body) }),
  deleteSite: (id: string) => api<void>(`/complaints/config/sites/${id}`, { method: "DELETE" }),
  categories: () => api<CategoryConfig[]>("/complaints/config/categories"),
  saveCategory: (body: Partial<CategoryConfig>, id?: string) =>
    api<CategoryConfig>(`/complaints/config/categories${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body: json(body) }),
  activity: (kind?: string) => api<ActivityItem[]>(`/complaints/activity/feed${query({ kind })}`),
};

export const team = {
  overview: () => api<TeamOverview>("/complaints/team"),
  create: (body: { email: string; full_name: string; password: string; role: string }) =>
    api<TeamUser>("/complaints/team/users", { method: "POST", body: json(body) }),
  update: (id: string, body: { full_name?: string; role?: string; is_active?: boolean }) =>
    api<TeamUser>(`/complaints/team/users/${id}`, { method: "PATCH", body: json(body) }),
  resetPassword: (id: string, current_password: string, new_password: string) =>
    api<{ ok: boolean }>(`/complaints/team/users/${id}/reset-password`, { method: "POST", body: json({ current_password, new_password }) }),
  removeAccess: (id: string) => api<TeamUser>(`/complaints/team/users/${id}/remove-access`, { method: "POST" }),
};
