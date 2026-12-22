"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown10,
  ArrowDownAZ,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ListOrdered,
  PackageX,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { Hero } from "./xodimlar/shared";
import { CardsToggle, EmptyState, HeroRow, RowMenu, ToolMenu, ToolSearch, useCardsHidden } from "./ombor/OmborChrome";
import "./kategoriyalar.css";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { CATEGORY_COLORS, CATEGORY_ICON_KEYS, compareCategories, type CategoryColor, type CategoryIconKey } from "@/lib/categories";

export type CategoryRow = {
  id: string;
  name: string;
  productCount: number;
  icon: string | null;
  color: string | null;
  sortOrder: number;
  isPinned: boolean;
};

type SortKey = "manual" | "name-asc" | "name-desc" | "count-desc" | "count-asc";

const SORT_OPTIONS: [SortKey, string][] = [
  ["manual", "O‘zim tartiblagan"],
  ["name-asc", "Nomi: A → Z"],
  ["name-desc", "Nomi: Z → A"],
  ["count-desc", "Mahsulotlar: ko‘pdan kamga"],
  ["count-asc", "Mahsulotlar: kamdan ko‘pga"],
];

async function readError(res: Response) {
  const data = await res.json().catch(() => ({}));
  return (data.error as string | undefined) ?? "Xatolik yuz berdi";
}

