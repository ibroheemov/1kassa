"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Plus, Printer, Search } from "lucide-react";
import { formatCompact, formatSom } from "@/lib/format";
import { timesText } from "@/lib/units";
import type { Contract, ContractStatus, InstallmentSummary } from "@/lib/installmentPlans";
import type { DueState } from "@/lib/installmentPlan";
import { printContract } from "@/lib/printContract";
import { GroupedInput } from "./GroupedInput";
import { RfDrawer, RfField, RfSegment } from "./RfModal";
import { NewContract, type ContractCustomer } from "./NewContract";
import { readError } from "./xodimlar/shared";
import "./sotuvlar.css";
import "./xodimlar/xodimlar.css";
import "./installments.css";

type Tab = "today" | "overdue" | "active" | "closed";

const TABS: [Tab, string, (c: Contract) => boolean][] = [
  ["active", "Faol", (c) => c.status !== "CLOSED"],
  ["today", "Bugun", (c) => c.status !== "CLOSED" && c.schedule.some((d) => d.state === "TODAY")],
  ["overdue", "Muddati o‘tgan", (c) => c.status === "OVERDUE"],
  ["closed", "Yopilgan", (c) => c.status === "CLOSED"],
];

const STATUS: Record<ContractStatus, [string, string]> = {
  ACTIVE: ["Faol", "badge-info"],
  TODAY: ["Bugun to‘lov", "badge-warning"],
  OVERDUE: ["Muddati o‘tgan", "badge-danger"],
  CLOSED: ["Yopilgan", "badge-success"],
};

const DUE_STATE: Record<DueState, [string, string]> = {
  PAID: ["To‘langan", "badge-success"],
  PARTIAL: ["Qisman", "badge-info"],
  OVERDUE: ["Muddati o‘tgan", "badge-danger"],
  TODAY: ["Bugun", "badge-warning"],
  UPCOMING: ["Kutilmoqda", ""],
};

const shortDate = (date: string) => date.split("-").reverse().join(".");

type Store = { name: string; phone: string | null };

