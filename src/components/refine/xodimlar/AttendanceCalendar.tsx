"use client";

import { useState } from "react";
import { MapPinOff, ScanFace } from "lucide-react";
import { WEEKDAYS } from "@/lib/dateRange";
import { isoWeekday } from "@/lib/workDays";
import { AttendanceModal, type AttendanceRecord } from "./AttendanceModal";
import { Loading, hhmm, localDateKey, useApi } from "./shared";

type DayState = "PRESENT" | "LATE" | "ABSENT" | "OFF" | "NONE";

const STATE_LABEL: Record<Exclude<DayState, "NONE">, string> = {
  PRESENT: "Keldi",
  LATE: "Kech qoldi",
  ABSENT: "Kelmadi",
  OFF: "Dam olish",
};

/**
 * One employee's month as a calendar: each day coloured by what happened (came, late, absent, day off), with the
 * check-in and check-out times. Tapping a past day opens its record to fix, or adds one for a missed day.
 */
export function AttendanceCalendar({
  employee,
  month,
  onChanged,
}: {
  employee: { id: string; name: string; workDays: number[]; createdAt: Date | string };
  month: string;
  onChanged: () => void;
}) {
  const [editor, setEditor] = useState<{ record: AttendanceRecord | null; date: string } | null>(null);
  const { data, loading, error, reload } = useApi<{ records?: AttendanceRecord[] }>(
    `/api/attendance?month=${month}&employeeId=${employee.id}`,
  );

  if (loading) return <Loading />;
  if (error) {
    return (
      <div className="empty">
        <h4>{error}</h4>
      </div>
    );
  }

  const byDay = new Map((data?.records ?? []).map((r) => [localDateKey(r.date), r]));
  const [year, m] = month.split("-").map(Number);
  const daysInMonth = new Date(year, m, 0).getDate();
  const today = localDateKey(new Date());
  const added = localDateKey(employee.createdAt);
  // Every day counts as a working day when none are chosen (same rule as the payroll).
  const workDays = employee.workDays.length ? employee.workDays : [1, 2, 3, 4, 5, 6, 7];

  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const date = new Date(year, m - 1, i + 1);
    const key = localDateKey(date);
    const record = byDay.get(key) ?? null;
    const counted = key <= today && key >= added;
    const working = workDays.includes(isoWeekday(date));
    const state: DayState = record ? record.status : !counted ? "NONE" : working ? "ABSENT" : "OFF";
    return { day: i + 1, key, record, state, editable: key <= today };
  });
  const count = (state: DayState) => days.filter((d) => d.state === state).length;
  // Monday-first grid: blank cells before the 1st.
  const lead = isoWeekday(new Date(year, m - 1, 1)) - 1;

  return (
    <div className="xd-cal">
      <div className="xd-cal-legend">
        {(["PRESENT", "LATE", "ABSENT", "OFF"] as const).map((state) => (
          <span key={state} className={`xd-cal-key is-${state.toLowerCase()}`}>
            <i aria-hidden="true" />
            {STATE_LABEL[state]}
            <b>{count(state)}</b>
          </span>
        ))}
      </div>

      <div className="xd-cal-grid" role="grid" aria-label="Davomat">
        {WEEKDAYS.map((w) => (
          <span key={w} className="xd-cal-wd" role="columnheader">
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} aria-hidden="true" />
        ))}
        {days.map((d) => {
          const times = d.record?.checkIn
            ? `${hhmm(d.record.checkIn)}${d.record.checkOut ? `–${hhmm(d.record.checkOut)}` : ""}`
            : "";
          const label = d.state === "NONE" ? "" : STATE_LABEL[d.state];
          return (
            <button
              key={d.key}
              type="button"
              role="gridcell"
              className={`xd-cal-day is-${d.state.toLowerCase()}${d.key === today ? " is-today" : ""}`}
              disabled={!d.editable}
              onClick={() => setEditor({ record: d.record, date: d.key })}
              aria-label={`${d.day}: ${label || "—"}${times ? `, ${times}` : ""}`}
            >
              <span className="xd-cal-num">{d.day}</span>
              {times ? <span className="xd-cal-time mono">{times}</span> : label && <span className="xd-cal-state">{label}</span>}
              {(d.record?.withinRange === false || d.record?.faceVerified) && (
                <span className="xd-cal-flags" aria-hidden="true">
                  {d.record.withinRange === false && <MapPinOff size={11} />}
                  {d.record.faceVerified && <ScanFace size={11} />}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="xd-note">
        Kunni bosib davomatni tuzating yoki qo‘shing. <MapPinOff size={11} aria-label="Joydan tashqari" /> — ish joyidan
        tashqarida belgilangan, <ScanFace size={11} aria-label="Yuz" /> — yuz orqali tasdiqlangan.
      </p>

      {editor && (
        <AttendanceModal
          key={editor.record?.id ?? editor.date}
          record={editor.record}
          initialDate={editor.date}
          employees={[{ id: employee.id, name: employee.name }]}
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
