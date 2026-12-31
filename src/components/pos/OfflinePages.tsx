"use client";

import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Info, Package, Phone, Search, UserRound } from "lucide-react";
import { todayYmd } from "@/lib/debtBook";
import { qtyText } from "@/lib/units";
import type { DeviceCopy } from "@/lib/deviceCopy";
import type { OpenedRecords } from "@/lib/deviceRecords";
import { formatNumber, formatSom } from "@/lib/format";
import { searchProducts } from "@/lib/productSearch";
import { lessUnsent, useTill } from "@/lib/till";
import "./offline-pages.css";

// The pages a till can show from its own copy while the server can't be reached. Nothing can be changed on them.

export const moment = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Rows shown at first, and added by "Yana ko‘rsatish". */
export const STEP = 60;

type Tab<T extends string> = { id: T; label: string; count: number };

export function Page<T extends string>({
  title,
  takenAt,
  query,
  onQuery,
  placeholder,
  tabs,
  tab,
  onTab,
  children,
}: {
  title: string;
  takenAt: string;
  /** Left out on a page with nothing to search. */
  query?: string;
  onQuery?: (value: string) => void;
  placeholder?: string;
  tabs?: Tab<T>[];
  tab: T;
  onTab: (id: T) => void;
  children: ReactNode;
}) {
  return (
    <div className="op-page">
      <header className="op-head">
        <h1>{title}</h1>
        <p>Ma’lumot {moment(takenAt)} holatiga. Oflayn faqat ko‘rish mumkin</p>
      </header>
      {onQuery && (
        <label className="op-search">
          <Search size={24} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder={placeholder} aria-label={placeholder} />
        </label>
      )}
      {tabs && (
        <div className="op-tabs" role="group" aria-label="Holat bo‘yicha">
          {tabs.map(({ id, label, count }) => (
            <button type="button" key={id} aria-pressed={id === tab} onClick={() => onTab(id)}>
              {label} · {formatNumber(count)}
            </button>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

/** The page's one leading sum. */
export function Lead({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className={`op-lead${good ? " is-good" : ""}`}>
      <span>{label}</span>
      <strong className="mono">{value}</strong>
    </div>
  );
}

/** Why there is nothing about money: it was here too long, or was never saved. */
export function Missing({ old }: { old: boolean }) {
  return (
    <p className="op-note">
      <Info size={20} aria-hidden="true" />
      <span>
        {old ? "Server bilan 7 kundan beri aloqa yo‘q, shuning uchun qarz va savdolar ko‘rsatilmaydi" : "Bu ma’lumot qurilmada saqlanmagan"}
      </span>
    </p>
  );
}

export function Call({ phone }: { phone: string | null }) {
  if (!phone) return <span className="op-call">Telefon yo‘q</span>;
  return (
    <a className="op-call" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
      <Phone size={16} aria-hidden="true" />
      {phone}
    </a>
  );
}

export function Empty({ icon: Icon, text }: { icon: typeof Package; text: string }) {
  return (
    <div className="op-empty">
      <Icon size={40} aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}

export function More({ left, onMore }: { left: number; onMore: () => void }) {
  if (left <= 0) return null;
  return (
    <button type="button" className="op-more" onClick={onMore}>
      Yana ko‘rsatish · {formatNumber(left)}
    </button>
  );
}

type StockTab = "all" | "low" | "out";

export function OfflineProducts({ copy }: { copy: DeviceCopy }) {
  const till = useTill();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<StockTab>("all");
  const [category, setCategory] = useState("");
  const [shown, setShown] = useState(STEP);

  // This till's own unsent sales are already off the shelf.
  const products = useMemo(() => lessUnsent(copy.products, till.sales, copy.owner.branchId), [copy, till.sales]);
  const inTab = {
    all: () => true,
    low: (p: { stock: number; lowStockAt: number }) => p.stock > 0 && p.stock <= p.lowStockAt,
    out: (p: { stock: number }) => p.stock <= 0,
  };
  const found = query.trim() ? searchProducts(products, query) : products;
  const list = found.filter((p) => inTab[tab](p) && (!category || p.categoryId === category));
  const nameOf = useMemo(() => new Map(copy.categories.map((c) => [c.id, c.name])), [copy]);
  const reset = <V,>(set: (value: V) => void) => (value: V) => {
    set(value);
    setShown(STEP);
  };

  return (
    <Page<StockTab>
      title="Mahsulotlar"
      takenAt={copy.takenAt}
      query={query}
      onQuery={reset(setQuery)}
      placeholder="Nom yoki artikul bo‘yicha qidirish"
      tabs={[
        { id: "all", label: "Barchasi", count: products.length },
        { id: "low", label: "Kam qolgan", count: products.filter(inTab.low).length },
        { id: "out", label: "Tugagan", count: products.filter(inTab.out).length },
      ]}
      tab={tab}
      onTab={reset(setTab)}
    >
      {copy.categories.length > 1 && (
        <div className="op-tabs is-quiet" role="group" aria-label="Kategoriya">
          {[{ id: "", name: "Barcha kategoriyalar" }, ...copy.categories].map((c) => (
            <button type="button" key={c.id} aria-pressed={c.id === category} onClick={() => reset(setCategory)(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <Empty icon={Package} text="Mahsulot topilmadi" />
      ) : (
        <ul className="op-list">
          {list.slice(0, shown).map((p) => (
            <li key={p.id}>
              <span className="op-main">
                <b>{p.name}</b>
                <span>{[p.sku, nameOf.get(p.categoryId ?? "")].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="op-side">
                <span className="op-sum">
                  <b className="mono">{formatSom(p.onSale && p.salePrice ? p.salePrice : p.price)}</b>
                  {p.onSale && p.salePrice ? <s className="mono">{formatSom(p.price)}</s> : null}
                </span>
                <span className={`op-tag${inTab.out(p) ? " is-danger" : inTab.low(p) ? " is-warning" : " is-success"}`}>
                  {qtyText(p.stock, p.unit)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <More left={list.length - shown} onMore={() => setShown(shown + STEP)} />
    </Page>
  );
}

type DebtTab = "all" | "debtors" | "late";

export function OfflineCustomers({ copy, records }: { copy: DeviceCopy; records: OpenedRecords }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<DebtTab>("all");
  const [shown, setShown] = useState(STEP);

  const debts = records === "old" ? undefined : records.debts;
  const known = Boolean(debts);
  const today = todayYmd();
  const rows = useMemo(() => {
    const debtOf = new Map(debts?.map((d) => [d.id, d]));
    return copy.customers.map((c) => ({ ...c, owes: debtOf.get(c.id) ?? null }));
  }, [copy, debts]);
  const debtors = rows.filter((c) => c.owes);
  const late = debtors.filter((c) => c.owes!.due < today);

  const typed = query.trim().toLowerCase();
  const digits = typed.replace(/\D/g, "");
  const list = (tab === "all" ? rows : tab === "late" ? late : debtors)
    .filter((c) => !typed || c.name.toLowerCase().includes(typed) || (digits.length > 1 && c.phone?.replace(/\D/g, "").includes(digits)))
    .sort((a, b) => (tab === "all" ? 0 : b.owes!.debt - a.owes!.debt));

  return (
    <Page<DebtTab>
      title="Mijozlar"
      takenAt={copy.takenAt}
      query={query}
      onQuery={(value) => {
        setQuery(value);
        setShown(STEP);
      }}
      placeholder="Ism yoki telefon bo‘yicha qidirish"
      tabs={[
        { id: "all", label: "Hammasi", count: rows.length },
        ...(known
          ? [
              { id: "debtors" as const, label: "Qarzdorlar", count: debtors.length },
              { id: "late" as const, label: "Muddati o‘tgan", count: late.length },
            ]
          : []),
      ]}
      tab={tab}
      onTab={(id) => {
        setTab(id);
        setShown(STEP);
      }}
    >
      {known ? (
        <Lead label="Jami qarz" value={formatSom(debtors.reduce((sum, c) => sum + c.owes!.debt, 0))} />
      ) : (
        <Missing old={records === "old"} />
      )}
      {list.length === 0 ? (
        <Empty icon={UserRound} text="Mijoz topilmadi" />
      ) : (
        <ul className="op-list">
          {list.slice(0, shown).map((c) => (
            <li key={c.id}>
              <span className="op-main">
                <b>{c.name}</b>
                <Call phone={c.phone} />
              </span>
              {c.owes && (
                <span className="op-side">
                  <b className="mono op-sum">{formatSom(c.owes.debt)}</b>
                  <span className={`op-tag${c.owes.due < today ? " is-danger" : ""}`}>
                    {c.owes.due < today && <AlertTriangle size={16} aria-hidden="true" />}
                    {c.owes.due < today ? "Muddati o‘tgan" : "Muddati"}: {c.owes.due.split("-").reverse().join(".")}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <More left={list.length - shown} onMore={() => setShown(shown + STEP)} />
    </Page>
  );
}
