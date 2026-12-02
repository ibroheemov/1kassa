"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, Loader2, Users } from "lucide-react";
import { formatCompact, formatNumber, formatSom } from "@/lib/format";
import { RfModal } from "../RfModal";
import { Hero, PeriodSwitch, exportCsv, readError } from "../xodimlar/shared";
import { LEDGER_PERIODS, PERIOD_TEXT, type LedgerPeriod } from "./shared";
import "./moliya.css";

type SellerRow = { id: string | null; name: string; receipts: number; revenue: number; profit: number; itemsQty: number };
type Totals = { receipts: number; revenue: number; profit: number; itemsQty: number };

/** New design -> Moliya -> Sotuvchilar: sales per seller in the branch, with what each one sold. */
export function SotuvchilarView() {
  const [period, setPeriod] = useState<LedgerPeriod>("month");
  const [rows, setRows] = useState<SellerRow[]>([]);
  const [totals, setTotals] = useState<Totals>({ receipts: 0, revenue: 0, profit: 0, itemsQty: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<SellerRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/sellers?period=${period}`);
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      setRows(data.rows ?? []);
      setTotals(data.totals ?? { receipts: 0, revenue: 0, profit: 0, itemsQty: 0 });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ma’lumotni yuklab bo‘lmadi");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the sellers for the chosen period
    load();
  }, [load]);

  const best = rows[0];

  function exportRows() {
    exportCsv(
      `sotuvchilar-${period}.csv`,
      ["Sotuvchi", "Cheklar", "Sotilgan dona", "Sotuv summasi", "Foyda"],
      rows.map((r) => [r.name, r.receipts, r.itemsQty, r.revenue, r.profit])
    );
  }

  return (
    <div className="sv-page mo-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Sotuvchilar</h1>
          <p className="t-body-sm">
            Har bir sotuvchining savdosi · {PERIOD_TEXT[period]}
            {loading && <Loader2 className="ic mo-spin" size={14} aria-label="Yuklanmoqda" />}
          </p>
        </div>
        <div className="acts">
          <PeriodSwitch value={period} onChange={setPeriod} options={LEDGER_PERIODS} ariaLabel="Davr" />
        </div>
      </div>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="sv-kpis">
        <Hero tone="primary" label="Sotuv summasi" value={formatCompact(totals.revenue)} unit="UZS" foot={`${formatNumber(totals.receipts)} ta chek`} />
        <Hero tone="success" label="Foyda" value={formatCompact(totals.profit)} unit="UZS" foot="Sotuvlardan" />
        <Hero tone="info" label="Sotilgan" value={formatNumber(totals.itemsQty)} unit="dona" foot={`${rows.length} ta sotuvchi`} />
        <Hero
          tone="brand"
          label="Eng ko‘p sotgan"
          value={best ? best.name : "—"}
          foot={best ? `${formatCompact(best.revenue)} UZS · ${Math.round((best.revenue / Math.max(1, totals.revenue)) * 100)}%` : "Bu davrda savdo yo‘q"}
        />
      </div>

      <div className="card sv-card">
        {!loading && rows.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <Users className="ic" size={28} />
            </span>
            <h4>Bu davrda savdo yo‘q</h4>
            <p>Boshqa davrni tanlab ko‘ring.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Sotuvchi</th>
                  <th className="r">Cheklar</th>
                  <th className="r">Sotilgan</th>
                  <th className="r">Sotuv summasi</th>
                  <th>Ulushi</th>
                  <th className="r">Foyda</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const share = Math.round((r.revenue / Math.max(1, totals.revenue)) * 100);
                  return (
                    <tr key={r.id ?? "admin"} className="sv-row" tabIndex={0} onClick={() => setDetail(r)}>
                      <td>
                        <b>{r.name}</b>
                      </td>
                      <td className="r mono">{formatNumber(r.receipts)}</td>
                      <td className="r mono">{formatNumber(r.itemsQty)} dona</td>
                      <td className="r mono strong">{formatSom(r.revenue)}</td>
                      <td>
                        <span className="mo-share" title={`${share}%`}>
                          <span className="mo-bar-track" aria-hidden="true">
                            <span className="mo-bar-fill is-primary" style={{ width: `${share}%` }} />
                          </span>
                          <small className="mono">{share}%</small>
                        </span>
                      </td>
                      <td className="r mono">{formatSom(r.profit)}</td>
                      <td className="yb-col-act r">
                        <button
                          type="button"
                          className="row-act"
                          aria-label={`${r.name}: sotilgan mahsulotlar`}
                          title="Sotilgan mahsulotlar"
                          onClick={(event) => {
                            event.stopPropagation();
                            setDetail(r);
                          }}
                        >
                          <Eye className="ic" size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && (
          <div className="sv-foot">
            <span className="t-caption">{rows.length} ta sotuvchi</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={exportRows}>
              Excelga yuklash
            </button>
          </div>
        )}
      </div>

      {detail && <SoldItemsModal seller={detail} period={period} onClose={() => setDetail(null)} />}
    </div>
  );
}

type ItemRow = { name: string; qty: number; amount: number };
type Items = { receipts: number; totalSales: number; totalProfit: number; items: ItemRow[] };

function SoldItemsModal({ seller, period, onClose }: { seller: SellerRow; period: LedgerPeriod; onClose: () => void }) {
  const [data, setData] = useState<Items | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams({ period, employeeId: seller.id ?? "null" });
    let cancelled = false;
    fetch(`/api/finance/sellers/items?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(await readError(res));
        return res.json();
      })
      .then((json) => !cancelled && setData(json))
      .catch((err: Error) => !cancelled && setError(err.message || "Yuklab bo‘lmadi"));
    return () => {
      cancelled = true;
    };
  }, [seller.id, period]);

  return (
    <RfModal
      open
      onClose={onClose}
      title={seller.name}
      description={`Sotilgan mahsulotlar · ${PERIOD_TEXT[period]}`}
      icon={<Users className="ic" size={20} />}
      width={560}
    >
      {error ? (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      ) : !data ? (
        <div className="mo-loading">
          <Loader2 className="ic mo-spin" size={22} />
        </div>
      ) : (
        <>
          <div className="mo-handover-sum">
            <div>
              <span>Sotuv summasi</span>
              <b className="mono">{formatSom(data.totalSales)}</b>
            </div>
            <div>
              <span>Cheklar</span>
              <b className="mono">{formatNumber(data.receipts)}</b>
            </div>
          </div>
          {data.items.length === 0 ? (
            <p className="t-body-sm mo-empty">Mahsulot yo‘q.</p>
          ) : (
            <ul className="mo-items">
              {data.items.map((item, index) => (
                <li key={index}>
                  <span className="rf-ellipsis">{item.name}</span>
                  <span className="mono">{formatNumber(item.qty)} dona</span>
                  <b className="mono">{formatSom(item.amount)}</b>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </RfModal>
  );
}
