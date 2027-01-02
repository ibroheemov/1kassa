"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Bell,
  Check,
  Copy,
  DatabaseBackup,
  DollarSign,
  Download,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Loader2,
  MapPin,
  Plus,
  Printer,
  Send,
  Share2,
  ShieldAlert,
  Store,
  Trash2,
  Upload,
} from "lucide-react";
import { RfField, RfSelect } from "../RfModal";

/** The store fields the Sozlamalar cards read and edit (`PATCH /api/store`). */
export type StoreSettings = {
  id: string;
  name: string;
  slug: string;
  currency: string;
  phone: string | null;
  address: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  usdRate: number | null;
  showDebtInUsdOnly: boolean;
  enableMixedPayment: boolean;
  notifyNewOrders: boolean;
  soundAlert: boolean;
  deliveryReminders: boolean;
  deliveryReminderMinutes: number;
  debtReminders: boolean;
  debtReminderDays: number;
  dailySummaryReports: boolean;
  autoPrintReceipt: boolean;
  receiptFooter: string | null;
  telegramUsername: string | null;
  instagramUsername: string | null;
  telegramBotUsername: string | null;
  telegramChannelUsername: string | null;
  telegramBotToken: string | null;
  telegramChatId: string | null;
  customPaymentMethods: string[] | null;
  deferredPaymentMethods: Record<string, boolean> | null;
  fxChannelUsername: string | null;
  fxKeyword: string | null;
  fxNumberIndex: number | null;
  locationLat: number | null;
  locationLng: number | null;
};

async function patchStore(data: Record<string, unknown>) {
  const res = await fetch("/api/store", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? "Saqlab bo‘lmadi");
  }
  return res.json();
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Saqlab bo‘lmadi";
}

/** "Saqlandi" tick that hides itself, plus a busy state, shared by every card. */
function useSaveState() {
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function run(task: () => Promise<unknown>) {
    setSaving(true);
    setDone(false);
    setError("");
    try {
      await task();
      setDone(true);
      window.setTimeout(() => setDone(false), 1800);
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { saving, done, error, run };
}

function SzStatus({ saving, done }: { saving?: boolean; done?: boolean }) {
  return (
    <span className="sz-status" role="status">
      {saving ? (
        <>
          <Loader2 className="ic sz-spin" size={16} /> Saqlanmoqda…
        </>
      ) : done ? (
        <>
          <Check className="ic" size={16} /> Saqlandi
        </>
      ) : null}
    </span>
  );
}

function SzCard({
  icon,
  title,
  description,
  status,
  danger,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: ReactNode;
  status?: ReactNode;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={`card sz-card${danger ? " sz-danger" : ""}`}>
      <div className="sz-head">
        <span className="ic-tile">{icon}</span>
        <div className="sz-head-text">
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        {status}
      </div>
      {children}
    </section>
  );
}

function SwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="sz-row">
      <span className="sz-text">
        <b>{label}</b>
        <span>{description}</span>
      </span>
      <span className="switch">
        <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-label={label} />
        <span className="track" />
      </span>
    </label>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  type = "text",
  autoComplete,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <span className="control">
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
    </span>
  );
}

function ErrorAlert({ message }: { message: string }) {
  return message ? <div className="alert alert-danger sz-error">{message}</div> : null;
}

// ---------------------------------------------------------------- Do'kon ma'lumotlari

