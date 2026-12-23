import toast from "@/lib/i18n/toast";
import { playScanErrorSound } from "./alertSound";

/**
 * A scanned code matched no product: error toast plus error sound. One toast at a time, so repeated scans don't stack.
 * `soundDelayMs` holds the sound back, e.g. so a hardware scanner's own beep can finish first.
 */
export function notifyScanNotFound(code: string, soundDelayMs = 0) {
  if (soundDelayMs > 0) window.setTimeout(playScanErrorSound, soundDelayMs);
  else playScanErrorSound();
  toast.error(`"${code}" kodli mahsulot topilmadi`, { id: "scan-not-found" });
}
