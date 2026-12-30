"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BookOpen, CalendarClock, CloudCheck, CloudOff, Landmark, Moon, Package, Receipt, RefreshCw, ScanLine, Sun, UserRound, Wallet } from "lucide-react";
import type { Customer } from "@prisma/client";
import { readDeviceCopy, serverNow, type DeviceCopy } from "@/lib/deviceCopy";
import { copyCatalog } from "@/lib/deviceCatalog";
import { openRecords, type OpenedRecords } from "@/lib/deviceRecords";
import { asLang, LANG_COOKIE, type Lang } from "@/lib/i18n/lang";
import { LangProvider } from "@/lib/i18n/LangProvider";
import { primaryColorCss } from "@/lib/primaryColor";
import { setDarkTheme, useDarkTheme, useLightSidebar } from "@/lib/theme";
import { serverSilent, useTill } from "@/lib/till";
import { toProduct } from "@/lib/tillData";
import { tillDb } from "@/lib/tillDb";
import { usePinLock } from "@/lib/pin";
import { useDeviceCopy } from "@/lib/useDeviceCopy";
import { BillingLockProvider } from "../refine/billingLock";
import { KassaMark, KassaWordmark } from "../refine/KassaMark";
import { Icon as TabIcon, MenuIcon } from "../refine/MobileNav";
import { PinLock } from "../refine/PinLock";
import { ShiftGate } from "../shift/ShiftGate";
import { OfflineCashBook, OfflineKassa } from "./OfflineCashPages";
import { OfflineContracts, OfflineDebtBook, OfflineSales } from "./OfflineMoneyPages";
import { OfflineCustomers, OfflineProducts } from "./OfflinePages";
import { PosView } from "./PosView";
import { TillStatus } from "./TillStatus";
import "../refine/refine-tokens.css";
import "../refine/refine-ui.css";
import "../refine/refine-shell.css";
import "../refine/mobile-pages.css";
import "../refine/mobile-nav.css";
import "./offline-till.css";

type Opened = { copy: DeviceCopy | null; records: OpenedRecords; unsent: number; lang: Lang };

