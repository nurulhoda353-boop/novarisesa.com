"use client";

import { useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Camera, Check, Copy, EyeOff, MessageCircle, Repeat2, ScanLine, Search, ShieldCheck } from "lucide-react";
import { SITE_URL } from "@/lib/site";
import { useI18n } from "./i18n";

const WHATSAPP = "966545009222";
const FORM_URL = `${SITE_URL}/complain?src=qr`;

/** QR code that opens this very page on a phone, plus the safety promises and the WhatsApp alternative. */
export function ComplainSide() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <aside className="stack" style={{ gap: 18, position: "sticky", top: 96 }}>
      <div className="card" style={{ textAlign: "center" }}>
        <div className="row" style={{ justifyContent: "center", gap: 8, marginBottom: 12, color: "var(--ink)", fontWeight: 700 }}>
          <ScanLine size={18} /> {t("p_scan")}
        </div>
        <div className="qr-frame" style={{ border: "6px solid #e3a92d" }}>
          <QRCodeSVG value={FORM_URL} size={190} level="H" marginSize={0} fgColor="#0f2548" bgColor="#ffffff" />
        </div>
        <p className="hint" style={{ margin: "10px 0 8px" }} dir="ltr">
          novarisesa.com/complain
        </p>
        <button
          className="btn sm"
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(FORM_URL).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            });
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t("done_copied") : t("done_copy")}
        </button>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 12 }}>{t("trust_title")}</h3>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
          {[
            [<EyeOff key="a" size={18} />, t("trust1")],
            [<ShieldCheck key="b" size={18} />, t("trust2")],
            [<Camera key="c" size={18} />, t("trust3")],
            [<Repeat2 key="d" size={18} />, t("trust4")],
          ].map(([icon, text], i) => (
            <li key={i} className="row" style={{ gap: 10, flexWrap: "nowrap", alignItems: "flex-start", color: "var(--text)" }}>
              <span style={{ color: "var(--gold)", marginTop: 2 }}>{icon}</span>
              {text}
            </li>
          ))}
        </ul>
      </div>

      <Link href="/complain/track" className="btn lg" style={{ width: "100%" }}>
        <Search size={18} /> {t("cta_track")}
      </Link>

      <a
        className="wa-band"
        style={{ padding: "18px 20px", borderRadius: 20, color: "#fff", textDecoration: "none" }}
        href={`https://wa.me/${WHATSAPP}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <div>
          <h3 style={{ fontSize: 16, color: "#fff" }}>
            <MessageCircle size={18} style={{ verticalAlign: "-3px", marginInlineEnd: 6 }} />
            {t("wa_title")}
          </h3>
          <p style={{ fontSize: 13 }}>{t("wa_sub")}</p>
        </div>
        <b dir="ltr" style={{ fontSize: 18 }}>054 500 9222</b>
      </a>
    </aside>
  );
}

export function ComplainSteps() {
  const { t } = useI18n();
  return (
    <div className="steps">
      {[
        [t("how1_t"), t("how1_d")],
        [t("how2_t"), t("how2_d")],
        [t("how3_t"), t("how3_d")],
      ].map(([title, text], i) => (
        <div className="step-card" key={i}>
          <span className="num">{i + 1}</span>
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
      ))}
    </div>
  );
}
