"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Download, MapPin, MoreHorizontal, Pencil, Plus, Search, Star, Store, Trash2 } from "lucide-react";
import { googleMapsUrl } from "@/lib/mapLinks";
import { formatCompact, formatNumber } from "@/lib/format";
import { periodToParams, toDateInputValue, toMonthInputValue, type PeriodValue } from "@/lib/period";
import type { BranchReport, BranchReportRow } from "@/lib/branchReport";
import { RfModal } from "../RfModal";
import { Hero, exportCsv, readError } from "../xodimlar/shared";
import { BranchFormDrawer } from "./BranchFormDrawer";
import type { BranchRow } from "./types";
import "../sotuvlar.css";
import "../xodimlar/xodimlar.css";
import "./branch-report.css";
import "./filiallar.css";

type PeriodKind = "today" | "yesterday" | "month" | "range";

const PERIODS: [PeriodKind, string][] = [
  ["today", "Bugun"],
  ["yesterday", "Kecha"],
  ["month", "Oy"],
  ["range", "Oraliq"],
];

const som = (n: number) => formatNumber(Math.round(n));

type MenuState = { id: string; right: number; top?: number; bottom?: number } | null;
const MENU_HEIGHT = 200;

/**
 * Filiallar: every branch's figures for a period, with where it is and who manages it. With one branch it is just that
 * branch's figures (nothing to compare); with several it also shows the comparison bars and the store total.
 */
