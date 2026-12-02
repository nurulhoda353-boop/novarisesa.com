"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { Check, Copy, Download, Printer } from "lucide-react";
import { useCatalog } from "@/components/catalog";
import { Poster, WHATSAPP_DISPLAY, complaintLink } from "@/components/Poster";
import { useToast } from "@/components/ui";
import { LANGS } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

export default function QrPage() {
  const toast = useToast();
  const { sites } = useCatalog();
  const [siteCode, setSiteCode] = useState("");
  const [lang, setLang] = useState<Lang | "multi">("multi");
  const [copied, setCopied] = useState("");
  const [scale, setScale] = useState(0.62);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const site = sites.find((s) => s.code === siteCode);
  const link = complaintLink(siteCode || undefined);

  useEffect(() => {
    const fit = () => {
      const width = stageRef.current?.clientWidth ?? 640;
      setScale(Math.min(0.72, Math.max(0.3, (width - 48) / 794)));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  function copy(text: string, key: string) {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(""), 1800);
    });
  }

  function downloadPng() {
    const canvas = canvasRef.current?.querySelector("canvas");
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `complaint-qr${siteCode ? `-${siteCode}` : ""}.png`;
    a.click();
    toast.show("QR code downloaded");
  }

  function downloadSvg() {
    const svg = document.getElementById("qr-svg-source")?.outerHTML;
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `complaint-qr${siteCode ? `-${siteCode}` : ""}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  return (
    <div className="rise poster-print-root">
      <div className="page-head no-print">
        <div>
          <div className="eyebrow">Tools</div>
          <h1>QR codes &amp; posters</h1>
          <p>Print the poster for every site notice board, camp, dining hall and office. Workers scan it with their phone camera.</p>
        </div>
        <button className="btn gold lg" onClick={() => window.print()}><Printer size={18} /> Print poster (A4)</button>
      </div>

      <div className="grid no-print" style={{ gridTemplateColumns: "minmax(0, 340px) minmax(0, 1fr)", alignItems: "start", marginBottom: 18 }}>
        <div className="stack" style={{ gap: 18 }}>
          <div className="card stack">
            <h3>Choose the poster</h3>
            <label className="field">Site
              <select value={siteCode} onChange={(e) => setSiteCode(e.target.value)}>
                <option value="">All sites (general)</option>
                {sites.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </select>
              <span className="hint">A site poster opens the form with that site already chosen, so complaints are sorted automatically.</span>
            </label>
            <div className="field">Language
              <div className="pill-list">
                <button className={`btn sm ${lang === "multi" ? "primary" : ""}`} onClick={() => setLang("multi")}>All languages</button>
                {LANGS.map((l) => <button key={l.code} className={`btn sm ${lang === l.code ? "primary" : ""}`} onClick={() => setLang(l.code)}>{l.native}</button>)}
              </div>
            </div>
          </div>

          <div className="card stack">
            <h3>The QR code</h3>
            <div style={{ textAlign: "center" }}>
              <div className="qr-frame"><QRCodeSVG id="qr-svg-source" value={link} size={200} level="H" marginSize={1} fgColor="#0f2548" /></div>
            </div>
            <div style={{ position: "absolute", left: -9999 }} ref={canvasRef} aria-hidden><QRCodeCanvas value={link} size={1400} level="H" marginSize={4} fgColor="#0f2548" /></div>
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn sm" onClick={downloadPng}><Download size={14} /> PNG</button>
              <button className="btn sm" onClick={downloadSvg}><Download size={14} /> SVG</button>
            </div>
            <label className="field">Link inside the QR code
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <input readOnly value={link} onFocus={(e) => e.target.select()} />
                <button className="btn sm" onClick={() => copy(link, "link")}>{copied === "link" ? <Check size={14} /> : <Copy size={14} />}</button>
              </div>
            </label>
          </div>

          <div className="card stack sm">
            <h3>Other ways in</h3>
            <div className="row between"><span className="muted">Track a complaint</span><button className="btn sm ghost" onClick={() => copy("https://novarisesa.com/complain/track", "track")}>{copied === "track" ? <Check size={14} /> : <Copy size={14} />} Copy link</button></div>
            <div className="row between"><span className="muted">WhatsApp to management</span><b dir="ltr">{WHATSAPP_DISPLAY}</b></div>
          </div>
        </div>

        <div className="poster-stage" ref={stageRef} style={{ minHeight: 1123 * scale + 48 }}>
          <div style={{ width: 794 * scale, height: 1123 * scale }}>
            <div className="poster-scale" style={{ transform: `scale(${scale})`, width: 794, height: 1123, transformOrigin: "top left" }}>
              <Poster lang={lang} link={link} siteName={site?.name} />
            </div>
          </div>
        </div>
      </div>

      <div className="poster-stage print-only" style={{ display: "none" }}>
        <div className="poster-scale"><Poster lang={lang} link={link} siteName={site?.name} /></div>
      </div>
    </div>
  );
}
