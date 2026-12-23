"use client";

import { createPortal } from "react-dom";
import { Tag } from "lucide-react";
import { ListSelect } from "./ListSelect";
import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { NoImageIcon } from "@/components/ui/NoImageIcon";
import type { CartLine, ProductWithCategory } from "./PosView";

// The optional sale-screen view with the products laid out to tap. Each device remembers whether it is on.
const KEY = "savdo_pos_view";
const EVENT = "savdo-pos-view-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function setCatalogView(on: boolean) {
  localStorage.setItem(KEY, on ? "grid" : "list");
  window.dispatchEvent(new Event(EVENT));
}

export function useCatalogView() {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) === "grid", () => false);
}

const matches = (product: ProductWithCategory, text: string) =>
  product.name.toLowerCase().includes(text) || product.sku.toLowerCase().includes(text);

const amount = (value: number) => Math.round(value).toLocaleString("en-US");

export function ProductCatalog({
  cart,
  refreshKey,
  onAdd,
  query,
  partialSearchRef,
  categorySlot,
}: {
  cart: CartLine[];
  /** What is typed in the sale screen's search: the cards are narrowed to it. */
  query: string;
  /** On a phone: where in the toolbar the categories are picked from a select, in place of the chips. */
  categorySlot?: HTMLElement | null;
  /** Filled in here: whether a text is part of some name or code without being a whole code, so Enter isn't a scan. */
  partialSearchRef: RefObject<((value: string) => boolean) | null>;
  /** Changes when stock may have (a finished sale), so the list is read again. */
  refreshKey: unknown;
  onAdd: (product: ProductWithCategory) => void;
}) {
  const [products, setProducts] = useState<ProductWithCategory[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    fetch("/api/products?status=all&take=1000")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { products?: ProductWithCategory[] }) => {
        if (stale) return;
        setProducts(data.products ?? []);
        setFailed(false);
      })
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    partialSearchRef.current = (value) => {
      const text = value.toLowerCase();
      const list = products ?? [];
      return !list.some((p) => p.sku.toLowerCase() === text) && list.some((p) => matches(p, text));
    };
  }, [products, partialSearchRef]);

  if (!products) return <p className="figma-catalog-note">{failed ? "Mahsulotlarni yuklab bo‘lmadi" : "Yuklanmoqda..."}</p>;

  const categories = [...new Map(products.flatMap((p) => (p.category ? [[p.category.id, p.category.name]] : []))).entries()].sort(
    (a, b) => a[1].localeCompare(b[1])
  );
  const inCart = new Map(cart.map((line) => [line.product.id, line.qty]));
  // Sold-out products stay visible, at the end.
  // A search looks through every category.
  const text = query.trim().toLowerCase();
  const shown = products
    .filter((p) => (text ? matches(p, text) : !category || p.category?.id === category))
    .sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0));

  return (
    <div className="figma-catalog">
      {categorySlot
        ? createPortal(
            <ListSelect
              large
              value={category ?? ""}
              onChange={(id) => setCategory(id || null)}
              options={[["", "Hammasi"] as const, ...categories].map(([id, name]) => ({ id, name }))}
              icon={Tag}
              ariaLabel="Kategoriya"
            />,
            categorySlot
          )
        : !text && categories.length > 0 && (
        <div className="figma-catalog-chips" role="group" aria-label="Kategoriya">
          {[[null, "Hammasi"] as const, ...categories].map(([id, name]) => (
            <button key={id ?? "all"} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}>
              {name}
            </button>
          ))}
        </div>
      )}
      {!shown.length && <p className="figma-catalog-note">{text ? "Mahsulot topilmadi" : "Mahsulot yo‘q"}</p>}
      <div className="figma-catalog-grid">
        {shown.map((product) => {
          const qty = inCart.get(product.id) ?? 0;
          const out = product.stock <= 0;
          const sale = product.onSale && product.salePrice;
          return (
            <button
              key={product.id}
              type="button"
              className={`figma-catalog-card${qty ? " is-added" : ""}`}
              disabled={out}
              data-out={out || undefined}
              onClick={() => onAdd(product)}
            >
              <span className="figma-catalog-image">
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.imageUrl} alt="" loading="lazy" />
                ) : (
                  <NoImageIcon />
                )}
              </span>
              <span className="figma-catalog-badges">
                <span className={`badge badge-${out ? "danger" : product.stock <= product.lowStockAt ? "warning" : "success"}`}>
                  <span className="bd" />
                  {out ? "Tugagan" : `${product.stock} dona`}
                </span>
                {sale && (
                  <span className="badge badge-accent">
                    <span className="bd" />
                    Chegirma
                  </span>
                )}
              </span>
              {qty > 0 && <b className="figma-catalog-badge">{qty}</b>}
              <span className="figma-catalog-name">{product.name}</span>
              <span className="figma-catalog-meta">
                <span>{product.sku}</span>
                {product.category && <span>{product.category.name}</span>}
              </span>
              <span className="figma-catalog-price">
                <strong className={sale ? "is-sale" : ""}>{amount(sale ? product.salePrice! : product.price)} so&apos;m</strong>
                {sale && <s>{amount(product.price)}</s>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A tint that fades from a cart line when it is added or its count changes (re-mounted through its key). */
export function LineFlash() {
  const [node, setNode] = useState<HTMLElement | null>(null);
  useEffect(() => {
    node?.parentElement?.scrollIntoView({ block: "nearest" });
  }, [node]);
  return <i ref={setNode} className="figma-side-flash" aria-hidden="true" />;
}
