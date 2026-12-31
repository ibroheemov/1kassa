"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Delete, LockKeyhole, ScanLine } from "lucide-react";
import { openWithPin, PIN_LENGTH, pinWait, removePin } from "@/lib/pin";
import { signOut } from "@/lib/signOut";
import "./pin-lock.css";

/** Over a page behind the PIN until it is typed. `saleHref` leads to the sale screen, which needs none. */
export function PinLock({ userId, saleHref }: { userId: string; saleHref: string }) {
  const [digits, setDigits] = useState("");
  const [wrong, setWrong] = useState(false);
  const [wait, setWait] = useState(0);
  const [asked, setAsked] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  useEffect(() => {
    const tick = () => setWait(pinWait(userId));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 500);
    input.current?.focus();
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [userId]);

  async function type(text: string) {
    const next = text.replace(/\D/g, "").slice(0, PIN_LENGTH);
    if (busy.current || wait) return;
    setWrong(false);
    setDigits(next);
    if (next.length < PIN_LENGTH) return;
    busy.current = true;
    const right = await openWithPin(userId, next).catch(() => false);
    busy.current = false;
    if (right) return;
    setDigits("");
    setWrong(true);
    setWait(pinWait(userId));
  }

  // The password signs them in again, and then the PIN is gone.
  async function forgotten() {
    if (!asked) return setAsked(true);
    setLeaving(true);
    const next = await signOut();
    if (!next) return setLeaving(false);
    removePin();
    window.location.assign(next);
  }

  const saleLink = (
    <>
      <ScanLine size={20} aria-hidden="true" />
      Yangi sotuv
    </>
  );
  return (
    <div className="pl-over" role="dialog" aria-modal="true" aria-labelledby="pl-title">
      <div className="pl-card">
        <span className="pl-ic" aria-hidden="true">
          <LockKeyhole size={30} />
        </span>
        <h2 id="pl-title">PIN kodni kiriting</h2>
        <p className={wrong || wait ? "is-wrong" : ""} role="status">
          {wait ? `Juda ko‘p xato. ${wait} soniya kuting` : wrong ? "PIN noto‘g‘ri" : "Bu bo‘lim PIN bilan himoyalangan"}
        </p>
        <label className="pl-dots">
          <input
            ref={input}
            type="password"
            inputMode="none"
            autoComplete="off"
            aria-label="PIN kod"
            value={digits}
            disabled={wait > 0}
            onChange={(event) => void type(event.target.value)}
          />
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <i key={i} className={i < digits.length ? "is-on" : ""} aria-hidden="true" />
          ))}
        </label>
        <div className="pl-keys">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0"].map((key) =>
            key ? (
              <button type="button" key={key} disabled={wait > 0} onClick={() => void type(digits + key)}>
                {key}
              </button>
            ) : (
              <span key="gap" />
            ),
          )}
          <button type="button" disabled={wait > 0} onClick={() => void type(digits.slice(0, -1))} aria-label="O‘chirish">
            <Delete size={24} aria-hidden="true" />
          </button>
        </div>
        {saleHref.startsWith("#") ? (
          <a className="pl-sale" href={saleHref}>
            {saleLink}
          </a>
        ) : (
          <Link className="pl-sale" href={saleHref}>
            {saleLink}
          </Link>
        )}
        {asked && <p>Tizimdan chiqasiz. Parol bilan qayta kirganingizda PIN o‘chgan bo‘ladi.</p>}
        <button type="button" className="pl-forgot" onClick={() => void forgotten()} disabled={leaving}>
          {asked ? "Ha, chiqish" : "PIN kodni unutdim"}
        </button>
      </div>
    </div>
  );
}
