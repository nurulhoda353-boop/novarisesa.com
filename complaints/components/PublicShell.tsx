"use client";

import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { useI18n, LANGS } from "@/lib/i18n";

export function PublicTop({ solid }: { solid?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <header className={`pub-top no-print ${solid ? "solid" : ""}`}>
      <Link href="/" className="pub-brand" aria-label={t("brand")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/novarise-white.png" alt="NOVARISE" />
        <span>{t("brand")}</span>
      </Link>
      <div className="row" style={{ gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
      <Link href="/staff" className="btn sm" style={{ background: "rgba(255,255,255,0.12)", color: "#fff", borderColor: "rgba(255,255,255,0.3)" }}>
        <LayoutDashboard size={15} /> Staff dashboard
      </Link>
      <div className="langs" role="group" aria-label="Language">
        {LANGS.map((item) => (
          <button key={item.code} className={lang === item.code ? "on" : ""} onClick={() => setLang(item.code)} lang={item.code}>
            {item.native}
          </button>
        ))}
      </div>
      </div>
    </header>
  );
}