/** What can be opened offline, by the end of the address; public/sw.js picks one by the page that was asked for. */
const SECTIONS = [
  { hash: "", label: "Yangi sotuv", icon: ScanLine, page: "/admin", tab: "sale" },
  { hash: "#sotuvlar", label: "Sotuvlar", icon: Receipt, page: "/admin/sotuvlar", tab: "history" },
  { hash: "#kassa", label: "Kassa", icon: Landmark, page: "/admin/kassa", tab: "home" },
  { hash: "#nasiya", label: "Nasiya", icon: CalendarClock, page: "/admin/nasiya" },
  { hash: "#mijozlar", label: "Mijozlar", icon: UserRound, page: "/admin/mijozlar" },
  { hash: "#qarz-daftari", label: "Qarz daftari", icon: BookOpen, page: "/admin/qarz-daftari" },
  { hash: "#mahsulotlar", label: "Mahsulotlar", icon: Package, page: "/admin/ombor", tab: "catalog" },
  { hash: "#kirim-chiqim", label: "Kirim/Chiqim", icon: Wallet, page: "/admin/moliya" },
] as const;

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** The sale screen and a few pages to look things up on, opened from this device's copy while the server can't be reached. */
export function OfflineTill() {
  const [opened, setOpened] = useState<Opened | null>(null);
  const dark = useDarkTheme();

  useEffect(() => {
    void (async () => {
      const copy = await readDeviceCopy();
      // Read even when no page needs it: it deletes what has been here too long.
      const records = copy ? await openRecords(copy.owner, await serverNow()) : {};
      const unsent = await tillDb("queue", "readonly", (store) => store.count()).catch(() => 0);
      const lang = asLang(document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`))?.[1]);
      setOpened({ copy, records, unsent, lang });
    })();
  }, []);

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#1B1D23" : "#FFFFFF");
  }, [dark]);

  const theme = dark ? " theme-dark" : "";
  if (!opened) {
    return (
      <div className={`refine-ds rf-root ot-alone${theme}`}>
        <KassaMark size={72} />
      </div>
    );
  }
  const { copy, records, unsent, lang } = opened;
  const brandCss = primaryColorCss(copy?.primaryColor);
  return (
    <LangProvider lang={lang}>
      {brandCss && <style>{brandCss}</style>}
      {copy ? <Till copy={copy} records={records} dark={dark} /> : <NoCopy unsent={unsent} theme={theme} />}
    </LangProvider>
  );
}

const BACK_KEY = "savdo-till-back";
const BACK_AGAIN_MS = 2 * 60 * 1000;

function goBack(page = "/admin") {
  sessionStorage.setItem(BACK_KEY, String(Date.now()));
  window.location.replace(page);
}

/** Goes back to the usual screen once `ready`, but not over and over when that one still doesn't open. */
function useGoBack(ready: boolean, page?: string) {
  useEffect(() => {
    if (!ready) return;
    const last = Number(sessionStorage.getItem(BACK_KEY)) || 0;
    // A moment's wait: a server coming up may answer once and fall silent again.
    const timer = setTimeout(() => goBack(page), Math.max(1500, last + BACK_AGAIN_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [ready, page]);
}

function Till({ copy, records, dark }: { copy: DeviceCopy; records: OpenedRecords; dark: boolean }) {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  // Employees have only the sale screen, as online.
  const sections = SECTIONS.filter((s) =>
    copy.owner.role === "EMPLOYEE" ? s.hash === "" : s.hash !== "#qarz-daftari" || copy.settings.features.debtBook,
  );
  const section = sections.find((s) => s.hash === hash) ?? SECTIONS[0];
  const selling = section === SECTIONS[0];
  // Phone: the page the bottom bar's "Menu" was opened on, so going elsewhere closes it.
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const menuOpen = menuAt === hash;
  const inBar = "tab" in section;
  const locked = usePinLock(copy.owner.userId, !selling, true);
  const { owner, settings } = copy;
  const till = useTill();
  const lightSidebar = useLightSidebar() && !dark;
  const [products] = useState(() =>
    copyCatalog(copy, { q: "" }).products.filter((p) => p.stock > 0).slice(0, 24).map((p) => toProduct(p, copy)),
  );
  const [idle, setIdle] = useState(true);

  // This page only opens when the server is silent, so the till starts out offline instead of waiting to find out.
  // Runs after ShiftGate has told the till who works here.
  const [begun, setBegun] = useState(false);
  useEffect(() => {
    serverSilent();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBegun(true);
  }, []);
  const answered = begun && !till.offline;
  // A cart left open on the sale screen still counts while another page is shown.
  useGoBack(answered && idle && !till.sending, section.page);

  return (
    <div className={`refine-ds rf-root${dark ? " theme-dark" : ""}`}>
      {locked && <PinLock userId={owner.userId} saleHref="#" />}
      <div className={`shell rf-shell${selling ? " is-bleed" : ""}${menuOpen ? " is-menu" : ""}${locked ? " is-pin-hidden" : ""}`} inert={locked}>
        <aside className={`sb${lightSidebar ? " sb-light" : ""}`} aria-label="Asosiy navigatsiya">
          <div className="sb-brand">
            <span className="brand-mark">
              <KassaMark size={44} />
            </span>
            <span className="rf-brand-word">
              <KassaWordmark size={44} />
            </span>
          </div>
          <nav className="sb-nav">
            <div className="sb-group" role="group" aria-label="Sahifalar">
              {sections.map((s) => (
                <a key={s.hash} className={`sb-item${s === section ? " is-active" : ""}`} href={s.hash || "#"} aria-current={s === section ? "page" : undefined} onClick={() => setMenuAt(null)}>
                  <MenuIcon label={s.label} />
                  <s.icon className="ic" size={20} />
                  <span>{s.label}</span>
                </a>
              ))}
            </div>
            <p className="ot-note">Boshqa bo‘limlar aloqa tiklangach ochiladi</p>
          </nav>
          <div className="sb-foot">
            <button type="button" className="sb-item" onClick={() => setDarkTheme(!dark)} aria-label="Mavzuni almashtirish">
              {dark ? <Sun className="ic" size={20} /> : <Moon className="ic" size={20} />}
              <span>{dark ? "Yorug‘ rejim" : "Qorong‘i rejim"}</span>
            </button>
            <div className="sb-user">
              <span style={{ minWidth: 0 }}>
                <b className="rf-ellipsis">{settings.currentUserName}</b>
                <small className="rf-ellipsis">{settings.receipt.storeName}</small>
              </span>
            </div>
          </div>
        </aside>
        <div className="main">
          <main className={`content${selling ? " ot-content" : ""}`}>
            {answered && (
              <div className="ts-strip is-info" role="status">
                <span className="ts-ic" aria-hidden="true">
                  <CloudCheck size={22} />
                </span>
                <span className="ts-text">
                  <b>Server ishlayapti</b>
                  <span>{idle ? "Asosiy oynaga qaytilmoqda" : "Savdoni tugating, keyin asosiy oyna o‘zi ochiladi"}</span>
                </span>
                <button type="button" className="ts-btn" onClick={() => goBack(section.page)}>
                  Asosiy oyna
                </button>
              </div>
            )}
            {/* Paying happens in the sidebar, which isn't here: nobody is offered to. */}
            <BillingLockProvider value={{ readOnly: copy.readOnly, isOwner: false }}>
              {selling ? (
                <div className="ot-till">
                  <ShiftGate initial={copy.shift} owner={owner} sellsOffline>
                    <PosView initialProducts={products} customers={copy.customers as Customer[]} onIdle={setIdle} {...settings} />
                  </ShiftGate>
                </div>
              ) : (
                <LookUp copy={copy}>
                  {section.hash === "#sotuvlar" ? (
                    <OfflineSales copy={copy} records={records} />
                  ) : section.hash === "#kassa" ? (
                    <OfflineKassa copy={copy} records={records} />
                  ) : section.hash === "#kirim-chiqim" ? (
                    <OfflineCashBook copy={copy} records={records} />
                  ) : section.hash === "#nasiya" ? (
                    <OfflineContracts copy={copy} records={records} />
                  ) : section.hash === "#qarz-daftari" ? (
                    <OfflineDebtBook copy={copy} records={records} />
                  ) : section.hash === "#mijozlar" ? (
                    <OfflineCustomers copy={copy} records={records} />
                  ) : (
                    <OfflineProducts copy={copy} />
                  )}
                </LookUp>
              )}
            </BillingLockProvider>
          </main>
        </div>
      </div>
      {sections.length > 1 && (
        <nav className="m-nav" aria-label="Pastki menyu">
          {sections.map(
            (s) =>
              "tab" in s && (
                <a key={s.hash} href={s.hash || "#"} aria-current={!menuOpen && s === section ? "page" : undefined} onClick={() => setMenuAt(null)}>
                  <TabIcon name={s.tab} />
                  <span className="m-nav-label">{s.label}</span>
                </a>
              ),
          )}
          <button type="button" aria-current={menuOpen || !inBar ? "page" : undefined} aria-expanded={menuOpen} onClick={() => setMenuAt(menuOpen ? null : hash)}>
            <TabIcon name="menu" />
            <span>Menu</span>
          </button>
        </nav>
      )}
    </div>
  );
}

/** A page beside the sale screen: keeps sending unsent sales and watching for the server, as ShiftGate does there. */
function LookUp({ copy, children }: { copy: DeviceCopy; children: React.ReactNode }) {
  useDeviceCopy(copy.owner, true, `${copy.shift.shift?.id}|${copy.shift.shift?.drawerId}`, copy);
  return (
    <>
      <TillStatus />
      {children}
    </>
  );
}

const CHECK_EVERY_MS = 10_000;

/** Nobody is signed in here, so there is nothing to sell from. */
function NoCopy({ unsent, theme }: { unsent: number; theme: string }) {
  const [back, setBack] = useState(false);
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    try {
      const res = await fetch("/api/version", { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (res.ok && typeof (await res.json()).version === "string") setBack(true);
    } catch {
      // Still away.
    }
    busy.current = false;
    setChecking(false);
  }, []);

  useEffect(() => {
    const first = setTimeout(check, 0);
    const timer = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("online", check);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("online", check);
    };
  }, [check]);
  useGoBack(back);

  return (
    <div className={`refine-ds rf-root ot-alone${theme}`}>
      <div className="ot-card">
        <span className="ot-ic" aria-hidden="true">
          <CloudOff size={32} />
        </span>
        <h1>Server bilan aloqa yo‘q</h1>
        <p>Bu qurilmada oflayn sotish uchun saqlangan ma’lumot yo‘q. Aloqa tiklangach kiring.</p>
        {unsent > 0 && <p>Yuborilmagan savdolar shu qurilmada turibdi: {unsent}. Kirganingizdan keyin yuboriladi.</p>}
        <button type="button" className="btn btn-primary btn-lg" onClick={() => (back ? goBack() : void check())} disabled={checking}>
          <RefreshCw className="ic" size={20} />
          Qayta urinish
        </button>
      </div>
    </div>
  );
}
