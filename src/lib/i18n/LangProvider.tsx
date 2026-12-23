"use client";

import { useEffect, type ReactNode } from "react";
import type { Lang } from "./lang";
import { LangContext, setBrowserLang } from "./runtime";

/** Puts everything under it into the chosen language. */
export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  // Set while rendering, so the first pass in the browser already matches what the server sent.
  if (typeof window !== "undefined") setBrowserLang(lang);
  useEffect(() => {
    setBrowserLang(lang);
    document.documentElement.lang = lang;
    return () => {
      setBrowserLang("uz");
      document.documentElement.lang = "uz";
    };
  }, [lang]);
  const Provider = LangContext!;
  return <Provider value={lang}>{children}</Provider>;
}