export function BranchReportView({ initial, branches }: { initial: BranchReport; branches: BranchRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState<BranchRow | "new" | null>(null);
  const [menu, setMenu] = useState<MenuState>(null);
  const [deleteTarget, setDeleteTarget] = useState<BranchRow | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [settingMainId, setSettingMainId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const infoById = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const today = toDateInputValue(new Date());
  const [report, setReport] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [periodKind, setPeriodKind] = useState<PeriodKind>("month");
  const [month, setMonth] = useState(toMonthInputValue(new Date()));
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);

  const period: PeriodValue | null =
    periodKind === "month"
      ? { kind: "month", month }
      : periodKind === "range"
        ? from && to && from <= to
          ? { kind: "range", from, to }
          : null
        : { kind: periodKind };
  const periodKey = period ? JSON.stringify(period) : "";
  const firstRun = useRef(true);

  useEffect(() => {
    // The server already rendered this month.
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (!periodKey) return;
    const params = periodToParams(JSON.parse(periodKey) as PeriodValue);
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shows the spinner while the new period loads
    setLoading(true);
    fetch(`/api/branches/report?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(await readError(res));
        return res.json() as Promise<BranchReport>;
      })
      .then((next) => {
        if (cancelled) return;
        setReport(next);
        setError("");
      })
      .catch((err: Error) => !cancelled && setError(err.message || "Hisobotni yuklab bo‘lmadi"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [periodKey]);

  const periodText =
    periodKind === "today" ? "Bugun" : periodKind === "yesterday" ? "Kecha" : periodKind === "month" ? month : `${from} — ${to}`;
  const { rows: allRows, total } = report;
  // Comparing makes sense only between branches: with one, the bars, the "most sales" card and the total row would
  // just repeat the same figures.
  const multi = allRows.length > 1;
  const rows = allRows.filter((row) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return row.name.toLowerCase().includes(q) || !!infoById.get(row.id)?.address?.toLowerCase().includes(q);
  });
  const menuBranch = menu ? (infoById.get(menu.id) ?? null) : null;
  const maxSales = Math.max(1, ...allRows.map((row) => row.sales));
  const best = allRows.reduce<BranchReportRow | null>((top, row) => (row.sales > (top?.sales ?? 0) ? row : top), null);
  const average = (row: Pick<BranchReportRow, "sales" | "receipts">) => (row.receipts ? Math.round(row.sales / row.receipts) : 0);

  // The row menu is fixed-positioned; close it on any outside click, scroll, resize or Escape.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  async function makeMain(branch: BranchRow) {
    setActionError("");
    setSettingMainId(branch.id);
    const res = await fetch(`/api/branches/${branch.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isMain: true }),
    });
    setSettingMainId(null);
    if (!res.ok) return setActionError(await readError(res));
    router.refresh();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");
    const res = await fetch(`/api/branches/${deleteTarget.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!res.ok) return setDeleteError(await readError(res));
    setDeleteTarget(null);
    router.refresh();
  }

  function download() {
    const header = ["Filial", "Savdo", "Foyda", "Cheklar", "O‘rtacha chek", "Chiqim", "Kassa qoldig‘i", "Ombor (tan narx)", "Ombor (sotuv narxi)", "Ta’minotchi qarzi", "Xodimlar", "Faol buyurtmalar"];
    const line = (name: string, r: Omit<BranchReportRow, "id" | "name" | "isMain">) => [
      name, r.sales, r.profit, r.receipts, average(r), r.expenses, r.cashBalance, r.stockCost, r.stockValue, r.supplierDebt, r.employees, r.openOrders,
    ];
    exportCsv(`filiallar-hisoboti-${periodText.replace(/\s+/g, "")}.csv`, header, [...rows.map((r) => line(r.name, r)), ...(multi ? [line("Jami", total)] : [])]);
  }

  return (
    <div className="sv-page xd-page br-page">
      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="sv-kpis">
        <Hero tone="primary" label="Jami savdo" value={formatCompact(total.sales)} unit="UZS" foot={`${formatNumber(total.receipts)} ta chek`} />
        <Hero tone="secondary" label="Foyda" value={formatCompact(total.profit)} unit="UZS" foot={`Chiqim: ${formatCompact(total.expenses)} UZS`} />
        {multi && (
          <Hero
            tone="info"
            label="Eng ko‘p savdo"
            value={best ? best.name : "—"}
            foot={best ? `${formatCompact(best.sales)} UZS · ${Math.round((best.sales / Math.max(1, total.sales)) * 100)}%` : "Bu davrda savdo yo‘q"}
          />
        )}
        <Hero tone="brand" label="Ombor qiymati" value={formatCompact(total.stockCost)} unit="UZS" foot="Hozirgi qoldiq, tan narxida" />
      </div>

      {multi && (
        <div className="card br-card">
          <div className="br-card-h">
            <h2 className="t-h3">Savdo bo‘yicha</h2>
            <span className="t-caption">Har bir filialning savdosi va umumiy savdodagi ulushi</span>
          </div>
          {total.sales === 0 ? (
            <p className="t-body-sm br-empty">Bu davrda savdo yo‘q.</p>
          ) : (
            <ul className="br-bars">
              {allRows.map((row) => {
                const share = Math.round((row.sales / total.sales) * 100);
                return (
                  <li
                    key={row.id}
                    className="br-bar-row"
                    title={`${row.name}: ${som(row.sales)} so‘m · ${share}% · ${formatNumber(row.receipts)} ta chek`}
                  >
                    <span className="br-bar-name rf-ellipsis">{row.name}</span>
                    <span className="br-bar-track" aria-hidden="true">
                      {row.sales > 0 && <span className="br-bar-fill" style={{ width: `${(row.sales / maxSales) * 100}%` }} />}
                    </span>
                    <span className="br-bar-val mono">
                      {formatCompact(row.sales)} <small>· {share}%</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="card sv-card br-table-card">
        <div className="tbl-bar sv-bar">
          <label className="control control-soft control-lg sv-search xd-search">
            <Search size={24} strokeWidth={1.6} aria-hidden="true" />
            <input
              placeholder="Filial nomi yoki manzili"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Filial qidirish"
            />
          </label>
          <div className="seg" role="tablist" aria-label="Davr">
            {PERIODS.map(([key, label]) => (
              <button
                type="button"
                key={key}
                role="tab"
                aria-selected={periodKind === key}
                className={periodKind === key ? "is-active" : ""}
                onClick={() => setPeriodKind(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {periodKind === "month" && (
            <label className="control control-soft control-lg sv-date">
              <CalendarDays className="ic" size={16} />
              <input
                type="month"
                value={month}
                max={toMonthInputValue(new Date())}
                onChange={(event) => setMonth(event.target.value || toMonthInputValue(new Date()))}
                aria-label="Oy"
              />
            </label>
          )}
          {periodKind === "range" && (
            <>
              <label className="control control-soft control-lg sv-date">
                <CalendarDays className="ic" size={16} />
                <input type="date" value={from} max={to || today} onChange={(event) => setFrom(event.target.value)} aria-label="Boshlanish sanasi" />
              </label>
              <span className="sv-dash">—</span>
              <label className="control control-soft control-lg sv-date">
                <CalendarDays className="ic" size={16} />
                <input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} aria-label="Tugash sanasi" />
              </label>
            </>
          )}
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setDrawer("new")}>
            <Plus className="ic" size={18} />
            Yangi filial
          </button>
        </div>

        {actionError && <div className="alert alert-danger sv-error">{actionError}</div>}

        {rows.length === 0 ? (
          <div className="empty xd-empty">
            <svg className="xd-empty-outline" aria-hidden="true">
              <rect />
            </svg>
            <Store className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
            <h4>Filial topilmadi</h4>
            <p>Qidiruvni o‘zgartirib ko‘ring.</p>
          </div>
        ) : (
          <div className={`tbl-wrap${loading ? " sv-loading" : ""}`}>
            <table className="tbl sv-tbl br-tbl">
              <thead>
                <tr>
                  <th>Filial</th>
                  <th>Joylashuv</th>
                  <th className="r">Savdo</th>
                  <th className="r">Cheklar</th>
                  <th className="r" title="Hozirgi naqd va karta qoldig‘i">Kassa qoldig‘i</th>
                  <th className="r">Ta’minotchi qarzi</th>
                  <th className="r">Xodimlar</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const info = infoById.get(row.id);
                  return (
                    <tr key={row.id} className="sv-row" tabIndex={0} onClick={() => info && setDrawer(info)}>
                      <td>
                        <div className="yb-name">
                          <span className="yb-avatar" aria-hidden="true">
                            {row.name.trim().charAt(0).toUpperCase() || "?"}
                          </span>
                          <div className="sv-cell">
                            <b className="rf-ellipsis">
                              {row.name}
                              {row.isMain && <span className="badge badge-sm badge-primary xd-inline-badge">Asosiy</span>}
                            </b>
                            <span className="rf-ellipsis">{info?.address || "Manzil kiritilmagan"}</span>
                          </div>
                        </div>
                      </td>
                      <td onClick={(event) => event.stopPropagation()}>
                        {info && info.lat != null && info.lng != null ? (
                          <div className="sv-cell">
                            <span className="badge badge-success">
                              <MapPin className="ic" size={12} />
                              Belgilangan · {info.radius} m
                            </span>
                            <a
                              className="fl-map"
                              style={{ marginLeft: 0 }}
                              href={googleMapsUrl(info.lat, info.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Xaritada ochish
                            </a>
                          </div>
                        ) : (
                          <span className="badge badge-warning">Belgilanmagan</span>
                        )}
                      </td>
                      <td className="r mono strong">{som(row.sales)}</td>
                      <td className="r mono">{formatNumber(row.receipts)}</td>
                      <td className="r mono">{som(row.cashBalance)}</td>
                      <td className="r mono">{som(row.supplierDebt)}</td>
                      <td className="r mono">{formatNumber(row.employees)}</td>
                      <td className="yb-col-act r" onClick={(event) => event.stopPropagation()}>
                        {info && (
                          <button
                            type="button"
                            className="row-act"
                            aria-label={`${row.name}: amallar`}
                            aria-haspopup="menu"
                            aria-expanded={menu?.id === row.id}
                            onClick={(event) => {
                              event.stopPropagation();
                              const rect = event.currentTarget.getBoundingClientRect();
                              const right = window.innerWidth - rect.right;
                              const below = window.innerHeight - rect.bottom;
                              setMenu(
                                menu?.id === row.id
                                  ? null
                                  : below >= MENU_HEIGHT || below >= rect.top
                                    ? { id: row.id, top: rect.bottom + 4, right }
                                    : { id: row.id, bottom: window.innerHeight - rect.top + 4, right },
                              );
                            }}
                          >
                            <MoreHorizontal className="ic" size={18} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {multi && (
                <tfoot>
                  <tr>
                    <td colSpan={2}>Jami</td>
                    <td className="r mono">{som(total.sales)}</td>
                    <td className="r mono">{formatNumber(total.receipts)}</td>
                    <td className="r mono">{som(total.cashBalance)}</td>
                    <td className="r mono">{som(total.supplierDebt)}</td>
                    <td className="r mono">{formatNumber(total.employees)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        <div className="sv-foot br-foot">
          <span className="t-caption">
            Savdo va cheklar tanlangan davr bo‘yicha. Kassa va qarz hozirgi holat.
          </span>
          <button type="button" className="btn btn-outline btn-sm" onClick={download}>
            <Download className="ic" size={16} />
            Excelga yuklash
          </button>
        </div>
      </div>

      {menu && menuBranch && (
        <div
          className="menu xd-menu"
          role="menu"
          style={{ top: menu.top, bottom: menu.bottom, right: menu.right }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setMenu(null);
              setDrawer(menuBranch);
            }}
          >
            <Pencil className="ic" size={16} />
            Tahrirlash
          </button>
          {!menuBranch.isMain && (
            <>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={settingMainId === menuBranch.id}
                onClick={() => {
                  setMenu(null);
                  makeMain(menuBranch);
                }}
              >
                <Star className="ic" size={16} />
                Asosiy qilish
              </button>
              <div className="menu-sep" />
              <button
                type="button"
                role="menuitem"
                className="menu-item is-danger"
                onClick={() => {
                  setMenu(null);
                  setDeleteError("");
                  setDeleteTarget(menuBranch);
                }}
              >
                <Trash2 className="ic" size={16} />
                O‘chirish
              </button>
            </>
          )}
        </div>
      )}

      {drawer && (
        <BranchFormDrawer
          key={drawer === "new" ? "new" : drawer.id}
          branch={drawer === "new" ? null : drawer}
          onClose={() => setDrawer(null)}
          onSaved={() => router.refresh()}
        />
      )}

      <RfModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        busy={deleting}
        width={440}
        title="Filialni o‘chirasizmi?"
        icon={<Trash2 className="ic" size={20} />}
        iconTone="danger"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Bekor qilish
            </button>
            <button type="button" className={`btn btn-danger${deleting ? " is-loading" : ""}`} onClick={confirmDelete} disabled={deleting}>
              O‘chirish
            </button>
          </>
        }
      >
        {deleteTarget && (
          <>
            <p className="t-body-sm">
              «{deleteTarget.name}» o‘chiriladi. Filialda xodim bo‘lsa, o‘chirib bo‘lmaydi. Bu amalni ortga qaytarib bo‘lmaydi.
            </p>
            {deleteError && (
              <div className="alert alert-danger rfm-alert" role="alert">
                <p>{deleteError}</p>
              </div>
            )}
          </>
        )}
      </RfModal>
    </div>
  );
}
