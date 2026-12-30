"use client";

import { useEffect, useRef } from "react";
import { refreshTill, serverSilent, startTill, tryNow, waitingSales, tillState, type TillOwner } from "./till";

const EVERY_MS = 5 * 60 * 1000;
/** Sales come one after another, and each reloads the screen's data; the copy follows a little behind. */
const AFTER_CHANGE_MS = 20 * 1000;

/**
 * Runs the till behind the sale screen: sends unsent sales, and keeps this device's copy fresh. The copy is taken at
 * once when the screen opens or the person, branch or `shift` changes, soon after `screen` (what the server last
 * rendered) changes, and every few minutes. With `on` false it removes any copy left here.
 */
export function useDeviceCopy(owner: TillOwner, on: boolean, shift: string, screen: unknown) {
  const { storeId, branchId, userId, role } = owner;
  useEffect(() => {
    void startTill({ storeId, branchId, userId, role }, on);
  }, [storeId, branchId, userId, role, on, shift]);

  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Not pushed back by the next change: a busy till would never get there.
    if (!on || waiting.current) return;
    waiting.current = setTimeout(() => {
      waiting.current = null;
      void refreshTill();
    }, AFTER_CHANGE_MS);
  }, [on, screen]);
  useEffect(() => () => {
    if (waiting.current) clearTimeout(waiting.current);
    waiting.current = null;
  }, []);

  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      last = Date.now();
      void (waitingSales(tillState()).length ? tryNow() : refreshTill());
    };
    // A hidden window's timers are held back, so coming back to it catches up.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= EVERY_MS) refresh();
    };
    const timer = setInterval(refresh, EVERY_MS);
    window.addEventListener("online", refresh);
    // The browser is sure only of this one: no network at all.
    window.addEventListener("offline", serverSilent);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", serverSilent);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
