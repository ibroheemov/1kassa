"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Check,
  ChevronDown,
  CircleDollarSign,
  HandCoins,
  Loader2,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import { formatCompact, formatSom } from "@/lib/format";
import { todayYmd, type DebtRow, type DebtStatus } from "@/lib/debtBook";
import { sameRange, type DateRange } from "@/lib/dateRange";
import { DateRangePicker } from "./DateRangePicker";
import { RfField, RfSegment } from "./RfModal";
import { Hero } from "./xodimlar/shared";
import "./sotuvlar.css";
import "./xodimlar/xodimlar.css";
import "./installments.css";
import "./qarz-daftari.css";

type Filter = "all" | "open" | "overdue" | "paid" | "canceled";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "open", label: "Faol" },
  { key: "overdue", label: "Muddati o‘tgan" },
  { key: "paid", label: "Yopilgan" },
  { key: "canceled", label: "Bekor qilingan" },
  { key: "all", label: "Hammasi" },
];

const STATUS_LABEL: Record<DebtStatus, string> = {
  PENDING: "Kutilmoqda",
  OVERDUE: "Muddati o‘tgan",
  PAID: "To‘langan",
  CANCELED: "Bekor qilingan",
};

const STATUS_BADGE: Record<DebtStatus, string> = {
  PENDING: "badge-info",
  OVERDUE: "badge-danger",
  PAID: "badge-success",
  CANCELED: "badge-outline",
};

function matchesFilter(row: DebtRow, filter: Filter) {
  switch (filter) {
    case "open":
      return row.status === "PENDING" || row.status === "OVERDUE";
    case "overdue":
      return row.status === "OVERDUE";
    case "paid":
      return row.status === "PAID";
    case "canceled":
      return row.status === "CANCELED";
    default:
      return true;
  }
}

const digits = (value: string) => value.replace(/\D/g, "");

