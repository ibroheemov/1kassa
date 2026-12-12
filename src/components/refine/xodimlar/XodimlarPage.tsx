"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  Clock,
  Gift,
  ListChecks,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserRound,
  Wallet,
} from "lucide-react";
import type { Employee } from "@prisma/client";
import { formatCompact, formatSom } from "@/lib/format";
import { LegacyScope } from "../LegacyScope";
import { RfField, RfModal } from "../RfModal";
import { FaceCheckInModal } from "@/components/employees/FaceCheckInModal";
import type { EmployeeRow } from "@/components/employees/EmployeeTable";
import { EmployeeFormDrawer, type DrawerTab } from "./EmployeeFormDrawer";
import { MonthPicker } from "./MonthPicker";
import { monthKey, monthLabel } from "@/lib/month";
import type { AttendanceSummary } from "@/lib/payroll";
import type { BranchOption } from "../filiallar/types";
import { checkInPlace } from "@/lib/branchLocation";
import { PayModal, type PayKind, type PayrollRow } from "./PayModal";
import {
  Hero,
  HeroCardsIcon,
  Loading,
  TableFoot,
  TimeSelect,
  exportCsv,
  localDateKey,
  readError,
  salaryUnit,
  useApi,
  usePaged,
} from "./shared";

type MenuState = { id: string; right: number; top?: number; bottom?: number } | null;

