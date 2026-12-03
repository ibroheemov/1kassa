"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Filter,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { formatCompact, formatDate, formatNumber, formatSom } from "@/lib/format";
import type { SupplierOrderListRow } from "@/lib/supplierOrder";
import { RfDrawer, RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import "../sotuvlar.css";
import "../ombor.css";
import "./inventarizatsiya.css";

type SupplierOption = { id: string; name: string; markupPercent: number };
type BranchOption = { id: string; name: string };
type StatusFilter = "all" | "DRAFT" | "ORDERED" | "PARTIAL" | "RECEIVED" | "CANCELED";

type ParsedFileItem = {
  sku?: string;
  productName: string;
  orderedQty: number;
  costPrice: number;
  costUsd?: number;
  salePrice?: number;
};

const STATUS_TABS: [StatusFilter, string][] = [
  ["all", "Barchasi"],
  ["DRAFT", "Qoralama"],
  ["ORDERED", "Buyurtmada"],
  ["RECEIVED", "Qabul qilingan"],
  ["CANCELED", "Bekor qilingan"],
];

const PAGE_SIZES = [10, 20, 50];

function defaultOrderNameClient() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `Buyurtma ${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function todayIsoDate() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function statusBadge(status: SupplierOrderListRow["status"]) {
  if (status === "RECEIVED") {
    return (
      <span className="badge badge-success">
        <span className="bd" />
        Qabul qilingan
      </span>
    );
  }
  if (status === "PARTIAL") {
    return (
      <span className="badge badge-warning">
        <span className="bd" />
        Qisman qabul
      </span>
    );
  }
  if (status === "ORDERED") {
    return (
      <span className="badge badge-info">
        <span className="bd" />
        Buyurtma berilgan
      </span>
    );
  }
  if (status === "CANCELED") {
    return (
      <span className="badge badge-danger">
        <span className="bd" />
        Bekor qilingan
      </span>
    );
  }
  return (
    <span className="badge">
      <span className="bd" />
      Qoralama
    </span>
  );
}

export function paymentBadge(status: SupplierOrderListRow["paymentStatus"]) {
  if (status === "PAID") return <span className="badge badge-success">To‘langan</span>;
  if (status === "PARTIAL") return <span className="badge badge-warning">Qisman</span>;
  return <span className="badge badge-danger">To‘lanmagan</span>;
}

export function SupplierOrdersListView({
  initialOrders,
  suppliers,
  branches,
  activeBranchId,
  storeUsdRate,
}: {
  initialOrders: SupplierOrderListRow[];
  suppliers: SupplierOption[];
  branches: BranchOption[];
  activeBranchId: string | null;
  storeUsdRate: number | null;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<SupplierOrderListRow[]>(initialOrders);
  const [query, setQuery] = useState("");
  const [statusTab, setStatusTab] = useState<StatusFilter>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [supplierFilter, setSupplierFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Create drawer
  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [branchId, setBranchId] = useState(activeBranchId ?? branches[0]?.id ?? "");
  const [orderName, setOrderName] = useState(defaultOrderNameClient);
  const [fromFile, setFromFile] = useState<"no" | "yes">("no");
  const [expectedDate, setExpectedDate] = useState(todayIsoDate);
  const [currency, setCurrency] = useState<"som" | "usd">("som");
  const [usdRateInput, setUsdRateInput] = useState(storeUsdRate ? String(storeUsdRate) : "");
  const [note, setNote] = useState("");
  const [fileItems, setFileItems] = useState<ParsedFileItem[]>([]);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<SupplierOrderListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!createOpen) return;
    fetch("/api/usd-rate")
      .then((res) => res.json())
      .then((d) => {
        const rate = d.rate?.rate;
        if (rate) setUsdRateInput((prev) => prev || String(rate));
      })
      .catch(() => {});
  }, [createOpen]);

  async function refreshOrders() {
    const res = await fetch("/api/supplier-orders");
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusTab !== "all" && o.status !== statusTab) return false;
      if (supplierFilter && o.supplierId !== supplierFilter) return false;
      if (branchFilter && o.branchId !== branchFilter) return false;
      if (paymentFilter && o.paymentStatus !== paymentFilter) return false;
      if (q) {
        const hit =
          o.code.toLowerCase().includes(q) ||
          o.name.toLowerCase().includes(q) ||
          o.supplierName.toLowerCase().includes(q) ||
          o.branchName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [orders, statusTab, supplierFilter, branchFilter, paymentFilter, query]);

  const totals = useMemo(() => {
    const active = orders.filter((o) => o.status !== "CANCELED");
    const received = orders.filter((o) => o.status === "RECEIVED").length;
    const totalSum = active.reduce((sum, o) => sum + o.totalCost, 0);
    const unpaidSum = active.reduce((sum, o) => sum + Math.max(0, o.totalCost - o.paidAmount), 0);
    const awaiting = orders.filter((o) => o.status === "DRAFT" || o.status === "ORDERED" || o.status === "PARTIAL").length;
    return { count: orders.length, awaiting, received, totalSum, unpaidSum };
  }, [orders]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const anyFilter = Boolean(query || statusTab !== "all" || supplierFilter || branchFilter || paymentFilter);

  function resetFilters() {
    setQuery("");
    setStatusTab("all");
    setSupplierFilter("");
    setBranchFilter("");
    setPaymentFilter("");
    setPage(1);
  }

  function openCreateDrawer() {
    setSupplierId(suppliers[0]?.id ?? "");
    setBranchId(activeBranchId ?? branches[0]?.id ?? "");
    setOrderName(defaultOrderNameClient());
    setFromFile("no");
    setExpectedDate(todayIsoDate());
    setCurrency("som");
    setNote("");
    setFileItems([]);
    setFileName("");
    setFileError("");
    setCreateError("");
    setCreateOpen(true);
  }

  async function downloadOrderTemplate() {
    const XLSX = await import("xlsx");
    const rows = [
      { "Shtrix-kod": "100001", "Mahsulot nomi": "Namuna mahsulot", Miqdori: 10, "Kelish narxi": 120000, "Sotuv narxi": 150000 },
    ];
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 16 }, { wch: 28 }, { wch: 12 }, { wch: 16 }, { wch: 16 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Buyurtma");
    XLSX.writeFile(book, "buyurtma-shablon.xlsx");
  }

  async function handleOrderFile(file: File) {
    setFileError("");
    setFileName(file.name);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (json.length === 0) {
        setFileError("Fayl bo‘sh");
        return;
      }
      const headers = Object.keys(json[0]);
      const skuKey = headers.find((h) => /shtrix|barcode|sku|kod/i.test(h));
      const nameKey = headers.find((h) => /nom|name|mahsulot/i.test(h)) ?? headers[0];
      const qtyKey = headers.find((h) => /miqdor|soni|qty|count/i.test(h)) ?? headers[1];
      const costKey = headers.find((h) => /kelish|tan|cost|xarid/i.test(h));
      const saleKey = headers.find((h) => /sotuv|sale|price/i.test(h));

      const parsed: ParsedFileItem[] = json
        .map((r) => {
          const sku = skuKey ? String(r[skuKey] ?? "").trim() : undefined;
          const productName = String(r[nameKey] ?? "").trim() || sku || "";
          const orderedQty = Math.max(1, Math.round(Number(r[qtyKey] ?? 1)));
          const costVal = costKey ? Math.max(0, Number(r[costKey] ?? 0)) : 0;
          const salePrice = saleKey ? Math.max(0, Math.round(Number(r[saleKey] ?? 0))) : 0;
          if (!productName) return null;
          return {
            sku,
            productName,
            orderedQty,
            costPrice: currency === "som" ? Math.round(costVal) : 0,
            costUsd: currency === "usd" ? costVal : undefined,
            salePrice,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (parsed.length === 0) {
        setFileError("Fayldan mahsulotlar o‘qilmadi");
        return;
      }
      setFileItems(parsed);
    } catch {
      setFileError("Faylni o‘qib bo‘lmadi (.xlsx, .xls, .csv)");
    }
  }

  async function submitCreate() {
    if (!supplierId) {
      setCreateError("Yetkazib beruvchini tanlang");
      return;
    }
    if (!branchId) {
      setCreateError("Do‘konni tanlang");
      return;
    }
    if (!expectedDate) {
      setCreateError("Qabul qilish sanasini tanlang");
      return;
    }
    if (currency === "usd" && !(Number(usdRateInput) > 0)) {
      setCreateError("Dollar kursini kiriting");
      return;
    }

    setCreating(true);
    setCreateError("");
    const res = await fetch("/api/supplier-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId,
        branchId,
        name: orderName.trim() || defaultOrderNameClient(),
        expectedDate,
        currency,
        usdRate: currency === "usd" ? Number(usdRateInput) : undefined,
        fromFile: fromFile === "yes",
        note: note.trim() || undefined,
        items: fromFile === "yes" ? fileItems : [],
      }),
    });
    const data = await res.json().catch(() => ({}));
    setCreating(false);
    if (!res.ok) {
      setCreateError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCreateOpen(false);
    toast.success("Buyurtma yaratildi");
    router.push(`/admin/yangi-dizayn/ombor/buyurtmalar/${data.id}`);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await fetch(`/api/supplier-orders/${deleteTarget.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setDeleting(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success("Buyurtma o‘chirildi");
    setDeleteTarget(null);
    await refreshOrders();
  }

  async function exportOrdersExcel() {
    const XLSX = await import("xlsx");
    const rows = filtered.map((o) => ({
      ID: o.code,
      Nomi: o.name,
      "Yetkazib beruvchi": o.supplierName,
      Filial: o.branchName,
      "Mahsulotlar soni": o.itemCount,
      "Buyurtma miqdori": o.orderedQty,
      "Qabul qilingan": o.receivedQty,
      "Summa (so'm)": o.totalCost,
      "To'langan (so'm)": o.paidAmount,
      Holat: o.status,
      "Qabul sanasi": o.expectedDate ? formatDate(o.expectedDate) : "",
      Yaratilgan: formatDate(o.createdAt),
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [
      { wch: 12 }, { wch: 26 }, { wch: 22 }, { wch: 18 }, { wch: 14 },
      { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
    ];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Buyurtmalar");
    XLSX.writeFile(book, `taminotchi-buyurtmalari-${todayIsoDate()}.xlsx`);
  }

  return (
    <div className="sv-page inv-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Buyurtmalar</h1>
          <p className="t-body-sm">Yetkazib beruvchilarga buyurtmalar, tovar qabuli va hisob-kitob</p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-primary btn-lg" onClick={openCreateDrawer}>
            <Plus className="ic" size={18} />
            Yangi buyurtma
          </button>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="ord-empty-box">
          <span className="ic-tile lg">
            <ClipboardList className="ic" size={24} />
          </span>
          <h3 className="t-h3">Buyurtmalar qo‘shishni boshlang</h3>
          <p className="t-body-sm">Yangi buyurtma yaratish uchun quyidagi tugmani bosing</p>
          <button type="button" className="btn btn-primary btn-lg" onClick={openCreateDrawer}>
            <Plus className="ic" size={18} />
            Yangi buyurtma
          </button>
        </div>
      ) : (
        <>
          <div className="sv-kpis">
            <div className="card kpi sv-kpi sv-hero sv-hero-primary">
              <div className="sv-kpi-body">
                <span className="kpi-label">Jami buyurtmalar</span>
                <span className="kpi-val">{formatNumber(totals.count)}<small>ta</small></span>
                <span className="kpi-foot">{totals.awaiting} ta kutilmoqda</span>
              </div>
            </div>
            <div className="card kpi sv-kpi sv-hero sv-hero-secondary">
              <div className="sv-kpi-body">
                <span className="kpi-label">Buyurtmalar summasi</span>
                <span className="kpi-val">{formatCompact(totals.totalSum)}<small>UZS</small></span>
                <span className="kpi-foot">Bekor qilinganlardan tashqari</span>
              </div>
            </div>
            <div className="card kpi sv-kpi sv-hero sv-hero-success">
              <div className="sv-kpi-body">
                <span className="kpi-label">Qabul qilingan</span>
                <span className="kpi-val">{formatNumber(totals.received)}<small>ta</small></span>
                <span className="kpi-foot">Omborga kirim qilingan</span>
              </div>
            </div>
            <div className="card kpi sv-kpi sv-hero sv-hero-brand">
              <div className="sv-kpi-body">
                <span className="kpi-label">To‘lanmagan qoldiq</span>
                <span className="kpi-val">{formatCompact(totals.unpaidSum)}<small>UZS</small></span>
                <span className="kpi-foot">Qarz va kutilayotgan to‘lovlar</span>
              </div>
            </div>
          </div>

          <div className="card sv-card">
            <div className="tbl-bar sv-bar">
              <div className="control control-soft control-lg sv-search">
                <Search className="ic" size={16} />
                <input
                  placeholder="ID, nom, yetkazib beruvchi"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <button
                type="button"
                className={`btn btn-secondary btn-lg${filtersOpen ? " om-active" : ""}`}
                onClick={() => setFiltersOpen((v) => !v)}
              >
                <Filter className="ic" size={16} />
                Filtrlar
                <ChevronDown className="ic" size={14} />
              </button>
              {anyFilter && (
                <button type="button" className="btn btn-ghost" onClick={resetFilters}>
                  <X className="ic" size={14} />
                  Tozalash
                </button>
              )}
              <span className="grow" />
              <div className="seg om-status" role="tablist" aria-label="Buyurtma holati">
                {STATUS_TABS.map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    role="tab"
                    aria-selected={statusTab === key}
                    className={statusTab === key ? "is-active" : ""}
                    onClick={() => {
                      setStatusTab(key);
                      setPage(1);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filtersOpen && (
              <div className="inv-filters">
                <label className="field">
                  <span className="label">Yetkazib beruvchi</span>
                  <RfSelect value={supplierFilter} onChange={(v) => { setSupplierFilter(v); setPage(1); }}>
                    <option value="">Barchasi</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </RfSelect>
                </label>
                <label className="field">
                  <span className="label">Filial</span>
                  <RfSelect value={branchFilter} onChange={(v) => { setBranchFilter(v); setPage(1); }}>
                    <option value="">Barchasi</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </RfSelect>
                </label>
                <label className="field">
                  <span className="label">To‘lov holati</span>
                  <RfSelect value={paymentFilter} onChange={(v) => { setPaymentFilter(v); setPage(1); }}>
                    <option value="">Barchasi</option>
                    <option value="UNPAID">To‘lanmagan</option>
                    <option value="PARTIAL">Qisman to‘langan</option>
                    <option value="PAID">To‘langan</option>
                  </RfSelect>
                </label>
                <div className="inv-filters-acts">
                  <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
                    Filtrlarni tozalash
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setFiltersOpen(false)}>
                    Yopish
                  </button>
                </div>
              </div>
            )}

            {filtered.length === 0 ? (
              <div className="empty">
                <h4>Buyurtma topilmadi</h4>
                <p>Qidiruv yoki filtrlarni o‘zgartirib ko‘ring.</p>
                <button type="button" className="btn btn-outline" onClick={resetFilters}>
                  Filtrlarni tozalash
                </button>
              </div>
            ) : (
              <div className="tbl-wrap">
                <table className="tbl sv-tbl">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Nomi</th>
                      <th>Yetkazib beruvchi</th>
                      <th>Filial</th>
                      <th>Mahsulotlar</th>
                      <th className="r">Summa</th>
                      <th>To‘lov</th>
                      <th>Holat</th>
                      <th>Qabul sanasi</th>
                      <th className="r">Harakat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((row) => {
                      const canDelete = row.status === "DRAFT" || row.status === "CANCELED";
                      return (
                        <tr key={row.id}>
                          <td className="mono">{row.code}</td>
                          <td>
                            <Link href={`/admin/yangi-dizayn/ombor/buyurtmalar/${row.id}`} className="strong">
                              {row.name}
                            </Link>
                          </td>
                          <td>{row.supplierName}</td>
                          <td>{row.branchName}</td>
                          <td>
                            <div className="sv-cell">
                              <b>{row.itemCount} xil</b>
                              <span className="mono">{row.receivedQty} / {row.orderedQty} dona</span>
                            </div>
                          </td>
                          <td className="r">
                            <div className="sv-cell sv-amount">
                              <b className="mono">{formatSom(row.totalCost)}</b>
                              {row.currency === "usd" && row.totalUsd > 0 && (
                                <span className="mono">${row.totalUsd.toLocaleString("en-US")}</span>
                              )}
                            </div>
                          </td>
                          <td>{paymentBadge(row.paymentStatus)}</td>
                          <td>{statusBadge(row.status)}</td>
                          <td className="mono">{row.expectedDate ? formatDate(row.expectedDate) : "—"}</td>
                          <td className="r">
                            <button
                              type="button"
                              className="btn btn-icon btn-danger-soft"
                              disabled={!canDelete}
                              title={canDelete ? "O‘chirish" : "Qabul qilingan buyurtmani o‘chirib bo‘lmaydi"}
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className="ic" size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="sv-foot">
              <div className="om-foot-start">
                <span className="t-caption">Jami {filtered.length} ta buyurtma</span>
                {pageCount > 1 && (
                  <nav className="pager" aria-label="Sahifalar">
                    <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                      <ChevronLeft className="ic" size={16} />
                    </button>
                    <span className="t-caption mono" style={{ padding: "0 8px" }}>
                      {currentPage} / {pageCount}
                    </span>
                    <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
                      <ChevronRight className="ic" size={16} />
                    </button>
                  </nav>
                )}
              </div>
              <div className="om-foot-end">
                <button type="button" className="btn btn-outline" onClick={exportOrdersExcel}>
                  <Download className="ic" size={16} />
                  Yuklab olish
                </button>
                <div className="control control-soft om-size">
                  <select
                    aria-label="Sahifadagi qatorlar soni"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                  >
                    {PAGE_SIZES.map((s) => (
                      <option key={s} value={s}>{s} qator</option>
                    ))}
                  </select>
                  <ChevronDown className="ic" size={14} />
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {createOpen && (
        <RfDrawer
          onClose={() => !creating && setCreateOpen(false)}
          onSubmit={submitCreate}
          title="Yangi buyurtma"
          width={620}
          className="rfm-xl"
          busy={creating}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setCreateOpen(false)} disabled={creating}>
                Bekor qilish
              </button>
              <button
                type="submit"
                className={`btn btn-primary${creating ? " is-loading" : ""}`}
                disabled={creating || !supplierId || !branchId || !expectedDate}
              >
                Yaratish
              </button>
            </>
          }
        >
          <div className="rfm-grid-2">
            <RfField
              label="Yetkazib beruvchi"
              required
              help={
                suppliers.length === 0 ? (
                  <Link href="/admin/yangi-dizayn/yetkazib-beruvchilar">Avval yetkazib beruvchi qo‘shing</Link>
                ) : undefined
              }
            >
              <RfSelect value={supplierId} onChange={setSupplierId}>
                <option value="">Yetkazib beruvchini tanlang</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </RfSelect>
            </RfField>

            <RfField label="Do‘kon" required>
              <RfSelect value={branchId} onChange={setBranchId}>
                <option value="">Do‘konni tanlang</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </RfSelect>
            </RfField>
          </div>

          <div className="rfm-grid-2">
            <RfField label="Nomi">
              <span className="control">
                <input
                  value={orderName}
                  onChange={(e) => setOrderName(e.target.value)}
                  placeholder="Nomini kiriting"
                />
              </span>
            </RfField>

            <RfField label="Qabul qilish sanasi" required>
              <span className="control">
                <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
              </span>
            </RfField>
          </div>

          <div className="rfm-grid-2">
            <RfField label="Fayldan buyurtma" group>
              <RfSegment
                value={fromFile}
                onChange={setFromFile}
                ariaLabel="Fayldan buyurtma"
                options={[
                  ["yes", "Ha"],
                  ["no", "Yo‘q"],
                ]}
              />
            </RfField>

            <RfField label="Valyuta" group>
              <RfSegment
                value={currency}
                onChange={setCurrency}
                ariaLabel="Buyurtma valyutasi"
                options={[
                  ["som", "So‘m"],
                  ["usd", "Dollar"],
                ]}
              />
            </RfField>
          </div>

          {currency === "usd" && (
            <RfField label="Dollar kursi (1$ = ? so‘m)" required>
              <span className="control">
                <input
                  type="number"
                  step="any"
                  value={usdRateInput}
                  onChange={(e) => setUsdRateInput(e.target.value)}
                  placeholder="12800"
                />
                <span className="addon">so‘m</span>
              </span>
            </RfField>
          )}

          {fromFile === "yes" && (
            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="sv-section-h">
                <span className="label">Excel / CSV fayl</span>
                <button type="button" className="btn-link t-caption" onClick={downloadOrderTemplate}>
                  <FileSpreadsheet className="ic" size={14} style={{ display: "inline", marginRight: 4 }} />
                  Shablonni yuklab olish
                </button>
              </div>
              <label className="upload">
                <span className="up-ic"><Upload className="ic" size={20} /></span>
                <b className="t-label">{fileName || "Faylni tanlash yoki shu yerga tashlash"}</b>
                <span className="t-caption">.xlsx, .xls, .csv</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="sr"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleOrderFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
              {fileItems.length > 0 && (
                <p className="help is-success">{fileItems.length} ta mahsulot qatori tayyor</p>
              )}
              {fileError && <p className="help is-error">{fileError}</p>}
            </div>
          )}

          <RfField label="Eslatma" optional>
            <span className="control ta">
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Yetkazib berish yoki to‘lov bo‘yicha izoh"
              />
            </span>
          </RfField>

          {createError && (
            <div className="alert alert-danger" role="alert">
              <p>{createError}</p>
            </div>
          )}
        </RfDrawer>
      )}

      {deleteTarget && (
        <RfModal
          open
          onClose={() => !deleting && setDeleteTarget(null)}
          busy={deleting}
          icon={<Trash2 className="ic" size={20} />}
          iconTone="danger"
          title="Buyurtmani o‘chirish"
          description="Bu buyurtma butunlay o‘chiriladi."
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Bekor qilish
              </button>
              <button type="button" className={`btn btn-danger${deleting ? " is-loading" : ""}`} onClick={confirmDelete} disabled={deleting}>
                Ha, o‘chirish
              </button>
            </>
          }
        >
          <p className="t-body-sm">{deleteTarget.name} ({deleteTarget.supplierName})</p>
        </RfModal>
      )}
    </div>
  );
}