/** Savdo -> Nasiya: the installment contracts, their schedules and payments. */
export function BolibTolashView({
  contracts,
  summary,
  customers,
  canCreate,
  store,
}: {
  canCreate: boolean;
  contracts: Contract[];
  summary: InstallmentSummary;
  customers: ContractCustomer[];
  store: Store;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<Tab>("active");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const filter = TABS.find(([key]) => key === tab)![2];
  const rows = contracts.filter(
    (c) => filter(c) && (!q || `${c.customerName} ${c.customerPhone ?? ""} ${c.number}`.toLowerCase().includes(q)),
  );
  // A contract just made is known by its sale until the refreshed list brings its id.
  const open = contracts.find((c) => c.id === openId || c.saleId === openId) ?? null;

  const cards: [string, number, string][] = [
    ["Jami qoldiq", summary.outstanding, "sv-hero-primary"],
    ["7 kunda kutiladi", summary.dueThisWeek, "sv-hero-secondary"],
    ["Muddati o‘tgan", summary.overdue, "sv-hero-danger"],
    ["Shu oy yig‘ildi", summary.collectedThisMonth, "sv-hero-info"],
  ];

  return (
    <div className="sv-page xd-page">
      <div className="sv-kpis ins-kpis">
        {cards.map(([label, value, tone]) => (
          <div key={label} className={`card kpi sv-kpi sv-hero ${tone}`}>
            <div className="sv-kpi-body">
              <span className="kpi-label">{label}</span>
              <span className="kpi-val">
                {formatCompact(value)}
                <small>UZS</small>
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar ins-tabs">
          <div className="seg" role="tablist" aria-label="Shartnomalar">
            {TABS.map(([key, label, match]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}>
                {label} · {contracts.filter(match).length}
              </button>
            ))}
          </div>
          <label className="control control-soft control-lg sv-search xd-search">
            <Search size={24} strokeWidth={1.6} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mijoz, telefon yoki raqam" aria-label="Qidirish" />
          </label>
          {canCreate && (
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setAdding(true)}>
              <Plus className="ic" size={18} />
              Shartnoma qo‘shish
            </button>
          )}
        </div>

        {rows.length === 0 ? (
          <div className="empty xd-empty">
            <svg className="xd-empty-outline" aria-hidden="true">
              <rect />
            </svg>
            <CalendarClock className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
            <h4>Shartnoma yo‘q</h4>
            <p>“Shartnoma qo‘shish” tugmasi yoki “Yangi sotuv” sahifasidagi “Nasiya” orqali tuziladi.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mijoz</th>
                  <th>Mahsulotlar</th>
                  <th>To‘langan oylar</th>
                  <th>Keyingi to‘lov</th>
                  <th className="r">Qoldiq</th>
                  <th>Holat</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} tabIndex={0} style={{ cursor: "pointer" }} onClick={() => setOpenId(c.id)} onKeyDown={(e) => e.key === "Enter" && setOpenId(c.id)}>
                    <td>
                      <div className="sv-cell">
                        <b>{c.customerName}</b>
                        <span>{c.customerPhone ?? `#${c.number}`}</span>
                      </div>
                    </td>
                    <td>
                      <span className="rf-ellipsis">{c.items.map((i) => i.name).join(", ") || "—"}</span>
                    </td>
                    <td className="mono">
                      {c.schedule.filter((d) => d.state === "PAID").length} / {c.months}
                    </td>
                    <td>
                      {c.next ? (
                        <div className="sv-cell">
                          <b className="mono">{formatSom(c.next.amount - c.next.paid)}</b>
                          <span>{shortDate(c.next.date)}</span>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="r">
                      <b className="mono">{formatSom(c.remaining)}</b>
                    </td>
                    <td>
                      <span className={`badge badge-sm ${STATUS[c.status][1]}`}>{STATUS[c.status][0]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {adding && (
        <NewContract
          customers={customers}
          onClose={() => setAdding(false)}
          onCreated={(saleId) => {
            setAdding(false);
            setTab("active");
            setOpenId(saleId);
            router.refresh();
          }}
        />
      )}

      {open && <ContractDrawer key={open.id} contract={open} store={store} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function ContractDrawer({ contract: c, store, onClose }: { contract: Contract; store: Store; onClose: () => void }) {
  const router = useRouter();
  // What is due now: everything late, or else the next month.
  const suggested = c.overdue > 0 ? c.overdue : c.next ? c.next.amount - c.next.paid : 0;
  const [amount, setAmount] = useState(String(suggested || ""));
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function send(url: string, body?: unknown) {
    setSaving(true);
    setError("");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    setSaving(false);
    if (!res.ok) {
      setError(await readError(res));
      return false;
    }
    router.refresh();
    return true;
  }

  async function pay() {
    if (c.remaining <= 0) return;
    if (!(Number(amount) > 0)) return setError("Summani kiriting");
    if (await send(`/api/credit/${c.id}/pay`, { amount: Number(amount), method })) setAmount("");
  }

  async function cancel() {
    if (!confirmCancel) return setConfirmCancel(true);
    if (await send(`/api/sales/${c.saleId}/cancel`)) onClose();
  }

  return (
    <RfDrawer
      onClose={onClose}
      busy={saving}
      onSubmit={pay}
      title={`${c.customerName} · #${c.number}`}
      width={560}
      footer={
        <>
          <button type="button" className="btn btn-outline btn-lg" onClick={() => printContract(c, store)}>
            <Printer className="ic" size={18} />
            Jadvalni chop etish
          </button>
          {c.remaining > 0 && (
            <button type="submit" className={`btn btn-primary btn-lg${saving ? " is-loading" : ""}`} disabled={saving}>
              To‘lov qabul qilish
            </button>
          )}
        </>
      }
    >
      <dl className="ins-sum">
        <div>
          <dt>Mahsulotlar</dt>
          <dd>{c.items.map((i) => `${i.name} × ${timesText(i.qty, i.unit)}`).join(", ") || "—"}</dd>
        </div>
        <div>
          <dt>Shartnoma summasi</dt>
          <dd className="mono">{formatSom(c.total)}</dd>
        </div>
        <div>
          <dt>Shundan ustama</dt>
          <dd className="mono">{formatSom(c.total - c.baseTotal)}</dd>
        </div>
        <div>
          <dt>Boshlang‘ich to‘lov</dt>
          <dd className="mono">{formatSom(c.downPayment)}</dd>
        </div>
        <div>
          <dt>Oylik to‘lovlardan to‘langan</dt>
          <dd className="mono">{formatSom(c.paid)}</dd>
        </div>
        <div className="is-strong">
          <dt>Qoldiq</dt>
          <dd className="mono">{formatSom(c.remaining)}</dd>
        </div>
      </dl>

      {c.remaining > 0 && (
        <div className="ins-pay">
          <RfField label="To‘lov summasi" help={c.overdue > 0 ? `Muddati o‘tgani: ${formatSom(c.overdue)}` : undefined}>
            <span className="control control-lg">
              <GroupedInput
                value={amount}
                onChange={(value) => {
                  setAmount(value);
                  setError("");
                }}
              />
              <span className="addon">so‘m</span>
            </span>
          </RfField>
          <RfSegment
            value={method}
            onChange={setMethod}
            ariaLabel="To‘lov turi"
            options={[
              ["CASH", "Naqd"],
              ["CARD", "Karta"],
            ]}
          />
        </div>
      )}
      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}

      <h4 className="t-overline">Jadval</h4>
      <ol className="ins-schedule">
        {c.schedule.map((d) => (
          <li key={d.seq}>
            <span>
              {d.seq}. {shortDate(d.date)}
            </span>
            <span className={`badge badge-sm ${DUE_STATE[d.state][1]}`}>{DUE_STATE[d.state][0]}</span>
            <b className="mono">{formatSom(d.amount)}</b>
          </li>
        ))}
      </ol>

      {c.payments.length > 0 && (
        <>
          <h4 className="t-overline">To‘lovlar</h4>
          <ol className="ins-schedule">
            {c.payments.map((p) => (
              <li key={p.id}>
                <span>{shortDate(p.date)}</span>
                <b className="mono">{formatSom(p.amount)}</b>
              </li>
            ))}
          </ol>
        </>
      )}

      <p className="t-caption">
        {shortDate(c.date)} · {c.createdBy} · {c.months} oy
      </p>
      {/* Only before the first monthly payment: the sale is undone and the down payment given back. */}
      {c.paid === 0 && c.saleId && (
        <button type="button" className="btn btn-danger-soft btn-lg ins-cancel" onClick={cancel} disabled={saving}>
          {confirmCancel ? `Ha, bekor qilish (${formatSom(c.downPayment)} qaytariladi)` : "Shartnomani bekor qilish"}
        </button>
      )}
    </RfDrawer>
  );
}
