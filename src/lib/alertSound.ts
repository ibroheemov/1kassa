let ctx: AudioContext | null = null;

function audioContext() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
  }
  return ctx;
}

/** Browsers keep audio muted until the page has been clicked once: call this from a user-gesture listener. */
export function unlockAlertSound() {
  const c = audioContext();
  if (c && c.state === "suspended") void c.resume();
}

function tone(c: AudioContext, start: number, frequency: number, length: number, volume: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.connect(gain);
  gain.connect(c.destination);
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  osc.start(start);
  osc.stop(start + length);
}

/** "soft" = single beep (new order), "reminder" = double beep, "urgent" = louder triple beep (overdue). */
export function playAlertSound(kind: "soft" | "reminder" | "urgent" = "soft") {
  try {
    const c = audioContext();
    if (!c) return;
    if (c.state === "suspended") void c.resume();
    const t = c.currentTime;
    if (kind === "soft") tone(c, t, 880, 0.4, 0.15);
    else if (kind === "reminder") {
      tone(c, t, 880, 0.25, 0.2);
      tone(c, t + 0.35, 1100, 0.25, 0.2);
    } else {
      tone(c, t, 1000, 0.25, 0.35);
      tone(c, t + 0.35, 1000, 0.25, 0.35);
      tone(c, t + 0.7, 1250, 0.4, 0.35);
    }
  } catch {
    // audio not available in this environment
  }
}
