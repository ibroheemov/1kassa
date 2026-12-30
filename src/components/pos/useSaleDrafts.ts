"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SaleDraftDto, SaleDraftItem } from "@/lib/saleDrafts";

export type CartSnapshot = {
  items: SaleDraftItem[];
  total: number;
  discountValue: number;
  discountUnit: "percent" | "amount";
  customerId: string | null;
  employeeId: string | null;
};

const AUTOSAVE_DELAY_MS = 700;

/**
 * Kassa drafts: the active cart is autosaved as a DRAFT on the server (so a page closed by mistake keeps the sale),
 * "Kechiktirish" turns it into a POSTPONED sale, and the list is shared by every cashier in the store.
 * Only the New design Kassa enables it.
 */
export function useSaleDrafts(enabled: boolean, snapshot: CartSnapshot) {
  const [drafts, setDrafts] = useState<SaleDraftDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const snapshotRef = useRef(snapshot);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  const setActiveId = useCallback((id: string | null) => {
    activeIdRef.current = id;
    setActiveIdState(id);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sale-drafts", { cache: "no-store" });
      if (!res.ok) return [] as SaleDraftDto[];
      const data = (await res.json()) as { drafts: SaleDraftDto[] };
      setDrafts(data.drafts);
      return data.drafts;
    } catch {
      return [] as SaleDraftDto[];
    } finally {
      setLoading(false);
    }
  }, []);

  // Resolves to whether the server now has the cart as it is.
  // Saves the current snapshot: creates the draft on first save, updates it afterwards and removes it when the cart is empty.
  const persist = useCallback(() => {
    const run = async (): Promise<boolean> => {
      const current = snapshotRef.current;
      const id = activeIdRef.current;
      try {
        if (!current.items.length) {
          if (id) {
            setActiveId(null);
            await fetch(`/api/sale-drafts/${id}`, { method: "DELETE" });
            await refresh();
          }
          return true;
        }
        const init = (method: string) => ({
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(current),
        });
        if (!id) {
          const res = await fetch("/api/sale-drafts", init("POST"));
          if (res.ok) {
            setActiveId(((await res.json()) as { id: string }).id);
            await refresh();
          }
          return res.ok;
        } else {
          const res = await fetch(`/api/sale-drafts/${id}`, init("PATCH"));
          // The draft was deleted elsewhere (another cashier): start a fresh one on the next save.
          if (res.status === 404) setActiveId(null);
          return res.ok;
        }
      } catch {
        // Offline or server error: the next change retries.
        return false;
      }
    };
    const next = queueRef.current.then(run, run);
    queueRef.current = next;
    return next;
  }, [refresh, setActiveId]);

  useEffect(() => {
    if (!enabled) return;
    // Deferred so the initial load does not set state inside the effect body.
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [enabled, refresh]);

  const snapshotKey = JSON.stringify(snapshot);
  useEffect(() => {
    snapshotRef.current = snapshot;
    if (!enabled) return;
    const timer = setTimeout(() => void persist(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
    // snapshotKey stands for the snapshot's contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, snapshotKey, persist]);

  // Closing or reloading the page must not lose what was typed during the debounce.
  useEffect(() => {
    if (!enabled) return;
    function flush() {
      const current = snapshotRef.current;
      const id = activeIdRef.current;
      if (!current.items.length) return;
      void fetch(id ? `/api/sale-drafts/${id}` : "/api/sale-drafts", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(current),
        keepalive: true,
      });
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") flush();
    }
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);

  /** Turns the active cart into a postponed sale. Resolves to the saved sale; the caller then clears the cart. */
  const postpone = useCallback(
    async (expiresAt: string, note: string) => {
      await persist();
      const id = activeIdRef.current;
      if (!id) throw new Error("Savatcha bo'sh");
      const res = await fetch(`/api/sale-drafts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postpone: { expiresAt, note } }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Kechiktirib bo'lmadi");
      }
      // The sale now lives on as a postponed record; the emptied cart must not delete it.
      setActiveId(null);
      const list = await refresh();
      return list.find((draft) => draft.id === id) ?? null;
    },
    [persist, refresh, setActiveId]
  );

  /** A listed draft/postponed sale becomes the active cart (it turns back into a draft). */
  const markResumed = useCallback(
    async (id: string, loaded: CartSnapshot) => {
      await queueRef.current;
      // Set before the render that shows the loaded cart, so a save in between never sees an empty cart for this id.
      snapshotRef.current = loaded;
      setActiveId(id);
      await fetch(`/api/sale-drafts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume: true }),
      }).catch(() => undefined);
      await refresh();
    },
    [refresh, setActiveId]
  );

  const remove = useCallback(
    async (id: string) => {
      if (activeIdRef.current === id) setActiveId(null);
      await fetch(`/api/sale-drafts/${id}`, { method: "DELETE" }).catch(() => undefined);
      await refresh();
    },
    [refresh, setActiveId]
  );

  return { drafts, loading, activeId, refresh, save: persist, postpone, markResumed, remove };
}
