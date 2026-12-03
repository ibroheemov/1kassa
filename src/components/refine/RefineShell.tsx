"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  DollarSign,
  Gift,
  HandCoins,
  History,
  LogOut,
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  Package,
  Settings,
  ShoppingCart,
  Tags,
  Truck,
  Store,
  UserCog,
  UserRound,
  Users,
  UsersRound,
  Receipt,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { KassaMark, KassaWordmark } from "./KassaMark";
import { BranchSwitcher, type SwitcherBranch } from "./BranchSwitcher";
import type { Features, FeatureKey } from "@/lib/features";
import "./refine-tokens.css";
import "./refine-ui.css";
import "./refine-shell.css";

type SubEntry = { href: string; label: string; icon: LucideIcon; feature?: FeatureKey };
type NavEntry = { href: string; label: string; icon: LucideIcon; migrated: boolean; sub?: SubEntry[] };

const OMBOR = "/admin/yangi-dizayn/ombor";
const MIJOZLAR = "/admin/yangi-dizayn/mijozlar";
const FILIALLAR = "/admin/yangi-dizayn/filiallar";
const MOLIYA = "/admin/yangi-dizayn/moliya";

// `migrated` entries exist in the New design; the others still open the Old design page.
const navEntries: NavEntry[] = [
  { href: "/admin/yangi-dizayn", label: "Kassa", icon: ShoppingCart, migrated: true },
  { href: "/admin/yangi-dizayn/sotuvlar", label: "Sotuvlar", icon: Receipt, migrated: true },
  {
    href: OMBOR,
    label: "Ombor",
    icon: Package,
    migrated: true,
    sub: [
      { href: OMBOR, label: "Mahsulotlar", icon: Package },
      { href: `${OMBOR}/inventarizatsiya`, label: "Inventarizatsiya", icon: ClipboardCheck },
      { href: `${OMBOR}/buyurtmalar`, label: "Buyurtmalar", icon: ClipboardList },
      { href: `${OMBOR}/otkazmalar`, label: "O‘tkazmalar", icon: ArrowLeftRight },
      { href: `${OMBOR}/qayta-baholash`, label: "Qayta baholash", icon: DollarSign },
      { href: `${OMBOR}/kategoriyalar`, label: "Kategoriyalar", icon: Tags },
    ],
  },
  { href: "/admin/yangi-dizayn/yetkazib-beruvchilar", label: "Yetkazib beruvchilar", icon: Truck, migrated: true },
  {
    href: MIJOZLAR,
    label: "Mijozlar",
    icon: UserRound,
    migrated: true,
    sub: [
      { href: MIJOZLAR, label: "Barcha mijozlar", icon: Users },
      { href: `${MIJOZLAR}/guruhlar`, label: "Guruhlar va teglar", icon: Tags, feature: "customerGroups" },
      { href: `${MIJOZLAR}/sodiqlik`, label: "Sodiqlik dasturi", icon: Gift, feature: "loyalty" },
      { href: `${MIJOZLAR}/qarzlar`, label: "Mijozlar qarzlari", icon: HandCoins },
      { href: `${MIJOZLAR}/buyurtmalar`, label: "Buyurtmalar", icon: UsersRound },
    ],
  },
  { href: "/admin/yangi-dizayn/qarz-daftari", label: "Qarz daftari", icon: BookOpen, migrated: true },
  {
    href: MOLIYA,
    label: "Moliya",
    icon: Wallet,
    migrated: true,
    sub: [
      { href: MOLIYA, label: "Kassa", icon: Wallet },
      { href: `${MOLIYA}/kirim-chiqim`, label: "Kirim va chiqim", icon: ArrowLeftRight },
      // Hisobot, Sotuvchilar, Xaqdorlar and Ishonch/Yuksalish are still on the Old design Moliya page.
      { href: "/admin/moliya", label: "Boshqa bo‘limlar (eski)", icon: History },
    ],
  },
  { href: "/admin/yangi-dizayn/xodimlar", label: "Xodimlar", icon: UserCog, migrated: true },
  {
    href: FILIALLAR,
    label: "Filiallar",
    icon: Store,
    migrated: true,
    sub: [
      { href: FILIALLAR, label: "Filiallar ro‘yxati", icon: Store },
      { href: `${FILIALLAR}/hisobot`, label: "Filiallar hisoboti", icon: BarChart3 },
    ],
  },
  { href: "/admin/yangi-dizayn/sozlamalar", label: "Sozlamalar", icon: Settings, migrated: true },
];

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

