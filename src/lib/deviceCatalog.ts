import type { CopyProduct, DeviceCopy } from "./deviceCopy";
import { searchProducts } from "./productSearch";

// Finding products in the device's copy, the way /api/products/catalog does it on the server.

const PAGE = 24;

/** One page of the sale screen's product view: what is in stock first, by best match when searching, else by name. */
export function copyCatalog(
  copy: Pick<DeviceCopy, "products">,
  { q = "", categoryId = null, offset = 0 }: { q?: string; categoryId?: string | null; offset?: number },
) {
  const typed = q.trim();
  // A search looks through every category. The copy is already in name order.
  const matching = typed
    ? searchProducts(copy.products, typed)
    : categoryId
      ? copy.products.filter((p) => p.categoryId === categoryId)
      : copy.products;
  const ordered = [...matching.filter((p) => p.stock > 0), ...matching.filter((p) => p.stock <= 0)];
  return {
    products: ordered.slice(offset, offset + PAGE),
    more: offset + PAGE < ordered.length,
    /** The search is some product's whole code. */
    exact: Boolean(typed) && copyProductByCode(copy, typed) !== null,
  };
}

export function copyProductByCode(copy: Pick<DeviceCopy, "products">, code: string): CopyProduct | null {
  const wanted = code.trim().toLowerCase();
  return copy.products.find((p) => p.sku.toLowerCase() === wanted) ?? null;
}
