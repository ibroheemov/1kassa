"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ban, History, MoreHorizontal, PackageCheck, PackagePlus, Plus, Search, Wallet } from "lucide-react";
import { formatCompact, formatDate, formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { GroupedInput } from "../GroupedInput";
import { RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import { Hero, PeriodSwitch, TableFoot, exportCsv, readError, usePaged } from "../xodimlar/shared";
import "./moliya.css";
import { lineTotal } from "@/lib/qty";
import { lineQty } from "@/lib/units";
import { QtyInput, useFractions } from "../QtyInput";

type Status = "ACTIVE" | "COMPLETED" | "DELIVERED" | "CANCELED";
type Payment = { id: string; amount: number; method: "CASH" | "CARD"; note: string | null; createdAt: string };
type Order = {
  id: string;
  productName: string;
  qty: number;
  totalCost: number;
  totalUsd: number | null;
  paidAmount: number;
  status: Status;
  note: string | null;
  createdAt: string;
  customer: { id: string; name: string; phone: string | null };
  payments: Payment[];
};

export type LayawayCustomer = { id: string; name: string; phone: string | null };
export type LayawayProduct = { id: string; name: string; price: number; stock: number; unit: string };

type Filter = "open" | "ready" | "active" | "done" | "all";
type MenuState = { id: string; top?: number; bottom?: number; right: number } | null;
const MENU_HEIGHT = 96;

const STATUS: Record<Status, [string, string]> = {
  ACTIVE: ["Yig‘ilmoqda", "badge-warning"],
  COMPLETED: ["To‘liq to‘landi", "badge-success"],
  DELIVERED: ["Berildi", "badge-primary"],
  CANCELED: ["Bekor qilindi", "badge-danger"],
};

const remainingOf = (o: Order) => Math.max(0, o.totalCost - o.paidAmount);

/**
 * New design -> Moliya -> Xaqdorlar: the customer pays toward a product in parts, whenever they can, and takes it
 * once it is paid in full. The product's stock is reserved in the branch when the order is made.
 */
export function XaqdorlarView({ customers, products }: { customers: LayawayCustomer[]; products: LayawayProduct[] }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<Order | null>(null);
  const [historyTarget, setHistoryTarget] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/layaway");
      if (!res.ok) throw new Error(await readError(res));
      setOrders((await res.json()).orders ?? []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ma’lumotni yuklab bo‘lmadi");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the branch's layaway orders
    load();
  }, [load]);

  // The row menu is fixed-positioned; close it on any outside click, scroll, resize or Escape.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const active = orders.filter((o) => o.status === "ACTIVE");
  const ready = orders.filter((o) => o.status === "COMPLETED");
  const collected = orders.filter((o) => o.status !== "CANCELED").reduce((s, o) => s + o.paidAmount, 0);
  const expected = active.reduce((s, o) => s + remainingOf(o), 0);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === "open" && o.status !== "ACTIVE" && o.status !== "COMPLETED") return false;
      if (filter === "ready" && o.status !== "COMPLETED") return false;
      if (filter === "active" && o.status !== "ACTIVE") return false;
      if (filter === "done" && o.status !== "DELIVERED" && o.status !== "CANCELED") return false;
      if (!q) return true;
      return [o.customer.name, o.customer.phone ?? "", o.productName].some((t) => t.toLowerCase().includes(q));
    });
  }, [orders, filter, query]);
  const paged = usePaged(visible);
  const menuOrder = menu ? orders.find((o) => o.id === menu.id) : null;

  async function deliver(order: Order) {
    setBusyId(order.id);
    setActionError("");
    const res = await fetch(`/api/layaway/${order.id}/deliver`, { method: "POST" });
    setBusyId(null);
    if (!res.ok) return setActionError(await readError(res));
    load();
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    setActionError("");
    const res = await fetch(`/api/layaway/${cancelTarget.id}/cancel`, { method: "POST" });
    setBusyId(null);
    setCancelTarget(null);
    if (!res.ok) return setActionError(await readError(res));
    load();
  }

  function exportRows() {
    exportCsv(
      "xaqdorlar.csv",
      ["Sana", "Mijoz", "Telefon", "Mahsulot", "Soni", "Jami narx", "To‘langan", "Qoldiq", "Holat"],
      visible.map((o) => [
        formatDate(o.createdAt),
        o.customer.name,
        o.customer.phone ?? "",
        o.productName,
        o.qty,
        o.totalCost,
        o.paidAmount,
        remainingOf(o),
        STATUS[o.status][0],
      ])
    );
  }

  return (
    <div className="sv-page mo-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Xaqdorlar</h1>
          <p className="t-body-sm">Mijoz narxni qismlab to‘laydi; to‘liq yopilgach mahsulot topshiriladi</p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setCreateOpen(true)}>
            <Plus className="ic" size={18} />
            Yangi buyurtma
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="sv-kpis">
        <Hero tone="primary" label="Yig‘ilgan summa" value={formatCompact(collected)} unit="UZS" foot="Bekor qilinganlarsiz" />
        <Hero tone="secondary" label="Kutilayotgan summa" value={formatCompact(expected)} unit="UZS" foot="Faol buyurtmalar qoldig‘i" />
        <Hero tone="info" label="Faol buyurtmalar" value={formatNumber(active.length)} unit="ta" foot="To‘lov yig‘ilmoqda" />
        <Hero tone="brand" label="Berishga tayyor" value={formatNumber(ready.length)} unit="ta" foot="To‘liq to‘langan" />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar mo-bar">
          <div className="control control-soft control-lg sv-search">
            <Search className="ic" size={16} />
            <input
              placeholder="Mijoz, telefon yoki mahsulot"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                paged.setPage(1);
              }}
              aria-label="Buyurtmalarni qidirish"
            />
          </div>
          <PeriodSwitch
            value={filter}
            onChange={(next) => {
              setFilter(next);
              paged.setPage(1);
            }}
            options={[
              ["open", "Ochiq"],
              ["ready", `Tayyor ${ready.length || ""}`.trim()],
              ["active", "Yig‘ilmoqda"],
              ["done", "Yakunlangan"],
              ["all", "Barchasi"],
            ]}
            ariaLabel="Holat"
          />
        </div>

        {actionError && <div className="alert alert-danger sv-error">{actionError}</div>}

        {!loading && visible.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <PackagePlus className="ic" size={28} />
            </span>
            <h4>{orders.length ? "Buyurtma topilmadi" : "Hali buyurtma yo‘q"}</h4>
            <p>{orders.length ? "Qidiruv yoki filtrni o‘zgartirib ko‘ring." : "“Yangi buyurtma” bilan birinchisini qo‘shing."}</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mijoz</th>
                  <th>Mahsulot</th>
                  <th>To‘langan</th>
                  <th>Holat</th>
                  <th>Sana</th>
                  <th className="r" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((o) => {
                  const pct = o.totalCost > 0 ? Math.min(100, Math.round((o.paidAmount / o.totalCost) * 100)) : 0;
                  return (
                    <tr key={o.id} className={o.status === "CANCELED" ? "mo-row-muted" : undefined}>
                      <td>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">{o.customer.name}</b>
                          {o.customer.phone && <span className="rf-ellipsis mono">{o.customer.phone}</span>}
                        </div>
                      </td>
                      <td>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">
                            {o.productName}
                            {o.qty !== 1 ? ` × ${o.qty}` : ""}
                          </b>
                          {o.note && <span className="rf-ellipsis">{o.note}</span>}
                        </div>
                      </td>
                      <td>
                        <div className="mo-progress">
                          <span className="mono">
                            <b>{formatSom(o.paidAmount)}</b> / {formatSom(o.totalCost)}
                          </span>
                          {o.status === "ACTIVE" && (
                            <span className="mo-bar-track" title={`${pct}%`}>
                              <span className="mo-bar-fill is-primary" style={{ width: `${pct}%` }} />
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-sm ${STATUS[o.status][1]}`}>
                          {o.status === "ACTIVE" ? `${formatCompact(remainingOf(o))} qoldi` : STATUS[o.status][0]}
                        </span>
                      </td>
                      <td className="mono">{formatDate(o.createdAt)}</td>
                      <td className="r">
                        <div className="mo-decide">
                          {o.status === "ACTIVE" && (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => setPayTarget(o)}>
                              <Wallet className="ic" size={14} />
                              To‘lov
                            </button>
                          )}
                          {o.status === "COMPLETED" && (
                            <button
                              type="button"
                              className={`btn btn-primary btn-sm${busyId === o.id ? " is-loading" : ""}`}
                              disabled={busyId === o.id}
                              onClick={() => deliver(o)}
                            >
                              <PackageCheck className="ic" size={14} />
                              Mahsulot berildi
                            </button>
                          )}
                          <button
                            type="button"
                            className="row-act"
                            aria-label={`${o.customer.name}: amallar`}
                            aria-haspopup="menu"
                            aria-expanded={menu?.id === o.id}
                            onClick={(event) => {
                              event.stopPropagation();
                              const rect = event.currentTarget.getBoundingClientRect();
                              const right = window.innerWidth - rect.right;
                              const below = window.innerHeight - rect.bottom;
                              setMenu(
                                menu?.id === o.id
                                  ? null
                                  : below >= MENU_HEIGHT || below >= rect.top
                                    ? { id: o.id, top: rect.bottom + 4, right }
                                    : { id: o.id, bottom: window.innerHeight - rect.top + 4, right }
                              );
                            }}
                          >
                            <MoreHorizontal className="ic" size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <TableFoot paged={paged} noun="buyurtma" onExport={exportRows} />
      </div>

      {menu && menuOrder && (
        <div
          className="menu xd-menu"
          role="menu"
          style={{ top: menu.top, bottom: menu.bottom, right: menu.right }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setMenu(null);
              setHistoryTarget(menuOrder);
            }}
          >
            <History className="ic" size={16} />
            To‘lovlar tarixi
          </button>
          {(menuOrder.status === "ACTIVE" || menuOrder.status === "COMPLETED") && (
            <>
              <div className="menu-sep" />
              <button
                type="button"
                role="menuitem"
                className="menu-item is-danger"
                onClick={() => {
                  setMenu(null);
                  setCancelTarget(menuOrder);
                }}
              >
                <Ban className="ic" size={16} />
                Bekor qilish
              </button>
            </>
          )}
        </div>
      )}

      {createOpen && <CreateOrderModal customers={customers} products={products} onClose={() => setCreateOpen(false)} onSaved={load} />}
      {payTarget && <PayModal order={payTarget} onClose={() => setPayTarget(null)} onSaved={load} />}
      {historyTarget && <HistoryModal order={historyTarget} onClose={() => setHistoryTarget(null)} />}

      <RfModal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        busy={!!busyId}
        width={460}
        title="Buyurtmani bekor qilasizmi?"
        description={
          cancelTarget
            ? `${cancelTarget.customer.name} · ${cancelTarget.productName}. Mahsulot omborga qaytadi, to‘langan ${formatSom(cancelTarget.paidAmount)} mijozga qaytariladi (kassadan chiqim).`
            : undefined
        }
        icon={<Ban className="ic" size={20} />}
        iconTone="danger"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCancelTarget(null)} disabled={!!busyId}>
              Yopish
            </button>
            <button type="button" className={`btn btn-danger${busyId ? " is-loading" : ""}`} onClick={confirmCancel} disabled={!!busyId}>
              Bekor qilish
            </button>
          </>
        }
      >
        <p className="t-body-sm">Bu amalni ortga qaytarib bo‘lmaydi.</p>
      </RfModal>
    </div>
  );
}

function PayModal({ order, onClose, onSaved }: { order: Order; onClose: () => void; onSaved: () => void }) {
  const remaining = remainingOf(order);
  const [amount, setAmount] = useState(String(remaining));
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [amountError, setAmountError] = useState("");
  const [error, setError] = useState("");

  async function save() {
    const value = Number(amount);
    if (!value || value <= 0) return setAmountError("Summani kiriting");
    if (value > remaining) return setAmountError(`Qoldiqdan oshmasin: ${formatSom(remaining)}`);
    setAmountError("");
    setSaving(true);
    setError("");
    const res = await fetch(`/api/layaway/${order.id}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: value, method, note }),
    });
    setSaving(false);
    if (!res.ok) return setError(await readError(res));
    onSaved();
    onClose();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title="To‘lov qo‘shish"
      description={`${order.customer.name} · ${order.productName}`}
      icon={<Wallet className="ic" size={20} />}
      width={500}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            Tasdiqlash
          </button>
        </>
      }
    >
      <div className="mo-handover-sum">
        <div>
          <span>To‘langan</span>
          <b className="mono">{formatSom(order.paidAmount)}</b>
        </div>
        <div>
          <span>Qoldiq</span>
          <b className="mono">{formatSom(remaining)}</b>
        </div>
      </div>
      <RfField label="To‘lov summasi" required error={amountError || undefined}>
        <span className={`control control-lg${amountError ? " is-error" : ""}`}>
          <GroupedInput value={amount} onChange={setAmount} autoFocus />
          <span className="addon">so‘m</span>
        </span>
      </RfField>
      <div className="mo-chips">
        <button type="button" className="chip" onClick={() => setAmount(String(Math.round(remaining / 2)))}>
          Yarmi
        </button>
        <button type="button" className="chip" onClick={() => setAmount(String(remaining))}>
          Hammasi
        </button>
      </div>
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
      <RfField label="Izoh" optional>
        <span className="control">
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </span>
      </RfField>
      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}

