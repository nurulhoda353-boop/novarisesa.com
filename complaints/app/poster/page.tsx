"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Poster, complaintLink } from "@/components/Poster";
import { I18nProvider } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

/** Bare A4 poster (no navigation) so it can be printed or saved straight to PDF:
 *  /poster?lang=bn&site=madina . Used to produce the printable files. */
function Sheet() {
  const params = useSearchParams();
  const lang = (params.get("lang") ?? "multi") as Lang | "multi";
  const site = params.get("site") ?? "";
  const name = params.get("name") ?? undefined;
  return (
    <div style={{ background: "#fff", width: 794, height: 1123 }}>
      <style>{`@page { size: 794px 1123px; margin: 0 } body { background: #fff !important; }`}</style>
      <Poster lang={lang} link={complaintLink(site || undefined)} siteName={name} />
    </div>
  );
}

export default function PosterPage() {
  return (
    <I18nProvider>
      <Suspense fallback={null}>
        <Sheet />
      </Suspense>
    </I18nProvider>
  );
}
