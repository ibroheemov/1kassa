"use client";

import { Banknote, Gift } from "lucide-react";
import { formatDate, formatSom } from "@/lib/format";
import { resolveMethodLabel } from "@/lib/receipt";
import type { PayrollRow, SalaryPaymentRow } from "@/lib/payroll";
import type { PayKind } from "./PayModal";
import { Loading, useApi } from "./shared";

/**
 * Oylik tab: how the month's pay was worked out, line by line, and the payments made for it.
 * Answers "why is it this amount?" before anyone pays.
 */
export function PayBreakdown({
  employeeId,
  month,
  reloadKey,
  onPay,
}: {
  employeeId: string;
  month: string;
  /** Changes after a payment, so the figures and the list refetch. */
  reloadKey: number;
  onPay: (row: PayrollRow, kind: PayKind) => void;
}) {
  const { data, loading, error } = useApi<{ rows?: PayrollRow[]; payments?: SalaryPaymentRow[] }>(
    `/api/payroll?month=${month}&employeeId=${employeeId}&r=${reloadKey}`,
  );
  if (loading) return <Loading />;
  const row = data?.rows?.[0];
  if (error || !row) {
    return (
      <div className="empty">
        <h4>{error || "Ma’lumot topilmadi"}</h4>
      </div>
    );
  }
  const payments = data?.payments ?? [];
  const hourly = row.salaryType === "HOURLY";

  return (
    <div className="xd-pay">
      <div className="xd-summary">
        <div>
          <span>Hisoblandi</span>
          <b>{formatSom(row.pay)}</b>
        </div>
        <div>
          <span>To‘landi</span>
          <b>{formatSom(row.paid)}</b>
        </div>
        <div>
          <span>To‘lanishi kerak</span>
          <b className={row.remaining > 0 ? "xd-pos" : undefined}>{formatSom(row.remaining)}</b>
        </div>
      </div>

      {row.salary === 0 ? (
        <p className="xd-note">Maosh kiritilmagan. Uni “Ma’lumot” bo‘limida kiriting.</p>
      ) : (
        <dl className="xd-calc">
          {hourly ? (
            <>
              <Line label="Soatlik maosh" value={formatSom(row.salary)} />
              <Line
                label="Ishlagan soatlar"
                hint={`${row.totalHours ?? 0} soat × ${formatSom(row.salary)}`}
                value={formatSom(row.gross)}
              />
            </>
          ) : (
            <>
              {row.salaryType === "MONTHLY" ? (
                <>
                  <Line label="Oylik maosh" value={formatSom(row.salary)} />
                  <Line label="Bir kunlik" hint="Oylik ÷ 30" value={formatSom(row.dailyRate)} />
                </>
              ) : (
                <Line label="Kunlik maosh" value={formatSom(row.dailyRate)} />
              )}
              <Line
                label="Ishlagan kunlar"
                hint={`${row.presentDays} kun × ${formatSom(row.dailyRate)}`}
                value={formatSom(row.gross)}
              />
              {row.partialDeduction > 0 && (
                <Line
                  label="Kech kelish / erta ketish"
                  hint={`${row.partialDays} kun, ish vaqtining to‘liq bo‘lmagan qismi`}
                  value={`− ${formatSom(row.partialDeduction)}`}
                  tone="neg"
                />
              )}
              {row.absentDays > 0 && (
                <Line
                  label="Kelmagan kunlar"
                  hint={`${row.absentDays} kun · hisoblanmaydi (${formatSom(row.deduction)})`}
                  value="—"
                  tone="muted"
                />
              )}
            </>
          )}
          <Line label="Hisoblandi" value={formatSom(row.pay)} total />
          {row.bonus > 0 && <Line label="Mukofot" hint="Oylikdan tashqari" value={formatSom(row.bonus)} />}
        </dl>
      )}

      <div className="xd-pay-acts">
        <button type="button" className="btn btn-primary btn-lg" onClick={() => onPay(row, "SALARY")}>
          <Banknote className="ic" size={18} />
          Oylik to‘lash
        </button>
        <button type="button" className="btn btn-secondary btn-lg" onClick={() => onPay(row, "BONUS")}>
          <Gift className="ic" size={18} />
          Mukofot berish
        </button>
      </div>

      <h4 className="xd-pay-h">To‘lovlar</h4>
      {payments.length === 0 ? (
        <p className="xd-note">Bu oy uchun hali to‘lov qilinmagan.</p>
      ) : (
        <ul className="xd-att-list">
          {payments.map((p) => (
            <li key={p.id} className="xd-att-row">
              <div className="sv-cell">
                <b>{formatDate(p.createdAt)}</b>
                <span>
                  {resolveMethodLabel(p.method)}
                  {p.note ? ` · ${p.note}` : ""}
                </span>
              </div>
              <span className={`badge ${p.kind === "BONUS" ? "badge-accent" : "badge-info"}`}>
                {p.kind === "BONUS" ? "Mukofot" : "Oylik"}
              </span>
              <b className="mono">{formatSom(p.amount)}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Line({
  label,
  hint,
  value,
  tone,
  total,
}: {
  label: string;
  hint?: string;
  value: string;
  tone?: "neg" | "muted";
  total?: boolean;
}) {
  return (
    <div className={`xd-calc-row${total ? " is-total" : ""}`}>
      <dt>
        {label}
        {hint && <span>{hint}</span>}
      </dt>
      <dd className={`mono${tone ? ` xd-${tone}` : ""}`}>{value}</dd>
    </div>
  );
}
