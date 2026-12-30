"use client";

import { useEffect, useSyncExternalStore } from "react";
import { PIN_COOKIE } from "./pinCookie";

// A PIN asked for on every page but the sale screen, chosen per device and person. It keeps passers-by from the
// numbers on a till others sell at. It is no protection from someone who knows computers: all of it lies in the
// browser, and four digits can be tried out. The sale screen stays open so that nobody is ever kept from selling.

const KEY = "savdo_pin";
/** When a page behind the PIN was last used. */
const USED_KEY = "savdo_pin_used";
const EVENT = "savdo-pin-change";

export const PIN_LENGTH = 4;
/** Minutes without use before it is asked for again. */
export const PIN_AFTER = [1, 5, 15, 30] as const;

const TRIES = 5;
const WAIT_MS = 60_000;

type Pin = { userId: string; salt: string; hash: string; minutes: number; misses: number; waitUntil: number };

function saved(userId: string): Pin | null {
  try {
    const pin = JSON.parse(localStorage.getItem(KEY) ?? "null") as Pin | null;
    return pin?.userId === userId ? pin : null;
  } catch {
    return null;
  }
}

function save(pin: Pin) {
  localStorage.setItem(KEY, JSON.stringify(pin));
  window.dispatchEvent(new Event(EVENT));
}

async function hashOf(digits: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(digits), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 200_000 }, key, 256);
  return [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function markUsed() {
  localStorage.setItem(USED_KEY, String(Date.now()));
  window.dispatchEvent(new Event(EVENT));
}

export async function setPin(userId: string, digits: string, minutes: number) {
  const salt = crypto.randomUUID();
  save({ userId, salt, hash: await hashOf(digits, salt), minutes, misses: 0, waitUntil: 0 });
  // Tells the server to send the page hidden, or it would show for a moment before the lock is drawn.
  document.cookie = `${PIN_COOKIE}=${encodeURIComponent(userId)}; path=/; max-age=${400 * 86_400}; samesite=lax`;
  markUsed();
}

export function setPinMinutes(userId: string, minutes: number) {
  const pin = saved(userId);
  if (pin) save({ ...pin, minutes });
}

export function removePin() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(USED_KEY);
  document.cookie = `${PIN_COOKIE}=; path=/; max-age=0`;
  window.dispatchEvent(new Event(EVENT));
}

/** Seconds left to wait after too many wrong tries; 0 when one may try. */
export function pinWait(userId: string) {
  const until = saved(userId)?.waitUntil ?? 0;
  const left = until - Date.now();
  // A clock set back must not lock anyone out for longer than the wait itself.
  return left > 0 && left <= WAIT_MS ? Math.ceil(left / 1000) : 0;
}

/** Opens the pages when the PIN is right; false when it isn't. */
export async function openWithPin(userId: string, digits: string): Promise<boolean> {
  const pin = saved(userId);
  if (!pin) return true;
  if (pinWait(userId)) return false;
  if ((await hashOf(digits, pin.salt)) === pin.hash) {
    save({ ...pin, misses: 0, waitUntil: 0 });
    markUsed();
    return true;
  }
  const misses = pin.misses + 1;
  save({ ...pin, misses, waitUntil: misses >= TRIES ? Date.now() + WAIT_MS : 0 });
  return false;
}

function isLocked(userId: string) {
  const pin = saved(userId);
  if (!pin) return false;
  const idle = Date.now() - (Number(localStorage.getItem(USED_KEY)) || 0);
  return idle > pin.minutes * 60_000 || idle < -60_000;
}

function subscribe(onChange: () => void) {
  // Time passing locks too, and a window's timers are held back while it is hidden.
  const timer = setInterval(onChange, 2_000);
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** The PIN's minutes on this device for this person, or null when there is none. */
export const usePinMinutes = (userId: string) => useSyncExternalStore(subscribe, () => saved(userId)?.minutes ?? null, () => null);

const USES = ["pointerdown", "keydown", "wheel", "touchmove"] as const;

/**
 * Whether the page must be hidden. `behind`: it is one of those the PIN is for. `atFirst` is the server's guess (the
 * cookie), used until the browser has read what is really set. Using a page keeps it open; the sale screen does not.
 */
export function usePinLock(userId: string, behind: boolean, atFirst: boolean) {
  const locked = useSyncExternalStore(subscribe, () => isLocked(userId), () => atFirst) && behind;
  useEffect(() => {
    if (!behind || locked) return;
    let last = 0;
    const used = () => {
      if (Date.now() - last < 5_000 || !saved(userId) || isLocked(userId)) return;
      last = Date.now();
      markUsed();
    };
    for (const name of USES) window.addEventListener(name, used, { passive: true });
    return () => {
      for (const name of USES) window.removeEventListener(name, used);
    };
  }, [userId, behind, locked]);
  return locked;
}
