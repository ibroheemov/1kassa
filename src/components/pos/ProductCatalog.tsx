"use client";

import { createPortal } from "react-dom";
import { Tag } from "lucide-react";
import { ListSelect } from "./ListSelect";
import { qtyText, shownUnit } from "@/lib/units";
import { PerUnit } from "./PerUnit";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { NoImageIcon } from "@/components/ui/NoImageIcon";
import { useTill } from "@/lib/till";
import { tillCatalogPage, type CatalogPage } from "@/lib/tillData";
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

type Category = { id: string; name: string };
/** Grey stand-ins the size of a card, with a shimmer, while products are on their way. */
function CardSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={`sk-${i}`} className="figma-catalog-card is-skeleton" aria-hidden="true">
      <span className="figma-catalog-image sk" />
      <span className="sk" />
      <span className="sk" />
      <span className="sk" />
    </div>
  ));
}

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
  // Read again when the server is lost or back: each side has its own stock counts.
  const { offline } = useTill();
  const [category, setCategory] = useState<string | null>(null);
  const [categoryList, setCategoryList] = useState<Category[]>([]);
  // The search as last sent: typing waits a moment before asking the server.
  const [search, setSearch] = useState(query.trim());
  const [result, setResult] = useState<(CatalogPage & { key: string; search: string }) | null>(null);
  const [failed, setFailed] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), query.trim() ? 250 : 0);
    return () => clearTimeout(timer);
  }, [query]);

  const key = `${search}|${search ? "" : (category ?? "")}`;

  useEffect(() => {
    const abort = new AbortController();
    tillCatalogPage(search, category, 0, abort.signal)
      .then((page) => {
        setResult({ ...page, key, search });
        if (page.categories) setCategoryList(page.categories);
        setFailed("");
        scroller.current?.scrollTo(0, 0);
      })
      .catch(() => !abort.signal.aborted && setFailed(key));
    return () => abort.abort();
  }, [key, search, category, refreshKey, offline]);

  // The next page is read as the end of the list comes near.
  const current = result?.key === key ? result : null;
  useEffect(() => {
    if (!current?.more || !end.current) return;
    let busy = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || busy) return;
        busy = true;
        tillCatalogPage(current.search, category, current.products.length)
          .then((page) =>
            setResult((now) =>
              now === current ? { ...now, more: page.more, products: [...now.products, ...page.products] } : now
            )
          )
          .catch(() => {
            busy = false;
          });
      },
      { root: scroller.current, rootMargin: "0px 0px 600px 0px" }
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [current, category]);

  useEffect(() => {
    partialSearchRef.current = (value) => result?.search === value && !result.exact && result.products.length > 0;
  }, [result, partialSearchRef]);

  const categories = categoryList.map((item) => [item.id, item.name] as const);
  const inCart = new Map(cart.map((line) => [line.product.id, line.qty]));
  const text = query.trim();
  // Still typing, or waiting for the server: the skeletons stand in for the list.
  const loading = !current || text !== search;
  const shown = loading ? [] : current.products;

  return (
    <div className="figma-catalog" ref={scroller}>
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
      {failed === key ? (
        <p className="figma-catalog-note">Mahsulotlarni yuklab bo‘lmadi</p>
      ) : (
        !loading && !shown.length && <p className="figma-catalog-note">{text ? "Mahsulot topilmadi" : "Mahsulot yo‘q"}</p>
      )}
      <div className="figma-catalog-grid" aria-busy={loading}>
        {loading && failed !== key && <CardSkeletons count={12} />}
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
              <span className="figma-catalog-top">
              <span className="figma-catalog-badges">
                <span className={`badge badge-${out ? "danger" : product.stock <= product.lowStockAt ? "warning" : "success"}`}>
                  <span className="bd" />
                  {out ? "Tugagan" : qtyText(product.stock, product.unit)}
                </span>
                {sale && (
                  <span className="badge badge-accent">
                    <span className="bd" />
                    Chegirma
                  </span>
                )}
              </span>
              {qty > 0 && <b className="figma-catalog-badge">{shownUnit(product.unit) ? qtyText(qty, product.unit) : qty}</b>}
              </span>
              <span className="figma-catalog-name">{product.name}</span>
              <span className="figma-catalog-meta">
                <span>{product.sku}</span>
                {product.category && <span>{product.category.name}</span>}
              </span>
              <span className="figma-catalog-price">
                <strong className={sale ? "is-sale" : ""}>{amount(sale ? product.salePrice! : product.price)} so&apos;m</strong>
                <PerUnit unit={product.unit} />
                {sale && <s>{amount(product.price)}</s>}
              </span>
            </button>
          );
        })}
        {!loading && current.more && <CardSkeletons count={4} />}
      </div>
      <div ref={end} />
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
