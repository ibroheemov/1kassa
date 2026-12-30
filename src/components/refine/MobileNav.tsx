"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import "./mobile-nav.css";

/** Two-tone tab icons: --c1 is the body, --c2 the accent (both grey until the tab is current). */
const ICONS = {
  home: <path fill="var(--c1)" d="M10.3 2.9a2.6 2.6 0 0 1 3.4 0l6.4 5.5a3 3 0 0 1 1 2.3V19a3 3 0 0 1-3 3h-2.6v-4.5a2 2 0 0 0-2-2h-3a2 2 0 0 0-2 2V22H5.9a3 3 0 0 1-3-3v-8.3a3 3 0 0 1 1-2.3z" />,
  catalog: (
    <>
      <path fill="var(--c1)" d="M2 3.2c0-.7.5-1.2 1.2-1.2h1.5c1 0 1.8.7 2 1.6L7 5h13.2c1 0 1.8.9 1.6 1.9l-1.2 7a2.5 2.5 0 0 1-2.5 2.1H9a2.5 2.5 0 0 1-2.5-2L4.5 4.4H3.2C2.5 4.4 2 3.9 2 3.2z" />
      <rect x="12.5" y="8.5" width="5" height="2" rx="1" fill="var(--surface)" />
      <circle cx="9.5" cy="20" r="2" fill="var(--c2)" />
      <circle cx="17.5" cy="20" r="2" fill="var(--c2)" />
    </>
  ),
  sale: (
    <>
      {/* Upper half light, lower half solid, split by the scan line. */}
      <path fill="none" stroke="var(--c2)" strokeWidth="1.7" strokeLinecap="round" d="M3.2 8.7V6a2.7 2.7 0 0 1 2.7-2.7h2.6M15.5 3.3h2.6A2.7 2.7 0 0 1 20.8 6v2.7" />
      <path fill="var(--c2)" d="M6.7 9.6a3.2 3.2 0 0 1 3.2-3.2h4.2a3.2 3.2 0 0 1 3.2 3.2v.2a.7.7 0 0 1-.7.7H7.4a.7.7 0 0 1-.7-.7z" />
      <path fill="var(--c1)" d="M6.7 12.8h10.6V14a3 3 0 0 1-3 3H9.7a3 3 0 0 1-3-3z" />
      <path fill="none" stroke="var(--c1)" strokeWidth="1.7" strokeLinecap="round" d="M1.4 12.8h21.2M3.2 12.8V18a2.7 2.7 0 0 0 2.7 2.7h2.6M20.8 12.8V18a2.7 2.7 0 0 1-2.7 2.7h-2.6" />
    </>
  ),
  history: (
    <>
      <rect x="3" y="2" width="18" height="20" rx="5" fill="var(--c2)" />
      <path stroke="var(--c1)" strokeWidth="2" strokeLinecap="round" d="M8 7.5h3M8 12h8M8 16.5h8" />
    </>
  ),
  menu: (
    <>
      <rect x="2.5" y="2.5" width="8.5" height="8.5" rx="3" fill="var(--c1)" />
      <rect x="13" y="2.5" width="8.5" height="8.5" rx="3" fill="var(--c2)" />
      <rect x="2.5" y="13" width="8.5" height="8.5" rx="3" fill="var(--c1)" />
      <rect x="13" y="13" width="8.5" height="8.5" rx="3" fill="var(--c1)" />
    </>
  ),
};

