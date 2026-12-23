import toast from "@/lib/i18n/toast";

/** More of a product was asked for than the branch has. One toast per product, however many times it is tried. */
export function warnStockLimit(product: { id: string; name: string; stock: number }) {
  // Deferred: the limit is found inside a cart state update, where showing a toast is not allowed.
  queueMicrotask(() =>
    toast.error(`${product.name}: omborda boshqa yo‘q (${product.stock} dona bor)`, { id: `stock-${product.id}` })
  );
}
