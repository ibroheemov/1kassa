"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDateTime, formatSom } from "@/lib/format";
import { RfModal } from "../RfModal";
import { readError } from "../xodimlar/shared";

type Shift = {
  id: string;
  status: "OPEN" | "CLOSED";
  openedByName: string;
  openedAt: string;
  openingCounted: number;
  openingExpected: number;
  closedByName: string | null;
  closedAt: string | null;
  closingCounted: number | null;
  closingExpected: number | null;
  forceClosed: boolean;
  totals: { sales: number; salesTotal: number; cashIn: number; cashOut: number; cardIn: number };
};

function Count({ counted, expected }: { counted: number; expected: number }) {
  const difference = counted - expected;
  return (
    <div className="sv-cell sv-amount">
      <b className="mono">{formatSom(counted)}</b>
      {difference === 0 ? (
        <span>Farq yo‘q</span>
      ) : (
        <span className={difference < 0 ? "mo-short" : "mo-over"}>
          {difference < 0 ? "Kamomad −" : "Ortiqcha +"}
          {formatSom(Math.abs(difference))}
        </span>
      )}
    </div>
  );
}

/** The admin's view of cashier shifts. `version` changes whenever the page reloads its figures. */
export function ShiftsCard({ version, onChanged }: { version: unknown; onChanged: () => void }) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [canForceClose, setCanForceClose] = useState(false);
  const [target, setTarget] = useState<Shift | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/shifts");
    if (!res.ok) return;
    const data = await res.json();
    setShifts(data.shifts ?? []);
    setCanForceClose(Boolean(data.canForceClose));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reloads with the rest of the page
    load();
  }, [load, version]);

  async function forceClose() {
    if (!target) return;
    setSaving(true);
    setError("");
    const res = await fetch(`/api/shifts/${target.id}/close`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force: true }),
    });
    setSaving(false);
    if (!res.ok) return setError(await readError(res));
    setTarget(null);
    load();
    onChanged();
  }

  return (
    <div className="card mo-card">
      <div className="mo-card-h">
        <div>
          <h2 className="t-h3">Smenalar</h2>
          <span className="t-caption">
            Smenani kassir Kassa sahifasida ochadi va yopadi. Farqlar quyida tasdiqlanadi.
          </span>
        </div>
      </div>
      {shifts.length === 0 ? (
        <p className="t-body-sm mo-empty">Hali smena yo‘q.</p>
      ) : (
        <div className="tbl-wrap">
          <table className="tbl sv-tbl">
            <thead>
              <tr>
                <th>Kassir</th>
                <th className="r">Ochilishda</th>
                <th className="r">Savdo</th>
                <th className="r">Naqd kirim / chiqim</th>
                <th className="r">Yopilishda</th>
                <th className="r" aria-label="Amallar" />
              </tr>
            </thead>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="sv-cell">
                      <b className="rf-ellipsis">{s.openedByName}</b>
                      <span>
                        {formatDateTime(s.openedAt)} — {s.closedAt ? formatDateTime(s.closedAt) : "ochiq"}
                      </span>
                    </div>
                  </td>
                  <td className="r">
                    <Count counted={s.openingCounted} expected={s.openingExpected} />
                  </td>
                  <td className="r">
                    <div className="sv-cell sv-amount">
                      <b className="mono">{formatSom(s.totals.salesTotal)}</b>
                      <span>
                        {s.totals.sales} ta · karta {formatSom(s.totals.cardIn)}
                      </span>
                    </div>
                  </td>
                  <td className="r mono">
                    +{formatSom(s.totals.cashIn)} / −{formatSom(s.totals.cashOut)}
                  </td>
                  <td className="r">
                    {s.status === "OPEN" ? (
                      <span className="badge badge-sm badge-success">Ochiq</span>
                    ) : s.forceClosed || s.closingCounted === null ? (
                      <span className="badge badge-sm badge-warning">Sanoqsiz yopilgan</span>
                    ) : (
                      <Count counted={s.closingCounted} expected={s.closingExpected ?? s.closingCounted} />
                    )}
                  </td>
                  <td className="r">
                    {s.status === "OPEN" && canForceClose && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setTarget(s)}>
                        Majburan yopish
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <RfModal
        open={!!target}
        onClose={() => setTarget(null)}
        busy={saving}
        width={440}
        title="Smenani majburan yopasizmi?"
        description={target ? `${target.openedByName} ochgan smena pul sanalmasdan yopiladi.` : undefined}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setTarget(null)} disabled={saving}>
              Bekor qilish
            </button>
            <button
              type="button"
              className={`btn btn-danger${saving ? " is-loading" : ""}`}
              onClick={forceClose}
              disabled={saving}
            >
              Yopish
            </button>
          </>
        }
      >
        <p className="t-body-sm">
          Odatda kassir pulni sanab o‘zi yopadi. Bundan faqat unutilgan smena uchun foydalaning.
        </p>
        {error && (
          <div className="alert alert-danger rfm-alert" role="alert">
            <p>{error}</p>
          </div>
        )}
      </RfModal>
    </div>
  );
}
