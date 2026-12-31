import type { DeviceCopy } from "./deviceCopy";
import type { RecordHashes, RecordsAnswer } from "./copyParts";
import type { Due } from "./installmentPlan";
import type { SaleListRow } from "./salesList";
import { tillDb } from "./tillDb";

// What the pages other than the sale screen show while the server can't be reached. Each kind lies in a record of its
// own beside the copy, so that searching products doesn't read it, and is deleted together with it. Dates without a
// time are YYYY-MM-DD. What is late is worked out on the device: the days go on without the server.

/** What a customer still owes the store, over all their nasiya and Qarz daftari debts. */
export type CustomerDebt = {
  id: string;
  debt: number;
  /** The earliest day something was, or is, to be paid. */
  due: string;
};

export type SavedPayment = { amount: number; date: string };

/** A nasiya contract of any branch: open, or paid off in the last days. */
export type SavedContract = {
  id: string;
  number: string;
  customer: string;
  phone: string | null;
  items: { name: string; qty: number; unit?: string }[];
  /** The whole price: the down payment and what was financed. */
  total: number;
  downPayment: number;
  financed: number;
  paid: number;
  dues: Due[];
  payments: SavedPayment[];
  date: string;
};

/** A debt in the branch's Qarz daftari: open, or paid off in the last days. */
export type SavedDebt = {
  id: string;
  debtor: string;
  phone: string | null;
  item: string;
  total: number;
  paid: number;
  due: string;
  date: string;
  receipt: string | null;
  payments: SavedPayment[];
};

export type SavedSale = Omit<SaleListRow, "profit">;

/** The branch's money and tills. Only for people who see what a drawer should hold on the usual Kassa page. */
export type SavedCash = {
  cash: number;
  card: number;
  /** Active ones; `expected` is what should be in the drawer, `openedBy` who works at it now. */
  drawers: { id: string; name: string; expected: number; openedBy: string | null; openedAt: string | null }[];
  /** The latest first. */
  shifts: {
    id: string;
    drawer: string;
    openedBy: string;
    openedAt: string;
    openingCounted: number;
    openingDifference: number;
    closedBy: string | null;
    closedAt: string | null;
    /** Null while open, or when an admin closed it without counting. */
    closingCounted: number | null;
    closingDifference: number;
  }[];
};

/** A row of the branch's cash book. */
export type SavedEntry = {
  id: string;
  at: string;
  in: boolean;
  amount: number;
  /** As written on the row: "Naqd", "Karta", or the store's own method. */
  method: string;
  title: string;
  note: string | null;
  /** The sale it belongs to was cancelled. */
  canceled: boolean;
};

export type DeviceRecords = {
  debts: CustomerDebt[];
  contracts: SavedContract[];
  /** Missing while the store has Qarz daftari switched off. */
  debtBook: SavedDebt[];
  salesToday: SavedSale[];
  /** The days before today, apart so that a sale doesn't download them all again. */
  salesBefore: SavedSale[];
  cash: SavedCash;
  bookToday: SavedEntry[];
  bookBefore: SavedEntry[];
};
export type RecordName = keyof DeviceRecords;
export const RECORD_NAMES = ["debts", "contracts", "debtBook", "salesToday", "salesBefore", "cash", "bookToday", "bookBefore"] as const satisfies readonly RecordName[];

/** How far back sales, the cash book and shifts go. */
export const DAYS_KEPT = 30;
/** Sales, and cash book rows, of the days before today; the latest are kept. */
export const ROWS_KEPT = 5000;

/** Money matters are not shown, or kept, on a device the server hasn't heard from for this long. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

type Saved<N extends RecordName> = { hash: string; data: DeviceRecords[N] };

/** Whose the records are, and which of them the server last said are right. Written last, so it never speaks too soon. */
type Seen = { owner: DeviceCopy["owner"]; takenAt: string; hashes: RecordHashes };

const readSeen = async () => ((await tillDb("copy", "readonly", (store) => store.get("records"))) as Seen | undefined) ?? null;

/** The hashes of what is here, to ask only for what changed. */
export async function recordHashes(): Promise<RecordHashes> {
  try {
    const here = await tillDb("copy", "readonly", (store) => store.getAllKeys());
    return Object.fromEntries(Object.entries((await readSeen())?.hashes ?? {}).filter(([name]) => here.includes(name)));
  } catch {
    return {};
  }
}

/** Saves what came, and marks what is unchanged as fresh. What the server leaves out this person may not see. */
export async function writeRecords(came: RecordsAnswer | undefined, known: RecordHashes, owner: DeviceCopy["owner"], takenAt: string) {
  const hashes: RecordHashes = {};
  for (const name of RECORD_NAMES) {
    const answer = came?.[name];
    if (answer?.data) await tillDb("copy", "readwrite", (store) => store.put({ hash: answer.hash, data: answer.data }, name));
    else if (!answer || known[name] !== answer.hash) {
      await tillDb("copy", "readwrite", (store) => store.delete(name));
      continue;
    }
    hashes[name] = answer.hash;
  }
  await tillDb("copy", "readwrite", (store) => store.put({ owner, takenAt, hashes } satisfies Seen, "records"));
}

/** What is on the device for the person and branch of the copy; "old" when it was there too long, and is deleted now. */
export type OpenedRecords = Partial<DeviceRecords> | "old";

export async function openRecords(owner: DeviceCopy["owner"], now: Date): Promise<OpenedRecords> {
  try {
    const seen = await readSeen();
    if (!seen || seen.owner.storeId !== owner.storeId || seen.owner.branchId !== owner.branchId || seen.owner.userId !== owner.userId) return {};
    if (now.getTime() - new Date(seen.takenAt).getTime() > KEEP_MS) {
      for (const name of RECORD_NAMES) await tillDb("copy", "readwrite", (store) => store.delete(name));
      return "old";
    }
    const opened: Partial<Record<RecordName, unknown>> = {};
    for (const name of RECORD_NAMES) {
      const saved = (await tillDb("copy", "readonly", (store) => store.get(name))) as Saved<typeof name> | undefined;
      if (saved && saved.hash === seen.hashes[name]) opened[name] = saved.data;
    }
    return opened as Partial<DeviceRecords>;
  } catch {
    return {};
  }
}
