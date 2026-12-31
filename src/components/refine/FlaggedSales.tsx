"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Info, Loader2, PackageX, Receipt, Undo2, Wallet } from "lucide-react";
import { formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { qtyText } from "@/lib/units";
import { receiptNumber } from "@/lib/receipt";
import type { FlaggedSale, FlaggedSales as Answer } from "@/lib/saleIssues";
import type { SaleListRow } from "@/lib/salesList";
import { RfModal } from "./RfModal";
import "./flagged-sales.css";

/** Above Sotuvlar while there are sales made offline that need a look; nothing when there are none. */
export function FlaggedSales({ initial, onReceipt }: { initial: number; onReceipt: (row: SaleListRow) => void }) {
  const [count, setCount] = useState(initial);
  const [open, setOpen] = useState(false);

  if (!count && !open) return null;
  return (
    <>
      {count > 0 && (
        <div className="fs-strip" role="status">
          <span className="fs-ic" aria-hidden="true">
            <AlertTriangle size={24} />
          </span>
          <span className="fs-text">
            <b>E’tibor kerak: {count} ta savdo</b>
            <span>Oflayn qilingan, lekin qoldiq yoki kassaga mos kelmadi</span>
          </span>
          <button type="button" className="fs-btn" onClick={() => setOpen(true)}>
            Ko‘rish
          </button>
        </div>
      )}
      {open && <FlaggedList onCount={setCount} onReceipt={onReceipt} onClose={() => setOpen(false)} />}
    </>
  );
}

/** What happened and what to do about it, in plain words. */
function explain(issue: FlaggedSale["issues"][number], cash: number): [title: string, hint: string] {
  switch (issue.kind) {
    case "OVERSOLD":
      return [`Omborda ${qtyText(issue.qty ?? 0, issue.unit)} yetmadi`, `Hozirgi qoldiq: ${issue.stockNow}. Mahsulotni sanab, qoldiqni to‘g‘rilang`];
    case "STOCK_COUNTED":
      return [
        `${qtyText(issue.qty ?? 0, issue.unit)} ikki marta ayrilgan bo‘lishi mumkin`,
        `Savdo yetib kelguncha ombor sanab bo‘lingan. Hozirgi qoldiq: ${issue.stockNow}. Mahsulotni qayta sanang`,
      ];
    case "SHIFT":
      return cash > 0
        ? ["Kassa bu savdosiz sanalgan", `Kassada ${formatSom(cash)} ortiqcha chiqqan bo‘lishi mumkin`]
        : ["Savdo ochiq smenaga tushmadi", "To‘lov karta bilan qilingan, kassadagi naqd pul o‘zgarmaydi"];
    case "DRAWER_CLOSED":
      return ["Kassa o‘chirib qo‘yilgan", "Savdo asosiy kassaga yozildi"];
  }
}

function FlaggedList({
  onCount,
  onReceipt,
  onClose,
}: {
  onCount: (count: number) => void;
  onReceipt: (row: SaleListRow) => void;
  onClose: () => void;
}) {
  const [data, setData] = useState<Answer | null>(null);
  const [error, setError] = useState("");
  /** Settled while this list is open: they stay on it, so that a slip can be taken back. */
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/sale-issues", { cache: "no-store", signal: abort.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const answer = (await res.json()) as Answer;
        setData(answer);
        onCount(answer.total);
      })
      .catch(() => {
        if (!abort.signal.aborted) setError("Ro‘yxatni yuklab bo‘lmadi");
      });
    return () => abort.abort();
  }, [onCount]);

  async function settle(saleId: string, resolved: boolean) {
    if (!data) return;
    setSaving(saleId);
    setError("");
    const res = await fetch(`/api/sale-issues/${saleId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resolved }),
    }).catch(() => null);
    setSaving(null);
    if (!res?.ok) {
      const answer = (await res?.json().catch(() => null)) as { error?: string } | null;
      return setError(answer?.error ?? "Server bilan aloqa yo'q");
    }
    const next = new Set(settled);
    if (resolved) next.add(saleId);
    else next.delete(saleId);
    setSettled(next);
    onCount(data.total - next.size);
  }

  const left = data ? data.total - data.sales.length : 0;

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving !== null}
      title="E’tibor kerak"
      description="Oflayn qilingan savdolar saqlandi, lekin ularni tekshirib chiqish kerak."
      icon={<AlertTriangle className="ic" size={20} />}
      iconTone="warning"
      width={680}
      className="rfm-xl"
    >
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {!data ? (
        !error && (
          <p className="fs-wait">
            <Loader2 className="fs-spin" size={22} aria-hidden="true" />
            Yuklanmoqda...
          </p>
        )
      ) : data.sales.length === 0 ? (
        <p className="fs-wait">
          <Check size={22} aria-hidden="true" />
          Hammasi hal qilingan
        </p>
      ) : (
        <ul className="fs-list">
          {data.sales.map(({ sale, branchName, drawerName, cashAmount, issues }) => {
            const done = settled.has(sale.id);
            const number = `#${receiptNumber(sale.id)}`;
            return (
              <li key={sale.id} className={done ? "is-done" : ""}>
                <div className="fs-head">
                  <span>
                    <b className="mono">{number}</b>
                    <span>{[formatDateTime(sale.createdAt), branchName, drawerName, sale.soldByName].filter(Boolean).join(" · ")}</span>
                  </span>
                  <strong className="mono">{formatNumber(sale.total)}</strong>
                </div>
                {!done &&
                  issues.map((issue) => {
                    const [title, hint] = explain(issue, cashAmount);
                    const Icon = issue.productName ? PackageX : Wallet;
                    return (
                      <div className="fs-issue" key={issue.id}>
                        <span className="fs-issue-ic" aria-hidden="true">
                          <Icon size={20} />
                        </span>
                        <span>
                          {issue.productName && <span className="fs-product">{issue.productName}</span>}
                          <b>{title}</b>
                          <span>{hint}</span>
                        </span>
                      </div>
                    );
                  })}
                <div className="fs-acts">
                  {done ? (
                    <>
                      <span className="fs-done">
                        <Check size={20} aria-hidden="true" />
                        Hal qilindi
                      </span>
                      <button type="button" className="fs-act" onClick={() => void settle(sale.id, false)} disabled={saving !== null} aria-label={`${number}: qaytarish`}>
                        <Undo2 size={18} aria-hidden="true" />
                        Qaytarish
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="fs-act" onClick={() => onReceipt(sale)} aria-label={`${number}: chekni ko‘rish`}>
                        <Receipt size={18} aria-hidden="true" />
                        Chekni ko‘rish
                      </button>
                      <button type="button" className="fs-act is-main" onClick={() => void settle(sale.id, true)} disabled={saving !== null} aria-label={`${number}: hal qilindi`}>
                        {saving === sale.id ? <Loader2 className="fs-spin" size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
                        Hal qilindi
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {left > 0 && <p className="fs-note">Yana {left} ta savdo bor. Bularni hal qilib, ro‘yxatni qayta oching</p>}
      {data && data.sales.length > 0 && (
        <p className="fs-note">
          <Info size={18} aria-hidden="true" />
          <span>“Hal qilindi” faqat belgini olib tashlaydi: qoldiq va kassadagi pul o‘zgarmaydi.</span>
        </p>
      )}
    </RfModal>
  );
}
