"use client";

import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { formatSom } from "@/lib/format";
import { todayYmd } from "@/lib/debtBook";
import { INSTALLMENT_MONTHS, type InstallmentMonths } from "@/lib/installment";
import { addMonths, buildSchedule, installmentTotals, isYmd, type InstallmentLine } from "@/lib/installmentPlan";
import { GroupedInput } from "../refine/GroupedInput";
import { RfField, RfModal, RfSegment } from "../refine/RfModal";
import "../refine/installments.css";

export type InstallmentTerms = {
  months: InstallmentMonths;
  downPayment: number;
  downMethod: "CASH" | "CARD";
  firstDueDate: string;
};

const shortDate = (date: string) => date.split("-").reverse().join(".");

/** The till's installment terms for the current cart, with the schedule they give. The server prices it again. */
export function InstallmentModal({
  lines,
  discount,
  customerName,
  onClose,
  onSubmit,
}: {
  lines: InstallmentLine[];
  discount: number;
  /** Null until a customer is picked in the till; a contract needs one. */
  customerName: string | null;
  onClose: () => void;
  /** Resolves to the server's refusal, or "" once the sale is saved. */
  onSubmit: (terms: InstallmentTerms) => Promise<string>;
}) {
  const [months, setMonths] = useState<"3" | "6" | "12">("6");
  const [down, setDown] = useState("");
  const [downMethod, setDownMethod] = useState<"CASH" | "CARD">("CASH");
  const [firstDueDate, setFirstDueDate] = useState(() => addMonths(todayYmd(), 1));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const count = Number(months) as InstallmentMonths;
  const { base, total } = installmentTotals(lines, count, discount);
  const downPayment = Number(down || 0);
  const financed = total - downPayment;
  const schedule = financed >= count && isYmd(firstDueDate) ? buildSchedule(financed, count, firstDueDate) : [];

  async function save() {
    if (!customerName) return setError("Avval kassada mijozni tanlang");
    if (!schedule.length) return setError("Boshlang‘ich to‘lov jami summadan kam bo‘lishi kerak");
    setSaving(true);
    setError("");
    const refused = await onSubmit({ months: count, downPayment, downMethod, firstDueDate });
    setSaving(false);
    if (refused) return setError(refused);
    onClose();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title="Bo‘lib to‘lash"
      description={customerName ? `Mijoz: ${customerName}` : "Shartnoma uchun avval kassada mijozni tanlang."}
      icon={<CalendarClock className="ic" size={20} />}
      width={520}
      footer={
        <>
          <button type="button" className="btn btn-outline btn-lg" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button
            type="submit"
            className={`btn btn-primary btn-lg${saving ? " is-loading" : ""}`}
            disabled={saving || !customerName}
          >
            Shartnoma tuzish
          </button>
        </>
      }
    >
      <RfField label="Muddat" group>
        <RfSegment
          value={months}
          onChange={setMonths}
          ariaLabel="Muddat"
          options={INSTALLMENT_MONTHS.map((m) => [String(m) as "3" | "6" | "12", `${m} oy`])}
        />
      </RfField>
      <div className="rfm-grid-2">
        <RfField label="Boshlang‘ich to‘lov" optional>
          <span className="control control-lg">
            <GroupedInput
              value={down}
              onChange={(value) => {
                setDown(value);
                setError("");
              }}
              autoFocus
            />
            <span className="addon">so‘m</span>
          </span>
        </RfField>
        <RfField label="Birinchi oylik to‘lov" required>
          <span className="control control-lg">
            <input
              type="date"
              value={firstDueDate}
              min={todayYmd()}
              max={addMonths(todayYmd(), 2)}
              onChange={(event) => setFirstDueDate(event.target.value)}
            />
          </span>
        </RfField>
      </div>
      {downPayment > 0 && (
        <RfField label="Boshlang‘ich to‘lov turi" group>
          <RfSegment
            value={downMethod}
            onChange={setDownMethod}
            ariaLabel="Boshlang‘ich to‘lov turi"
            options={[
              ["CASH", "Naqd"],
              ["CARD", "Karta"],
            ]}
          />
        </RfField>
      )}
      <dl className="ins-sum">
        <div>
          <dt>Tovar narxi</dt>
          <dd className="mono">{formatSom(base)}</dd>
        </div>
        <div>
          <dt>Ustama</dt>
          <dd className="mono">{formatSom(total - base)}</dd>
        </div>
        <div>
          <dt>Jami</dt>
          <dd className="mono">{formatSom(total)}</dd>
        </div>
        <div className="is-strong">
          <dt>Har oy</dt>
          <dd className="mono">{schedule.length ? formatSom(schedule[0].amount) : "—"}</dd>
        </div>
      </dl>
      {schedule.length > 0 && (
        <ol className="ins-schedule">
          {schedule.map((due) => (
            <li key={due.seq}>
              <span>
                {due.seq}. {shortDate(due.date)}
              </span>
              <b className="mono">{formatSom(due.amount)}</b>
            </li>
          ))}
        </ol>
      )}
      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}
