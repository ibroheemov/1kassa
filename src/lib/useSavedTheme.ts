"use client";

import { useSyncExternalStore } from "react";

// The dashboard's light/dark preference (RefineShell): `savdo_theme` in localStorage, else the system setting.
// For pages outside the shell (sign-in pages, /platform) that only read it. Light on the server.
const subscribeNever = () => () => {};
function prefersDark() {
  const saved = localStorage.getItem("savdo_theme");
  return saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function useSavedDarkTheme() {
  return useSyncExternalStore(subscribeNever, prefersDark, () => false);
}
