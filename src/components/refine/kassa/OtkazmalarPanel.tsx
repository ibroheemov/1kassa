"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeftRight } from "lucide-react";
import { formatDateTime, formatSom } from "@/lib/format";
import { TransferDecide, type Transfer } from "../../shift/CashTransfers";
import { KassaBar, KassaEmpty, type KassaTabProps } from "./KassaBar";
import "../../shift/shift.css";

const STATUS: Record<Transfer["status"], [string, string]> = {
  PENDING: ["Kutilmoqda", "badge-warning"],
  APPROVED: ["Qabul qilingan", "badge-success"],
  REJECTED: ["Rad etilgan", "badge-danger"],
};

/** Kassa -> O‘tkazmalar tab: cash moved between the branch's drawers. */
export function OtkazmalarPanel({
  tab,
  onTab,
  actions,
  transfers,
  loaded,
  onChanged,
}: KassaTabProps & { actions: ReactNode; transfers: Transfer[]; loaded: boolean; onChanged: () => void }) {
  const [error, setError] = useState("");

  return (
    <div className="card sv-card">
      <KassaBar tab={tab} onTab={onTab}>
        {actions}
      </KassaBar>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      {!loaded ? null : transfers.length === 0 ? (
        <KassaEmpty
          icon={<ArrowLeftRight className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />}
          title="Hali o‘tkazma yo‘q"
          text="Bir kassadan ikkinchisiga o‘tkazilgan pul shu yerda ko‘rinadi."
        />
      ) : (
        <div className="tbl-wrap">
          <table className="tbl sv-tbl">
            <thead>
              <tr>
                <th>Sana</th>
                <th>Qayerdan → qayerga</th>
                <th>Kim</th>
                <th className="r">Summa</th>
                <th>Holat</th>
                <th className="r" aria-label="Amallar" />
              </tr>
            </thead>
            <tbody>
              {transfers.map((t) => (
                <tr key={t.id}>
                  <td className="mono">{formatDateTime(t.createdAt)}</td>
                  <td>
                    <div className="sv-cell">
                      <b className="rf-ellipsis">
                        {t.from} → {t.to}
                      </b>
                      {t.note && <span className="rf-ellipsis">{t.note}</span>}
                    </div>
                  </td>
                  <td>
                    <div className="sv-cell">
                      <b>{t.createdByName}</b>
                      {t.decidedByName && <span>qaror: {t.decidedByName}</span>}
                    </div>
                  </td>
                  <td className="r">
                    <b className="mono">{formatSom(t.amount)}</b>
                  </td>
                  <td>
                    <span className={`badge badge-sm ${STATUS[t.status][1]}`}>{STATUS[t.status][0]}</span>
                  </td>
                  <td className="r">{t.canDecide && <TransferDecide id={t.id} onDone={onChanged} onError={setError} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
