"use client";

import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { ComplaintForm } from "@/components/complain/ComplaintForm";
import { ComplainLanguages, ComplainScope } from "@/components/complain/ComplainScope";
import { useI18n } from "@/components/complain/i18n";

function Page() {
  const { t } = useI18n();
  return (
    <section className="pb-16" style={{ background: "var(--bg)" }}>
      {/* Only a dark strip so the site's transparent header stays readable - no hero. */}
      <div className="h-28 bg-gradient-to-b from-navy-deep to-navy" />
      <div className="mx-auto px-4" style={{ maxWidth: 620, paddingTop: 28 }}>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
          <h1 data-tr="" className="text-2xl md:text-3xl font-bold" style={{ color: "var(--ink)" }}>{t("s_title")}</h1>
          <ComplainLanguages />
        </div>
        <ComplaintForm />
      </div>
    </section>
  );
}

export function ComplainView() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <ComplainScope>
          <Page />
        </ComplainScope>
      </main>
      <Footer />
    </div>
  );
}
