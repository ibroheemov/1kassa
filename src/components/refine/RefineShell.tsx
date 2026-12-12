"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  CalendarClock,
  Clock,
  Coins,
  FileBarChart,
  PackagePlus,
  BookOpen,
  Landmark,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  DollarSign,
  PackageMinus,
  Gift,
  LogOut,
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  Package,
  Settings,
  ScanLine,
  Tags,
  Trophy,
  Truck,
  Store,
  UserCog,
  UserRound,
  Users,
  UsersRound,
  Receipt,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { KassaMark, KassaWordmark } from "./KassaMark";
import { BranchSwitcher, type SwitcherBranch } from "./BranchSwitcher";
import { MyAttendance, type MyAttendanceData } from "./MyAttendance";
import { SidebarSubscription, type SidebarSubscriptionData } from "./SidebarSubscription";
import { BillingLockProvider, type BillingLock } from "./billingLock";
import { MenuIcon, MobileNav } from "./MobileNav";
import { DeliveryToasts, ShellAlertItems, useShellAlerts } from "./ShellAlerts";
import type { Features, FeatureKey } from "@/lib/features";
import { setDarkTheme, useDarkTheme } from "@/lib/theme";
import "./refine-tokens.css";
import "./refine-ui.css";
import "./refine-shell.css";
import "./mobile-pages.css";

const NO_LOCK: BillingLock = { readOnly: false, isOwner: false };

type SubEntry = { href: string; label: string; icon: LucideIcon; feature?: FeatureKey };
type NavGroup = "Savdo" | "Ombor" | "Boshqaruv";
type NavEntry = {
  href: string;
  label: string;
  icon: LucideIcon;
  group: NavGroup;
  sub?: SubEntry[];
  feature?: FeatureKey;
  /** Active only on exactly `href` (its address is a prefix of another section's pages). */
  exact?: boolean;
  /**
   * A sub-menu with no page of its own (Ombor, Moliya): it is active on its sub-items' pages and opens the first
   * one. With a single visible sub-item it becomes a plain link to that page; with none it is hidden.
   */
  hub?: boolean;
};

/** Whether `pathname` belongs to a sidebar entry. */
function entryMatches(entry: NavEntry, pathname: string) {
  if (entry.href === "/admin" || entry.exact) return pathname === entry.href;
  if (entry.hub && entry.sub) return entry.sub.some((item) => pathname.startsWith(item.href));
  return pathname.startsWith(entry.href);
}

// Sidebar sections, in display order. A heading shows only when at least one of its items is visible.
const navGroups: NavGroup[] = ["Savdo", "Boshqaruv", "Ombor"];

const OMBOR = "/admin/ombor";
const MIJOZLAR = "/admin/mijozlar";
const FILIALLAR = "/admin/filiallar";
const MOLIYA = "/admin/moliya";

