"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Clock,
  FileBarChart,
  PackagePlus,
  BarChart3,
  BookOpen,
  Landmark,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  DollarSign,
  Gift,
  HandCoins,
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
  type LucideIcon,
} from "lucide-react";
import { KassaMark, KassaWordmark } from "./KassaMark";
import { BranchSwitcher, type SwitcherBranch } from "./BranchSwitcher";
import { MyAttendance, type MyAttendanceData } from "./MyAttendance";
import { DeliveryToasts, ShellAlertItems, useShellAlerts } from "./ShellAlerts";
import type { Features, FeatureKey } from "@/lib/features";
import "./refine-tokens.css";
import "./refine-ui.css";
import "./refine-shell.css";

type SubEntry = { href: string; label: string; icon: LucideIcon; feature?: FeatureKey };
type NavGroup = "Savdo" | "Ombor" | "Boshqaruv";
type NavEntry = { href: string; label: string; icon: LucideIcon; group: NavGroup; sub?: SubEntry[]; feature?: FeatureKey };

// Sidebar sections, in display order. A heading shows only when at least one of its items is visible.
const navGroups: NavGroup[] = ["Savdo", "Ombor", "Boshqaruv"];

const OMBOR = "/admin/ombor";
const MIJOZLAR = "/admin/mijozlar";
const FILIALLAR = "/admin/filiallar";
const MOLIYA = "/admin/moliya";

const navEntries: NavEntry[] = [
  { href: "/admin", label: "Yangi sotuv", icon: ScanLine, group: "Savdo" },
  { href: "/admin/sotuvlar", label: "Sotuvlar", icon: Receipt, group: "Savdo" },
  { href: "/admin/kassa", label: "Kassa", icon: Landmark, group: "Savdo" },
  {
    href: MIJOZLAR,
    label: "Mijozlar",
    icon: UserRound,
    group: "Savdo",
    sub: [
      { href: MIJOZLAR, label: "Barcha mijozlar", icon: Users },
      { href: `${MIJOZLAR}/guruhlar`, label: "Guruhlar va teglar", icon: Tags, feature: "customerGroups" },
      { href: `${MIJOZLAR}/sodiqlik`, label: "Sodiqlik dasturi", icon: Gift, feature: "loyalty" },
      { href: `${MIJOZLAR}/qarzlar`, label: "Mijozlar qarzlari", icon: HandCoins },
      { href: `${MIJOZLAR}/buyurtmalar`, label: "Buyurtmalar", icon: UsersRound },
    ],
  },
  { href: "/admin/qarz-daftari", label: "Qarz daftari", icon: BookOpen, group: "Savdo", feature: "debtBook" },
  {
    href: OMBOR,
    label: "Ombor",
    icon: Package,
    group: "Ombor",
    sub: [
      { href: OMBOR, label: "Mahsulotlar", icon: Package },
      { href: `${OMBOR}/inventarizatsiya`, label: "Inventarizatsiya", icon: ClipboardCheck },
      { href: `${OMBOR}/buyurtmalar`, label: "Buyurtmalar", icon: ClipboardList },
      { href: `${OMBOR}/otkazmalar`, label: "O‘tkazmalar", icon: ArrowLeftRight },
      { href: `${OMBOR}/qayta-baholash`, label: "Qayta baholash", icon: DollarSign },
      { href: `${OMBOR}/kategoriyalar`, label: "Kategoriyalar", icon: Tags },
    ],
  },
  {
    href: "/admin/yetkazib-beruvchilar",
    label: "Yetkazib beruvchilar",
    icon: Truck,
    group: "Ombor",
  },
  {
    href: MOLIYA,
    label: "Moliya",
    icon: Wallet,
    group: "Boshqaruv",
    sub: [
      { href: MOLIYA, label: "Kirim/Chiqim", icon: Wallet },
      { href: `${MOLIYA}/hisobot`, label: "Hisobot", icon: FileBarChart },
      { href: `${MOLIYA}/xaqdorlar`, label: "Xaqdorlar", icon: PackagePlus, feature: "xaqdorlar" },
      { href: `${MOLIYA}/uchinchi-tomon`, label: "Uchinchi tomon to‘lovlari", icon: Clock, feature: "thirdParty" },
    ],
  },
  { href: "/admin/xodimlar", label: "Xodimlar", icon: UserCog, group: "Boshqaruv" },
  { href: "/admin/sotuvchilar", label: "Sotuvchilar", icon: Trophy, group: "Boshqaruv" },
  {
    href: FILIALLAR,
    label: "Filiallar",
    icon: Store,
    group: "Boshqaruv",
    sub: [
      { href: FILIALLAR, label: "Filiallar ro‘yxati", icon: Store },
      { href: `${FILIALLAR}/hisobot`, label: "Filiallar hisoboti", icon: BarChart3 },
    ],
  },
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
  /** Optional features the store has switched on; hidden ones drop out of the sub-menus. */
  features: Features;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const shellAlerts = useShellAlerts({
    enabled: !!alerts,
    notifyNewOrders: alerts?.notifyNewOrders ?? false,
    soundAlert: alerts?.soundAlert ?? true,
  });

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
  const bleed = pathname === "/admin";

  const entries = kassaOnly
    ? navEntries.filter((entry) => entry.href === "/admin").map((entry) => ({ ...entry, sub: undefined }))
    : navEntries.filter((entry) => !entry.feature || features[entry.feature]);

  const current = navEntries.find((entry) => entry.href !== "/admin" && pathname.startsWith(entry.href));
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
    const res = await fetch("/api/auth/logout", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { redirect?: string };
    router.push(data.redirect ?? "/login");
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
                {navGroups.map((group) => {
                  const items = entries.filter((entry) => entry.group === group);
                  if (items.length === 0) return null;
                  return (
                    <div className="sb-group" key={group} role="group" aria-label={group}>
                      <span className="sb-label">{group}</span>
                      {items.map((entry) => {
                        const Icon = entry.icon;
                        const active =
                          entry.href === "/admin" ? pathname === entry.href : pathname.startsWith(entry.href);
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
        <DeliveryToasts reminders={shellAlerts.reminders} now={shellAlerts.now} onAcknowledge={shellAlerts.acknowledge} />
      </div>
    </div>
  );
}
