"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle, EyeOff, FileText, Lock, MessageSquare, Paperclip, Plus, ShieldAlert, Trash2, UserCheck } from "lucide-react";
import { useAuth } from "@/components/Auth";
import { useCatalog } from "@/components/catalog";
import { Empty, Modal, SkeletonRows, StatusBadge, useToast } from "@/components/ui";
import { ApiError, cases } from "@/lib/api";
import { prepareFile } from "@/lib/compress";
import { dueText, fmtDate, fmtDateTime, formatBytes } from "@/lib/format";
import { ACCUSED_ROLES, EVENT_LABEL, OUTCOMES, SIMPLE_STATUSES, SOURCES, STATUS } from "@/lib/labels";
import type { CaseDetail, Person, Status } from "@/lib/types";

/** One complaint: what was said, who handles it, what action is planned or done, and the history. */
export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { canManage, canAdmin, user } = useAuth();
  const { categoryName } = useCatalog();
  const [c, setC] = useState<CaseDetail | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState("");
  const [finishing, setFinishing] = useState<Status | null>(null);
  const [preview, setPreview] = useState<{ url: string; type: string; name: string } | null>(null);

  const load = useCallback(() => {
    cases.get(id).then(setC).catch((e: Error) => setError(e instanceof ApiError && e.status === 404 ? "This complaint was not found, or you may not open it." : e.message));
  }, [id]);
  useEffect(load, [load]);
  useEffect(() => { cases.people().then(setPeople).catch(() => undefined); }, []);

  async function act(fn: () => Promise<CaseDetail>, ok?: string): Promise<boolean> {
    try {
      setC(await fn());
      if (ok) toast.show(ok);
      return true;
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Something went wrong", true);
      return false;
    }
  }

  if (error) return <div className="card"><Empty icon={<ShieldAlert size={40} strokeWidth={1.3} />} title={error} action={<Link href="/staff/cases" className="btn">Back</Link>} /></div>;
  if (!c) return <SkeletonRows count={5} height={90} />;

  const done = ["resolved", "closed", "rejected"].includes(c.status);
  const statusChoices = SIMPLE_STATUSES.includes(c.status) ? SIMPLE_STATUSES : [...SIMPLE_STATUSES, c.status];

  function changeStatus(next: Status) {
    if (!c || next === c.status) return;
    if (next === "resolved" || next === "rejected") setFinishing(next);
    else void act(() => cases.setStatus(c.id, { status: next }), "Status updated");
  }

  async function openFile(file: CaseDetail["files"][number]) {
    try {
      const { url, type } = await cases.fileBlob(file.id);
      if (type.startsWith("image/") || type.startsWith("video/")) setPreview({ url, type, name: file.filename });
      else window.open(url, "_blank", "noopener");
    } catch {
      toast.show("Could not open that file", true);
    }
  }

  return (
    <div className="rise" style={{ maxWidth: 940 }}>
      <Link href="/staff/cases" className="btn ghost sm" style={{ marginBottom: 10 }}><ArrowLeft size={15} /> Complaints</Link>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ gap: 8, marginBottom: 8 }}>
          <b className="mono muted">{c.case_no}</b>
          <StatusBadge status={c.status} />
          {c.safety_risk && <span className="chip warn">Someone is in danger</span>}
          {c.restricted && <span className="chip"><Lock size={12} /> Private</span>}
          {c.reporter_replied && <span className="chip gold">Worker replied</span>}
        </div>
        <h1 style={{ fontSize: 22, lineHeight: 1.3 }}>{c.subject || categoryName(c.category)}</h1>
        <p className="muted" style={{ marginTop: 4 }}>
          {categoryName(c.category)} · {c.site_name || "No site"} · {fmtDateTime(c.created_at)} · {SOURCES[c.source] ?? c.source}
          {!done && c.due_at ? ` · ${dueText(c.due_at).text}` : ""}
        </p>
        {canManage && (
          <div className="grid g3" style={{ marginTop: 16 }}>
            <label className="field">Status
              <select value={c.status} onChange={(e) => changeStatus(e.target.value as Status)}>
                {statusChoices.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
              </select>
            </label>
            <label className="field">Handled by
              <select value={c.assigned_to?.id ?? ""} onChange={(e) => void act(() => cases.assign(c.id, e.target.value || null), "Updated")}>
                <option value="">Nobody yet</option>
                {people.filter((p) => canAdmin || p.id === user.id || p.id === c.assigned_to?.id).map((p) => <option key={p.id} value={p.id}>{p.name}{p.id === user.id ? " (me)" : ""}</option>)}
              </select>
            </label>
            {!c.assigned_to && !done && (
              <div style={{ alignSelf: "end" }}>
                <button className="btn gold" onClick={() => void act(() => cases.assign(c.id, user.id), "This complaint is yours now")}><UserCheck size={16} /> I will handle it</button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-head"><h3>The complaint</h3></div>
        <p className="desc">{c.description}</p>
        <dl className="meta-list" style={{ marginTop: 16 }}>
          <dt>About</dt>
          <dd>{c.accused_name ? `${c.accused_name}${c.accused_role ? ` (${ACCUSED_ROLES[c.accused_role] ?? c.accused_role})` : ""}` : "Not about a named person"}</dd>
          {c.incident_date && <><dt>When</dt><dd>{fmtDate(c.incident_date)}</dd></>}
          {c.desired_outcome && <><dt>Worker wants</dt><dd>{c.desired_outcome}</dd></>}
          <dt>Worker</dt>
          <dd>
            {c.identity ? (
              <>{c.identity.name}{c.identity.phone ? ` · ` : ""}{c.identity.phone && <a href={`tel:${c.identity.phone}`} style={{ color: "var(--blue)" }}>{c.identity.phone}</a>}{c.identity.employee_id ? ` · ID ${c.identity.employee_id}` : ""}</>
            ) : (
              <span className="row" style={{ gap: 6 }}>{c.visibility === "anonymous" ? <EyeOff size={14} /> : <Lock size={14} />} {c.identity_note}</span>
            )}
          </dd>
        </dl>
        <div style={{ marginTop: 16 }}>
          <div className="row between" style={{ marginBottom: 8 }}>
            <b className="muted sm">PHOTOS &amp; VIDEOS</b>
            {canManage && <AddFiles onFiles={(files) => act(() => cases.upload(c.id, files), "Added")} />}
          </div>
          {c.files.length === 0 ? <p className="muted sm">None attached.</p> : (
            <div className="grid g2">
              {c.files.map((f) => (
                <button key={f.id} className="file-tile" onClick={() => void openFile(f)}>
                  <span className="ic"><FileText size={17} /></span>
                  <span style={{ minWidth: 0 }}><span className="nm" style={{ display: "block" }}>{f.filename}</span><span className="muted" style={{ fontSize: 12 }}>{formatBytes(f.size)}</span></span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <Actions c={c} canManage={canManage} act={act} />

      {done && (c.reporter_summary || c.outcome) && (
        <div className="card" style={{ marginBottom: 16, borderColor: "color-mix(in srgb, var(--green) 40%, var(--line))" }}>
          <div className="card-head"><h3>Result</h3>{c.outcome && <span className="badge tone-green">{OUTCOMES[c.outcome]}</span>}</div>
          {c.reporter_summary && <p>{c.reporter_summary}</p>}
        </div>
      )}

      <History c={c} canManage={canManage} act={act} />

      {finishing && <FinishModal c={c} status={finishing} onClose={() => setFinishing(null)} onDone={(next) => { setC(next); setFinishing(null); toast.show("Saved"); }} />}
      {preview && (
        <Modal title={preview.name} wide onClose={() => { URL.revokeObjectURL(preview.url); setPreview(null); }}>
          {preview.type.startsWith("image/") && /* eslint-disable-next-line @next/next/no-img-element */ <img src={preview.url} alt={preview.name} style={{ maxWidth: "100%", borderRadius: 12 }} />}
          {preview.type.startsWith("video/") && <video src={preview.url} controls style={{ maxWidth: "100%", borderRadius: 12 }} />}
        </Modal>
      )}
    </div>
  );
}

function AddFiles({ onFiles }: { onFiles: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button className="btn sm" disabled={busy} onClick={() => ref.current?.click()}><Paperclip size={14} /> {busy ? "Making files smaller…" : "Add"}</button>
      <input ref={ref} type="file" hidden multiple accept="image/*,video/*,application/pdf" onChange={async (e) => {
        const picked = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (!picked.length) return;
        setBusy(true);
        const ready: File[] = [];
        for (const original of picked) {
          try { ready.push((await prepareFile(original, 25 * 1024 * 1024)).file); } catch { toast.show(`${original.name} is too big.`, true); }
        }
        setBusy(false);
        if (ready.length) onFiles(ready);
      }} />
    </>
  );
}

/** What management will do about it, and whether it has been done. */
function Actions({ c, canManage, act }: { c: CaseDetail; canManage: boolean; act: (fn: () => Promise<CaseDetail>, ok?: string) => Promise<boolean> }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");

  async function toggle(id: string, done: boolean) {
    try {
      await cases.updateAction(id, { status: done ? "open" : "done" });
      setC();
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Could not update", true);
    }
  }
  const setC = () => void act(() => cases.get(c.id));

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-head"><h3>Action</h3><span className="sub">What will be done, and what is already done</span></div>
      {c.actions.length === 0 && <p className="muted sm" style={{ marginBottom: 10 }}>No action recorded yet.</p>}
      {c.actions.filter((a) => a.status !== "cancelled").map((a) => {
        const isDone = a.status === "done";
        return (
          <div className="list-row" key={a.id}>
            <button className="icon-btn" style={{ border: 0, background: "none", color: isDone ? "var(--green)" : "var(--muted)" }} disabled={!canManage} onClick={() => void toggle(a.id, isDone)} aria-label={isDone ? "Mark as not done" : "Mark as done"}>
              {isDone ? <CheckCircle2 size={22} /> : <Circle size={22} />}
            </button>
            <div className="grow">
              <b style={{ textDecoration: isDone ? "line-through" : undefined, color: isDone ? "var(--muted)" : "var(--ink)" }}>{a.title}</b>
              <div className="muted sm">{isDone ? `Done ${a.completed_at ? fmtDate(a.completed_at) : ""}` : a.due_date ? `To be done by ${fmtDate(a.due_date)}${a.overdue ? " - LATE" : ""}` : "To be done"}{a.owner ? ` · ${a.owner.name}` : ""}</div>
            </div>
            {canManage && !isDone && <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => void cases.deleteAction(a.id).then(setC)} aria-label="Remove"><Trash2 size={14} /></button>}
          </div>
        );
      })}
      {canManage && (
        <form className="row" style={{ marginTop: 12, flexWrap: "nowrap" }} onSubmit={(e) => { e.preventDefault(); if (title.trim().length < 2) return; void act(() => cases.addAction(c.id, { title, due_date: due || null }), "Action added").then((ok) => { if (ok) { setTitle(""); setDue(""); } }); }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Write the action, e.g. Pay the unpaid salary" aria-label="Action" />
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} style={{ width: 160 }} aria-label="Deadline" />
          <button className="btn primary" disabled={title.trim().length < 2}><Plus size={16} /> Add</button>
        </form>
      )}
    </div>
  );
}

/** Messages and everything that happened, newest first. */
function History({ c, canManage, act }: { c: CaseDetail; canManage: boolean; act: (fn: () => Promise<CaseDetail>, ok?: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const [toWorker, setToWorker] = useState(true);
  const events = [...c.events].reverse();
  return (
    <div className="card">
      <div className="card-head"><h3>History</h3></div>
      {canManage && (
        <div className="composer" style={{ marginBottom: 20 }}>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={toWorker ? "Write to the worker. They read it with their tracking code." : "Private note. Only management sees it."} />
          <div className="bar">
            <div className="seg">
              <button type="button" className={toWorker ? "on" : ""} onClick={() => setToWorker(true)}>To worker</button>
              <button type="button" className={!toWorker ? "on" : ""} onClick={() => setToWorker(false)}>Private note</button>
            </div>
            <span className="spacer" />
            <button className="btn primary sm" disabled={!text.trim()} onClick={() => void act(() => cases.message(c.id, text, toWorker), toWorker ? "Sent to the worker" : "Note saved").then((ok) => ok && setText(""))}>Save</button>
          </div>
        </div>
      )}
      <div className="timeline">
        {events.map((e) => (
          <div className="tl-item" key={e.id}>
            <span className={`tl-dot ${e.kind === "note" ? "note" : e.kind === "message_in" || e.kind === "created" ? "worker" : e.kind === "message_out" ? "out" : ""}`}><MessageSquare size={12} /></span>
            <div className="tl-body">
              <div className="tl-head">
                <b>{e.kind === "status" && e.meta.status ? `Status: ${STATUS[e.meta.status as Status]?.label ?? e.meta.status}` : EVENT_LABEL[e.kind] ?? e.kind}</b>
                <span className="muted">· {e.actor} · {fmtDateTime(e.at)}</span>
                {e.kind === "note" && <span className="chip">private</span>}
              </div>
              {e.body && e.kind !== "created" && <div className={`tl-text ${e.kind === "note" ? "note" : e.kind === "message_in" ? "worker" : ""}`}>{e.body}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FinishModal({ c, status, onClose, onDone }: { c: CaseDetail; status: Status; onClose: () => void; onDone: (c: CaseDetail) => void }) {
  const toast = useToast();
  const [outcome, setOutcome] = useState(c.outcome ?? "");
  const [message, setMessage] = useState(c.reporter_summary ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={status === "resolved" ? "Mark as resolved" : "Reject this complaint"} onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !outcome} onClick={async () => { setBusy(true); try { onDone(await cases.setStatus(c.id, { status, outcome, reporter_summary: message || null })); } catch (e) { toast.show(e instanceof ApiError ? e.message : "Could not save", true); setBusy(false); } }}>Save</button></>}>
      <div className="stack">
        <label className="field">Result
          <select value={outcome} onChange={(e) => setOutcome(e.target.value)}><option value="">Choose…</option>{Object.entries(OUTCOMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="field">Message to the worker (optional)
          <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What do you want the worker to know?" />
        </label>
      </div>
    </Modal>
  );
}
