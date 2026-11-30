"use client";

import { useState } from "react";
import { Banknote, Gift, Wallet } from "lucide-react";
import { formatCompact, formatSom } from "@/lib/format";
import { GroupedInput } from "../GroupedInput";
import { RfField, RfModal, RfSegment } from "../RfModal";
import {
  FilterSelect,
  Hero,
  Loading,
  PeriodSwitch,
  TableFoot,
  exportCsv,
  readError,
  useApi,
  usePaged,
  type Head,
} from "./shared";

type Period = "today" | "week" | "month";
const PERIOD_LABELS: Record<Period, string> = { today: "Bugun", week: "Shu hafta", month: "Shu oy" };

type Row = {
  id: string;
  name: string;
  salaryType: "MONTHLY" | "DAILY" | "HOURLY";
  totalHours?: number;
  salary: number;
  presentDays: number;
  absentDays: number;
  deduction: number;
  partialDays: number;
  partialDeduction: number;
  pay: number;
  paid: number;
  remaining: number;
  bonus: number;
  salesCount: number;
  salesTotal: number;
  salesProfit: number;
};

type PayKind = "SALARY" | "BONUS";
type Totals = {
  employeeCount: number;
  totalAbsentDays: number;
  totalPay: number;
  totalPaid: number;
  totalBonus: number;
};
const EMPTY_TOTALS: Totals = { employeeCount: 0, totalAbsentDays: 0, totalPay: 0, totalPaid: 0, totalBonus: 0 };

