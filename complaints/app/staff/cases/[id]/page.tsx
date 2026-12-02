"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle, Archive, ArrowLeft, Camera, CheckCircle2, ClipboardList, EyeOff, FileText, Flame, Lock, MessageSquare, MoreHorizontal,
  Paperclip, Plus, RotateCcw, Send, ShieldAlert, Star, StickyNote, Trash2, TrendingUp, UserCheck, UserRound, X,
} from "lucide-react";
import { useAuth } from "@/components/Auth";
import { useCatalog } from "@/components/catalog";
import { ConfirmModal, Empty, Modal, PriorityBadge, SkeletonRows, StatusBadge, useOutside, useToast } from "@/components/ui";
import { ApiError, cases } from "@/lib/api";
import { dueText, fmtDate, fmtDateTime, formatBytes, hoursText, timeAgo } from "@/lib/format";
import { ACCUSED_ROLES, ACTION_TYPES, EVENT_LABEL, OUTCOMES, PRIORITY, SOURCES, STATUS, STATUS_ORDER, VISIBILITY } from "@/lib/labels";
import type { CaseAction, CaseDetail, CaseEvent, Person, Status } from "@/lib/types";

export default function CaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { canManage, canAdmin, canSuper, user } = useAuth();
  const { categoryName } = useCatalog();
  const [c, setC] = useState<CaseDetail | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<null | "status" | "escalate" | "action" | "duplicate" | "archive" | "delete">(null);
  const [menu, setMenu] = useState(false);
  const [preview, setPreview] = useState<{ url: string; type: string; name: string } | null>(null);
  const menuRef = useOutside<HTMLDivElement>(() => setMenu(false));

  const load = useCallback(() => {
    cases
      .get(id)
      .then(setC)
      .catch((e: Error) => setError(e instanceof ApiError && e.status === 404 ? "This complaint was not found, or you do not have access to it." : e.message));
  }, [id]);

  useEffect(load, [load]);
  useEffect(() => {
    cases.people().then(setPeople).catch(() => undefined);
  }, []);

  async function act<T extends CaseDetail | void>(fn: () => Promise<T>, ok?: string) {
    try {
      const result = await fn();
      if (result) setC(result as CaseDetail);
      else load();
      if (ok) toast.show(ok);
      return true;
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Something went wrong", true);
      return false;
    }
  }

  if (error) {
    return (
      <div className="card"><Empty icon={<ShieldAlert size={40} strokeWidth={1.3} />} title={error} action={<Link href="/staff/cases" className="btn">Back to cases</Link>} /></div>
    );
  }
  if (!c) return <SkeletonRows count={6} height={80} />;

  const done = ["resolved", "closed", "rejected"].includes(c.status);
  const mine = c.assigned_to?.id === user.id;
  const dueResolve = dueText(c.due_at);

  async function openFile(file: CaseDetail["files"][number]) {
    try {
      const { url, type } = await cases.fileBlob(file.id);
      if (type.startsWith("image/") || type.startsWith("video/") || type === "application/pdf") setPreview({ url, type, name: file.filename });
      else {
        const a = document.createElement("a");
        a.href = url;
        a.download = file.filename;
        a.click();
      }
    } catch {
      toast.show("Could not open that file", true);
    }
  }

  return (
    <div className="rise">
      <div className="row" style={{ marginBottom: 12 }}>
        <Link href="/staff/cases" className="btn ghost sm"><ArrowLeft size={15} /> Cases</Link>
      </div>
      <div className="case-head">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="row" style={{ gap: 8, marginBottom: 8 }}>
            <b className="mono" style={{ color: "var(--muted)" }}>{c.case_no}</b>
            <StatusBadge status={c.status} />
            <PriorityBadge priority={c.priority} />
            {c.escalation_level > 0 && <span className="chip warn"><TrendingUp size={12} /> Escalated L{c.escalation_level}</span>}
            {c.safety_risk && <span className="chip warn"><Flame size={12} /> Safety risk</span>}
            {c.is_ongoing && <span className="chip warn">Still happening</span>}
            {c.restricted && <span className="chip"><Lock size={12} /> Restricted</span>}
            {c.archived && <span className="chip">Archived</span>}
            {c.reporter_replied && <span className="chip gold">Worker replied</span>}
          </div>
          <h1 className="case-title">{c.subject || c.snippet}</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            {categoryName(c.category)} · {c.site_name || "No site"} · received {fmtDateTime(c.created_at)} via {SOURCES[c.source] ?? c.source}
          </p>
        </div>
        {canManage && (
          <div className="row" style={{ alignItems: "flex-start" }}>
            {!c.assigned_to && !done && <button className="btn gold" onClick={() => void act(() => cases.assign(c.id, user.id), "Case assigned to you")}><UserCheck size={16} /> Take this case</button>}
            <button className="btn primary" onClick={() => setModal("status")}><CheckCircle2 size={16} /> {done ? "Reopen / update" : "Update status"}</button>
            {!done && c.escalation_level < 3 && <button className="btn" onClick={() => setModal("escalate")}><TrendingUp size={16} /> Escalate</button>}
            <div style={{ position: "relative" }} ref={menuRef}>
              <button className="icon-btn" onClick={() => setMenu((v) => !v)} aria-label="More"><MoreHorizontal size={18} /></button>
              {menu && (
                <div className="popover" style={{ right: 0, top: 44 }}>
                  <button className="item" onClick={() => { setMenu(false); setModal("duplicate"); }}><ClipboardList size={15} /> Mark as duplicate</button>
                  {canAdmin && (c.archived
                    ? <button className="item" onClick={() => { setMenu(false); void act(async () => { await cases.restore(c.id); load(); }, "Restored"); }}><RotateCcw size={15} /> Restore from archive</button>
                    : <button className="item" onClick={() => { setMenu(false); setModal("archive"); }}><Archive size={15} /> Archive</button>)}
                  {canSuper && c.archived && <button className="item" style={{ color: "var(--red)" }} onClick={() => { setMenu(false); setModal("delete"); }}><Trash2 size={15} /> Delete for good</button>}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="case-grid">
        <div className="stack" style={{ gap: 18 }}>
          <div className="card">
            <div className="card-head"><h3>The complaint</h3><span className="chip">{c.language.toUpperCase()}</span></div>
            <p className="desc">{c.description}</p>
            <div className="grid g2" style={{ marginTop: 18 }}>
              {c.desired_outcome && <Block title="What the worker wants" text={c.desired_outcome} />}
              {c.witnesses && <Block title="Witnesses" text={c.witnesses} />}
              {(c.incident_date || c.incident_location) && <Block title="When and where" text={[c.incident_date ? fmtDate(c.incident_date) : "", c.incident_location ?? ""].filter(Boolean).join(" · ")} />}
            </div>
          </div>

          <Conversation c={c} canManage={canManage} act={act} />

          <div className="card">
            <div className="card-head">
              <h3>Corrective actions</h3>
              {canManage && <button className="btn sm" onClick={() => setModal("action")}><Plus size={14} /> Add action</button>}
            </div>
            {c.actions.length === 0 ? (
              <p className="muted">No actions yet. Record what will be done to fix this (warning, payment correction, training, camp repair…).</p>
            ) : (
              c.actions.map((a) => <ActionRow key={a.id} a={a} canManage={canManage} onChange={load} />)
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <h3>Evidence</h3>
              {canManage && <UploadButton onFiles={(files) => act(() => cases.upload(c.id, files), "Files added")} />}
            </div>
            {c.files.length === 0 ? <p className="muted">No files attached.</p> : (
              <div className="grid g2">
                {c.files.map((f) => (
                  <button key={f.id} className="file-tile" onClick={() => void openFile(f)}>
                    <span className="ic"><FileText size={17} /></span>
                    <span style={{ minWidth: 0 }}>
                      <span className="nm" style={{ display: "block" }}>{f.filename}</span>
                      <span className="muted" style={{ fontSize: 12 }}>{formatBytes(f.size)} · from {f.by === "reporter" ? "worker" : "staff"} · {timeAgo(f.at)}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {done && (
            <div className="card" style={{ borderColor: "color-mix(in srgb, var(--green) 40%, var(--line))" }}>
              <div className="card-head"><h3>Resolution</h3>{c.outcome && <span className="badge tone-green">{OUTCOMES[c.outcome]}</span>}</div>
              <div className="stack">
                {c.reporter_summary && <Block title="Told to the worker" text={c.reporter_summary} />}
                {c.resolution_summary && <Block title="Internal write-up" text={c.resolution_summary} />}
                {c.satisfaction_rating ? (
                  <div>
                    <div className="muted sm" style={{ fontWeight: 700, marginBottom: 4 }}>WORKER FEEDBACK</div>
                    <div className="row" style={{ gap: 4, color: "var(--gold)" }}>{Array.from({ length: 5 }, (_, i) => <Star key={i} size={18} fill={i < (c.satisfaction_rating ?? 0) ? "currentColor" : "none"} />)}</div>
                    {c.satisfaction_comment && <p style={{ marginTop: 6 }}>{c.satisfaction_comment}</p>}
                  </div>
                ) : <p className="muted sm">The worker has not rated the result yet.</p>}
              </div>
            </div>
          )}
        </div>

        <div className="stack" style={{ gap: 18 }}>
          <div className="card">
            <div className="card-head"><h3>Workflow</h3></div>
            <div className="stack">
              <label className="field">Assigned to
                <select disabled={!canManage} value={c.assigned_to?.id ?? ""} onChange={(e) => void act(() => cases.assign(c.id, e.target.value || null), "Assignment updated")}>
                  <option value="">Unassigned</option>
                  {people.filter((p) => canAdmin || p.id === user.id || p.id === c.assigned_to?.id).map((p) => <option key={p.id} value={p.id}>{p.name}{p.id === user.id ? " (me)" : ""}</option>)}
                </select>
              </label>
              <label className="field">Priority
                <select disabled={!canManage} value={c.priority} onChange={(e) => void act(() => cases.update(c.id, { priority: e.target.value }), "Priority updated")}>
                  {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </label>
              {!done && <SlaBar label="First response" created={c.created_at} due={c.response_due_at} doneAt={c.first_response_at} />}
              {!done && <SlaBar label="Resolve by" created={c.created_at} due={c.due_at} doneAt={null} />}
              <div className="muted sm">
                {done ? <>Resolved in {hoursText(c.resolved_at ? (new Date(c.resolved_at).getTime() - new Date(c.created_at).getTime()) / 3600000 : null)}</> : <>{dueResolve.text}</>}
                {c.reopen_count > 0 && <> · reopened {c.reopen_count}×</>}
              </div>
              {mine && <span className="chip gold" style={{ alignSelf: "flex-start" }}><UserCheck size={12} /> This is your case</span>}
            </div>
          </div>

          <div className="card">
            <div className="card-head"><h3>The worker</h3><span className="badge plain tone-slate">{VISIBILITY[c.visibility].label}</span></div>
            {c.identity ? (
              <dl className="meta-list">
                <dt>Name</dt><dd>{c.identity.name}</dd>
                {c.identity.employee_id && <><dt>Employee ID</dt><dd>{c.identity.employee_id}</dd></>}
                {c.identity.phone && <><dt>Phone</dt><dd><a href={`tel:${c.identity.phone}`} style={{ color: "var(--blue)" }}>{c.identity.phone}</a></dd></>}
                {c.identity.job_title && <><dt>Trade</dt><dd>{c.identity.job_title}</dd></>}
                {c.identity.nationality && <><dt>Nationality</dt><dd>{c.identity.nationality}</dd></>}
              </dl>
            ) : (
              <div className="alert info" style={{ display: "flex", gap: 8 }}>
                {c.visibility === "anonymous" ? <EyeOff size={16} /> : <Lock size={16} />}
                <span>{c.identity_note}</span>
              </div>
            )}
            {c.visibility === "confidential" && c.identity && <p className="hint" style={{ marginTop: 10 }}>Every time you open this identity it is recorded in the activity log.</p>}
            {canAdmin && c.visibility !== "anonymous" && (
              <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => void act(() => cases.update(c.id, { visibility: c.visibility === "named" ? "confidential" : "named" }), "Identity protection changed")}>
                <Lock size={13} /> {c.visibility === "named" ? "Make confidential" : "Allow handlers to see identity"}
              </button>
            )}
          </div>

          <div className="card">
            <div className="card-head"><h3>Complaint against</h3></div>
            {c.accused_name || c.accused_role ? (
              <dl className="meta-list">
                {c.accused_name && <><dt>Name</dt><dd><Link href={`/staff/cases?view=all&accused=${encodeURIComponent(c.accused_name)}`} style={{ color: "var(--blue)", fontWeight: 600 }}>{c.accused_name}</Link></dd></>}
                {c.accused_role && <><dt>Role</dt><dd>{ACCUSED_ROLES[c.accused_role] ?? c.accused_role}</dd></>}
                <dt>Site</dt><dd>{c.site_name || "-"}</dd>
              </dl>
            ) : <p className="muted">The complaint is not about one named person.</p>}
            {c.related.some((r) => r.same_person) && (
              <div className="alert warn" style={{ marginTop: 12 }}>
                <AlertTriangle size={14} style={{ verticalAlign: "-2px" }} /> {c.related.filter((r) => r.same_person).length} other complaint(s) name the same person.
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head"><h3>Related cases</h3></div>
            {c.related.length === 0 ? <p className="muted">No similar cases found.</p> : c.related.map((r) => (
              <Link key={r.id} href={`/staff/cases/${r.id}`} className="list-row" style={{ padding: "10px 0" }}>
                <div className="grow">
                  <div className="row" style={{ gap: 6 }}><b className="mono" style={{ fontSize: 12.5 }}>{r.case_no}</b><StatusBadge status={r.status as Status} />{r.same_person && <span className="chip warn">same person</span>}</div>
                  <div className="cell-sub" style={{ maxWidth: 300 }}>{r.subject}</div>
                </div>
              </Link>
            ))}
          </div>

          <Tags c={c} canManage={canManage} act={act} />
        </div>
      </div>

      {modal === "status" && <StatusModal c={c} onClose={() => setModal(null)} onDone={(next) => { setC(next); setModal(null); toast.show("Status updated"); }} />}
      {modal === "escalate" && <TextModal title="Escalate this case" label="Why does it need senior attention?" button="Escalate" onClose={() => setModal(null)} onSubmit={async (text) => { if (await act(() => cases.escalate(c.id, text), "Escalated")) setModal(null); }} />}
      {modal === "duplicate" && <TextModal title="Mark as duplicate" label="Case number of the original (e.g. NC-00012)" single button="Mark duplicate" onClose={() => setModal(null)} onSubmit={async (text) => { if (await act(() => cases.duplicate(c.id, text), "Marked as duplicate")) setModal(null); }} />}
      {modal === "action" && <ActionModal people={people} onClose={() => setModal(null)} onSubmit={async (body) => { if (await act(() => cases.addAction(c.id, body), "Action added")) setModal(null); }} />}
      {modal === "archive" && <ConfirmModal title="Archive this case?" text="It disappears from the normal lists but nothing is deleted. You can restore it any time." confirmLabel="Archive" onClose={() => setModal(null)} onConfirm={async () => { await act(async () => { await cases.archive(c.id); router.push("/staff/cases"); }); }} />}
      {modal === "delete" && <ConfirmModal title="Delete for good?" danger text="This erases the complaint, its conversation and its evidence permanently. This cannot be undone." confirmLabel="Delete forever" onClose={() => setModal(null)} onConfirm={async () => { await act(async () => { await cases.remove(c.id); router.push("/staff/cases"); }); }} />}
      {preview && (
        <Modal title={preview.name} wide onClose={() => { URL.revokeObjectURL(preview.url); setPreview(null); }}>
          {preview.type.startsWith("image/") && /* eslint-disable-next-line @next/next/no-img-element */ <img src={preview.url} alt={preview.name} style={{ maxWidth: "100%", borderRadius: 12 }} />}
          {preview.type.startsWith("video/") && <video src={preview.url} controls style={{ maxWidth: "100%", borderRadius: 12 }} />}
          {preview.type === "application/pdf" && <a className="btn primary" href={preview.url} target="_blank" rel="noopener noreferrer">Open PDF</a>}
        </Modal>
      )}
    </div>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <div className="muted sm" style={{ fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", fontSize: 11.5, marginBottom: 4 }}>{title}</div>
      <p style={{ whiteSpace: "pre-wrap", color: "var(--ink)" }}>{text}</p>
    </div>
  );
}

function SlaBar({ label, created, due, doneAt }: { label: string; created: string; due: string | null; doneAt: string | null }) {
  if (!due) return null;
  const start = new Date(created).getTime();
  const end = new Date(due).getTime();
  const now = doneAt ? new Date(doneAt).getTime() : Date.now();
  const pct = Math.max(2, Math.min(100, ((now - start) / Math.max(1, end - start)) * 100));
  const late = now > end;
  const info = doneAt ? { text: `Answered ${timeAgo(doneAt)}`, late: false } : dueText(due);
  return (
    <div>
      <div className="row between sm" style={{ marginBottom: 5 }}><span className="muted" style={{ fontWeight: 600 }}>{label}</span><span className={`sla ${info.late || late ? "late" : "ok"}`}>{info.text}</span></div>
      <div className="sla-bar"><i className={late && !doneAt ? "late" : pct > 75 && !doneAt ? "warn" : ""} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function UploadButton({ onFiles }: { onFiles: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="btn sm" onClick={() => ref.current?.click()}><Paperclip size={14} /> Add files</button>
      <input ref={ref} type="file" hidden multiple accept="image/*,video/mp4,video/webm,application/pdf" onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; if (files.length) onFiles(files); }} />
    </>
  );
}

const KIND_ICON: Record<string, { icon: React.ReactNode; cls: string }> = {
  created: { icon: <FileText size={12} />, cls: "worker" },
  message_in: { icon: <MessageSquare size={12} />, cls: "worker" },
  reopen: { icon: <RotateCcw size={12} />, cls: "warn" },
  rating: { icon: <Star size={12} />, cls: "ok" },
  message_out: { icon: <Send size={12} />, cls: "out" },
  note: { icon: <StickyNote size={12} />, cls: "note" },
  escalation: { icon: <TrendingUp size={12} />, cls: "warn" },
  status: { icon: <CheckCircle2 size={12} />, cls: "ok" },
  identity_viewed: { icon: <Lock size={12} />, cls: "warn" },
  file: { icon: <Camera size={12} />, cls: "" },
  assigned: { icon: <UserRound size={12} />, cls: "" },
};

function Conversation({ c, canManage, act }: { c: CaseDetail; canManage: boolean; act: (fn: () => Promise<CaseDetail>, ok?: string) => Promise<boolean> }) {
  const [mode, setMode] = useState<"worker" | "note">("worker");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const events: CaseEvent[] = [...c.events].reverse();

  async function send() {
    setBusy(true);
    const ok = await act(() => cases.message(c.id, text, mode === "worker"), mode === "worker" ? "Sent to the worker" : "Note saved");
    if (ok) setText("");
    setBusy(false);
  }

  return (
    <div className="card">
      <div className="card-head"><h3>Conversation &amp; history</h3><span className="sub">{events.length} entries</span></div>
      {canManage && (
        <div className="composer" style={{ marginBottom: 20 }}>
          <div className="tabs" style={{ padding: "0 8px" }}>
            <button className={mode === "worker" ? "on" : ""} onClick={() => setMode("worker")}><Send size={14} /> Reply to worker</button>
            <button className={mode === "note" ? "on" : ""} onClick={() => setMode("note")}><StickyNote size={14} /> Internal note</button>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === "worker" ? "Write to the worker. They read this on the tracking page, in their own language, so keep it short and clear…" : "Private note for the team. The worker never sees this…"} />
          <div className="bar">
            <span className="muted sm">{mode === "worker" ? "Visible to the worker" : "Only staff can see this"}</span>
            <span className="spacer" />
            <button className="btn primary sm" disabled={busy || !text.trim()} onClick={() => void send()}>{mode === "worker" ? "Send to worker" : "Save note"}</button>
          </div>
        </div>
      )}
      <div className="timeline">
        {events.map((e) => {
          const meta = KIND_ICON[e.kind] ?? { icon: <CheckCircle2 size={12} />, cls: "" };
          const title = e.kind === "status" && e.meta.status ? `Status: ${STATUS[e.meta.status as Status]?.label ?? e.meta.status}` : EVENT_LABEL[e.kind] ?? e.kind;
          const showBody = e.body && !(e.kind === "created");
          return (
            <div className="tl-item" key={e.id}>
              <span className={`tl-dot ${meta.cls}`}>{meta.icon}</span>
              <div className="tl-body">
                <div className="tl-head">
                  <b>{title}</b>
                  <span className="muted">· {e.actor} · {fmtDateTime(e.at)}</span>
                  {e.public && ["status", "message_out"].includes(e.kind) && <span className="chip" title="The worker can see this">visible to worker</span>}
                </div>
                {showBody && <div className={`tl-text ${e.kind === "note" ? "note" : e.kind === "message_in" || e.kind === "reopen" ? "worker" : ""}`}>{e.body}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ActionRow({ a, canManage, onChange }: { a: CaseAction; canManage: boolean; onChange: () => void }) {
  const toast = useToast();
  async function setStatus(status: string) {
    try {
      await cases.updateAction(a.id, { status });
      onChange();
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Could not update", true);
    }
  }
  const tone = a.status === "done" ? "green" : a.status === "cancelled" ? "gray" : a.overdue ? "red" : a.status === "in_progress" ? "amber" : "blue";
  return (
    <div className="list-row">
      <div className="grow">
        <div className="row" style={{ gap: 8 }}>
          <b style={{ textDecoration: a.status === "cancelled" ? "line-through" : undefined }}>{a.title}</b>
          <span className={`badge tone-${tone}`}>{a.status.replace("_", " ")}</span>
          <span className="chip">{ACTION_TYPES[a.type] ?? a.type}</span>
        </div>
        {a.description && <div className="muted sm" style={{ marginTop: 3 }}>{a.description}</div>}
        <div className="muted sm" style={{ marginTop: 3 }}>{a.owner ? `Owner: ${a.owner.name}` : "No owner"}{a.due_date ? ` · due ${fmtDate(a.due_date)}` : ""}{a.overdue ? " · OVERDUE" : ""}{a.completed_at ? ` · done ${timeAgo(a.completed_at)}` : ""}</div>
      </div>
      {canManage && a.status !== "done" && a.status !== "cancelled" && (
        <div className="row" style={{ gap: 6 }}>
          {a.status === "open" && <button className="btn sm" onClick={() => void setStatus("in_progress")}>Start</button>}
          <button className="btn sm primary" onClick={() => void setStatus("done")}>Done</button>
          <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => void setStatus("cancelled")} aria-label="Cancel action"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}

function Tags({ c, canManage, act }: { c: CaseDetail; canManage: boolean; act: (fn: () => Promise<CaseDetail>, ok?: string) => Promise<boolean> }) {
  const [value, setValue] = useState("");
  return (
    <div className="card">
      <div className="card-head"><h3>Tags</h3></div>
      <div className="pill-list">
        {c.tags.length === 0 && <span className="muted sm">No tags</span>}
        {c.tags.map((t) => (
          <span className="chip" key={t}>{t}{canManage && <button style={{ border: 0, background: "none", padding: 0, color: "var(--muted)", display: "grid" }} onClick={() => void act(() => cases.update(c.id, { tags: c.tags.filter((x) => x !== t) }))} aria-label={`Remove ${t}`}><X size={11} /></button>}</span>
        ))}
      </div>
      {canManage && (
        <form style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); if (value.trim()) { void act(() => cases.update(c.id, { tags: [...c.tags, value.trim()] })); setValue(""); } }}>
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Add a tag and press Enter" maxLength={30} />
        </form>
      )}
    </div>
  );
}

function StatusModal({ c, onClose, onDone }: { c: CaseDetail; onClose: () => void; onDone: (c: CaseDetail) => void }) {
  const toast = useToast();
  const [status, setStatus] = useState<Status>(c.status === "new" ? "in_review" : c.status);
  const [publicNote, setPublicNote] = useState("");
  const [internal, setInternal] = useState("");
  const [outcome, setOutcome] = useState(c.outcome ?? "");
  const [reporterSummary, setReporterSummary] = useState(c.reporter_summary ?? "");
  const [summary, setSummary] = useState(c.resolution_summary ?? "");
  const [busy, setBusy] = useState(false);
  const finishing = status === "resolved" || status === "closed";

  async function save() {
    setBusy(true);
    try {
      onDone(await cases.setStatus(c.id, { status, public_note: publicNote || null, internal_note: internal || null, outcome: outcome || null, reporter_summary: finishing ? reporterSummary || null : null, resolution_summary: finishing ? summary || null : null }));
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Could not update", true);
      setBusy(false);
    }
  }

  return (
    <Modal title="Update status" wide onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy} onClick={() => void save()}>Save</button></>}>
      <div className="stack">
        <div className="grid g2">
          {STATUS_ORDER.map((s) => (
            <button key={s} type="button" className={`choice ${status === s ? "on" : ""}`} style={{ padding: 12 }} onClick={() => setStatus(s)}>
              <span><b style={{ fontSize: 14 }}>{STATUS[s].label}</b><span style={{ fontSize: 12.5 }}>{STATUS[s].hint}</span></span>
            </button>
          ))}
        </div>
        <label className="field">
          {status === "awaiting_reporter" ? "Question for the worker (required)" : "Message to the worker (optional)"}
          <textarea rows={3} value={publicNote} onChange={(e) => setPublicNote(e.target.value)} placeholder="The worker sees this on their tracking page." />
        </label>
        {finishing && (
          <>
            <label className="field">Outcome (required)
              <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                <option value="">Choose…</option>
                {Object.entries(OUTCOMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field">What should we tell the worker about the result?
              <textarea rows={3} value={reporterSummary} onChange={(e) => setReporterSummary(e.target.value)} />
            </label>
            <label className="field">Internal write-up (findings, decision, who agreed)
              <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
            </label>
          </>
        )}
        <label className="field">Internal note (optional)
          <textarea rows={2} value={internal} onChange={(e) => setInternal(e.target.value)} placeholder="Only staff see this." />
        </label>
      </div>
    </Modal>
  );
}

function TextModal({ title, label, button, single, onClose, onSubmit }: { title: string; label: string; button: string; single?: boolean; onClose: () => void; onSubmit: (text: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={title} onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || text.trim().length < 3} onClick={async () => { setBusy(true); await onSubmit(text.trim()); setBusy(false); }}>{button}</button></>}>
      <label className="field">{label}
        {single ? <input value={text} onChange={(e) => setText(e.target.value)} autoFocus /> : <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} autoFocus />}
      </label>
    </Modal>
  );
}

function ActionModal({ people, onClose, onSubmit }: { people: Person[]; onClose: () => void; onSubmit: (body: Record<string, unknown>) => Promise<void> }) {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [type, setType] = useState("other");
  const [description, setDescription] = useState("");
  const [owner, setOwner] = useState(user.id);
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Add corrective action" onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || title.trim().length < 2} onClick={async () => { setBusy(true); await onSubmit({ title, type, description, owner_id: owner || null, due_date: due || null }); setBusy(false); }}>Add action</button></>}>
      <div className="stack">
        <label className="field">What will be done?<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Pay the two months of unpaid salary" autoFocus /></label>
        <div className="grid g2">
          <label className="field">Type<select value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(ACTION_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="field">Deadline<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        </div>
        <label className="field">Owner<select value={owner} onChange={(e) => setOwner(e.target.value)}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="field">Details (optional)<textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
      </div>
    </Modal>
  );
}
