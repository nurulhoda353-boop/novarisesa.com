"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, MapPin, UserRoundSearch } from "lucide-react";
import { useCatalog } from "@/components/catalog";
import { Columns, Donut, FlowChart, HBars, Heat } from "@/components/charts";
import { Empty, SkeletonRows } from "@/components/ui";
import { cases } from "@/lib/api";
import { isoDay } from "@/lib/format";
import { ACCUSED_ROLES, OUTCOMES, PRIORITY, SOURCES, WEEKDAYS } from "@/lib/labels";
import type { Stats } from "@/lib/types";

const TABS = ["Sites", "People", "Topics", "Trends"] as const;
const RANGES = [
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
  { key: "365", label: "1 year" },
  { key: "all", label: "All time" },
];
const PALETTE = ["var(--blue)", "var(--gold)", "var(--green)", "var(--violet)", "var(--orange)", "var(--teal)", "var(--red)", "var(--gray)"];

export default function InsightsPage() {
  const { categoryName } = useCatalog();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Sites");
  const [range, setRange] = useState("90");
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    setStats(null);
    const from = range === "all" ? undefined : isoDay(new Date(Date.now() - (Number(range) - 1) * 86400000));
    cases.stats({ from }).then(setStats).catch(() => undefined);
  }, [range]);

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <div className="eyebrow">Analyse</div>
          <h1>Insights</h1>
          <p>Where problems are, who they involve and whether things are getting better.</p>
        </div>
        <div className="seg">{RANGES.map((r) => <button key={r.key} className={range === r.key ? "on" : ""} onClick={() => setRange(r.key)}>{r.label}</button>)}</div>
      </div>
      <div className="tabs" style={{ marginBottom: 18 }}>{TABS.map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>

      {!stats ? <SkeletonRows count={4} height={90} /> : stats.totals.total === 0 ? (
        <div className="card"><Empty title="No complaints in this period" hint="Pick a longer range." /></div>
      ) : (
        <>
          {tab === "Sites" && (
            <div className="stack" style={{ gap: 18 }}>
              <div className="card">
                <div className="card-head"><h3><MapPin size={15} style={{ verticalAlign: "-2px" }} /> Complaints by site</h3><span className="sub">Hotspots first</span></div>
                <div className="table-wrap" style={{ boxShadow: "none" }}>
                  <table className="t">
                    <thead><tr><th>Site</th><th>Total</th><th>Open</th><th>Overdue</th><th>Critical</th><th>Resolved</th><th style={{ width: "28%" }}>Share</th></tr></thead>
                    <tbody>
                      {stats.by_site.map((s) => (
                        <tr key={s.name} className="click" onClick={() => (window.location.href = `/staff/cases?view=all&site=${encodeURIComponent(s.name)}`)}>
                          <td><b style={{ color: "var(--ink)" }}>{s.name}</b></td>
                          <td>{s.total}</td><td>{s.open}</td>
                          <td>{s.overdue > 0 ? <span className="chip warn">{s.overdue}</span> : 0}</td>
                          <td>{s.critical > 0 ? <span className="chip warn">{s.critical}</span> : 0}</td>
                          <td>{s.resolved}</td>
                          <td><div className="sla-bar"><i style={{ width: `${(s.total / stats.totals.total) * 100}%`, background: "var(--navy-3)" }} /></div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="grid g2">
                <div className="card"><div className="card-head"><h3>Open cases per site</h3></div><HBars rows={[...stats.by_site].sort((a, b) => b.open - a.open).slice(0, 8).map((s) => ({ name: s.name, value: s.open }))} /></div>
                <div className="card"><div className="card-head"><h3>Overdue per site</h3></div><HBars rows={[...stats.by_site].filter((s) => s.overdue > 0).sort((a, b) => b.overdue - a.overdue).map((s) => ({ name: s.name, value: s.overdue }))} /></div>
              </div>
            </div>
          )}

          {tab === "People" && (
            <div className="card">
              <div className="card-head"><h3><UserRoundSearch size={15} style={{ verticalAlign: "-2px" }} /> Who the complaints are about</h3><span className="sub">Repeat names deserve a closer look</span></div>
              {!stats.by_accused || stats.by_accused.length === 0 ? <Empty title="No one is named yet" /> : (
                <div className="table-wrap" style={{ boxShadow: "none" }}>
                  <table className="t">
                    <thead><tr><th>Person</th><th>Role</th><th>Complaints</th><th>Open</th><th>Upheld</th><th>Sites</th></tr></thead>
                    <tbody>
                      {stats.by_accused.map((p) => (
                        <tr key={p.name} className="click" onClick={() => (window.location.href = `/staff/cases?view=all&accused=${encodeURIComponent(p.name)}`)}>
                          <td><b style={{ color: "var(--ink)" }}>{p.name}</b>{p.total >= 3 && <span className="chip warn" style={{ marginLeft: 8 }}><AlertTriangle size={11} /> repeat</span>}</td>
                          <td>{p.role ? ACCUSED_ROLES[p.role] ?? p.role : "-"}</td>
                          <td><b>{p.total}</b></td><td>{p.open}</td><td>{p.substantiated}</td>
                          <td className="muted sm">{p.sites.join(", ") || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="hint" style={{ marginTop: 10 }}>&quot;Upheld&quot; counts complaints closed as substantiated or partly substantiated. A name here is not proof of wrongdoing; it is a prompt to look.</p>
            </div>
          )}

          {tab === "Topics" && (
            <div className="grid g2">
              <div className="card">
                <div className="card-head"><h3>Topics</h3></div>
                <div className="table-wrap" style={{ boxShadow: "none" }}>
                  <table className="t"><thead><tr><th>Topic</th><th>Total</th><th>Open</th><th>Overdue</th></tr></thead>
                    <tbody>{stats.by_category.map((c) => (
                      <tr key={c.key} className="click" onClick={() => (window.location.href = `/staff/cases?view=all&category=${c.key}`)}>
                        <td><b style={{ color: "var(--ink)" }}>{categoryName(c.key)}</b></td><td>{c.total}</td><td>{c.open}</td><td>{c.overdue > 0 ? <span className="chip warn">{c.overdue}</span> : 0}</td>
                      </tr>))}
                    </tbody></table>
                </div>
              </div>
              <div className="stack" style={{ gap: 18 }}>
                <div className="card"><div className="card-head"><h3>By priority</h3></div>
                  <Donut size={150} thickness={20} data={Object.keys(PRIORITY).map((k, i) => ({ label: PRIORITY[k as keyof typeof PRIORITY].label, value: stats.by_priority.find((x) => x.key === k)?.count ?? 0, color: ["var(--gray)", "var(--blue)", "var(--orange)", "var(--red)"][i] }))} />
                </div>
                <div className="card"><div className="card-head"><h3>Outcomes</h3></div>
                  {stats.by_outcome.length === 0 ? <p className="muted">No cases resolved yet.</p> : <HBars rows={stats.by_outcome.map((o) => ({ name: OUTCOMES[o.key] ?? o.key, value: o.count }))} />}
                </div>
                <div className="card"><div className="card-head"><h3>How complaints arrive</h3></div>
                  <Donut size={150} thickness={20} data={stats.by_source.map((s, i) => ({ label: SOURCES[s.key] ?? s.key, value: s.count, color: PALETTE[i % PALETTE.length] }))} />
                </div>
              </div>
            </div>
          )}

          {tab === "Trends" && (
            <div className="stack" style={{ gap: 18 }}>
              <div className="card"><div className="card-head"><h3>Daily flow</h3></div><FlowChart data={stats.by_day} /></div>
              <div className="grid g2">
                <div className="card"><div className="card-head"><h3>Per month</h3></div><Columns data={stats.by_month.map((m) => ({ label: m.month.slice(2), value: m.count }))} /></div>
                <div className="card"><div className="card-head"><h3>Which weekday workers complain</h3></div><Heat cells={stats.by_weekday.map((d) => ({ label: WEEKDAYS[d.day], value: d.count }))} /></div>
              </div>
              <div className="card"><div className="card-head"><h3>Anonymous vs named</h3><span className="sub">A high anonymous share can mean workers fear speaking up</span></div>
                <Donut size={150} thickness={20} data={stats.by_visibility.map((v, i) => ({ label: v.key, value: v.count, color: PALETTE[i] }))} center={{ big: `${Math.round(((stats.by_visibility.find((v) => v.key === "anonymous")?.count ?? 0) / stats.totals.total) * 100)}%`, small: "anonymous" }} />
              </div>
            </div>
          )}
        </>
      )}
      <p className="muted sm" style={{ marginTop: 14 }}>Want the numbers in a file? <Link href="/staff/reports" style={{ textDecoration: "underline" }}>Reports</Link> prints or exports any date range.</p>
    </div>
  );
}
