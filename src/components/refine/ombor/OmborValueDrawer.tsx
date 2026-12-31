"use client";

// Explains where "Jami tan narx"/"Sotuv qiymati" (the Ombor hero totals) come from: a plain-language sentence
// plus every product's own contribution, so the total is something the user can check line by line instead of
// just trusting. Built entirely from data already on the page (no fetch) — see OmborView.tsx's hero cards.

import type { Category, Product } from "@prisma/client";
import { Info } from "lucide-react";
import { formatNumber, formatSom } from "@/lib/format";
import { qtyText } from "@/lib/units";
import { RfDrawer } from "../RfModal";
import { lineTotal } from "@/lib/qty";
import "../moliya/reports.css";

type ProductWithCategory = Product & { category: Category | null };

const MAX_ROWS = 50;

export function OmborValueDrawer({
  kind,
  products,
  total,
  onClose,
}: {
  kind: "cost" | "sale";
  products: ProductWithCategory[];
  total: number;
  onClose: () => void;
}) {
  const rows = products
    .filter((p) => p.stock > 0)
    .map((p) => {
      const unitPrice = kind === "cost" ? p.costPrice : p.price;
      return { id: p.id, name: p.name, stock: p.stock, unit: p.unit, unitPrice, line: lineTotal(unitPrice, p.stock) };
    })
    .filter((r) => r.line > 0)
    .sort((a, b) => b.line - a.line);

  const shown = rows.slice(0, MAX_ROWS);
  const rest = rows.length - shown.length;
  const restSum = rest > 0 ? rows.slice(MAX_ROWS).reduce((sum, r) => sum + r.line, 0) : 0;
  const max = Math.max(1, ...shown.map((r) => r.line));

  const explanation =
    kind === "cost"
      ? "Bu — ombordagi har bir mahsulotning sotib olingan narxi (tan narx), qolgan soniga ko‘paytirilgan va qo‘shilgan."
      : "Bu — ombordagi har bir mahsulotning sotish narxi, qolgan soniga ko‘paytirilgan va qo‘shilgan (hali sotilmagan, tushum emas).";

  return (
    <RfDrawer onClose={onClose} title={kind === "cost" ? "Jami tan narx" : "Sotuv qiymati"} width={640} className="mr-drawer">
      <p className="mr-note">
        <Info size={18} aria-hidden="true" />
        <span>{explanation}</span>
      </p>
      <h4 className="mr-heading">
        <span>Jami</span>
        <b className="mono">{formatSom(total)}</b>
      </h4>
      {shown.length === 0 ? (
        <p className="mr-empty">Omborda qoldiq yo‘q.</p>
      ) : (
        <ul className="mr-rows">
          {shown.map((r, i) => (
            <li key={r.id}>
              <span className="mr-row-text">
                <b>
                  {i + 1}. {r.name}
                </b>
                <small>
                  {qtyText(r.stock, r.unit)} × {formatSom(r.unitPrice)}
                </small>
              </span>
              <span className="mr-row-value">
                <b className="mono">{formatSom(r.line)}</b>
              </span>
              <span className="mr-bar" aria-hidden="true">
                <span style={{ width: `${(r.line / max) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {rest > 0 && (
        <p className="mr-empty">
          Yana {formatNumber(rest)} ta mahsulot, jami {formatSom(restSum)}.
        </p>
      )}
    </RfDrawer>
  );
}
