"use client";

import { useState } from "react";
import { Banknote, Gift } from "lucide-react";
import { formatSom } from "@/lib/format";
import { GroupedInput } from "../GroupedInput";
import { RfField, RfModal, RfSegment } from "../RfModal";
import { monthLabel } from "@/lib/month";
import { readError } from "./shared";


export type { PayrollRow } from "@/lib/payroll";
import type { PayrollRow } from "@/lib/payroll";

export type PayKind = "SALARY" | "BONUS";

export function PayModal({
  row,
  kind,
  month,
  nested = false,
  onClose,
  onPaid,
}: {
  row: PayrollRow;
  kind: PayKind;
  /** "YYYY-MM": the month the pay is for. */
  month: string;
  /** Opened from the employee drawer: shown above it. */
  nested?: boolean;
  onClose: () => void;
  onPaid: () => void;
}) {
  const bonus = kind === "BONUS";
  const [amount, setAmount] = useState(!bonus && row.remaining > 0 ? String(row.remaining) : "");
  // "Boshqa manba": paid from the owner's own pocket; counted as an expense but the till and card stay as they are.
  const [method, setMethod] = useState<"CASH" | "CARD" | "EXTERNAL">("CASH");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [amountError, setAmountError] = useState("");
  const [noteError, setNoteError] = useState("");
  const [error, setError] = useState("");

  async function pay() {
    setAmountError("");
    setNoteError("");
    setError("");
    if (!(Number(amount) > 0)) {
      setAmountError("Summani kiriting");
      return;
    }
    if (bonus && note.trim().length < 3) {
      setNoteError("Mukofot sababini yozing");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/payroll/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId: row.id, amount: Number(amount), method, note, kind, month }),
    });
    setSaving(false);
    if (!res.ok) {
      setError(await readError(res));
      return;
    }
    onPaid();
  }

  return (
    <RfModal
      open
      nested={nested}
      onClose={onClose}
      busy={saving}
      onSubmit={pay}
      width={520}
      className="rfm-xl"
      title={bonus ? "Mukofot berish" : "Oylik to‘lash"}
      description={`${row.name} · ${monthLabel(month)}`}
      icon={bonus ? <Gift className="ic" size={20} /> : <Banknote className="ic" size={20} />}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            {bonus ? "Mukofot berish" : "To‘lash"}
          </button>
        </>
      }
    >
      {bonus ? (
        <>
          <div className="xd-summary">
            <div>
              <span>Savdolar</span>
              <b>{row.salesCount} ta</b>
            </div>
            <div>
              <span>Savdo summasi</span>
              <b>{formatSom(row.salesTotal)}</b>
            </div>
            <div>
              <span>Foyda</span>
              <b>{formatSom(row.salesProfit)}</b>
            </div>
            <div>
              <span>Davomat</span>
              <b>
                {row.presentDays} kun
                <span className={row.absentDays > 0 ? " xd-neg" : " xd-muted"}> · {row.absentDays} kelmagan</span>
              </b>
            </div>
          </div>
          <p className="xd-note">
            Mukofot hisoblangan oylikka qo‘shimcha to‘lov hisoblanadi va oylik qoldig‘ini kamaytirmaydi. Shu oy uchun
            berilgan mukofotlar: <b>{formatSom(row.bonus)}</b>
          </p>
        </>
      ) : (
        <div className="xd-summary">
          <div>
            <span>Hisoblangan</span>
            <b>{formatSom(row.pay)}</b>
          </div>
          <div>
            <span>To‘langan</span>
            <b>{formatSom(row.paid)}</b>
          </div>
          <div>
            <span>To‘lanishi kerak</span>
            <b className="xd-pos">{formatSom(row.remaining)}</b>
          </div>
        </div>
      )}

      <RfField label="Summa" required error={amountError || undefined}>
        <span className={`control${amountError ? " is-error" : ""}`}>
          <GroupedInput value={amount} onChange={setAmount} autoFocus />
          <span className="addon">so‘m</span>
        </span>
      </RfField>

      <RfField
        label="Qayerdan to‘landi"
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
          ariaLabel="Qayerdan to‘landi"
          options={[
            ["CASH", "Kassadan (naqd)"],
            ["CARD", "Kartadan"],
            ["EXTERNAL", "Boshqa manba"],
          ]}
        />
      </RfField>

      <RfField label={bonus ? "Sabab" : "Izoh"} required={bonus} optional={!bonus} error={noteError || undefined}>
        <span className={`control${noteError ? " is-error" : ""}`}>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={bonus ? "Masalan: oylik rejadan oshirib bajardi" : "Masalan: avans"}
          />
        </span>
      </RfField>

      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
      <p className="xd-note">To‘lov Moliya → Chiqim bo‘limiga “{bonus ? "Mukofot" : "Oylik"}” toifasida yoziladi.</p>
    </RfModal>
  );
}
