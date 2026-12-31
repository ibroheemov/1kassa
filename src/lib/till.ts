"use client";

import { useSyncExternalStore } from "react";
import type { LateSale } from "./lateSale";
import { deleteDeviceCopy, readDeviceCopy, refreshDeviceCopy, serverNow, type DeviceCopy, type Reach } from "./deviceCopy";
import { judgeLateAnswer } from "./lateAnswer";
import { tillDb } from "./tillDb";
import { roundQty } from "./qty";

// The till's connection: whether the server can be reached, the sales made while it could not, and sending them.

/** Who works at this till. `branchId` is null while an admin looks at all branches. */
export type TillOwner = { storeId: string; branchId: string | null; userId: string; role: string };

export type QueuedSale = {
  /** Exactly what is sent, however many times. */
  sale: LateSale;
  storeId: string;
  /** Who made it, for the list. */
  madeBy: string;
  names: string[];
  total: number;
  /** The cart's draft on the server, which must go once the sale is saved: it would offer the same goods again. */
  draftId: string | null;
  /** How many times the server failed on it. */
  tries: number;
  /** Why the server won't take it; it then waits for a person. */
  refused: string | null;
};

export type TillState = {
  /** The store sells offline and this till has a branch. */
  on: boolean;
  owner: TillOwner | null;
  offline: boolean;
  sending: boolean;
  /** Sales can't be sent until someone signs in, or the subscription is paid. */
  paused: "signin" | "readOnly" | null;
  /** This store's unsent sales on this device, oldest first. */
  sales: QueuedSale[];
  /** When the copy was taken; null when there is none to sell from. */
  copyAt: string | null;
  /** The copy names a drawer for the money, so a sale can be made offline. */
  canSell: boolean;
  /** The browser has promised not to clear this device's data. */
  safe: boolean;
};

const START: TillState = {
  on: false, owner: null, offline: false, sending: false, paused: null, sales: [], copyAt: null, canSell: false, safe: true,
};

let state = START;
const listeners = new Set<() => void>();

function set(change: Partial<TillState>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const tillState = () => state;
export const useTill = () => useSyncExternalStore(subscribe, tillState, () => START);

/** Whether the person at the till may send this sale: the server takes it from who made it, or from an admin. */
export const maySend = (entry: QueuedSale, owner: TillOwner | null) =>
  owner !== null && entry.storeId === owner.storeId && (owner.role === "ADMIN" || entry.sale.userId === owner.userId);

/** The sales that will go by themselves once the server answers. */
export const waitingSales = (till: TillState) => till.sales.filter((entry) => !entry.refused && maySend(entry, till.owner));

// Other tabs of this till share the queue.
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("savdo-till");
if (channel) channel.onmessage = () => void readQueue();

async function readQueue() {
  const storeId = state.owner?.storeId;
  if (!storeId) return;
  try {
    const all = (await tillDb("queue", "readonly", (store) => store.getAll())) as QueuedSale[];
    const sales = all.filter((entry) => entry.storeId === storeId).sort((a, b) => a.sale.soldAt.localeCompare(b.sale.soldAt));
    set({ sales });
  } catch {
    // Storage is closed to us: what is on screen stays.
  }
}

async function changeQueue(work: (store: IDBObjectStore) => IDBRequest) {
  await tillDb("queue", "readwrite", work);
  await readQueue();
  channel?.postMessage("queue");
}

/** The copy, if it is this person's in this branch. Right after a switch the old one can still be there. */
async function ownCopy(): Promise<DeviceCopy | null> {
  const copy = await readDeviceCopy();
  const { owner } = state;
  return copy && owner && copy.owner.storeId === owner.storeId && copy.owner.branchId === owner.branchId && copy.owner.userId === owner.userId
    ? copy
    : null;
}

/** The copy to sell from, with this till's own unsent sales taken off its stock. */
export async function copyToSellFrom(): Promise<DeviceCopy | null> {
  const copy = await ownCopy();
  return copy && { ...copy, products: lessUnsent(copy.products, state.sales, copy.owner.branchId) };
}

export function lessUnsent<P extends { id: string; stock: number }>(products: P[], sales: QueuedSale[], branchId: string): P[] {
  const sold = new Map<string, number>();
  for (const { sale } of sales) {
    if (sale.branchId === branchId) for (const item of sale.items) sold.set(item.productId, roundQty((sold.get(item.productId) ?? 0) + item.qty));
  }
  return sold.size ? products.map((p) => (sold.has(p.id) ? { ...p, stock: roundQty(p.stock - sold.get(p.id)!) } : p)) : products;
}

// ---- Connection

let timer: ReturnType<typeof setTimeout> | null = null;
let misses = 0;
const FIRST_PAUSE_MS = 5_000;
const LONGEST_PAUSE_MS = 60_000;

function schedule() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!state.offline && !waitingSales(state).length) return;
  timer = setTimeout(() => void tryNow(), state.paused ? LONGEST_PAUSE_MS : Math.min(LONGEST_PAUSE_MS, FIRST_PAUSE_MS * 2 ** misses));
}

function note(reach: Reach) {
  if (reach === "reached" || reach === "signin") {
    misses = 0;
    set({ offline: false, paused: reach === "signin" ? "signin" : null });
  } else {
    misses++;
    if (reach === "unreached") set({ offline: state.on });
  }
  schedule();
}

/** Called by whatever found the server silent, so that the next request doesn't have to wait to find out again. */
export function serverSilent() {
  if (state.offline || !state.on) return;
  misses = 0;
  set({ offline: true });
  schedule();
}

