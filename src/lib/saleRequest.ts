// Sending a sale from a screen: every sale carries an id made here, which the server saves only once.

const LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789";

/** A fresh sale id: 25 lower-case letters and digits, starting with a letter. */
export function newSaleId() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return "s" + Array.from(bytes, (byte) => LETTERS[byte % LETTERS.length]).join("");
}

export type SaleAnswer =
  | { ok: true; data: { saleId: string; total?: number; items?: { name: string; qty: number; unit?: string; price: number }[] } }
  /** `lost`: the sale may or may not be saved. `saved`: this id already belongs to a saved sale that differs. */
  | { ok: false; error: string; lost?: boolean; saved?: boolean };

const LOST = "Serverdan javob kelmadi. Yana bosing: savdo ikki marta saqlanmaydi";

/** How long a till that can sell offline waits before it turns to that. */
const PATIENCE_MS = 12_000;

export async function sendSale(id: string, sale: Record<string, unknown>, canWait = false): Promise<SaleAnswer> {
  try {
    const res = await fetch("/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...sale, id }),
      signal: canWait ? AbortSignal.timeout(PATIENCE_MS) : undefined,
    });
    if (res.status >= 500) return { ok: false, error: LOST, lost: true };
    const data = await res.json();
    // Something else answering in the server's place is no answer.
    if (res.ok) return data?.saleId === id ? { ok: true, data } : { ok: false, error: LOST, lost: true };
    return { ok: false, error: data.error ?? "Xatolik yuz berdi", saved: data.saved === true };
  } catch {
    return { ok: false, error: LOST, lost: true };
  }
}

// A sale whose answer was lost is often tried again after a reload, from the draft the cart was saved as. The id is
// remembered under that draft, so the second try is still the same sale.
const KEY = "savdo_unanswered_sales";
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

type Unanswered = Record<string, { saleId: string; at: number }>;

function read(): Unanswered {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Unanswered;
    return Object.fromEntries(Object.entries(all).filter(([, entry]) => Date.now() - entry.at < KEEP_MS));
  } catch {
    return {};
  }
}

export function rememberUnanswered(draftId: string, saleId: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [draftId]: { saleId, at: Date.now() } }));
  } catch {
    // Storage is full or off: the id still holds while the page stays open.
  }
}

export const unansweredSaleId = (draftId: string): string | null => read()[draftId]?.saleId ?? null;
