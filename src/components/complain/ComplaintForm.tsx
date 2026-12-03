"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Copy, MessageCircle, Paperclip, Send, X } from "lucide-react";
import { ApiError, pub } from "./api";
import { CatalogProvider, useCatalog } from "./catalog";
import { prepareFile } from "./compress";
import { formatBytes } from "./format";
import { useI18n } from "./i18n";
import { useToast } from "./toast";

const WHATSAPP = "966545009222";

/** The whole complaint: five simple things, one page. */
function Form() {
  const { t, lang, pick } = useI18n();
  const { categories, sites, limits, loaded } = useCatalog();
  const toast = useToast();
  const [topicText, setTopicText] = useState("");
  const [siteText, setSiteText] = useState("");
  const [against, setAgainst] = useState("");
  const [description, setDescription] = useState("");
  const [name, setName] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [honey, setHoney] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sizes, setSizes] = useState<Record<string, number>>({});
  const [working, setWorking] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // A QR code printed for one site opens the form with that site already chosen.
  useEffect(() => {
    const preset = new URLSearchParams(window.location.search).get("site");
    const found = sites.find((s) => s.code === preset);
    if (found) setSiteText(found.name);
  }, [sites]);

  // Typing is the default; the lists only suggest. Whatever was typed is matched to a known topic/site,
  // otherwise it is sent as written (topic "other" + the typed words, or a free-text place).
  const norm = (v: string) => v.trim().toLowerCase();
  const topicLabels = (c: (typeof categories)[number]) => [pick(c.labels, c.key), c.labels.en, c.key].filter(Boolean).map((v) => norm(String(v)));
  const matchedCategory = categories.find((c) => topicLabels(c).includes(norm(topicText)));
  const matchedSite = sites.find((s) => norm(s.name) === norm(siteText));
  const site = matchedSite;

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const next = {
      category: topicText.trim().length < 2,
      site: siteText.trim().length < 2,
      description: description.trim().length < 10,
      name: !anonymous && name.trim().length < 2,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setBusy(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const result = await pub.submit(
        {
          visibility: anonymous ? "anonymous" : "named",
          reporter_name: anonymous ? null : name,
          language: lang,
          site_code: matchedSite?.code ?? null,
          site_other: matchedSite ? null : siteText.trim(),
          category: matchedCategory?.key ?? "other",
          subject: matchedCategory ? null : topicText.trim().slice(0, 200),
          description,
          accused_name: against || null,
          source: params.get("src") === "qr" ? "qr" : "web",
          website: honey || null,
        },
        files,
      );
      setCode(result.tracking_code);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : "Could not send. Please try again.", true);
    } finally {
      setBusy(false);
    }
  }

  if (code) {
    return (
      <div className="card" style={{ textAlign: "center", padding: 28 }}>
        <div className="success-badge">
          <CheckCircle2 size={40} />
        </div>
        <h2 data-tr="" style={{ fontSize: 26 }}>{t("done_title")}</h2>
        <p className="muted" style={{ marginTop: 4 }}>{t("done_sub")}</p>
        <div className="code-box" style={{ marginTop: 18 }}>
          <div style={{ color: "#a9bbe0", fontWeight: 600 }}>{t("done_code")}</div>
          <div className="code" data-testid="tracking-code">{code}</div>
          <button
            className="btn gold"
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(code).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? t("done_copied") : t("done_copy")}
          </button>
        </div>
        <div className="alert warn" style={{ marginTop: 16, textAlign: "start" }}>{t("done_warn")}</div>
        <a
          className="btn lg"
          style={{ marginTop: 16, width: "100%", background: "#12805c", borderColor: "#12805c", color: "#fff" }}
          href={`https://wa.me/${WHATSAPP}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={18} /> {t("s_wa")}
        </a>
        <div className="row" style={{ justifyContent: "center", marginTop: 14 }}>
          <Link href={`/complain/track?code=${encodeURIComponent(code)}`} className="btn primary">{t("done_track")}</Link>
          <button
            className="btn"
            type="button"
            onClick={() => {
              setCode(null);
              setTopicText("");
              setAgainst("");
              setDescription("");
              setFiles([]);
              setErrors({});
            }}
          >
            {t("done_again")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="card stack" style={{ padding: 28, gap: 18 }} onSubmit={send} noValidate>
      <a
        className="btn lg"
        style={{ width: "100%", background: "#12805c", borderColor: "#12805c", color: "#fff" }}
        href={`https://wa.me/${WHATSAPP}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MessageCircle size={18} /> {t("s_wa_top")}
      </a>
      <div className="muted" style={{ textAlign: "center", fontSize: 13, marginTop: -6 }}>{t("s_or_form")}</div>

      {!loaded && <div className="skeleton" style={{ height: 52 }} />}

      <label className="field">
        <span>{t("s_cat")} <span className="req">*</span></span>
        <input className={errors.category ? "invalid" : ""} value={topicText} list="complaint-topics" maxLength={160} placeholder={t("s_type")} onChange={(e) => { setTopicText(e.target.value); setErrors({ ...errors, category: false }); }} />
        <datalist id="complaint-topics">
          {categories.map((c) => (
            <option key={c.key} value={pick(c.labels, c.key)} />
          ))}
        </datalist>
        {errors.category && <span className="err">{t("err_required")}</span>}
      </label>

      <label className="field">
        <span>{t("f_site")} <span className="req">*</span></span>
        <input className={errors.site ? "invalid" : ""} value={siteText} list="complaint-sites" maxLength={160} placeholder={t("s_type")} onChange={(e) => { setSiteText(e.target.value); setErrors({ ...errors, site: false }); }} />
        <datalist id="complaint-sites">
          {sites.map((s) => (
            <option key={s.code} value={s.name} />
          ))}
        </datalist>
        {errors.site && <span className="err">{t("err_required")}</span>}
      </label>

      <label className="field">
        {t("s_who")}
        <input value={against} onChange={(e) => setAgainst(e.target.value)} list="complaint-people" maxLength={160} />
        <datalist id="complaint-people">
          {(site?.coordinators ?? []).map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </label>

      <label className="field">
        <span>{t("s_what")} <span className="req">*</span></span>
        <textarea className={errors.description ? "invalid" : ""} rows={5} value={description} onChange={(e) => { setDescription(e.target.value); setErrors({ ...errors, description: false }); }} maxLength={6000} />
        {errors.description && <span className="err">{t("err_desc")}</span>}
      </label>

      <div className="field">
        {t("s_files")}
        <button type="button" className="btn" style={{ justifyContent: "flex-start" }} onClick={() => fileRef.current?.click()}>
          <Paperclip size={16} /> {t("f_add_files")}
        </button>
        <span className="hint">{t("f_files_hint", { n: limits.max_files, mb: limits.max_file_mb })}</span>
        <input
          ref={fileRef}
          type="file"
          hidden
          multiple
          accept="image/*,video/*,application/pdf"
          onChange={async (e) => {
            const picked = Array.from(e.target.files ?? []);
            e.target.value = "";
            setWorking(0);
            try {
              for (const original of picked) {
                try {
                  const prepared = await prepareFile(original, limits.max_file_mb * 1024 * 1024, (fraction) => setWorking(fraction));
                  setSizes((prev) => ({ ...prev, [prepared.file.name + prepared.file.size]: prepared.originalSize }));
                  setFiles((prev) => [...prev, prepared.file].slice(0, limits.max_files));
                } catch {
                  toast.show(`${original.name}: ${t("s_toobig")}`, true);
                }
              }
            } finally {
              setWorking(null);
            }
          }}
        />
        {working !== null && (
          <div className="alert info" role="status">
            {t("s_compress")}
            {working > 0 ? ` ${Math.round(working * 100)}%` : ""}
          </div>
        )}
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

      <div className="stack" style={{ gap: 10 }}>
        {!anonymous && (
          <label className="field">
            <span>{t("s_name")} <span className="req">*</span></span>
            <input className={errors.name ? "invalid" : ""} value={name} onChange={(e) => { setName(e.target.value); setErrors({ ...errors, name: false }); }} maxLength={160} autoComplete="name" />
            {errors.name && <span className="err">{t("err_name")}</span>}
          </label>
        )}
        <label className="toggle">
          <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
          <span className="track" />
          {t("s_anon")}
        </label>
      </div>

      <div className="honey" aria-hidden>
        <input tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
      </div>

      <button className="btn gold lg" disabled={busy || working !== null}>
        <Send size={18} /> {busy ? t("btn_sending") : t("btn_send")}
      </button>
    </form>
  );
}

export function ComplaintForm() {
  return (
    <CatalogProvider>
      <Form />
    </CatalogProvider>
  );
}
