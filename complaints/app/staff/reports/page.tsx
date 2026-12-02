"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { useAuth } from "@/components/Auth";
import { useCatalog } from "@/components/catalog";
import { Empty, SkeletonRows, useToast } from "@/components/ui";
import { ApiError, cases } from "@/lib/api";
import { csvEscape, downloadText, fmtDate, hoursText, isoDay } from "@/lib/format";
import { ACCUSED_ROLES, OUTCOMES, PRIORITY, SOURCES, STATUS, STATUS_ORDER } from "@/lib/labels";
import { downloadXlsx } from "@/lib/xlsx";
import type { Stats } from "@/lib/types";

function monthRange(offset: number): [string, string] {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const last = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return [isoDay(first), isoDay(last)];
}

export default function ReportsPage() {
  const { user, canAdmin } = useAuth();
  const toast = useToast();
  const { categories, sites, categoryName } = useCatalog();
  const [initFrom, initTo] = monthRange(0);
  const [from, setFrom] = useState(initFrom);
  const [to, setTo] = useState(initTo);
  const [site, setSite] = useState("");
  const [category, setCategory] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    setStats(null);
    cases.stats({ from, to, site, category }).then(setStats).catch((e: Error) => { toast.show(e.message, true); setStats(null); });
  }, [from, to, site, category, toast]);

  const presets = useMemo(() => {
    const quarterStart = new Date(new Date().getFullYear(), Math.floor(new Date().getMonth() / 3) * 3, 1);
    return [
      { label: "This month", range: monthRange(0) },
      { label: "Last month", range: monthRange(-1) },
      { label: "This quarter", range: [isoDay(quarterStart), isoDay(new Date())] as [string, string] },
      { label: "This year", range: [`${new Date().getFullYear()}-01-01`, isoDay(new Date())] as [string, string] },
    ];
  }, []);

  if (!canAdmin) return <div className="alert warn">Reports are for complaints admins.</div>;

  async function exportCases() {
    try {
      const all = await cases.list({ view: "all", from, to, site, category, limit: 2000 });
      const header = ["Case", "Received", "Status", "Priority", "Topic", "Site", "Subject", "Against", "Role", "Reporter", "Source", "Assigned to", "Deadline", "Resolved", "Outcome", "Rating"];
      const rows = all.items.map((c) => [c.case_no, c.created_at.slice(0, 10), STATUS[c.status].label, PRIORITY[c.priority].label, categoryName(c.category), c.site_name, c.subject || c.snippet, c.accused_name ?? "", c.accused_role ? ACCUSED_ROLES[c.accused_role] : "", c.reporter, SOURCES[c.source] ?? c.source, c.assigned_to?.name ?? "", c.due_at?.slice(0, 10) ?? "", c.resolved_at?.slice(0, 10) ?? "", c.outcome ? OUTCOMES[c.outcome] : "", c.satisfaction_rating ?? ""]);
      await downloadXlsx(`complaints-${from}_to_${to}.xlsx`, header, rows);
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Export failed", true);
    }
  }

  function exportSummary() {
    if (!stats) return;
    const lines: (string | number)[][] = [
      ["NOVARISE Worker Complaint Report", `${from} to ${to}`], [],
      ["Metric", "Value"],
      ["Received", stats.totals.total], ["Open now", stats.totals.open], ["Overdue", stats.totals.overdue], ["Resolved", stats.totals.resolved], ["Closed", stats.totals.closed],
      ["Avg first response (h)", stats.rates.avg_first_response_hours ?? ""], ["Avg resolution (h)", stats.rates.avg_resolution_hours ?? ""], ["Resolved on time %", stats.rates.sla_met_pct ?? ""], ["Satisfaction /5", stats.rates.satisfaction_avg ?? ""], [],
      ["Topic", "Total", "Open", "Overdue"], ...stats.by_category.map((c) => [categoryName(c.key), c.total, c.open, c.overdue]), [],
      ["Site", "Total", "Open", "Overdue", "Critical"], ...stats.by_site.map((s) => [s.name, s.total, s.open, s.overdue, s.critical]),
    ];
    downloadText(`complaints-summary-${from}_to_${to}.csv`, lines.map((l) => l.map(csvEscape).join(",")).join("\r\n"));
  }

  const t = stats?.totals;
  const r = stats?.rates;
  const topCategory = stats?.by_category[0];
  const topSite = stats?.by_site[0];

  return (
    <div className="rise">
      <div className="page-head no-print">
        <div>
          <div className="eyebrow">Reports</div>
          <h1>Complaint report</h1>
          <p>A summary for management. Print it, save it as PDF or download the data.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={exportSummary} disabled={!stats}><Download size={15} /> Summary CSV</button>
          <button className="btn" onClick={() => void exportCases()}><FileSpreadsheet size={15} /> All cases (Excel)</button>
          <button className="btn primary" onClick={() => window.print()} disabled={!stats}><Printer size={15} /> Print / Save PDF</button>
        </div>
      </div>

      <div className="card no-print" style={{ marginBottom: 18 }}>
        <div className="filters" style={{ margin: 0 }}>
          {presets.map((p) => <button key={p.label} className="btn sm" onClick={() => { setFrom(p.range[0]); setTo(p.range[1]); }}>{p.label}</button>)}
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
          <span className="muted">to</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          <select value={site} onChange={(e) => setSite(e.target.value)} aria-label="Site"><option value="">All sites</option>{sites.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}</select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Topic"><option value="">All topics</option>{categories.map((c) => <option key={c.key} value={c.key}>{c.labels.en}</option>)}</select>
        </div>
      </div>

      {!stats || !t || !r ? <SkeletonRows count={4} height={90} /> : t.total === 0 ? <div className="card"><Empty title="No complaints in this period" /></div> : (
        <div className="stack" style={{ gap: 18 }}>
          <div className="card">
            <div className="row between">
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/novarise-navy.png" alt="NOVARISE" style={{ width: 150 }} />
                <h2 style={{ marginTop: 10, fontSize: 22 }}>Worker Complaint Report</h2>
                <p className="muted">{fmtDate(from)} to {fmtDate(to)}{site ? ` · ${site}` : ""}{category ? ` · ${categoryName(category)}` : ""}</p>
              </div>
              <div className="muted sm right">Prepared by {user.full_name}<br />{new Date().toLocaleString("en-GB")}</div>
            </div>
            <p style={{ marginTop: 18, lineHeight: 1.75, color: "var(--ink)" }}>
              In this period <b>{t.total}</b> complaint{t.total === 1 ? " was" : "s were"} received. <b>{t.resolved + t.closed + t.rejected}</b> have been finished ({r.resolution_rate_pct}%) and <b>{t.open}</b> {t.open === 1 ? "is" : "are"} still open, of which <b>{t.overdue}</b> {t.overdue === 1 ? "is" : "are"} past the deadline.
              {topCategory && <> The most common topic was <b>{categoryName(topCategory.key)}</b> ({topCategory.total}).</>}
              {topSite && <> The site with the most complaints was <b>{topSite.name}</b> ({topSite.total}).</>}
              {r.avg_first_response_hours !== null && <> Management first responded in <b>{hoursText(r.avg_first_response_hours)}</b> on average.</>}
              {r.sla_met_pct !== null && <> <b>{r.sla_met_pct}%</b> of resolved complaints met their deadline.</>}
              {r.satisfaction_avg !== null && <> Workers rated the outcome <b>{r.satisfaction_avg}/5</b>.</>}
              {t.safety_risk > 0 && <> <b>{t.safety_risk}</b> complaint{t.safety_risk === 1 ? "" : "s"} reported an immediate safety risk.</>}
            </p>
          </div>

          <div className="kpis">
            {([["Received", t.total], ["Open", t.open], ["Overdue", t.overdue], ["Resolved", t.resolved + t.closed], ["Escalated", t.escalated], ["Anonymous", t.anonymous]] as [string, number][]).map(([label, value]) => (
              <div className="kpi" key={label}><div className="lab">{label}</div><div className="val">{value}</div></div>
            ))}
          </div>

          <div className="grid g2">
            <ReportTable title="By topic" head={["Topic", "Total", "Open", "Overdue"]} rows={stats.by_category.map((c) => [categoryName(c.key), c.total, c.open, c.overdue])} />
            <ReportTable title="By site" head={["Site", "Total", "Open", "Overdue", "Critical"]} rows={stats.by_site.map((s) => [s.name, s.total, s.open, s.overdue, s.critical])} />
            <ReportTable title="By status" head={["Status", "Count"]} rows={STATUS_ORDER.map((s) => [STATUS[s].label, stats.by_status.find((x) => x.key === s)?.count ?? 0]).filter((row) => Number(row[1]) > 0)} />
            <ReportTable title="Outcomes" head={["Outcome", "Count"]} rows={stats.by_outcome.map((o) => [OUTCOMES[o.key] ?? o.key, o.count])} empty="No cases finished yet." />
            <ReportTable title="Team workload" head={["Handler", "Open", "Done", "Late"]} rows={stats.by_handler.map((h) => [h.name, h.open, h.resolved, h.overdue])} empty="Nothing assigned." />
            {stats.by_accused && <ReportTable title="Most named people" head={["Person", "Complaints", "Upheld"]} rows={stats.by_accused.filter((p) => p.total > 1).slice(0, 10).map((p) => [p.name, p.total, p.substantiated])} empty="Nobody is named more than once." />}
          </div>
        </div>
      )}
    </div>
  );
}

function ReportTable({ title, head, rows, empty = "No data" }: { title: string; head: string[]; rows: (string | number)[][]; empty?: string }) {
  return (
    <div className="card">
      <div className="card-head"><h3>{title}</h3></div>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <table className="t">
          <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} style={j === 0 ? { fontWeight: 600, color: "var(--ink)" } : undefined}>{cell}</td>)}</tr>)}</tbody>
        </table>
      )}
    </div>
  );
}
