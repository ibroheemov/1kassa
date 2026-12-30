"use client";

import { useEffect, useRef } from "react";
import { Check, Printer } from "lucide-react";
import { formatSom } from "@/lib/format";
import type { ReceiptSale, ReceiptSettings } from "@/lib/receipt";
import { printReceiptPaper, SaleReceipt } from "./SaleReceipt";
import "./sale-success.css";

type SaleSuccessDialogProps = {
  open: boolean;
  onClose: () => void;
  sale: ReceiptSale | null;
  settings: ReceiptSettings;
  /** Print once as soon as the dialog opens (the store's "auto print" setting). */
  autoPrint?: boolean;
};

// Mounted only while open, so the key handler and the auto print run once per sale.
export function SaleSuccessDialog({ open, ...rest }: SaleSuccessDialogProps) {
  return open && rest.sale ? <SaleSuccessBody {...rest} sale={rest.sale} /> : null;
}

function SaleSuccessBody({
  onClose,
  sale,
  settings,
  autoPrint,
}: Omit<SaleSuccessDialogProps, "open" | "sale"> & { sale: ReceiptSale }) {
  const paperRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onCloseRef.current();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    if (!autoPrint) return;
    // The barcode is drawn right after mount; give it a moment so it is part of the printed page.
    const timer = window.setTimeout(() => printReceiptPaper(paperRef.current), 400);
    return () => window.clearTimeout(timer);
  }, [autoPrint]);

  return (
    <div className="ss-overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="ss-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ss-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="ss-head">
          <span className="ss-check" aria-hidden="true">
            <Check size={30} strokeWidth={2.4} />
          </span>
          <h2 id="ss-title">To‘lov muvaffaqiyatli amalga oshirildi</h2>
          <p>
            {sale.number ? `#${sale.number} · ` : ""}
            {formatSom(sale.total)}
          </p>
          {sale.unsent && <p>Savdo qurilmada saqlandi. Aloqa tiklangach o‘zi yuboriladi.</p>}
        </div>

        <div className="ss-scroll">
          <SaleReceipt sale={sale} settings={settings} paperRef={paperRef} />
        </div>

        <div className="ss-actions">
          <button
            type="button"
            className="btn btn-primary btn-lg btn-block"
            onClick={() => printReceiptPaper(paperRef.current)}
            autoFocus
          >
            <Printer className="ic" size={18} />
            Chekni chop etish
          </button>
          <button type="button" className="btn btn-secondary btn-lg btn-block" onClick={onClose}>
            Yangi sotuv
          </button>
        </div>
      </div>
    </div>
  );
}