function matchesQuery(row: DebtRow, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (row.debtorName.toLowerCase().includes(q) || row.item.toLowerCase().includes(q)) return true;
  if (row.receipt?.toLowerCase().includes(q.replace(/^#/, ""))) return true;
  const raw = row.phone?.toLowerCase() ?? "";
  if (raw.includes(q)) return true;
  const qDigits = digits(q);
  return qDigits.length > 0 && digits(raw).includes(qDigits);
}

type Modal =
  | { kind: "create" }
  | { kind: "edit"; id: string }
  | { kind: "pay"; id: string }
  | { kind: "cancel"; id: string }
  | null;

export function QarzDaftariView({ rows }: { rows: DebtRow[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  // Null is "Barcha vaqt": it follows the book as debts are added, from the first one to today.
  const [chosenRange, setChosenRange] = useState<DateRange | null>(null);

  const today = todayYmd();
  const allTime = useMemo<DateRange>(
    () => ({ from: rows.reduce((first, r) => (r.createdDate < first ? r.createdDate : first), today), to: today }),
    [rows, today],
  );
  const range = chosenRange ?? allTime;

  // Debts given in the chosen period: the cards, the tabs and the list all count only these.
  const periodRows = useMemo(
    () => rows.filter((r) => r.createdDate >= range.from && r.createdDate <= range.to),
    [rows, range.from, range.to],
  );

  const stats = useMemo(() => {
    const counted = periodRows.filter((r) => r.status !== "CANCELED");
    const open = counted.filter((r) => r.status === "PENDING" || r.status === "OVERDUE");
    const late = open.filter((r) => r.status === "OVERDUE");
    return {
      remaining: open.reduce((sum, r) => sum + r.remaining, 0),
      overdue: late.reduce((sum, r) => sum + r.remaining, 0),
      late: late.length,
      total: counted.reduce((sum, r) => sum + r.totalAmount, 0),
      // Money received in the period, whichever debt it paid off.
      collected: rows
        .flatMap((r) => r.payments)
        .reduce((sum, p) => sum + (p.date >= range.from && p.date <= range.to ? p.amount : 0), 0),
    };
  }, [rows, periodRows, range.from, range.to]);

  const visible = useMemo(() => periodRows.filter((r) => matchesFilter(r, filter) && matchesQuery(r, query)), [periodRows, filter, query]);

  const selected = rows.find((r) => r.id === selectedId) ?? null;
  const modalRow = modal && modal.kind !== "create" ? (rows.find((r) => r.id === modal.id) ?? null) : null;

  // Escape closes the top-most layer: the dialog first, then the drawer.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (modal) setModal(null);
      else if (selectedId) setSelectedId(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [modal, selectedId]);

  function refreshAnd(after?: () => void) {
    router.refresh();
    after?.();
  }

  return (
    <div className="sv-page xd-page">
      <div className="sv-kpis ins-kpis">
        <Hero tone="primary" label="Hali to‘lanmagan" value={formatCompact(stats.remaining)} unit="UZS" />
        <Hero tone="secondary" label="Qarzga berilgan" value={formatCompact(stats.total)} unit="UZS" />
        <Hero tone="info" label="To‘langan" value={formatCompact(stats.collected)} unit="UZS" />
        <Hero tone="danger" label="Muddati o‘tgan" value={formatCompact(stats.overdue)} unit="UZS" foot={stats.late ? `${stats.late} ta qarz` : undefined} />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar ins-tabs">
          <label className="control control-soft control-lg sv-search xd-search">
            <Search size={24} strokeWidth={1.6} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ism, telefon yoki mahsulot" aria-label="Qarzlarni qidirish" />
          </label>
          <div className="control control-soft control-lg rfm-select qd-filter">
            <select aria-label="Holat bo‘yicha" value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
              {FILTERS.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label} · {periodRows.filter((r) => matchesFilter(r, key)).length}
                </option>
              ))}
            </select>
            <ChevronDown className="ic" size={16} />
          </div>
          <DateRangePicker
            value={range}
            allTime={allTime}
            onChange={(next) => setChosenRange(sameRange(next, allTime) ? null : next)}
          />
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setModal({ kind: "create" })}>
            <Plus className="ic" size={18} />
            Qarz qo‘shish
          </button>
        </div>

        {visible.length === 0 ? (
          <div className="empty xd-empty">
            <svg className="xd-empty-outline" aria-hidden="true">
              <rect />
            </svg>
            <HandCoins className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
            <h4>{rows.length === 0 ? "Hali qarz yo‘q" : "Qarz topilmadi"}</h4>
            <p>
              {rows.length === 0
                ? "“Qarz qo‘shish” tugmasi yoki “Yangi sotuv” sahifasidagi “Qarzga” orqali yoziladi."
                : periodRows.length === 0
                  ? "Bu davrda qarz berilmagan. Boshqa davrni tanlang."
                  : "Boshqa bo‘limni tanlang yoki qidiruvni o‘zgartiring."}
            </p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mijoz</th>
                  <th>Nima olingan</th>
                  <th>Muddat</th>
                  <th className="r">To‘langan</th>
                  <th className="r">Qoldiq</th>
                  <th>Holat</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} tabIndex={0} style={{ cursor: "pointer" }} onClick={() => setSelectedId(r.id)} onKeyDown={(e) => e.key === "Enter" && setSelectedId(r.id)}>
                    <td>
                      <div className="sv-cell">
                        <b>{r.debtorName}</b>
                        <span>{r.phone ?? "Telefon yo‘q"}</span>
                      </div>
                    </td>
                    <td>
                      <div className="sv-cell">
                        <span className="rf-ellipsis">{r.item}</span>
                        {r.receipt && <span>Savdo #{r.receipt}</span>}
                      </div>
                    </td>
                    <td className="mono">{r.dueDate.split("-").reverse().join(".")}</td>
                    <td className="r mono">{formatSom(r.paidAmount)}</td>
                    <td className="r">
                      <b className="mono">{formatSom(r.remaining)}</b>
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <DebtDrawer
          row={selected}
          onClose={() => setSelectedId(null)}
          onPay={() => setModal({ kind: "pay", id: selected.id })}
          onEdit={() => setModal({ kind: "edit", id: selected.id })}
          onCancel={() => setModal({ kind: "cancel", id: selected.id })}
        />
      )}

      {modal?.kind === "create" && (
        <DebtFormModal
          onClose={() => setModal(null)}
          onSaved={() => refreshAnd(() => setModal(null))}
        />
      )}
      {modal?.kind === "edit" && modalRow && (
        <DebtFormModal
          row={modalRow}
          onClose={() => setModal(null)}
          onSaved={() => refreshAnd(() => setModal(null))}
        />
      )}
      {modal?.kind === "pay" && modalRow && (
        <PayModal row={modalRow} onClose={() => setModal(null)} onSaved={() => refreshAnd(() => setModal(null))} />
      )}
      {modal?.kind === "cancel" && modalRow && (
        <CancelModal
          row={modalRow}
          onClose={() => setModal(null)}
          onDone={() => refreshAnd(() => setModal(null))}
        />
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: DebtStatus }) {
  return (
    <span className={`badge badge-sm ${STATUS_BADGE[status]}`}>
      <span className="bd" />
      {STATUS_LABEL[status]}
    </span>
  );
}

function DebtDrawer({
  row,
  onClose,
  onPay,
  onEdit,
  onCancel,
}: {
  row: DebtRow;
  onClose: () => void;
  onPay: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const overdue = row.status === "OVERDUE";
  const open = row.status === "PENDING" || row.status === "OVERDUE";
  const progress = row.totalAmount > 0 ? Math.min(100, Math.round((row.paidAmount / row.totalAmount) * 100)) : 0;
  const canceled = row.status === "CANCELED";

  return (
    <div className="qd-overlay" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Qarz yozuvi"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-h">
          <div className="qd-drawer-title">
            <b>{row.debtorName}</b>
            {row.phone && <span className="t-caption">{row.phone}</span>}
          </div>
          <StatusBadge status={row.status} />
          <button type="button" className="x-btn" onClick={onClose} aria-label="Yopish">
            <X className="ic" size={18} />
          </button>
        </div>

        <div className="drawer-b">
          <div className="panel qd-balance">
            <span className="t-overline" style={{ color: "var(--primary-text)" }}>
              Qoldiq summa
            </span>
            <b className="mono qd-balance-val">{formatSom(row.remaining)}</b>
            <div className="prog">
              <i className="success" style={{ width: `${progress}%` }} />
            </div>
            <div className="qd-balance-foot">
              <span>Jami {formatSom(row.totalAmount)}</span>
              <span>To‘langan {formatSom(row.paidAmount)}</span>
            </div>
          </div>

          <section className="qd-section">
            <h4 className="t-overline">{row.receipt ? `Savdodan · chek #${row.receipt}` : "Kelishuv"}</h4>
            <div className="panel qd-deal">
              <b>{row.item}</b>
              <span className={`qd-deal-date${overdue ? " is-danger" : ""}`}>
                <CalendarDays className="ic" size={16} />
                {overdue ? `Muddati o‘tgan · ${row.dueDate}` : `Muddat: ${row.dueDate}`}
              </span>
              {row.note && <p className="qd-deal-note">{row.note}</p>}
            </div>
          </section>

          {open && (
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={onPay}>
              <CircleDollarSign className="ic" size={18} />
              To‘lov qayd etish
            </button>
          )}

          <section className="qd-section">
            <div className="qd-section-h">
              <h4 className="t-overline">To‘lovlar tarixi</h4>
              <span className="t-caption">{row.payments.length} ta</span>
            </div>
            {row.payments.length === 0 ? (
              <div className="panel qd-empty-pay">Hali to‘lov qayd etilmagan</div>
            ) : (
              <ul className="qd-pay-list">
                {[...row.payments].reverse().map((payment) => (
                  <li key={payment.id} className="panel qd-pay">
                    <div>
                      <b className="mono qd-pay-amt">+ {formatSom(payment.amount)}</b>
                      <span className="t-caption">
                        {payment.date} · {payment.note ?? "Naqd"}
                      </span>
                    </div>
                    <Check className="ic qd-pay-check" size={18} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {!canceled && (
          <div className="drawer-f qd-drawer-f">
            <button type="button" className="btn btn-outline" onClick={onEdit}>
              <Pencil className="ic" size={16} />
              Tahrirlash
            </button>
            {/* A sale's debt is canceled with its sale, on the Sotuvlar page. */}
            {!row.receipt && (
              <button type="button" className="btn btn-danger-soft" onClick={onCancel}>
                <X className="ic" size={16} />
                Bekor qilish
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

function ModalFrame({
  title,
  onClose,
  onSubmit,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="qd-overlay qd-overlay-modal" onClick={onClose}>
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="modal-h">
          <h3>{title}</h3>
          <button type="button" className="x-btn" onClick={onClose} aria-label="Yopish">
            <X className="ic" size={18} />
          </button>
        </div>
        <div className="modal-b">{children}</div>
        <div className="modal-f">{footer}</div>
      </form>
    </div>
  );
}

async function send(url: string, method: string, body?: unknown): Promise<string | null> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data.error ?? "Xatolik yuz berdi";
}

function DebtFormModal({ row, onClose, onSaved }: { row?: DebtRow; onClose: () => void; onSaved: () => void }) {
  const [debtorName, setDebtorName] = useState(row?.debtorName ?? "");
  const [phone, setPhone] = useState(row?.phone ?? "");
  const [item, setItem] = useState(row?.item ?? "");
  const [totalAmount, setTotalAmount] = useState(row ? String(row.totalAmount) : "");
  const [dueDate, setDueDate] = useState(row?.dueDate ?? "");
  const [note, setNote] = useState(row?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    const failure = await send(row ? `/api/debt-book/${row.id}` : "/api/debt-book", row ? "PATCH" : "POST", {
      debtorName,
      phone,
      item,
      totalAmount: Number(totalAmount),
      dueDate,
      note,
    });
    setSaving(false);
    if (failure) {
      setError(failure);
      return;
    }
    onSaved();
  }

  return (
    <ModalFrame
      title={row ? "Qarz yozuvini tahrirlash" : "Yangi qarz yozuvi"}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <Loader2 className="ic" size={16} />}
            Saqlash
          </button>
        </>
      }
    >
      {row?.receipt && (
        <p className="qd-pay-hint">Bu qarz savdodan (chek #{row.receipt}). Faqat muddat va izohni o‘zgartirish mumkin.</p>
      )}
      <div className="qd-form-grid">
        <label className="field">
          <span className="label">
            Qarzdor ismi <span className="req">*</span>
          </span>
          <span className="control">
            <input
              autoFocus={!row?.receipt}
              required
              disabled={Boolean(row?.receipt)}
              value={debtorName}
              onChange={(event) => setDebtorName(event.target.value)}
              placeholder="Masalan, Dilshod Karimov"
            />
          </span>
        </label>
        <label className="field">
          <span className="label">Telefon</span>
          <span className="control">
            <input value={phone} disabled={Boolean(row?.receipt)} onChange={(event) => setPhone(event.target.value)} placeholder="+998 90 000 00 00" />
          </span>
        </label>
      </div>
      <label className="field">
        <span className="label">
          Nima olingan? <span className="req">*</span>
        </span>
        <span className="control">
          <input required value={item} disabled={Boolean(row?.receipt)} onChange={(event) => setItem(event.target.value)} placeholder="Mahsulot yoki xizmat" />
        </span>
      </label>
      <div className="qd-form-grid">
        <label className="field">
          <span className="label">
            Jami summa <span className="req">*</span>
          </span>
          <span className="control">
            <input
              required
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              disabled={Boolean(row?.receipt)}
              value={totalAmount}
              onChange={(event) => setTotalAmount(event.target.value)}
              placeholder="0"
            />
          </span>
        </label>
        <label className="field">
          <span className="label">
            Qaytarish muddati <span className="req">*</span>
          </span>
          <span className="control">
            <input required type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </span>
        </label>
      </div>
      <label className="field">
        <span className="label">Izoh</span>
        <span className="control qd-textarea">
          <textarea
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Qo‘shimcha kelishuv yoki eslatma"
          />
        </span>
      </label>
      {error && (
        <p className="qd-form-error" role="alert">
          {error}
        </p>
      )}
    </ModalFrame>
  );
}

function PayModal({ row, onClose, onSaved }: { row: DebtRow; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => todayYmd());
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    const failure = await send(`/api/debt-book/${row.id}/pay`, "POST", { amount: Number(amount), method, date, note });
    setSaving(false);
    if (failure) {
      setError(failure);
      return;
    }
    onSaved();
  }

  return (
    <ModalFrame
      title="To‘lov qayd etish"
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <Loader2 className="ic" size={16} />}
            Saqlash
          </button>
        </>
      }
    >
      <p className="qd-pay-hint">
        {row.debtorName} · qoldiq <b className="mono">{formatSom(row.remaining)}</b>
      </p>
      <label className="field">
        <span className="label">
          To‘lov summasi <span className="req">*</span>
        </span>
        <span className="control">
          <input
            autoFocus
            required
            type="number"
            min={1}
            max={row.remaining}
            step={1}
            inputMode="numeric"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0"
          />
        </span>
        <button type="button" className="btn btn-link btn-sm qd-fill" onClick={() => setAmount(String(row.remaining))}>
          Qoldiqni to‘liq to‘lash
        </button>
      </label>
      <RfField label="To‘lov turi" group>
        <RfSegment
          value={method}
          onChange={setMethod}
          ariaLabel="To‘lov turi"
          options={[
            ["CASH", "Naqd"],
            ["CARD", "Karta"],
          ]}
        />
      </RfField>
      <div className="qd-form-grid">
        <label className="field">
          <span className="label">To‘lov sanasi</span>
          <span className="control">
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </span>
        </label>
        <label className="field">
          <span className="label">Izoh</span>
          <span className="control">
            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Masalan: naqd" />
          </span>
        </label>
      </div>
      {error && (
        <p className="qd-form-error" role="alert">
          {error}
        </p>
      )}
    </ModalFrame>
  );
}

function CancelModal({ row, onClose, onDone }: { row: DebtRow; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    const failure = await send(`/api/debt-book/${row.id}/cancel`, "POST");
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    onDone();
  }

  return (
    <ModalFrame
      title="Qarz yozuvini bekor qilasizmi?"
      onClose={onClose}
      onSubmit={confirm}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Yo‘q
          </button>
          <button type="submit" className="btn btn-danger" disabled={busy}>
            {busy && <Loader2 className="ic" size={16} />}
            Ha, bekor qilish
          </button>
        </>
      }
    >
      <p className="qd-pay-hint">
        <b>{row.debtorName}</b> · {row.item}. Yozuv “Bekor qilingan” bo‘limiga o‘tadi va jami hisobga kirmaydi.
      </p>
      {error && (
        <p className="qd-form-error" role="alert">
          {error}
        </p>
      )}
    </ModalFrame>
  );
}
