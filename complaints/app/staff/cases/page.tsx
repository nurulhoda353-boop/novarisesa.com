"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, Camera, ChevronDown, ChevronUp, Download, EyeOff, FileSpreadsheet, Flame, Lock, MessageSquareReply, Search, TrendingUp, X } from "lucide-react";
import { useAuth } from "@/components/Auth";
import { useCatalog } from "@/components/catalog";
import { Empty, PriorityBadge, SkeletonRows, StatusBadge, useDebounced, useToast } from "@/components/ui";
import { ApiError, cases } from "@/lib/api";
import { downloadXlsx } from "@/lib/xlsx";
import { csvEscape, downloadText, dueText, fmtDateTime, isoDay, timeAgo } from "@/lib/format";
import { ACCUSED_ROLES, OUTCOMES, PRIORITY, SOURCES, STATUS, STATUS_ORDER } from "@/lib/labels";
import type { CaseFilters, CaseRow, Person } from "@/lib/types";

const PAGE = 25;
const VIEWS: { key: string; label: string; params: Record<string, string> }[] = [
  { key: "open", label: "Open", params: { view: "open" } },
  { key: "unassigned", label: "Unassigned", params: { view: "unassigned" } },
  { key: "mine", label: "My cases", params: { view: "open", assigned: "me" } },
  { key: "replied", label: "Worker replied", params: { view: "replied" } },
  { key: "overdue", label: "Overdue", params: { view: "overdue" } },
  { key: "escalated", label: "Escalated", params: { view: "escalated" } },
  { key: "done", label: "Resolved & closed", params: { view: "done" } },
  { key: "all", label: "All", params: { view: "all" } },
  { key: "archived", label: "Archive", params: { view: "archived" } },
];

function viewKey(view: string | null, assigned: string | null): string {
  if (view === "open" && assigned === "me") return "mine";
  return view ?? "open";
}

