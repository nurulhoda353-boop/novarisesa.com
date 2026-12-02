"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { useAuth } from "@/components/Auth";
import { useCatalog } from "@/components/catalog";
import { useToast } from "@/components/ui";
import { ApiError, cases } from "@/lib/api";
import { isoDay } from "@/lib/format";
import { ACCUSED_ROLES, PRIORITY, SOURCES, VISIBILITY } from "@/lib/labels";
import type { Person } from "@/lib/types";

export default function NewCasePage() {
  const router = useRouter();
  const toast = useToast();
  const { canManage, canAdmin, user } = useAuth();
  const { categories, sites } = useCatalog();
  const [people, setPeople] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    source: "phone", visibility: "named", reporter_name: "", employee_id: "", phone: "", job_title: "", nationality: "", language: "en",
    category: "", site_code: "", site_other: "", accused_role: "", accused_name: "", incident_date: "", incident_location: "",
    subject: "", description: "", desired_outcome: "", witnesses: "", is_ongoing: false, safety_risk: false, priority: "", assigned_to_id: user.id,
  });
  const set = (key: string, value: string | boolean) => setF((prev) => ({ ...prev, [key]: value }));
  const site = sites.find((s) => s.code === f.site_code);

  useEffect(() => { cases.people().then(setPeople).catch(() => undefined); }, []);

  if (!canManage) return <div className="alert warn">Your level can read complaints but not record new ones.</div>;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!f.category) return toast.show("Choose a topic", true);
    setBusy(true);
    try {
      const created = await cases.create({
        ...f,
        reporter_name: f.visibility === "anonymous" ? null : f.reporter_name,
        site_code: f.site_code || null,
        site_other: f.site_code ? null : f.site_other || null,
        incident_date: f.incident_date || null,
        priority: f.priority || null,
        assigned_to_id: f.assigned_to_id || null,
      });
      toast.show(`Recorded as ${created.case_no}`);
      router.push(`/staff/cases/${created.id}`);
    } catch (e) {
      toast.show(e instanceof ApiError ? e.message : "Could not save", true);
      setBusy(false);
    }
  }

  return (
    <form className="rise" onSubmit={submit}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Record</div>
          <h1>Record a complaint</h1>
          <p>For complaints received by phone, WhatsApp or in person. Workers can also file them online themselves.</p>
        </div>
        <button className="btn gold lg" disabled={busy}><Send size={17} /> {busy ? "Saving…" : "Save complaint"}</button>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", alignItems: "start" }}>
        <div className="stack" style={{ gap: 18 }}>
          <div className="card stack">
            <h3>What happened</h3>
            <div className="grid g2">
              <label className="field">Topic <span className="req">*</span>
                <select value={f.category} onChange={(e) => set("category", e.target.value)} required>
                  <option value="">Choose…</option>{categories.map((c) => <option key={c.key} value={c.key}>{c.labels.en}</option>)}
                </select>
              </label>
              <label className="field">Short title<input value={f.subject} onChange={(e) => set("subject", e.target.value)} maxLength={200} /></label>
            </div>
            <label className="field">Description <span className="req">*</span>
              <textarea rows={6} value={f.description} onChange={(e) => set("description", e.target.value)} required minLength={10} placeholder="Write it in the worker's own words as far as possible." />
            </label>
            <div className="grid g2">
              <label className="field">What the worker wants<textarea rows={2} value={f.desired_outcome} onChange={(e) => set("desired_outcome", e.target.value)} /></label>
              <label className="field">Witnesses<textarea rows={2} value={f.witnesses} onChange={(e) => set("witnesses", e.target.value)} /></label>
            </div>
            <div className="row" style={{ gap: 28 }}>
              <label className="toggle"><input type="checkbox" checked={f.is_ongoing} onChange={(e) => set("is_ongoing", e.target.checked)} /><span className="track" />Still happening</label>
              <label className="toggle"><input type="checkbox" checked={f.safety_risk} onChange={(e) => set("safety_risk", e.target.checked)} /><span className="track" />Someone is in danger now</label>
            </div>
          </div>

          <div className="card stack">
            <h3>Where and who</h3>
            <div className="grid g2">
              <label className="field">Site
                <select value={f.site_code} onChange={(e) => set("site_code", e.target.value)}><option value="">Other / unknown</option>{sites.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
              </label>
              {!f.site_code && <label className="field">Other place<input value={f.site_other} onChange={(e) => set("site_other", e.target.value)} /></label>}
              <label className="field">Complaint is about
                <select value={f.accused_role} onChange={(e) => set("accused_role", e.target.value)}><option value="">-</option>{Object.entries(ACCUSED_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </label>
              <label className="field">Person&apos;s name<input value={f.accused_name} onChange={(e) => set("accused_name", e.target.value)} list="coords" /><datalist id="coords">{(site?.coordinators ?? []).map((n) => <option key={n} value={n} />)}</datalist></label>
              <label className="field">When<input type="date" value={f.incident_date} max={isoDay(new Date())} onChange={(e) => set("incident_date", e.target.value)} /></label>
              <label className="field">Exact place<input value={f.incident_location} onChange={(e) => set("incident_location", e.target.value)} /></label>
            </div>
          </div>
        </div>

        <div className="stack" style={{ gap: 18 }}>
          <div className="card stack">
            <h3>The worker</h3>
            <label className="field">Identity
              <select value={f.visibility} onChange={(e) => set("visibility", e.target.value)}>{Object.entries(VISIBILITY).map(([k, v]) => <option key={k} value={k}>{v.label} - {v.hint}</option>)}</select>
            </label>
            {f.visibility !== "anonymous" && (
              <>
                <label className="field">Name <span className="req">*</span><input value={f.reporter_name} onChange={(e) => set("reporter_name", e.target.value)} required /></label>
                <div className="grid g2">
                  <label className="field">Employee ID<input value={f.employee_id} onChange={(e) => set("employee_id", e.target.value)} /></label>
                  <label className="field">Phone<input value={f.phone} onChange={(e) => set("phone", e.target.value)} /></label>
                  <label className="field">Trade<input value={f.job_title} onChange={(e) => set("job_title", e.target.value)} /></label>
                  <label className="field">Nationality<input value={f.nationality} onChange={(e) => set("nationality", e.target.value)} /></label>
                </div>
              </>
            )}
            <label className="field">Language they speak
              <select value={f.language} onChange={(e) => set("language", e.target.value)}><option value="en">English</option><option value="bn">Bangla</option><option value="hi">Hindi</option><option value="ur">Urdu</option><option value="ar">Arabic</option></select>
            </label>
          </div>
          <div className="card stack">
            <h3>Handling</h3>
            <label className="field">Received by<select value={f.source} onChange={(e) => set("source", e.target.value)}>{Object.entries(SOURCES).filter(([k]) => !["web", "qr"].includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="field">Priority (auto if blank)<select value={f.priority} onChange={(e) => set("priority", e.target.value)}><option value="">Automatic from topic</option>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label className="field">Assign to
              <select value={f.assigned_to_id} onChange={(e) => set("assigned_to_id", e.target.value)} disabled={!canAdmin}>
                <option value="">Unassigned</option>{people.filter((p) => canAdmin || p.id === user.id).map((p) => <option key={p.id} value={p.id}>{p.name}{p.id === user.id ? " (me)" : ""}</option>)}
              </select>
            </label>
          </div>
        </div>
      </div>
    </form>
  );
}
