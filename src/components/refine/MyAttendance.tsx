"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, LogOut } from "lucide-react";
import { FaceCheckInModal } from "@/components/employees/FaceCheckInModal";
import { LegacyScope } from "./LegacyScope";
import { RfModal } from "./RfModal";

/** Today's attendance of the signed-in employee, read by the shell layout. */
export type MyAttendanceData = {
  employeeId: string;
  employeeName: string;
  requireLocation: boolean;
  requireFace: boolean;
  checkIn: string | null;
  checkOut: string | null;
};

function hhmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function statusText({ checkIn, checkOut }: MyAttendanceData) {
  if (!checkIn) return "Bugun hali kelganingiz belgilanmagan";
  if (checkOut) return `Keldi ${hhmm(checkIn)} · Ketdi ${hhmm(checkOut)}`;
  return `Keldi ${hhmm(checkIn)} · Ish jarayonida`;
}

/**
 * Sidebar entry for employee logins: today's check-in status, opening a modal to mark arrival
 * (with the same face/location check as Xodimlar) or departure.
 */
export function MyAttendance({ data }: { data: MyAttendanceData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const short = !data.checkIn ? "Belgilanmagan" : data.checkOut ? `Ketdi ${hhmm(data.checkOut)}` : `Keldi ${hhmm(data.checkIn)}`;

  async function checkOutNow() {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/employees/${data.employeeId}/attendance`, { method: "PATCH" });
    setBusy(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Xatolik yuz berdi");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        className={`sb-item rf-attendance${data.checkIn ? "" : " is-missing"}`}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
        title={`Davomat: ${statusText(data)}`}
      >
        <Clock className="ic" size={20} />
        <span className="hide-c rf-attendance-text">
          Davomat
          <small>{short}</small>
        </span>
      </button>

      <RfModal
        open={open && !checkingIn}
        onClose={() => setOpen(false)}
        busy={busy}
        width={440}
        icon={<Clock className="ic" size={20} />}
        iconTone={data.checkIn ? "success" : "warning"}
        title="Mening davomatim"
        description={statusText(data)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setOpen(false)} disabled={busy}>
              Yopish
            </button>
            {!data.checkIn && (
              <button type="button" className="btn btn-primary" onClick={() => setCheckingIn(true)}>
                <CheckCircle2 className="ic" size={16} /> Kelganimni belgilash
              </button>
            )}
            {data.checkIn && !data.checkOut && (
              <button type="button" className="btn btn-primary" onClick={checkOutNow} disabled={busy}>
                <LogOut className="ic" size={16} /> Chiqishni belgilash
              </button>
            )}
          </>
        }
      >
        {error ? (
          <div className="alert alert-danger">{error}</div>
        ) : (
          <p className="t-body-sm muted" style={{ margin: 0 }}>
            {data.checkOut
              ? "Bugungi ish kuni yakunlangan."
              : data.checkIn
                ? "Ishdan ketayotganingizda chiqishni belgilang."
                : data.requireFace || data.requireLocation
                  ? "Kelganingizni belgilashda yuzingiz va joylashuvingiz tekshiriladi."
                  : "Ishga kelganingizni belgilang."}
          </p>
        )}
      </RfModal>

      {checkingIn && (
        <LegacyScope>
          <FaceCheckInModal
            open
            onClose={() => setCheckingIn(false)}
            employeeId={data.employeeId}
            employeeName={data.employeeName}
            requireLocation={data.requireLocation}
            requireFace={data.requireFace}
            onSuccess={() => {
              setCheckingIn(false);
              setOpen(false);
              router.refresh();
            }}
          />
        </LegacyScope>
      )}
    </>
  );
}
