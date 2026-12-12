"use client";

import { useState } from "react";
import { ListChecks } from "lucide-react";
import { RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import { TimeSelect, hhmm, localDateKey, readError } from "./shared";

export type Status = "PRESENT" | "ABSENT" | "LATE";

export type AttendanceRecord = {
  id: string;
  date: string;
  status: Status;
  checkIn: string | null;
  checkOut: string | null;
  withinRange: boolean | null;
  faceVerified: boolean | null;
  employee: { id: string; name: string };
};

export const STATUS_LABEL: Record<Status, string> = { PRESENT: "Keldi", ABSENT: "Kelmadi", LATE: "Kech qoldi" };
export const STATUS_BADGE: Record<Status, string> = {
  PRESENT: "badge-success",
  ABSENT: "badge-danger",
  LATE: "badge-warning",
};

/** Admin editor: correct an existing record, or add one for a missed day (same /api/attendance calls as the Old design). */
export function AttendanceModal({
  record,
  initialDate,
  employees,
  onClose,
  onSaved,
}: {
  record: AttendanceRecord | null;
  /** YYYY-MM-DD for a new record (the calendar day tapped); today when left out. */
  initialDate?: string;
  employees: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [employeeId, setEmployeeId] = useState(record?.employee.id ?? employees[0]?.id ?? "");
  const [date, setDate] = useState(record ? localDateKey(record.date) : (initialDate ?? localDateKey(new Date())));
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
      nested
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
