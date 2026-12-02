"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, FileUp, KeyRound, MessageSquare, RotateCcw, Search, Send, Star, X } from "lucide-react";
import { useToast } from "./toast";
import { ApiError, pub } from "./api";
import { fmtDateTime, formatBytes } from "./format";
import { prepareFile } from "./compress";
import { useI18n } from "./i18n";
import type { Status, TrackView } from "./types";

const STATUS_TONE: Record<Status, string> = {
  new: "blue",
  in_review: "violet",
  investigating: "amber",
  awaiting_reporter: "orange",
  action_pending: "teal",
  resolved: "green",
  closed: "gray",
  rejected: "slate",
};

function stageOf(status: Status): number {
  if (status === "new") return 0;
  if (status === "action_pending") return 2;
  if (["resolved", "closed", "rejected"].includes(status)) return 3;
  return 1;
}

export function TrackComplaint() {
  return (
    <Suspense fallback={<div className="center-note">…</div>}>
      <Track />
    </Suspense>
  );
}

function Track() {
  const { t, pick } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState(params.get("code") ?? "");
  const [view, setView] = useState<TrackView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [reopening, setReopening] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [reason, setReason] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const activeCode = useRef("");

  const lookup = useCallback(
    async (value: string) => {
      setBusy(true);
      setError("");
      try {
        const result = await pub.track(value);
        activeCode.current = value;
        setView(result);
        // Keep the secret code out of the address bar and browser history once it has been used.
        if (params.get("code")) router.replace("/complain/track");
      } catch (err) {
        setView(null);
        setError(err instanceof ApiError ? err.message : "Something went wrong");
      } finally {
        setBusy(false);
      }
    },
    [params, router],
  );

  useEffect(() => {
    const initial = params.get("code");
    if (initial) void lookup(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run<T>(action: () => Promise<T>, done?: (v: T) => void) {
    setBusy(true);
    try {
      const result = await action();
      done?.(result);
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : "Something went wrong", true);
    } finally {
      setBusy(false);
    }
  }

  const eventTitle = (kind: string, status: Status | null) => {
    if (kind === "status" && status) return t(`st_${status}`);
    return t(`ev_${kind}`);
  };

  return (
    <div>
      <div className="wizard">
        {!view && (
          <div className="wiz-card">
            <div className="success-badge" style={{ background: "var(--gold-soft)", color: "#9a6b07" }}>
              <KeyRound size={34} />
            </div>
            <h2 data-tr="" style={{ textAlign: "center" }}>{t("trk_title")}</h2>
            <p className="sub" style={{ textAlign: "center" }}>
              {t("trk_sub")}
            </p>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) void lookup(code);
              }}
            >
              <label className="field">
                {t("trk_code")}
                <input
                  dir="ltr"
                  className="mono"
                  style={{ fontSize: 22, letterSpacing: "0.12em", textAlign: "center", textTransform: "uppercase", padding: 16 }}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX"
                  autoFocus
                  autoComplete="off"
                  maxLength={24}
                />
              </label>
              {error && <div className="alert error">{error}</div>}
              <button className="btn primary lg" disabled={busy || !code.trim()}>
                <Search size={18} /> {busy ? "…" : t("trk_find")}
              </button>
            </form>
            <p style={{ textAlign: "center", marginTop: 18 }}>
              <Link href="/complain#complaint-form" className="btn ghost">
                {t("cta_submit")}
              </Link>
            </p>
          </div>
        )}

        {view && (
          <div className="stack" style={{ gap: 18 }}>
            <div className="wiz-card">
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <div>
                  <div className="wiz-step">{t("trk_code")}</div>
                  <div className="mono" dir="ltr" style={{ fontSize: 20, fontWeight: 800, color: "var(--ink)", letterSpacing: "0.1em" }}>
                    {view.tracking_code}
                  </div>
                </div>
                <span className={`badge tone-${STATUS_TONE[view.status]}`} style={{ fontSize: 14, padding: "6px 14px" }}>
                  {t(`st_${view.status}`)}
                </span>
              </div>
              <h2 data-tr="" style={{ marginTop: 14, fontSize: 21 }}>{view.subject || pick(view.category_labels, view.category)}</h2>
              <p className="muted sm">
                {pick(view.category_labels, view.category)}
                {view.site_name ? ` · ${view.site_name}` : ""} · {t("trk_opened")} {fmtDateTime(view.created_at)}
              </p>

              <div className="stepper" style={{ marginTop: 22 }}>
                {["step_status_new", "step_status_review", "step_status_action", "step_status_done"].map((key, index) => {
                  const stage = stageOf(view.status);
                  return (
                    <div key={key} className={`st ${index < stage ? "done" : ""} ${index === stage ? "now" : ""}`}>
                      {t(key)}
                    </div>
                  );
                })}
              </div>

              {view.needs_reply && (
                <div className="alert warn" style={{ marginTop: 6 }}>
                  <Clock size={15} style={{ verticalAlign: "-3px", marginInlineEnd: 6 }} />
                  {t("trk_needs")}
                </div>
              )}
              {view.resolution && (
                <div className="alert ok" style={{ marginTop: 10 }}>
                  <b>{t("trk_resolution")}: </b>
                  {view.resolution}
                </div>
              )}
            </div>

            <div className="wiz-card">
              <h3 style={{ fontSize: 17, marginBottom: 16 }}>{t("trk_updates")}</h3>
              <div className="timeline">
                {[...view.events].reverse().map((e, i) => {
                  const mine = e.by === "you";
                  return (
                    <div className="tl-item" key={`${e.at}-${i}`}>
                      <span className={`tl-dot ${mine ? "worker" : "out"}`}>{mine ? <MessageSquare size={12} /> : e.kind === "status" && e.status === "resolved" ? <CheckCircle2 size={12} /> : <Clock size={12} />}</span>
                      <div className="tl-body">
                        <div className="tl-head">
                          <b>{eventTitle(e.kind, e.status)}</b>
                          <span className="muted">· {mine ? t("trk_you") : t("trk_mgmt")} · {fmtDateTime(e.at)}</span>
                        </div>
                        {e.body && e.kind !== "created" && <div className={`tl-text ${mine ? "worker" : ""}`}>{e.body}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
              {view.files.length > 0 && (
                <div style={{ marginTop: 18 }}>
                  <div className="wiz-step" style={{ marginBottom: 8 }}>{t("trk_files")}</div>
                  <div className="row" style={{ gap: 8 }}>
                    {view.files.map((f, i) => (
                      <span className="file-chip" key={i}>
                        <span>{f.filename}</span>
                        <small className="muted">{formatBytes(f.size)}</small>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {view.can_reply && (
              <div className="wiz-card">
                <h3 style={{ fontSize: 17, marginBottom: 12 }}>{t("trk_reply_title")}</h3>
                <div className="stack sm">
                  <textarea rows={4} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t("trk_reply_ph")} maxLength={4000} />
                  {files.length > 0 && (
                    <div className="row" style={{ gap: 8 }}>
                      {files.map((f, i) => (
                        <span className="file-chip" key={i}>
                          <span>{f.name}</span>
                          <button type="button" onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))} aria-label="Remove">
                            <X size={14} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="row between">
                    <button className="btn" type="button" onClick={() => fileRef.current?.click()}>
                      <FileUp size={16} /> {t("f_add_files")}
                    </button>
                    <input ref={fileRef} type="file" hidden multiple accept="image/*,video/*,application/pdf" onChange={async (e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ""; setCompressing(true); for (const original of picked) { try { const prepared = await prepareFile(original, 25 * 1024 * 1024); setFiles((prev) => [...prev, prepared.file].slice(0, 5)); } catch { toast.show(`${original.name}: ${t("s_toobig")}`, true); } } setCompressing(false); }} />
                    <button
                      className="btn primary"
                      disabled={busy || compressing || reply.trim().length < 2}
                      onClick={() =>
                        void run(
                          () => pub.reply(activeCode.current, reply, files),
                          (v) => {
                            setView(v);
                            setReply("");
                            setFiles([]);
                          },
                        )
                      }
                    >
                      <Send size={16} /> {t("trk_send")}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {view.can_rate && (
              <div className="wiz-card">
                <h3 style={{ fontSize: 17 }}>{t("trk_rate_title")}</h3>
                <p className="muted sm" style={{ marginBottom: 10 }}>{t("trk_rate_sub")}</p>
                <div className="rate-stars" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" className={n <= rating ? "on" : ""} onClick={() => setRating(n)} aria-label={`${n}`}>
                      <Star size={34} fill={n <= rating ? "currentColor" : "none"} />
                    </button>
                  ))}
                </div>
                <textarea style={{ marginTop: 10 }} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} />
                <button className="btn primary" style={{ marginTop: 10 }} disabled={busy || rating === 0} onClick={() => void run(() => pub.rate(activeCode.current, rating, comment), (v) => { setView(v); toast.show(t("trk_thanks")); })}>
                  {t("trk_rate_send")}
                </button>
              </div>
            )}
            {view.rating !== null && (
              <div className="alert ok">
                <CheckCircle2 size={15} style={{ verticalAlign: "-3px", marginInlineEnd: 6 }} />
                {t("trk_thanks")}
              </div>
            )}

            {view.can_reopen && (
              <div className="wiz-card">
                {!reopening ? (
                  <button className="btn" onClick={() => setReopening(true)}>
                    <RotateCcw size={16} /> {t("trk_reopen")}
                  </button>
                ) : (
                  <div className="stack sm">
                    <label className="field">
                      {t("trk_reopen_why")}
                      <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1500} />
                    </label>
                    <div className="row">
                      <button className="btn primary" disabled={busy || reason.trim().length < 5} onClick={() => void run(() => pub.reopen(activeCode.current, reason), (v) => { setView(v); setReopening(false); setReason(""); })}>
                        <AlertTriangle size={16} /> {t("trk_reopen")}
                      </button>
                      <button className="btn ghost" onClick={() => setReopening(false)}>{t("btn_back")}</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button className="btn ghost" style={{ alignSelf: "center" }} onClick={() => { setView(null); setCode(""); }}>
              {t("trk_back")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
