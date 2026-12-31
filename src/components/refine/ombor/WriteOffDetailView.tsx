"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronLeft, Download, MoreHorizontal, PackageMinus, Pencil, Trash2, X, XCircle } from "lucide-react";
import toast from "@/lib/i18n/toast";
import { totalOf, totalText } from "@/lib/units";
import { formatCompact, formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { WRITE_OFF_REASONS, WRITE_OFF_REASON_LABEL, type WriteOffDetail } from "@/lib/writeOff";
import { RfField, RfModal, RfSelect } from "../RfModal";
import { Hero, exportCsv } from "../xodimlar/shared";
import { CardsToggle, EmptyState, HeroRow, ToolMenu, ToolSearch, useCardsHidden } from "./OmborChrome";
import { writeOffStatusBadge } from "./WriteOffsListView";
import { formatQty, lineTotal, roundQty, sumQty } from "@/lib/qty";
import "../ombor.css";
import "./inventarizatsiya.css";
import { QtyNumberInput } from "../QtyInput";

type BranchProduct = { id: string; name: string; sku: string; unit: string; costPrice: number; price: number; stock: number };

type Line = {
  productId: string | null;
  name: string;
  sku: string | null;
  unit: string;
  qty: number;
  costPrice: number;
  salePrice: number;
};

/**
 * One write-off. While NEW, products are added from the branch's stock and every change saves itself; "Yakunlash"
 * takes the quantities off the branch. Afterwards the page is read only.
 */
export function WriteOffDetailView({
  initialWriteOff,
  branchProducts,
}: {
  initialWriteOff: WriteOffDetail;
  branchProducts: BranchProduct[];
}) {
  const router = useRouter();
  const [writeOff, setWriteOff] = useState(initialWriteOff);
  const [lines, setLines] = useState<Line[]>(initialWriteOff.items);
  const [cardsHidden, toggleCards] = useCardsHidden("hisobdan-chiqarish-hujjat");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editReason, setEditReason] = useState<string>("DAMAGED");
  const [editComment, setEditComment] = useState("");

  const isNew = writeOff.status === "NEW";
  const stockById = useMemo(() => new Map(branchProducts.map((p) => [p.id, p])), [branchProducts]);

  // Lines save themselves shortly after the last change.
  const dirty = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const linesRef = useRef(lines);
  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  async function saveLines() {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (!dirty.current) return true;
    dirty.current = false;
    setSaving(true);
    const res = await fetch(`/api/write-offs/${writeOff.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: linesRef.current.map((l) => ({ productId: l.productId, qty: l.qty })) }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      dirty.current = true;
      toast.error(data.error ?? "Saqlashda xatolik");
      return false;
    }
    if (data.writeOff) setWriteOff(data.writeOff);
    return true;
  }

  function changeLines(next: (prev: Line[]) => Line[]) {
    setLines(next);
    dirty.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(saveLines, 700);
  }

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !isNew) return [];
    return branchProducts
      .filter((p) => p.stock > 0 && (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [query, branchProducts, isNew]);

  // After completion the search filters the lines instead of adding products.
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (isNew || !q) return lines;
    return lines.filter((l) => l.name.toLowerCase().includes(q) || l.sku?.toLowerCase().includes(q));
  }, [lines, query, isNew]);

  function addProduct(p: BranchProduct) {
    changeLines((prev) => {
      const at = prev.findIndex((l) => l.productId === p.id);
      if (at >= 0) return prev.map((l, i) => (i === at ? { ...l, qty: Math.min(p.stock, roundQty(l.qty + 1)) } : l));
      return [
        ...prev,
        { productId: p.id, name: p.name, sku: p.sku, unit: p.unit || "dona", qty: Math.min(1, p.stock), costPrice: p.costPrice, salePrice: p.price },
      ];
    });
    setQuery("");
  }

  const totals = useMemo(
    () => ({
      qty: sumQty(lines),
      cost: lines.reduce((s, l) => s + lineTotal(l.costPrice, l.qty), 0),
      sale: lines.reduce((s, l) => s + lineTotal(l.salePrice, l.qty), 0),
    }),
    [lines],
  );
  const overStock = isNew
    ? lines.filter((l) => l.productId && l.qty > (stockById.get(l.productId)?.stock ?? 0))
    : [];

  async function runAction(action: "complete" | "cancel") {
    if (!(await saveLines())) return;
    setActing(true);
    const res = await fetch(`/api/write-offs/${writeOff.id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    if (data.writeOff) {
      setWriteOff(data.writeOff);
      setLines(data.writeOff.items);
    }
    setCompleteOpen(false);
    setCancelOpen(false);
    toast.success(action === "complete" ? "Mahsulotlar hisobdan chiqarildi" : "Hujjat rad etildi");
    router.refresh();
  }

  async function confirmDelete() {
    setActing(true);
    dirty.current = false;
    const res = await fetch(`/api/write-offs/${writeOff.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success("Hujjat o‘chirildi");
    router.push("/admin/ombor/hisobdan-chiqarish");
  }

  function openEdit() {
    setEditName(writeOff.name);
    setEditReason(writeOff.reason);
    setEditComment(writeOff.comment ?? "");
    setEditOpen(true);
  }

  async function saveEdit() {
    setActing(true);
    const res = await fetch(`/api/write-offs/${writeOff.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editName, reason: editReason, comment: editComment }),
    });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Saqlashda xatolik");
      return;
    }
    if (data.writeOff) setWriteOff(data.writeOff);
    setEditOpen(false);
  }

  const goods = totalOf(lines);

  function exportRows() {
    exportCsv(
      `hisobdan-chiqarish-${writeOff.code}.csv`,
      ["Nomi", "Artikul", "Birlik", "Miqdor", "Tan narx", "Sotuv narx", "Tan narxda jami"],
      lines.map((l) => [l.name, l.sku ?? "", l.unit, l.qty, l.costPrice, l.salePrice, lineTotal(l.costPrice, l.qty)]),
    );
  }

  return (
    <div className="sv-page xd-page inv-page">
      <div className="wo-title">
        <div className="wo-title-row">
          <Link href="/admin/ombor/hisobdan-chiqarish" className="btn btn-ghost btn-sm" aria-label="Ro‘yxatga qaytish">
            <ChevronLeft className="ic" size={16} />
            Hisobdan chiqarish
          </Link>
          <span className="mono t-caption">#{writeOff.code}</span>
          {writeOffStatusBadge(writeOff.status)}
          {saving && <span className="t-caption">Saqlanmoqda…</span>}
        </div>
        <h1>{writeOff.name}</h1>
        <div className="wo-meta">
          <span>
            Filial: <b>{writeOff.branchName}</b>
          </span>
          <span>
            Sabab: <b>{WRITE_OFF_REASON_LABEL[writeOff.reason]}</b>
          </span>
          <span>
            Yaratdi: <b>{writeOff.createdByName}</b> · {formatDateTime(writeOff.createdAt)}
          </span>
          {writeOff.completedAt && (
            <span>
              Yakunladi: <b>{writeOff.completedByName}</b> · {formatDateTime(writeOff.completedAt)}
            </span>
          )}
        </div>
      </div>

      <HeroRow id="wo-doc-kpis" hidden={cardsHidden}>
        <Hero tone="primary" label="Pozitsiyalar" value={formatNumber(lines.length)} unit="xil" foot={goods.unit === null ? "Turli birliklarda" : <>{totalText(goods)} mahsulot</>} />
        <Hero tone="secondary" label="Tan narxda" value={formatCompact(totals.cost)} unit="UZS" foot="Ombor uchun zarar" />
        <Hero tone="brand" label="Sotuv narxida" value={formatCompact(totals.sale)} unit="UZS" foot="Yo‘qotilgan savdo" />
      </HeroRow>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <div className="wo-add">
            <ToolSearch
              value={query}
              onChange={setQuery}
              onEnter={() => suggestions[0] && addProduct(suggestions[0])}
              placeholder={isNew ? `«${writeOff.branchName}» filialidan mahsulot qo‘shish: nomi yoki artikuli` : "Mahsulot qidirish"}
              label={isNew ? "Mahsulot qo‘shish" : "Mahsulot qidirish"}
            />
            {suggestions.length > 0 && (
              <div className="menu wo-suggest" role="listbox">
                {suggestions.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className="menu-item"
                    onClick={() => addProduct(p)}
                    onKeyDown={(e) => e.key === "Escape" && setQuery("")}
                  >
                    <div className="sv-cell" style={{ flex: 1 }}>
                      <b>{p.name}</b>
                      <span className="mono">
                        {p.sku} · Mavjud: {formatQty(p.stock)} {p.unit}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <CardsToggle hidden={cardsHidden} onToggle={toggleCards} controls="wo-doc-kpis" />
          <ToolMenu
            label="Boshqa amallar"
            icon={<MoreHorizontal size={22} strokeWidth={1.8} />}
            items={[
              isNew && { label: "Tahrirlash", icon: Pencil, onClick: openEdit },
              lines.length > 0 && { label: "Yuklab olish", icon: Download, onClick: exportRows },
              isNew && { label: "Rad etish", icon: XCircle, onClick: () => setCancelOpen(true), sep: true },
              writeOff.status !== "COMPLETED" && {
                label: "O‘chirish",
                icon: Trash2,
                danger: true,
                sep: !isNew,
                onClick: () => setDeleteOpen(true),
              },
            ]}
          />
          {isNew && (
            <button
              type="button"
              className={`btn btn-primary btn-lg${acting ? " is-loading" : ""}`}
              disabled={acting || lines.length === 0}
              onClick={() => setCompleteOpen(true)}
            >
              <CheckCircle2 className="ic" size={18} />
              Hisobdan chiqarish
            </button>
          )}
        </div>

        {shown.length === 0 ? (
          <EmptyState
            icon={PackageMinus}
            title={lines.length === 0 ? "Hali mahsulot qo‘shilmagan" : "Mahsulot topilmadi"}
            text={
              lines.length === 0
                ? isNew
                  ? "Yuqoridagi qidiruvdan mahsulot nomi yoki artikulini yozing."
                  : "Bu hujjatda mahsulot yo‘q."
                : "Qidiruvni o‘zgartirib ko‘ring."
            }
          />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mahsulot</th>
                  {isNew && <th className="r">Mavjud</th>}
                  <th className="r">Miqdor</th>
                  <th className="r">Tan narx</th>
                  <th className="r">Sotuv narx</th>
                  <th className="r">Tan narxda jami</th>
                  {isNew && <th className="om-col-act" aria-label="Amallar" />}
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => {
                  const have = l.productId ? (stockById.get(l.productId)?.stock ?? 0) : 0;
                  const over = isNew && l.qty > have;
                  return (
                    <tr key={l.productId ?? l.name}>
                      <td>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">{l.name}</b>
                          {l.sku && <span className="mono">{l.sku}</span>}
                        </div>
                      </td>
                      {isNew && (
                        <td className="r mono">
                          {formatQty(have)} {l.unit}
                        </td>
                      )}
                      <td className="r">
                        {isNew ? (
                          <span className={`control control-sm wo-qty${over ? " is-error" : ""}`}>
                            <QtyNumberInput
                              max={have || undefined}
                              unit={l.unit}
                              value={l.qty}
                              aria-label={`${l.name}: miqdor`}
                              onChange={(qty) =>
                                changeLines((prev) => prev.map((x) => (x.productId === l.productId ? { ...x, qty } : x)))
                              }
                            />
                          </span>
                        ) : (
                          <span className="mono">
                            {formatQty(l.qty)} {l.unit}
                          </span>
                        )}
                      </td>
                      <td className="r mono">{formatSom(l.costPrice)}</td>
                      <td className="r mono">{formatSom(l.salePrice)}</td>
                      <td className="r mono strong">{formatSom(lineTotal(l.costPrice, l.qty))}</td>
                      {isNew && (
                        <td className="om-col-act r">
                          <button
                            type="button"
                            className="row-act"
                            aria-label={`${l.name}: olib tashlash`}
                            title="Olib tashlash"
                            onClick={() => changeLines((prev) => prev.filter((x) => x.productId !== l.productId))}
                          >
                            <X className="ic" size={18} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {writeOff.comment && <div className="wo-comment">Izoh: {writeOff.comment}</div>}
      </div>

      <RfModal
        open={completeOpen}
        onClose={() => setCompleteOpen(false)}
        busy={acting}
        width={460}
        title="Mahsulotlarni hisobdan chiqarasizmi?"
        icon={<CheckCircle2 className="ic" size={20} />}
        iconTone="warning"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCompleteOpen(false)} disabled={acting}>
              Bekor qilish
            </button>
            <button
              type="button"
              className={`btn btn-primary${acting ? " is-loading" : ""}`}
              onClick={() => runAction("complete")}
              disabled={acting || overStock.length > 0}
            >
              Hisobdan chiqarish
            </button>
          </>
        }
      >
        <p className="t-body-sm">
          «{writeOff.branchName}» filialidan {totalText(goods)} mahsulot ({formatSom(totals.cost)} tan narxda)
          ombordan chiqariladi. Yakunlangan hujjatni o‘zgartirib bo‘lmaydi.
        </p>
        {overStock.length > 0 && (
          <div className="alert alert-danger rfm-alert" role="alert">
            <p>
              Filialda yetarli emas: {overStock.map((l) => l.name).join(", ")}. Miqdorni kamaytiring.
            </p>
          </div>
        )}
      </RfModal>

      <RfModal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        busy={acting}
        width={440}
        title="Hujjatni rad etasizmi?"
        icon={<XCircle className="ic" size={20} />}
        iconTone="warning"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCancelOpen(false)} disabled={acting}>
              Yo‘q
            </button>
            <button type="button" className={`btn btn-primary${acting ? " is-loading" : ""}`} onClick={() => runAction("cancel")} disabled={acting}>
              Rad etish
            </button>
          </>
        }
      >
        <p className="t-body-sm">Hujjat yopiladi, ombor qoldig‘i o‘zgarmaydi.</p>
      </RfModal>

      <RfModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        busy={acting}
        width={440}
        title="Hujjatni o‘chirasizmi?"
        icon={<Trash2 className="ic" size={20} />}
        iconTone="danger"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteOpen(false)} disabled={acting}>
              Bekor qilish
            </button>
            <button type="button" className={`btn btn-danger${acting ? " is-loading" : ""}`} onClick={confirmDelete} disabled={acting}>
              O‘chirish
            </button>
          </>
        }
      >
        <p className="t-body-sm">«{writeOff.name}» o‘chiriladi. Bu amalni ortga qaytarib bo‘lmaydi.</p>
      </RfModal>

      <RfModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        busy={acting}
        onSubmit={saveEdit}
        width={480}
        title="Hujjatni tahrirlash"
        icon={<Pencil className="ic" size={20} />}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setEditOpen(false)} disabled={acting}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary${acting ? " is-loading" : ""}`} disabled={acting}>
              Saqlash
            </button>
          </>
        }
      >
        <RfField label="Nomi">
          <span className="control">
            <input value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={120} />
          </span>
        </RfField>
        <RfField label="Sabab">
          <RfSelect value={editReason} onChange={setEditReason}>
            {WRITE_OFF_REASONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </RfSelect>
        </RfField>
        <RfField label="Izoh" optional>
          <span className="control">
            <input value={editComment} onChange={(e) => setEditComment(e.target.value)} maxLength={1000} />
          </span>
        </RfField>
      </RfModal>
    </div>
  );
}