export function StoreInfoCard({ store }: { store: StoreSettings }) {
  const router = useRouter();
  const [name, setName] = useState(store.name);
  const [currency, setCurrency] = useState(store.currency);
  const [phone, setPhone] = useState(store.phone ?? "");
  const [address, setAddress] = useState(store.address ?? "");
  const [lat, setLat] = useState(store.locationLat);
  const [lng, setLng] = useState(store.locationLng);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const save = useSaveState();

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocationError("Qurilma joylashuvni aniqlay olmaydi");
      return;
    }
    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setLocating(false);
      },
      () => {
        setLocationError("Joylashuvga ruxsat berilmadi yoki aniqlab bo‘lmadi");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (await save.run(() => patchStore({ name, currency, phone, address, locationLat: lat, locationLng: lng }))) router.refresh();
  }

  const numberValue = (value: number | null) => (value == null ? "" : String(value));
  const parseNumber = (value: string) => (value === "" ? null : Number(value));

  return (
    <form onSubmit={submit} style={{ display: "contents" }}>
      <SzCard
        icon={<Store className="ic" size={20} />}
        title="Do‘kon ma’lumotlari"
        description="Do‘kon nomi, aloqa ma’lumotlari va xaritadagi joylashuvi."
        status={<SzStatus done={save.done} />}
      >
        <div className="rfm-grid-2">
          <RfField label="Do‘kon nomi" required>
            <TextInput value={name} onChange={setName} />
          </RfField>
          <RfField label="Telefon raqam">
            <TextInput value={phone} onChange={setPhone} placeholder="+998 90 123 45 67" />
          </RfField>
          <RfField label="Manzil">
            <TextInput value={address} onChange={setAddress} />
          </RfField>
          <RfField label="Valyuta belgisi">
            <TextInput value={currency} onChange={setCurrency} />
          </RfField>
        </div>

        <div className="sz-group">
          <h4 className="t-overline">Do‘kon joylashuvi (xaritada)</h4>
          <p className="sz-note">Bot “📍 Manzilimiz” tugmasi bosilganda mijozga shu joylashuv yuboriladi.</p>
          <div className="sz-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={detectLocation} disabled={locating}>
              {locating ? <Loader2 className="ic sz-spin" size={16} /> : <MapPin className="ic" size={16} />}
              {locating ? "Aniqlanmoqda…" : "Joriy joylashuvni olish"}
            </button>
            {lat != null && lng != null && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setLat(null);
                  setLng(null);
                }}
              >
                O‘chirish
              </button>
            )}
          </div>
          {locationError && <span className="help is-error">{locationError}</span>}
          <div className="rfm-grid-2">
            <RfField label="Kenglik (lat)">
              <TextInput type="number" value={numberValue(lat)} onChange={(v) => setLat(parseNumber(v))} />
            </RfField>
            <RfField label="Uzunlik (lng)">
              <TextInput type="number" value={numberValue(lng)} onChange={(v) => setLng(parseNumber(v))} />
            </RfField>
          </div>
          {lat != null && lng != null && (
            <iframe
              key={`${lat},${lng}`}
              title="Do‘kon joylashuvi"
              className="sz-map"
              loading="lazy"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.01}%2C${lat - 0.01}%2C${lng + 0.01}%2C${lat + 0.01}&layer=mapnik&marker=${lat}%2C${lng}`}
            />
          )}
        </div>

        <ErrorAlert message={save.error} />
        <div>
          <button type="submit" className="btn btn-primary" disabled={save.saving || !name.trim()}>
            {save.saving && <Loader2 className="ic sz-spin" size={16} />}
            Saqlash
          </button>
        </div>
      </SzCard>
    </form>
  );
}

// ---------------------------------------------------------------- Do'kon linki + QR

export function StorefrontLinkCard({ slug }: { slug: string }) {
  // The page's own origin, read only in the browser (empty during the server render).
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ""
  );
  const link = origin ? `${origin}/${slug}` : "";
  const [copied, setCopied] = useState(false);
  const [qrUrl, setQrUrl] = useState("");

  useEffect(() => {
    if (!link) return;
    let cancelled = false;
    import("qrcode").then((QRCode) =>
      QRCode.toDataURL(link, { width: 220, margin: 1 }).then((url) => {
        if (!cancelled) setQrUrl(url);
      })
    );
    return () => {
      cancelled = true;
    };
  }, [link]);

  function copy() {
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  }

  function download() {
    if (!qrUrl) return;
    const a = document.createElement("a");
    a.href = qrUrl;
    a.download = `${slug}-qr.png`;
    a.click();
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Do‘kon", url: link });
      } catch {
        // the share sheet was closed
      }
    } else {
      copy();
    }
  }

  return (
    <SzCard
      icon={<Link2 className="ic" size={20} />}
      title="Do‘kon linki"
      description="Bu link va QR kodni mijozlaringizga ulashing yoki chop eting."
    >
      <div className="sz-actions">
        <span className="control sz-grow">
          <input readOnly value={link} aria-label="Do‘kon linki" />
        </span>
        <button type="button" className="btn btn-outline" onClick={copy}>
          {copied ? <Check className="ic" size={16} /> : <Copy className="ic" size={16} />}
          {copied ? "Nusxalandi" : "Nusxalash"}
        </button>
      </div>
      <div className="sz-qr">
        {qrUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qrUrl} alt="Do‘kon QR kodi" />
        ) : (
          <span className="sz-qr-empty">
            <Loader2 className="ic sz-spin" size={20} />
          </span>
        )}
        <div className="sz-actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={download} disabled={!qrUrl}>
            <Download className="ic" size={16} /> Yuklab olish
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={share}>
            <Share2 className="ic" size={16} /> Ulashish
          </button>
        </div>
      </div>
    </SzCard>
  );
}

// ---------------------------------------------------------------- To'lov usullari

export function PaymentMethodsCard({ store }: { store: StoreSettings }) {
  const router = useRouter();
  const [mixed, setMixed] = useState(store.enableMixedPayment);
  const [methods, setMethods] = useState<string[]>(store.customPaymentMethods ?? []);
  const [deferred, setDeferred] = useState<Record<string, boolean>>(store.deferredPaymentMethods ?? {});
  const [newMethod, setNewMethod] = useState("");
  const save = useSaveState();

  async function persist(next: { enableMixedPayment?: boolean; customPaymentMethods?: string[]; deferredPaymentMethods?: Record<string, boolean> }) {
    if (await save.run(() => patchStore(next))) router.refresh();
  }

  function addMethod(event: React.FormEvent) {
    event.preventDefault();
    const name = newMethod.trim();
    if (!name || methods.includes(name)) return;
    const next = [...methods, name];
    setMethods(next);
    setNewMethod("");
    void persist({ customPaymentMethods: next });
  }

  function removeMethod(name: string) {
    const next = methods.filter((m) => m !== name);
    setMethods(next);
    if (name in deferred) {
      const nextDeferred = { ...deferred };
      delete nextDeferred[name];
      setDeferred(nextDeferred);
      void persist({ customPaymentMethods: next, deferredPaymentMethods: nextDeferred });
    } else {
      void persist({ customPaymentMethods: next });
    }
  }

  function toggleDeferred(name: string, on: boolean) {
    const next = { ...deferred };
    if (on) next[name] = true;
    else delete next[name];
    setDeferred(next);
    void persist({ deferredPaymentMethods: next });
  }

  return (
    <SzCard
      icon={<Banknote className="ic" size={20} />}
      title="To‘lov usullari"
      description="Kassada ko‘rinadigan to‘lov usullarini sozlang."
      status={<SzStatus saving={save.saving} done={save.done} />}
    >
      <div className="sz-chips">
        <span className="badge badge-primary">Naqd</span>
        <span className="badge badge-primary">Karta</span>
        <span className="badge badge-primary">Nasiya</span>
      </div>

      {methods.length > 0 && (
        <ul className="sz-list sz-methods">
          {methods.map((m) => (
            <li key={m} className="sz-method">
              <b>{m}</b>
              <label className="check">
                <input type="checkbox" checked={m in deferred} onChange={(event) => toggleDeferred(m, event.target.checked)} />
                <span className="box">
                  <Check className="ic" size={14} strokeWidth={3} />
                </span>
                Kechiktirilgan (uchinchi tomon)
              </label>
              <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={() => removeMethod(m)} aria-label={`${m} usulini o‘chirish`}>
                <Trash2 className="ic" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="sz-actions" onSubmit={addMethod}>
        <span className="control sz-grow sz-narrow">
          <input value={newMethod} onChange={(event) => setNewMethod(event.target.value)} placeholder="Masalan: Click, Payme" aria-label="Yangi to‘lov usuli" />
        </span>
        <button type="submit" className="btn btn-outline" disabled={!newMethod.trim()}>
          <Plus className="ic" size={16} /> Qo‘shish
        </button>
      </form>
      <p className="sz-note">
        Qo‘shimcha usullar hisobga olish uchun ro‘yxatda saqlanadi; kassadagi to‘lov tugmalari Naqd/Karta/Nasiya/Aralash bo‘lib
        qoladi. “Kechiktirilgan” belgilangan usul — mahsulot uchinchi tomon kompaniyasi orqali sotilgan va pul do‘konga darhol
        tushmaydi; kassada shu usul tanlanganda pul kelish sanasi va izoh kiritiladi (Moliya → Uchinchi tomon to‘lovlari
        bo‘limida kuzatiladi).
      </p>

      <div className="sz-group">
        <SwitchRow
          label="Aralash to‘lov (Naqd + Karta + Nasiya)"
          description="Yoqilganda kassada bir savdoni bir nechta to‘lov turiga bo‘lib to‘lash mumkin."
          checked={mixed}
          onChange={(on) => {
            setMixed(on);
            void persist({ enableMixedPayment: on });
          }}
        />
      </div>
      <ErrorAlert message={save.error} />
    </SzCard>
  );
}

// ---------------------------------------------------------------- Dollar kursi

// The keyword to search for in the channel's latest post, and which numbered "real" number (4+ digits, ignoring
// small +N/-N change markers) after it is the rate. For @namangankurs's format this lands on the sell figure.
const DEFAULT_FX_KEYWORD = "АҚШ Доллари";
const DEFAULT_FX_NUMBER_INDEX = 2;

export function UsdRateCard({ store }: { store: StoreSettings }) {
  const router = useRouter();
  const [rate, setRate] = useState(store.usdRate != null ? String(store.usdRate) : "");
  const [usdOnly, setUsdOnly] = useState(store.showDebtInUsdOnly);
  const save = useSaveState();

  const [channel, setChannel] = useState(store.fxChannelUsername ?? "");
  const [keyword, setKeyword] = useState(store.fxKeyword ?? DEFAULT_FX_KEYWORD);
  const [index, setIndex] = useState(String(store.fxNumberIndex ?? DEFAULT_FX_NUMBER_INDEX));
  const [checking, setChecking] = useState(false);
  const [channelResult, setChannelResult] = useState("");
  const [channelError, setChannelError] = useState("");

  async function saveRate(event: React.FormEvent) {
    event.preventDefault();
    if (await save.run(() => patchStore({ usdRate: rate || null, showDebtInUsdOnly: usdOnly }))) router.refresh();
  }

  async function toggleUsdOnly(on: boolean) {
    setUsdOnly(on);
    if (await save.run(() => patchStore({ showDebtInUsdOnly: on }))) router.refresh();
  }

  async function saveChannel() {
    setChecking(true);
    setChannelError("");
    setChannelResult("");
    const username = channel.trim().replace(/^@/, "");
    try {
      await patchStore({
        fxChannelUsername: username || null,
        fxKeyword: username ? keyword.trim() || DEFAULT_FX_KEYWORD : null,
        fxNumberIndex: username ? Number(index) || DEFAULT_FX_NUMBER_INDEX : null,
      });
    } catch (err) {
      setChecking(false);
      setChannelError(errorText(err));
      return;
    }
    setChannel(username);
    router.refresh();
    if (!username) {
      setChecking(false);
      setChannelResult("Kanal o‘chirildi — endi CBU kursi ishlatiladi.");
      return;
    }
    const data = await fetch("/api/usd-rate")
      .then((res) => res.json())
      .catch(() => ({}));
    setChecking(false);
    if (data?.rate?.source === "telegram") {
      setChannelResult(`Kanaldan olindi: 1$ = ${Number(data.rate.rate).toLocaleString("en-US")} so‘m`);
    } else {
      setChannelError("Kanaldan kurs topilmadi — hozircha CBU kursiga qaytildi. Username va qidiruv so‘zini tekshiring.");
    }
  }

  return (
    <SzCard
      icon={<DollarSign className="ic" size={20} />}
      title="Dollar kursi"
      description="Tovar beruvchidan dollar bilan olinganda ishlatiladigan standart kurs."
      status={<SzStatus saving={save.saving} done={save.done} />}
    >
      <form className="sz-actions sz-actions-end" onSubmit={saveRate}>
        <RfField label="1 dollar = ? so‘m" help={`Misol: $100 tovar = ${rate ? (Number(rate) * 100).toLocaleString("en-US") : "?"} so‘m`}>
          <span className="control sz-narrow">
            <input type="number" value={rate} onChange={(event) => setRate(event.target.value)} placeholder="12500" />
          </span>
        </RfField>
        <button type="submit" className="btn btn-primary" disabled={save.saving}>
          Saqlash
        </button>
      </form>

      <div className="sz-group">
        <SwitchRow
          label="Qarzlarni faqat dollarda ko‘rsatish"
          description="Yoqilganda yetkazib beruvchilar qarzi so‘mlarda emas, faqat dollarda ($) ko‘rinadi."
          checked={usdOnly}
          onChange={(on) => void toggleUsdOnly(on)}
        />
      </div>

      <div className="sz-group">
        <h4 className="t-overline">Valyuta kursi manbai (bozor kursi)</h4>
        <p className="sz-note">
          Belgilansa, kurs CBU o‘rniga shu Telegram kanalining so‘nggi postidan olinadi. Kanal bo‘sh bo‘lsa yoki post mos
          kelmasa, CBU kursiga qaytiladi.
        </p>
        <div className="rfm-grid-2">
          <RfField label="Telegram kanal username">
            <TextInput value={channel} onChange={setChannel} placeholder="masalan: namangankurs" />
          </RfField>
          <RfField label="Qidiruv so‘zi (postda qaysi qator)">
            <TextInput value={keyword} onChange={setKeyword} placeholder={DEFAULT_FX_KEYWORD} />
          </RfField>
          <RfField
            label="Nechanchi raqam (shu so‘zdan keyin)"
            help="Masalan: postda “АҚШ Доллари … 11'970 … 12'010” bo‘lsa, 2-raqam — 12'010 (sotish kursi). Kichik “+10”/“-5” o‘zgarishlar hisobga olinmaydi."
          >
            <TextInput type="number" value={index} onChange={setIndex} placeholder={String(DEFAULT_FX_NUMBER_INDEX)} />
          </RfField>
        </div>
        <div className="sz-actions">
          <button type="button" className="btn btn-outline" onClick={saveChannel} disabled={checking}>
            {checking && <Loader2 className="ic sz-spin" size={16} />}
            Saqlash va tekshirish
          </button>
        </div>
        {channelResult && <div className="alert alert-success sz-error">{channelResult}</div>}
        <ErrorAlert message={channelError} />
      </div>
      <ErrorAlert message={save.error} />
    </SzCard>
  );
}

// ---------------------------------------------------------------- Bildirishnomalar

const REMINDER_LEADS = [30, 60, 120, 180, 360, 1440];
const DEBT_REMINDER_DAYS = [1, 2, 3, 5, 7];

export function NotificationsCard({ store }: { store: StoreSettings }) {
  const router = useRouter();
  const [notify, setNotify] = useState(store.notifyNewOrders);
  const [sound, setSound] = useState(store.soundAlert);
  const [delivery, setDelivery] = useState(store.deliveryReminders);
  const [lead, setLead] = useState(store.deliveryReminderMinutes);
  const [debtReminders, setDebtReminders] = useState(store.debtReminders);
  const [debtDays, setDebtDays] = useState(store.debtReminderDays);
  const [dailySummary, setDailySummary] = useState(store.dailySummaryReports);
  const save = useSaveState();

  async function update(next: Record<string, unknown>) {
    if (await save.run(() => patchStore(next))) router.refresh();
  }

  return (
    <SzCard
      icon={<Bell className="ic" size={20} />}
      title="Bildirishnomalar"
      description="Yangi buyurtmalar, ovozli signal, yetkazib berish va qarz eslatmalari."
      status={<SzStatus saving={save.saving} done={save.done} />}
    >
      <ul className="sz-list">
        <li>
          <SwitchRow
            label="Yangi buyurtmalar haqida xabar olish"
            description="Kassada yangi onlayn buyurtmalar ko‘rinadi."
            checked={notify}
            onChange={(on) => {
              setNotify(on);
              void update({ notifyNewOrders: on });
            }}
          />
        </li>
        <li>
          <SwitchRow
            label="Ovozli signal"
            description="Yangi sotuv/buyurtma va yetkazib berish eslatmalari uchun ovozli signal."
            checked={sound}
            onChange={(on) => {
              setSound(on);
              void update({ soundAlert: on });
            }}
          />
        </li>
        <li>
          <SwitchRow
            label="Yetkazib berish eslatmalari"
            description="Yetkazib berish muddati yaqinlashganda ilovada va (Telegram Chat ID saqlangan bo‘lsa) Telegramda eslatadi."
            checked={delivery}
            onChange={(on) => {
              setDelivery(on);
              void update({ deliveryReminders: on });
            }}
          />
        </li>
        {delivery && (
          <li className="sz-row">
            <span className="sz-text">
              <b>Muddatdan qancha oldin eslatish</b>
            </span>
            <RfSelect
              value={String(lead)}
              ariaLabel="Muddatdan qancha oldin eslatish"
              onChange={(value) => {
                const minutes = Number(value);
                setLead(minutes);
                void update({ deliveryReminderMinutes: minutes });
              }}
            >
              {REMINDER_LEADS.map((m) => (
                <option key={m} value={m}>
                  {m >= 60 ? `${m / 60} soat` : `${m} daqiqa`}
                </option>
              ))}
            </RfSelect>
          </li>
        )}
        <li>
          <SwitchRow
            label="Qarz eslatmalari"
            description="Muddati yaqinlashgan yoki o‘tgan qarzlar (Nasiya, Qarz daftari) haqida sizga va Telegram orqali ro‘yxatdan o‘tgan mijozlarga eslatadi."
            checked={debtReminders}
            onChange={(on) => {
              setDebtReminders(on);
              void update({ debtReminders: on });
            }}
          />
        </li>
        {debtReminders && (
          <li className="sz-row">
            <span className="sz-text">
              <b>Muddatdan necha kun oldin eslatish</b>
            </span>
            <RfSelect
              value={String(debtDays)}
              ariaLabel="Muddatdan necha kun oldin eslatish"
              onChange={(value) => {
                const days = Number(value);
                setDebtDays(days);
                void update({ debtReminderDays: days });
              }}
            >
              {DEBT_REMINDER_DAYS.map((d) => (
                <option key={d} value={d}>
                  {d} kun
                </option>
              ))}
            </RfSelect>
          </li>
        )}
        <li>
          <SwitchRow
            label="Kunlik hisobot"
            description="Har kuni kechqurun savdo, ombor va qarzlar bo‘yicha qisqa hisobotni Telegramga yuboradi."
            checked={dailySummary}
            onChange={(on) => {
              setDailySummary(on);
              void update({ dailySummaryReports: on });
            }}
          />
        </li>
      </ul>
      <ErrorAlert message={save.error} />
    </SzCard>
  );
}

// ---------------------------------------------------------------- Printer va chek

export function ReceiptCard({ store }: { store: StoreSettings }) {
  const router = useRouter();
  const [logoUrl, setLogoUrl] = useState(store.logoUrl ?? "");
  const [footer, setFooter] = useState(store.receiptFooter ?? "");
  const [telegram, setTelegram] = useState(store.telegramUsername ?? "");
  const [instagram, setInstagram] = useState(store.instagramUsername ?? "");
  const [bot, setBot] = useState(store.telegramBotUsername ?? "");
  const [channel, setChannel] = useState(store.telegramChannelUsername ?? "");
  const [autoPrint, setAutoPrint] = useState(store.autoPrintReceipt);
  const [fileError, setFileError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const save = useSaveState();

  function pickLogo(file: File) {
    setFileError("");
    if (file.size > 5 * 1024 * 1024) {
      setFileError("Fayl hajmi 5MB dan oshmasligi kerak");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setLogoUrl(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await save.run(() =>
      patchStore({
        logoUrl,
        receiptFooter: footer,
        telegramUsername: telegram,
        instagramUsername: instagram,
        telegramBotUsername: bot,
        telegramChannelUsername: channel,
        autoPrintReceipt: autoPrint,
      })
    );
    if (ok) router.refresh();
  }

  return (
    <form onSubmit={submit} style={{ display: "contents" }}>
      <SzCard
        icon={<Printer className="ic" size={20} />}
        title="Printer va chek"
        description="Chek chiqarish va unda ko‘rinadigan ma’lumotlar."
        status={<SzStatus done={save.done} />}
      >
        <SwitchRow
          label="Avtomatik chop etish"
          description="Sotuv yakunlanganda chek avtomatik chiqadi. Brauzerda pop-up oynalarga ruxsat berilgan bo‘lishi shart."
          checked={autoPrint}
          onChange={setAutoPrint}
        />

        <div className="sz-logo">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="Chekdagi logo" />
          ) : (
            <span className="sz-logo-empty">Logo yo‘q</span>
          )}
          <div className="field">
            <div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => fileRef.current?.click()}>
                <Upload className="ic" size={16} /> Logo yuklash
              </button>
            </div>
            <span className={`help${fileError ? " is-error" : ""}`}>{fileError || "PNG yoki JPEG, 5MB gacha"}</span>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg"
            hidden
            onChange={(event) => event.target.files?.[0] && pickLogo(event.target.files[0])}
          />
        </div>

        <div className="rfm-grid-2">
          <RfField label="Telegram username (chekda)">
            <TextInput value={telegram} onChange={setTelegram} placeholder="@dokonim" />
          </RfField>
          <RfField label="Instagram username (chekda)">
            <TextInput value={instagram} onChange={setInstagram} placeholder="@dokonim" />
          </RfField>
          <RfField label="Telegram bot username (chekda)">
            <TextInput value={bot} onChange={setBot} placeholder="@dokonim_bot" />
          </RfField>
          <RfField label="Telegram kanal username (chekda)">
            <TextInput value={channel} onChange={setChannel} placeholder="@dokonim" />
          </RfField>
        </div>
        <RfField label="Chek pastki yozuvi">
          <TextInput value={footer} onChange={setFooter} placeholder="Xaridingiz uchun rahmat!" />
        </RfField>

        <ErrorAlert message={save.error} />
        <div>
          <button type="submit" className="btn btn-primary" disabled={save.saving}>
            {save.saving && <Loader2 className="ic sz-spin" size={16} />}
            Saqlash
          </button>
        </div>
      </SzCard>
    </form>
  );
}

// ---------------------------------------------------------------- Telegram bot

export function TelegramBotCard({ store }: { store: StoreSettings }) {
  const router = useRouter();
  const [token, setToken] = useState(store.telegramBotToken ?? "");
  const [chatId, setChatId] = useState(store.telegramChatId ?? "");
  const save = useSaveState();
  const [registering, setRegistering] = useState(false);
  const [registerMsg, setRegisterMsg] = useState("");
  const [registerError, setRegisterError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (await save.run(() => patchStore({ telegramBotToken: token, telegramChatId: chatId }))) router.refresh();
  }

  async function registerWebhook() {
    setRegistering(true);
    setRegisterError("");
    setRegisterMsg("");
    const res = await fetch("/api/telegram/webhook/register", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setRegistering(false);
    if (!res.ok) {
      setRegisterError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setRegisterMsg(`Ulandi: ${data.webhookUrl}`);
  }

  return (
    <form onSubmit={submit} style={{ display: "contents" }}>
      <SzCard
        icon={<Send className="ic" size={20} />}
        title="Telegram bot"
        description="Yangi buyurtmalar haqida xabar olish, do‘konni Telegramdan boshqarish va mijozlar botdan xarid qilishi uchun botingizni ulang."
        status={<SzStatus done={save.done} />}
      >
        <div className="rfm-grid-2">
          <RfField label="Bot token">
            <TextInput value={token} onChange={setToken} placeholder="@BotFather dan olingan token" autoComplete="off" />
          </RfField>
          <RfField
            label="Chat ID"
            optional
            help="Sizning (yoki xodimlar guruhingizning) chat ID raqami — shu yerga buyurtma/eslatma xabarlari keladi va shu yerdan /sotuv, /ombor, /qarz, /moliya buyruqlarini yuborib bo‘ladi."
          >
            <TextInput value={chatId} onChange={setChatId} placeholder="-100… yoki shaxsiy chat ID" />
          </RfField>
        </div>
        <ErrorAlert message={save.error} />
        <div>
          <button type="submit" className="btn btn-primary" disabled={save.saving}>
            {save.saving && <Loader2 className="ic sz-spin" size={16} />}
            Saqlash
          </button>
        </div>

        <div className="sz-group">
          <p className="sz-note">
            Mijozlar botga <code>/start</code> yuborib katalogni ko‘rish, savatchaga qo‘shish va buyurtma berishi uchun botni
            serverga ulang (token saqlangandan keyin bir marta bosing). Chat ID’ga yozilgan xabarlar esa — xuddi shu
            bot orqali — sizga <code>/sotuv</code>, <code>/ombor</code>, <code>/qarz</code>, <code>/moliya</code> buyruqlariga javob beradi va
            kassa topshirishni Tasdiqlash/Rad etish tugmalarini yuboradi.
          </p>
          <div className="sz-actions">
            <button type="button" className="btn btn-outline" onClick={registerWebhook} disabled={registering || !store.telegramBotToken}>
              {registering && <Loader2 className="ic sz-spin" size={16} />}
              Bot do‘konini ulash
            </button>
          </div>
          {registerMsg && <div className="alert alert-success sz-error sz-break">{registerMsg}</div>}
          <ErrorAlert message={registerError} />
        </div>
      </SzCard>
    </form>
  );
}

// ---------------------------------------------------------------- Eksport

export function DataExportCard() {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  async function exportData() {
    setExporting(true);
    setError("");
    try {
      const [products, customers] = await Promise.all([
        fetch("/api/products?take=10000").then((r) => r.json()),
        fetch("/api/customers")
          .then((r) => r.json())
          .catch(() => ({ customers: [] })),
      ]);
      const XLSX = await import("xlsx");
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        book,
        XLSX.utils.json_to_sheet(
          (products.products ?? []).map((p: { name: string; sku: string; price: number; costPrice: number; stock: number; unit: string }) => ({
            Nomi: p.name,
            SKU: p.sku,
            Narx: p.price,
            Tannarx: p.costPrice,
            Qoldiq: p.stock,
            Birlik: p.unit,
          }))
        ),
        "Mahsulotlar"
      );
      XLSX.utils.book_append_sheet(
        book,
        XLSX.utils.json_to_sheet(
          (customers.customers ?? []).map((c: { name: string; phone: string | null }) => ({ Ism: c.name, Telefon: c.phone ?? "" }))
        ),
        "Mijozlar"
      );
      XLSX.writeFile(book, `savdo-export-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch {
      setError("Eksport qilib bo‘lmadi");
    } finally {
      setExporting(false);
    }
  }

  return (
    <SzCard
      icon={<DatabaseBackup className="ic" size={20} />}
      title="Ma’lumotlar"
      description="Mahsulotlar va mijozlar ro‘yxatini Excel faylga yuklab oling."
    >
      <div>
        <button type="button" className="btn btn-outline" onClick={exportData} disabled={exporting}>
          {exporting ? <Loader2 className="ic sz-spin" size={16} /> : <FileSpreadsheet className="ic" size={16} />}
          Ma’lumotlarni eksport qilish
        </button>
      </div>
      <ErrorAlert message={error} />
    </SzCard>
  );
}

