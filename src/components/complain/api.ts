import type { PublicConfig, TrackView } from "./types";

import { API_URL } from "@/lib/site";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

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

