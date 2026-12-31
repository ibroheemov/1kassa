"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Eye, Loader2, Search, Users } from "lucide-react";
import { formatNumber, formatSom } from "@/lib/format";
import { qtyText, totalCells, totalText, type QtyTotal } from "@/lib/units";
import { RfModal } from "../RfModal";
import { PeriodSwitch, exportCsv, readError } from "../xodimlar/shared";
import { LEDGER_PERIODS, PERIOD_TEXT, type LedgerPeriod } from "./shared";
import "./moliya.css";

type SellerRow = { id: string | null; name: string; receipts: number; revenue: number; profit: number; sold: QtyTotal };
type SortKey = "name" | "receipts" | "sold" | "revenue" | "profit";
type Totals = { receipts: number; revenue: number; profit: number };

const sortValue = (row: SellerRow, key: Exclude<SortKey, "name">) => (key === "sold" ? totalCells(row.sold)[0] : row[key]);

/** New design -> Boshqaruv -> Sotuvchilar: sales per seller in the branch, with what each one sold. */
export function SotuvchilarView() {
  const [period, setPeriod] = useState<LedgerPeriod>("month");
  const [rows, setRows] = useState<SellerRow[]>([]);
  const [totals, setTotals] = useState<Totals>({ receipts: 0, revenue: 0, profit: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<SellerRow | null>(null);
  const [query, setQuery] = useState("");
  // Biggest sellers first, as the server sends them.
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "revenue", dir: "desc" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/sellers?period=${period}`);
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      setRows(data.rows ?? []);
      setTotals(data.totals ?? { receipts: 0, revenue: 0, profit: 0 });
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

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows.slice();
    const sign = sort.dir === "asc" ? 1 : -1;
    return list.sort((a, b) =>
      sort.key === "name" ? sign * a.name.localeCompare(b.name, "uz") : sign * (sortValue(a, sort.key) - sortValue(b, sort.key)),
    );
  }, [rows, query, sort]);

  // First click sorts names A-Z and numbers biggest first; clicking the same column again flips it.
  function sortBy(key: SortKey) {
    setSort((cur) => (cur.key === key ? { key, dir: cur.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }));
  }

  function sortTh(k: SortKey, label: string, right?: boolean) {
    const active = sort.key === k;
    const Icon = !active ? ChevronsUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th key={k} className={right ? "r" : undefined} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" className={`mo-sort${active ? " is-active" : ""}`} onClick={() => sortBy(k)}>
          {label}
          <Icon className="ic" size={14} aria-hidden="true" />
        </button>
      </th>
    );
  }

  function exportRows() {
    exportCsv(
      `sotuvchilar-${period}.csv`,
      ["Sotuvchi", "Cheklar", "Sotilgan", "Birlik", "Sotuv summasi", "Foyda"],
      visible.map((r) => [r.name, r.receipts, ...totalCells(r.sold), r.revenue, r.profit])
    );
  }

  return (
    <div className="sv-page xd-page mo-page">
      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <label className="control control-soft control-lg sv-search xd-search">
            <Search size={24} strokeWidth={1.6} aria-hidden="true" />
            <input
              placeholder="Sotuvchi ismi"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Sotuvchi qidirish"
            />
          </label>
          <PeriodSwitch value={period} onChange={setPeriod} options={LEDGER_PERIODS} ariaLabel="Davr" />
        </div>

        {error && <div className="alert alert-danger sv-error">{error}</div>}

        {!loading && visible.length === 0 ? (
          <div className="empty xd-empty">
            <svg className="xd-empty-outline" aria-hidden="true">
              <rect />
            </svg>
            <Users className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
            <h4>{rows.length > 0 ? "Sotuvchi topilmadi" : "Bu davrda savdo yo‘q"}</h4>
            <p>{rows.length > 0 ? "Qidiruvni o‘zgartirib ko‘ring." : "Boshqa davrni tanlab ko‘ring."}</p>
          </div>
        ) : (
          <div className={`tbl-wrap${loading ? " sv-loading" : ""}`}>
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  {sortTh("name", "Sotuvchi")}
                  {sortTh("receipts", "Cheklar", true)}
                  {sortTh("sold", "Sotilgan", true)}
                  {sortTh("revenue", "Sotuv summasi", true)}
                  <th>Ulushi</th>
                  {sortTh("profit", "Foyda", true)}
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const share = Math.round((r.revenue / Math.max(1, totals.revenue)) * 100);
                  return (
                    <tr key={r.id ?? "admin"} className="sv-row" tabIndex={0} onClick={() => setDetail(r)}>
                      <td>
                        <b>{r.name}</b>
                      </td>
                      <td className="r mono">{formatNumber(r.receipts)}</td>
                      <td className="r mono">{totalText(r.sold)}</td>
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
        {visible.length > 0 && (
          <div className="sv-foot">
            <span className="t-caption">{visible.length} ta sotuvchi</span>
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

type ItemRow = { name: string; qty: number; unit: string; amount: number };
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
                  <span className="mono">{qtyText(item.qty, item.unit)}</span>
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