const navEntries: NavEntry[] = [
  { href: "/admin", label: "Yangi sotuv", icon: ScanLine, group: "Savdo" },
  { href: "/admin/sotuvlar", label: "Sotuvlar", icon: Receipt, group: "Savdo" },
  { href: "/admin/kassa", label: "Kassa", icon: Landmark, group: "Savdo" },
  { href: "/admin/nasiya", label: "Nasiya", icon: CalendarClock, group: "Savdo" },
  {
    href: MIJOZLAR,
    label: "Mijozlar",
    icon: UserRound,
    group: "Savdo",
    sub: [
      { href: MIJOZLAR, label: "Barcha mijozlar", icon: Users },
      { href: `${MIJOZLAR}/guruhlar`, label: "Guruhlar va teglar", icon: Tags, feature: "customerGroups" },
      { href: `${MIJOZLAR}/sodiqlik`, label: "Sodiqlik dasturi", icon: Gift, feature: "loyalty" },
      { href: `${MIJOZLAR}/buyurtmalar`, label: "Buyurtmalar", icon: UsersRound, feature: "customerOrders" },
    ],
  },
  { href: "/admin/qarz-daftari", label: "Qarz daftari", icon: BookOpen, group: "Savdo", feature: "debtBook" },
  // Mahsulotlar is its own item; its page (/admin/ombor) is the root of the Ombor pages, so it matches exactly.
  { href: OMBOR, label: "Mahsulotlar", icon: Package, group: "Ombor", exact: true },
  { href: "/admin/yetkazib-beruvchilar", label: "Yetkazib beruvchilar", icon: Truck, group: "Ombor" },
  {
    href: `${OMBOR}/inventarizatsiya`,
    hub: true,
    label: "Ombor",
    icon: Warehouse,
    group: "Ombor",
    sub: [
      { href: `${OMBOR}/inventarizatsiya`, label: "Inventarizatsiya", icon: ClipboardCheck },
      { href: `${OMBOR}/buyurtmalar`, label: "Buyurtmalar", icon: ClipboardList },
      { href: `${OMBOR}/otkazmalar`, label: "O‘tkazmalar", icon: ArrowLeftRight },
      { href: `${OMBOR}/qayta-baholash`, label: "Qayta baholash", icon: DollarSign },
      { href: `${OMBOR}/hisobdan-chiqarish`, label: "Hisobdan chiqarish", icon: PackageMinus },
      { href: `${OMBOR}/kategoriyalar`, label: "Kategoriyalar", icon: Tags },
    ],
  },
  // Kirim/Chiqim (/admin/moliya, the root of the Moliya pages) and Hisobot are their own items; the rest of
  // Moliya stays a sub-menu.
  { href: MOLIYA, label: "Kirim/Chiqim", icon: Wallet, group: "Boshqaruv", exact: true },
  { href: `${MOLIYA}/hisobot`, label: "Hisobot", icon: FileBarChart, group: "Boshqaruv" },
  {
    href: `${MOLIYA}/xaqdorlar`,
    hub: true,
    label: "Moliya",
    icon: Coins,
    group: "Boshqaruv",
    sub: [
      { href: `${MOLIYA}/xaqdorlar`, label: "Xaqdorlar", icon: PackagePlus, feature: "xaqdorlar" },
      { href: `${MOLIYA}/uchinchi-tomon`, label: "Uchinchi tomon to‘lovlari", icon: Clock, feature: "thirdParty" },
    ],
  },
  { href: "/admin/xodimlar", label: "Xodimlar", icon: UserCog, group: "Boshqaruv" },
  { href: "/admin/sotuvchilar", label: "Sotuvchilar", icon: Trophy, group: "Boshqaruv" },
  { href: FILIALLAR, label: "Filiallar", icon: Store, group: "Boshqaruv" },
  { href: "/admin/sozlamalar", label: "Sozlamalar", icon: Settings, group: "Boshqaruv" },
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
  alerts,
  attendance,
  subscription,
  billingLock,
  children,
}: {
  storeName: string;
  userName: string;
  /** Employee logins: only the Kassa page is open to them (src/proxy.ts). */
  kassaOnly?: boolean;
  /** Set only for admins of a store with several branches (and once branch data is separated). */
  branchSwitcher?: { branches: SwitcherBranch[]; activeId: string | null };
  /** Admins: new-order and delivery alerts, per Sozlamalar -> Bildirishnomalar. Omitted for employees. */
  alerts?: { notifyNewOrders: boolean; soundAlert: boolean };
  /** Employees: today's own check-in, marked from the sidebar. */
  attendance?: MyAttendanceData;
  /** Store owners of a paying store: the subscription status card at the foot of the sidebar. */
  subscription?: SidebarSubscriptionData;
  /** Read-only because the subscription ran out: pages such as the Kassa say so up front. */
  billingLock?: BillingLock;
  /** Optional features the store has switched on; hidden ones drop out of the sub-menus. */
  features: Features;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  // Phone: the path the bottom bar's "Menu" was opened on, so going elsewhere closes it.
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const shellAlerts = useShellAlerts({
    enabled: !!alerts,
    notifyNewOrders: alerts?.notifyNewOrders ?? false,
    soundAlert: alerts?.soundAlert ?? true,
  });

  const dark = useDarkTheme();

  // The phone's status and navigation bars take the colour of the app's surface, in whichever theme is on.
  // Next writes the tag again on each page, so it is set again after moving.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#1B1D23" : "#FFFFFF");
  }, [dark, pathname]);

  // Kassa is a full-bleed work area: no page padding and no shell top bar, so it fills the whole content column.
  const bleed = pathname === "/admin";

  // A section whose other pages are switched off has a single page, so it is a plain link with no sub-menu.
  // A hub (no page of its own) opens its first visible page, becomes that page's link when it is the only one,
  // and is hidden when none is on.
  const nav = navEntries.flatMap((entry): NavEntry[] => {
    if (!entry.sub) return [entry];
    const visible = entry.sub.filter((item) => !item.feature || features[item.feature]);
    if (entry.hub) {
      if (visible.length === 0) return [];
      if (visible.length === 1) {
        const [only] = visible;
        return [{ ...entry, href: only.href, label: only.label, icon: only.icon, sub: undefined, hub: undefined }];
      }
      return [{ ...entry, href: visible[0].href, sub: visible }];
    }
    return [visible.length < 2 ? { ...entry, sub: undefined } : entry];
  });
  const entries = kassaOnly
    ? nav.filter((entry) => entry.href === "/admin")
    : nav.filter((entry) => !entry.feature || features[entry.feature]);

  const current = nav.find((entry) => entry.href !== "/admin" && entryMatches(entry, pathname));
  const visibleSub = current?.sub?.filter((item) => !item.feature || features[item.feature]);
  // The subpage at the section's own root address matches exactly; the others match their pages below too.
  // A hub has no root page, so all its subpages match their pages below.
  const sectionRoot = current?.hub ? undefined : current?.href;
  const currentSub = visibleSub
    ?.slice()
    .reverse()
    .find((item) => (item.href === sectionRoot ? pathname === item.href : pathname.startsWith(item.href)));

  // A section with subpages swaps the nav for its own panel (back chevron + subpages) while one of its
  // pages is open. "Back" shows the main nav again without leaving the page, until the route changes.
  const [backedOutAt, setBackedOutAt] = useState<string | null>(null);
  const subPanel = current?.sub && backedOutAt !== pathname ? current : null;

  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { redirect?: string };
    router.push(data.redirect ?? "/login");
    router.refresh();
  }

  return (
    <div className={`refine-ds rf-root${dark ? " theme-dark" : ""}`}>
      <div className={`shell rf-shell${bleed ? " is-bleed" : ""}${menuAt === pathname ? " is-menu" : ""}`}>
        <aside
          className={`sb${collapsed ? " is-collapsed" : ""}`}
          aria-label="Asosiy navigatsiya"
          // Any page picked in the phone's menu closes it, the one already open included.
          onClick={(event) => {
            if ((event.target as Element).closest("a")) setMenuAt(null);
          }}
        >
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
                      <MenuIcon label={item.label} />
                      <item.icon className="ic rf-show-c" size={20} />
                      <span className="hide-c">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <>
                {navGroups.map((group) => {
                  const items = entries.filter((entry) => entry.group === group);
                  if (items.length === 0) return null;
                  return (
                    <div className="sb-group" key={group} role="group" aria-label={group}>
                      <span className="sb-label">{group}</span>
                      {items.map((entry) => {
                        const Icon = entry.icon;
                        const active = entryMatches(entry, pathname);
                        return (
                          <Link
                            key={entry.href}
                            href={entry.href}
                            className={`sb-item${active ? " is-active" : ""}`}
                            title={entry.label}
                            aria-current={active ? "page" : undefined}
                            onClick={entry.sub ? () => setBackedOutAt(null) : undefined}
                          >
                            <MenuIcon label={entry.label} />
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
                  );
                })}
                {attendance && (
                  <div className="sb-group">
                    <MyAttendance data={attendance} />
                  </div>
                )}
                <ShellAlertItems pendingOrders={shellAlerts.pendingOrders} dueDeliveries={shellAlerts.dueDeliveries} />
              </>
            )}
          </nav>

          <div className="sb-foot">
            {branchSwitcher && <BranchSwitcher branches={branchSwitcher.branches} activeId={branchSwitcher.activeId} />}
            {subscription && <SidebarSubscription data={subscription} />}
            {/* Cashier logins can't open Sozlamalar, so their sign-out and theme stay here; everyone else finds them in Sozlamalar. */}
            {kassaOnly && (
              <>
                <button
                  type="button"
                  className="sb-item"
                  onClick={() => setDarkTheme(!dark)}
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
              </>
            )}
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
          <main className="content">
            <BillingLockProvider value={billingLock ?? NO_LOCK}>{children}</BillingLockProvider>
          </main>
        </div>
        <DeliveryToasts reminders={shellAlerts.reminders} now={shellAlerts.now} onAcknowledge={shellAlerts.acknowledge} />
      </div>
      <MobileNav kassaOnly={kassaOnly} menuOpen={menuAt === pathname} onMenu={(open) => setMenuAt(open ? pathname : null)} />
    </div>
  );
}
