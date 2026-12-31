"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  CalendarClock,
  ChevronDown,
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
  Pencil,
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
  X,
  type LucideIcon,
} from "lucide-react";
import { KassaMark, KassaWordmark } from "./KassaMark";
import { BranchSwitcher, type SwitcherBranch } from "./BranchSwitcher";
import { MyAttendance, type MyAttendanceData } from "./MyAttendance";
import { SidebarSubscription, type SidebarSubscriptionData } from "./SidebarSubscription";
import { BillingLockProvider, type BillingLock } from "./billingLock";
import { MenuIcon, MobileNav } from "./MobileNav";
import { PinLock } from "./PinLock";
import { UpdateBanner } from "./UpdateBanner";
import { FractionsProvider } from "./QtyInput";
import { usePinLock } from "@/lib/pin";
import { useOfflineApp } from "@/lib/offlineApp";
import { SidebarMenuEditor } from "./SidebarMenuEditor";
import {
  arrangeMenu,
  isBuiltInGroup,
  NAV_GROUPS,
  NEW_GROUP_NAME,
  type MenuLayout,
  type NavGroup,
} from "@/lib/menuLayout";
import { signOut } from "@/lib/signOut";
import { DeliveryToasts, ShellAlertItems, useShellAlerts } from "./ShellAlerts";
import type { Features, FeatureKey } from "@/lib/features";
import { setDarkTheme, useDarkTheme, useLightSidebar } from "@/lib/theme";
import "./refine-tokens.css";
import "./refine-ui.css";
import "./refine-shell.css";
import "./mobile-pages.css";

const NO_LOCK: BillingLock = { readOnly: false, isOwner: false };

type SubEntry = { href: string; label: string; icon: LucideIcon; feature?: FeatureKey };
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

