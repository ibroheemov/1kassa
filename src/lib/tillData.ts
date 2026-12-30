import type { ProductWithCategory } from "@/components/pos/PosView";
import { copyCatalog, copyProductByCode } from "./deviceCatalog";
import type { CopyProduct, DeviceCopy } from "./deviceCopy";
import { isGatewayDown } from "./lateAnswer";
import { copyToSellFrom, serverSilent, tillState } from "./till";

// Products for the sale screen: from the server, or from the device's copy while the server can't be reached.

const TIMEOUT_MS = 6_000;

export type CatalogPage = {
  products: ProductWithCategory[];
  more: boolean;
  categories?: { id: string; name: string }[];
  exact: boolean;
};

/** A stored product with what the copy leaves out filled in, so the sale screen can treat both the same. */
export function toProduct(p: CopyProduct, copy: DeviceCopy): ProductWithCategory {
  const category = copy.categories.find((c) => c.id === p.categoryId) ?? null;
  return { ...p, category, imageUrl: null, images: [], installmentMarkups: null } as unknown as ProductWithCategory;
}

async function ask<T>(path: string, valid: (data: T) => boolean, fromCopy: (copy: DeviceCopy) => T, signal?: AbortSignal): Promise<T> {
  const { on, offline } = tillState();
  if (!offline) {
    const stop = new AbortController();
    const abort = () => stop.abort();
    signal?.addEventListener("abort", abort);
    const timer = on ? setTimeout(abort, TIMEOUT_MS) : undefined;
    try {
      const res = await fetch(path, { signal: stop.signal });
      if (res.ok) {
        const data = (await res.json()) as T;
        if (valid(data)) return data;
        serverSilent();
      } else if (isGatewayDown(res.status)) serverSilent();
      else if (res.status < 500 || !on) throw new Refused(String(res.status));
    } catch (error) {
      if (!on || signal?.aborted || error instanceof Refused) throw error;
      serverSilent();
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  const copy = await copyToSellFrom();
  signal?.throwIfAborted();
  if (!copy) throw new Error("No copy on this device");
  return fromCopy(copy);
}

/** An answer from the server itself, such as an expired sign-in: not a reason to turn to the copy. */
class Refused extends Error {}

const hasProducts = (data: { products: ProductWithCategory[] }) => Array.isArray(data?.products);

/** What the search finds; `inStock` leaves out what is sold out. */
export async function tillProducts(q: string, { inStock = false, take = 24, signal }: { inStock?: boolean; take?: number; signal?: AbortSignal } = {}) {
  const params = new URLSearchParams({ take: String(take), ...(q ? { q } : {}), ...(inStock ? { status: "available" } : {}) });
  const { products } = await ask<{ products: ProductWithCategory[] }>(
    `/api/products?${params}`,
    hasProducts,
    (copy) => ({
      products: copyCatalog(copy, { q }).products.filter((p) => !inStock || p.stock > 0).slice(0, take).map((p) => toProduct(p, copy)),
    }),
    signal,
  );
  return products;
}

export async function tillProductByCode(code: string): Promise<ProductWithCategory | null> {
  const { products } = await ask<{ products: ProductWithCategory[] }>(
    `/api/products?q=${encodeURIComponent(code)}&take=1`,
    hasProducts,
    (copy) => {
      const found = copyProductByCode(copy, code);
      return { products: found ? [toProduct(found, copy)] : [] };
    },
  );
  return products[0]?.sku.toLowerCase() === code.toLowerCase() ? products[0] : null;
}

export function tillCatalogPage(search: string, category: string | null, offset: number, signal?: AbortSignal): Promise<CatalogPage> {
  const params = new URLSearchParams({ q: search, offset: String(offset), ...(category ? { categoryId: category } : {}) });
  return ask<CatalogPage>(
    `/api/products/catalog?${params}`,
    hasProducts,
    (copy) => {
      const page = copyCatalog(copy, { q: search, categoryId: category, offset });
      return { ...page, products: page.products.map((p) => toProduct(p, copy)), categories: copy.categories };
    },
    signal,
  );
}
