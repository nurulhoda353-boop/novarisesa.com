"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, MapPin, Pencil, Plus, ShieldCheck, Tags, Trash2, UserPlus, Users } from "lucide-react";
import { useAuth } from "@/components/Auth";
import { CategoryIcon, ICON_NAMES, useCatalog } from "@/components/catalog";
import { ConfirmModal, Empty, Modal, SkeletonRows, Toggle, useToast } from "@/components/ui";
import { ApiError, cases, team } from "@/lib/api";
import { fmtDate, timeAgo } from "@/lib/format";
import { PRIORITY } from "@/lib/labels";
import { LANGS } from "@/lib/i18n";
import type { CategoryConfig, Lang, SiteConfig, TeamOverview, TeamUser } from "@/lib/types";

export default function SettingsPage() {
  const { canAdmin, canSuper, label, user } = useAuth();
  const tabs = [
    ...(canSuper ? [{ key: "team", label: "Team & access", icon: Users }] : []),
    ...(canAdmin ? [{ key: "sites", label: "Sites", icon: MapPin }, { key: "topics", label: "Topics & deadlines", icon: Tags }] : []),
    { key: "me", label: "My account", icon: ShieldCheck },
  ];
  const [tab, setTab] = useState(tabs[0].key);

  return (
    <div className="rise">
      <div className="page-head">
        <div>
          <div className="eyebrow">Settings</div>
          <h1>Settings</h1>
          <p>Sites, topics, deadlines and who can use the portal.</p>
        </div>
      </div>
      <div className="tabs" style={{ marginBottom: 18 }}>
        {tabs.map((t) => <button key={t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}><t.icon size={15} /> {t.label}</button>)}
      </div>
      {tab === "team" && canSuper && <TeamTab />}
      {tab === "sites" && canAdmin && <SitesTab />}
      {tab === "topics" && canAdmin && <TopicsTab />}
      {tab === "me" && (
        <div className="card" style={{ maxWidth: 560 }}>
          <dl className="meta-list">
            <dt>Name</dt><dd>{user.full_name}</dd>
            <dt>Email</dt><dd>{user.email}</dd>
            <dt>Level</dt><dd><span className="chip gold">{label}</span></dd>
          </dl>
          <div className="alert info" style={{ marginTop: 16 }}>
            <b>What your level allows.</b> Viewers read cases (worker identity hidden). Handlers also reply, assign themselves, change status and record actions. Admins also see restricted cases and confidential identities, configure sites and topics, and run reports. Super admins manage the team.
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ team */

function TeamTab() {
  const toast = useToast();
  const [data, setData] = useState<TeamOverview | null>(null);
  const [adding, setAdding] = useState(false);
  const [pw, setPw] = useState<TeamUser | null>(null);
  const [remove, setRemove] = useState<TeamUser | null>(null);

  const load = useCallback(() => { team.overview().then(setData).catch((e: Error) => toast.show(e.message, true)); }, [toast]);
  useEffect(load, [load]);

  async function change(u: TeamUser, body: { role?: string; is_active?: boolean }) {
    try { await team.update(u.id, body); load(); toast.show("Saved"); } catch (e) { toast.show(e instanceof ApiError ? e.message : "Could not save", true); }
  }

  if (!data) return <SkeletonRows count={5} />;
  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="grid g4">
        {data.roles.map((r) => (
          <div className="card flat" key={r.name}>
            <b style={{ color: "var(--ink)" }}>{r.label}</b>
            <p className="muted sm" style={{ marginTop: 6 }}>{r.description?.replace(/^Worker Complaints \w+( Admin)?: /, "")}</p>
          </div>
        ))}
      </div>
      <div className="card">
        <div className="card-head"><h3>People with access</h3><button className="btn primary sm" onClick={() => setAdding(true)}><UserPlus size={14} /> Add person</button></div>
        {data.users.map((u) => {
          const self = u.id === data.me.id;
          return (
            <div className="list-row" key={u.id}>
              <span className="avatar">{u.full_name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
              <div className="grow">
                <div className="row" style={{ gap: 8 }}><b>{u.full_name}</b>{self && <span className="chip">you</span>}{u.status === "suspended" && <span className="chip warn">suspended</span>}{u.dashboard && <span className="chip" title="Has a NOVARISE dashboard account">dashboard</span>}</div>
                <div className="muted sm">{u.email} · {u.last_login_at ? `last seen ${timeAgo(u.last_login_at)}` : "never signed in"}</div>
              </div>
              <select style={{ width: 150 }} value={u.role ?? ""} disabled={self} onChange={(e) => void change(u, { role: e.target.value })} aria-label={`Role of ${u.full_name}`}>
                {data.roles.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}
              </select>
              {!u.dashboard && !self && (
                <>
                  <button className="icon-btn" title="Reset password" onClick={() => setPw(u)}><KeyRound size={16} /></button>
                  <Toggle checked={u.status === "active"} onChange={(v) => void change(u, { is_active: v })} label="" />
                </>
              )}
              {!self && <button className="icon-btn" title="Remove access" onClick={() => setRemove(u)}><Trash2 size={16} /></button>}
            </div>
          );
        })}
      </div>
      {adding && <AddPerson roles={data.roles} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
      {pw && <ResetPassword user={pw} onClose={() => setPw(null)} />}
      {remove && <ConfirmModal title={`Remove ${remove.full_name}?`} text="They lose access to the complaint portal straight away. Their past work stays in the case history." confirmLabel="Remove access" danger onClose={() => setRemove(null)} onConfirm={async () => { try { await team.removeAccess(remove.id); setRemove(null); load(); } catch (e) { toast.show(e instanceof ApiError ? e.message : "Could not remove", true); } }} />}
    </div>
  );
}

function AddPerson({ roles, onClose, onDone }: { roles: TeamOverview["roles"]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ email: "", full_name: "", password: "", role: "complaints_handler" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Add a person" onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !f.email || f.full_name.length < 2} onClick={async () => { setBusy(true); try { const r = await team.create(f) as TeamUser & { existing_account?: boolean }; toast.show(r.existing_account ? "Access given to an existing account" : "Person added"); onDone(); } catch (e) { toast.show(e instanceof ApiError ? e.message : "Could not add", true); setBusy(false); } }}>Add</button></>}>
      <div className="stack">
        <label className="field">Full name<input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} autoFocus /></label>
        <label className="field">Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="field">Password <span className="hint">(skip if they already have a NOVARISE dashboard account)</span>
          <div className="row" style={{ flexWrap: "nowrap" }}><input type={show ? "text" : "password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /><button type="button" className="icon-btn" onClick={() => setShow((v) => !v)} aria-label="Show password">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
        </label>
        <label className="field">Level<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{roles.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}</select></label>
      </div>
    </Modal>
  );
}

function ResetPassword({ user, onClose }: { user: TeamUser; onClose: () => void }) {
  const toast = useToast();
  const [mine, setMine] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Reset password for ${user.full_name}`} onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || next.length < 8 || !mine} onClick={async () => { setBusy(true); try { await team.resetPassword(user.id, mine, next); toast.show("Password reset. They are signed out everywhere."); onClose(); } catch (e) { toast.show(e instanceof ApiError ? e.message : "Could not reset", true); setBusy(false); } }}>Reset password</button></>}>
      <div className="stack">
        <label className="field">New password for them (8+ characters)<input type="text" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="off" /></label>
        <label className="field">Your own password, to confirm<input type="password" value={mine} onChange={(e) => setMine(e.target.value)} autoComplete="current-password" /></label>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ sites */

function SitesTab() {
  const toast = useToast();
  const { reload } = useCatalog();
  const [rows, setRows] = useState<SiteConfig[] | null>(null);
  const [edit, setEdit] = useState<SiteConfig | "new" | null>(null);
  const [del, setDel] = useState<SiteConfig | null>(null);
  const load = useCallback(() => { cases.sites().then(setRows).catch((e: Error) => toast.show(e.message, true)); }, [toast]);
  useEffect(load, [load]);
  if (!rows) return <SkeletonRows count={4} />;
  return (
    <div className="card">
      <div className="card-head"><h3>Work sites &amp; camps</h3><button className="btn primary sm" onClick={() => setEdit("new")}><Plus size={14} /> Add site</button></div>
      {rows.length === 0 ? <Empty title="No sites yet" /> : rows.map((s) => (
        <div className="list-row" key={s.id}>
          <div className="grow">
            <div className="row" style={{ gap: 8 }}><b>{s.name}</b>{!s.is_active && <span className="chip warn">hidden from workers</span>}<span className="chip">{s.complaints} complaints</span></div>
            <div className="muted sm">{s.region || "No region"} · code <span className="mono">{s.code}</span> · {s.coordinators.length ? `Coordinators: ${s.coordinators.join(", ")}` : "No coordinators listed"}</div>
          </div>
          <button className="icon-btn" onClick={() => setEdit(s)} aria-label="Edit"><Pencil size={16} /></button>
          <button className="icon-btn" onClick={() => setDel(s)} aria-label="Delete"><Trash2 size={16} /></button>
        </div>
      ))}
      {edit && <SiteModal site={edit === "new" ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); reload(); }} />}
      {del && <ConfirmModal title={`Delete ${del.name}?`} text="Only sites with no complaints can be deleted. Otherwise switch the site off instead." danger confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={async () => { try { await cases.deleteSite(del.id); setDel(null); load(); reload(); } catch (e) { toast.show(e instanceof ApiError ? e.message : "Could not delete", true); setDel(null); } }} />}
    </div>
  );
}

function SiteModal({ site, onClose, onDone }: { site: SiteConfig | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(site?.name ?? "");
  const [region, setRegion] = useState(site?.region ?? "");
  const [coords, setCoords] = useState((site?.coordinators ?? []).join("\n"));
  const [active, setActive] = useState(site?.is_active ?? true);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={site ? "Edit site" : "Add site"} onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || name.trim().length < 2} onClick={async () => { setBusy(true); try { await cases.saveSite({ name, region, coordinators: coords.split("\n").map((c) => c.trim()).filter(Boolean), is_active: active }, site?.id); toast.show("Saved"); onDone(); } catch (e) { toast.show(e instanceof ApiError ? e.message : "Could not save", true); setBusy(false); } }}>Save</button></>}>
      <div className="stack">
        <label className="field">Site name<input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
        <label className="field">Region<input value={region} onChange={(e) => setRegion(e.target.value)} /></label>
        <label className="field">Coordinators &amp; supervisors <span className="hint">one name per line; workers can pick them in the form</span><textarea rows={5} value={coords} onChange={(e) => setCoords(e.target.value)} /></label>
        <Toggle checked={active} onChange={setActive} label="Show this site to workers" />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ topics */

function TopicsTab() {
  const toast = useToast();
  const { reload } = useCatalog();
  const [rows, setRows] = useState<CategoryConfig[] | null>(null);
  const [edit, setEdit] = useState<CategoryConfig | "new" | null>(null);
  const load = useCallback(() => { cases.categories().then(setRows).catch((e: Error) => toast.show(e.message, true)); }, [toast]);
  useEffect(load, [load]);
  if (!rows) return <SkeletonRows count={6} />;
  return (
    <div className="card">
      <div className="card-head"><div><h3>Topics &amp; deadlines</h3><span className="sub">Each topic sets how fast we must reply and resolve. Higher priority shortens the clock.</span></div><button className="btn primary sm" onClick={() => setEdit("new")}><Plus size={14} /> Add topic</button></div>
      <div className="table-wrap" style={{ boxShadow: "none" }}>
        <table className="t">
          <thead><tr><th>Topic</th><th>Default priority</th><th>First reply</th><th>Resolve within</th><th>Restricted</th><th>Complaints</th><th /></tr></thead>
          <tbody>{rows.map((c) => (
            <tr key={c.id} style={{ opacity: c.is_active ? 1 : 0.5 }}>
              <td><span className="row" style={{ gap: 10, flexWrap: "nowrap" }}><span className="avatar sm" style={{ background: "var(--line-soft)", color: "var(--navy-2)" }}><CategoryIcon name={c.icon} size={14} /></span><b style={{ color: "var(--ink)" }}>{c.labels.en}</b>{!c.is_active && <span className="chip">off</span>}</span></td>
              <td><span className={`badge plain tone-${PRIORITY[c.default_priority].tone}`}>{PRIORITY[c.default_priority].label}</span></td>
              <td>{c.response_hours} h</td><td>{c.resolve_hours >= 48 ? `${Math.round(c.resolve_hours / 24)} days` : `${c.resolve_hours} h`}</td>
              <td>{c.is_sensitive ? <span className="chip warn">Admins only</span> : <span className="muted">No</span>}</td>
              <td>{c.complaints}</td>
              <td className="right"><button className="icon-btn" onClick={() => setEdit(c)} aria-label="Edit"><Pencil size={15} /></button></td>
            </tr>))}</tbody>
        </table>
      </div>
      {edit && <TopicModal cat={edit === "new" ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); reload(); }} />}
    </div>
  );
}

function TopicModal({ cat, onClose, onDone }: { cat: CategoryConfig | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [labels, setLabels] = useState<Partial<Record<Lang, string>>>(cat?.labels ?? { en: "" });
  const [icon, setIcon] = useState(cat?.icon ?? "message");
  const [priority, setPriority] = useState(cat?.default_priority ?? "medium");
  const [response, setResponse] = useState(cat?.response_hours ?? 24);
  const [resolve, setResolve] = useState(cat?.resolve_hours ?? 168);
  const [sensitive, setSensitive] = useState(cat?.is_sensitive ?? false);
  const [active, setActive] = useState(cat?.is_active ?? true);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={cat ? "Edit topic" : "Add topic"} wide onClose={onClose} actions={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !(labels.en ?? "").trim()} onClick={async () => { setBusy(true); try { await cases.saveCategory({ labels, icon, default_priority: priority, response_hours: response, resolve_hours: resolve, is_sensitive: sensitive, is_active: active }, cat?.id); toast.show("Saved"); onDone(); } catch (e) { toast.show(e instanceof ApiError ? e.message : "Could not save", true); setBusy(false); } }}>Save</button></>}>
      <div className="stack">
        <div className="grid g2">
          {LANGS.map((l) => <label className="field" key={l.code}>Name in {l.label}{l.code === "en" ? " *" : ""}<input dir={l.dir} value={labels[l.code] ?? ""} onChange={(e) => setLabels({ ...labels, [l.code]: e.target.value })} /></label>)}
        </div>
        <div className="field">Icon
          <div className="pill-list">{ICON_NAMES.map((n) => <button type="button" key={n} className={`icon-btn ${icon === n ? "" : ""}`} style={icon === n ? { borderColor: "var(--gold)", background: "var(--gold-soft)" } : undefined} onClick={() => setIcon(n)} aria-label={n}><CategoryIcon name={n} size={16} /></button>)}</div>
        </div>
        <div className="grid g3">
          <label className="field">Default priority<select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label className="field">First reply within (hours)<input type="number" min={1} max={720} value={response} onChange={(e) => setResponse(Number(e.target.value))} /></label>
          <label className="field">Resolve within (hours)<input type="number" min={1} max={4320} value={resolve} onChange={(e) => setResolve(Number(e.target.value))} /></label>
        </div>
        <Toggle checked={sensitive} onChange={setSensitive} label="Restricted: only admins and the assigned handler can see these complaints" />
        <Toggle checked={active} onChange={setActive} label="Show this topic to workers" />
        {cat && <p className="hint">Created {fmtDate(new Date().toISOString())}; changing deadlines affects new complaints only.</p>}
      </div>
    </Modal>
  );
}
