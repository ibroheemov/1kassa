import type { CurrentShift } from "./shiftView";
import type { PosSettings } from "./posSettings";
import { joinParts, writeKnown, type PartHashes, type PartsAnswer } from "./copyParts";
import { recordHashes, writeRecords } from "./deviceRecords";
import { isGatewayDown } from "./lateAnswer";
import { tillDb } from "./tillDb";

// The copy of the sale screen's data a till keeps in IndexedDB, to go on selling when the server can't be reached.
// There is one per browser: the last person and branch that worked here. Signing in or out deletes it.

export type CopyProduct = {
  id: string;
  name: string;
  sku: string;
  categoryId: string | null;
  unit: string;
  price: number;
  onSale: boolean;
  salePrice: number | null;
  /** The branch's count when the copy was taken. */
  stock: number;
  lowStockAt: number;
};

export type DeviceCopy = {
  owner: { storeId: string; branchId: string; userId: string; role: "ADMIN" | "CASHIER" | "EMPLOYEE" };
  products: CopyProduct[];
  categories: { id: string; name: string }[];
  customers: { id: string; name: string; phone: string | null }[];
  settings: PosSettings;
  /** The store's own colour, if it picked one. */
  primaryColor: string | null;
  /** The subscription has run out, so the store may not sell. */
  readOnly: boolean;
  shift: CurrentShift;
  /** The drawer sales go into; null when the till can't sell (no shift, or a drawer has to be picked). */
  drawerId: string | null;
  /** Of everything above. Only versions of the app from before the parts ask with it. */
  hash: string;
  /** Of each part (lib/copyParts.ts), to download only what changed. Missing on a copy taken by such a version. */
  parts?: PartHashes;
  takenAt: string;
};

/**
 * The shape above; raise it when it changes, and copies in the old shape are dropped and taken again. A till that
 * updates and then loses the server before taking a new copy can't sell, so prefer adding optional fields.
 */
const SHAPE = 2;

type Saved = { shape: number; copy: DeviceCopy; clockOffMs: number };

async function readSaved(): Promise<Saved | null> {
  try {
    const saved = (await tillDb("copy", "readonly", (store) => store.get("current"))) as Saved | undefined;
    return saved?.shape === SHAPE ? saved : null;
  } catch {
    return null;
  }
}

/** The copy on this device, or null when there is none (or storage is closed to us, as in some private windows). */
export const readDeviceCopy = async (): Promise<DeviceCopy | null> => (await readSaved())?.copy ?? null;

/** Now, by the server's clock as far as the last copy tells: a till's own clock can be hours off. */
export async function serverNow(): Promise<Date> {
  const off = (await readSaved())?.clockOffMs ?? 0;
  // Less than a minute is just the time the answer took.
  return new Date(Date.now() + (Math.abs(off) > 60_000 ? off : 0));
}

// Goes up with every delete, so a download that was on its way when the person signed out is not written after it.
let era = 0;

async function write(copy: DeviceCopy, startedIn: number, records?: () => Promise<void>) {
  if (startedIn !== era) return;
  const saved: Saved = { shape: SHAPE, copy, clockOffMs: new Date(copy.takenAt).getTime() - Date.now() };
  await tillDb("copy", "readwrite", (store) => store.put(saved, "current"));
  await records?.();
  if (startedIn !== era) await deleteDeviceCopy();
}

export async function deleteDeviceCopy() {
  era++;
  try {
    await tillDb("copy", "readwrite", (store) => store.clear());
  } catch {
    // Nothing could have been stored either.
  }
}

/** `failed`: the server is there, but this didn't work. */
export type Reach = "reached" | "unreached" | "failed" | "signin";

const TIMEOUT_MS = 10_000;

async function refresh(): Promise<Reach> {
  const startedIn = era;
  let answer: Partial<PartsAnswer> & { copy?: DeviceCopy | null; unchanged?: true; error?: string };
  let status: number;
  const saved = await readDeviceCopy();
  const records = await recordHashes();
  const known = writeKnown({ ...saved?.parts, ...records });
  try {
    // `known` is for a server still on the version before the parts, as after a release is taken back.
    const res = await fetch(`/api/pos/snapshot?parts=${known}${saved ? `&known=${saved.hash}` : ""}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
    if (isGatewayDown(status)) return "unreached";
    if (status >= 500) return "failed";
    answer = await res.json();
  } catch {
    return "unreached";
  }
  // Signed out elsewhere, or switched off: this person's copy has no business here any more.
  if (status === 401 && answer.error) {
    await deleteDeviceCopy();
    return "signin";
  }
  if (status !== 200) return answer.error ? "failed" : "unreached";
  try {
    if (answer.parts) {
      const copy = joinParts(answer as PartsAnswer, saved);
      if (!copy) return "failed";
      await write(copy, startedIn, () => writeRecords(answer.records, records, copy.owner, copy.takenAt));
    } else if (answer.unchanged && saved && answer.takenAt) await write({ ...saved, takenAt: answer.takenAt }, startedIn);
    else if (answer.copy) await write(answer.copy, startedIn);
    // Only a clear "no copy" deletes it: a stray page answering in the server's place must not.
    else if (answer.copy === null) await deleteDeviceCopy();
    else return "unreached";
    // Asks the browser not to clear the copy when the disk gets full.
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // No room for it: the copy already here stays, and the next refresh tries again.
  }
  return "reached";
}

let running: Promise<Reach> | null = null;
let again = false;

/** Takes a fresh copy. Calls made while one is under way are answered by a single further one. */
export function refreshDeviceCopy(): Promise<Reach> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    let reach: Reach;
    do {
      again = false;
      reach = await refresh();
    } while (again);
    return reach;
  })().finally(() => {
    running = null;
  });
  return running;
}
