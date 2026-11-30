"use client";

import { useState } from "react";
import { ListChecks, MapPin, MapPinOff, Pencil, Plus, ScanFace } from "lucide-react";
import { formatDate, formatDateTime } from "@/lib/format";
import { RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import {
  FilterSelect,
  Hero,
  Loading,
  PeriodSwitch,
  TableFoot,
  TimeSelect,
  exportCsv,
  hhmm,
  localDateKey,
  readError,
  useApi,
  usePaged,
  type Head,
} from "./shared";

type Period = "today" | "week" | "month";
type Status = "PRESENT" | "ABSENT" | "LATE";

type AttendanceRecord = {
  id: string;
  date: string;
  status: Status;
  checkIn: string | null;
  checkOut: string | null;
  withinRange: boolean | null;
  faceVerified: boolean | null;
  employee: { id: string; name: string };
};

type Stats = { total: number; presentToday: number; avgMinutes: number | null };

const STATUS_LABEL: Record<Status, string> = { PRESENT: "Keldi", ABSENT: "Kelmadi", LATE: "Kech qoldi" };
const STATUS_BADGE: Record<Status, string> = {
  PRESENT: "badge-success",
  ABSENT: "badge-danger",
  LATE: "badge-warning",
};

export function DavomatTab({ employees, head }: { employees: { id: string; name: string }[]; head: Head }) {
  const [period, setPeriod] = useState<Period>("today");
  const [employeeId, setEmployeeId] = useState("all");
  const [editor, setEditor] = useState<AttendanceRecord | "new" | null>(null);

  const params = new URLSearchParams({ period });
  if (employeeId !== "all") params.set("employeeId", employeeId);
  const { data, loading, error, reload } = useApi<{ records?: AttendanceRecord[]; stats?: Stats }>(
    `/api/attendance?${params.toString()}`,
  );

  const records = data?.records ?? [];
  const stats = data?.stats ?? { total: 0, presentToday: 0, avgMinutes: null };

  const avgLabel =
    stats.avgMinutes == null
      ? "—"
      : `${Math.floor(stats.avgMinutes / 60)} soat ${Math.round(stats.avgMinutes % 60)} daq`;

  const paged = usePaged(records);

  function exportRows() {
    exportCsv(
      "davomat.csv",
      ["Xodim", "Sana", "Keldi", "Ketdi", "Holat"],
      records.map((r) => [
        r.employee.name,
        formatDate(r.date),
        r.checkIn ? formatDateTime(r.checkIn) : "",
        r.checkOut ? formatDateTime(r.checkOut) : "",
        STATUS_LABEL[r.status],
      ]),
    );
  }

  return (
    <>
      {head(
        <button type="button" className="btn btn-primary btn-lg" onClick={() => setEditor("new")}>
          <Plus className="ic" size={18} />
          Davomat qo‘shish
        </button>,
      )}

      <div className="sv-kpis">
        <Hero tone="primary" label="O‘rtacha ishlash" value={avgLabel} foot="Kuniga o‘rtacha ish vaqti" />
        <Hero tone="success" label="Bugun kelgan" value={stats.presentToday} unit="ta" foot="Kelganini belgilaganlar" />
        <Hero tone="secondary" label="Jami yozuvlar" value={stats.total} unit="ta" foot="Tanlangan davr bo‘yicha" />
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
        ) : records.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <ListChecks className="ic" size={28} />
            </span>
            <h4>Davomat yozuvlari topilmadi</h4>
            <p>Tanlangan davr bo‘yicha yozuv yo‘q.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Xodim</th>
                  <th>Keldi</th>
                  <th>Ketdi</th>
                  <th>Tekshiruv</th>
                  <th>Holat</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((r) => (
                  <tr key={r.id} className="sv-row" tabIndex={0} onClick={() => setEditor(r)}>
                    <td>
                      <div className="yb-name">
                        <span className="yb-avatar" aria-hidden="true">
                          {r.employee.name.trim().charAt(0).toUpperCase() || "?"}
                        </span>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">{r.employee.name}</b>
                          <span>{formatDate(r.date)}</span>
                        </div>
                      </div>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {r.checkIn ? formatDateTime(r.checkIn) : <span className="xd-muted">—</span>}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {r.checkOut ? formatDateTime(r.checkOut) : <span className="xd-muted">—</span>}
                    </td>
                    <td>
                      <div className="xd-acts" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
                        {r.withinRange != null &&
                          (r.withinRange ? (
                            <span className="badge badge-sm badge-success">
                              <MapPin className="ic" size={11} />
                              Joyida
                            </span>
                          ) : (
                            <span className="badge badge-sm badge-danger">
                              <MapPinOff className="ic" size={11} />
                              Joydan tashqari
                            </span>
                          ))}
                        {r.faceVerified && (
                          <span className="badge badge-sm badge-success">
                            <ScanFace className="ic" size={11} />
                            Yuz tasdiqlandi
                          </span>
                        )}
                        {r.withinRange == null && !r.faceVerified && <span className="xd-muted">—</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                    </td>
                    <td className="yb-col-act r" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        className="row-act"
                        onClick={() => setEditor(r)}
                        aria-label={`${r.employee.name}: tahrirlash`}
                        title="Tahrirlash"
                      >
                        <Pencil className="ic" size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <TableFoot paged={paged} noun="yozuv" onExport={exportRows} />
      </div>

      {editor && (
        <AttendanceModal
          key={editor === "new" ? "new" : editor.id}
          record={editor === "new" ? null : editor}
          employees={employees}
          onClose={() => setEditor(null)}
          onSaved={reload}
        />
      )}
    </>
  );
}

/** Admin editor: correct an existing record, or add one for a missed day (same /api/attendance calls as the Old design). */
function AttendanceModal({
  record,
  employees,
  onClose,
  onSaved,
}: {
  record: AttendanceRecord | null;
  employees: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [employeeId, setEmployeeId] = useState(record?.employee.id ?? employees[0]?.id ?? "");
  const [date, setDate] = useState(record ? localDateKey(record.date) : localDateKey(new Date()));
  const [status, setStatus] = useState<Status>(record?.status ?? "PRESENT");
  const [checkIn, setCheckIn] = useState(hhmm(record?.checkIn ?? null));
  const [checkOut, setCheckOut] = useState(hhmm(record?.checkOut ?? null));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    const payload = { status, checkInTime: checkIn, checkOutTime: checkOut };
    const res = await fetch(record ? `/api/attendance/${record.id}` : "/api/attendance", {
      method: record ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record ? payload : { ...payload, employeeId, date }),
    });
    setSaving(false);
    if (!res.ok) {
      setError(await readError(res));
      return;
    }
    onSaved();
    onClose();
  }

  async function remove() {
    if (!record) return;
    setSaving(true);
    const res = await fetch(`/api/attendance/${record.id}`, { method: "DELETE" });
    setSaving(false);
    if (!res.ok) {
      setError(await readError(res));
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      width={500}
      className="rfm-xl"
      title={record ? "Davomatni tahrirlash" : "Davomat qo‘shish"}
      description={
        record ? `${record.employee.name} · ${new Date(record.date).toLocaleDateString("uz-UZ")}` : undefined
      }
      icon={<ListChecks className="ic" size={20} />}
      footer={
        <>
          {record && (
            <button
              type="button"
              className={`btn ${confirmDelete ? "btn-danger" : "btn-link"} rfm-f-start`}
              onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
              disabled={saving}
            >
              {confirmDelete ? "Ha, o‘chirish" : "O‘chirish"}
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            Saqlash
          </button>
        </>
      }
    >
      {!record && (
        <div className="rfm-grid-2">
          <RfField label="Xodim">
            <RfSelect value={employeeId} onChange={setEmployeeId} ariaLabel="Xodim">
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </RfSelect>
          </RfField>
          <RfField label="Sana">
            <span className="control">
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </span>
          </RfField>
        </div>
      )}

      <RfField label="Holat" group>
        <RfSegment
          value={status}
          onChange={setStatus}
          ariaLabel="Holat"
          options={[
            ["PRESENT", "Keldi"],
            ["LATE", "Kech qoldi"],
            ["ABSENT", "Kelmadi"],
          ]}
        />
      </RfField>

      {status !== "ABSENT" && (
        <div className="rfm-grid-2">
          <RfField label="Kelgan vaqti" group>
            <TimeSelect value={checkIn} onChange={setCheckIn} label="Kelgan vaqti" />
          </RfField>
          <RfField label="Ketgan vaqti" optional group>
            <TimeSelect value={checkOut} onChange={setCheckOut} label="Ketgan vaqti" />
          </RfField>
        </div>
      )}

      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}
