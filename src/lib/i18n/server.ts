import { cookies } from "next/headers";
import { LANG_COOKIE, asLang } from "./lang";
import { setServerLang } from "./runtime";

/** This device's language, also applied to the server components rendered after the call. */
export async function requestLang() {
  const lang = asLang((await cookies()).get(LANG_COOKIE)?.value);
  setServerLang(lang);
  return lang;
}
