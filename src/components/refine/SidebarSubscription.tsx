"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowLeft, Check, Clock3, CreditCard, Loader2, TimerOff, X } from "lucide-react";
import { formatSom } from "@/lib/format";
import { MONTHS } from "@/lib/dateRange";
import { RfModal } from "./RfModal";
import { OPEN_SUBSCRIPTION_EVENT } from "./billingLock";
import { CopyButton, mmss, useBillingPayment } from "./PayInvoiceButton";

/** The store's subscription, for the sidebar card and its modal (dates as ISO strings: it crosses to the client). */
export type SidebarSubscriptionData = {
  state: "active" | "grace" | "readOnly";
  paidUntil: string | null;
  readOnlyFrom: string | null;
  /** Sum of the open invoices. */
  amountDue: number;
  branches: number;
  monthly: number;
  monthlyPrice: number;
  extraBranchPrice: number;
  /** At least one card is in the pool, so an invoice can be paid from here. */
  canPay: boolean;
  unpaid: {
    id: string;
    periodStart: string;
    periodEnd: string;
    amount: number;
    branches: number;
  }[];
};

const DAY = 86_400_000;
// The store's calendar day (Tashkent), written with the Uzbek month name: "22 Dekabr 2026".
const dateParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tashkent",
  day: "numeric",
  month: "numeric",
  year: "numeric",
});
function day(iso: string | null) {
  if (!iso) return "";
  const part = Object.fromEntries(dateParts.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${Number(part.day)} ${MONTHS[Number(part.month) - 1]} ${part.year}`;
}

// Status words an owner reads at a glance: paid, not paid yet, or sales stopped.
const STATE = {
  active: { label: "To‘langan", tone: "ok" },
  grace: { label: "To‘lanmagan", tone: "warn" },
  readOnly: { label: "To‘xtatilgan", tone: "err" },
} as const;

/** "10 kundan keyin", or "Bugun" on the day itself. */
const inDays = (days: number) => (days <= 0 ? "Bugun" : `${days} kundan keyin`);

function cardLine(data: SidebarSubscriptionData) {
  if (data.state === "active") return `Keyingi to‘lov: ${day(data.paidUntil)}`;
  if (data.state === "grace") return `Sotuv to‘xtaydi: ${day(data.readOnlyFrom)}`;
  return "Sotuv to‘xtatilgan, to‘lov kutilmoqda";
}

type Period = { from: string | null; to: string | null };

/**
 * Sidebar footer card: subscription state at a glance; opens the subscription modal. It also owns the payment, so a
 * payment keeps going when the modal is closed (the shell, and with it this card, stays mounted across /admin pages):
 * a floating card then shows it until it is paid, runs out, or is cancelled.
 */
export function SidebarSubscription({
  data,
}: {
  data: SidebarSubscriptionData;
}) {
  // The modal and the floating card are rendered into the shell root, outside the sidebar: the sticky sidebar is its
  // own stacking context (page content would paint over them) and its pale text colour would leak into them.
  const [host, setHost] = useState<Element | null>(null);
  const [open, setOpen] = useState(false);
  const pay = useBillingPayment(data.unpaid[0]?.id);
  // The period being paid, frozen when "To'lash" is pressed: after the payment the page refreshes and the paid
  // invoice is gone from `data`, so later screens must not recompute it.
  const [payingPeriod, setPayingPeriod] = useState<Period | null>(null);
  const paymentOpen = pay.state === "waiting" || pay.state === "paid" || pay.state === "expired";

  // The banner and the Kassa's read-only strip open this modal too.
  useEffect(() => {
    function onOpen() {
      setHost(document.querySelector(".rf-root"));
      setOpen(true);
    }
    window.addEventListener(OPEN_SUBSCRIPTION_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SUBSCRIPTION_EVENT, onOpen);
  }, []);
  const { label, tone } = STATE[data.state];
  const line = cardLine(data);

  return (
    <>
      <button
        type="button"
        className={`hide-c rf-sub rf-sub-${tone}`}
        onClick={(event) => {
          setHost(event.currentTarget.closest(".rf-root"));
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label={`Obuna: ${label}. ${line}. Batafsil`}
      >
        <span className="rf-sub-top">
          <CreditCard className="ic" size={16} aria-hidden="true" />
          <b>Obuna</b>
          <span className="rf-sub-badge">{label}</span>
        </span>
        <span className="rf-sub-line">{line}</span>
        {data.amountDue > 0 && (
          <span className="rf-sub-pay">
            To‘lash · {formatSom(data.amountDue)}
          </span>
        )}
      </button>
      {host &&
        open &&
        createPortal(
          <SubscriptionModal
            open
            // Closing only hides the modal: a payment in progress keeps waiting, in the floating card.
            onClose={() => setOpen(false)}
            // "Tayyor" after a payment: done with it.
            onDone={() => {
              setOpen(false);
              void pay.close();
            }}
            data={data}
            pay={pay}
            payingPeriod={payingPeriod}
            onStartPayment={setPayingPeriod}
          />,
          host,
        )}
      {host &&
        !open &&
        paymentOpen &&
        createPortal(
          <PaymentFloat
            pay={pay}
            period={payingPeriod}
            onOpen={() => setOpen(true)}
            onClose={() => void pay.close()}
          />,
          host,
        )}
    </>
  );
}

/**
 * The payment while the modal is closed, floating at the bottom-right of every /admin page: waiting (amount and time
 * left, with cancel), paid, or time ran out. Clicking it reopens the modal on the payment screen.
 */
function PaymentFloat({
  pay,
  period,
  onOpen,
  onClose,
}: {
  pay: ReturnType<typeof useBillingPayment>;
  period: Period | null;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { state, session, secondsLeft } = pay;
  const urgent = state === "waiting" && secondsLeft <= 60;
  const tone = state === "paid" ? "ok" : state === "expired" ? "warn" : urgent ? "urgent" : "wait";

  return (
    <div className={`rf-float is-${tone}`} role="status" aria-live="polite">
      <button type="button" className="rf-float-main" onClick={onOpen}>
        <span className="rf-float-ic" aria-hidden="true">
          {state === "paid" ? (
            <Check size={18} strokeWidth={3} />
          ) : state === "expired" ? (
            <TimerOff size={18} />
          ) : (
            <i />
          )}
        </span>
        <span className="rf-float-text">
          {state === "paid" ? (
            <>
              <b>To‘lov qabul qilindi</b>
              <small>Keyingi to‘lov: {day(period?.to ?? null)}</small>
            </>
          ) : state === "expired" ? (
            <>
              <b>Vaqt tugadi</b>
              <small>Ochib, qayta boshlang</small>
            </>
          ) : (
            <>
              <b>To‘lov kutilmoqda</b>
              <small>
                {session ? formatSom(session.amount) : ""} · <span className="rf-float-time">{mmss(secondsLeft)}</span> qoldi
              </small>
            </>
          )}
        </span>
      </button>
      {state === "waiting" ? (
        <button type="button" className="rf-float-cancel" onClick={onClose}>
          Bekor qilish
        </button>
      ) : (
        <button type="button" className="rf-float-x" onClick={onClose} aria-label="Yopish">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

/** Same calendar day one month later (the period an early payment buys). */
function plusMonth(iso: string | null) {
  if (!iso) return null;
  const date = new Date(iso);
  date.setMonth(date.getMonth() + 1);
  return date.toISOString();
}

/**
 * Subscription details as a calm, single-column bill: the next payment date is the one focal point, the price reads
 * like a receipt, and the single action sits in the footer bar. "To'lash" slides to a payment screen that leads with
 * what matters for a card transfer: the period paid for, the exact amount, and the time limit.
 */
function SubscriptionModal({
  open,
  onClose,
  onDone,
  data,
  pay,
  payingPeriod,
  onStartPayment,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  data: SidebarSubscriptionData;
  pay: ReturnType<typeof useBillingPayment>;
  payingPeriod: Period | null;
  onStartPayment: (period: Period) => void;
}) {
  const { label, tone } = STATE[data.state];
  // The modal mounts on open, so "now" is the moment it was opened.
  const [openedAt] = useState(() => Date.now());
  const due = data.unpaid[0];
  // Once the payment screen has been opened, coming back to the summary slides in from the left.
  const [visitedPayment, setVisitedPayment] = useState(false);
  const onPayment = pay.state !== "idle" && pay.state !== "loading";

  const daysLeft = data.paidUntil
    ? Math.max(0, Math.ceil((new Date(data.paidUntil).getTime() - openedAt) / DAY))
    : 0;
  const daysToStop = data.readOnlyFrom
    ? Math.max(0, Math.ceil((new Date(data.readOnlyFrom).getTime() - openedAt) / DAY))
    : 0;
  const extra = Math.max(0, data.branches - 1);
  const canPayEarly = data.state === "active" && !due && data.canPay;
  // Share of a month still paid for; amber when 5 days or fewer are left.
  const meterPct = Math.min(100, Math.round((daysLeft / 30) * 100));
  const meterTone = daysLeft <= 5 ? "warn" : "ok";
  // The period this payment covers: the open invoice, or the month after the paid one.
  const period = due
    ? { from: due.periodStart, to: due.periodEnd }
    : { from: data.paidUntil, to: plusMonth(data.paidUntil) };

  const hero =
    data.state === "active"
      ? { eyebrow: "Keyingi to‘lov sanasi", big: day(data.paidUntil), meta: inDays(daysLeft) }
      : data.state === "grace"
        ? {
            eyebrow: "Sotuv to‘xtaydigan sana",
            big: day(data.readOnlyFrom),
            meta: `${inDays(daysToStop)} · shu kungacha to‘lov qiling`,
          }
        : {
            eyebrow: "Sotuv to‘xtatilgan",
            big: "To‘lov kutilmoqda",
            meta: "To‘lov kelishi bilan sotuv yana ishlaydi",
          };

  const action =
    !onPayment && (due || canPayEarly) ? (
      <div className="rf-subm-act">
        <div className="rf-subm-due">
          <span>{due ? "To‘lanishi kerak" : "Keyingi oyni oldindan to‘lash"}</span>
          <b>{formatSom(due ? due.amount : data.monthly)}</b>
          <small>
            {due
              ? `${day(due.periodStart)} – ${day(due.periodEnd)}${data.unpaid.length > 1 ? ` · yana ${data.unpaid.length - 1} ta` : ""}`
              : "Qolgan kunlar yo‘qolmaydi"}
          </small>
        </div>
        {data.canPay ? (
          <div className="rf-subm-pay">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setVisitedPayment(true);
                onStartPayment(period);
                void pay.start();
              }}
              disabled={pay.state === "loading"}
            >
              {pay.state === "loading" && <Loader2 className="ic rf-subm-spin" size={18} />}
              {due ? "To‘lash" : "Oldindan to‘lash"}
            </button>
            {pay.error && <span className="rf-subm-error">{pay.error}</span>}
          </div>
        ) : (
          <p className="rf-subm-note">To‘lov uchun Savdo bilan bog‘laning.</p>
        )}
      </div>
    ) : undefined;

  return (
    <RfModal
      open={open}
      onClose={onClose}
      title={
        onPayment ? (
          // Payment: "← To'lov"; the way back lives in the header, the subscription status steps aside.
          <span className="rf-subm-title">
            {pay.state !== "paid" && (
              <button type="button" className="rf-pay-back" onClick={() => void pay.close()} aria-label="To‘lovni bekor qilib orqaga qaytish">
                <ArrowLeft className="ic" size={20} />
              </button>
            )}
            To‘lov
          </span>
        ) : (
          <span className="rf-subm-title">
            Obuna <span className={`rf-subm-pill is-${tone}`}>{label}</span>
          </span>
        )
      }
      width={480}
      className="rf-subm-modal"
      footer={
        onPayment ? (
          pay.state === "waiting" ? (
            <div className="rf-pay-wait" role="status" aria-live="polite">
              <span className="rf-pay-wait-ic" aria-hidden="true">
                <i />
              </span>
              <span className="rf-pay-wait-text">
                <b>To‘lov kutilmoqda</b>
                <small>Oynani yopsangiz ham kutishda davom etadi</small>
              </span>
              <button type="button" className="rf-pay-cancel" onClick={() => void pay.close()}>
                Bekor qilish
              </button>
            </div>
          ) : undefined
        ) : (
          action
        )
      }
    >
      {onPayment ? (
        <PaymentView pay={pay} period={payingPeriod ?? period} onDone={onDone} />
      ) : (
        <div className={`rf-subm${visitedPayment ? " rf-view is-back" : ""}`}>
          {/* When: the label and how soon on one line, then the date; the meter closes the section */}
          <div className="rf-subm-hero">
            <div className="rf-subm-hero-top">
              <span className="rf-subm-eyebrow">{hero.eyebrow}</span>
              {data.state === "active" && (
                <span className={`rf-subm-soon is-${meterTone}`}>{hero.meta}</span>
              )}
            </div>
            <b className="rf-subm-date">{hero.big}</b>
            {data.state === "active" ? (
              <div className={`rf-subm-meter is-${meterTone}`} aria-hidden="true">
                <i style={{ width: `${meterPct}%` }} />
              </div>
            ) : (
              <span className="rf-subm-meta">{hero.meta}</span>
            )}
          </div>

          {/* How much: line items, and a total only when there is something to add up */}
          <div className={`rf-subm-bill${extra > 0 ? " has-total" : ""}`}>
            <span className="rf-subm-eyebrow">Oylik to‘lov</span>
            <dl>
              <div className="rf-subm-row">
                <dt>
                  Asosiy do‘kon <small>1 filial</small>
                </dt>
                <dd>{formatSom(data.monthlyPrice)}</dd>
              </div>
              {extra > 0 && (
                <div className="rf-subm-row">
                  <dt>
                    Qo‘shimcha filial <small>{extra} × {formatSom(data.extraBranchPrice)}</small>
                  </dt>
                  <dd>{formatSom(extra * data.extraBranchPrice)}</dd>
                </div>
              )}
              {extra > 0 && (
                <div className="rf-subm-row is-total">
                  <dt>Jami, har oy</dt>
                  <dd>{formatSom(data.monthly)}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </RfModal>
  );
}

/**
 * The card transfer. One focal panel holds what decides acceptance (what it pays for, the exact amount, the time
 * left), the rule sits right under it in one quiet line, and the card to send to is a plain section below.
 * The way back and the waiting line live in the header and footer.
 */
function PaymentView({
  pay,
  period,
  onDone,
}: {
  pay: ReturnType<typeof useBillingPayment>;
  period: { from: string | null; to: string | null };
  onDone: () => void;
}) {
  const { state, session, secondsLeft, totalSeconds } = pay;

  if (state === "paid") {
    // Success, in sequence: the ring draws, the check draws, a small burst, then the text rises in.
    return (
      <div className="rf-pay rf-pay-result rf-done" role="status" aria-live="polite">
        <div className="rf-done-mark" aria-hidden="true">
          <span className="rf-done-burst">
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} style={{ "--a": `${i * 36}deg` } as CSSProperties} />
            ))}
          </span>
          <svg viewBox="0 0 96 96">
            <circle className="rf-done-ring" cx="48" cy="48" r="44" />
            <path className="rf-done-check" d="M29 50l13 13 26-27" />
          </svg>
        </div>
        <b className="rf-done-up">To‘lov qabul qilindi</b>
        <p className="rf-done-up">Rahmat! Obuna uzaytirildi.</p>
        <div className="rf-done-until rf-done-up">
          <span className="rf-subm-eyebrow">Keyingi to‘lov sanasi</span>
          <b>{day(period.to)}</b>
        </div>
        <button type="button" className="btn btn-primary rf-pay-again rf-done-up" onClick={onDone}>
          Tayyor
        </button>
      </div>
    );
  }

  if (state === "expired") {
    return (
      <div className="rf-pay rf-view rf-pay-result">
        <span className="rf-pay-result-ic is-warn">
          <TimerOff size={32} strokeWidth={2} />
        </span>
        <b>Vaqt tugadi</b>
        <p>
          Agar pulni o‘tkazgan bo‘lsangiz, xavotir olmang: to‘lov baribir tekshiriladi va bir necha daqiqada hisobga
          olinadi. Hali o‘tkazmagan bo‘lsangiz, qayta boshlang.
        </p>
        <button type="button" className="btn btn-primary rf-pay-again" onClick={() => void pay.start()}>
          Qayta boshlash
        </button>
      </div>
    );
  }

  if (!session) return null;
  const timePct = totalSeconds ? Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100)) : 0;
  const urgent = secondsLeft <= 60;

  return (
    <div className="rf-pay rf-view">
      <div className={`rf-pay-lead${urgent ? " is-urgent" : ""}`}>
        <span className="rf-pay-lead-label">
          {day(period.from)} – {day(period.to)} uchun
        </span>
        <div className="rf-pay-amount">
          <b>{formatSom(session.amount)}</b>
          <CopyButton text={String(session.amount)} className="rf-pay-copy is-light" />
        </div>
        <div className="rf-pay-timer">
          <Clock3 size={18} aria-hidden="true" />
          <span>
            <b>{mmss(secondsLeft)}</b> qoldi
          </span>
          <div className="rf-pay-timer-bar" aria-hidden="true">
            <i style={{ width: `${timePct}%` }} />
          </div>
        </div>
      </div>
      <p className="rf-pay-rule">
        <AlertTriangle size={16} aria-hidden="true" />
        Aynan shu summani vaqt tugashidan oldin o‘tkazing, aks holda to‘lov qabul qilinmaydi.
      </p>

      <div className="rf-pay-card">
        <span className="rf-subm-eyebrow">Shu kartaga o‘tkazing</span>
        <div className="rf-pay-card-row">
          <b>{session.card.number}</b>
          <CopyButton text={session.card.number} className="rf-pay-copy" />
        </div>
        <small>{session.card.holderName}</small>
      </div>
    </div>
  );
}
