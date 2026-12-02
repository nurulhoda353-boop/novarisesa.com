"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, Copy, EyeOff, FileUp, Lock, Printer, Send, ShieldAlert, UserRound, X } from "lucide-react";
import { PublicTop } from "@/components/PublicShell";
import { CatalogProvider, CategoryIcon, useCatalog } from "@/components/catalog";
import { useToast } from "@/components/ui";
import { ApiError, pub } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { formatBytes, isoDay } from "@/lib/format";
import type { Visibility } from "@/lib/types";

const ROLES = ["coordinator", "supervisor", "foreman", "camp_boss", "driver", "colleague", "company", "other"];
const STEPS = 5;

interface Form {
  category: string;
  site_code: string;
  site_other: string;
  accused_role: string;
  accused_name: string;
  incident_date: string;
  incident_location: string;
  subject: string;
  description: string;
  desired_outcome: string;
  is_ongoing: boolean;
  safety_risk: boolean;
  witnesses: string;
  visibility: Visibility;
  reporter_name: string;
  employee_id: string;
  phone: string;
  job_title: string;
  nationality: string;
  website: string;
}

const EMPTY: Form = {
  category: "",
  site_code: "",
  site_other: "",
  accused_role: "",
  accused_name: "",
  incident_date: "",
  incident_location: "",
  subject: "",
  description: "",
  desired_outcome: "",
  is_ongoing: false,
  safety_risk: false,
  witnesses: "",
  visibility: "named",
  reporter_name: "",
  employee_id: "",
  phone: "",
  job_title: "",
  nationality: "",
  website: "",
};

export default function SubmitPage() {
  return (
    <CatalogProvider>
      <Suspense fallback={<div className="center-note">…</div>}>
        <Wizard />
      </Suspense>
    </CatalogProvider>
  );
}