/** The same two-tone style for the entries of the phone's menu, by label. */
const MENU_ICONS: Record<string, React.ReactNode> = {
  "Yangi sotuv": ICONS.sale,
  Sotuvlar: ICONS.history,
  Kassa: ICONS.home,
  Mahsulotlar: ICONS.catalog,
  Nasiya: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="5" fill="var(--c2)" />
      <path fill="var(--c1)" d="M3 9a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v1H3z" />
      <path stroke="var(--c1)" strokeWidth="2" strokeLinecap="round" d="M8 2.5V5M16 2.5V5" />
      <rect x="7" y="13" width="4" height="4" rx="1.2" fill="var(--c1)" />
    </>
  ),
  Mijozlar: (
    <>
      <path fill="var(--c2)" d="M3.5 19.5C3.5 15.9 7.3 13.5 12 13.5s8.5 2.4 8.5 6c0 1.4-1.1 2.5-2.5 2.5H6c-1.4 0-2.5-1.1-2.5-2.5z" />
      <circle cx="12" cy="7" r="5" fill="var(--c1)" />
    </>
  ),
  "Qarz daftari": (
    <>
      <rect x="4" y="2" width="16" height="20" rx="4" fill="var(--c1)" />
      <path fill="var(--c2)" d="M4 18a3 3 0 0 1 3-3h13v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" />
      <path stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" d="M8.5 7h7M8.5 11h4" />
    </>
  ),
  "Kirim/Chiqim": (
    <>
      <rect x="2" y="5" width="20" height="16" rx="5" fill="var(--c1)" />
      <path fill="var(--c2)" d="M5 5.5 15.5 2.2A2 2 0 0 1 18 4.1V5z" />
      <path fill="var(--c2)" d="M14 11h8v5h-8a2.500 2.500 0 0 1 0-5z" />
      <circle cx="15.500" cy="13.500" r="1.200" fill="var(--c1)" />
    </>
  ),
  Hisobot: (
    <>
      <rect x="3" y="11" width="5" height="11" rx="2" fill="var(--c2)" />
      <rect x="9.500" y="2" width="5" height="20" rx="2" fill="var(--c1)" />
      <rect x="16" y="7" width="5" height="15" rx="2" fill="var(--c2)" />
    </>
  ),
  Xodimlar: (
    <>
      <circle cx="17" cy="8" r="3.500" fill="var(--c2)" />
      <path fill="var(--c2)" d="M13 14h4c3 0 5.500 1.800 5.500 4.500a2 2 0 0 1-2 2H15z" />
      <circle cx="9" cy="7" r="4.500" fill="var(--c1)" />
      <path fill="var(--c1)" d="M1.500 19c0-3.400 3.400-5.500 7.500-5.500s7.500 2.100 7.500 5.500a2.500 2.500 0 0 1-2.500 2.500H4A2.500 2.500 0 0 1 1.500 19z" />
    </>
  ),
  Sotuvchilar: (
    <>
      <path fill="none" stroke="var(--c2)" strokeWidth="2.200" d="M6.500 5H4a1 1 0 0 0-1 1c0 3 2 5 5 5M17.500 5H20a1 1 0 0 1 1 1c0 3-2 5-5 5" />
      <path fill="var(--c1)" d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5a6 6 0 0 1-12 0z" />
      <path fill="var(--c1)" d="M10.500 14h3v5h-3z" />
      <rect x="6.500" y="18.500" width="11" height="3.500" rx="1.700" fill="var(--c2)" />
    </>
  ),
  Filiallar: (
    <>
      <path fill="var(--c2)" d="M4 9h16v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" />
      <path fill="var(--c1)" d="M4.800 3.400A2 2 0 0 1 6.600 2h10.800a2 2 0 0 1 1.800 1.400L21.800 9c.3 1.700-1 3-2.600 3-1.100 0-2.100-.7-2.400-1.600-.4.9-1.300 1.600-2.400 1.600S12.300 11.300 12 10.400c-.3.9-1.300 1.600-2.400 1.600s-2-.7-2.400-1.600C6.900 11.300 5.900 12 4.800 12c-1.600 0-2.900-1.300-2.6-3z" />
      <path fill="var(--c1)" d="M9.500 17a2.500 2.500 0 0 1 5 0v5h-5z" />
    </>
  ),
  Sozlamalar: (
    <>
      <path fill="var(--c1)" d="M10 2h4l.6 2.8 1.6.9 2.7-.9 2 3.500-2.100 1.900v1.800l2.100 1.900-2 3.500-2.700-.9-1.600.9L14 22h-4l-.6-2.600-1.600-.9-2.700.9-2-3.500L5.200 14v-1.800L3.100 8.300l2-3.500 2.700.9 1.600-.9z" />
      <circle cx="12" cy="12" r="3.500" fill="var(--surface)" />
      <circle cx="12" cy="12" r="1.800" fill="var(--c2)" />
    </>
  ),
  "Yetkazib beruvchilar": (
    <>
      <rect x="1.500" y="4" width="13" height="13" rx="3" fill="var(--c1)" />
      <path fill="var(--c2)" d="M15.500 8H19a2 2 0 0 1 1.700 1l1.500 2.500c.2.3.3.7.3 1V15a2 2 0 0 1-2 2h-5z" />
      <circle cx="7" cy="18.500" r="2.500" fill="var(--c2)" stroke="var(--surface)" strokeWidth="1.200" />
      <circle cx="17.500" cy="18.500" r="2.500" fill="var(--c1)" stroke="var(--surface)" strokeWidth="1.200" />
    </>
  ),
  Ombor: (
    <>
      <path fill="var(--c2)" d="M3 8h18v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" />
      <path fill="var(--c1)" d="m12 2 9.400 4.200a1 1 0 0 1 .6.9V9H2V7.100a1 1 0 0 1 .6-.9z" />
      <rect x="7" y="12" width="10" height="10" rx="1.500" fill="var(--c1)" />
      <path stroke="var(--surface)" strokeWidth="1.500" d="M7 16.500h10" />
    </>
  ),
  Moliya: (
    <>
      <circle cx="9" cy="9" r="7" fill="var(--c1)" />
      <circle cx="15.500" cy="15.500" r="6.500" fill="var(--c2)" stroke="var(--surface)" strokeWidth="1.500" />
    </>
  ),
  // Section sub-pages.
  Inventarizatsiya: (
    <>
      <rect x="4" y="4" width="16" height="18" rx="4" fill="var(--c2)" />
      <rect x="8" y="2" width="8" height="5" rx="2" fill="var(--c1)" />
      <path fill="none" stroke="var(--c1)" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" d="m8.5 14 2.5 2.5 4.5-5" />
    </>
  ),
  Buyurtmalar: (
    <>
      <rect x="4" y="4" width="16" height="18" rx="4" fill="var(--c2)" />
      <rect x="8" y="2" width="8" height="5" rx="2" fill="var(--c1)" />
      <path fill="none" stroke="var(--c1)" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" d="M8.500 11.500h7M8.500 16h5" />
    </>
  ),
  "O‘tkazmalar": (
    <>
      <path fill="var(--c1)" d="M15 2.500 22 8l-7 5.500v-3.500H4a2 2 0 0 1 0-4h11z" />
      <path fill="var(--c2)" d="M9 10.500 2 16l7 5.500V18h11a2 2 0 0 0 0-4H9z" />
    </>
  ),
  "Qayta baholash": (
    <>
      <circle cx="12" cy="12" r="10" fill="var(--c1)" />
      <path fill="none" stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" d="M15 9c-.5-1.200-1.600-1.800-3-1.800-1.700 0-3 .9-3 2.300 0 3.200 6 1.600 6 4.900 0 1.500-1.300 2.400-3 2.400-1.500 0-2.700-.7-3.200-2M12 5.500v13" />
    </>
  ),
  "Hisobdan chiqarish": (
    <>
      <rect x="2" y="3" width="17" height="17" rx="4" fill="var(--c2)" />
      <path fill="var(--c1)" d="M2 7a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4v1.500H2z" />
      <circle cx="17" cy="17" r="5.500" fill="var(--c1)" stroke="var(--surface)" strokeWidth="1.500" />
      <path stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" d="M14.500 17h5" />
    </>
  ),
  Kategoriyalar: (
    <>
      <path fill="var(--c1)" d="M2 5a3 3 0 0 1 3-3h6.200a3 3 0 0 1 2.100.9l7.800 7.800a3 3 0 0 1 0 4.200l-6.200 6.200a3 3 0 0 1-4.200 0L2.900 13.300A3 3 0 0 1 2 11.200z" />
      <circle cx="7.500" cy="7.500" r="2" fill="var(--surface)" />
    </>
  ),
  "Barcha mijozlar": (
    <>
      <circle cx="17" cy="8" r="3.500" fill="var(--c2)" />
      <path fill="var(--c2)" d="M13 14h4c3 0 5.500 1.800 5.500 4.500a2 2 0 0 1-2 2H15z" />
      <circle cx="9" cy="7" r="4.500" fill="var(--c1)" />
      <path fill="var(--c1)" d="M1.500 19c0-3.400 3.400-5.500 7.500-5.500s7.500 2.100 7.500 5.500a2.500 2.500 0 0 1-2.500 2.500H4A2.500 2.500 0 0 1 1.500 19z" />
    </>
  ),
  "Guruhlar va teglar": (
    <>
      <path fill="var(--c2)" d="M8 2h5.200a3 3 0 0 1 2.100.9l5.800 5.800a3 3 0 0 1 0 4.200l-2 2z" />
      <path fill="var(--c1)" d="M2 8a3 3 0 0 1 3-3h4.200a3 3 0 0 1 2.100.9l5.800 5.800a3 3 0 0 1 0 4.200l-4.200 4.200a3 3 0 0 1-4.200 0l-5.8-5.800a3 3 0 0 1-.9-2.100z" />
      <circle cx="6.800" cy="9.800" r="1.700" fill="var(--surface)" />
    </>
  ),
  "Sodiqlik dasturi": (
    <>
      <rect x="3" y="11" width="18" height="11" rx="3" fill="var(--c2)" />
      <rect x="2" y="7" width="20" height="5" rx="2" fill="var(--c1)" />
      <path fill="var(--c1)" d="M10.500 7h3v15h-3z" />
      <path fill="none" stroke="var(--c1)" strokeWidth="2.200" d="M12 7C9 7 6.500 6 6.500 4.200S10 2 12 7c2-5 5.500-4.600 5.500-2.800S15 7 12 7z" />
    </>
  ),
  Xaqdorlar: (
    <>
      <rect x="2" y="7" width="15" height="15" rx="4" fill="var(--c2)" />
      <circle cx="16.500" cy="7.500" r="6" fill="var(--c1)" />
      <path stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" d="M16.500 5v5M14 7.500h5" />
    </>
  ),
  "Uchinchi tomon to‘lovlari": (
    <>
      <circle cx="12" cy="12" r="10" fill="var(--c2)" />
      <path fill="none" stroke="var(--c1)" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" d="M12 6.500V12l4 2.500" />
    </>
  ),
};

