"use client";

import { useSyncExternalStore } from "react";

/** The same width as the phone rules in pos-mobile.css and mobile-nav.css. */
const QUERY = "(max-width: 700px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** True on a phone-sized screen. False while rendering on the server. */
export function useIsPhone() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}