/** Takes a fresh copy, which also shows whether the server answers. */
export async function refreshTill() {
  if (!state.on) return;
  const reach = await refreshDeviceCopy();
  const copy = await ownCopy();
  set({
    copyAt: copy?.takenAt ?? null,
    canSell: Boolean(copy?.drawerId),
    safe: (await navigator.storage?.persisted?.().catch(() => false)) ?? false,
  });
  // Unsent sales have their own answer to wait for, such as an unpaid subscription.
  if (reach !== "reached" || !waitingSales(state).length) note(reach);
  else {
    if (state.offline) misses = 0;
    set({ offline: false });
    schedule();
  }
}

let trying: Promise<void> | null = null;

/** Sends what is waiting, or with nothing waiting just sees whether the server is back. */
export function tryNow(): Promise<void> {
  trying ??= (async () => {
    await readQueue();
    if (!waitingSales(state).length) return state.on ? refreshTill() : undefined;
    const reach = await sendQueue();
    if (!reach) return schedule();
    if (reach !== "paused") note(reach);
    if (reach === "reached") await refreshTill();
  })().finally(() => {
    trying = null;
  });
  return trying;
}

/** One tab sends at a time; null when it is another one. */
async function sendQueue(): Promise<Reach | "paused" | null> {
  if (!navigator.locks) return sendAll();
  return navigator.locks.request("savdo-till-send", { ifAvailable: true }, (lock) => (lock ? sendAll() : null));
}

const SEND_TIMEOUT_MS = 20_000;

export async function postLateSale(sale: LateSale) {
  try {
    const res = await fetch("/api/sales/offline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sale),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    return judgeLateAnswer(sale.id, res.status, await res.json().catch(() => null));
  } catch {
    return { kind: "unreached" } as const;
  }
}

async function sendAll(): Promise<Reach | "paused"> {
  set({ sending: true });
  try {
    // Read again under the lock: another tab may just have sent them.
    await readQueue();
    let failed = 0;
    // One the server keeps failing on goes last, so it can't hold up the rest.
    const line = waitingSales(state).sort((a, b) => a.tries - b.tries);
    for (const entry of line) {
      const { id } = entry.sale;
      const verdict = await postLateSale(entry.sale);
      if (verdict.kind === "unreached") return "unreached";
      if (verdict.kind === "paused") {
        misses = 0;
        set({ offline: false, paused: verdict.why });
        schedule();
        return "paused";
      }
      if (verdict.kind === "failed") {
        await changeQueue((store) => store.put({ ...entry, tries: entry.tries + 1 }, id));
        if (++failed === 3) return "failed";
        continue;
      }
      set({ offline: false, paused: null });
      if (verdict.kind === "refused") {
        await changeQueue((store) => store.put({ ...entry, refused: verdict.reason }, id));
        continue;
      }
      if (entry.draftId) await fetch(`/api/sale-drafts/${entry.draftId}`, { method: "DELETE" }).catch(() => undefined);
      await changeQueue((store) => store.delete(id));
    }
    return failed ? "failed" : "reached";
  } catch {
    return "failed";
  } finally {
    set({ sending: false });
  }
}

/** Gives refused sales another try: the reason may be gone, or an admin may be the one signed in now. */
export async function retryRefused() {
  for (const entry of state.sales) {
    if (entry.refused && maySend(entry, state.owner)) {
      await changeQueue((store) => store.put({ ...entry, refused: null }, entry.sale.id));
    }
  }
}

// ---- Selling

export type OfflineSale = Pick<LateSale, "id" | "items" | "discountAmount" | "cashAmount" | "cardAmount"> & {
  customerId?: string;
  employeeId?: string;
  names: string[];
  total: number;
  draftId: string | null;
};

/** Puts a finished sale in the queue; "" once it is safely on the device, else why it could not be. */
export async function sellOffline({ names, total, draftId, ...sold }: OfflineSale): Promise<string> {
  const copy = await ownCopy();
  if (!copy) return "Oflayn sotib bo'lmaydi: bu qurilmada saqlangan ma'lumot yo'q";
  if (!copy.drawerId) return "Oflayn sotib bo'lmaydi: smena ochilmagan";
  const entry: QueuedSale = {
    sale: {
      ...sold,
      soldAt: (await serverNow()).toISOString(),
      userId: copy.owner.userId,
      branchId: copy.owner.branchId,
      drawerId: copy.drawerId,
      shiftId: copy.shift.shift?.id,
    },
    storeId: copy.owner.storeId,
    madeBy: copy.settings.currentUserName,
    names,
    total,
    draftId,
    tries: 0,
    refused: null,
  };
  try {
    await changeQueue((store) => store.put(entry, sold.id));
  } catch {
    return "Savdo saqlanmadi: qurilmada joy yo'q yoki brauzer saqlashga ruxsat bermayapti";
  }
  schedule();
  return "";
}

// ---- Start

/** Tells the till who is working at it. Unsent sales are sent even when offline selling has been switched off. */
export async function startTill(owner: TillOwner, on: boolean) {
  const was = state.owner;
  const same = was?.storeId === owner.storeId && was.branchId === owner.branchId && was.userId === owner.userId;
  on &&= owner.branchId !== null;
  set({ on, owner, ...(same && on ? {} : { copyAt: null, canSell: false }), ...(on ? {} : { offline: false }) });
  if (!on) await deleteDeviceCopy();
  await readQueue();
  // What is already here can be sold from at once, without waiting for a server that may not answer.
  const copy = on ? await ownCopy() : null;
  if (copy && !state.copyAt) set({ copyAt: copy.takenAt, canSell: Boolean(copy.drawerId) });
  if (!same) await retryRefused();
  await (waitingSales(state).length ? tryNow() : refreshTill());
}
