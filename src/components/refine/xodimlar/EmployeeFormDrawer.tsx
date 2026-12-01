"use client";

import { useRef, useState } from "react";
import type { Employee } from "@prisma/client";
import { AlertTriangle, Camera, CheckCircle2, Eye, EyeOff, Loader2, MapPin, ScanFace } from "lucide-react";
import { detectFaceDescriptor } from "@/lib/faceapi-client";
import { GroupedInput } from "../GroupedInput";
import { RfCollapse, RfDrawer, RfField, RfSegment } from "../RfModal";
import { EmployeeAttendance } from "./EmployeeAttendance";
import type { Period } from "./PayModal";
import { TimeSelect, readError, type SalaryType } from "./shared";

function safeParseDescriptor(raw: string): number[] | null {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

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
export function EmployeeFormDrawer({
  employee,
  initialTab = "info",
  period = "month",
  onClose,
  onSaved,
}: {
  employee: Employee | null;
  /** "attendance" opens the person's attendance records first (editing only). */
  initialTab?: "info" | "attendance";
  period?: Period;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(employee);

  const [name, setName] = useState(employee?.name ?? "");
  const [phone, setPhone] = useState(employee?.phone ?? "");
  const [login, setLogin] = useState(employee?.login ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // No longer edited here; kept so saving an edit leaves an existing employee's courier flag as it was.
  const [isCourier] = useState(employee?.isCourier ?? false);
  const [salaryType, setSalaryType] = useState<SalaryType>((employee?.salaryType as SalaryType) ?? "MONTHLY");
  const [salary, setSalary] = useState(employee ? String(employee.salary) : "");
  const [workStartTime, setWorkStartTime] = useState(employee?.workStartTime ?? "");
  const [workEndTime, setWorkEndTime] = useState(employee?.workEndTime ?? "");
  const [photoUrl, setPhotoUrl] = useState(employee?.photoUrl ?? "");
  const [faceDescriptor, setFaceDescriptor] = useState<number[] | null>(
    employee?.faceDescriptor ? safeParseDescriptor(employee.faceDescriptor) : null,
  );
  const [locationName, setLocationName] = useState(employee?.allowedLocationName ?? "");
  const [radius, setRadius] = useState(employee?.allowedRadius != null ? String(employee.allowedRadius) : "100");
  const [lat, setLat] = useState<number | null>(employee?.allowedLat ?? null);
  const [lng, setLng] = useState<number | null>(employee?.allowedLng ?? null);
  const [locAccuracy, setLocAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState("");

  const [open, setOpen] = useState({
    time: Boolean(employee?.workStartTime || employee?.workEndTime),
    face: Boolean(employee?.photoUrl || employee?.faceDescriptor),
    place: employee?.allowedLat != null,
  });
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"info" | "attendance">(employee ? initialTab : "info");
  const [cameraBusy, setCameraBusy] = useState(false);

  const missing = {
    name: !name.trim(),
    login: !login.trim(),
    password: !isEdit && !password,
  };
  const showErr = (bad: boolean) => (tried && bad ? "Kiriting" : undefined);

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocError("Brauzer joylashuvni qo‘llab-quvvatlamaydi");
      return;
    }
    setLocating(true);
    setLocError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setLocAccuracy(pos.coords.accuracy);
        setLocating(false);
      },
      () => {
        setLocError("Joylashuvga ruxsat berilmadi");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function save() {
    setError("");
    setTried(true);
    if (missing.name || missing.login || missing.password) return;
    setSaving(true);
    const res = await fetch(employee ? `/api/employees/${employee.id}` : "/api/employees", {
      method: employee ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        phone,
        login: login.trim(),
        password: password || undefined,
        isCourier,
        salary,
        salaryType,
        workStartTime: workStartTime || null,
        workEndTime: workEndTime || null,
        photoUrl,
        faceDescriptor: faceDescriptor ? JSON.stringify(faceDescriptor) : null,
        allowedLocationName: locationName,
        allowedLat: lat,
        allowedLng: lng,
        allowedRadius: radius,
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

  const timeCount = (workStartTime ? 1 : 0) + (workEndTime ? 1 : 0);
  const faceCount = (photoUrl ? 1 : 0) + (faceDescriptor ? 1 : 0);

  return (
    <RfDrawer
      onClose={onClose}
      busy={saving || cameraBusy}
      onSubmit={tab === "info" ? save : undefined}
      title={employee ? employee.name : "Yangi xodim"}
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
          <button
            type="button"
            role="tab"
            aria-selected={tab === "info"}
            className={tab === "info" ? "is-active" : ""}
            onClick={() => setTab("info")}
          >
            Ma’lumot
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "attendance"}
            className={tab === "attendance" ? "is-active" : ""}
            onClick={() => setTab("attendance")}
          >
            Davomat
          </button>
        </div>
      )}

      {tab === "attendance" && employee ? (
        <EmployeeAttendance
          employee={{ id: employee.id, name: employee.name }}
          initialPeriod={period}
          onChanged={onSaved}
        />
      ) : (
        <>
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

          <RfField label="Telefon" optional>
            <span className="control">
              <input
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+998 90 123 45 67"
              />
            </span>
          </RfField>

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

          <RfCollapse
            title="Ish vaqti"
            count={timeCount}
            open={open.time}
            onToggle={() => setOpen((o) => ({ ...o, time: !o.time }))}
          >
            <div className="rfm-grid-2">
              <RfField label="Ish boshlanishi" group>
                <TimeSelect value={workStartTime} onChange={setWorkStartTime} label="Ish boshlanishi" />
              </RfField>
              <RfField label="Ish tugashi" group>
                <TimeSelect value={workEndTime} onChange={setWorkEndTime} label="Ish tugashi" />
              </RfField>
            </div>
            <p className="xd-note">
              Belgilansa, oylik hisoblashda xodim qachon kelib-ketganini shu jadvalga solishtirib, kech kelgan yoki erta
              ketgan vaqt uchun kunlik stavka mutanosib ravishda kamaytiriladi.
            </p>
          </RfCollapse>

          <RfCollapse
            title="Yuz rasmi (Face ID)"
            count={faceCount}
            open={open.face}
            onToggle={() => setOpen((o) => ({ ...o, face: !o.face }))}
          >
            <PhotoCapture
              value={photoUrl}
              onChange={setPhotoUrl}
              descriptor={faceDescriptor}
              onDescriptor={setFaceDescriptor}
              onBusy={setCameraBusy}
            />
          </RfCollapse>

          <RfCollapse
            title="Ruxsat etilgan joylashuv"
            count={lat != null ? 1 : 0}
            open={open.place}
            onToggle={() => setOpen((o) => ({ ...o, place: !o.place }))}
          >
            <div className="rfm-grid-2">
              <RfField label="Joylashuv nomi">
                <span className="control">
                  <input
                    value={locationName}
                    onChange={(event) => setLocationName(event.target.value)}
                    placeholder="Masalan: Do‘kon"
                  />
                </span>
              </RfField>
              <RfField label="Ruxsat doirasi">
                <span className="control">
                  <GroupedInput value={radius} onChange={setRadius} />
                  <span className="addon">metr</span>
                </span>
              </RfField>
            </div>
            <div>
              <button type="button" className="btn btn-secondary" disabled={locating} onClick={detectLocation}>
                {locating ? <Loader2 className="ic xd-spin" size={16} /> : <MapPin className="ic" size={16} />}
                Joylashuvni aniqlash
              </button>
            </div>
            {lat != null && lng != null && (
              <p className="xd-status-line xd-pos">
                <CheckCircle2 className="ic" size={14} /> Aniqlandi
                {locAccuracy != null && <> · aniqligi ~{Math.round(locAccuracy)} metr</>}
              </p>
            )}
            {locError && (
              <p className="xd-status-line xd-neg">
                <AlertTriangle className="ic" size={14} /> {locError}
              </p>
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

function PhotoCapture({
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
      if (!result) setError("Yuz aniqlanmadi, Face ID ishlashi uchun qayta urinib ko‘ring");
    } catch {
      onDescriptor(null);
      setError("Yuzni tahlil qilib bo‘lmadi, qayta urinib ko‘ring");
    }
    setDetecting(false);
  }

  return (
    <div className="field">
      <div className="xd-photo-field">
        <div className="xd-photo-box">
          {cameraOpen ? (
            <video ref={videoRef} muted playsInline />
          ) : value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" />
          ) : (
            <Camera className="ic" size={24} />
          )}
        </div>
        {cameraOpen ? (
          <div className="xd-acts">
            <button type="button" className="btn btn-primary" onClick={capture}>
              Suratga olish
            </button>
            <button type="button" className="btn btn-secondary" onClick={closeCamera}>
              Bekor qilish
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-secondary" onClick={openCamera}>
            <Camera className="ic" size={16} />
            {value ? "Qayta suratga olish" : "Kamerani ochish"}
          </button>
        )}
      </div>
      {detecting && (
        <span className="xd-status-line">
          <Loader2 className="ic xd-spin" size={14} /> Yuz tahlil qilinmoqda…
        </span>
      )}
      {!detecting && descriptor && (
        <span className="xd-status-line xd-pos">
          <ScanFace className="ic" size={14} /> Face ID uchun yuz saqlandi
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
