"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { som } from "../content";
import { Sample } from "../parts/Sample";

const BRANCHES = [
  { name: "Chilonzor", role: "Asosiy filial", staff: 6, drawers: 2, sales: 18_540_000 },
  { name: "Sergeli", role: "2-filial", staff: 4, drawers: 1, sales: 11_270_000 },
  { name: "Yunusobod", role: "3-filial", staff: 3, drawers: 1, sales: 7_905_000 },
];

const PRODUCTS = [
  { name: "Fen 1800 Vt", price: 205_000, stock: [14, 1, 6] },
  { name: "Dazmol 2200 Vt", price: 250_000, stock: [9, 7, 0] },
  { name: "Choy termos 9910", price: 70_000, stock: [2, 31, 12] },
];

const MOVE = 3;

export function BranchDemo() {
  const [pick, setPick] = useState(0);
  const [stocks, setStocks] = useState(() => PRODUCTS.map((p) => p.stock));
  const [last, setLast] = useState<{ from: number; to: number; qty: number } | null>(null);

  const stock = stocks[pick];
  const from = stock.indexOf(Math.max(...stock));
  const to = stock.indexOf(Math.min(...stock));
  const qty = Math.min(MOVE, Math.floor((stock[from] - stock[to]) / 2));

  function transfer() {
    setStocks((all) => all.map((row, p) => (p !== pick ? row : row.map((v, i) => v + (i === to ? qty : i === from ? -qty : 0)))));
    setLast({ from, to, qty });
  }

  return (
    <div className="lp-branches">
      <div className="lp-catalog">
        <span>Umumiy katalog <Sample /></span>
        <div role="group" aria-label="Mahsulotni tanlang">
          {PRODUCTS.map((p, i) => (
            <button key={p.name} type="button" aria-pressed={pick === i} onClick={() => { setPick(i); setLast(null); }}>
              <b>{p.name}</b>
              <small className="lp-num">{som(p.price)} so‘m</small>
            </button>
          ))}
        </div>
      </div>

      <ul className="lp-shops">
        {BRANCHES.map((b, i) => (
          <li key={b.name} className="lp-glass" data-role={last?.to === i ? "to" : last?.from === i ? "from" : undefined}>
            <div className="lp-shop-body">
              <h3>{b.name}</h3>
              <p>{b.role}</p>
              <div className="lp-shop-stock" data-low={stock[i] <= 2}>
                <b className="lp-num">{stock[i]}</b>
                <span>dona omborda</span>
              </div>
              <dl>
                <div><dt>Bugungi savdo</dt><dd className="lp-num">{som(b.sales)}</dd></div>
                <div><dt>Xodimlar</dt><dd className="lp-num">{b.staff}</dd></div>
                <div><dt>Kassalar</dt><dd className="lp-num">{b.drawers}</dd></div>
              </dl>
            </div>
          </li>
        ))}
      </ul>

      <div className="lp-transfer">
        <p aria-live="polite">
          {last ? (
            <>O‘tkazildi: {last.qty} dona, {BRANCHES[last.from].name} <ArrowRight size={16} aria-label="dan" /> {BRANCHES[last.to].name}. Ikkala filial qoldig‘i yangilandi.</>
          ) : qty > 0 ? (
            <>{BRANCHES[to].name}da kam qoldi. {BRANCHES[from].name}da ortiqcha bor.</>
          ) : (
            <>Qoldiqlar teng taqsimlandi.</>
          )}
        </p>
        <button type="button" className="lp-btn lp-btn-ink" onClick={transfer} disabled={qty <= 0}>
          {qty > 0 ? `${qty} dona o‘tkazish` : "O‘tkazish shart emas"}
        </button>
      </div>
    </div>
  );
}
