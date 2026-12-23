export type Lang = "uz" | "ru";

/** Chosen in Sozlamalar, per device: a cashier and the owner can each use their own. */
export const LANG_COOKIE = "lang";

export const asLang = (value: string | undefined): Lang => (value === "ru" ? "ru" : "uz");
