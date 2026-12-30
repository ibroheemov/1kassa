"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CloudCheck, CloudOff, Moon, RefreshCw, ScanLine, Sun } from "lucide-react";
import type { Customer } from "@prisma/client";
import { readDeviceCopy, type DeviceCopy } from "@/lib/deviceCopy";
import { copyCatalog } from "@/lib/deviceCatalog";
import { asLang, LANG_COOKIE, type Lang } from "@/lib/i18n/lang";
import { LangProvider } from "@/lib/i18n/LangProvider";
import { primaryColorCss } from "@/lib/primaryColor";
import { setDarkTheme, useDarkTheme, useLightSidebar } from "@/lib/theme";
import { serverSilent, useTill } from "@/lib/till";
import { toProduct } from "@/lib/tillData";
import { tillDb } from "@/lib/tillDb";
import { BillingLockProvider } from "../refine/billingLock";
import { KassaMark, KassaWordmark } from "../refine/KassaMark";
import { ShiftGate } from "../shift/ShiftGate";
import { PosView } from "./PosView";
import "../refine/refine-tokens.css";
import "../refine/refine-ui.css";
import "../refine/refine-shell.css";
import "../refine/mobile-pages.css";
import "../refine/mobile-nav.css";
import "./offline-till.css";

type Opened = { copy: DeviceCopy | null; unsent: number; lang: Lang };

/** The sale screen, opened from this device's copy while the server can't be reached. */
export function OfflineTill() {
  const [opened, setOpened] = useState<Opened | null>(null);
  const dark = useDarkTheme();

  useEffect(() => {
    void (async () => {
      const copy = await readDeviceCopy();
      const unsent = await tillDb("queue", "readonly", (store) => store.count()).catch(() => 0);
      const lang = asLang(document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`))?.[1]);
      setOpened({ copy, unsent, lang });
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
  const { copy, unsent, lang } = opened;
  const brandCss = primaryColorCss(copy?.primaryColor);
  return (
    <LangProvider lang={lang}>
      {brandCss && <style>{brandCss}</style>}
      {copy ? <Till copy={copy} dark={dark} /> : <NoCopy unsent={unsent} theme={theme} />}
    </LangProvider>
  );
}

const BACK_KEY = "savdo-till-back";
const BACK_AGAIN_MS = 2 * 60 * 1000;

function goBack() {
  sessionStorage.setItem(BACK_KEY, String(Date.now()));
  window.location.replace("/admin");
}

/** Goes back to the usual screen once `ready`, but not over and over when that one still doesn't open. */
function useGoBack(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const last = Number(sessionStorage.getItem(BACK_KEY)) || 0;
    // A moment's wait: a server coming up may answer once and fall silent again.
    const timer = setTimeout(goBack, Math.max(1500, last + BACK_AGAIN_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [ready]);
}

function Till({ copy, dark }: { copy: DeviceCopy; dark: boolean }) {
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
  useGoBack(answered && idle && !till.sending);

  return (
    <div className={`refine-ds rf-root${dark ? " theme-dark" : ""}`}>
      <div className="shell rf-shell is-bleed">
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
            <div className="sb-group">
              <span className="sb-item is-active" aria-current="page">
                <ScanLine className="ic" size={20} />
                <span>Yangi sotuv</span>
              </span>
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
          <main className="content ot-content">
            {answered && (
              <div className="ts-strip is-info" role="status">
                <span className="ts-ic" aria-hidden="true">
                  <CloudCheck size={22} />
                </span>
                <span className="ts-text">
                  <b>Server ishlayapti</b>
                  <span>{idle ? "Asosiy oynaga qaytilmoqda" : "Savdoni tugating, keyin asosiy oyna o‘zi ochiladi"}</span>
                </span>
                <button type="button" className="ts-btn" onClick={goBack}>
                  Asosiy oyna
                </button>
              </div>
            )}
            <div className="ot-till">
              {/* Paying happens in the sidebar, which isn't here: nobody is offered to. */}
              <BillingLockProvider value={{ readOnly: copy.readOnly, isOwner: false }}>
                <ShiftGate initial={copy.shift} owner={owner} sellsOffline>
                  <PosView initialProducts={products} customers={copy.customers as Customer[]} onIdle={setIdle} {...settings} />
                </ShiftGate>
              </BillingLockProvider>
            </div>
          </main>
        </div>
      </div>
    </div>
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
