"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ClipboardCheck } from "lucide-react";
import { useAuth } from "@/components/Auth";
import { Empty, SkeletonRows, useToast } from "@/components/ui";
import { ApiError, cases } from "@/lib/api";
import { fmtDate, timeAgo } from "@/lib/format";
import { ACTION_TYPES } from "@/lib/labels";
import type { CaseAction } from "@/lib/types";

const TABS = [
  { key: "active", label: "To do" },
  { key: "overdue", label: "Overdue" },
  { key: "done", label: "Completed" },
  { key: "all", label: "All" },
];

export default function ActionsPage() {
  const { canManage } = useAuth();
  const toast = useToast();
  const [state, setState] = useState("active");
  const [mine, setMine] = useState(false);
  const [rows, setRows] = useState<CaseAction[] | null>(null);

  const load = useCallback(() => {
    setRows(null);
    cases.allActions(state, mine).then((r) => setRows(r.items)).catch((e: Error) => { toast.show(e.message, true); setRows([]); });
  }, [state, mine, toast]);
  useEffect(load, [load]);

  async function update(a: CaseAction, status: string) {
    try {
      await cases.updateAction(a.id, { status });
      load();
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Could not update", true);
    }
  }

  const overdue = rows?.filter((a) => a.overdue).length ?? 0;

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <div className="eyebrow">Follow-through</div>
          <h1>Corrective actions</h1>
          <p>A complaint is only solved when the action decided for it is actually done.</p>
        </div>
        <div className="seg"><button className={!mine ? "on" : ""} onClick={() => setMine(false)}>Everyone</button><button className={mine ? "on" : ""} onClick={() => setMine(true)}>Mine</button></div>
      </div>
      <div className="tabs" style={{ marginBottom: 14 }}>
        {TABS.map((t) => <button key={t.key} className={state === t.key ? "on" : ""} onClick={() => setState(t.key)}>{t.label}{t.key === "active" && overdue > 0 && state === "active" ? <span className="count" style={{ background: "var(--red)", color: "#fff" }}>{overdue} late</span> : null}</button>)}
      </div>
      {rows === null ? <SkeletonRows count={6} /> : rows.length === 0 ? (
        <div className="card"><Empty icon={<ClipboardCheck size={40} strokeWidth={1.3} />} title="No actions here" hint="Actions you add inside a case show up in this list." /></div>
      ) : (
        <div className="table-wrap">
          <table className="t">
            <thead><tr><th>Action</th><th>Case</th><th>Owner</th><th>Deadline</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td><span className="cell-main">{a.title}</span><span className="cell-sub">{ACTION_TYPES[a.type] ?? a.type}</span></td>
                  <td><Link href={`/staff/cases/${a.complaint_id}`} style={{ color: "var(--blue)", fontWeight: 600 }}>{a.case_no}</Link><span className="cell-sub">{a.case_subject}</span></td>
                  <td>{a.owner?.name ?? <span className="muted">-</span>}</td>
                  <td><span className={`sla ${a.overdue ? "late" : "ok"}`}>{a.due_date ? fmtDate(a.due_date) : "-"}{a.overdue ? " · overdue" : ""}</span></td>
                  <td><span className={`badge tone-${a.status === "done" ? "green" : a.status === "cancelled" ? "gray" : a.overdue ? "red" : a.status === "in_progress" ? "amber" : "blue"}`}>{a.status.replace("_", " ")}</span>{a.completed_at && <span className="cell-sub">{timeAgo(a.completed_at)}</span>}</td>
                  <td className="right">
                    {canManage && (a.status === "open" || a.status === "in_progress") && <button className="btn sm primary" onClick={() => void update(a, "done")}><CheckCircle2 size={14} /> Done</button>}
                    {canManage && a.status === "done" && <button className="btn sm" onClick={() => void update(a, "open")}>Reopen</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