function HistoryModal({ order, onClose }: { order: Order; onClose: () => void }) {
  return (
    <RfModal
      open
      onClose={onClose}
      title="To‘lovlar tarixi"
      description={`${order.customer.name} · ${order.productName}${order.qty !== 1 ? ` × ${order.qty}` : ""}`}
      icon={<History className="ic" size={20} />}
      width={520}
    >
      <div className="mo-handover-sum">
        <div>
          <span>Jami narx</span>
          <b className="mono">{formatSom(order.totalCost)}</b>
        </div>
        <div>
          <span>To‘langan</span>
          <b className="mono">{formatSom(order.paidAmount)}</b>
        </div>
      </div>
      {order.payments.length === 0 ? (
        <p className="t-body-sm mo-empty">Hali to‘lov qilinmagan.</p>
      ) : (
        <ul className="mo-items">
          {order.payments.map((p) => (
            <li key={p.id}>
              <span className="mono">{formatDateTime(p.createdAt)}</span>
              <span>
                {p.method === "CARD" ? "Karta" : "Naqd"}
                {p.note ? ` · ${p.note}` : ""}
              </span>
              <b className="mono mo-in">+{formatSom(p.amount)}</b>
            </li>
          ))}
        </ul>
      )}
    </RfModal>
  );
}

