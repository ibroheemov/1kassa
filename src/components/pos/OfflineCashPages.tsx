"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Clock, Landmark, Wallet } from "lucide-react";
import { todayYmd } from "@/lib/debtBook";
import type { DeviceCopy } from "@/lib/deviceCopy";
import { ROWS_KEPT, type OpenedRecords, type SavedEntry } from "@/lib/deviceRecords";
import { formatNumber, formatSom } from "@/lib/format";
import { useTill } from "@/lib/till";
import { Fact, finds, periods, Row, type PeriodTab } from "./OfflineMoneyPages";
import { Empty, Lead, Missing, moment, More, Page, STEP } from "./OfflinePages";

// Kassa and Kirim/Chiqim from the till's own copy, for looking only. This till's unsent sales are counted in.

const signed = (sum: number) => `${sum > 0 ? "+" : "−"}${formatSom(Math.abs(sum))}`;

/** Cash and card of the branch's sales still waiting on this till. */
function useUnsent(copy: DeviceCopy) {
  const { sales } = useTill();
  return useMemo(() => sales.filter(({ sale }) => sale.branchId === copy.owner.branchId), [sales, copy]);
}

export function OfflineKassa({ copy, records }: { copy: DeviceCopy; records: OpenedRecords }) {
  const [tab, setTab] = useState<"drawers" | "shifts">("drawers");
  const unsent = useUnsent(copy);
  const saved = records === "old" ? undefined : records.cash;
  const waiting = (drawerId: string) => unsent.reduce((sum, { sale }) => sum + (sale.drawerId === drawerId ? sale.cashAmount : 0), 0);

  return (
    <Page
      title="Kassa"
      takenAt={copy.takenAt}
      tabs={
        saved && [
          { id: "drawers", label: "Kassalar", count: saved.drawers.length },
          { id: "shifts", label: "Smenalar", count: saved.shifts.length },
        ]
      }
      tab={tab}
      onTab={setTab}
    >
      {!saved ? (
        <Missing old={records === "old"} />
      ) : tab === "drawers" ? (
        <>
          <Lead good label="Kassalarda naqd pul" value={formatSom(saved.drawers.reduce((sum, d) => sum + d.expected + waiting(d.id), 0))} />
          <ul className="op-list">
            {saved.drawers.map((d) => (
              <li key={d.id}>
                <span className="op-main">
                  <b>{d.name}</b>
                  <span>{d.openedBy ? `${d.openedBy} · ${moment(d.openedAt!)} dan` : "Smena ochilmagan"}</span>
                </span>
                <span className="op-side">
                  <b className="mono op-sum">{formatSom(d.expected + waiting(d.id))}</b>
                  <span className={`op-tag${d.openedBy ? " is-success" : ""}`}>{d.openedBy ? "Smena ochiq" : "Yopiq"}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : saved.shifts.length === 0 ? (
        <Empty icon={Clock} text="Smenalar yo‘q" />
      ) : (
        <ul className="op-list">
          {saved.shifts.map((s) => {
            const off = s.openingDifference || s.closingDifference;
            return (
              <Row
                key={s.id}
                main={
                  <>
                    <b>{s.openedBy}</b>
                    <span>
                      {s.drawer} · {moment(s.openedAt)}
                    </span>
                  </>
                }
                side={<span className={`op-tag${!s.closedAt ? " is-success" : off ? " is-warning" : ""}`}>{!s.closedAt ? "Smena ochiq" : off ? "Farq bor" : "Yopilgan"}</span>}
              >
                <dl className="op-facts">
                  <Fact label="Ochilishda sanalgan">{formatSom(s.openingCounted)}</Fact>
                  {s.openingDifference !== 0 && <Fact label="Ochilishdagi farq">{signed(s.openingDifference)}</Fact>}
                  {s.closedAt && (
                    <>
                      <Fact label="Yopilgan vaqti">{moment(s.closedAt)}</Fact>
                      <Fact label="Yopgan xodim">{s.closedBy ?? "—"}</Fact>
                      <Fact label="Yopilishda sanalgan">{s.closingCounted === null ? "Sanalmagan" : formatSom(s.closingCounted)}</Fact>
                      {s.closingDifference !== 0 && <Fact label="Yopilishdagi farq">{signed(s.closingDifference)}</Fact>}
                    </>
                  )}
                </dl>
              </Row>
            );
          })}
        </ul>
      )}
    </Page>
  );
}

type Shown = SavedEntry & { unsent?: boolean };

export function OfflineCashBook({ copy, records }: { copy: DeviceCopy; records: OpenedRecords }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<PeriodTab>("today");
  const [shown, setShown] = useState(STEP);
  const unsent = useUnsent(copy);
  const saved = records !== "old" && records.cash && records.bookToday && records.bookBefore ? records : null;

  const all = useMemo((): Shown[] => {
    const waiting = unsent.flatMap(({ sale }) =>
      ([["Naqd", sale.cashAmount], ["Karta", sale.cardAmount]] as const)
        .filter(([, amount]) => amount > 0)
        .map(([method, amount]) => ({
          id: `${sale.id}-${method}`, at: sale.soldAt, in: true, amount, method, title: "Sotuv", note: null, canceled: false, unsent: true,
        })),
    );
    return [...waiting, ...(saved?.bookToday ?? []), ...(saved?.bookBefore ?? [])].sort((a, b) => b.at.localeCompare(a.at));
  }, [unsent, saved]);
  const { within, tabs } = periods(all, (row) => row.at, todayYmd());
  const period = within(tab);
  const list = period.filter((row) => finds(query, [row.title, row.note, String(row.amount)]));
  const total = (into: boolean) => period.reduce((sum, row) => sum + (row.in === into ? row.amount : 0), 0);
  const held = (part: "cashAmount" | "cardAmount") => unsent.reduce((sum, { sale }) => sum + sale[part], 0);

  return (
    <Page<PeriodTab>
      title="Kirim/Chiqim"
      takenAt={copy.takenAt}
      query={query}
      onQuery={(value) => (setQuery(value), setShown(STEP))}
      placeholder="Mijoz, toifa, izoh yoki summa"
      tabs={saved ? tabs : undefined}
      tab={tab}
      onTab={(id) => (setTab(id), setShown(STEP))}
    >
      {!saved ? (
        <Missing old={records === "old"} />
      ) : (
        <>
          <Lead good label="Jami pul" value={formatSom(saved.cash!.cash + saved.cash!.card + held("cashAmount") + held("cardAmount"))} />
          <dl className="op-sums">
            <div>
              <dt>
                <Landmark size={18} aria-hidden="true" />
                Naqd
              </dt>
              <dd className="mono">{formatSom(saved.cash!.cash + held("cashAmount"))}</dd>
            </div>
            <div>
              <dt>
                <Wallet size={18} aria-hidden="true" />
                Karta
              </dt>
              <dd className="mono">{formatSom(saved.cash!.card + held("cardAmount"))}</dd>
            </div>
            <div className="is-in">
              <dt>
                <ArrowDownLeft size={18} aria-hidden="true" />
                Davrdagi kirim
              </dt>
              <dd className="mono">{formatSom(total(true))}</dd>
            </div>
            <div className="is-out">
              <dt>
                <ArrowUpRight size={18} aria-hidden="true" />
                Davrdagi chiqim
              </dt>
              <dd className="mono">{formatSom(total(false))}</dd>
            </div>
          </dl>
          {list.length === 0 ? (
            <Empty icon={Wallet} text="Pul harakati topilmadi" />
          ) : (
            <ul className="op-list">
              {list.slice(0, shown).map((row) => (
                <li key={row.id}>
                  <span className="op-main">
                    <b className={row.canceled ? "is-off" : ""}>{row.title}</b>
                    <span>
                      {moment(row.at)}
                      {row.note && ` · ${row.note}`}
                    </span>
                  </span>
                  <span className="op-side">
                    <b className={`mono op-sum ${row.in ? "is-in" : "is-out"}`}>
                      {row.in ? "+" : "−"}
                      {formatSom(row.amount)}
                    </b>
                    <span className={`op-tag${row.unsent ? " is-warning" : row.canceled ? " is-danger" : ""}`}>
                      {row.unsent ? "Yuborilmagan" : row.canceled ? "Bekor qilingan" : row.method}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <More left={list.length - shown} onMore={() => setShown(shown + STEP)} />
          {tab === "month" && saved.bookBefore!.length === ROWS_KEPT && (
            <p className="op-foot">Bu qurilmada faqat oxirgi {formatNumber(ROWS_KEPT)} ta harakat saqlanadi</p>
          )}
        </>
      )}
    </Page>
  );
}
