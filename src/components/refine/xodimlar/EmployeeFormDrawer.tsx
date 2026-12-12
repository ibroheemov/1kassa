"use client";

import { useRef, useState } from "react";
import type { Employee } from "@prisma/client";
import { AlertTriangle, Camera, Eye, EyeOff, Loader2, ScanFace, X } from "lucide-react";
import { detectFaceDescriptor } from "@/lib/faceapi-client";
import { formatUzLocalInput, formatUzPhone, isValidUzPhone } from "@/lib/phone";
import { WEEKDAY_LABELS, WEEKDAY_NAMES } from "@/lib/workDays";
import { GroupedInput } from "../GroupedInput";
import { RfCollapse, RfDrawer, RfField, RfSegment, RfSelect } from "../RfModal";
import type { BranchOption } from "../filiallar/types";
import { monthLabel } from "@/lib/month";
import type { PayrollRow } from "@/lib/payroll";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { PayBreakdown } from "./PayBreakdown";
import type { PayKind } from "./PayModal";
import { TimeInput, readError, type SalaryType } from "./shared";

function safeParseDescriptor(raw: string): number[] | null {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// Suggestions for the Lavozim field; any text is accepted.
const POSITIONS = ["Sotuvchi", "Kassir", "Menejer", "Omborchi", "Kuriyer", "Direktor"];

const SALARY_LABEL: Record<SalaryType, string> = {
  MONTHLY: "Oylik maosh",
  DAILY: "Kunlik maosh",
  HOURLY: "Soatlik maosh",
};

const SALARY_HINT: Record<SalaryType, string> = {
  MONTHLY: "Masalan: 3,000,000 so‘m/oy",
  DAILY: "Masalan: 150,000 so‘m/kun",
  HOURLY: "Masalan: 15,000 so‘m/soat",
};


/** Add / edit an employee (same /api/employees payload as the Old form), in a drawer. */
export type DrawerTab = "attendance" | "pay" | "info";

export function EmployeeFormDrawer({
  employee,
  initialTab = "attendance",
  month,
  canSeePay,
  payReloadKey = 0,
  onPay,
  branches,
  onClose,
  onSaved,
}: {
  employee: Employee | null;
  /** The tab an existing employee opens on; a new one always gets the form. */
  initialTab?: DrawerTab;
  /** "YYYY-MM": the month the Davomat and Oylik tabs show (the page's month). */
  month: string;
  /** Shows the Oylik tab and the pay fields (see canSeePay in lib/payroll). */
  canSeePay: boolean;
  /** Bumped by the page after a payment, so the Oylik tab refetches. */
  payReloadKey?: number;
  onPay: (row: PayrollRow, kind: PayKind) => void;
  /** The store's branches (filiallar), for the Filial select. */
  branches: BranchOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(employee);

  const [name, setName] = useState(employee?.name ?? "");
  // Same phone field as Kassa > Yangi mijoz: "+998" beside it, typed as "90 123 45 67", saved as "+998 90 123 45 67".
  const [phone, setPhone] = useState(
    employee?.phone ? (isValidUzPhone(employee.phone) ? formatUzPhone(employee.phone) : employee.phone) : "",
  );
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [position, setPosition] = useState(employee?.position ?? "");
  const [branchId, setBranchId] = useState(
    employee?.branchId ?? branches.find((b) => b.isMain)?.id ?? branches[0]?.id ?? "",
  );
  const [login, setLogin] = useState(employee?.login ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // No longer edited here; kept so saving an edit leaves an existing employee's courier flag as it was.
  const [isCourier] = useState(employee?.isCourier ?? false);
  const [salaryType, setSalaryType] = useState<SalaryType>((employee?.salaryType as SalaryType) ?? "MONTHLY");
  const [salary, setSalary] = useState(employee ? String(employee.salary) : "");
  // ISO weekdays (1 = Dushanba ... 7 = Yakshanba). Optional: none selected means every day counts as a working day.
  const [workDays, setWorkDays] = useState<number[]>(employee?.workDays ?? []);
  const [workStartTime, setWorkStartTime] = useState(employee?.workStartTime ?? "");
  const [workEndTime, setWorkEndTime] = useState(employee?.workEndTime ?? "");
  const [photoUrl, setPhotoUrl] = useState(employee?.photoUrl ?? "");
  const [faceDescriptor, setFaceDescriptor] = useState<number[] | null>(
    employee?.faceDescriptor ? safeParseDescriptor(employee.faceDescriptor) : null,
  );
  const [deductLateEarly, setDeductLateEarly] = useState(employee?.deductLateEarly ?? false);

  const [open, setOpen] = useState({
    time: Boolean(employee?.workStartTime || employee?.workEndTime || employee?.deductLateEarly),
  });
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<DrawerTab>(
    !employee ? "info" : initialTab === "pay" && !canSeePay ? "attendance" : initialTab,
  );
  const [cameraBusy, setCameraBusy] = useState(false);

  const missing = {
    name: !name.trim(),
    phone: !isValidUzPhone(phone),
    // The late/early deduction compares check-ins with the schedule, so it needs both times.
    times: deductLateEarly && (!workStartTime || !workEndTime),
    login: !login.trim(),
    password: !isEdit && !password,
  };
  const showErr = (bad: boolean) => (tried && bad ? "Kiriting" : undefined);

  async function save() {
    setError("");
    setTried(true);
    if (missing.times) setOpen((o) => ({ ...o, time: true }));
    if (missing.name || missing.phone || missing.times || missing.login || missing.password) return;
    setSaving(true);
    const res = await fetch(employee ? `/api/employees/${employee.id}` : "/api/employees", {
      method: employee ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        phone,
        position: position.trim(),
        branchId: branchId || null,
        login: login.trim(),
        password: password || undefined,
        isCourier,
        // Left out when pay is hidden: the server keeps it as it was anyway.
        ...(canSeePay ? { salary, salaryType } : {}),
        workDays,
        deductLateEarly,
        workStartTime: workStartTime || null,
        workEndTime: workEndTime || null,
        photoUrl,
        faceDescriptor: faceDescriptor ? JSON.stringify(faceDescriptor) : null,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      setError(await readError(res));
      return;
    }
    onSaved();
    onClose();
  }

  const timeCount = (workStartTime ? 1 : 0) + (workEndTime ? 1 : 0) + (deductLateEarly ? 1 : 0);

  return (
    <RfDrawer
      onClose={onClose}
      busy={saving || cameraBusy}
      onSubmit={tab === "info" ? save : undefined}
      title={
        employee ? (
          <>
            {employee.name}
            {tab !== "info" && <span className="xd-drawer-month"> · {monthLabel(month)}</span>}
          </>
        ) : (
          "Yangi xodim"
        )
      }
      width={640}
      className="rfm-xl"
      footer={
        tab === "info" ? (
          <>
            <button type="button" className="btn btn-secondary btn-lg" onClick={onClose} disabled={saving}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary btn-lg${saving ? " is-loading" : ""}`} disabled={saving}>
              {isEdit ? "Saqlash" : "Qo‘shish"}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-secondary btn-lg" onClick={onClose}>
            Yopish
          </button>
        )
      }
    >
      {employee && (
        <div className="seg xd-drawer-tabs" role="tablist" aria-label="Bo‘limlar">
          {(
            [
              ["attendance", "Davomat"],
              ...(canSeePay ? [["pay", "Oylik"]] : []),
              ["info", "Ma’lumot"],
            ] as [DrawerTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={tab === key ? "is-active" : ""}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === "attendance" && employee ? (
        <AttendanceCalendar employee={employee} month={month} onChanged={onSaved} />
      ) : tab === "pay" && employee ? (
        <PayBreakdown employeeId={employee.id} month={month} reloadKey={payReloadKey} onPay={onPay} />
      ) : (
        <>
          <div className="xd-top">
            <div className="xd-top-fields">
              <RfField label="Ism" required error={showErr(missing.name)}>
                <span className={`control${tried && missing.name ? " is-error" : ""}`}>
                  <input
                    autoFocus
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Masalan: Aziz Karimov"
                  />
                </span>
              </RfField>

              <RfField
                label="Telefon raqami"
                required
                error={
                  (tried || phoneTouched) && missing.phone
                    ? "Telefon raqamini to‘liq kiriting: +998 XX XXX XX XX"
                    : undefined
                }
              >
                <span className={`control${(tried || phoneTouched) && missing.phone ? " is-error" : ""}`}>
                  <span className="yb-prefix" aria-hidden="true">
                    +998
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone.replace(/^\+998\s?/, "")}
                    onChange={(event) => setPhone(formatUzLocalInput(event.target.value))}
                    onBlur={() => setPhoneTouched(true)}
                    placeholder="90 123 45 67"
                    maxLength={14}
                    autoComplete="off"
                  />
                </span>
              </RfField>
            </div>
            <RfField label="Yuz rasmi" optional group>
              <FaceTile
                value={photoUrl}
                onChange={setPhotoUrl}
                descriptor={faceDescriptor}
                onDescriptor={setFaceDescriptor}
                onBusy={setCameraBusy}
              />
            </RfField>
          </div>

          <div className="rfm-grid-2">
            <RfField label="Lavozim" optional>
              <span className="control">
                <input
                  list="xd-positions"
                  value={position}
                  onChange={(event) => setPosition(event.target.value)}
                  placeholder="Masalan: Sotuvchi"
                  maxLength={60}
                />
                <datalist id="xd-positions">
                  {POSITIONS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </span>
            </RfField>
            <RfField label="Filial" group>
              <RfSelect value={branchId} onChange={setBranchId} ariaLabel="Filial">
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </RfSelect>
            </RfField>
          </div>

          <div className="rfm-grid-2">
            <RfField label="Login" required error={showErr(missing.login)}>
              <span className={`control${tried && missing.login ? " is-error" : ""}`}>
                <input
                  value={login}
                  onChange={(event) => setLogin(event.target.value)}
                  placeholder="login"
                  autoComplete="off"
                />
              </span>
            </RfField>
            <RfField
              label={isEdit ? "Yangi parol" : "Parol"}
              required={!isEdit}
              optional={isEdit}
              error={showErr(missing.password)}
              help={isEdit ? "O‘zgartirish uchun to‘ldiring." : undefined}
            >
              <span className={`control${tried && missing.password ? " is-error" : ""}`}>
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={isEdit ? "••••••••" : ""}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Parolni yashirish" : "Parolni ko‘rsatish"}
                  title={showPassword ? "Parolni yashirish" : "Parolni ko‘rsatish"}
                >
                  {showPassword ? <EyeOff className="ic" size={18} /> : <Eye className="ic" size={18} />}
                </button>
              </span>
            </RfField>
          </div>

          {canSeePay && (
            <>
          <RfField label="Maosh turi" group>
            <RfSegment
              value={salaryType}
              onChange={setSalaryType}
              ariaLabel="Maosh turi"
              options={[
                ["MONTHLY", "Oylik"],
                ["DAILY", "Kunlik"],
                ["HOURLY", "Soatlik"],
              ]}
            />
          </RfField>

          <RfField label={SALARY_LABEL[salaryType]} help={SALARY_HINT[salaryType]}>
            <span className="control">
              <GroupedInput value={salary} onChange={setSalary} />
              <span className="addon">so‘m</span>
            </span>
          </RfField>

            </>
          )}

          <RfCollapse
            title="Ish vaqti"
            count={timeCount}
            open={open.time}
            onToggle={() => setOpen((o) => ({ ...o, time: !o.time }))}
          >
            <div className="rfm-grid-2">
              <RfField label="Ish boshlanishi" group>
                <TimeInput value={workStartTime} onChange={setWorkStartTime} label="Ish boshlanishi" />
              </RfField>
              <RfField label="Ish tugashi" group>
                <TimeInput value={workEndTime} onChange={setWorkEndTime} label="Ish tugashi" />
              </RfField>
            </div>
            <RfField
              label="Ish kunlari"
              optional
              group
              help={workDays.length === 0 ? "Belgilanmasa, har kuni ish kuni hisoblanadi." : undefined}
            >
              <div className="xd-days" role="group" aria-label="Ish kunlari">
                {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                  const on = workDays.includes(day);
                  return (
                    <button
                      type="button"
                      key={day}
                      className={`xd-day${on ? " is-on" : ""}`}
                      aria-pressed={on}
                      aria-label={WEEKDAY_NAMES[day]}
                      title={WEEKDAY_NAMES[day]}
                      onClick={() =>
                        setWorkDays((days) =>
                          days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort(),
                        )
                      }
                    >
                      {WEEKDAY_LABELS[day]}
                    </button>
                  );
                })}
              </div>
            </RfField>

            <label className="xd-switch-row">
              <span className="xd-switch-text">
                <b>Kech kelish va erta ketishni hisobga olish</b>
                <span>
                  Yoqilsa, oylik hisoblashda xodim qachon kelib-ketganini yuqoridagi jadvalga solishtirib, kech kelgan
                  yoki erta ketgan vaqt uchun kunlik stavka mutanosib ravishda kamaytiriladi.
                </span>
              </span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={deductLateEarly}
                  onChange={(event) => setDeductLateEarly(event.target.checked)}
                  aria-label="Kech kelish va erta ketishni hisobga olish"
                />
                <span className="track" />
              </span>
            </label>
            {tried && missing.times && (
              <span className="help is-error" role="alert">
                Buning uchun ish boshlanishi va tugashini kiriting
              </span>
            )}
          </RfCollapse>

          {error && (
            <div className="alert alert-danger rfm-alert" role="alert">
              <p>{error}</p>
            </div>
          )}
        </>
      )}
    </RfDrawer>
  );
}

/**
 * The employee's face photo (also used for Face ID check-in). The tile itself is the button: click it to open the
 * camera, click it again to take the picture, and click a saved photo to retake it.
 */
function FaceTile({
  value,
  onChange,
  descriptor,
  onDescriptor,
  onBusy,
}: {
  value: string;
  onChange: (url: string) => void;
  descriptor: number[] | null;
  onDescriptor: (descriptor: number[] | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState("");

  async function openCamera() {
    setError("");
    setCameraOpen(true);
    onBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch {
      setError("Kameraga ruxsat berilmadi yoki kamera topilmadi");
      setCameraOpen(false);
      onBusy(false);
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
    onBusy(false);
  }

  async function capture() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 320;
    canvas.height = video.videoHeight || 320;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    onChange(canvas.toDataURL("image/jpeg", 0.85));
    closeCamera();

    setError("");
    setDetecting(true);
    try {
      const result = await detectFaceDescriptor(canvas);
      onDescriptor(result);
      if (!result) setError("Yuz aniqlanmadi, qayta urinib ko‘ring");
    } catch {
      onDescriptor(null);
      setError("Yuzni tahlil qilib bo‘lmadi, qayta urinib ko‘ring");
    }
    setDetecting(false);
  }

  return (
    <div className="xd-face-wrap">
      <button
        type="button"
        className={`xd-face${value && !cameraOpen ? " has-photo" : ""}${cameraOpen ? " is-live" : ""}`}
        onClick={cameraOpen ? capture : openCamera}
        disabled={detecting}
        aria-label={cameraOpen ? "Suratga olish" : value ? "Qayta suratga olish" : "Kamerani ochish"}
      >
        {cameraOpen ? (
          <>
            <video ref={videoRef} muted playsInline />
            <span className="xd-face-hint">
              <Camera className="ic" size={16} />
              Suratga olish
            </span>
          </>
        ) : value ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt="" />
            <span className="xd-face-hint">
              <Camera className="ic" size={16} />
              Qayta olish
            </span>
          </>
        ) : (
          <span className="xd-face-empty">
            <Camera className="ic" size={28} />
            <span>Rasm olish</span>
          </span>
        )}
        {detecting && (
          <span className="xd-face-busy">
            <Loader2 className="ic xd-spin" size={22} />
          </span>
        )}
      </button>
      {cameraOpen && (
        <button
          type="button"
          className="xd-face-x"
          onClick={closeCamera}
          aria-label="Kamerani yopish"
          title="Bekor qilish"
        >
          <X className="ic" size={14} />
        </button>
      )}
      {!detecting && descriptor && !cameraOpen && (
        <span className="xd-status-line xd-pos">
          <ScanFace className="ic" size={14} /> Face ID tayyor
        </span>
      )}
      {!detecting && error && (
        <span className="xd-status-line xd-neg">
          <AlertTriangle className="ic" size={14} /> {error}
        </span>
      )}
    </div>
  );
}
