import Link from "next/link";
import { BUSINESS_ADDRESS, DEMO_HREF, NAV_LINKS, PHONE_DISPLAY, PHONE_HREF, TAX_ID, TELEGRAM_HANDLE, TRIAL_DAYS } from "../content";

export function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer-grid">
        <div className="lp-footer-cta">
          <em>Bepul sinov</em>
          <p>1kassani {TRIAL_DAYS} kun bepul sinab ko‘ring. Ulashda yordam beramiz.</p>
          <a href={DEMO_HREF} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn-ink">
            Telegramda yozish
          </a>
        </div>
        <nav aria-label="Bo‘limlar">
          <em>Bo‘limlar</em>
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={`/${l.href}`}>{l.label}</a>
          ))}
        </nav>
        <nav aria-label="Aloqa">
          <em>Aloqa</em>
          <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
          <a href={DEMO_HREF} target="_blank" rel="noopener noreferrer">{TELEGRAM_HANDLE}</a>
          <Link href="/login">Hisobga kirish</Link>
        </nav>
      </div>
      <div className="lp-wrap">
        <div className="lp-footer-legal">
          <p>
            <span>© {new Date().getFullYear()} 1kassa</span>
            <span>STIR: {TAX_ID}</span>
            <span>{BUSINESS_ADDRESS}</span>
          </p>
          <p>
            <Link href="/privacy">Maxfiylik siyosati</Link>
            <Link href="/terms">Foydalanish shartlari</Link>
          </p>
        </div>
      </div>
      <div className="lp-wordmark" aria-hidden="true">1kassa</div>
    </footer>
  );
}
