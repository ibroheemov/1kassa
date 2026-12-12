"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { DEMO_HREF, EXTRA_BRANCH_PRICE, MONTHLY_PRICE, som, TRIAL_DAYS } from "../content";

export function PriceReceipt() {
  const [branches, setBranches] = useState(1);
  const extra = (branches - 1) * EXTRA_BRANCH_PRICE;

  return (
    <div className="lp-price">
      <h3>Oylik to‘lov</h3>
      <div className="lp-price-stepper">
        <span id="branch-count">Filiallar soni</span>
        <div role="group" aria-labelledby="branch-count">
          <button type="button" onClick={() => setBranches((n) => Math.max(1, n - 1))} disabled={branches === 1} aria-label="Filialni kamaytirish">
            <Minus size={16} />
          </button>
          <output className="lp-num" aria-live="polite">{branches}</output>
          <button type="button" onClick={() => setBranches((n) => Math.min(20, n + 1))} disabled={branches === 20} aria-label="Filial qo‘shish">
            <Plus size={16} />
          </button>
        </div>
      </div>
      <div className="lp-price-total" aria-live="polite">
        <b className="lp-num">{som(MONTHLY_PRICE + extra)}</b>
        <em>so‘m / oyiga</em>
      </div>
      <a href={DEMO_HREF} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn-white">
        {TRIAL_DAYS} kun bepul boshlash
      </a>
      <p>
        Asosiy filial {som(MONTHLY_PRICE)} so‘m, har bir qo‘shimcha filial {som(EXTRA_BRANCH_PRICE)} so‘m.
      </p>
    </div>
  );
}
