"use client";

import { useEffect, useSyncExternalStore } from "react";

// The light/dark preference, shared by the sidebar and Sozlamalar. Same key the Old design uses
// (`savdo_theme` + `data-theme` on <html>), so both designs stay in sync.
const KEY = "savdo_theme";
const EVENT = "savdo-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read() {
  const saved = localStorage.getItem(KEY);
  return saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function setDarkTheme(dark: boolean) {
  localStorage.setItem(KEY, dark ? "dark" : "light");
  window.dispatchEvent(new Event(EVENT));
}

/** Whether the dark theme is on, and keeps `data-theme` on <html> in step with it. */
export function useDarkTheme() {
  const dark = useSyncExternalStore(subscribe, read, () => false);
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  }, [dark]);
  return dark;
}

const SIDEBAR_KEY = "savdo_sidebar";

export function setLightSidebar(light: boolean) {
  localStorage.setItem(SIDEBAR_KEY, light ? "light" : "dark");
  window.dispatchEvent(new Event(EVENT));
}

/** Whether the person chose a white sidebar for the light theme. The dark theme's sidebar is always dark. */
export function useLightSidebar() {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(SIDEBAR_KEY) === "light", () => false);
}