function CreateOrderModal({
  customers,
  products,
  onClose,
  onSaved,
}: {
  customers: LayawayCustomer[];
  products: LayawayProduct[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [productMode, setProductMode] = useState<"stock" | "custom">("stock");
  const [productId, setProductId] = useState("");
  const [productName, setProductName] = useState("");
  const [qty, setQty] = useState("1");
  const [currency, setCurrency] = useState<"som" | "usd">("som");
  const [unitPrice, setUnitPrice] = useState("");
  const [usdRate, setUsdRate] = useState("");
  const [initialPayment, setInitialPayment] = useState("");
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);

  // The form is long: bring a refusal (e.g. "open a shift first") into view instead of leaving it below the fold.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);

  useEffect(() => {
    fetch("/api/usd-rate")
      .then((res) => res.json())
      .then((data) => data.rate?.rate && setUsdRate((prev) => prev || String(data.rate.rate)))
      .catch(() => {});
  }, []);

  const customer = customers.find((c) => c.id === customerId) ?? null;
  const matches = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    const list = q ? customers.filter((c) => c.name.toLowerCase().includes(q) || c.phone?.includes(q)) : customers;
    return list.slice(0, 6);
  }, [customers, customerQuery]);
  const product = products.find((p) => p.id === productId) ?? null;

  const fractions = useFractions();
  const unit = productMode === "stock" ? product?.unit || "dona" : null;
  const qtyNum = lineQty(qty, unit, fractions);
  const price = Number(unitPrice || 0);
  const rate = Number(usdRate || 0);
  const totalUsd = currency === "usd" ? Math.round(price * qtyNum * 100) / 100 : 0;
  const totalCost = currency === "usd" ? Math.round(totalUsd * rate) : lineTotal(price, qtyNum);

  async function save() {
    setError("");
    if (customerMode === "existing" && !customerId) return setError("Mijozni tanlang");
    if (customerMode === "new" && !newName.trim()) return setError("Mijoz ismini kiriting");
    const name = productMode === "stock" ? (product?.name ?? "") : productName.trim();
    if (!name) return setError(productMode === "stock" ? "Mahsulotni tanlang" : "Mahsulot nomini kiriting");
    if (product && qtyNum > product.stock) return setError(`Bu filialda ${product.stock} ${product.unit} bor`);
    if (currency === "usd" && !rate) return setError("Dollar kursini kiriting");
    if (!totalCost) return setError("Narxni kiriting");
    const deposit = Number(initialPayment || 0);
    if (deposit > totalCost) return setError("Boshlang‘ich to‘lov narxdan oshmasin");

    setSaving(true);
    let resolvedCustomerId = customerId;
    if (customerMode === "new") {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), phone: newPhone.trim() }),
      });
      if (!res.ok) {
        setSaving(false);
        return setError(await readError(res));
      }
      resolvedCustomerId = (await res.json()).customer.id;
    }
    const res = await fetch("/api/layaway", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId: resolvedCustomerId,
        productId: productMode === "stock" ? productId : undefined,
        productName: name,
        qty: qtyNum,
        totalCost,
        totalUsd: currency === "usd" ? totalUsd : undefined,
        initialPayment: deposit || undefined,
        method,
        note,
      }),
    });
    setSaving(false);
    if (!res.ok) return setError(await readError(res));
    onSaved();
    onClose();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title="Yangi xaqdor buyurtmasi"
      description="Mahsulot ombordan band qilinadi; mijoz narxni qismlab to‘laydi."
      icon={<PackagePlus className="ic" size={20} />}
      width={600}
      className="rfm-xl"
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            Saqlash
          </button>
        </>
      }
    >
      <RfField label="Mijoz" group>
        <RfSegment
          value={customerMode}
          onChange={setCustomerMode}
          ariaLabel="Mijoz"
          options={[
            ["existing", "Ro‘yxatdan"],
            ["new", "Yangi mijoz"],
          ]}
        />
      </RfField>
      {customerMode === "existing" ? (
        customer ? (
          <div className="mo-picked">
            <div>
              <b>{customer.name}</b>
              {customer.phone && <span className="mono">{customer.phone}</span>}
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCustomerId("")}>
              O‘zgartirish
            </button>
          </div>
        ) : (
          <div className="mo-picker">
            <span className="control">
              <Search className="ic" size={16} />
              <input
                autoFocus
                value={customerQuery}
                onChange={(event) => setCustomerQuery(event.target.value)}
                placeholder="Ism yoki telefon"
                aria-label="Mijoz qidirish"
              />
            </span>
            {matches.length > 0 ? (
              <ul>
                {matches.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setCustomerId(c.id)}>
                      <b>{c.name}</b>
                      {c.phone && <span className="mono">{c.phone}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-caption">Mijoz topilmadi. “Yangi mijoz”ni tanlang.</p>
            )}
          </div>
        )
      ) : (
        <div className="rfm-grid-2">
          <RfField label="Ism familiya" required>
            <span className="control">
              <input autoFocus value={newName} onChange={(event) => setNewName(event.target.value)} />
            </span>
          </RfField>
          <RfField label="Telefon" optional>
            <span className="control">
              <input value={newPhone} onChange={(event) => setNewPhone(event.target.value)} placeholder="+998" />
            </span>
          </RfField>
        </div>
      )}

      <RfField label="Mahsulot" group>
        <RfSegment
          value={productMode}
          onChange={(next) => {
            setProductMode(next);
            setProductId("");
          }}
          ariaLabel="Mahsulot"
          options={[
            ["stock", "Ombordan"],
            ["custom", "Boshqa mahsulot"],
          ]}
        />
      </RfField>
      {productMode === "stock" ? (
        <RfField label="Ombordagi mahsulot" required help={product ? `Bu filialda: ${product.stock} ${product.unit}` : undefined}>
          <RfSelect
            value={productId}
            onChange={(id) => {
              setProductId(id);
              const p = products.find((x) => x.id === id);
              if (p && currency === "som") setUnitPrice(String(p.price));
            }}
          >
            <option value="">Tanlang</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.stock} {p.unit}
              </option>
            ))}
          </RfSelect>
        </RfField>
      ) : (
        <RfField label="Mahsulot nomi" required>
          <span className="control">
            <input value={productName} onChange={(event) => setProductName(event.target.value)} placeholder="Masalan: iPhone 15 Pro" />
          </span>
        </RfField>
      )}

      <div className="mo-grid-3">
        <RfField label="Soni">
          <span className="control">
            <QtyInput min={1} unit={unit} value={qty} onChange={setQty} />
          </span>
        </RfField>
        <RfField label={currency === "usd" ? `Narx ($, 1 ${unit ?? "dona"})` : `Narx (1 ${unit ?? "dona"})`} required>
          <span className="control">
            <GroupedInput value={unitPrice} onChange={setUnitPrice} decimal={currency === "usd"} />
            <span className="addon">{currency === "usd" ? "$" : "so‘m"}</span>
          </span>
        </RfField>
        <RfField label="Valyuta" group>
          <RfSegment
            value={currency}
            onChange={(next) => {
              setCurrency(next);
              setUnitPrice(next === "som" && product ? String(product.price) : "");
            }}
            ariaLabel="Valyuta"
            options={[
              ["som", "So‘m"],
              ["usd", "$"],
            ]}
          />
        </RfField>
      </div>
      {currency === "usd" && (
        <RfField label="Kurs (1$ = ? so‘m)" required>
          <span className="control">
            <GroupedInput value={usdRate} onChange={setUsdRate} decimal />
          </span>
        </RfField>
      )}
      <p className="mo-total">
        Jami narx: <b className="mono">{formatSom(totalCost)}</b>
        {currency === "usd" && totalUsd > 0 && <span className="mono"> (${totalUsd.toLocaleString("en-US")})</span>}
      </p>

      <div className="rfm-grid-2">
        <RfField label="Boshlang‘ich to‘lov" optional>
          <span className="control">
            <GroupedInput value={initialPayment} onChange={setInitialPayment} />
            <span className="addon">so‘m</span>
          </span>
        </RfField>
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
      </div>
      <RfField label="Izoh" optional>
        <span className="control">
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </span>
      </RfField>
      {error && (
        <div ref={errorRef} className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}
