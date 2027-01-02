import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { KassaLogo } from "@/components/refine/KassaMark";
import { PHONE_DISPLAY, PHONE_HREF, TELEGRAM_HANDLE, TELEGRAM_HREF } from "./content";
import { Footer } from "./sections/Footer";
import "./styles/base.css";
import "./styles/closing.css";
import "./styles/legal.css";

/** The frame of /privacy and /terms: the landing page's look around plain text. */
export function LegalPage({ title, effective, children }: { title: string; effective: string; children: React.ReactNode }) {
  return (
    <div className="lp" id="top">
      <a href="#main" className="lp-skip">Asosiy mazmunga o‘tish</a>
      <header className="lp-nav lp-legal-nav">
        <div className="lp-wrap lp-nav-row">
          <Link href="/" className="lp-logo" aria-label="1kassa — bosh sahifa">
            <KassaLogo size={24} />
          </Link>
          <Link href="/" className="lp-legal-back">
            <ArrowLeft size={17} aria-hidden="true" /> Bosh sahifa
          </Link>
        </div>
      </header>
      <main id="main" className="lp-wrap">
        <article className="lp-legal">
          <h1>{title}</h1>
          <p className="lp-legal-date">Kuchga kirgan sana: {effective}</p>
          {children}
        </article>
      </main>
      <Footer />
    </div>
  );
}

export function ContactLinks() {
  return (
    <>
      <a href={PHONE_HREF}>{PHONE_DISPLAY}</a> yoki Telegram{" "}
      <a href={TELEGRAM_HREF} target="_blank" rel="noopener noreferrer">{TELEGRAM_HANDLE}</a>
    </>
  );
}
