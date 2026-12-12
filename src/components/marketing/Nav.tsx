"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, Phone, X } from "lucide-react";
import { KassaLogo } from "@/components/refine/KassaMark";
import { DEMO_HREF, NAV_LINKS, PHONE_DISPLAY, PHONE_HREF } from "./content";

export function Nav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="lp-nav" data-scrolled={scrolled || open}>
      <div className="lp-wrap lp-nav-row">
        <a href="#top" className="lp-logo" aria-label="1kassa — bosh sahifa">
          <KassaLogo size={24} />
        </a>
        <nav className="lp-nav-links" aria-label="Bo‘limlar">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="lp-nav-actions">
          <a href={PHONE_HREF} className="lp-nav-square" aria-label={`Qo‘ng‘iroq qilish: ${PHONE_DISPLAY}`}>
            <Phone size={17} aria-hidden="true" />
          </a>
          <Link href="/login" className="lp-nav-login">
            Kirish
          </Link>
          <a href={DEMO_HREF} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn-ink lp-btn-sm">
            Bepul sinab ko‘rish
          </a>
          <button
            type="button"
            className="lp-burger"
            aria-expanded={open}
            aria-controls="lp-menu"
            aria-label={open ? "Menyuni yopish" : "Menyuni ochish"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="lp-menu" className="lp-menu" aria-label="Mobil menyu">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)}>
              {link.label}
            </a>
          ))}
          <Link href="/login">Hisobga kirish</Link>
          <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
        </nav>
      )}
    </header>
  );
}
