"use client";

import { useEffect, useMemo, useState } from "react";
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
} from "lucide-react";
import type { Employee } from "@prisma/client";
import { formatCompact, formatSom } from "@/lib/format";
import { LegacyScope } from "../LegacyScope";
import { RfField, RfModal } from "../RfModal";
import { FaceCheckInModal } from "@/components/employees/FaceCheckInModal";
import type { EmployeeRow } from "@/components/employees/EmployeeTable";
import { EmployeeFormDrawer } from "./EmployeeFormDrawer";
import { PERIOD_LABELS, PayModal, type PayKind, type PayrollRow, type Period } from "./PayModal";
import {
  Hero,
  Loading,
  PeriodSwitch,
  TableFoot,
  TimeSelect,
  exportCsv,
  localDateKey,
  readError,
  salaryUnit,
  useApi,
  usePaged,
} from "./shared";

type Totals = {
  employeeCount: number;
  totalAbsentDays: number;
  totalPay: number;
  totalPaid: number;
  totalBonus: number;
};
const EMPTY_TOTALS: Totals = { employeeCount: 0, totalAbsentDays: 0, totalPay: 0, totalPaid: 0, totalBonus: 0 };

type MenuState = { id: string; right: number; top?: number; bottom?: number } | null;

// Rough height of the longest row menu, used to open it upward when there is no room below.
const MENU_HEIGHT = 330;

/**
 * New design -> Xodimlar, one page: the staff list with today's check-in, plus attendance and payroll for the chosen
 * period in the same row. Day-by-day attendance lives in the employee drawer (Davomat tab).
 */