// Whether the summary cards above the table are hidden, remembered on this device.
const KPIS_HIDDEN_KEY = "savdo_xodimlar_kpis_hidden";
const KPIS_EVENT = "savdo-xodimlar-kpis";
function subscribeKpis(onChange: () => void) {
  window.addEventListener(KPIS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(KPIS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
function setKpisHidden(hidden: boolean) {
  localStorage.setItem(KPIS_HIDDEN_KEY, hidden ? "1" : "0");
  window.dispatchEvent(new Event(KPIS_EVENT));
}

// Rough height of the longest row menu, used to open it upward when there is no room below.
const MENU_HEIGHT = 330;

/**
 * New design -> Xodimlar, one page: the staff list for one calendar month, with today's check-in, the month's
 * attendance and what each person earned, was paid and is still owed. A row opens that person's month:
 * the attendance calendar, how the pay was worked out, and the edit form.
 */
export function XodimlarPage({
  employees,
  branches,
  canSeePay,
}: {
  employees: EmployeeRow[];
  branches: BranchOption[];
  /** Whether pay is shown (see canSeePay in lib/payroll); without it, attendance only. */
  canSeePay: boolean;
}) {
  const router = useRouter();
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [payReloadKey, setPayReloadKey] = useState(0);
  const kpisHidden = useSyncExternalStore(subscribeKpis, () => localStorage.getItem(KPIS_HIDDEN_KEY) === "1", () => false);
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState<{ employee: Employee | "new"; tab: DrawerTab } | null>(null);
  const [payTarget, setPayTarget] = useState<{ row: PayrollRow; kind: PayKind } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeRow | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [checkInTarget, setCheckInTarget] = useState<EmployeeRow | null>(null);
  const [fixTarget, setFixTarget] = useState<EmployeeRow | null>(null);
  const [fixTime, setFixTime] = useState("");
  const [fixError, setFixError] = useState("");
  const [fixSaving, setFixSaving] = useState(false);
  const [menu, setMenu] = useState<MenuState>(null);
  const kpisRef = useRef<HTMLDivElement>(null);

  // Animate the cards only after the first paint, so a page that opens with them hidden doesn't play the collapse.
  // A data attribute, not a class: React rewrites className on every toggle and would drop it.
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => kpisRef.current?.setAttribute("data-ready", ""));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const branchNames = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  // Full payroll rows when pay is shown; otherwise only the attendance part of each.
  const payroll = useApi<{ rows?: (AttendanceSummary | PayrollRow)[] }>(`/api/payroll?month=${month}`);
  const summaryById = useMemo(
    () => new Map((payroll.data?.rows ?? []).map((r) => [r.id, r as AttendanceSummary])),
    [payroll.data],
  );
  const payrollById = useMemo(
    () => new Map(canSeePay ? (payroll.data?.rows ?? []).map((r) => [r.id, r as PayrollRow]) : []),
    [payroll.data, canSeePay],
  );
  const showBranch = branches.length > 1;

  const total = employees.length;
  const presentCount = employees.filter((e) => e.presentToday).length;
  const onShiftCount = employees.filter((e) => e.onShift).length;
  const totalPay = employees.reduce((sum, e) => sum + (payrollById.get(e.id)?.pay ?? 0), 0);
  const totalPaid = employees.reduce((sum, e) => sum + (payrollById.get(e.id)?.paid ?? 0), 0);
  const totalAbsent = employees.reduce((sum, e) => sum + (summaryById.get(e.id)?.absentDays ?? 0), 0);
  const totalLate = employees.reduce((sum, e) => sum + (summaryById.get(e.id)?.lateDays ?? 0), 0);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) => e.name.toLowerCase().includes(q) || e.phone?.toLowerCase().includes(q));
  }, [employees, query]);
  const paged = usePaged(visible);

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

  function refreshAll() {
    router.refresh();
    payroll.reload();
    setPayReloadKey((k) => k + 1);
  }

  function exportRows() {
    const pay = canSeePay ? ["Maosh turi", "Maosh", "Hisoblandi", "To‘landi", "To‘lanishi kerak", "Mukofot"] : [];
    exportCsv(
      `xodimlar-${month}.csv`,
      ["Ism", "Telefon", "Lavozim", "Filial", "Bugun", "Ish kunlari", "Kelgan kunlar", "Kech qolgan", "Kelmagan kunlar", ...pay],
      visible.map((e) => {
        const a = summaryById.get(e.id);
        const p = payrollById.get(e.id);
        return [
          e.name,
          e.phone ?? "",
          e.position ?? "",
          branchNames.get(e.branchId ?? "") ?? "",
          e.onShift ? "Ishda" : e.presentToday ? "Keldi" : "Kelmagan",
          a?.workDays ?? "",
          a?.presentDays ?? "",
          a?.lateDays ?? "",
          a?.absentDays ?? "",
          ...(canSeePay
            ? [salaryUnit(e.salaryType), e.salary, p?.pay ?? "", p?.paid ?? "", p?.remaining ?? "", p?.bonus ?? ""]
            : []),
        ];
      }),
    );
  }

  async function markCheckout(id: string) {
    setMarkingId(id);
    await fetch(`/api/employees/${id}/attendance`, { method: "PATCH" });
    setMarkingId(null);
    refreshAll();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");
    const res = await fetch(`/api/employees/${deleteTarget.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!res.ok) {
      setDeleteError(await readError(res));
      return;
    }
    setDeleteTarget(null);
    refreshAll();
  }

  async function saveFix() {
    if (!fixTarget?.unclosedDate || !fixTime) {
      setFixError("Chiqish vaqtini tanlang");
      return;
    }
    setFixSaving(true);
    setFixError("");
    const res = await fetch(`/api/employees/${fixTarget.id}/attendance`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: localDateKey(fixTarget.unclosedDate), time: fixTime }),
    });
    setFixSaving(false);
    if (!res.ok) {
      setFixError(await readError(res));
      return;
    }
    setFixTarget(null);
    refreshAll();
  }

  const menuEmployee = menu ? employees.find((e) => e.id === menu.id) : null;
  const menuPayroll = menu ? payrollById.get(menu.id) : undefined;

  return (
    <>
      <div
        ref={kpisRef}
        id="xd-kpis"
        className={`xd-kpis${kpisHidden ? " is-hidden" : ""}`}
        inert={kpisHidden}
      >
        <div className="xd-kpis-inner">
          <div className="sv-kpis">
            <Hero tone="primary" label="Xodimlar" value={total} unit="ta" foot={`${presentCount} tasi bugun kelgan`} />
            <Hero
              tone="info"
              label="Hozir ishda"
              value={onShiftCount}
              unit="ta"
              foot={`${total - presentCount} tasi bugun kelmagan`}
            />
            {canSeePay ? (
              <>
                <Hero
                  tone="secondary"
                  label="Hisoblandi"
                  value={formatCompact(totalPay)}
                  unit="UZS"
                  foot={monthLabel(month)}
                />
                <Hero
                  tone="brand"
                  label="To‘landi"
                  value={formatCompact(totalPaid)}
                  unit="UZS"
                  foot={`To‘lanishi kerak: ${formatCompact(Math.max(0, totalPay - totalPaid))} UZS`}
                />
              </>
            ) : (
              <>
                <Hero tone="secondary" label="Kech qolgan" value={totalLate} unit="kun" foot={monthLabel(month)} />
                <Hero tone="brand" label="Kelmagan" value={totalAbsent} unit="kun" foot={monthLabel(month)} />
              </>
            )}
          </div>
        </div>
      </div>

      {payroll.error && (
        <div className="alert alert-danger sv-error" role="alert">
          Davomat va oylikni yuklab bo‘lmadi. Sahifani yangilang; takrorlansa, server jurnalini tekshiring.
        </div>
      )}
      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <label className="control control-soft control-lg sv-search xd-search">
            <Search size={24} strokeWidth={1.6} aria-hidden="true" />
            <input
              placeholder="Ism yoki telefon"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                paged.setPage(1);
              }}
              aria-label="Xodim qidirish"
            />
          </label>
          <MonthPicker value={month} onChange={setMonth} />
          <button
            type="button"
            className="xd-tool-btn"
            onClick={() => setKpisHidden(!kpisHidden)}
            aria-expanded={!kpisHidden}
            aria-controls="xd-kpis"
            aria-label={kpisHidden ? "Kartalarni ko‘rsatish" : "Kartalarni yashirish"}
          >
            <HeroCardsIcon open={!kpisHidden} size={42} />
            <span className="xd-tool-tip" aria-hidden="true">
              {kpisHidden ? "Kartalarni ko‘rsatish" : "Kartalarni yashirish"}
            </span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => setDrawer({ employee: "new", tab: "info" })}
          >
            <Plus className="ic" size={18} />
            Yangi xodim
          </button>
        </div>

        {visible.length === 0 ? (
          <div className="empty xd-empty">
            <svg className="xd-empty-outline" aria-hidden="true">
              <rect />
            </svg>
            <UserRound className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
            <h4>{total === 0 ? "Hali xodim qo‘shilmagan" : "Xodim topilmadi"}</h4>
            <p>
              {total === 0
                ? "Birinchi xodimni qo‘shing: davomat va oylik shu yerdan yuritiladi."
                : "Qidiruvni o‘zgartirib ko‘ring."}
            </p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className={`tbl sv-tbl${payroll.loading ? " sv-loading" : ""}`}>
              <thead>
                <tr>
                  <th>Xodim</th>
                  {showBranch && <th>Filial</th>}
                  <th>Bugun</th>
                  <th>Davomat</th>
                  {canSeePay && (
                    <>
                      <th className="r">Hisoblandi</th>
                      <th className="r">To‘landi</th>
                      <th className="r">To‘lanishi kerak</th>
                    </>
                  )}
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((e) => {
                  const att = summaryById.get(e.id);
                  const pay = payrollById.get(e.id);
                  return (
                    <tr
                      key={e.id}
                      className="sv-row"
                      tabIndex={0}
                      onClick={() => setDrawer({ employee: e, tab: "attendance" })}
                      onKeyDown={(event) => event.key === "Enter" && setDrawer({ employee: e, tab: "attendance" })}
                    >
                      <td>
                        <div className="yb-name">
                          {e.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={e.photoUrl} alt="" className="xd-photo xd-photo-md" />
                          ) : (
                            <span className="yb-avatar" aria-hidden="true">
                              {e.name.trim().charAt(0).toUpperCase() || "?"}
                            </span>
                          )}
                          <div className="sv-cell">
                            <b className="rf-ellipsis">{e.name}</b>
                            <span className="rf-ellipsis">{[e.position, e.phone].filter(Boolean).join(" · ") || "—"}</span>
                          </div>
                        </div>
                      </td>
                      {showBranch && (
                        <td>{branchNames.get(e.branchId ?? "") || <span className="xd-muted">—</span>}</td>
                      )}
                      <td>
                        <div className="xd-acts" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
                          {e.onShift ? (
                            <span className="badge badge-success">
                              <CheckCircle2 className="ic" size={12} />
                              Ishda
                            </span>
                          ) : e.presentToday ? (
                            <span className="badge badge-success">
                              <CheckCircle2 className="ic" size={12} />
                              Keldi
                            </span>
                          ) : (
                            <span className="badge">Kelmagan</span>
                          )}
                          {e.unclosedDate && (
                            <span className="badge badge-warning">
                              <Clock className="ic" size={12} />
                              Chiqish belgilanmagan
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        {att ? (
                          <div className="sv-cell">
                            <b>
                              {att.presentDays} / {att.workDays} kun
                            </b>
                            <span>
                              {att.absentDays === 0 && att.lateDays === 0 ? (
                                att.workDays > 0 ? "To‘liq" : "—"
                              ) : (
                                <>
                                  {att.lateDays > 0 && <span className="xd-warn">{att.lateDays} kech</span>}
                                  {att.lateDays > 0 && att.absentDays > 0 && " · "}
                                  {att.absentDays > 0 && <span className="xd-neg">{att.absentDays} kelmadi</span>}
                                </>
                              )}
                              {att.totalHours != null && ` · ${att.totalHours} soat`}
                            </span>
                          </div>
                        ) : (
                          <span className="xd-muted">—</span>
                        )}
                      </td>
                      {canSeePay && (
                        <>
                          <td className="r mono">{pay ? formatSom(pay.pay) : "—"}</td>
                          <td className="r mono">{pay ? formatSom(pay.paid) : "—"}</td>
                          <td className="r">
                            {pay ? (
                              // Red while money is owed, green once the month's earned pay is fully paid, grey when nothing was earned.
                              <span
                                className={`mono ${pay.remaining > 0 ? "xd-neg" : pay.pay > 0 ? "xd-pos" : "xd-muted"}`}
                              >
                                {formatSom(pay.remaining)}
                              </span>
                            ) : (
                              <span className="xd-muted">—</span>
                            )}
                          </td>
                        </>
                      )}
                      <td className="yb-col-act r" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          className="row-act"
                          aria-label={`${e.name}: amallar`}
                          aria-haspopup="menu"
                          aria-expanded={menu?.id === e.id}
                          onClick={(event) => {
                            event.stopPropagation();
                            const rect = event.currentTarget.getBoundingClientRect();
                            const right = window.innerWidth - rect.right;
                            const below = window.innerHeight - rect.bottom;
                            setMenu(
                              menu?.id === e.id
                                ? null
                                : below >= MENU_HEIGHT || below >= rect.top
                                  ? { id: e.id, top: rect.bottom + 4, right }
                                  : { id: e.id, bottom: window.innerHeight - rect.top + 4, right },
                            );
                          }}
                        >
                          <MoreHorizontal className="ic" size={18} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {payroll.loading && visible.length > 0 && <Loading />}
        <TableFoot paged={paged} noun="xodim" onExport={exportRows} />
      </div>

      {menu && menuEmployee && (
        <div
          className="menu xd-menu"
          role="menu"
          style={{ top: menu.top, bottom: menu.bottom, right: menu.right }}
          onClick={(event) => event.stopPropagation()}
        >
          {!menuEmployee.presentToday && !menuEmployee.onShift && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setMenu(null);
                setCheckInTarget(menuEmployee);
              }}
            >
              <UserCheck className="ic" size={16} />
              Kelganini belgilash
            </button>
          )}
          {menuEmployee.onShift && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              disabled={markingId === menuEmployee.id}
              onClick={() => {
                setMenu(null);
                markCheckout(menuEmployee.id);
              }}
            >
              <LogOut className="ic" size={16} />
              Chiqish belgilash
            </button>
          )}
          {menuEmployee.unclosedDate && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setMenu(null);
                setFixTarget(menuEmployee);
                setFixTime(menuEmployee.workEndTime ?? "");
                setFixError("");
              }}
            >
              <Clock className="ic" size={16} />
              Chiqish vaqtini kiritish
            </button>
          )}
          {menuPayroll && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setMenu(null);
                setPayTarget({ row: menuPayroll, kind: "SALARY" });
              }}
            >
              <Banknote className="ic" size={16} />
              Oylik to‘lash
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setMenu(null);
              setDrawer({ employee: menuEmployee, tab: "attendance" });
            }}
          >
            <ListChecks className="ic" size={16} />
            Davomat
          </button>
          {canSeePay && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setMenu(null);
                setDrawer({ employee: menuEmployee, tab: "pay" });
              }}
            >
              <Wallet className="ic" size={16} />
              Oylik hisobi
            </button>
          )}
          {menuPayroll && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setMenu(null);
                setPayTarget({ row: menuPayroll, kind: "BONUS" });
              }}
            >
              <Gift className="ic" size={16} />
              Mukofot berish
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setMenu(null);
              setDrawer({ employee: menuEmployee, tab: "info" });
            }}
          >
            <Pencil className="ic" size={16} />
            Tahrirlash
          </button>
          <div className="menu-sep" />
          <button
            type="button"
            role="menuitem"
            className="menu-item is-danger"
            onClick={() => {
              setMenu(null);
              setDeleteError("");
              setDeleteTarget(menuEmployee);
            }}
          >
            <Trash2 className="ic" size={16} />
            O‘chirish
          </button>
        </div>
      )}

      {drawer && (
        <EmployeeFormDrawer
          key={drawer.employee === "new" ? "new" : `${drawer.employee.id}:${drawer.tab}`}
          employee={drawer.employee === "new" ? null : drawer.employee}
          initialTab={drawer.tab}
          branches={branches}
          month={month}
          canSeePay={canSeePay}
          payReloadKey={payReloadKey}
          onPay={(row, kind) => setPayTarget({ row, kind })}
          onClose={() => setDrawer(null)}
          onSaved={refreshAll}
        />
      )}

      {payTarget && (
        <PayModal
          key={`${payTarget.row.id}:${payTarget.kind}`}
          row={payTarget.row}
          kind={payTarget.kind}
          month={month}
          nested={!!drawer}
          onClose={() => setPayTarget(null)}
          onPaid={() => {
            setPayTarget(null);
            refreshAll();
          }}
        />
      )}

      <RfModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        busy={deleting}
        width={440}
        title="Xodimni o‘chirasizmi?"
        icon={<Trash2 className="ic" size={20} />}
        iconTone="danger"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Bekor qilish
            </button>
            <button
              type="button"
              className={`btn btn-danger${deleting ? " is-loading" : ""}`}
              onClick={confirmDelete}
              disabled={deleting}
            >
              O‘chirish
            </button>
          </>
        }
      >
        {deleteTarget && (
          <>
            <p className="t-body-sm">«{deleteTarget.name}» o‘chiriladi. Bu amalni ortga qaytarib bo‘lmaydi.</p>
            {deleteError && (
              <div className="alert alert-danger rfm-alert" role="alert">
                <p>{deleteError}</p>
              </div>
            )}
          </>
        )}
      </RfModal>

      <RfModal
        open={!!fixTarget}
        onClose={() => setFixTarget(null)}
        busy={fixSaving}
        onSubmit={saveFix}
        width={460}
        className="rfm-xl"
        title="Chiqish vaqtini kiritish"
        icon={<Clock className="ic" size={20} />}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setFixTarget(null)} disabled={fixSaving}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary${fixSaving ? " is-loading" : ""}`} disabled={fixSaving}>
              Saqlash
            </button>
          </>
        }
      >
        {fixTarget?.unclosedDate && (
          <>
            <p className="t-body-sm">
              {fixTarget.name} {new Date(fixTarget.unclosedDate).toLocaleDateString("uz-UZ")} kuni ketganini
              belgilamagan. Haqiqiy ketgan vaqtni kiriting.
            </p>
            <RfField label="Chiqish vaqti (24 soat)" group error={fixError || undefined}>
              <TimeSelect value={fixTime} onChange={setFixTime} label="Chiqish vaqti" />
            </RfField>
          </>
        )}
      </RfModal>

      {checkInTarget && (
        <LegacyScope>
          <FaceCheckInModal
            open
            onClose={() => setCheckInTarget(null)}
            employeeId={checkInTarget.id}
            employeeName={checkInTarget.name}
            requireLocation={
              checkInPlace(
                checkInTarget,
                branches.find((b) => b.id === checkInTarget.branchId),
              ) != null
            }
            requireFace={!!checkInTarget.faceDescriptor}
            onSuccess={refreshAll}
          />
        </LegacyScope>
      )}
    </>
  );
}
