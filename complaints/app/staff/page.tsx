"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ClipboardList, Inbox, Loader, Timer } from "lucide-react";
import { useCatalog } from "@/components/catalog";
import { Empty, SkeletonRows, StatusBadge } from "@/components/ui";
import { cases } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { DONE_STATUSES_CSV, PROGRESS_STATUSES } from "@/lib/labels";
import type { CaseAction, CaseRow, Notifications } from "@/lib/types";

const TONE: Record<string, string> = { blue: "var(--blue)", violet: "var(--violet)", red: "var(--red)", green: "var(--green)" };

/** Four numbers, the newest complaints and the actions still to do. Nothing else. */
export default function Dashboard() {
  const { categoryName } = useCatalog();
  const [counts, setCounts] = useState<{ new: number; progress: number; done: number } | null>(null);
  const [note, setNote] = useState<Notifications | null>(null);
  const [latest, setLatest] = useState<CaseRow[] | null>(null);
  const [actions, setActions] = useState<CaseAction[] | null>(null);

  useEffect(() => {
    Promise.all([
      cases.list({ view: "all", status: "new", limit: 1 }),
      cases.list({ view: "all", status: PROGRESS_STATUSES, limit: 1 }),
      cases.list({ view: "all", status: DONE_STATUSES_CSV, limit: 1 }),
    ])
      .then(([a, b, c]) => setCounts({ new: a.total, progress: b.total, done: c.total }))
      .catch(() => undefined);
    cases.notifications().then(setNote).catch(() => undefined);
    cases.list({ view: "all", sort: "created_at", order: "desc", limit: 8 }).then((r) => setLatest(r.items)).catch(() => setLatest([]));
    cases.allActions("active").then((r) => setActions(r.items.slice(0, 6))).catch(() => setActions([]));
  }, []);

  const tiles = [
    { label: "New", value: counts?.new, href: "/staff/cases?tab=new", icon: Inbox, tone: "blue" },
    { label: "In progress", value: counts?.progress, href: "/staff/cases?tab=progress", icon: Loader, tone: "violet" },
    { label: "Late", value: note?.overdue, href: "/staff/cases?tab=late", icon: Timer, tone: "red" },
    { label: "Resolved", value: counts?.done, href: "/staff/cases?tab=done", icon: CheckCircle2, tone: "green" },
  ];

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p>Worker complaints at a glance.</p>
        </div>
      </div>

      <div className="kpis">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="kpi link" style={{ ["--tone" as string]: TONE[t.tone] }}>
            <div className="lab"><span className="ic"><t.icon size={16} /></span>{t.label}</div>
            <div className="val">{t.value ?? "…"}</div>
          </Link>
        ))}
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)" }}>
        <div className="card">
          <div className="card-head">
            <h3>Latest complaints</h3>
            <Link href="/staff/cases" className="btn ghost sm">See all</Link>
          </div>
          {latest === null ? <SkeletonRows count={4} /> : latest.length === 0 ? <Empty title="No complaints yet" hint="They appear here as workers send them." /> : latest.map((c) => (
            <Link key={c.id} href={`/staff/cases/${c.id}`} className="list-row">
              <div className="grow">
                <div className="row" style={{ gap: 8 }}>
                  <b className="mono" style={{ fontSize: 13 }}>{c.case_no}</b>
                  <StatusBadge status={c.status} />
                  {c.overdue && <span className="chip warn">Late</span>}
                  {c.reporter_replied && <span className="chip gold">Worker replied</span>}
                </div>
                <div style={{ marginTop: 4, color: "var(--ink)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.subject || c.snippet}</div>
                <div className="muted sm">{categoryName(c.category)} · {c.site_name || "No site"} · {fmtDate(c.created_at)}</div>
              </div>
            </Link>
          ))}
        </div>

        <div className="card">
          <div className="card-head"><h3>Actions still to do</h3></div>
          {actions === null ? <SkeletonRows count={3} /> : actions.length === 0 ? <Empty icon={<ClipboardList size={36} strokeWidth={1.3} />} title="Nothing waiting" /> : actions.map((a) => (
            <Link key={a.id} href={`/staff/cases/${a.complaint_id}`} className="list-row">
              <div className="grow">
                <b style={{ color: "var(--ink)" }}>{a.title}</b>
                <div className="muted sm">{a.case_no}{a.due_date ? ` · by ${fmtDate(a.due_date)}` : ""}{a.overdue ? " · late" : ""}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
