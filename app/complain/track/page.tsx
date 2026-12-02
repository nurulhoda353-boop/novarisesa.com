import type { Metadata } from "next";
import { ComplainTrackView } from "@/views/ComplainTrackView";

export const metadata: Metadata = {
  title: "Track your complaint — NOVARISE",
  description: "Follow a worker complaint with your private tracking code.",
  alternates: { canonical: "/complain/track" },
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ComplainTrackView />;
}
