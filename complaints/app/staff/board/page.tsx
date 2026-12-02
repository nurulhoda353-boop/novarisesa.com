"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, EyeOff, Flame, Lock, MessageSquareReply } from "lucide-react";
import { useAuth } from "@/components/Auth";
import { useCatalog } from "@/components/catalog";
import { Modal, PriorityBadge, SkeletonRows, useToast } from "@/components/ui";
import { ApiError, cases } from "@/lib/api";
import { dueText, timeAgo } from "@/lib/format";
import { BOARD_COLUMNS, OUTCOMES, PRIORITY, STATUS } from "@/lib/labels";
import type { CaseRow, Status } from "@/lib/types";

const TONE_VAR: Record<string, string> = {
  blue: "var(--blue)", violet: "var(--violet)", amber: "var(--amber)", orange: "var(--orange)", teal: "var(--teal)",
  green: "var(--green)", gray: "var(--gray)", slate: "var(--slate)", red: "var(--red)",
};

export default function BoardPage() {
  const router = useRouter();
  const toast = useToast();
  const { canManage } = useAuth();
  const { sites, categoryName } = useCatalog();
  const [rows, setRows] = useState<CaseRow[] | null>(null);
  const [site, setSite] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [priority, setPriority] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<Status | null>(null);
  const [move, setMove] = useState<{ row: CaseRow; to: Status } | null>(null);

  const load = useCallback(() => {
    cases
      .list({ view: "all", site, priority, assigned: mineOnly ? "me" : undefined, sort: "last_activity_at", order: "desc", limit: 500 })
      .then((r) => setRows(r.items))
      .catch((e: Error) => toast.show(e.message, true));
  }, [site, priority, mineOnly, toast]);
  useEffect(load, [load]);

  async function drop(to: Status) {
    const row = rows?.find((r) => r.id === drag);
    setDrag(null);
    setOver(null);
    if (!row || row.status === to) return;
    if (!canManage) return toast.show("You can view the board but not move cases", true);
    if (to === "awaiting_reporter" || to === "resolved" || to === "closed") {
      setMove({ row, to });
      return;
    }
    setRows((prev) => prev?.map((r) => (r.id === row.id ? { ...r, status: to } : r)) ?? prev);
    try {
      await cases.setStatus(row.id, { status: to });
      toast.show(`${row.case_no} moved to ${STATUS[to].label}`);
      load();
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Could not move the case", true);
      load();
    }
  }

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <div className="eyebrow">Board</div>
          <h1>Case board</h1>
          <p>Drag a card to another column to move it through the process.</p>
        </div>
        <div className="filters" style={{ margin: 0 }}>
          <select value={site} onChange={(e) => setSite(e.target.value)} aria-label="Site"><option value="">All sites</option>{sites.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}</select>
          <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority"><option value="">Any priority</option>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <div className="seg"><button className={!mineOnly ? "on" : ""} onClick={() => setMineOnly(false)}>Everyone</button><button className={mineOnly ? "on" : ""} onClick={() => setMineOnly(true)}>Mine</button></div>
        </div>
      </div>

      {!rows ? <SkeletonRows count={4} height={120} /> : (
        <div className="board">
          {BOARD_COLUMNS.map((status) => {
            let list = rows.filter((r) => r.status === status);
            if (status === "resolved") list = list.slice(0, 12);
            return (
              <div
                key={status}
                className={`col ${over === status ? "over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(status); }}
                onDragLeave={() => setOver((cur) => (cur === status ? null : cur))}
                onDrop={() => void drop(status)}
              >
                <div className="col-head">
                  <i style={{ width: 10, height: 10, borderRadius: 3, background: TONE_VAR[STATUS[status].tone] }} />
                  {STATUS[status].label}
                  <span className="count">{rows.filter((r) => r.status === status).length}</span>
                </div>
                {list.length === 0 && <div className="muted sm" style={{ textAlign: "center", padding: "22px 8px" }}>Nothing here</div>}
                {list.map((c) => (
                  <div
                    key={c.id}
                    className={`kcard ${drag === c.id ? "dragging" : ""}`}
                    draggable={canManage}
                    onDragStart={() => setDrag(c.id)}
                    onDragEnd={() => { setDrag(null); setOver(null); }}
                    onClick={() => router.push(`/staff/cases/${c.id}`)}
                  >
                    <div className="row between" style={{ gap: 6 }}>
                      <b className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>{c.case_no}</b>
                      <PriorityBadge priority={c.priority} />
                    </div>
                    <div className="ttl">{c.subject || c.snippet}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{categoryName(c.category)} · {c.site_name || "No site"}</div>
                    <div className="row" style={{ gap: 6 }}>
                      {c.reporter_replied && <span className="chip gold"><MessageSquareReply size={11} /> replied</span>}
                      {c.safety_risk && <span className="chip warn"><Flame size={11} /></span>}
                      {c.has_evidence && <Camera size={13} color="var(--muted)" />}
                      {c.visibility === "anonymous" && <EyeOff size={13} color="var(--muted)" />}
                      {c.restricted && <Lock size={13} color="var(--muted)" />}
                      <span className="spacer" />
                      {["resolved", "closed", "rejected"].includes(c.status) ? <span className="muted" style={{ fontSize: 11.5 }}>{timeAgo(c.resolved_at)}</span> : <span className={`sla ${c.overdue ? "late" : "ok"}`} style={{ fontSize: 11.5 }}>{dueText(c.due_at).text}</span>}
                    </div>
                    <div className="row" style={{ gap: 6, fontSize: 12 }}>
                      {c.assigned_to ? <><span className="avatar sm">{c.assigned_to.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span><span className="muted">{c.assigned_to.name}</span></> : <span className="muted">Unassigned</span>}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
      <p className="muted sm" style={{ marginTop: 10 }}>Closed and no-action cases are not shown on the board. Find them under <Link href="/staff/cases?view=done" style={{ textDecoration: "underline" }}>Cases</Link>.</p>
      {move && <MoveModal row={move.row} to={move.to} onClose={() => setMove(null)} onDone={() => { setMove(null); load(); }} />}
    </div>
  );
}

function MoveModal({ row, to, onClose, onDone }: { row: CaseRow; to: Status; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [outcome, setOutcome] = useState("");
  const [busy, setBusy] = useState(false);
  const finishing = to === "resolved" || to === "closed";
  async function save() {
    setBusy(true);
    try {
      await cases.setStatus(row.id, finishing ? { status: to, outcome, reporter_summary: note || null } : { status: to, public_note: note });
      toast.show(`${row.case_no} moved to ${STATUS[to].label}`);
      onDone();
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Could not move the case", true);
      setBusy(false);
    }
  }
  return (
    <Modal title={`Move ${row.case_no} to ${STATUS[to].label}`} onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || (to === "awaiting_reporter" && !note.trim()) || (finishing && !outcome)} onClick={() => void save()}>Move</button></>}>
      <div className="stack">
        {finishing && (
          <label className="field">Outcome (required)
            <select value={outcome} onChange={(e) => setOutcome(e.target.value)}><option value="">Choose…</option>{Object.entries(OUTCOMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
        )}
        <label className="field">{to === "awaiting_reporter" ? "Question for the worker (required)" : "What should we tell the worker? (optional)"}
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
    </Modal>
  );
}
