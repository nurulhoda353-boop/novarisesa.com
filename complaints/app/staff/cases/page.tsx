"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Search } from "lucide-react";
import { useCatalog } from "@/components/catalog";
import { Empty, SkeletonRows, StatusBadge, useDebounced, useToast } from "@/components/ui";
import { cases } from "@/lib/api";
import { csvEscape, downloadText, fmtDate, isoDay } from "@/lib/format";
import { ACCUSED_ROLES, DONE_STATUSES_CSV, PROGRESS_STATUSES, STATUS } from "@/lib/labels";
import type { CaseFilters, CaseRow } from "@/lib/types";

const PAGE = 20;
const TABS = [
  { key: "all", label: "All" },
  { key: "new", label: "New" },
  { key: "progress", label: "In progress" },
  { key: "late", label: "Late" },
  { key: "done", label: "Resolved" },
];

function filtersFor(tab: string): CaseFilters {
  if (tab === "new") return { view: "all", status: "new" };
  if (tab === "progress") return { view: "all", status: PROGRESS_STATUSES };
  if (tab === "late") return { view: "overdue" };
  if (tab === "done") return { view: "all", status: DONE_STATUSES_CSV };
  return { view: "all" };
}

export default function CasesPage() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { categories, sites, categoryName } = useCatalog();
  const tab = params.get("tab") ?? "all";
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 350);
  const [category, setCategory] = useState("");
  const [site, setSite] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<CaseRow[] | null>(null);
  const [total, setTotal] = useState(0);

  const query = useCallback(
    (extra: CaseFilters = {}): CaseFilters => ({ ...filtersFor(tab), q: dq, category, site, sort: "created_at", order: "desc", ...extra }),
    [tab, dq, category, site],
  );

  useEffect(() => {
    setRows(null);
    cases.list(query({ limit: PAGE, offset: page * PAGE })).then((r) => { setRows(r.items); setTotal(r.total); }).catch((e: Error) => { toast.show(e.message, true); setRows([]); });
  }, [query, page, toast]);

  useEffect(() => setPage(0), [tab, dq, category, site]);

  async function exportCsv() {
    const all = await cases.list(query({ limit: 2000 }));
    const header = ["No.", "Date", "Topic", "Site", "Against", "Status", "Worker", "Handler"];
    const lines = all.items.map((c) => [c.case_no, c.created_at.slice(0, 10), categoryName(c.category), c.site_name, [c.accused_name, c.accused_role ? ACCUSED_ROLES[c.accused_role] : ""].filter(Boolean).join(" - "), STATUS[c.status].label, c.reporter, c.assigned_to?.name ?? ""]);
    downloadText(`complaints-${isoDay(new Date())}.csv`, [header, ...lines].map((l) => l.map(csvEscape).join(",")).join("\r\n"));
  }

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <h1>Complaints</h1>
          <p>{rows ? `${total} complaint${total === 1 ? "" : "s"}` : "Loading…"}</p>
        </div>
        <button className="btn sm" onClick={() => void exportCsv()}><Download size={15} /> Download list</button>
      </div>

      <div className="tabs" style={{ marginBottom: 14 }}>
        {TABS.map((t) => <button key={t.key} className={tab === t.key ? "on" : ""} onClick={() => router.replace(`/staff/cases?tab=${t.key}`)}>{t.label}</button>)}
      </div>

      <div className="filters">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" aria-label="Search" /></div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Topic"><option value="">All topics</option>{categories.map((c) => <option key={c.key} value={c.key}>{c.labels.en}</option>)}</select>
        <select value={site} onChange={(e) => setSite(e.target.value)} aria-label="Site"><option value="">All sites</option>{sites.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}</select>
      </div>

      {rows === null ? <SkeletonRows count={8} height={52} /> : rows.length === 0 ? (
        <div className="card"><Empty title="No complaints here" /></div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>No.</th><th>Date</th><th>Topic</th><th>Site</th><th>Against</th><th>Status</th><th>Handler</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="click" onClick={() => router.push(`/staff/cases/${c.id}`)}>
                    <td><b className="mono">{c.case_no}</b></td>
                    <td className="muted sm" style={{ whiteSpace: "nowrap" }}>{fmtDate(c.created_at)}</td>
                    <td><span className="cell-main" style={{ maxWidth: 240 }}>{categoryName(c.category)}</span><span className="cell-sub" style={{ maxWidth: 240 }}>{c.subject || c.snippet}</span></td>
                    <td>{c.site_name || "-"}</td>
                    <td>{c.accused_name || <span className="muted">-</span>}</td>
                    <td><StatusBadge status={c.status} />{c.overdue && <span className="chip warn" style={{ marginLeft: 6 }}>Late</span>}{c.reporter_replied && <span className="chip gold" style={{ marginLeft: 6 }}>Replied</span>}</td>
                    <td>{c.assigned_to?.name ?? <span className="muted">Nobody yet</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <span>{page * PAGE + 1}-{Math.min(total, page * PAGE + rows.length)} of {total}</span>
            <div className="row">
              <button className="btn sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <button className="btn sm" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
