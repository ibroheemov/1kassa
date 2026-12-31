import toast from "@/lib/i18n/toast";
import { qtyText } from "@/lib/units";

/** More of a product was asked for than the branch has. One toast per product, however many times it is tried. */
export function warnStockLimit(product: { id: string; name: string; stock: number; unit: string }) {
  // Deferred: the limit is found inside a cart state update, where showing a toast is not allowed.
  queueMicrotask(() =>
    toast.error(`${product.name}: omborda boshqa yo‘q (${qtyText(product.stock, product.unit)} bor)`, { id: `stock-${product.id}` })
  );
}
