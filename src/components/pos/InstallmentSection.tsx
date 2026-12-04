"use client";

import { CalendarDays, Check } from "lucide-react";
import { formatSom } from "@/lib/format";
import { todayYmd } from "@/lib/debtBook";
import { INSTALLMENT_MONTHS, type InstallmentMonths } from "@/lib/installment";
import { addMonths, type Due } from "@/lib/installmentPlan";
import { GroupedInput } from "../refine/GroupedInput";
import { RfSegment } from "../refine/RfModal";
import "../refine/installments.css";

export type InstallmentTerms = {
  months: InstallmentMonths;
  downPayment: number;
  downMethod: "CASH" | "CARD";
  firstDueDate: string;
};

export function defaultInstallmentTerms(): InstallmentTerms {
  return { months: 6, downPayment: 0, downMethod: "CASH", firstDueDate: addMonths(todayYmd(), 1) };
}

/** What the till knows about the installment being set up for the cart. */
export type InstallmentState = {
  on: boolean;
  terms: InstallmentTerms;
  /** The goods' price without the markup, after the discount. */
  base: number;
  total: number;
  /** Empty while the terms don't make a contract (the down payment covers everything, or no date). */
  schedule: Due[];
};

const shortDate = (date: string) => date.split("-").reverse().join(".");

/** The checkout column's "Bo‘lib to‘lash" row: a switch that opens the terms and the schedule they give. */
export function InstallmentSection({
  value,
  onToggle,
  onChange,
}: {
  value: InstallmentState;
  onToggle: (on: boolean) => void;
  onChange: (terms: InstallmentTerms) => void;
}) {
  const { on, terms, base, total, schedule } = value;
  const set = (change: Partial<InstallmentTerms>) => onChange({ ...terms, ...change });

  return (
    <section className="figma-checkout-section figma-toggle-section figma-installment-section">
      <label className="check figma-toggle-row">
        <input type="checkbox" checked={on} onChange={(event) => onToggle(event.target.checked)} />
        <span className="box">
          <Check size={14} strokeWidth={3} aria-hidden="true" />
        </span>
        <span className="figma-toggle-title">Bo‘lib to‘lash</span>
      </label>
      {on && (
        <div className="figma-delivery-fields">
          <div className="field">
            <span className="label">Muddat</span>
            <RfSegment
              value={String(terms.months)}
              onChange={(months) => set({ months: Number(months) as InstallmentMonths })}
              ariaLabel="Muddat"
              options={INSTALLMENT_MONTHS.map((m) => [String(m), `${m} oy`])}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="figma-installment-down">
              Boshlang‘ich to‘lov <span className="opt">(ixtiyoriy)</span>
            </label>
            <div className="control">
              <GroupedInput
                id="figma-installment-down"
                value={terms.downPayment ? String(terms.downPayment) : ""}
                onChange={(down) => set({ downPayment: Number(down || 0) })}
              />
              <span className="addon">so‘m</span>
            </div>
          </div>
          {terms.downPayment > 0 && (
            <RfSegment
              value={terms.downMethod}
              onChange={(downMethod) => set({ downMethod })}
              ariaLabel="Boshlang‘ich to‘lov turi"
              options={[
                ["CASH", "Naqd"],
                ["CARD", "Karta"],
              ]}
            />
          )}
          <div className="field">
            <label className="label" htmlFor="figma-installment-date">
              Birinchi oylik to‘lov <span className="req">*</span>
            </label>
            <div className="control">
              <CalendarDays className="ic" size={16} aria-hidden="true" />
              <input
                id="figma-installment-date"
                type="date"
                className="mono"
                min={todayYmd()}
                max={addMonths(todayYmd(), 2)}
                value={terms.firstDueDate}
                onChange={(event) => set({ firstDueDate: event.target.value })}
              />
            </div>
          </div>
          {total > 0 && (
            <dl className="ins-sum">
              <div>
                <dt>Tovar narxi</dt>
                <dd className="mono">{formatSom(base)}</dd>
              </div>
              <div>
                <dt>Ustama</dt>
                <dd className="mono">{formatSom(total - base)}</dd>
              </div>
              <div className="is-strong">
                <dt>Har oy</dt>
                <dd className="mono">{schedule.length ? formatSom(schedule[0].amount) : "—"}</dd>
              </div>
            </dl>
          )}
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
          {total > 0 && !schedule.length && (
            <p className="figma-checkout-error" role="alert">
              Boshlang‘ich to‘lov jami summadan kam bo‘lishi kerak
            </p>
          )}
        </div>
      )}
    </section>
  );
}
