"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Plus } from "lucide-react";
import { resolveMethodLabel } from "@/lib/receipt";
import { GroupedInput } from "../GroupedInput";
import { RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import { readError } from "../xodimlar/shared";
import "./moliya.css";

// New design -> Moliya: shared pieces of the Kassa and Kirim va chiqim pages. Both read the branch's cash book
// through /api/ledger and /api/finance/breakdown, the same endpoints the Old design Moliya uses.

export type LedgerPeriod = "today" | "week" | "month" | "all";

export const LEDGER_PERIODS: [LedgerPeriod, string][] = [
  ["today", "Bugun"],
  ["week", "Hafta"],
  ["month", "Oy"],
  ["all", "Barchasi"],
];

export const PERIOD_TEXT: Record<LedgerPeriod, string> = {
  today: "Bugun",
  week: "Oxirgi 7 kun",
  month: "Oxirgi 30 kun",
  all: "Barcha vaqt",
};

export type LedgerEntry = {
  id: string;
  direction: "IN" | "OUT";
  amount: number;
  method: string;
  category: string | null;
  isPrincipal?: boolean;
  note: string | null;
  createdAt: string;
  saleId?: string | null;
  sale?: {
    id: string;
    canceled: boolean;
    customer: { name: string } | null;
    customAmounts: Record<string, number> | null;
  } | null;
};

export type LedgerBalances = {
  cash: number;
  card: number;
  kassa: number;
  mixed: number;
  creditOutstanding: number;
  pendingSettlements: number;
  totalIn: number;
  totalOut: number;
  expenses: number;
  profit: number;
};

/** What the entry is, in a few words: the sale and its customer, or the category. */
export function entryTitle(entry: LedgerEntry) {
  if (entry.sale) return `Sotuv${entry.sale.customer ? ` · ${entry.sale.customer.name}` : ""}`;
  if (entry.category) return entry.category;
  return entry.direction === "IN" ? "Kirim" : "Chiqim";
}

export function methodLabel(entry: Pick<LedgerEntry, "method" | "sale">) {
  if (entry.method === "CASH") return "Naqd";
  if (entry.method === "CARD") return "Karta";
  return resolveMethodLabel(entry.method, entry.sale?.customAmounts ?? null);
}

export function DirectionBadge({ direction }: { direction: "IN" | "OUT" }) {
  return direction === "IN" ? (
    <span className="badge badge-sm badge-success mo-dir">
      <ArrowDownLeft className="ic" size={12} />
      Kirim
    </span>
  ) : (
    <span className="badge badge-sm badge-danger mo-dir">
      <ArrowUpRight className="ic" size={12} />
      Chiqim
    </span>
  );
}

/**
 * Add or edit a manual cash book entry (income or expense). Sale entries are never edited here: they change only
 * through the sale itself (cancel).
 */
export function LedgerEntryModal({
  open,
  onClose,
  onSaved,
  entry = null,
  defaultDirection = "OUT",
  lockDirection = false,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  entry?: LedgerEntry | null;
  defaultDirection?: "IN" | "OUT";
  lockDirection?: boolean;
}) {
  if (!open) return null;
  return (
    <EntryForm
      key={entry?.id ?? `new-${defaultDirection}`}
      onClose={onClose}
      onSaved={onSaved}
      entry={entry}
      defaultDirection={defaultDirection}
      lockDirection={lockDirection}
    />
  );
}

function EntryForm({
  onClose,
  onSaved,
  entry,
  defaultDirection,
  lockDirection,
}: {
  onClose: () => void;
  onSaved: () => void;
  entry: LedgerEntry | null;
  defaultDirection: "IN" | "OUT";
  lockDirection: boolean;
}) {
  const [direction, setDirection] = useState<"IN" | "OUT">(entry?.direction ?? defaultDirection);
  // "Boshqa manba" (EXTERNAL): an expense the owner paid from his own pocket or another account; it is counted as an
  // expense but leaves the till's cash and the card balance alone. Only for a Chiqim.
  const [method, setMethod] = useState<"CASH" | "CARD" | "EXTERNAL">(
    entry?.method === "CARD" ? "CARD" : entry?.method === "EXTERNAL" ? "EXTERNAL" : "CASH",
  );
  const [amount, setAmount] = useState(entry ? String(entry.amount) : "");
  const [category, setCategory] = useState(entry?.category ?? "");
  const [categories, setCategories] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [note, setNote] = useState(entry?.note ?? "");
  const [principal, setPrincipal] = useState(entry?.isPrincipal ?? false);
  const [saving, setSaving] = useState(false);
  const [amountError, setAmountError] = useState("");
  const [error, setError] = useState("");

  // Categories are the ones already used for this direction; a new one is kept once an entry uses it.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/ledger/categories?direction=${direction}`)
      .then((res) => res.json())
      .then((data) => !cancelled && setCategories(data.categories ?? []))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [direction]);

  const options = [...new Set([...categories, ...(category ? [category] : [])])].sort((a, b) => a.localeCompare(b));

  function addCategory() {
    const name = (newCategory ?? "").trim();
    if (!name) return setNewCategory(null);
    setCategory(options.find((c) => c.toLowerCase() === name.toLowerCase()) ?? name);
    setNewCategory(null);
  }

  async function save() {
    if (!Number(amount)) return setAmountError("Summani kiriting");
    setAmountError("");
    setSaving(true);
    setError("");
    const res = await fetch(entry ? `/api/ledger/${entry.id}` : "/api/ledger", {
      method: entry ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ direction, method, amount: Number(amount), category, note, isPrincipal: principal }),
    });
    setSaving(false);
    if (!res.ok) return setError(await readError(res));
    onSaved();
    onClose();
  }

  const title = entry
    ? direction === "IN"
      ? "Kirimni tahrirlash"
      : "Chiqimni tahrirlash"
    : lockDirection
      ? direction === "IN"
        ? "Kirim qo‘shish"
        : "Xarajat qo‘shish"
      : "Kirim yoki chiqim qo‘shish";

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title={title}
      description="Savdodan tashqari pul harakati: masalan ijara, kommunal to‘lov yoki qo‘shimcha tushum."
      icon={direction === "IN" ? <ArrowDownLeft className="ic" size={20} /> : <ArrowUpRight className="ic" size={20} />}
      iconTone={direction === "IN" ? "success" : "danger"}
      width={520}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            Saqlash
          </button>
        </>
      }
    >
      {!lockDirection && (
        <RfField label="Turi" group>
          <RfSegment
            value={direction}
            onChange={(next) => {
              setDirection(next);
              setCategory("");
              if (next === "IN" && method === "EXTERNAL") setMethod("CASH");
            }}
            ariaLabel="Turi"
            options={[
              ["IN", "Kirim"],
              ["OUT", "Chiqim"],
            ]}
          />
        </RfField>
      )}

      <RfField label="Summa" required error={amountError || undefined}>
        <span className={`control${amountError ? " is-error" : ""}`}>
          <GroupedInput value={amount} onChange={setAmount} autoFocus />
          <span className="addon">so‘m</span>
        </span>
      </RfField>

      <RfField
        label={direction === "OUT" ? "Qayerdan to‘landi" : "To‘lov turi"}
        group
        help={
          method === "EXTERNAL"
            ? "O‘z cho‘ntagingizdan yoki boshqa hisobdan: xarajat sifatida yoziladi, kassa va karta qoldig‘i o‘zgarmaydi."
            : undefined
        }
      >
        <RfSegment
          value={method}
          onChange={setMethod}
          ariaLabel="To‘lov turi"
          options={
            direction === "OUT"
              ? [
                  ["CASH", "Kassadan (naqd)"],
                  ["CARD", "Kartadan"],
                  ["EXTERNAL", "Boshqa manba"],
                ]
              : [
                  ["CASH", "Naqd"],
                  ["CARD", "Karta"],
                ]
          }
        />
      </RfField>

      {direction === "OUT" && (
        <RfField
          label="Chiqim turi"
          group
          help={principal ? "Pul chiqadi, lekin xarajat hisoblanmaydi va foydani kamaytirmaydi." : undefined}
        >
          <RfSegment
            value={principal ? "PRINCIPAL" : "EXPENSE"}
            onChange={(next) => setPrincipal(next === "PRINCIPAL")}
            ariaLabel="Chiqim turi"
            options={[
              ["EXPENSE", "Xarajat"],
              ["PRINCIPAL", "Qarz yoki sarmoya qaytarish"],
            ]}
          />
        </RfField>
      )}

      <RfField label="Toifa" optional>
        {newCategory === null ? (
          <div className="mo-category">
            <RfSelect value={category} onChange={setCategory} ariaLabel="Toifa">
              <option value="">Toifasiz</option>
              {options.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </RfSelect>
            <button type="button" className="btn btn-outline mo-category-add" onClick={() => setNewCategory("")}>
              <Plus className="ic" size={16} />
              Yangi
            </button>
          </div>
        ) : (
          <div className="mo-category">
            <span className="control">
              <input
                autoFocus
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value)}
                placeholder="Masalan: Ijara"
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addCategory();
                  }
                }}
              />
            </span>
            <button type="button" className="btn btn-outline mo-category-add" onClick={addCategory}>
              Qo‘shish
            </button>
          </div>
        )}
      </RfField>

      <RfField label="Izoh" optional>
        <span className="control">
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Qo‘shimcha ma’lumot" />
        </span>
      </RfField>

      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}
