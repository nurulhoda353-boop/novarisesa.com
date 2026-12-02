import { Suspense } from "react";
import { AuthGate } from "@/components/Auth";
import { Shell } from "@/components/Shell";

export const metadata = { title: "Complaint Management · NOVARISE", robots: { index: false, follow: false } };

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <Shell>
        <Suspense fallback={<div className="center-note"><span className="spinner" /></div>}>{children}</Suspense>
      </Shell>
    </AuthGate>
  );
}