export function KategoriyalarView({
  initialCategories,
  totalProducts,
  uncategorized,
}: {
  initialCategories: CategoryRow[];
  totalProducts: number;
  uncategorized: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("manual");
  const [cardsHidden, toggleCards] = useCardsHidden("kategoriyalar");

  // Add / rename modal: `editing` null means "add".
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<CategoryIconKey>("tag");
  const [color, setColor] = useState<CategoryColor | null>(null);
  const [actionError, setActionError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CategoryRow | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? initialCategories.filter((c) => c.name.toLowerCase().includes(q)) : [...initialCategories];
    list.sort((a, b) => {
      switch (sortKey) {
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "count-desc":
          return b.productCount - a.productCount || a.name.localeCompare(b.name);
        case "count-asc":
          return a.productCount - b.productCount || a.name.localeCompare(b.name);
        case "name-asc":
          return a.name.localeCompare(b.name);
        default:
          return compareCategories(a, b);
      }
    });
    return list;
  }, [initialCategories, query, sortKey]);

  const emptyCount = initialCategories.filter((c) => c.productCount === 0).length;
  const maxCount = Math.max(1, ...initialCategories.map((c) => c.productCount));

  // The till's and storefront's order. Rows move within their own group: pinned ones always stay on top.
  const ordered = useMemo(() => [...initialCategories].sort(compareCategories), [initialCategories]);
  const canMove = sortKey === "manual" && !query.trim();
  const neighbour = (c: CategoryRow, step: -1 | 1) => {
    const other = ordered[ordered.findIndex((x) => x.id === c.id) + step];
    return other && other.isPinned === c.isPinned ? other : null;
  };

  async function send(url: string, method: string, body: unknown) {
    setActionError("");
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) setActionError(await readError(res));
    router.refresh();
  }

  function move(category: CategoryRow, step: -1 | 1) {
    const other = neighbour(category, step);
    if (!other) return;
    const ids = ordered.map((c) => (c.id === category.id ? other.id : c.id === other.id ? category.id : c.id));
    void send("/api/categories/reorder", "POST", { ids });
  }

  function openAdd() {
    setEditing(null);
    setName("");
    setIcon("tag");
    setColor(null);
    setFormError("");
    setFormOpen(true);
  }

  function openEdit(category: CategoryRow) {
    setEditing(category);
    setName(category.name);
    setIcon((category.icon as CategoryIconKey | null) ?? "tag");
    setColor(category.color as CategoryColor | null);
    setFormError("");
    setFormOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError("Nomini kiriting");
      return;
    }
    setSaving(true);
    setFormError("");
    const res = await fetch(editing ? `/api/categories/${editing.id}` : "/api/categories", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed, icon, color }),
    });
    setSaving(false);
    if (!res.ok) {
      setFormError(editing && res.status >= 500 ? "Bu nomdagi kategoriya allaqachon mavjud" : await readError(res));
      return;
    }
    setFormOpen(false);
    router.refresh();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");
    const res = await fetch(`/api/categories/${deleteTarget.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!res.ok) {
      setDeleteError(await readError(res));
      return;
    }
    setDeleteTarget(null);
    router.refresh();
  }

  return (
    <div className="sv-page xd-page">
      <HeroRow id="kt-kpis" hidden={cardsHidden}>
        <Hero tone="primary" label="Kategoriyalar" value={initialCategories.length} unit="ta" foot="Do‘kondagi barcha kategoriyalar" />
        <Hero
          tone="info"
          label="Kategoriyalangan mahsulotlar"
          value={totalProducts - uncategorized}
          unit={`/ ${totalProducts}`}
          foot={uncategorized > 0 ? `${uncategorized} ta mahsulot kategoriyasiz` : "Barcha mahsulotlarda kategoriya bor"}
        />
        <Hero tone="secondary" label="Bo‘sh kategoriyalar" value={emptyCount} unit="ta" foot="Hali mahsulot biriktirilmagan" />
      </HeroRow>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <ToolSearch value={query} onChange={setQuery} placeholder="Kategoriya nomi" label="Kategoriya qidirish" />
          <ToolMenu
            label="Tartiblash"
            icon={<ArrowUpDown size={22} strokeWidth={1.8} />}
            items={SORT_OPTIONS.map(([value, label]) => ({
              label: value === sortKey ? `${label} ✓` : label,
              icon: value === "manual" ? ListOrdered : value.startsWith("name") ? ArrowDownAZ : ArrowDown10,
              onClick: () => setSortKey(value),
            }))}
          />
          <CardsToggle hidden={cardsHidden} onToggle={toggleCards} controls="kt-kpis" />
          <button type="button" className="btn btn-primary btn-lg" onClick={openAdd}>
            <Plus className="ic" size={18} />
            Kategoriya qo‘shish
          </button>
        </div>

        {actionError && (
          <div className="alert alert-danger kt-alert" role="alert">
            <p>{actionError}</p>
          </div>
        )}

        {visible.length === 0 ? (
          <EmptyState
            icon={Tag}
            title={initialCategories.length === 0 ? "Hali kategoriya qo‘shilmagan" : "Kategoriya topilmadi"}
            text={
              initialCategories.length === 0
                ? "Mahsulotlarni guruhlash uchun birinchi kategoriyani yarating."
                : `«${query}» bo‘yicha hech narsa topilmadi.`
            }
          />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Kategoriya</th>
                  <th className="kt-col-share">Mahsulotlar ulushi</th>
                  <th className="r">Mahsulotlar</th>
                  <th className="r kt-col-act">
                    <span className="sr">Amallar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="prod">
                        <span className={`ic-tile sm${c.productCount === 0 ? " neutral" : ""}`}>
                          <CategoryIcon icon={c.icon} color={c.color} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <b className="rf-ellipsis">
                            {c.name}
                            {c.isPinned && <Pin className="ic kt-pin" size={13} aria-label="Qadalgan" />}
                          </b>
                          <span>{c.productCount === 0 ? "Bo‘sh" : `${c.productCount} ta mahsulot`}</span>
                        </div>
                      </div>
                    </td>
                    <td className="kt-col-share">
                      <div className="prog prog-sm kt-prog">
                        <i style={{ width: `${(c.productCount / maxCount) * 100}%` }} />
                      </div>
                    </td>
                    <td className="r">
                      {c.productCount === 0 ? (
                        <span className="badge badge-outline">0</span>
                      ) : (
                        <span className="mono strong">{c.productCount}</span>
                      )}
                    </td>
                    <td className="r kt-col-act">
                      <RowMenu
                        label={`${c.name}: amallar`}
                        items={[
                          { label: "Tahrirlash", icon: Pencil, onClick: () => openEdit(c) },
                          {
                            label: c.isPinned ? "Qadashni bekor qilish" : "Yuqoriga qadash",
                            icon: c.isPinned ? PinOff : Pin,
                            onClick: () => void send(`/api/categories/${c.id}`, "PATCH", { isPinned: !c.isPinned }),
                          },
                          canMove && neighbour(c, -1) && { label: "Yuqoriga surish", icon: ArrowUp, onClick: () => move(c, -1) },
                          canMove && neighbour(c, 1) && { label: "Pastga surish", icon: ArrowDown, onClick: () => move(c, 1) },
                          {
                            label: "O‘chirish",
                            icon: Trash2,
                            danger: true,
                            sep: true,
                            onClick: () => {
                              setDeleteError("");
                              setDeleteTarget(c);
                            },
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="tbl-foot">
          <span>
            {visible.length === initialCategories.length
              ? `${initialCategories.length} ta kategoriya`
              : `${visible.length} / ${initialCategories.length} ta kategoriya`}
          </span>
          {uncategorized > 0 && (
            <Link href="/admin/ombor" className="kt-foot-link">
              <PackageX className="ic" size={14} />
              {uncategorized} ta mahsulot kategoriyasiz · Omborda ko‘rish
            </Link>
          )}
        </div>
      </div>

      {formOpen && (
        <div className="kt-overlay" onClick={() => !saving && setFormOpen(false)}>
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="kt-form-title"
            style={{ maxWidth: 460 }}
            onClick={(event) => event.stopPropagation()}
            onSubmit={submit}
          >
            <div className="modal-h">
              <span className="ic-tile">
                <Tag className="ic" size={20} />
              </span>
              <div>
                <h3 id="kt-form-title">{editing ? "Kategoriyani tahrirlash" : "Yangi kategoriya"}</h3>
                <p>{editing ? `«${editing.name}» nomi, belgisi va rangi.` : "Mahsulotlarni guruhlash uchun nom kiriting."}</p>
              </div>
              <button type="button" className="x-btn" onClick={() => setFormOpen(false)} aria-label="Yopish">
                <X className="ic" size={18} />
              </button>
            </div>
            <div className="modal-b">
              <label className="field">
                <span className="label">
                  Kategoriya nomi <span className="req">*</span>
                </span>
                <span className={`control${formError ? " is-error" : ""}`}>
                  <input
                    autoFocus
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      if (formError) setFormError("");
                    }}
                    placeholder="Masalan: Telefonlar"
                    aria-invalid={!!formError}
                  />
                </span>
                {formError && (
                  <span className="help is-error" role="alert">
                    {formError}
                  </span>
                )}
              </label>
              <div className="field" role="group" aria-label="Belgi">
                <span className="label">Belgi</span>
                <div className="kt-picks">
                  {CATEGORY_ICON_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      className="kt-pick"
                      aria-pressed={icon === key}
                      aria-label={key}
                      onClick={() => setIcon(key)}
                    >
                      <CategoryIcon icon={key} color={color} size={18} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="field" role="group" aria-label="Rang">
                <span className="label">Rang</span>
                <div className="kt-picks">
                  <button type="button" className="kt-pick" aria-pressed={color === null} onClick={() => setColor(null)}>
                    <X className="ic" size={16} aria-label="Rangsiz" />
                  </button>
                  {(Object.keys(CATEGORY_COLORS) as CategoryColor[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className="kt-pick"
                      aria-pressed={color === key}
                      aria-label={key}
                      onClick={() => setColor(key)}
                    >
                      <span className="kt-dot" style={{ background: CATEGORY_COLORS[key] }} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-f">
              <button type="button" className="btn btn-outline" onClick={() => setFormOpen(false)} disabled={saving}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
                {editing ? "Saqlash" : "Qo‘shish"}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="kt-overlay" onClick={() => !deleting && setDeleteTarget(null)}>
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="kt-delete-title"
            style={{ maxWidth: 440 }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-b kt-confirm-body">
              <span className="ic-tile lg danger">
                <Trash2 className="ic" size={22} />
              </span>
              <h3 className="t-h3" id="kt-delete-title">
                Kategoriyani o‘chirasizmi?
              </h3>
              <p className="t-body-sm">
                {deleteTarget.productCount > 0
                  ? `«${deleteTarget.name}» kategoriyasida ${deleteTarget.productCount} ta mahsulot bor. O‘chirilsa, ular kategoriyasiz qoladi. Bu amalni ortga qaytarib bo‘lmaydi.`
                  : `«${deleteTarget.name}» o‘chiriladi. Bu amalni ortga qaytarib bo‘lmaydi.`}
              </p>
              {deleteError && (
                <div className="alert alert-danger kt-alert" role="alert">
                  <p>{deleteError}</p>
                </div>
              )}
            </div>
            <div className="modal-f">
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Bekor qilish
              </button>
              <button
                type="button"
                className={`btn btn-danger${deleting ? " is-loading" : ""}`}
                onClick={confirmDelete}
                disabled={deleting}
              >
                O‘chirish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
