"use client";

import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { TrackComplaint } from "@/components/complain/TrackComplaint";
import { ComplainLanguages, ComplainScope } from "@/components/complain/ComplainScope";

export function ComplainTrackView() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <div className="h-28 bg-gradient-to-b from-navy-deep to-navy" />
        <div className="mx-auto px-4 pt-8 pb-20" style={{ maxWidth: 680 }}>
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
