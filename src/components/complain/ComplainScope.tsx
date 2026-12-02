"use client";

import "@fontsource/noto-sans-bengali/400.css";
import "@fontsource/noto-sans-bengali/600.css";
import "@fontsource/noto-sans-bengali/700.css";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/600.css";
import "@fontsource/noto-sans-devanagari/700.css";
import "@/styles/complain.css";
import { I18nProvider, LANGS, useI18n } from "./i18n";
import { ToastProvider } from "./toast";

function Inner({ children }: { children: React.ReactNode }) {
  const { dir, lang } = useI18n();
  // The worker's language and reading direction apply only inside this block; the rest of the
  // website keeps its own language and direction.
  return (
    <div className="cx" dir={dir} lang={lang}>
      <ToastProvider>{children}</ToastProvider>
    </div>
  );
}

/** Everything worker-facing on novarisesa.com/complain lives inside this: own language, own styles. */
export function ComplainScope({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <Inner>{children}</Inner>
    </I18nProvider>
  );
}

export function ComplainLanguages() {
  const { lang, setLang } = useI18n();
  return (
    <div className="seg" role="group" aria-label="Language" style={{ flexWrap: "wrap" }}>
      {LANGS.map((item) => (
        <button key={item.code} className={lang === item.code ? "on" : ""} onClick={() => setLang(item.code)} lang={item.code} type="button">
          {item.native}
        </button>
      ))}
    </div>
  );
}
