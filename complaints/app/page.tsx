"use client";

import Link from "next/link";
import { ArrowRight, EyeOff, FilePlus2, KeyRound, LockKeyhole, MessageCircle, Search, ShieldCheck, Camera, Repeat2, Reply } from "lucide-react";
import { PublicTop } from "@/components/PublicShell";
import { useI18n } from "@/lib/i18n";

const WHATSAPP = "966545009222";

export default function Home() {
  const { t, dir } = useI18n();
  const Arrow = ArrowRight;
  return (
    <div className="pub">
      <PublicTop />
      <section className="hero">
        <div className="hero-in">
          <div>
            <span className="kicker">
              <LockKeyhole size={14} /> {t("hero_kicker")}
            </span>
            <h1>{t("hero_title")}</h1>
            <p className="lead">{t("hero_sub")}</p>
            <div className="ctas">
              <Link href="/submit" className="btn gold lg">
                <FilePlus2 size={19} /> {t("cta_submit")} <Arrow size={18} style={dir === "rtl" ? { transform: "scaleX(-1)" } : undefined} />
              </Link>
              <Link href="/track" className="btn ghost-w lg">
                <Search size={18} /> {t("cta_track")}
              </Link>
            </div>
          </div>
          <aside className="shield-card">
            <h3>{t("trust_title")}</h3>
            <ul>
              <li>
                <EyeOff size={20} /> {t("trust1")}
              </li>
              <li>
                <ShieldCheck size={20} /> {t("trust2")}
              </li>
              <li>
                <Camera size={20} /> {t("trust3")}
              </li>
              <li>
                <Repeat2 size={20} /> {t("trust4")}
              </li>
            </ul>
          </aside>
        </div>
      </section>

      <section className="pub-section">
        <h2>{t("how_title")}</h2>
        <div className="steps">
          {[
            { icon: <FilePlus2 size={24} />, title: t("how1_t"), text: t("how1_d") },
            { icon: <KeyRound size={24} />, title: t("how2_t"), text: t("how2_d") },
            { icon: <Reply size={24} />, title: t("how3_t"), text: t("how3_d") },
          ].map((step, index) => (
            <div className="step-card rise" style={{ animationDelay: `${index * 90}ms` }} key={step.title}>
              <span className="num">{index + 1}</span>
              <div className="ic">{step.icon}</div>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          ))}
        </div>

        <div className="wa-band" style={{ marginTop: 34 }}>
          <div>
            <h3>
              <MessageCircle size={22} style={{ verticalAlign: "-4px", marginInlineEnd: 8 }} />
              {t("wa_title")}
            </h3>
            <p>{t("wa_sub")}</p>
          </div>
          <a className="btn lg" style={{ background: "#fff", color: "#0e7a52", borderColor: "#fff" }} href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={18} /> {t("wa_btn")} · <span dir="ltr">054 500 9222</span>
          </a>
        </div>
      </section>

      <footer className="pub-foot">
        <p>{t("footer_note")}</p>
        <p style={{ marginTop: 6 }}>
          © NOVARISE Trading &amp; Contracting ·{" "}
          <Link href="/staff" style={{ textDecoration: "underline" }}>
            Staff sign in
          </Link>
        </p>
      </footer>
    </div>
  );
}
