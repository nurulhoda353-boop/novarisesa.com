"use client";

import { MessageSquareWarning, Search } from "lucide-react";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { PageHero } from "@/components/site/PageHero";
import { ComplaintWizard } from "@/components/complain/ComplaintWizard";
import { ComplainSide, ComplainSteps } from "@/components/complain/ComplainSide";
import { ComplainLanguages, ComplainScope } from "@/components/complain/ComplainScope";
import { useI18n } from "@/components/complain/i18n";

function FormSection() {
  const { t } = useI18n();
  return (
    <section className="py-14 lg:py-20 bg-background">
      <div className="container-wide">
        <div className="flex items-center justify-between gap-4 flex-wrap mb-8">
          <h2 className="text-2xl md:text-3xl font-bold" style={{ color: "var(--ink)" }}>{t("form_title")}</h2>
          <ComplainLanguages />
        </div>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
          <ComplaintWizard />
          <ComplainSide />
        </div>
      </div>
    </section>
  );
}

function HowSection() {
  const { t } = useI18n();
  return (
    <section className="py-14 lg:py-20 section-bright">
      <div className="container-wide">
        <h2 className="text-2xl md:text-3xl font-bold text-center mb-10" style={{ color: "var(--ink)" }}>{t("how_title")}</h2>
        <ComplainSteps />
        <p className="text-center mt-10 text-sm" style={{ color: "var(--muted)" }}>{t("footer_note")}</p>
      </div>
    </section>
  );
}

export function ComplainView() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <PageHero
          num="06"
          eyebrow="Worker voice"
          icon={MessageSquareWarning}
          heroImage="/assets/hse-safety.jpg"
          title="Worker Complaint Portal"
          description="Your voice matters. Tell management directly about food, salary, accommodation, transport, safety or how you are treated. Every complaint is followed until it is solved, and you can stay anonymous."
          crumbs={[{ label: "Complaints" }]}
          ctas={[{ label: "Track my complaint", to: "/complain/track", variant: "ghost", icon: Search }]}
        />
        <ComplainScope>
          <FormSection />
          <HowSection />
        </ComplainScope>
      </main>
      <Footer />
    </div>
  );
}