export function OylikTab({ employees, head }: { employees: { id: string; name: string }[]; head: Head }) {
  const [period, setPeriod] = useState<Period>("month");
  const [employeeId, setEmployeeId] = useState("all");
  const [payTarget, setPayTarget] = useState<{ row: Row; kind: PayKind } | null>(null);

  const params = new URLSearchParams({ period });
  if (employeeId !== "all") params.set("employeeId", employeeId);
  const { data, loading, error, reload } = useApi<{ rows?: Row[]; totals?: Totals }>(
    `/api/payroll?${params.toString()}`,
  );

  const rows = data?.rows ?? [];
  const totals = data?.totals ?? EMPTY_TOTALS;

  const paged = usePaged(rows);

  function exportRows() {
    exportCsv(
      "oylik.csv",
      ["Xodim", "Ishlagan kunlar", "Kelmagan kunlar", "Oylik", "To‘langan", "Qoldiq", "Mukofot"],
      rows.map((r) => [r.name, r.presentDays, r.absentDays, r.pay, r.paid, r.remaining, r.bonus]),
    );
  }

  return (
    <>
      {head()}

      <div className="sv-kpis">
        <Hero
          tone="primary"
          label="Xodimlar"
          value={totals.employeeCount}
          unit="ta"
          foot={`${totals.totalAbsentDays} kun kelmagan`}
        />
        <Hero
          tone="secondary"
          label="Jami oylik"
          value={formatCompact(totals.totalPay)}
          unit="UZS"
          foot="Hisoblangan maosh"
        />
        <Hero
          tone="success"
          label="To‘langan"
          value={formatCompact(totals.totalPaid)}
          unit="UZS"
          foot="Oylik bo‘yicha to‘langan"
        />
        <Hero
          tone="info"
          label="Mukofotlar"
          value={formatCompact(totals.totalBonus)}
          unit="UZS"
          foot="Berilgan mukofotlar"
        />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <PeriodSwitch
            ariaLabel="Davr"
            value={period}
            onChange={(next) => {
              setPeriod(next);
              paged.setPage(1);
            }}
            options={[
              ["today", "Bugun"],
              ["week", "Hafta"],
              ["month", "Oy"],
            ]}
          />
          <span className="grow" />
          <FilterSelect
            value={employeeId}
            onChange={(next) => {
              setEmployeeId(next);
              paged.setPage(1);
            }}
            ariaLabel="Xodim bo‘yicha"
          >
            <option value="all">Barcha xodimlar</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </FilterSelect>
        </div>

        {loading ? (
          <Loading />
        ) : error ? (
          <div className="empty">
            <h4>{error}</h4>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <Wallet className="ic" size={28} />
            </span>
            <h4>Ma’lumot topilmadi</h4>
            <p>Tanlangan davr bo‘yicha hisob-kitob yo‘q.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Xodim</th>
                  <th className="r">Ishlagan kunlar</th>
                  <th className="r">Kelmagan</th>
                  <th className="r">Kech/erta</th>
                  <th className="r">Oylik</th>
                  <th>To‘langan</th>
                  <th className="r">Mukofot</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((r) => (
                  <tr key={r.id} className="sv-row">
                    <td>
                      <div className="yb-name">
                        <span className="yb-avatar" aria-hidden="true">
                          {r.name.trim().charAt(0).toUpperCase() || "?"}
                        </span>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">{r.name}</b>
                          <span>
                            {formatSom(r.salary)} /{" "}
                            {r.salaryType === "DAILY" ? "kun" : r.salaryType === "HOURLY" ? "soat" : "oy"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="r">
                      <div className="sv-cell sv-amount">
                        <b className="mono">{r.presentDays}</b>
                        {r.totalHours != null && <span>{r.totalHours} soat</span>}
                      </div>
                    </td>
                    <td className="r">
                      {r.absentDays > 0 ? (
                        <div className="sv-cell sv-amount">
                          <b className="mono xd-neg">{r.absentDays}</b>
                          <span>−{formatSom(r.deduction)}</span>
                        </div>
                      ) : (
                        <span className="xd-muted">—</span>
                      )}
                    </td>
                    <td className="r">
                      {r.partialDays > 0 ? (
                        <div className="sv-cell sv-amount">
                          <b className="mono xd-warn">{r.partialDays}</b>
                          <span>−{formatSom(r.partialDeduction)}</span>
                        </div>
                      ) : (
                        <span className="xd-muted">—</span>
                      )}
                    </td>
                    <td className="r">
                      <div className="sv-cell sv-amount">
                        <b className="mono">{formatSom(r.pay)}</b>
                      </div>
                    </td>
                    <td>
                      {r.pay > 0 && r.remaining === 0 ? (
                        <span className="badge badge-success">To‘langan</span>
                      ) : r.paid > 0 ? (
                        <div className="sv-cell">
                          <b className="mono">{formatSom(r.paid)}</b>
                          <span>qoldiq {formatSom(r.remaining)}</span>
                        </div>
                      ) : (
                        <span className="xd-muted">—</span>
                      )}
                    </td>
                    <td className="r">
                      {r.bonus > 0 ? (
                        <span className="badge badge-success">+{formatSom(r.bonus)}</span>
                      ) : (
                        <span className="xd-muted">—</span>
                      )}
                    </td>
                    <td className="yb-col-act r">
                      <div className="xd-acts">
                        <button
                          type="button"
                          className={`btn btn-sm ${r.remaining > 0 ? "btn-primary" : "btn-secondary"}`}
                          onClick={() => setPayTarget({ row: r, kind: "SALARY" })}
                        >
                          <Banknote className="ic" size={14} />
                          To‘lash
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setPayTarget({ row: r, kind: "BONUS" })}
                        >
                          <Gift className="ic" size={14} />
                          Mukofot
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <TableFoot paged={paged} noun="xodim" onExport={exportRows} />
      </div>

      {payTarget && (
        <PayModal
          key={`${payTarget.row.id}:${payTarget.kind}`}
          row={payTarget.row}
          kind={payTarget.kind}
          periodLabel={PERIOD_LABELS[period]}
          onClose={() => setPayTarget(null)}
          onPaid={() => {
            setPayTarget(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function PayModal({
  row,
  kind,
  periodLabel,
  onClose,
  onPaid,
}: {
  row: Row;
  kind: PayKind;
  periodLabel: string;
  onClose: () => void;
  onPaid: () => void;
}) {
  const bonus = kind === "BONUS";
  const [amount, setAmount] = useState(!bonus && row.remaining > 0 ? String(row.remaining) : "");
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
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
      body: JSON.stringify({ employeeId: row.id, amount: Number(amount), method, note, kind }),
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
      onClose={onClose}
      busy={saving}
      onSubmit={pay}
      width={520}
      className="rfm-xl"
      title={bonus ? "Mukofot berish" : "Oylik to‘lash"}
      description={`${row.name} · ${periodLabel.toLowerCase()}`}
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
            Mukofot hisoblangan oylikka qo‘shimcha to‘lov hisoblanadi va oylik qoldig‘ini kamaytirmaydi. Shu davrda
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
            <span>Qoldiq</span>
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

      <RfField label="To‘lov turi" group>
        <RfSegment
          value={method}
          onChange={setMethod}
          ariaLabel="To‘lov turi"
          options={[
            ["CASH", "Naqd"],
            ["CARD", "Karta"],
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
