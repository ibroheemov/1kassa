"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus, Search, Trash2, X } from "lucide-react";
import { formatSom } from "@/lib/format";
import { newSaleId, sendSale } from "@/lib/saleRequest";
import { InstallmentModal, type InstallmentTerms } from "../pos/InstallmentModal";
import { RfDrawer, RfField } from "./RfModal";
import { lineTotal, roundQty } from "@/lib/qty";
import { allowsFractions, qtyText, sellableQty } from "@/lib/units";
import { QtyNumberInput, useFractions } from "./QtyInput";

export type ContractCustomer = { id: string; name: string; phone: string | null };

type Product = {
  id: string;
  name: string;
  sku: string;
  price: number;
  onSale: boolean;
  salePrice: number | null;
  stock: number;
  unit: string;
  installmentMarkups: unknown;
};

type Line = { product: Product; qty: number };

const priceOf = (p: Product) => (p.onSale && p.salePrice ? p.salePrice : p.price);

/**
 * A new installment contract started from the Nasiya page: the customer and the goods here, then the same
 * terms dialog as at the till. It is a sale like any other (POST /api/sales), so stock, drawer and shift rules apply.
 */
export function NewContract({
  customers,
  onClose,
  onCreated,
}: {
  customers: ContractCustomer[];
  onClose: () => void;
  onCreated: (saleId: string) => void;
}) {
  const [customer, setCustomer] = useState<ContractCustomer | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; products: Product[] } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState("");
  // The contract's sale id, the same for every try, so trying again never saves it twice.
  const saleIdRef = useRef<string | null>(null);

  const q = query.trim();
  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products?q=${encodeURIComponent(q)}&status=available&take=6`, { signal: controller.signal });
        const data = await res.json();
        setFound({ query: q, products: data.products ?? [] });
      } catch {
        // Superseded by the next keystroke.
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);
  const results = q && found?.query === q ? found.products : null;

  const cq = customerQuery.trim().toLowerCase();
  const matches = cq ? customers.filter((c) => `${c.name} ${c.phone ?? ""}`.toLowerCase().includes(cq)).slice(0, 6) : [];
  const customerName = adding ? name.trim() || null : (customer?.name ?? null);
  const fractions = useFractions();
  const total = lines.reduce((sum, l) => sum + lineTotal(priceOf(l.product), l.qty), 0);

  const setQty = (id: string, qty: (now: number) => number) =>
    setLines((prev) => prev.map((l) => (l.product.id === id ? { ...l, qty: Math.min(sellableQty(l.product, fractions), roundQty(qty(l.qty))) } : l)));

  function add(product: Product) {
    const most = sellableQty(product, fractions);
    if (most <= 0) return setError(`${product.name}: omborda boshqa yo‘q (${qtyText(product.stock, product.unit)} bor)`);
    setLines((prev) =>
      prev.some((l) => l.product.id === product.id)
        ? prev.map((l) => (l.product.id === product.id ? { ...l, qty: roundQty(Math.min(most, l.qty + 1)) } : l))
        : [...prev, { product, qty: Math.min(most, 1) }],
    );
    setQuery("");
    setError("");
  }

  // Stepping down stops at one; less than that is typed.
  const change = (id: string, delta: number) => setQty(id, (now) => (delta < 0 ? Math.max(Math.min(now, 1), now + delta) : now + delta));

  function next() {
    if (!customerName) return setError("Mijozni tanlang yoki yangi mijoz kiriting");
    if (!lines.length) return setError("Mahsulot qo‘shing");
    setError("");
    setTerms(true);
  }

  /** Resolves to the server's refusal, or "" once the contract is saved. */
  async function create(chosen: InstallmentTerms) {
    let customerId = customer?.id;
    if (adding) {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim() }),
      }).catch(() => null);
      const data = await res?.json().catch(() => ({}));
      if (!res?.ok) return (data?.error as string) ?? "Mijozni saqlab bo‘lmadi";
      // Picked from now on, so a refused sale doesn't save the same customer twice.
      customerId = data.customer.id;
      setCustomer(data.customer);
      setAdding(false);
    }
    const answer = await sendSale((saleIdRef.current ??= newSaleId()), {
      items: lines.map((l) => ({ productId: l.product.id, qty: l.qty, unitPrice: priceOf(l.product) })),
      paymentMethod: "CREDIT",
      customerId,
      cashAmount: chosen.downMethod === "CASH" ? chosen.downPayment : 0,
      cardAmount: chosen.downMethod === "CARD" ? chosen.downPayment : 0,
      installment: { months: chosen.months, firstDueDate: chosen.firstDueDate, markupPercent: chosen.markupPercent },
    });
    if (!answer.ok) {
      if (answer.saved) saleIdRef.current = null;
      return answer.error;
    }
    onCreated(answer.data.saleId);
    return "";
  }

  if (terms) {
    return (
      <InstallmentModal
        lines={lines.map((l) => ({ unitPrice: priceOf(l.product), qty: l.qty, markups: l.product.installmentMarkups }))}
        discount={0}
        customerName={customerName}
        onClose={() => setTerms(false)}
        onSubmit={create}
      />
    );
  }

  return (
    <RfDrawer
      onClose={onClose}
      onSubmit={next}
      title="Yangi shartnoma"
      width={560}
      footer={
        <>
          <button type="button" className="btn btn-outline btn-lg" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" className="btn btn-primary btn-lg">
            Davom etish
          </button>
        </>
      }
    >
      <div className="field">
        <span className="label">
          Mijoz<span className="req">*</span>
        </span>
        {customer && !adding ? (
          <div className="panel ins-picked">
            <div>
              <b>{customer.name}</b>
              <span>{customer.phone ?? "Telefon yo‘q"}</span>
            </div>
            <button type="button" className="x-btn" onClick={() => setCustomer(null)} aria-label="Boshqa mijoz">
              <X className="ic" size={16} />
            </button>
          </div>
        ) : adding ? (
          <>
            <div className="rfm-grid-2">
              <span className="control">
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ism" aria-label="Mijoz ismi" />
              </span>
              <span className="control">
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" aria-label="Telefon" />
              </span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm ins-link" onClick={() => setAdding(false)}>
              Mavjud mijozni tanlash
            </button>
          </>
        ) : (
          <>
            <span className="control">
              <Search className="ic" size={16} />
              <input
                autoFocus
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (matches[0]) setCustomer(matches[0]);
                }}
                placeholder="Ism yoki telefon"
                aria-label="Mijoz qidirish"
              />
            </span>
            {matches.map((c) => (
              <button
                key={c.id}
                type="button"
                className="ins-result"
                onClick={() => {
                  setCustomer(c);
                  setCustomerQuery("");
                  setError("");
                }}
              >
                <b>{c.name}</b>
                <span>{c.phone}</span>
              </button>
            ))}
            <button
              type="button"
              className="btn btn-ghost btn-sm ins-link"
              onClick={() => {
                setName(customerQuery.trim());
                setAdding(true);
              }}
            >
              <Plus className="ic" size={14} />
              Yangi mijoz
            </button>
          </>
        )}
      </div>

      <RfField label="Mahsulot" required group>
        <span className="control">
          <Search className="ic" size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter (a barcode scanner ends with it) adds the first match instead of moving on.
              if (e.key !== "Enter" || !query.trim()) return;
              e.preventDefault();
              if (results?.[0]) add(results[0]);
            }}
            placeholder="Nomi yoki shtrix kodi"
            aria-label="Mahsulot qidirish"
          />
        </span>
        {results && results.length === 0 && <span className="help">Mahsulot topilmadi</span>}
        {results?.map((p) => (
          <button key={p.id} type="button" className="ins-result" onClick={() => add(p)}>
            <b>{p.name}</b>
            <span>
              {formatSom(priceOf(p))} · qoldiq {qtyText(p.stock, p.unit)}
            </span>
          </button>
        ))}
      </RfField>

      {lines.length > 0 && (
        <ul className="ins-schedule">
          {lines.map((l) => (
            <li key={l.product.id}>
              <span>{l.product.name}</span>
              <span className="ins-qty">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => change(l.product.id, -1)} aria-label="Kamaytirish">
                  <Minus size={14} />
                </button>
                {fractions && allowsFractions(l.product.unit) ? (
                  <QtyNumberInput
                    className="mono"
                    unit={l.product.unit}
                    value={l.qty}
                    onChange={(qty) => setQty(l.product.id, () => qty)}
                    aria-label={`${l.product.name} miqdori`}
                  />
                ) : (
                  <b className="mono">{l.qty}</b>
                )}
                <button type="button" className="btn btn-outline btn-sm" onClick={() => change(l.product.id, 1)} aria-label="Ko‘paytirish">
                  <Plus size={14} />
                </button>
              </span>
              <b className="mono">{formatSom(lineTotal(priceOf(l.product), l.qty))}</b>
              <button
                type="button"
                className="x-btn"
                onClick={() => setLines((prev) => prev.filter((x) => x.product.id !== l.product.id))}
                aria-label="O‘chirish"
              >
                <Trash2 className="ic" size={16} />
              </button>
            </li>
          ))}
          <li>
            <span>Jami (ustamasiz)</span>
            <b className="mono">{formatSom(total)}</b>
          </li>
        </ul>
      )}

      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfDrawer>
  );
}
