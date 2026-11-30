"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, LogOut, Pencil, Plus, Search, Trash2, UserRound } from "lucide-react";
import type { Employee } from "@prisma/client";
import { formatSom } from "@/lib/format";
import { LegacyScope } from "../LegacyScope";
import { RfField, RfModal } from "../RfModal";
import { FaceCheckInModal } from "@/components/employees/FaceCheckInModal";
import type { EmployeeRow } from "@/components/employees/EmployeeTable";
import { EmployeeFormDrawer } from "./EmployeeFormDrawer";
import {
  Hero,
  TableFoot,
  TimeSelect,
  exportCsv,
  localDateKey,
  readError,
  salaryUnit,
  usePaged,
  type Head,
} from "./shared";

export function EmployeesTab({ employees, head }: { employees: EmployeeRow[]; head: Head }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [formTarget, setFormTarget] = useState<Employee | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeRow | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [checkInTarget, setCheckInTarget] = useState<EmployeeRow | null>(null);
  const [fixTarget, setFixTarget] = useState<EmployeeRow | null>(null);
  const [fixTime, setFixTime] = useState("");
  const [fixError, setFixError] = useState("");
  const [fixSaving, setFixSaving] = useState(false);

  const total = employees.length;
  const presentCount = employees.filter((e) => e.presentToday).length;
  const onShiftCount = employees.filter((e) => e.onShift).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) => e.name.toLowerCase().includes(q) || e.phone?.toLowerCase().includes(q));
  }, [employees, query]);

  const paged = usePaged(visible);

  function exportRows() {
    exportCsv(
      "xodimlar.csv",
      ["Ism", "Telefon", "Maosh turi", "Maosh", "Bugun"],
      visible.map((e) => [
        e.name,
        e.phone ?? "",
        salaryUnit(e.salaryType),
        e.salary,
        e.onShift ? "Ishda" : e.presentToday ? "Keldi" : "Kelmagan",
      ]),
    );
  }

  async function markCheckout(id: string) {
    setMarkingId(id);
    await fetch(`/api/employees/${id}/attendance`, { method: "PATCH" });
    setMarkingId(null);
    router.refresh();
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
    router.refresh();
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
    router.refresh();
  }

  return (
    <>
      {head(
        <button type="button" className="btn btn-primary btn-lg" onClick={() => setFormTarget("new")}>
          <Plus className="ic" size={18} />
          Yangi xodim
        </button>,
      )}

      <div className="sv-kpis">
        <Hero tone="primary" label="Jami xodimlar" value={total} unit="ta" foot="Do‘kondagi barcha xodimlar" />
        <Hero tone="success" label="Bugun kelgan" value={presentCount} unit="ta" foot="Kelganini belgilaganlar" />
        <Hero tone="info" label="Hozir ishda" value={onShiftCount} unit="ta" foot="Hali chiqmaganlar" />
        <Hero tone="brand" label="Kelmagan" value={total - presentCount} unit="ta" foot="Bugun hali kelmaganlar" />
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
                <button type="button" className="btn btn-primary" onClick={() => setFormTarget("new")}>
                  <Plus className="ic" size={16} />
                  Yangi xodim
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Xodim</th>
                  <th className="r">Maosh</th>
                  <th>Bugun</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((e) => (
                  <tr key={e.id} className="sv-row" tabIndex={0} onClick={() => setFormTarget(e)}>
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
                          <b className="rf-ellipsis">
                            {e.name}
                            {e.isCourier && <span className="badge badge-sm badge-info xd-inline-badge">Kuriyer</span>}
                          </b>
                          <span className="mono">{e.phone || "Telefon yo‘q"}</span>
                        </div>
                      </div>
                    </td>
                    <td className="r">
                      <div className="sv-cell">
                        <b className="mono">{formatSom(e.salary)}</b>
                        <span>{salaryUnit(e.salaryType)} uchun</span>
                      </div>
                    </td>
                    <td onClick={(event) => event.stopPropagation()}>
                      <div className="xd-acts" style={{ justifyContent: "flex-start" }}>
                        {e.unclosedDate && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setFixTarget(e);
                              setFixTime(e.workEndTime ?? "");
                              setFixError("");
                            }}
                          >
                            <Clock className="ic xd-warn" size={14} />
                            Chiqish belgilanmagan
                          </button>
                        )}
                        {e.onShift ? (
                          <>
                            <span className="badge badge-success">
                              <CheckCircle2 className="ic" size={12} />
                              Ishda
                            </span>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={markingId === e.id}
                              onClick={() => markCheckout(e.id)}
                            >
                              <LogOut className="ic" size={14} />
                              Chiqish
                            </button>
                          </>
                        ) : e.presentToday ? (
                          <span className="badge badge-success">
                            <CheckCircle2 className="ic" size={12} />
                            Keldi
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setCheckInTarget(e)}
                          >
                            Kelganini belgilash
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="yb-col-act r" onClick={(event) => event.stopPropagation()}>
                      <div className="xd-acts">
                        <button
                          type="button"
                          className="row-act"
                          onClick={() => setFormTarget(e)}
                          aria-label={`${e.name}: tahrirlash`}
                          title="Tahrirlash"
                        >
                          <Pencil className="ic" size={16} />
                        </button>
                        <button
                          type="button"
                          className="row-act mj-danger"
                          onClick={() => {
                            setDeleteError("");
                            setDeleteTarget(e);
                          }}
                          aria-label={`${e.name}: o‘chirish`}
                          title="O‘chirish"
                        >
                          <Trash2 className="ic" size={16} />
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

      {formTarget && (
        <EmployeeFormDrawer
          key={formTarget === "new" ? "new" : formTarget.id}
          employee={formTarget === "new" ? null : formTarget}
          onClose={() => setFormTarget(null)}
          onSaved={() => router.refresh()}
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
            onSuccess={() => router.refresh()}
          />
        </LegacyScope>
      )}
    </>
  );
}
