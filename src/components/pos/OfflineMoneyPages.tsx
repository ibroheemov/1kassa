"use client";

import { useMemo, useState, type ReactNode } from "react";
import { BookOpen, CalendarClock, ChevronDown, Receipt } from "lucide-react";
import { dueDateFromYmd, todayYmd, ymd } from "@/lib/debtBook";
import { timesText } from "@/lib/units";
import type { DeviceCopy } from "@/lib/deviceCopy";
import { DAYS_KEPT, ROWS_KEPT, type OpenedRecords, type SavedContract, type SavedDebt, type SavedPayment, type SavedSale } from "@/lib/deviceRecords";
import { formatNumber, formatSom } from "@/lib/format";
import { scheduleRows, type DueState } from "@/lib/installmentPlan";
import { receiptNumber, resolveMethodLabel } from "@/lib/receipt";
import { useTill } from "@/lib/till";
import { useKpiToggle } from "../refine/xodimlar/shared";
import { Call, Empty, Lead, Missing, moment, More, Page, STEP } from "./OfflinePages";
import { lineTotal } from "@/lib/qty";

// Nasiya, Qarz daftari and Sotuvlar from the till's own copy, for looking only. Today's date decides what is late.

export const day = (date: string) => date.split("-").reverse().join(".");
const digitsOf = (text: string | null) => text?.replace(/\D/g, "") ?? "";