export function RefineShell({
  kassaOnly = false,
  storeName,
  userName,
  features,
  branchSwitcher,
  oldDesignLink = true,
  children,
}: {
  storeName: string;
  userName: string;
  /** Employee logins: only the Kassa page is open to them (src/proxy.ts). */
  kassaOnly?: boolean;
  /** Set only for admins of a store with several branches (and once branch data is separated). */
  branchSwitcher?: { branches: SwitcherBranch[]; activeId: string | null };
  /** False for stores with several branches: their Old design pages redirect here (see lib/oldDesign.ts). */
  oldDesignLink?: boolean;
  /** Optional features the store has switched on; hidden ones drop out of the sub-menus. */
  features: Features;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);

  // Same preference the Old design uses (`savdo_theme` + `data-theme` on <html>), so both designs stay in sync.
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem("savdo_theme");
    const initial = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    setDark(initial);
    document.documentElement.setAttribute("data-theme", initial ? "dark" : "light");
  }, []);
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
    localStorage.setItem("savdo_theme", next ? "dark" : "light");
  }

  // Kassa is a full-bleed work area: no page padding and no shell top bar, so it fills the whole content column.
  const bleed = pathname === "/admin/yangi-dizayn";

  const entries = kassaOnly
    ? navEntries.filter((entry) => entry.href === "/admin/yangi-dizayn").map((entry) => ({ ...entry, sub: undefined }))
    : navEntries;

  const current = navEntries.find((entry) => entry.migrated && entry.href !== "/admin/yangi-dizayn" && pathname.startsWith(entry.href));
  const visibleSub = current?.sub?.filter((item) => !item.feature || features[item.feature]);
  const currentSub = visibleSub
    ?.slice()
    .reverse()
    .find((item) => (item.href === current?.href ? pathname === item.href : pathname.startsWith(item.href)));

  // A section with subpages swaps the nav for its own panel (back chevron + subpages) while one of its
  // pages is open. "Back" shows the main nav again without leaving the page, until the route changes.
  const [backedOutAt, setBackedOutAt] = useState<string | null>(null);
  const subPanel = current?.sub && backedOutAt !== pathname ? current : null;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className={`refine-ds rf-root${dark ? " theme-dark" : ""}`}>
      <div className={`shell rf-shell${bleed ? " is-bleed" : ""}`}>
        <aside className={`sb${collapsed ? " is-collapsed" : ""}`} aria-label="Asosiy navigatsiya">
          <div className="sb-brand">
            <span className="brand-mark">
              <KassaMark size={44} />
            </span>
            <span className="hide-c rf-brand-word">
              <KassaWordmark size={44} />
            </span>
            <button
              type="button"
              className="sb-toggle"
              aria-label={collapsed ? "Yon panelni ochish" : "Yon panelni yig‘ish"}
              onClick={() => setCollapsed((value) => !value)}
            >
              {collapsed ? <PanelLeftOpen className="ic" size={18} /> : <PanelLeftClose className="ic" size={18} />}
            </button>
          </div>

          <nav className="sb-nav">
            {subPanel ? (
              <div className="sb-group rf-subnav" key={subPanel.href}>
                <button
                  type="button"
                  className="rf-subnav-back"
                  onClick={() => setBackedOutAt(pathname)}
                  title="Asosiy menyuga qaytish"
                  aria-label={`${subPanel.label}: asosiy menyuga qaytish`}
                >
                  <ChevronLeft className="ic rf-subnav-chev" size={18} />
                  <subPanel.icon className="ic rf-subnav-ic" size={20} />
                  <span className="hide-c">{subPanel.label}</span>
                </button>
                {visibleSub!.map((item) => {
                  const active = item.href === currentSub?.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`sb-item rf-subnav-item${active ? " is-active" : ""}`}
                      title={item.label}
                      aria-current={active ? "page" : undefined}
                    >
                      <item.icon className="ic rf-show-c" size={20} />
                      <span className="hide-c">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <>
                <div className="sb-group">
                  <span className="sb-label">Yangi dizayn</span>
                  {entries
                    .filter((entry) => entry.migrated)
                    .map((entry) => {
                      const Icon = entry.icon;
                      const active =
                        entry.href === "/admin/yangi-dizayn" ? pathname === entry.href : pathname.startsWith(entry.href);
                      return (
                        <Link
                          key={entry.href}
                          href={entry.href}
                          className={`sb-item${active ? " is-active" : ""}`}
                          title={entry.label}
                          aria-current={active ? "page" : undefined}
                          onClick={entry.sub ? () => setBackedOutAt(null) : undefined}
                        >
                          <Icon className="ic" size={20} />
                          <span className="hide-c">{entry.label}</span>
                          {entry.sub && (
                            <span className="end hide-c">
                              <ChevronRight className="ic rf-sb-chev" size={18} />
                            </span>
                          )}
                        </Link>
                      );
                    })}
                </div>
                {entries.some((entry) => !entry.migrated) && (
                  <div className="sb-group">
                    <span className="sb-label">Hozircha eski dizaynda</span>
                    {entries
                      .filter((entry) => !entry.migrated)
                      .map((entry) => {
                        const Icon = entry.icon;
                        return (
                          <Link key={entry.href} href={entry.href} className="sb-item" title={`${entry.label} (eski dizayn)`}>
                            <Icon className="ic" size={20} />
                            <span className="hide-c">{entry.label}</span>
                          </Link>
                        );
                      })}
                  </div>
                )}
                {kassaOnly && (
                  <div className="sb-group">
                    <Link href="/admin" className="sb-item" title="Davomat (eski kassa)">
                      <History className="ic" size={20} />
                      <span className="hide-c">Davomat (eski kassa)</span>
                    </Link>
                  </div>
                )}
              </>
            )}
          </nav>

          <div className="sb-foot">
            {branchSwitcher && <BranchSwitcher branches={branchSwitcher.branches} activeId={branchSwitcher.activeId} />}
            {oldDesignLink && !kassaOnly && (
              <div className="sb-card hide-c">
                <b>Bosqichma-bosqich o‘tish</b>
                Barcha bo‘limlar yangi dizaynda. Moliyaning Hisobot, Sotuvchilar, Xaqdorlar va uchinchi tomon to‘lovlari hozircha eski dizaynda ochiladi.
                <Link href="/admin" className="rf-old-link">
                  Eski dizaynga o‘tish
                  <ChevronRight className="ic" size={14} />
                </Link>
              </div>
            )}
            <button
              type="button"
              className="sb-item"
              onClick={toggleTheme}
              title={dark ? "Yorug‘ rejim" : "Qorong‘i rejim"}
              aria-label="Mavzuni almashtirish"
            >
              {dark ? <Sun className="ic" size={20} /> : <Moon className="ic" size={20} />}
              <span className="hide-c">{dark ? "Yorug‘ rejim" : "Qorong‘i rejim"}</span>
            </button>
            <button type="button" className="sb-item" onClick={logout} title="Chiqish" aria-label="Chiqish">
              <LogOut className="ic" size={20} />
              <span className="hide-c">Chiqish</span>
            </button>
            <div className="sb-user" title={`${userName} · ${storeName}`}>
              <span className="av av-sm av-1">{initials(userName)}</span>
              <span className="hide-c" style={{ minWidth: 0 }}>
                <b className="rf-ellipsis">{userName}</b>
                <small className="rf-ellipsis">{storeName}</small>
              </span>
            </div>
          </div>
        </aside>

        <div className="main">
          <main className="content">{children}</main>
        </div>
      </div>
    </div>
  );
}
