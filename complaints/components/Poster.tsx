"use client";

import { QRCodeSVG } from "qrcode.react";
import { FileUp, MessageCircle, ScanLine, Search } from "lucide-react";
import { LANGS, translate } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

export const PUBLIC_URL = process.env.NEXT_PUBLIC_PUBLIC_URL ?? "https://complaints.novarisesa.com";
export const WHATSAPP_DISPLAY = "054 500 9222";

export function complaintLink(siteCode?: string): string {
  return `${PUBLIC_URL}/submit?src=qr${siteCode ? `&site=${encodeURIComponent(siteCode)}` : ""}`;
}

/** A4 poster, 794 x 1123 px (96 dpi). The wrapper that previews or prints it scales it. */
export function Poster({ lang, link, siteName }: { lang: Lang | "multi"; link: string; siteName?: string }) {
  const main: Lang = lang === "multi" ? "en" : lang;
  const dir = LANGS.find((l) => l.code === main)?.dir ?? "ltr";
  const t = (key: string, l: Lang = main) => translate(l, key);
  const others: Lang[] = ["bn", "hi", "ur", "ar"];
  return (
    <div className="poster" dir={dir} lang={main}>
      <div className="poster-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/novarise-white.png" alt="NOVARISE" />
        <span>Together for a Better Workplace</span>
      </div>

      <div className="poster-body">
        <div className="poster-kicker">{t("hero_kicker")}</div>
        <h1>WORKER COMPLAINT PORTAL</h1>
        {main !== "en" && <h2 className="poster-native">{t("brand")}</h2>}
        <p className="poster-tag">{t("hero_title")}</p>
        {siteName && <div className="poster-site">{siteName}</div>}

        <div className="poster-qr">
          <div className="poster-qr-card">
            <QRCodeSVG value={link} size={400} level="H" marginSize={0} fgColor="#0f2548" bgColor="#ffffff" />
          </div>
          <div className="poster-scan">
            <ScanLine size={34} /> {t("p_scan")}
          </div>
          {lang === "multi" && (
            <div className="poster-multi">
              {others.map((l) => (
                <span key={l} dir={l === "ur" || l === "ar" ? "rtl" : "ltr"} lang={l}>
                  {t("p_scan", l)}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="poster-steps">
          {[
            [<ScanLine key="a" size={30} />, t("p_s1")],
            [<FileUp key="b" size={30} />, t("p_s2")],
            [<Search key="c" size={30} />, t("p_s3")],
          ].map(([icon, text], i) => (
            <div key={i} className="poster-step">
              <span className="poster-step-n">{i + 1}</span>
              {icon}
              <b>{text}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="poster-foot">
        <div className="poster-wa">
          <MessageCircle size={30} />
          <div>
            <small>{t("p_wa")}</small>
            <strong dir="ltr">{WHATSAPP_DISPLAY}</strong>
          </div>
        </div>
        <div className="poster-note">{t("footer_note")}</div>
        <div className="poster-url" dir="ltr">{link.replace(/^https?:\/\//, "").replace(/\?.*$/, "")}</div>
      </div>
    </div>
  );
}
