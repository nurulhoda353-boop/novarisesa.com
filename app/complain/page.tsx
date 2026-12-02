import type { Metadata } from "next";
import { ComplainView } from "@/views/ComplainView";

export const metadata: Metadata = {
  title: "Worker Complaint Portal — NOVARISE Trading & Contracting",
  description:
    "A confidential, direct line from every NOVARISE worker to management. Submit a complaint in English, Bangla, Hindi, Urdu or Arabic and follow it with a private tracking code.",
  alternates: { canonical: "/complain" },
  openGraph: { url: "/complain", title: "NOVARISE Worker Complaint Portal", images: ["/og-image.jpg"] },
};

export default function Page() {
  return <ComplainView />;
}
