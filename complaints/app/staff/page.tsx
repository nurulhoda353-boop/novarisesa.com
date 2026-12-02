"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, Flame, Gauge, Inbox, MessageSquareReply, Smile, Timer, UserX } from "lucide-react";
import { useAuth } from "@/components/Auth";
import { useCatalog } from "@/components/catalog";
import { Columns, Donut, FlowChart, HBars, Ring } from "@/components/charts";
import { Empty, PriorityBadge, SkeletonRows, StatusBadge } from "@/components/ui";
import { cases } from "@/lib/api";
import { dueText, hoursText, isoDay, timeAgo } from "@/lib/format";
import { PRIORITY, STATUS, STATUS_ORDER } from "@/lib/labels";
import type { CaseRow, Stats } from "@/lib/types";

const RANGES = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
  { key: "all", label: "All time" },
];
const TONE_VAR: Record<string, string> = {
  blue: "var(--blue)", violet: "var(--violet)", amber: "var(--amber)", orange: "var(--orange)", teal: "var(--teal)",
  green: "var(--green)", gray: "var(--gray)", slate: "var(--slate)", red: "var(--red)",
};

export default function Overview() {
  const { user } = useAuth();
  const { categoryName } = useCatalog();
  const [range, setRange] = useState("30");
  const [stats, setStats] = useState<Stats | null>(null);
  const [attention, setAttention] = useState<CaseRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setStats(null);
    const from = range === "all" ? undefined : isoDay(new Date(Date.now() - (Number(range) - 1) * 86400000));
    cases
      .stats({ from })
      .then(setStats)
      .catch((e: Error) => setError(e.message));
  }, [range]);

  useEffect(() => {
    cases
      .list({ view: "open", sort: "priority", order: "desc", limit: 40 })
      .then((r) => {
        const rank = (c: CaseRow) => (c.overdue ? 4 : 0) + (c.reporter_replied ? 3 : 0) + (c.safety_risk ? 3 : 0) + PRIORITY[c.priority].rank + (c.status === "new" ? 1 : 0);
        setAttention([...r.items].sort((a, b) => rank(b) - rank(a)).slice(0, 7));
      })
      .catch(() => setAttention([]));
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const statusSlices = useMemo(
    () => STATUS_ORDER.map((s) => ({ label: STATUS[s].label, value: stats?.by_status.find((x) => x.key === s)?.count ?? 0, color: TONE_VAR[STATUS[s].tone] })).filter((s) => s.value > 0),
    [stats],
  );

  if (error) return <div className="alert error">{error}</div>;
  const t = stats?.totals;
  const r = stats?.rates;

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <div className="eyebrow">Overview</div>
          <h1>
            {greeting}, {user.full_name.split(" ")[0]}
          </h1>
          <p>Every worker complaint, who is handling it and how fast we are responding.</p>
        </div>
        <div className="seg" role="group" aria-label="Date range">
          {RANGES.map((item) => (
            <button key={item.key} className={range === item.key ? "on" : ""} onClick={() => setRange(item.key)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {!stats || !t || !r ? (
        <SkeletonRows count={3} height={110} />
      ) : (
        <>
          <div className="kpis">
            <Kpi icon={<Inbox size={16} />} tone="blue" label="Open cases" value={t.open} sub={`${t.total} received in range`} href="/staff/cases?view=open" />
            <Kpi icon={<UserX size={16} />} tone="violet" label="New, unassigned" value={t.unassigned} sub="Nobody owns these yet" href="/staff/cases?view=unassigned" alert={t.unassigned > 0} />
            <Kpi icon={<Timer size={16} />} tone="red" label="Overdue" value={t.overdue} sub={`${t.response_overdue} not answered in time`} href="/staff/cases?view=overdue" alert={t.overdue > 0} />
            <Kpi icon={<MessageSquareReply size={16} />} tone="teal" label="Worker replied" value={t.awaiting_staff} sub="Waiting for staff" href="/staff/cases?view=replied" alert={t.awaiting_staff > 0} />
            <Kpi icon={<Flame size={16} />} tone="orange" label="Critical open" value={t.critical_open} sub={`${t.safety_risk} safety risks reported`} href="/staff/cases?view=open&priority=critical" alert={t.critical_open > 0} />
            <Kpi icon={<AlertTriangle size={16} />} tone="amber" label="Escalated" value={t.escalated} sub={`${t.reopened} reopened by workers`} href="/staff/cases?view=escalated" />
          </div>

          <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.7fr) minmax(0,1fr)", marginBottom: 16 }}>
            <div className="card">
              <div className="card-head">
                <h3>Received vs resolved</h3>
                <span className="sub">{stats.range.from} to {stats.range.to}</span>
              </div>
              <FlowChart data={stats.by_day} />
            </div>
            <div className="card">
              <div className="card-head">
                <h3>Service levels</h3>
                <span className="sub">How we are doing</span>
              </div>
              <div className="row" style={{ justifyContent: "space-around", marginBottom: 16 }}>
                <Ring value={r.sla_met_pct} label="Resolved on time" color="var(--green)" />
                <Ring value={r.resolution_rate_pct} label="Resolution rate" color="var(--blue)" />
              </div>
              <div className="stack sm">
                <Stat icon={<Clock size={15} />} label="Avg first response" value={hoursText(r.avg_first_response_hours)} />
                <Stat icon={<Gauge size={15} />} label="Avg time to resolve" value={hoursText(r.avg_resolution_hours)} />
                <Stat icon={<Smile size={15} />} label="Worker satisfaction" value={r.satisfaction_avg ? `${r.satisfaction_avg} / 5 (${r.satisfaction_count})` : "No ratings yet"} />
                <Stat icon={<CheckCircle2 size={15} />} label="Anonymous complaints" value={`${t.anonymous} of ${t.total}`} />
              </div>
            </div>
          </div>

          <div className="grid g3" style={{ marginBottom: 16 }}>
            <div className="card">
              <div className="card-head"><h3>By status</h3></div>
              {statusSlices.length ? <Donut data={statusSlices} size={150} thickness={20} center={{ big: String(t.total), small: "complaints" }} /> : <Empty title="No complaints in this range" />}
            </div>
            <div className="card">
              <div className="card-head"><h3>Top topics</h3><span className="sub">Most complained about</span></div>
              <HBars rows={stats.by_category.slice(0, 7).map((c) => ({ name: categoryName(c.key), value: c.total, sub: `${c.open} open` }))} />
            </div>
            <div className="card">
              <div className="card-head"><h3>Busiest sites</h3><span className="sub">Complaints received</span></div>
              <HBars rows={stats.by_site.slice(0, 7).map((s) => ({ name: s.name, value: s.total, sub: `${s.open} open` }))} />
            </div>
          </div>

          <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)" }}>
            <div className="card">
              <div className="card-head">
                <h3>Needs attention</h3>
                <Link href="/staff/cases?view=open" className="btn ghost sm">View all</Link>
              </div>
              {attention === null ? (
                <SkeletonRows count={4} />
              ) : attention.length === 0 ? (
                <Empty icon={<CheckCircle2 size={40} strokeWidth={1.3} />} title="Nothing needs attention" hint="No open complaints right now." />
              ) : (
                attention.map((c) => (
                  <Link key={c.id} href={`/staff/cases/${c.id}`} className="list-row" style={{ cursor: "pointer" }}>
                    <div className="grow">
                      <div className="row" style={{ gap: 8 }}>
                        <b className="mono" style={{ fontSize: 13 }}>{c.case_no}</b>
                        <PriorityBadge priority={c.priority} />
                        <StatusBadge status={c.status} />
                        {c.reporter_replied && <span className="chip gold">Worker replied</span>}
                        {c.safety_risk && <span className="chip warn">Safety risk</span>}
                      </div>
                      <div style={{ marginTop: 4, color: "var(--ink)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {c.subject || c.snippet}
                      </div>
                      <div className="muted sm">{categoryName(c.category)} · {c.site_name || "No site"} · {timeAgo(c.created_at)}</div>
                    </div>
                    <span className={`sla ${c.overdue ? "late" : "ok"}`}>{dueText(c.due_at).text}</span>
                  </Link>
                ))
              )}
            </div>
            <div className="stack">
              <div className="card">
                <div className="card-head"><h3>How long cases stay open</h3></div>
                <Columns data={stats.aging.map((a) => ({ label: a.bucket, value: a.count }))} height={110} color="var(--gold)" />
              </div>
              <div className="card">
                <div className="card-head"><h3>Team workload</h3></div>
                {stats.by_handler.length === 0 ? (
                  <p className="muted">No cases are assigned yet.</p>
                ) : (
                  stats.by_handler.slice(0, 6).map((h) => (
                    <div className="list-row" key={h.id}>
                      <div className="grow"><b>{h.name}</b></div>
                      <span className="chip">{h.open} open</span>
                      {h.overdue > 0 && <span className="chip warn">{h.overdue} late</span>}
                      <span className="chip">{h.resolved} done</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ icon, tone, label, value, sub, href, alert }: { icon: React.ReactNode; tone: string; label: string; value: number; sub: string; href: string; alert?: boolean }) {
  return (
    <Link href={href} className={`kpi link ${alert ? "alert-kpi" : ""}`} style={{ ["--tone" as string]: TONE_VAR[tone] }}>
      <div className="lab">
        <span className="ic">{icon}</span>
        {label}
      </div>
      <div className="val">{value}</div>
      <div className="sub">{sub}</div>
    </Link>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="row" style={{ gap: 10 }}>
      <span className="muted">{icon}</span>
      <span className="muted" style={{ flex: 1 }}>{label}</span>
      <b style={{ color: "var(--ink)" }}>{value}</b>
    </div>
  );
}