/** What a saved menu refers to each item by: its built-in href (a hub's shown href changes with the features). */
const navItems = navEntries.map((entry) => ({ id: entry.href, group: entry.group }));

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
  version,
  storeName,
  userId,
  pinSet,
  userName,
  features,
  branchSwitcher,
  alerts,
  attendance,
  subscription,
  billingLock,
  menuLayout,
  children,
}: {
  /** The build the server rendered this page with. */
  version: string;
  storeName: string;
  userName: string;
  userId: string;
  /** This device has a PIN for this person (its cookie), so the page is first drawn hidden. */
  pinSet: boolean;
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
  /** The signed-in person's own menu arrangement, if they made one. */
  menuLayout: MenuLayout | null;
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

  useOfflineApp(version, features.offlineSales);
  const locked = usePinLock(userId, !kassaOnly && pathname !== "/admin", pinSet);

  const dark = useDarkTheme();
  const lightSidebar = useLightSidebar() && !dark;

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
  const nav = navEntries.flatMap((source): (NavEntry & { id: string })[] => {
    const entry = { ...source, id: source.href };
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

  // The arrangement on screen, and the copy being edited while "Menyuni sozlash" is open.
  const [layout, setLayout] = useState(menuLayout);
  const [draft, setDraft] = useState<MenuLayout | null>(null);
  /** An item's name in the menu: the person's own, if they gave it one. */
  const labelOf = (entry: { id: string; label: string }) => layout?.labels[entry.id] ?? entry.label;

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

  const [savingMenu, setSavingMenu] = useState(false);
  const [menuError, setMenuError] = useState("");
  const order = arrangeMenu(navItems, layout);
  const groups = layout?.groups ?? [...NAV_GROUPS];
  // Only the sections with something to show.
  const sections = groups
    .map((group) => ({ group, items: order[group].flatMap((id) => entries.filter((entry) => entry.id === id)) }))
    .filter((section) => section.items.length > 0);
  const groupName = (id: string) => layout?.names[id] ?? (isBuiltInGroup(id) ? id : NEW_GROUP_NAME);

  const putMenu = (next: MenuLayout | null) =>
    fetch("/api/menu-layout", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layout: next }),
    }).catch(() => null);

  /** Folds or unfolds a section, and remembers it with the person's account. */
  function toggleGroup(id: string) {
    const closed = layout?.closed ?? [];
    const next: MenuLayout = {
      // Without an arrangement of their own the items stay where the app puts them.
      ...(layout ?? { groups, order: {}, names: {}, labels: {} }),
      closed: closed.includes(id) ? closed.filter((group) => group !== id) : [...closed, id],
    };
    setLayout(next);
    putMenu(next);
  }

  async function saveMenu(next: MenuLayout | null) {
    setSavingMenu(true);
    setMenuError("");
    const res = await putMenu(next);
    setSavingMenu(false);
    if (!res?.ok) {
      const data = (await res?.json().catch(() => null)) as { error?: string } | null;
      return setMenuError(data?.error ?? "Saqlab bo‘lmadi");
    }
    setLayout(next);
    setDraft(null);
  }

  /** "Tayyor": a heading left empty or typed back to its own name is not a rename. */
  function finishMenu() {
    if (!draft) return;
    const names: MenuLayout["names"] = {};
    for (const group of draft.groups) {
      const name = draft.names[group]?.trim();
      if (isBuiltInGroup(group)) {
        if (name && name !== group) names[group] = name;
      } else names[group] = name || NEW_GROUP_NAME;
    }
    const labels: MenuLayout["labels"] = {};
    for (const [id, typed] of Object.entries(draft.labels)) {
      const label = typed.trim();
      // Left empty, or typed back to its own name: not a rename.
      if (label && label !== nav.find((entry) => entry.id === id)?.label) labels[id] = label;
    }
    saveMenu({ ...draft, names, labels });
  }

  async function logout() {
    const next = await signOut();
    if (!next) return;
    router.push(next);
    router.refresh();
  }

  return (
    <div className={`refine-ds rf-root${dark ? " theme-dark" : ""}`}>
      {locked && <PinLock userId={userId} saleHref="/admin" />}
      <div className={`shell rf-shell${bleed ? " is-bleed" : ""}${menuAt === pathname ? " is-menu" : ""}${locked ? " is-pin-hidden" : ""}`} inert={locked}>
        <aside
          className={`sb${lightSidebar ? " sb-light" : ""}${collapsed ? " is-collapsed" : ""}`}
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
              onClick={() => {
                setCollapsed((value) => !value);
                setDraft(null);
              }}
            >
              {collapsed ? <PanelLeftOpen className="ic" size={18} /> : <PanelLeftClose className="ic" size={18} />}
            </button>
          </div>

          <nav className="sb-nav">
            {subPanel && !draft ? (
              <div className="sb-group rf-subnav" key={subPanel.href}>
                <button
                  type="button"
                  className="rf-subnav-back"
                  onClick={() => setBackedOutAt(pathname)}
                  title="Asosiy menyuga qaytish"
                  aria-label={`${labelOf(subPanel)}: asosiy menyuga qaytish`}
                >
                  <ChevronLeft className="ic rf-subnav-chev" size={18} />
                  <subPanel.icon className="ic rf-subnav-ic" size={20} />
                  <span className="hide-c">{labelOf(subPanel)}</span>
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
            ) : draft ? (
              <>
                <SidebarMenuEditor
                  draft={draft}
                  items={new Map(entries.map((entry) => [entry.id, entry]))}
                  homeOf={(id) => navItems.find((item) => item.id === id)?.group ?? "Savdo"}
                  onChange={(update) => setDraft((current) => current && update(current))}
                />
                <div className="sb-group rf-menu-actions">
                  {menuError && <p className="rf-menu-error" role="alert">{menuError}</p>}
                  <button type="button" className="sb-item is-primary" onClick={finishMenu} disabled={savingMenu}>
                    Tayyor
                  </button>
                  <button type="button" className="sb-item" onClick={() => saveMenu(null)} disabled={savingMenu}>
                    Dastlabki holatga qaytarish
                  </button>
                </div>
              </>
            ) : (
              <>
                {sections.map(({ group, items }, index) => {
                  const name = groupName(group);
                  // The top section always stays open.
                  const folds = !kassaOnly && index > 0;
                  const closed = folds && !!layout?.closed.includes(group);
                  return (
                    <div className={`sb-group${closed ? " is-closed" : ""}`} key={group} role="group" aria-label={name}>
                      {!folds ? (
                        <span className="sb-label">{name}</span>
                      ) : (
                        <button type="button" className="sb-label rf-sec-toggle" aria-expanded={!closed} onClick={() => toggleGroup(group)}>
                          <span>{name}</span>
                          <ChevronDown className="rf-sec-chev" size={16} aria-hidden="true" />
                        </button>
                      )}
                      {items.map((entry) => {
                        const Icon = entry.icon;
                        const active = entryMatches(entry, pathname);
                        return (
                          <Link
                            key={entry.href}
                            href={entry.href}
                            className={`sb-item${active ? " is-active" : ""}`}
                            title={labelOf(entry)}
                            aria-current={active ? "page" : undefined}
                            onClick={entry.sub ? () => setBackedOutAt(null) : undefined}
                          >
                            <MenuIcon label={entry.label} />
                            <Icon className="ic" size={20} />
                            <span className="hide-c">{labelOf(entry)}</span>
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
            <UpdateBanner version={version} />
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
              {!kassaOnly && (
                <button
                  type="button"
                  className="rf-menu-toggle"
                  title={draft ? "Bekor qilish" : "Menyuni sozlash"}
                  aria-label="Menyuni sozlash"
                  aria-pressed={!!draft}
                  onClick={() => {
                    setMenuError("");
                    setDraft(
                      draft
                        ? null
                        : { groups, order, names: { ...layout?.names }, labels: { ...layout?.labels }, closed: layout?.closed ?? [] }
                    );
                  }}
                >
                  {draft ? <X className="ic" size={18} /> : <Pencil className="ic" size={18} />}
                </button>
              )}
            </div>
          </div>
        </aside>

        <div className="main">
          <main className="content">
            <FractionsProvider value={features.fractionalQty}>
              <BillingLockProvider value={billingLock ?? NO_LOCK}>{children}</BillingLockProvider>
            </FractionsProvider>
          </main>
        </div>
        <DeliveryToasts reminders={shellAlerts.reminders} now={shellAlerts.now} onAcknowledge={shellAlerts.acknowledge} />
      </div>
      <MobileNav kassaOnly={kassaOnly} labels={layout?.labels} menuOpen={menuAt === pathname} onMenu={(open) => setMenuAt(open ? pathname : null)} />
    </div>
  );
}
