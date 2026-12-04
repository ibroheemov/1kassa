"use client";

import { useRef } from "react";
import { Printer } from "lucide-react";
import type { ReceiptSale, ReceiptSettings } from "@/lib/receipt";
import { printReceiptPaper, SaleReceipt } from "../pos/SaleReceipt";
import { RfModal } from "./RfModal";

/** A past sale's receipt: the same paper and print as the one shown after a new sale (SaleSuccessDialog). */
export function ReceiptPreviewModal({
  sale,
  settings,
  onClose,
}: {
  sale: ReceiptSale | null;
  settings: ReceiptSettings;
  onClose: () => void;
}) {
  const paperRef = useRef<HTMLDivElement>(null);

  return (
    <RfModal
      open={!!sale}
      onClose={onClose}
      title="Chek"
      width={460}
      className="sv-receipt"
      footer={
        <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => printReceiptPaper(paperRef.current)} autoFocus>
          <Printer className="ic" size={18} />
          Chekni chop etish
        </button>
      }
    >
      {sale && <SaleReceipt sale={sale} settings={settings} paperRef={paperRef} />}
    </RfModal>
  );
}
