"use client";

import { useState } from "react";
import { Clock, Minus, Plus, ScanBarcode, Search, Trash2 } from "lucide-react";
import { som } from "../content";
import { Sample } from "../parts/Sample";

const PRODUCTS = [
  { id: "daz", name: "Dazmol 2200 Vt", code: "DZ2200", price: 250_000 },
  { id: "fen", name: "Fen 1800 Vt", code: "FN1800", price: 190_000 },
  { id: "ter", name: "Choy termos 9910", code: "TRM9910", price: 70_000 },
  { id: "ble", name: "Blender shisha idishli", code: "BL7007", price: 170_000 },
  { id: "dre", name: "Drel 550 Vt", code: "DR550", price: 280_000 },
  { id: "gaz", name: "Gaz plita 2 xonalik", code: "GP200", price: 180_000 },
];

const METHODS = ["Naqd", "Karta", "Nasiya", "Aralash"] as const;
type Method = (typeof METHODS)[number];

export function PosDemo() {
  const [cart, setCart] = useState<Record<string, number>>({ fen: 1, ter: 2 });
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<Method>("Naqd");
  const [scan, setScan] = useState(0);
  const [done, setDone] = useState(false);

  const lines = PRODUCTS.filter((p) => cart[p.id]).map((p) => ({ ...p, qty: cart[p.id] }));
  const total = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const cash = Math.round(total / 2 / 1000) * 1000;
  const needle = query.trim().toLowerCase();
  const found = PRODUCTS.filter((p) => !needle || `${p.name} ${p.code}`.toLowerCase().includes(needle));

  function change(id: string, delta: number) {
    setDone(false);
    setCart((prev) => ({ ...prev, [id]: Math.max(0, Math.min(99, (prev[id] ?? 0) + delta)) }));
  }

  return (
    <div className="lp-pos">
      <div className="lp-pos-catalog">
        <div className="lp-pos-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nomi yoki artikuli"
            aria-label="Namunaviy mahsulotlardan qidirish"
          />
          <button
            type="button"
            onClick={() => {
              const next = PRODUCTS[scan % PRODUCTS.length];
              change(next.id, 1);
              setScan(scan + 1);
            }}
          >
            <ScanBarcode size={17} aria-hidden="true" /> Skanerlash
          </button>
        </div>
        <ul className="lp-pos-products">
          {found.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => change(p.id, 1)} data-in={Boolean(cart[p.id])}>
                <span>{p.name}</span>
                <small className="lp-num">{p.code}</small>
                <b className="lp-num">{som(p.price)}</b>
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="lp-pos-none">Bunday mahsulot yo‘q</li>}
        </ul>
        <div className="lp-pos-meta">
          <Sample />
          <span><i data-on="true" /> Kassa 1 · smena ochiq</span>
          <span><i data-on="true" /> Kassa 2 · smena ochiq</span>
          <span><Clock size={14} aria-hidden="true" /> 2 ta kechiktirilgan sotuv</span>
        </div>
      </div>

      <div className="lp-receipt lp-pos-check">
        <div className="lp-pos-check-head">
          <b>Chek <Sample /></b>
          <button type="button" onClick={() => { setCart({}); setDone(false); }} disabled={!lines.length}>
            <Trash2 size={14} aria-hidden="true" /> Tozalash
          </button>
        </div>
        <ul className="lp-pos-lines">
          {lines.map((l) => (
            <li key={l.id}>
              <span>{l.name}</span>
              <span className="lp-qty">
                <button type="button" onClick={() => change(l.id, -1)} aria-label={`${l.name}: kamaytirish`}>
                  <Minus size={13} />
                </button>
                <em className="lp-num">{l.qty}</em>
                <button type="button" onClick={() => change(l.id, 1)} aria-label={`${l.name}: ko‘paytirish`}>
                  <Plus size={13} />
                </button>
              </span>
              <b className="lp-num">{som(l.price * l.qty)}</b>
            </li>
          ))}
          {!lines.length && <li className="lp-pos-none">Savat bo‘sh. Mahsulotni bosing.</li>}
        </ul>

        <div className="lp-pos-total" aria-live="polite">
          <span>Jami</span>
          <b className="lp-num">{som(total)} so‘m</b>
        </div>

        <fieldset className="lp-methods">
          <legend className="lp-sr">To‘lov turi</legend>
          {METHODS.map((m) => (
            <button key={m} type="button" aria-pressed={method === m} onClick={() => { setMethod(m); setDone(false); }}>
              {m}
            </button>
          ))}
        </fieldset>

        <p className="lp-pos-hint">
          {method === "Naqd" && "Qaytim avtomatik hisoblanadi."}
          {method === "Karta" && "Tushum karta hisobiga yoziladi."}
          {method === "Nasiya" && "3, 6 yoki 12 oylik jadval tuziladi."}
          {method === "Aralash" && `Naqd ${som(cash)} + karta ${som(total - cash)}`}
        </p>

        <button type="button" className="lp-btn lp-btn-blue lp-pos-pay" disabled={!total} onClick={() => setDone(true)}>
          {done ? "Sotildi ✓ Ombor yangilandi" : "To‘lovni qabul qilish"}
        </button>
      </div>
    </div>
  );
}
