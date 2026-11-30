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

function tone(
  c: AudioContext,
  start: number,
  frequency: number,
  length: number,
  volume: number,
  type: OscillatorType = "sine"
) {
  const osc = c.createOscillator();
  osc.type = type;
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

const SCAN_BEEP_URL = "/sounds/scan-beep.mp3";
let scanAudio: HTMLAudioElement | null = null;

function scanAudioElement() {
  if (typeof window === "undefined") return null;
  if (!scanAudio) {
    scanAudio = new Audio(SCAN_BEEP_URL);
    scanAudio.preload = "auto";
  }
  return scanAudio;
}

/** Start loading the scan sound ahead of time, so the first beep is instant. */
export function preloadScanBeep() {
  scanAudioElement()?.load();
}

// Fallback when the sound file cannot be played: a short sharp tone.
function synthScanBeep() {
  try {
    const c = audioContext();
    if (!c) return;
    if (c.state === "suspended") void c.resume();
    tone(c, c.currentTime, 2400, 0.12, 0.1, "square");
  } catch {
    // audio not available in this environment
  }
}

/** Store-scanner beep for a successful barcode scan (public/sounds/scan-beep.mp3). */
export function playScanBeep() {
  try {
    const audio = scanAudioElement();
    if (!audio) return;
    audio.currentTime = 0;
    void audio.play().catch(synthScanBeep);
  } catch {
    synthScanBeep();
  }
}

/** Two falling low buzzes: a scanned code that matches no product. */
export function playScanErrorSound() {
  try {
    const c = audioContext();
    if (!c) return;
    if (c.state === "suspended") void c.resume();
    const t = c.currentTime;
    tone(c, t, 330, 0.14, 0.12, "sawtooth");
    tone(c, t + 0.17, 220, 0.24, 0.12, "sawtooth");
  } catch {
    // audio not available in this environment
  }
}
