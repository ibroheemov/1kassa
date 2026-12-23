// Translates the words of each element as it is made (see jsx-runtime.ts). Only what is put on the page changes:
// values the code compares, sends or saves stay as written.
import * as React from "react";
import type { Lang } from "./lang";
import { toRussian } from "./translate";

/** Missing while server components render, which have no context. */
export const LangContext = typeof React.createContext === "function" ? React.createContext<Lang>("uz") : null;

// Server components: one value per request. Set by the layout before the components under it render.
const serverLang = typeof React.cache === "function" ? React.cache((): { lang: Lang } => ({ lang: "uz" })) : null;
export function setServerLang(lang: Lang) {
  if (serverLang) serverLang().lang = lang;
}

// The browser shows one language until the page is reloaded.
let browserLang: Lang = "uz";
export function setBrowserLang(lang: Lang) {
  browserLang = lang;
}

function currentLang(): Lang {
  if (typeof window !== "undefined") return browserLang;
  try {
    // Not a hook call in the usual sense: `use` may be called conditionally, and it only reads the context.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    if (LangContext) return React.use(LangContext);
    return serverLang?.().lang ?? "uz";
  } catch {
    // An element made outside any component.
    return "uz";
  }
}

/** For words that don't pass through an element: alerts and toasts. */
export const tr = (text: string) => (currentLang() === "ru" ? toRussian(text) : text);

const TEXT_PROPS = ["placeholder", "title", "aria-label", "alt", "data-label"] as const;
const isText = (child: unknown) => typeof child === "string" || typeof child === "number";
const isBlank = (child: unknown) => child == null || typeof child === "boolean";

function translateChildren(children: unknown): unknown {
  if (typeof children === "string") return toRussian(children);
  if (!Array.isArray(children)) return children;
  // "{count} ta kategoriya" arrives as pieces; translated as one sentence so the words can change order.
  if (children.every((child) => isText(child) || isBlank(child))) {
    const whole = children.filter(isText).join("");
    const translated = toRussian(whole);
    if (translated !== whole) return translated;
  }
  return children.map((child) => (typeof child === "string" ? toRussian(child) : child));
}

export function localize<P>(type: unknown, props: P): P {
  if (!props) return props;
  const source = props as Record<string, unknown>;
  // Page elements, fragments and links (next/link draws its own <a>, out of our reach). Not other components: what
  // they are given may still be compared or saved by them.
  if (typeof type !== "string" && type !== React.Fragment && !("href" in source)) return props;
  const { children } = source;
  const hasText =
    typeof children === "string" ||
    (Array.isArray(children) && children.some((child) => typeof child === "string")) ||
    TEXT_PROPS.some((name) => typeof source[name] === "string");
  if (!hasText || currentLang() !== "ru") return props;

  const next: Record<string, unknown> = { ...source };
  for (const name of TEXT_PROPS) if (typeof source[name] === "string") next[name] = toRussian(source[name] as string);
  if (children !== undefined) {
    const translated = translateChildren(children);
    // A sentence joined back from pieces stays a list, which is what `jsxs` was promised.
    next.children = Array.isArray(children) && !Array.isArray(translated) ? [translated] : translated;
  }
  // An <option> without a value sends its text, which has to stay what the code expects.
  if (type === "option" && source.value === undefined) {
    next.value = Array.isArray(children) ? children.filter(isText).join("") : children;
  }
  return next as P;
}
