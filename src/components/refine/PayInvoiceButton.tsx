"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, X } from "lucide-react";
import { formatSom } from "@/lib/format";

export type PaySession = { id: string; amount: number; expiresAt: string; card: { number: string; holderName: string } };
export type PayState = "idle" | "loading" | "waiting" | "paid" | "expired";

/** Copies a card number or amount (spaces dropped) and says so for a moment. */
export function CopyButton({ text, className = "btn btn-ghost btn-sm" }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        void navigator.clipboard.writeText(text.replace(/\s/g, ""));
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="ic" size={14} /> : <Copy className="ic" size={14} />}
      {copied ? "Nusxalandi" : "Nusxalash"}
    </button>
  );
}

/**
 * The card-transfer payment: `start` reserves a card for a few minutes with the exact amount, then it checks every
 * 4 seconds whether the transfer arrived. Without an invoiceId it pays the next month ahead.
 */
export function useBillingPayment(invoiceId?: string) {
  const [session, setSession] = useState<PaySession | null>(null);
  const [state, setState] = useState<PayState>("idle");
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  // Seconds the card was reserved for, to draw how much time is left.
  const [totalSeconds, setTotalSeconds] = useState(0);
  const router = useRouter();

  async function start() {
    setState("loading");
    setError("");
    const res = await fetch("/api/billing/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(invoiceId ? { invoiceId } : { early: true }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Xatolik");
      setState("idle");
      return;
    }
    const startedAt = Date.now();
    setNow(startedAt);
    setTotalSeconds(Math.max(1, Math.round((new Date(data.expiresAt).getTime() - startedAt) / 1000)));
    setSession(data);
    setState("waiting");
  }

  // Countdown, and a check every 4 seconds whether the payment arrived.
  useEffect(() => {
    if (state !== "waiting" || !session) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(async () => {
      const res = await fetch(`/api/billing/pay/${session.id}`);
      const data = (await res.json().catch(() => ({}))) as { state?: string };
      if (data.state === "paid") {
        setState("paid");
        // Let the confirmation show before the page refresh removes the paid invoice (and this screen with it).
        window.setTimeout(() => router.refresh(), 3000);
      } else if (data.state === "expired") {
        setState("expired");
      }
    }, 4000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [state, session, router]);

  /** Gives the reserved card back (if still waiting) and returns to the start. */
  async function close() {
    if (state === "waiting" && session) await fetch(`/api/billing/pay/${session.id}`, { method: "DELETE" });
    setSession(null);
    setState("idle");
  }

  const secondsLeft = session ? Math.max(0, Math.round((new Date(session.expiresAt).getTime() - now) / 1000)) : 0;
  return { state, session, error, secondsLeft, totalSeconds, start, close };
}

/** "4:57" */
export const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * "To'lash": reserves a card for a few minutes, shows it with the exact amount, and waits for the transfer.
 * Without an invoiceId it pays the next month ahead ("Oldindan to'lash").
 */
export function PayInvoiceButton({ invoiceId, label = "To‘lash" }: { invoiceId?: string; label?: string }) {
  const { state, session, error, secondsLeft, start, close } = useBillingPayment(invoiceId);

  if (state === "idle" || state === "loading") {
    return (
      <div className="flex flex-col gap-1">
        <button type="button" className="btn btn-primary" onClick={() => void start()} disabled={state === "loading"}>
          {state === "loading" && <Loader2 className="ic sz-spin" size={16} />}
          {label}
        </button>
        {error && <span className="t-body-sm" style={{ color: "var(--danger-text)" }}>{error}</span>}
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: "var(--sp-5)", display: "flex", flexDirection: "column", gap: "var(--sp-3)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)" }}>
        <b style={{ flex: 1 }}>
          {state === "paid" ? "To‘lov qabul qilindi" : state === "expired" ? "Vaqt tugadi" : "Kartaga o‘tkazing"}
        </b>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void close()} aria-label="Yopish">
          <X className="ic" size={16} />
        </button>
      </div>

      {state === "waiting" && session && (
        <>
          <p className="t-body-sm">
            Aynan shu summani shu kartaga <b>{mmss(secondsLeft)}</b> ichida
            o‘tkazing. To‘lov kelishi bilan bu yerda tasdiqlanadi.
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)" }}>
            <span style={{ fontFamily: "var(--font-mono, monospace)", fontSize: 20, fontWeight: 600, flex: 1 }}>{session.card.number}</span>
            <CopyButton text={session.card.number} />
          </div>
          <span className="t-body-sm">{session.card.holderName}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)" }}>
            <span style={{ fontSize: 18, fontWeight: 600, flex: 1 }}>{formatSom(session.amount)}</span>
            <CopyButton text={String(session.amount)} />
          </div>
          <span className="t-body-sm" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Loader2 className="ic sz-spin" size={14} /> To‘lov kutilmoqda…
          </span>
        </>
      )}
      {state === "paid" && <p className="t-body-sm">Rahmat! Obuna uzaytirildi.</p>}
      {state === "expired" && (
        <>
          <p className="t-body-sm">
            Agar pulni o‘tkazgan bo‘lsangiz, xavotir olmang: to‘lov baribir tekshiriladi va bir necha daqiqada hisobga olinadi.
            Hali o‘tkazmagan bo‘lsangiz, qayta boshlang.
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => void start()}>
            Qayta boshlash
          </button>
        </>
      )}
    </div>
  );
}