/** Whether a search finds any of the texts, or the phone by its digits. */
export function finds(query: string, texts: (string | null)[], phone: string | null = null) {
  const typed = query.trim().toLowerCase().replace(/^#/, "");
  const digits = digitsOf(typed);
  return !typed || texts.some((text) => text?.toLowerCase().includes(typed)) || (digits.length > 1 && digitsOf(phone).includes(digits));
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** A row that opens to show more. */
export function Row({ main, side, children }: { main: ReactNode; side: ReactNode; children: ReactNode }) {
  return (
    <li>
      <details>
        <summary>
          <span className="op-main">{main}</span>
          <span className="op-side">{side}</span>
          <ChevronDown className="op-chev" size={20} aria-hidden="true" />
        </summary>
        <div className="op-more-in">{children}</div>
      </details>
    </li>
  );
}

function Payments({ payments }: { payments: SavedPayment[] }) {
  if (!payments.length) return null;
  return (
    <>
      <h3>To‘lovlar</h3>
      <ul className="op-lines">
        {payments.map((p, i) => (
          <li key={i}>
            <span>{day(p.date)}</span>
            <b className="mono">{formatSom(p.amount)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

const DUE_STATE: Record<DueState, [label: string, tone: string]> = {
  PAID: ["To‘langan", " is-success"],
  PARTIAL: ["Qisman", ""],
  OVERDUE: ["Muddati o‘tgan", " is-danger"],
  TODAY: ["Bugun", " is-warning"],
  UPCOMING: ["Kutilmoqda", ""],
};

type ContractTab = "active" | "today" | "late" | "closed";

/** What a contract comes to on a given day. */
function readContract(c: SavedContract, today: string) {
  const schedule = scheduleRows(c.dues, c.paid, today);
  const open = schedule.filter((d) => d.state !== "PAID");
  const late = open.filter((d) => d.state === "OVERDUE").reduce((sum, d) => sum + d.amount - d.paid, 0);
  const left = Math.max(0, c.financed - c.paid);
  return { ...c, schedule, next: open[0] ?? null, late, left, dueToday: left > 0 && open.some((d) => d.state === "TODAY") };
}

export function OfflineContracts({ copy, records }: { copy: DeviceCopy; records: OpenedRecords }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<ContractTab>("active");
  const [shown, setShown] = useState(STEP);
  const today = todayYmd();
  const saved = records === "old" ? undefined : records.contracts;
  const all = useMemo(
    () => (saved ?? []).map((c) => readContract(c, today)).sort((a, b) => (a.next?.date ?? "9999").localeCompare(b.next?.date ?? "9999")),
    [saved, today],
  );
  const inTab: Record<ContractTab, (c: (typeof all)[number]) => boolean> = {
    active: (c) => c.left > 0,
    today: (c) => c.dueToday,
    late: (c) => c.late > 0,
    closed: (c) => c.left === 0,
  };
  const list = all.filter((c) => inTab[tab](c) && finds(query, [c.customer, c.number, ...c.items.map((i) => i.name)], c.phone));
  const count = (id: ContractTab) => all.filter(inTab[id]).length;

  return (
    <Page<ContractTab>
      title="Nasiya"
      takenAt={copy.takenAt}
      query={query}
      onQuery={(value) => (setQuery(value), setShown(STEP))}
      placeholder="Mijoz, telefon yoki raqam"
      tabs={
        saved && [
          { id: "active", label: "Faol", count: count("active") },
          { id: "today", label: "Bugun", count: count("today") },
          { id: "late", label: "Muddati o‘tgan", count: count("late") },
          { id: "closed", label: "Yopilgan", count: count("closed") },
        ]
      }
      tab={tab}
      onTab={(id) => (setTab(id), setShown(STEP))}
    >
      {!saved ? (
        <Missing old={records === "old"} />
      ) : (
        <>
          <Lead label="Jami qoldiq" value={formatSom(all.reduce((sum, c) => sum + c.left, 0))} />
          {list.length === 0 ? (
            <Empty icon={CalendarClock} text="Shartnoma yo‘q" />
          ) : (
            <ul className="op-list">
              {list.slice(0, shown).map((c) => (
                <Row
                  key={c.id}
                  main={
                    <>
                      <b>{c.customer}</b>
                      <span>{c.items.map((i) => i.name).join(", ") || `#${c.number}`}</span>
                    </>
                  }
                  side={
                    <>
                      <b className="mono op-sum">{formatSom(c.left)}</b>
                      {c.next ? (
                        <span className={`op-tag${c.next.state === "OVERDUE" ? " is-danger" : c.next.state === "TODAY" ? " is-warning" : ""}`}>
                          {c.next.state === "OVERDUE" ? "Muddati o‘tgan" : "Muddati"}: {day(c.next.date)}
                        </span>
                      ) : (
                        <span className="op-tag is-success">Yopilgan</span>
                      )}
                    </>
                  }
                >
                  <Call phone={c.phone} />
                  <dl className="op-facts">
                    <Fact label="Shartnoma">
                      #{c.number} · {day(c.date)}
                    </Fact>
                    <Fact label="Shartnoma summasi">{formatSom(c.total)}</Fact>
                    <Fact label="Boshlang‘ich to‘lov">{formatSom(c.downPayment)}</Fact>
                    <Fact label="To‘langan">{formatSom(c.paid)}</Fact>
                    {c.late > 0 && <Fact label="Muddati o‘tgan">{formatSom(c.late)}</Fact>}
                  </dl>
                  <h3>Jadval</h3>
                  <ul className="op-lines">
                    {c.schedule.map((d) => (
                      <li key={d.seq}>
                        <span>
                          {d.seq}. {day(d.date)}
                        </span>
                        <span className={`op-tag${DUE_STATE[d.state][1]}`}>{DUE_STATE[d.state][0]}</span>
                        <b className="mono">{formatSom(d.amount)}</b>
                      </li>
                    ))}
                  </ul>
                  <Payments payments={c.payments} />
                </Row>
              ))}
            </ul>
          )}
          <More left={list.length - shown} onMore={() => setShown(shown + STEP)} />
        </>
      )}
    </Page>
  );
}

type BookTab = "open" | "late" | "paid";
const owed = (d: SavedDebt) => Math.max(0, d.total - d.paid);

export function OfflineDebtBook({ copy, records }: { copy: DeviceCopy; records: OpenedRecords }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<BookTab>("open");
  const [shown, setShown] = useState(STEP);
  const today = todayYmd();
  const saved = records === "old" ? undefined : records.debtBook;
  const all = saved ?? [];
  const inTab: Record<BookTab, (d: SavedDebt) => boolean> = {
    open: (d) => owed(d) > 0,
    late: (d) => owed(d) > 0 && d.due < today,
    paid: (d) => owed(d) === 0,
  };
  const list = all.filter((d) => inTab[tab](d) && finds(query, [d.debtor, d.item, d.receipt], d.phone));
  const count = (id: BookTab) => all.filter(inTab[id]).length;

  return (
    <Page<BookTab>
      title="Qarz daftari"
      takenAt={copy.takenAt}
      query={query}
      onQuery={(value) => (setQuery(value), setShown(STEP))}
      placeholder="Ism, telefon yoki mahsulot"
      tabs={
        saved && [
          { id: "open", label: "Faol", count: count("open") },
          { id: "late", label: "Muddati o‘tgan", count: count("late") },
          { id: "paid", label: "Yopilgan", count: count("paid") },
        ]
      }
      tab={tab}
      onTab={(id) => (setTab(id), setShown(STEP))}
    >
      {!saved ? (
        <Missing old={records === "old"} />
      ) : (
        <>
          <Lead label="Hali to‘lanmagan" value={formatSom(all.reduce((sum, d) => sum + owed(d), 0))} />
          {list.length === 0 ? (
            <Empty icon={BookOpen} text="Qarz topilmadi" />
          ) : (
            <ul className="op-list">
              {list.slice(0, shown).map((d) => (
                <Row
                  key={d.id}
                  main={
                    <>
                      <b>{d.debtor}</b>
                      <span>{d.item}</span>
                    </>
                  }
                  side={
                    <>
                      <b className="mono op-sum">{formatSom(owed(d))}</b>
                      {owed(d) === 0 ? (
                        <span className="op-tag is-success">Yopilgan</span>
                      ) : (
                        <span className={`op-tag${d.due < today ? " is-danger" : d.due === today ? " is-warning" : ""}`}>
                          {d.due < today ? "Muddati o‘tgan" : "Muddati"}: {day(d.due)}
                        </span>
                      )}
                    </>
                  }
                >
                  <Call phone={d.phone} />
                  <dl className="op-facts">
                    <Fact label="Berilgan sana">{day(d.date)}</Fact>
                    <Fact label="Qarz summasi">{formatSom(d.total)}</Fact>
                    <Fact label="To‘langan">{formatSom(d.paid)}</Fact>
                    {d.receipt && <Fact label="Savdo">#{d.receipt}</Fact>}
                  </dl>
                  <Payments payments={d.payments} />
                </Row>
              ))}
            </ul>
          )}
          <More left={list.length - shown} onMore={() => setShown(shown + STEP)} />
        </>
      )}
    </Page>
  );
}

export type PeriodTab = "today" | "yesterday" | "week" | "month";

/** The days each period tab covers, and the tabs with how many of `rows` fall in each. */
export function periods<R>(rows: R[], at: (row: R) => string, today: string) {
  const daysAgo = (n: number) => new Date(dueDateFromYmd(today).getTime() - n * 86_400_000).toISOString().slice(0, 10);
  const from: Record<PeriodTab, [first: string, last: string]> = {
    today: [today, today],
    yesterday: [daysAgo(1), daysAgo(1)],
    week: [daysAgo(6), today],
    month: [daysAgo(DAYS_KEPT - 1), today],
  };
  const within = (id: PeriodTab) =>
    rows.filter((row) => {
      const date = ymd(new Date(at(row)));
      return date >= from[id][0] && date <= from[id][1];
    });
  const tabs = ([["today", "Bugun"], ["yesterday", "Kecha"], ["week", "7 kun"], ["month", `${DAYS_KEPT} kun`]] as const).map(([id, label]) => ({
    id,
    label,
    count: within(id).length,
  }));
  return { within, tabs };
}

type ShownSale = SavedSale & { unsent?: boolean };

export function OfflineSales({ copy, records }: { copy: DeviceCopy; records: OpenedRecords }) {
  const till = useTill();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<PeriodTab>("today");
  const [shown, setShown] = useState(STEP);
  // Whoever hid the sums on the usual page doesn't want them seen on this one either.
  const { hidden } = useKpiToggle("sv-amounts-hidden");
  const today = todayYmd();
  const known = records !== "old" && Boolean(records.salesToday && records.salesBefore);

  const all = useMemo((): ShownSale[] => {
    // This till's own, not sent yet: they are sales of today like any other.
    const unsent = till.sales
      .filter(({ sale }) => sale.branchId === copy.owner.branchId)
      .map(({ sale, names, total, madeBy }) => ({
        id: sale.id,
        createdAt: sale.soldAt,
        customerName: copy.customers.find((c) => c.id === sale.customerId)?.name ?? null,
        soldByName: copy.settings.employees?.find((e) => e.id === sale.employeeId)?.name ?? madeBy,
        paymentMethod: sale.cashAmount && sale.cardAmount ? "MIXED" : sale.cardAmount ? "CARD" : "CASH",
        customAmounts: null,
        total,
        discountAmount: sale.discountAmount ?? 0,
        canceled: false,
        syncedAt: null,
        items: sale.items.map((item, i) => ({ name: names[i] ?? "", qty: item.qty, unit: copy.products.find((p) => p.id === item.productId)?.unit, price: item.unitPrice })),
        unsent: true,
      }));
    const waiting = new Set(unsent.map((sale) => sale.id));
    const sent = records === "old" ? [] : [...(records.salesToday ?? []), ...(records.salesBefore ?? [])];
    return [...unsent, ...sent.filter((sale) => !waiting.has(sale.id))].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [till.sales, copy, records]);

  const { within, tabs } = periods(all, (sale) => sale.createdAt, today);
  const period = within(tab);
  const list = period.filter((sale) => finds(query, [receiptNumber(sale.id), sale.customerName, sale.soldByName, ...sale.items.map((i) => i.name)]));

  return (
    <Page<PeriodTab>
      title="Sotuvlar"
      takenAt={copy.takenAt}
      query={query}
      onQuery={(value) => (setQuery(value), setShown(STEP))}
      placeholder="Mijoz, mahsulot yoki chek raqami"
      tabs={known ? tabs : undefined}
      tab={tab}
      onTab={(id) => (setTab(id), setShown(STEP))}
    >
      {!known && <Missing old={records === "old"} />}
      {known && (
        <Lead
          good
          label="Jami savdo"
          value={hidden ? "••••••" : formatSom(period.reduce((sum, sale) => sum + (sale.canceled ? 0 : sale.total), 0))}
        />
      )}
      {list.length === 0 ? (
        <Empty icon={Receipt} text="Savdo topilmadi" />
      ) : (
        <ul className="op-list">
          {list.slice(0, shown).map((sale) => (
            <Row
              key={sale.id}
              main={
                <>
                  <b className={sale.canceled ? "is-off" : ""}>
                    {sale.items[0]?.name ?? "—"}
                    {sale.items.length > 1 && ` +${sale.items.length - 1}`}
                  </b>
                  <span>
                    #{receiptNumber(sale.id)} · {moment(sale.createdAt)}
                  </span>
                </>
              }
              side={
                <>
                  <b className={`mono op-sum${sale.canceled ? " is-off" : ""}`}>{formatSom(sale.total)}</b>
                  {sale.canceled ? (
                    <span className="op-tag is-danger">Bekor qilingan</span>
                  ) : sale.unsent ? (
                    <span className="op-tag is-warning">Yuborilmagan</span>
                  ) : (
                    <span className="op-tag">{resolveMethodLabel(sale.paymentMethod, sale.customAmounts)}</span>
                  )}
                </>
              }
            >
              <dl className="op-facts">
                {sale.customerName && <Fact label="Mijoz">{sale.customerName}</Fact>}
                {sale.soldByName && <Fact label="Sotuvchi">{sale.soldByName}</Fact>}
                <Fact label="To‘lov">{resolveMethodLabel(sale.paymentMethod, sale.customAmounts)}</Fact>
                {sale.discountAmount > 0 && <Fact label="Chegirma">{formatSom(sale.discountAmount)}</Fact>}
              </dl>
              <ul className="op-lines">
                {sale.items.map((item, i) => (
                  <li key={i}>
                    <span>
                      {item.name} · {timesText(item.qty, item.unit)} × {formatNumber(item.price)}
                    </span>
                    <b className="mono">{formatSom(lineTotal(item.price, item.qty))}</b>
                  </li>
                ))}
              </ul>
            </Row>
          ))}
        </ul>
      )}
      <More left={list.length - shown} onMore={() => setShown(shown + STEP)} />
      {tab === "month" && records !== "old" && records.salesBefore?.length === ROWS_KEPT && (
        <p className="op-foot">Bu qurilmada faqat oxirgi {formatNumber(ROWS_KEPT)} ta savdo saqlanadi</p>
      )}
    </Page>
  );
}
