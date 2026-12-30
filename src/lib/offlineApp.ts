"use client";

import { useEffect } from "react";

/**
 * Keeps the till's page on the device (public/sw.js), so that it opens without a connection. `on` is the store's
 * choice; when it is off, what was kept is removed. Unsent sales are not in there and stay.
 */
export function useOfflineApp(version: string, on: boolean) {
  useEffect(() => {
    // `next dev` builds pages as they are asked for: there is no finished set of files to keep.
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    if (on) void navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(version)}`, { scope: "/" }).catch(() => undefined);
    else void remove().catch(() => undefined);
  }, [version, on]);
}

async function remove() {
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) return;
  await registration.unregister();
  for (const name of await caches.keys()) if (name.startsWith("till-")) await caches.delete(name);
}
