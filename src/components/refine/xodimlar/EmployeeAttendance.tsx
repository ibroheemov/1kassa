"use client";

import { useState } from "react";
import { ListChecks, MapPin, MapPinOff, Pencil, Plus, ScanFace } from "lucide-react";
import { formatDate, formatDateTime } from "@/lib/format";
import { AttendanceModal, STATUS_BADGE, STATUS_LABEL, type AttendanceRecord } from "./AttendanceModal";
import type { Period } from "./PayModal";
import { Loading, PeriodSwitch, useApi } from "./shared";

/** One employee's attendance records (the old Davomat tab, scoped to a person) with add / edit / delete. */
export function EmployeeAttendance({
  employee,
  initialPeriod,
  onChanged,
}: {
  employee: { id: string; name: string };
  initialPeriod: Period;
  onChanged: () => void;
}) {
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [editor, setEditor] = useState<AttendanceRecord | "new" | null>(null);

  const { data, loading, error, reload } = useApi<{ records?: AttendanceRecord[] }>(
    `/api/attendance?period=${period}&employeeId=${employee.id}`,
  );
  const records = data?.records ?? [];

  return (
    <div className="xd-att">
      <div className="xd-att-bar">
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
        <button type="button" className="btn btn-secondary" onClick={() => setEditor("new")}>
          <Plus className="ic" size={16} />
          Davomat qo‘shish
        </button>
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
        <ul className="xd-att-list">
          {records.map((r) => (
            <li key={r.id} className="xd-att-row">
              <div className="sv-cell">
                <b>{formatDate(r.date)}</b>
                <span>
                  {r.checkIn ? `Keldi: ${formatDateTime(r.checkIn)}` : "—"}
                  {r.checkOut && ` · Ketdi: ${formatDateTime(r.checkOut)}`}
                </span>
                {(r.withinRange != null || r.faceVerified) && (
                  <span className="xd-att-checks">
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
                  </span>
                )}
              </div>
              <span className={`badge ${STATUS_BADGE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
              <button
                type="button"
                className="row-act"
                onClick={() => setEditor(r)}
                aria-label={`${formatDate(r.date)}: tahrirlash`}
                title="Tahrirlash"
              >
                <Pencil className="ic" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {editor && (
        <AttendanceModal
          key={editor === "new" ? "new" : editor.id}
          record={editor === "new" ? null : editor}
          employees={[employee]}
          onClose={() => setEditor(null)}
          onSaved={() => {
            reload();
            onChanged();
          }}
        />
      )}
    </div>
  );
}