export function XodimlarPage({ employees }: { employees: EmployeeRow[] }) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>("month");
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState<{ employee: Employee | "new"; tab: "info" | "attendance" } | null>(null);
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

  const payroll = useApi<{ rows?: PayrollRow[]; totals?: Totals }>(`/api/payroll?period=${period}`);
  const payrollById = useMemo(() => new Map((payroll.data?.rows ?? []).map((r) => [r.id, r])), [payroll.data]);
  const totals = payroll.data?.totals ?? EMPTY_TOTALS;

  const total = employees.length;
  const presentCount = employees.filter((e) => e.presentToday).length;
  const onShiftCount = employees.filter((e) => e.onShift).length;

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
  }

  function exportRows() {
    exportCsv(
      "xodimlar.csv",
      [
        "Ism",
        "Telefon",
        "Maosh turi",
        "Maosh",
        "Bugun",
        "Ishlagan kunlar",
        "Kelmagan kunlar",
        "Oylik",
        "To‘langan",
        "Qoldiq",
        "Mukofot",
      ],
      visible.map((e) => {
        const p = payrollById.get(e.id);
        return [
          e.name,
          e.phone ?? "",
          salaryUnit(e.salaryType),
          e.salary,
          e.onShift ? "Ishda" : e.presentToday ? "Keldi" : "Kelmagan",
          p?.presentDays ?? "",
          p?.absentDays ?? "",
          p?.pay ?? "",
          p?.paid ?? "",
          p?.remaining ?? "",
          p?.bonus ?? "",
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
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Xodimlar</h1>
          <p className="t-body-sm">Xodimlar, davomat va maosh</p>
        </div>
        <div className="acts">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => setDrawer({ employee: "new", tab: "info" })}
          >
            <Plus className="ic" size={18} />
            Yangi xodim
          </button>
        </div>
      </div>

      <div className="sv-kpis">
        <Hero tone="primary" label="Xodimlar" value={total} unit="ta" foot={`${presentCount} tasi bugun kelgan`} />
        <Hero
          tone="info"
          label="Hozir ishda"
          value={onShiftCount}
          unit="ta"
          foot={`${total - presentCount} tasi bugun kelmagan`}
        />
        <Hero
          tone="secondary"
          label="Jami oylik"
          value={formatCompact(totals.totalPay)}
          unit="UZS"
          foot={PERIOD_LABELS[period]}
        />
        <Hero
          tone="success"
          label="To‘langan"
          value={formatCompact(totals.totalPaid)}
          unit="UZS"
          foot={`Qoldiq ${formatCompact(Math.max(0, totals.totalPay - totals.totalPaid))} UZS`}
        />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <div className="control control-soft control-lg sv-search">
            <Search className="ic" size={16} />
            <input
              placeholder="Ism yoki telefon"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                paged.setPage(1);
              }}
              aria-label="Xodim qidirish"
            />
          </div>
          <span className="grow" />
          <PeriodSwitch
            ariaLabel="Davr"
            value={period}
            onChange={setPeriod}
            options={[
              ["today", "Bugun"],
              ["week", "Hafta"],
              ["month", "Oy"],
            ]}
          />
        </div>

        {visible.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <UserRound className="ic" size={28} />
            </span>
            <h4>{total === 0 ? "Hali xodim qo‘shilmagan" : "Xodim topilmadi"}</h4>
            <p>
              {total === 0
                ? "Birinchi xodimni qo‘shing: davomat va oylik shu yerdan yuritiladi."
                : "Qidiruvni o‘zgartirib ko‘ring."}
            </p>
            {total === 0 && (
              <div className="acts">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setDrawer({ employee: "new", tab: "info" })}
                >
                  <Plus className="ic" size={16} />
                  Yangi xodim
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className={`tbl sv-tbl${payroll.loading ? " sv-loading" : ""}`}>
              <thead>
                <tr>
                  <th>Xodim</th>
                  <th>Bugun</th>
                  <th className="r">Davomat</th>
                  <th className="r">Oylik</th>
                  <th>To‘langan</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((e) => {
                  const p = payrollById.get(e.id);
                  return (
                    <tr
                      key={e.id}
                      className="sv-row"
                      tabIndex={0}
                      onClick={() => setDrawer({ employee: e, tab: "info" })}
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
                            <span>
                              {formatSom(e.salary)} / {salaryUnit(e.salaryType)}
                            </span>
                          </div>
                        </div>
                      </td>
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
                      <td className="r">
                        {p ? (
                          <div className="sv-cell sv-amount">
                            <b className="mono">{p.presentDays} kun</b>
                            {p.absentDays > 0 ? (
                              <span className="xd-neg">{p.absentDays} kelmagan</span>
                            ) : (
                              <span>Kelmagan yo‘q</span>
                            )}
                          </div>
                        ) : (
                          <span className="xd-muted">—</span>
                        )}
                      </td>
                      <td className="r">
                        {p ? (
                          <div className="sv-cell sv-amount">
                            <b className="mono">{formatSom(p.pay)}</b>
                            {p.deduction + p.partialDeduction > 0 && (
                              <span className="xd-neg">−{formatSom(p.deduction + p.partialDeduction)}</span>
                            )}
                          </div>
                        ) : (
                          <span className="xd-muted">—</span>
                        )}
                      </td>
                      <td>
                        {!p ? (
                          <span className="xd-muted">—</span>
                        ) : p.pay > 0 && p.remaining === 0 ? (
                          <div className="sv-cell">
                            <span className="badge badge-success">To‘langan</span>
                            {p.bonus > 0 && <span>+{formatSom(p.bonus)} mukofot</span>}
                          </div>
                        ) : p.paid > 0 ? (
                          <div className="sv-cell">
                            <b className="mono">{formatSom(p.paid)}</b>
                            <span>qoldiq {formatSom(p.remaining)}</span>
                          </div>
                        ) : (
                          <div className="sv-cell">
                            <span className="xd-muted">—</span>
                            {p.bonus > 0 && <span>+{formatSom(p.bonus)} mukofot</span>}
                          </div>
                        )}
                      </td>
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
          period={period}
          onClose={() => setDrawer(null)}
          onSaved={refreshAll}
        />
      )}

      {payTarget && (
        <PayModal
          key={`${payTarget.row.id}:${payTarget.kind}`}
          row={payTarget.row}
          kind={payTarget.kind}
          periodLabel={PERIOD_LABELS[period]}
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
            requireLocation={checkInTarget.allowedLat != null && checkInTarget.allowedLng != null}
            requireFace={!!checkInTarget.faceDescriptor}
            onSuccess={refreshAll}
          />
        </LegacyScope>
      )}
    </>
  );
}
