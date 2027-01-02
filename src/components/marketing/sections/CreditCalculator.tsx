"use client";

import { useState } from "react";
import { som } from "../content";
import { Sample } from "../parts/Sample";

// Example markups. In the product each store sets its own for 3, 6 and 12 months.
const MARKUPS = { 3: 10, 6: 18, 12: 32 } as const;
type Months = keyof typeof MARKUPS;
const MONTH_NAMES = ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];

export function CreditCalculator() {
  const [price, setPrice] = useState(4_800_000);
  const [down, setDown] = useState(800_000);
  const [months, setMonths] = useState<Months>(6);

  const total = Math.round((price * (100 + MARKUPS[months])) / 100);
  const paidDown = Math.min(down, total);
  const financed = total - paidDown;
  const monthly = Math.floor(financed / months);
  const last = financed - monthly * (months - 1);

  return (
    <div className="lp-calc">
      <div className="lp-calc-form">
        <p className="lp-calc-sample"><Sample /> Foizlar misol uchun. Ularni har bir do‘kon o‘zi belgilaydi.</p>
        <label>
          <span>Tovar narxi <b className="lp-num">{som(price)}</b></span>
          <input type="range" min={1_000_000} max={20_000_000} step={100_000} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
        </label>
        <label>
          <span>Boshlang‘ich to‘lov <b className="lp-num">{som(paidDown)}</b></span>
          <input type="range" min={0} max={Math.round(price / 2 / 100_000) * 100_000} step={100_000} value={down} onChange={(e) => setDown(Number(e.target.value))} />
        </label>
        <fieldset className="lp-months">
          <legend>Muddat</legend>
          {([3, 6, 12] as const).map((m) => (
            <button key={m} type="button" aria-pressed={months === m} onClick={() => setMonths(m)}>
              {m} oy <small>+{MARKUPS[m]}%</small>
            </button>
          ))}
        </fieldset>
      </div>

      <div className="lp-calc-result">
        <p aria-live="polite">
          <span>Oyiga</span>
          <b className="lp-num">{som(monthly)}</b>
          <span>so‘m · jami {som(total)}</span>
        </p>
        <ol className="lp-schedule" data-long={months === 12} aria-label="To‘lov jadvali (namuna)">
          {Array.from({ length: months }, (_, i) => (
            <li key={i} data-state={i === 0 ? "paid" : i === 1 ? "part" : "next"}>
              <span>{MONTH_NAMES[i]}</span>
              <b className="lp-num">{som(i === months - 1 ? last : monthly)}</b>
              <small>{i === 0 ? "To‘landi" : i === 1 ? "Qisman" : "Kutilmoqda"}</small>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
