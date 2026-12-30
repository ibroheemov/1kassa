import { deleteDeviceCopy, readDeviceCopy } from "./deviceCopy";
import { tr } from "./i18n/runtime";
import { startTill, tillState, tryNow, waitingSales } from "./till";
import { deleteKeptCarts } from "./tillCart";

/**
 * Ends the session and removes what this device kept for the person; resolves to where to go next, or to null when
 * they have to stay (and were told why). Unsent sales stay in the queue whatever happens.
 */
export async function signOut(): Promise<string | null> {
  if (!tillState().owner) {
    // The sale screen hasn't been opened since this page loaded; the copy tells who works at this till.
    const copy = await readDeviceCopy();
    if (copy) await startTill(copy.owner, true);
  } else if (waitingSales(tillState()).length) await tryNow();
  const { paused } = tillState();
  const unsent = waitingSales(tillState()).length;
  // While sending is paused only signing in again, or paying, can help, so nobody is kept here.
  if (unsent && !paused) {
    window.alert(tr("Yuborilmagan savdolar bor. Internet ulangach, ular yuborilgandan keyin chiqing"));
    return null;
  }
  let redirect: string | undefined;
  try {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (res.status >= 500) throw new Error(String(res.status));
    redirect = ((await res.json().catch(() => ({}))) as { redirect?: string }).redirect;
  } catch {
    window.alert(tr("Chiqib bo'lmadi: server bilan aloqa yo'q"));
    return null;
  }
  await deleteDeviceCopy();
  await deleteKeptCarts();
  return redirect ?? "/login";
}
