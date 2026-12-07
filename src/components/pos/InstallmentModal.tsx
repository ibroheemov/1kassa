"use client";

import { useState } from "react";
import { CalendarClock, UserRoundX } from "lucide-react";
import { formatSom } from "@/lib/format";
import { todayYmd } from "@/lib/debtBook";
import { INSTALLMENT_MONTHS, MAX_MARKUP_PERCENT, type InstallmentMonths } from "@/lib/installment";
import { addMonths, buildSchedule, installmentTotals, isYmd, type InstallmentLine } from "@/lib/installmentPlan";
import { GroupedInput } from "../refine/GroupedInput";
import { RfField, RfModal, RfSegment } from "../refine/RfModal";
import "../refine/installments.css";

export type InstallmentTerms = {
  months: InstallmentMonths;
  downPayment: number;
  downMethod: "CASH" | "CARD";
  firstDueDate: string;
  /** Typed for this sale; left out, each product's own markup applies. */
  markupPercent?: number;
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
  const [markup, setMarkup] = useState("");
  const [down, setDown] = useState("");
  const [downMethod, setDownMethod] = useState<"CASH" | "CARD">("CASH");
  const [firstDueDate, setFirstDueDate] = useState(() => addMonths(todayYmd(), 1));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const count = Number(months) as InstallmentMonths;
  const typed = markup === "" ? undefined : Number(markup);
  const badMarkup = typed !== undefined && !(typed >= 0 && typed <= MAX_MARKUP_PERCENT);
  const markupPercent = badMarkup ? undefined : typed;
  const { base, total } = installmentTotals(lines, count, discount, markupPercent);
  // What the products' own markups come to for this length, as one percentage of the cart.
  const listed = base + discount;
  const own = listed > 0 ? Math.round(((installmentTotals(lines, count, discount).total - base) / listed) * 10000) / 100 : 0;
  const downPayment = Number(down || 0);
  const financed = total - downPayment;
  const schedule = financed >= count && isYmd(firstDueDate) ? buildSchedule(financed, count, firstDueDate) : [];

  async function save() {
    if (!customerName) return setError("Avval kassada mijozni tanlang");
    if (badMarkup) return setError(`Ustama 0 dan ${MAX_MARKUP_PERCENT} foizgacha bo‘lishi kerak`);
    if (!schedule.length) return setError("Boshlang‘ich to‘lov jami summadan kam bo‘lishi kerak");
    setSaving(true);
    setError("");
    const refused = await onSubmit({ months: count, downPayment, downMethod, firstDueDate, markupPercent });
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
      description={customerName ? `Mijoz: ${customerName}` : undefined}
      icon={<CalendarClock className="ic" size={20} />}
      width={520}
      footer={
        <>
          {/* Right by the disabled button, and in view however far the schedule is scrolled. */}
          {!customerName && (
            <div className="alert alert-warning ins-no-customer" role="alert">
              <UserRoundX className="a-ic" size={28} aria-hidden="true" />
              <div>
                <b>Mijoz tanlanmagan</b>
                <p>Shartnoma tuzish uchun oynani yopib, kassada mijozni tanlang.</p>
              </div>
            </div>
          )}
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
      <RfField label="Ustama" optional help={`Bo‘sh qolsa, mahsulotdagi ustama olinadi: ${own}%`}>
        <span className="control control-lg">
          <input
            inputMode="decimal"
            value={markup}
            placeholder={String(own)}
            onChange={(event) => {
              setMarkup(event.target.value.replace(",", ".").replace(/[^\d.]/g, ""));
              setError("");
            }}
          />
          <span className="addon">%</span>
        </span>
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