// ---------------------------------------------------------------- Parol

export function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const save = useSaveState();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await save.run(async () => {
      const res = await fetch("/api/auth/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Xatolik yuz berdi");
      }
    });
    if (ok) {
      setCurrent("");
      setNext("");
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "contents" }}>
      <SzCard
        icon={<KeyRound className="ic" size={20} />}
        title="Parol"
        description="Kabinetga kirish parolini o‘zgartirish."
        status={save.done ? <span className="sz-status" role="status"><Check className="ic" size={16} /> Parol yangilandi</span> : undefined}
      >
        <div className="rfm-grid-2">
          <RfField label="Joriy parol" required>
            <TextInput type="password" value={current} onChange={setCurrent} autoComplete="current-password" />
          </RfField>
          <RfField label="Yangi parol" required>
            <TextInput type="password" value={next} onChange={setNext} autoComplete="new-password" />
          </RfField>
        </div>
        <ErrorAlert message={save.error} />
        <div>
          <button type="submit" className="btn btn-primary" disabled={save.saving || !current || !next}>
            {save.saving && <Loader2 className="ic sz-spin" size={16} />}
            Yangilash
          </button>
        </div>
      </SzCard>
    </form>
  );
}

// ---------------------------------------------------------------- Xavfli hudud

export function WipeStoreCard({ storeName }: { storeName: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "form" | "confirm" | "done">("idle");
  const [password, setPassword] = useState("");
  const [typedName, setTypedName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");

  function reset() {
    setStep("idle");
    setPassword("");
    setTypedName("");
    setError("");
  }

  async function wipe() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/store/wipe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, storeName: typedName }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Xatolik yuz berdi");
      setStep("form");
      return;
    }
    setPassword("");
    setTypedName("");
    setSummary(`${data.products} ta mahsulot, ${data.sales} ta savdo va ${data.customers} ta mijoz o‘chirildi.`);
    setStep("done");
    router.refresh();
  }

  return (
    <SzCard
      danger
      icon={<ShieldAlert className="ic" size={20} />}
      title="Xavfli hudud: barcha ma’lumotlarni o‘chirish"
      description="Mahsulotlar, kategoriyalar, ombor hujjatlari, savdolar, moliya (kirim-chiqim, qarzlar, nasiya, yetkazib beruvchilar), buyurtmalar va mijozlar butunlay o‘chiriladi. Do‘kon sozlamalari, kirish loginlari, xodimlar hisobi va Telegram bot sozlamalari saqlanadi. Buni qaytarib bo‘lmaydi. Avval ma’lumotlarni eksport qilib oling."
    >
      {step === "idle" && (
        <div>
          <button type="button" className="btn btn-danger-soft" onClick={() => setStep("form")}>
            <Trash2 className="ic" size={16} /> Ma’lumotlarni o‘chirishni boshlash
          </button>
        </div>
      )}

      {step === "form" && (
        <>
          <div className="rfm-grid-2">
            <RfField label="Parolingiz" required>
              <TextInput type="password" value={password} onChange={setPassword} autoComplete="current-password" />
            </RfField>
            <RfField label={`Do‘kon nomini yozing — ${storeName}`} required>
              <TextInput value={typedName} onChange={setTypedName} placeholder={storeName} />
            </RfField>
          </div>
          <ErrorAlert message={error} />
          <div className="sz-actions">
            <button
              type="button"
              className="btn btn-danger"
              disabled={!password || typedName.trim() !== storeName.trim()}
              onClick={() => {
                setError("");
                setStep("confirm");
              }}
            >
              Davom etish
            </button>
            <button type="button" className="btn btn-outline" onClick={reset}>
              Bekor qilish
            </button>
          </div>
        </>
      )}

      {step === "confirm" && (
        <div className="alert alert-danger sz-confirm">
          <p>
            Aniq ishonchingiz komilmi? “{storeName}” do‘konining barcha ma’lumotlari butunlay o‘chiriladi va qayta tiklanmaydi.
          </p>
          <div className="sz-actions">
            <button type="button" className="btn btn-danger" disabled={busy} onClick={wipe}>
              {busy ? <Loader2 className="ic sz-spin" size={16} /> : <Trash2 className="ic" size={16} />}
              Ha, hammasini o‘chirish
            </button>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setStep("form")}>
              Yo‘q, ortga
            </button>
          </div>
        </div>
      )}

      {step === "done" && (
        <>
          <div className="alert alert-success sz-error">{summary}</div>
          <div>
            <button type="button" className="btn btn-outline" onClick={reset}>
              Yopish
            </button>
          </div>
        </>
      )}
    </SzCard>
  );
}