/** Shown only on the phone, where it takes the place of the sidebar's line icon. */
export function MenuIcon({ label }: { label: string }) {
  const icon = MENU_ICONS[label];
  if (!icon) return null;
  return (
    <svg className="m-ic" viewBox="0 0 24 24" aria-hidden="true">
      {icon}
    </svg>
  );
}

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/** The phone's bottom tab bar on every /admin page. "Menu" opens the sidebar as a full screen above it. */
export function MobileNav({
  kassaOnly,
  labels,
  menuOpen,
  onMenu,
}: {
  /** Employee logins have only the Yangi sotuv page. */
  kassaOnly: boolean;
  /** The person's own names for menu items, by address. */
  labels?: Record<string, string>;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const tabs: { href: string; label: string; icon: keyof typeof ICONS; on: boolean }[] = [
    { href: "/admin", label: "Yangi sotuv", icon: "sale", on: pathname === "/admin" },
    { href: "/admin/kassa", label: "Kassa", icon: "home", on: pathname.startsWith("/admin/kassa") },
    // Exact: the other Ombor pages live under this address too.
    { href: "/admin/ombor", label: "Mahsulotlar", icon: "catalog", on: pathname === "/admin/ombor" },
    { href: "/admin/sotuvlar", label: "Sotuvlar", icon: "history", on: pathname.startsWith("/admin/sotuvlar") },
  ];
  // A page without a tab of its own was reached through the menu.
  const inMenu = menuOpen || !tabs.some((tab) => tab.on);
  const current = (on: boolean) => (on ? ("page" as const) : undefined);
  return (
    <nav className="m-nav" aria-label="Pastki menyu">
      {tabs
        .filter((tab) => !kassaOnly || tab.href === "/admin")
        .map((tab) => (
          <Link key={tab.href} href={tab.href} aria-current={current(!menuOpen && tab.on)} onClick={() => onMenu(false)}>
            <Icon name={tab.icon} />
            <span className="m-nav-label">{labels?.[tab.href] ?? tab.label}</span>
          </Link>
        ))}
      <button type="button" aria-current={current(inMenu)} aria-expanded={menuOpen} onClick={() => onMenu(!menuOpen)}>
        <Icon name="menu" />
        <span>Menu</span>
      </button>
    </nav>
  );
}