function Wizard() {
  const { t, lang, pick, dir } = useI18n();
  const { categories, sites, limits, loaded } = useCatalog();
  const params = useSearchParams();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<Form>(EMPTY);
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const source = params.get("src") === "qr" ? "qr" : "web";
  const presetSite = params.get("site") ?? "";

  useEffect(() => {
    if (presetSite && sites.some((s) => s.code === presetSite)) setForm((f) => (f.site_code ? f : { ...f, site_code: presetSite }));
  }, [presetSite, sites]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: "" } : e));
  };

  const category = categories.find((c) => c.key === form.category);
  const site = sites.find((s) => s.code === form.site_code);
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const NextIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  function validate(current: number): boolean {
    const next: Record<string, string> = {};
    if (current === 1 && !form.category) next.category = t("err_cat");
    if (current === 3 && form.description.trim().length < 10) next.description = t("err_desc");
    if (current === 4 && form.visibility !== "anonymous" && form.reporter_name.trim().length < 2) next.reporter_name = t("err_name");
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function go(to: number) {
    if (to > step && !validate(step)) return;
    setStep(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addFiles(list: FileList | null) {
    if (!list) return;
    const incoming = Array.from(list);
    const tooBig = incoming.find((f) => f.size > limits.max_file_mb * 1024 * 1024);
    if (tooBig) {
      toast.show(`${tooBig.name}: max ${limits.max_file_mb} MB`, true);
      return;
    }
    setFiles((prev) => [...prev, ...incoming].slice(0, limits.max_files));
  }

  async function send() {
    if (!validate(4) || !validate(3) || !validate(1)) {
      setStep(!form.category ? 1 : form.description.trim().length < 10 ? 3 : 4);
      return;
    }
    setBusy(true);
    try {
      const anonymous = form.visibility === "anonymous";
      const result = await pub.submit(
        {
          visibility: form.visibility,
          reporter_name: anonymous ? null : form.reporter_name,
          employee_id: anonymous ? null : form.employee_id || null,
          phone: anonymous ? null : form.phone || null,
          job_title: anonymous ? null : form.job_title || null,
          nationality: anonymous ? null : form.nationality || null,
          language: lang,
          site_code: form.site_code || null,
          site_other: form.site_code ? null : form.site_other || null,
          category: form.category,
          subject: form.subject || null,
          description: form.description,
          accused_name: form.accused_name || null,
          accused_role: form.accused_role || null,
          incident_date: form.incident_date || null,
          incident_location: form.incident_location || null,
          witnesses: form.witnesses || null,
          desired_outcome: form.desired_outcome || null,
          is_ongoing: form.is_ongoing,
          safety_risk: form.safety_risk,
          source,
          website: form.website || null,
        },
        files,
      );
      setCode(result.tracking_code);
      window.scrollTo({ top: 0 });
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : "Could not send", true);
    } finally {
      setBusy(false);
    }
  }

  const reviewRows = useMemo(
    () =>
      [
        [t("s1_t"), category ? pick(category.labels) : ""],
        [t("f_site"), site?.name ?? form.site_other],
        [t("f_accused_role"), [form.accused_role ? t(`role_${form.accused_role}`) : "", form.accused_name].filter(Boolean).join(" · ")],
        [t("f_date"), form.incident_date],
        [t("f_desc"), form.description],
        [t("f_outcome"), form.desired_outcome],
        [t("v_title"), form.visibility === "anonymous" ? t("v_anon") : form.visibility === "confidential" ? t("v_conf") : t("v_named")],
        [t("f_name"), form.visibility === "anonymous" ? "" : form.reporter_name],
        [t("f_files"), files.map((f) => f.name).join(", ")],
      ].filter(([, value]) => value),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, files, category, site, lang],
  );

  if (code) {
    return (
      <div className="pub">
        <PublicTop solid />
        <div className="wizard">
          <div className="wiz-card" style={{ textAlign: "center" }}>
            <div className="success-badge">
              <CheckCircle2 size={42} />
            </div>
            <h2 style={{ fontSize: 28 }}>{t("done_title")}</h2>
            <p className="sub">{t("done_sub")}</p>
            <div className="code-box">
              <div style={{ color: "#a9bbe0", fontWeight: 600 }}>{t("done_code")}</div>
              <div className="code" data-testid="tracking-code">
                {code}
              </div>
              <div className="row" style={{ justifyContent: "center" }}>
                <button
                  className="btn gold"
                  onClick={() => {
                    void navigator.clipboard?.writeText(code).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    });
                  }}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? t("done_copied") : t("done_copy")}
                </button>
                <button className="btn ghost-w" style={{ background: "rgba(255,255,255,.1)", color: "#fff", borderColor: "rgba(255,255,255,.3)" }} onClick={() => window.print()}>
                  <Printer size={16} /> {t("done_print")}
                </button>
              </div>
            </div>
            <div className="alert warn" style={{ marginTop: 18, textAlign: "start" }}>
              <AlertTriangle size={16} style={{ verticalAlign: "-3px", marginInlineEnd: 6 }} />
              {t("done_warn")}
            </div>
            <div className="row" style={{ justifyContent: "center", marginTop: 22 }}>
              <Link href={`/track?code=${encodeURIComponent(code)}`} className="btn primary lg">
                {t("done_track")}
              </Link>
              <button
                className="btn lg"
                onClick={() => {
                  setCode(null);
                  setForm(EMPTY);
                  setFiles([]);
                  setStep(1);
                }}
              >
                {t("done_again")}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const titles = ["", t("s1_t"), t("s2_t"), t("s3_t"), t("s4_t"), t("s5_t")];
  return (
    <div className="pub">
      <PublicTop solid />
      <div className="wizard">
        <div className="wiz-card" key={step}>
          <div className="wiz-progress" aria-hidden>
            {Array.from({ length: STEPS }, (_, i) => (
              <i key={i} className={i < step ? "on" : ""} />
            ))}
          </div>
          <div className="wiz-step">
            {t("step")} {step} {t("of")} {STEPS}
          </div>
          <h2>{titles[step]}</h2>
          {step === 1 && <p className="sub">{t("s1_d")}</p>}
          {step === 5 && <p className="sub">{t("review_note")}</p>}
          {step !== 1 && step !== 5 && <div style={{ height: 14 }} />}

          {!loaded && step === 1 && <div className="skeleton" style={{ height: 180 }} />}

          {step === 1 && (
            <>
              <div className="cat-grid">
                {categories.map((c) => (
                  <button key={c.key} className={`cat ${form.category === c.key ? "on" : ""}`} onClick={() => set("category", c.key)} type="button">
                    <span className="ic">
                      <CategoryIcon name={c.icon} />
                    </span>
                    {pick(c.labels, c.key)}
                  </button>
                ))}
              </div>
              {errors.category && <p className="err" style={{ marginTop: 10 }}>{errors.category}</p>}
              {category?.sensitive && (
                <div className="alert info" style={{ marginTop: 14 }}>
                  <ShieldAlert size={15} style={{ verticalAlign: "-3px", marginInlineEnd: 6 }} />
                  {t("sensitive_note")}
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <div className="stack">
              <label className="field">
                {t("f_site")}
                <select value={form.site_code} onChange={(e) => set("site_code", e.target.value)}>
                  <option value="">{t("f_site_pick")}</option>
                  {sites.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              {!form.site_code && (
                <label className="field">
                  {t("f_site_other")}
                  <input value={form.site_other} onChange={(e) => set("site_other", e.target.value)} maxLength={160} />
                </label>
              )}
              <div className="grid g2">
                <label className="field">
                  {t("f_accused_role")}
                  <select value={form.accused_role} onChange={(e) => set("accused_role", e.target.value)}>
                    <option value="">-</option>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {t(`role_${r}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  {t("f_accused_name")}
                  <input value={form.accused_name} onChange={(e) => set("accused_name", e.target.value)} list="coordinators" maxLength={160} />
                  <datalist id="coordinators">
                    {(site?.coordinators ?? []).map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>
              </div>
              <div className="grid g2">
                <label className="field">
                  {t("f_date")}
                  <input type="date" value={form.incident_date} max={isoDay(new Date())} onChange={(e) => set("incident_date", e.target.value)} />
                </label>
                <label className="field">
                  {t("f_location")}
                  <input value={form.incident_location} onChange={(e) => set("incident_location", e.target.value)} maxLength={200} />
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="stack">
              <label className="field">
                {t("f_subject")}
                <input value={form.subject} onChange={(e) => set("subject", e.target.value)} maxLength={200} />
              </label>
              <label className="field">
                <span>
                  {t("f_desc")} <span className="req">*</span>
                </span>
                <textarea className={errors.description ? "invalid" : ""} rows={6} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={6000} />
                <span className="hint">{t("f_desc_hint")}</span>
                {errors.description && <span className="err">{errors.description}</span>}
              </label>
              <label className="field">
                {t("f_outcome")}
                <textarea rows={3} value={form.desired_outcome} onChange={(e) => set("desired_outcome", e.target.value)} maxLength={1500} />
              </label>
              <label className="field">
                {t("f_witness")}
                <input value={form.witnesses} onChange={(e) => set("witnesses", e.target.value)} maxLength={1500} />
              </label>
              <div className="stack sm">
                <label className="toggle">
                  <input type="checkbox" checked={form.is_ongoing} onChange={(e) => set("is_ongoing", e.target.checked)} />
                  <span className="track" />
                  {t("f_ongoing")}
                </label>
                <label className="toggle">
                  <input type="checkbox" checked={form.safety_risk} onChange={(e) => set("safety_risk", e.target.checked)} />
                  <span className="track" />
                  <span style={{ color: form.safety_risk ? "var(--red)" : undefined, fontWeight: form.safety_risk ? 700 : 500 }}>{t("f_safety")}</span>
                </label>
              </div>
              <div className="field">
                {t("f_files")}
                <div className="drop" onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && fileRef.current?.click()}>
                  <FileUp size={22} />
                  <div style={{ fontWeight: 600, marginTop: 4 }}>{t("f_add_files")}</div>
                  <div className="hint">{t("f_files_hint", { n: limits.max_files, mb: limits.max_file_mb })}</div>
                </div>
                <input ref={fileRef} type="file" hidden multiple accept="image/*,video/mp4,video/webm,application/pdf" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                {files.length > 0 && (
                  <div className="row" style={{ gap: 8 }}>
                    {files.map((f, i) => (
                      <span className="file-chip" key={`${f.name}-${i}`}>
                        <span>{f.name}</span>
                        <small className="muted">{formatBytes(f.size)}</small>
                        <button type="button" onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))} aria-label="Remove">
                          <X size={14} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="stack">
              <h3 style={{ fontSize: 16 }}>{t("v_title")}</h3>
              {(
                [
                  ["named", <UserRound key="n" size={20} />, t("v_named"), t("v_named_d")],
                  ["confidential", <Lock key="c" size={20} />, t("v_conf"), t("v_conf_d")],
                  ["anonymous", <EyeOff key="a" size={20} />, t("v_anon"), t("v_anon_d")],
                ] as [Visibility, React.ReactNode, string, string][]
              ).map(([value, icon, title, text]) => (
                <button key={value} type="button" className={`choice ${form.visibility === value ? "on" : ""}`} onClick={() => set("visibility", value)}>
                  <span className="ic">{icon}</span>
                  <span>
                    <b>{title}</b>
                    <span>{text}</span>
                  </span>
                </button>
              ))}
              {form.visibility !== "anonymous" && (
                <div className="stack" style={{ marginTop: 6 }}>
                  <label className="field">
                    <span>
                      {t("f_name")} <span className="req">*</span>
                    </span>
                    <input className={errors.reporter_name ? "invalid" : ""} value={form.reporter_name} onChange={(e) => set("reporter_name", e.target.value)} maxLength={160} autoComplete="name" />
                    {errors.reporter_name && <span className="err">{errors.reporter_name}</span>}
                  </label>
                  <div className="grid g2">
                    <label className="field">
                      {t("f_empid")}
                      <input value={form.employee_id} onChange={(e) => set("employee_id", e.target.value)} maxLength={40} />
                    </label>
                    <label className="field">
                      {t("f_phone")}
                      <input type="tel" dir="ltr" value={form.phone} onChange={(e) => set("phone", e.target.value)} maxLength={40} autoComplete="tel" />
                    </label>
                    <label className="field">
                      {t("f_job")}
                      <input value={form.job_title} onChange={(e) => set("job_title", e.target.value)} maxLength={80} />
                    </label>
                    <label className="field">
                      {t("f_nation")}
                      <input value={form.nationality} onChange={(e) => set("nationality", e.target.value)} maxLength={60} />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <>
              <dl style={{ margin: 0 }}>
                {reviewRows.map(([label, value]) => (
                  <div className="review-row" key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {(form.is_ongoing || form.safety_risk) && (
                <div className="row" style={{ marginTop: 12 }}>
                  {form.is_ongoing && <span className="chip warn">{t("f_ongoing")}</span>}
                  {form.safety_risk && <span className="chip warn">{t("f_safety")}</span>}
                </div>
              )}
              <div className="honey" aria-hidden>
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website", e.target.value)} />
                </label>
              </div>
            </>
          )}

          <div className="wiz-nav">
            {step > 1 ? (
              <button className="btn" onClick={() => go(step - 1)} type="button">
                <BackIcon size={16} /> {t("btn_back")}
              </button>
            ) : (
              <span />
            )}
            {step < STEPS ? (
              <button className="btn primary lg" onClick={() => go(step + 1)} type="button">
                {t("btn_next")} <NextIcon size={16} />
              </button>
            ) : (
              <button className="btn gold lg" onClick={() => void send()} disabled={busy} type="button">
                <Send size={17} /> {busy ? t("btn_sending") : t("btn_send")}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
