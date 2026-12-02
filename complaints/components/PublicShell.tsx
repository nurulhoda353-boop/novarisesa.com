"use client";

import Link from "next/link";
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
      <div className="langs" role="group" aria-label="Language">
        {LANGS.map((item) => (
          <button key={item.code} className={lang === item.code ? "on" : ""} onClick={() => setLang(item.code)} lang={item.code}>
            {item.native}
          </button>
        ))}
      </div>
    </header>
  );
}
