"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/Auth";
import { Empty, SkeletonRows } from "@/components/ui";
import { cases } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { EVENT_LABEL } from "@/lib/labels";
import type { ActivityItem } from "@/lib/types";

const KINDS = ["", "created", "status", "assigned", "message_out", "message_in", "note", "escalation", "action", "identity_viewed", "archive", "edit"];

export default function ActivityPage() {
  const { canAdmin } = useAuth();
  const [kind, setKind] = useState("");
  const [rows, setRows] = useState<ActivityItem[] | null>(null);

  useEffect(() => {
    if (!canAdmin) return;
    setRows(null);
    cases.activity(kind || undefined).then(setRows).catch(() => setRows([]));
  }, [kind, canAdmin]);

  if (!canAdmin) return <div className="alert warn">The activity log is for complaints admins.</div>;

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <div className="eyebrow">Audit</div>
          <h1>Activity log</h1>
          <p>Everything that happened on every case, newest first. Opening a confidential worker&apos;s identity is recorded here.</p>
        </div>
        <select value={kind} onChange={(e) => setKind(e.target.value)} style={{ width: "auto" }} aria-label="Filter">
          {KINDS.map((k) => <option key={k} value={k}>{k ? EVENT_LABEL[k] ?? k : "All activity"}</option>)}
        </select>
      </div>
      {rows === null ? <SkeletonRows count={8} /> : rows.length === 0 ? <div className="card"><Empty title="Nothing yet" /></div> : (
        <div className="table-wrap">
          <table className="t">
            <thead><tr><th>When</th><th>Case</th><th>Event</th><th>By</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td className="muted sm" style={{ whiteSpace: "nowrap" }}>{fmtDateTime(e.at)}</td>
                  <td><Link href={`/staff/cases/${e.case_id}`} style={{ color: "var(--blue)", fontWeight: 600 }}>{e.case_no}</Link><span className="cell-sub">{e.site_name}</span></td>
                  <td><span className={`badge plain ${e.kind === "identity_viewed" || e.kind === "escalation" ? "tone-red" : "tone-slate"}`}>{EVENT_LABEL[e.kind] ?? e.kind}</span></td>
                  <td>{e.actor}</td>
                  <td className="muted sm" style={{ maxWidth: 420 }}>{e.kind === "note" || e.kind === "message_in" ? <span className="cell-sub" style={{ maxWidth: 420 }}>{e.body}</span> : e.body}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