export default function CasesPage() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { canManage, canAdmin, user } = useAuth();
  const { categories, sites, categoryName } = useCatalog();
  const [people, setPeople] = useState<Person[]>([]);
  const [rows, setRows] = useState<CaseRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");

  const view = params.get("view") ?? "open";
  const tab = viewKey(params.get("view"), params.get("assigned"));
  const [q, setQ] = useState(params.get("q") ?? "");
  const dq = useDebounced(q, 350);
  const filters = {
    status: params.get("status") ?? "",
    priority: params.get("priority") ?? "",
    category: params.get("category") ?? "",
    site: params.get("site") ?? "",
    source: params.get("source") ?? "",
    visibility: params.get("visibility") ?? "",
    accused: params.get("accused") ?? "",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    assigned: params.get("assigned") ?? "",
  };
  const sort = params.get("sort") ?? "last_activity_at";
  const order = params.get("order") ?? "desc";

  const push = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      }
      router.replace(`/staff/cases?${next.toString()}`);
      setPage(0);
      setSelected(new Set());
    },
    [params, router],
  );

  useEffect(() => {
    if (dq !== (params.get("q") ?? "")) push({ q: dq });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq]);

  useEffect(() => {
    cases.people().then(setPeople).catch(() => undefined);
  }, []);

  const query: CaseFilters = useMemo(
    () => ({ q: params.get("q") ?? "", view, ...filters, sort, order, limit: PAGE, offset: page * PAGE }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params, page],
  );

  const load = useCallback(() => {
    setRows(null);
    setError("");
    cases
      .list(query)
      .then((r) => {
        setRows(r.items);
        setTotal(r.total);
      })
      .catch((e: Error) => setError(e.message));
  }, [query]);

  useEffect(load, [load]);

  const hasFilters = Object.values(filters).some(Boolean) && !(filters.assigned === "me" && tab === "mine" && Object.values(filters).filter(Boolean).length === 1);

  function sortBy(column: string) {
    push({ sort: column, order: sort === column && order === "desc" ? "asc" : "desc" });
  }
  const SortIcon = ({ column }: { column: string }) => (sort === column ? order === "desc" ? <ChevronDown size={12} /> : <ChevronUp size={12} /> : null);

  const allChecked = !!rows?.length && rows.every((r) => selected.has(r.id));
  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function bulk(action: string, value?: string) {
    try {
      const result = await cases.bulk([...selected], action, value);
      toast.show(`${result.changed} case(s) updated`);
      setSelected(new Set());
      load();
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Could not update", true);
    }
  }

  async function exportAll(kind: "csv" | "xlsx") {
    try {
      const all = await cases.list({ ...query, limit: 2000, offset: 0 });
      const header = ["Case", "Status", "Priority", "Category", "Site", "Subject", "Against", "Reporter", "Source", "Assigned to", "Received", "Due", "Resolved", "Outcome", "Rating"];
      const lines = all.items.map((c) => [
        c.case_no, STATUS[c.status].label, PRIORITY[c.priority].label, categoryName(c.category), c.site_name, c.subject || c.snippet,
        [c.accused_name, c.accused_role ? ACCUSED_ROLES[c.accused_role] : ""].filter(Boolean).join(" - "), c.reporter, SOURCES[c.source] ?? c.source,
        c.assigned_to?.name ?? "", c.created_at.slice(0, 10), c.due_at?.slice(0, 10) ?? "", c.resolved_at?.slice(0, 10) ?? "", c.outcome ? OUTCOMES[c.outcome] : "", c.satisfaction_rating ?? "",
      ]);
      const stamp = isoDay(new Date());
      if (kind === "csv") {
        downloadText(`complaints-${stamp}.csv`, [header, ...lines].map((l) => l.map(csvEscape).join(",")).join("\r\n"));
      } else {
        await downloadXlsx(`complaints-${stamp}.xlsx`, header, lines);
      }
      toast.show(`Exported ${all.items.length} cases`);
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Export failed", true);
    }
  }

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <div className="eyebrow">Cases</div>
          <h1>Worker complaints</h1>
          <p>{rows ? `${total} case${total === 1 ? "" : "s"} in this view` : "Loading…"}</p>
        </div>
        <div className="row">
          <button className="btn sm" onClick={() => void exportAll("csv")}><Download size={15} /> CSV</button>
          <button className="btn sm" onClick={() => void exportAll("xlsx")}><FileSpreadsheet size={15} /> Excel</button>
        </div>
      </div>

      <div className="tabs" style={{ marginBottom: 14 }}>
        {VIEWS.filter((v) => v.key !== "archived" || canAdmin).map((v) => (
          <button key={v.key} className={tab === v.key ? "on" : ""} onClick={() => push({ view: v.params.view, assigned: v.params.assigned ?? null, status: null })}>
            {v.label}
          </button>
        ))}
      </div>

      <div className="filters">
        <div className="search">
          <Search size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" aria-label="Search" />
        </div>
        <select value={filters.status} onChange={(e) => push({ status: e.target.value })} aria-label="Status">
          <option value="">All statuses</option>
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </select>
        <select value={filters.priority} onChange={(e) => push({ priority: e.target.value })} aria-label="Priority">
          <option value="">Any priority</option>
          {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select value={filters.category} onChange={(e) => push({ category: e.target.value })} aria-label="Topic">
          <option value="">All topics</option>
          {categories.map((c) => <option key={c.key} value={c.key}>{c.labels.en}</option>)}
        </select>
        <select value={filters.site} onChange={(e) => push({ site: e.target.value })} aria-label="Site">
          <option value="">All sites</option>
          {sites.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}
        </select>
        <select value={filters.assigned} onChange={(e) => push({ assigned: e.target.value })} aria-label="Assigned to">
          <option value="">Anyone</option>
          <option value="me">Me</option>
          <option value="unassigned">Unassigned</option>
          {people.filter((p) => p.id !== user.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={filters.source} onChange={(e) => push({ source: e.target.value })} aria-label="Source">
          <option value="">Any source</option>
          {Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input type="date" value={filters.from} onChange={(e) => push({ from: e.target.value })} aria-label="From date" />
        <input type="date" value={filters.to} onChange={(e) => push({ to: e.target.value })} aria-label="To date" />
        {(hasFilters || q) && (
          <button className="btn ghost sm" onClick={() => { setQ(""); router.replace(`/staff/cases?view=${view}`); }}>
            <X size={14} /> Clear
          </button>
        )}
      </div>
      {filters.accused && <div className="alert info" style={{ marginBottom: 12 }}>Showing complaints that name <b>{filters.accused}</b>.</div>}

      {selected.size > 0 && canManage && (
        <div className="bulkbar">
          <b>{selected.size} selected</b>
          <select defaultValue="" onChange={(e) => { if (e.target.value !== "") void bulk("assign", e.target.value === "none" ? "" : e.target.value); e.target.value = ""; }} aria-label="Assign selected">
            <option value="" disabled>Assign to…</option>
            <option value={user.id}>Me</option>
            {canAdmin && people.filter((p) => p.id !== user.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            {canAdmin && <option value="none">Unassign</option>}
          </select>
          <select defaultValue="" onChange={(e) => { if (e.target.value) void bulk("status", e.target.value); e.target.value = ""; }} aria-label="Set status">
            <option value="" disabled>Set status…</option>
            {STATUS_ORDER.filter((s) => !["resolved", "closed", "awaiting_reporter"].includes(s)).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
          </select>
          <select defaultValue="" onChange={(e) => { if (e.target.value) void bulk("priority", e.target.value); e.target.value = ""; }} aria-label="Set priority">
            <option value="" disabled>Set priority…</option>
            {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          {canAdmin && (view === "archived" ? (
            <button className="btn sm" onClick={() => void bulk("restore")}>Restore</button>
          ) : (
            <button className="btn sm" onClick={() => void bulk("archive")}><Archive size={14} /> Archive</button>
          ))}
          <span className="spacer" />
          <button className="btn sm" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {error && <div className="alert error">{error}</div>}
      {rows === null && !error ? (
        <SkeletonRows count={8} height={52} />
      ) : rows && rows.length === 0 ? (
        <div className="card"><Empty title="No complaints here" hint="Try another tab, or clear the filters." /></div>
      ) : (
        rows && (
          <>
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th style={{ width: 36 }}><input type="checkbox" className="check" checked={allChecked} onChange={() => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)))} aria-label="Select all" /></th>
                    <th>Case</th>
                    <th>Topic · Site</th>
                    <th className="sortable" onClick={() => sortBy("priority")}>Priority <SortIcon column="priority" /></th>
                    <th>Status</th>
                    <th>Assigned</th>
                    <th className="sortable" onClick={() => sortBy("due_at")}>Deadline <SortIcon column="due_at" /></th>
                    <th className="sortable" onClick={() => sortBy("last_activity_at")}>Activity <SortIcon column="last_activity_at" /></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id} className={`click ${selected.has(c.id) ? "sel" : ""}`} onClick={() => router.push(`/staff/cases/${c.id}`)}>
                      <td onClick={(e) => e.stopPropagation()}><input type="checkbox" className="check" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${c.case_no}`} /></td>
                      <td>
                        <span className="cell-main"><span className="mono" style={{ color: "var(--muted)", fontSize: 12.5, marginRight: 8 }}>{c.case_no}</span>{c.subject || c.snippet}</span>
                        <span className="cell-sub row" style={{ gap: 6, flexWrap: "nowrap" }}>
                          <span>{c.reporter}</span>
                          {c.reporter_replied && <span className="chip gold" title="The worker wrote back"><MessageSquareReply size={11} /> replied</span>}
                          {c.safety_risk && <span className="chip warn"><Flame size={11} /> safety</span>}
                          {c.escalation_level > 0 && <span className="chip warn"><TrendingUp size={11} /> L{c.escalation_level}</span>}
                          {c.has_evidence && <Camera size={13} />}
                          {c.visibility === "anonymous" && <EyeOff size={13} />}
                          {c.restricted && <Lock size={13} />}
                        </span>
                      </td>
                      <td>
                        <span className="cell-main" style={{ maxWidth: 220 }}>{categoryName(c.category)}</span>
                        <span className="cell-sub" style={{ maxWidth: 220 }}>{c.site_name || "-"}</span>
                      </td>
                      <td><PriorityBadge priority={c.priority} /></td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>{c.assigned_to ? <span className="row" style={{ gap: 8, flexWrap: "nowrap" }}><span className="avatar sm">{c.assigned_to.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>{c.assigned_to.name.split(" ")[0]}</span> : <span className="muted">Unassigned</span>}</td>
                      <td>
                        {["resolved", "closed", "rejected"].includes(c.status) ? <span className="muted sm">Done {timeAgo(c.resolved_at)}</span> : (
                          <span className={`sla ${c.overdue ? "late" : "ok"}`}>{dueText(c.due_at).text}</span>
                        )}
                      </td>
                      <td><span className="muted sm" title={fmtDateTime(c.last_activity_at)}>{timeAgo(c.last_activity_at)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span>Showing {page * PAGE + 1}-{Math.min(total, page * PAGE + rows.length)} of {total}</span>
              <div className="row">
                <button className="btn sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
                <button className="btn sm" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
