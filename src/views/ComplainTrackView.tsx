"use client";

import { Search } from "lucide-react";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { TrackComplaint } from "@/components/complain/TrackComplaint";
import { ComplainLanguages, ComplainScope } from "@/components/complain/ComplainScope";

export function ComplainTrackView() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="pt-32 pb-20">
        <div className="container-wide" style={{ maxWidth: 860 }}>
          <ComplainScope>
            <div className="flex justify-end mb-6">
              <ComplainLanguages />
            </div>
            <TrackComplaint />
          </ComplainScope>
        </div>
      </main>
      <Footer />
    </div>
  );
}
