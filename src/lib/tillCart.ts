import type { CartLine } from "@/components/pos/PosView";
import type { TillOwner } from "./till";
import { tillDb } from "./tillDb";

// The cart on screen, kept on the device while the server (which keeps it as a draft) can't be reached.

export type KeptCart = {
  owner: TillOwner;
  lines: CartLine[];
  discountValue: number;
  discountUnit: "percent" | "amount";
  customerId: string;
  employeeId: string;
  /** The id it is being sold under, if a try was already made. */
  saleId: string | null;
  draftId: string | null;
};

// Each tab keeps its own cart, and holds a lock named after it for as long as it lives.
const lockName = (id: string) => `savdo-cart-${id}`;
let tab: string | null = null;

function tabId() {
  if (!tab) {
    tab = crypto.randomUUID();
    void navigator.locks?.request(lockName(tab), () => new Promise(() => {}));
  }
  return tab;
}

export async function keepCart(cart: KeptCart) {
  await tillDb("cart", "readwrite", (store) => store.put(cart, tabId())).catch(() => undefined);
}

export async function dropCart() {
  await tillDb("cart", "readwrite", (store) => store.delete(tabId())).catch(() => undefined);
}

/**
 * The cart this tab kept when it left the sale screen, or one this person left in this branch when a tab was closed or
 * crashed, which is now this tab's; null when there is none.
 */
export async function takeLeftCart(owner: TillOwner): Promise<KeptCart | null> {
  try {
    const keys = (await tillDb("cart", "readonly", (store) => store.getAllKeys())) as string[];
    const locks = navigator.locks ? ((await navigator.locks.query()).held ?? []).map((lock) => lock.name) : [];
    for (const key of keys.sort((a, b) => Number(b === tab) - Number(a === tab))) {
      if (key !== tab && locks.includes(lockName(key))) continue;
      const cart = (await tillDb("cart", "readonly", (store) => store.get(key))) as KeptCart | undefined;
      if (!cart || cart.owner.storeId !== owner.storeId || cart.owner.branchId !== owner.branchId || cart.owner.userId !== owner.userId) continue;
      if (key === tab) return cart;
      await keepCart(cart);
      await tillDb("cart", "readwrite", (store) => store.delete(key));
      return cart;
    }
  } catch {
    // Storage is closed to us: there is no cart to find.
  }
  return null;
}

export async function deleteKeptCarts() {
  await tillDb("cart", "readwrite", (store) => store.clear()).catch(() => undefined);
}
