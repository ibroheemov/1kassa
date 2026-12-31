// The units goods are counted in. A product keeps its unit as text, and imported ones can be anything.
import { MAX_QTY, formatQty, isWholeQty, roundQty, sumQty } from "./qty";

export const UNITS = [
  { value: "dona", label: "Dona", fractions: false },
  { value: "kg", label: "Kg", fractions: true },
  { value: "tonna", label: "Tonna", fractions: true },
  { value: "litr", label: "Litr", fractions: true },
  { value: "metr", label: "Metr", fractions: true },
  { value: "m²", label: "m²", fractions: true },
  { value: "m³", label: "m³", fractions: true },
  { value: "qop", label: "Qop", fractions: false },
  { value: "quti", label: "Quti", fractions: false },
  { value: "rulon", label: "Rulon", fractions: false },
  { value: "list", label: "List", fractions: false },
  { value: "to‘plam", label: "To‘plam", fractions: false },
  { value: "xizmat", label: "Xizmat", fractions: false },
] as const;

// How else people write them, in spreadsheets above all. Compared without dots, spaces and capitals.
const SPELLINGS: Record<string, string> = {
  ...spelled("dona", "ta", "sht", "pcs", "pc", "шт", "штук", "штука", "дона", "та"),
  ...spelled("kg", "kilogramm", "kilogram", "kilo", "кг", "килограмм", "килограм", "кило"),
  ...spelled("tonna", "t", "tn", "т", "тн", "тонна", "тонн"),
  ...spelled("litr", "l", "lt", "л", "литр", "литров"),
  ...spelled("metr", "m", "м", "метр", "метров", "пм", "погм"),
  ...spelled("m²", "m2", "м2", "м²", "kvm", "kvmetr", "квм", "квметр"),
  ...spelled("m³", "m3", "м3", "м³", "kub", "kubm", "kubmetr", "куб", "кубм", "кубметр"),
  ...spelled("qop", "меш", "мешок", "қоп"),
  ...spelled("quti", "karobka", "кор", "коробка", "қути"),
  ...spelled("rulon", "рул", "рулон"),
  ...spelled("list", "лист"),
  ...spelled("to‘plam", "to'plam", "toplam", "komplekt", "компл", "комплект", "тўплам"),
  ...spelled("xizmat", "услуга", "хизмат"),
};

function spelled(unit: string, ...ways: string[]) {
  return Object.fromEntries([unit, ...ways].map((way) => [plain(way), unit]));
}

function plain(text: string) {
  return text.toLowerCase().replace(/[‘’ʻʼ`´]/g, "'").replace(/[\s.]/g, "");
}

/** The unit as we write it ("Кг." → "kg"); a unit we don't know stays as it was typed. */
export function normalizeUnit(text: string) {
  const known = plain(text);
  return Object.hasOwn(SPELLINGS, known) ? SPELLINGS[known] : text.trim();
}

/** Whether a part of one can be sold (2.5 kg). Units we don't know are sold whole. */
export function allowsFractions(unit: string) {
  const wanted = normalizeUnit(unit);
  return UNITS.some((known) => known.value === wanted && known.fractions);
}

// `on` below is the store's “Kasr miqdorlar” switch. Without it every quantity is whole, whatever the unit. A null
// unit is a line typed by hand that has none, and takes decimals.

const takesDecimals = (unit: string | null, on: boolean) => on && (unit === null || allowsFractions(unit));

/** A sent quantity that can be kept as it is: whole, or with up to 3 decimals where the unit allows them. */
export function fitsUnit(qty: unknown, unit: string | null, on: boolean): qty is number {
  if (isWholeQty(qty)) return true;
  return typeof qty === "number" && Math.abs(qty) <= MAX_QTY && roundQty(qty) === qty && takesDecimals(unit, on);
}

/** A sent quantity rounded to what its unit allows; 0 when it isn't a number. */
export function roundToUnit(raw: unknown, unit: string | null, on: boolean) {
  const qty = Number(raw) || 0;
  return takesDecimals(unit, on) ? roundQty(qty) : Math.round(qty);
}

/** The same for a line that must hold something: an empty or negative one counts as 1. */
export function lineQty(raw: unknown, unit: string | null, on: boolean) {
  const qty = roundToUnit(raw, unit, on);
  return qty > 0 ? qty : 1;
}

export function misfitMessage(unit: string | null, on: boolean) {
  return takesDecimals(unit, on) ? "Miqdorda ko‘pi bilan 3 ta kasr xonasi bo‘lsin" : "Soni butun son bo‘lsin";
}

/** The most of a product that can go into a cart: all of its stock, without the broken piece where only whole ones are sold. */
export function sellableQty(product: { stock: number; unit: string }, on: boolean) {
  return takesDecimals(product.unit, on) ? product.stock : Math.floor(product.stock);
}

// How quantities are written. An empty unit is a piece.

export const qtyText = (qty: number, unit?: string | null) => `${formatQty(qty)} ${unit || "dona"}`;

/** After a name, where plain pieces need no unit: "Sement × 3", "Mix × 2.5 kg". */
export const timesText = (qty: number, unit?: string | null) => (!unit || normalizeUnit(unit) === "dona" ? String(qty) : `${qty} ${unit}`);

/** The unit to show beside an amount or a price at the till; none for plain pieces and services, where "1" is clear. */
export function shownUnit(unit?: string | null) {
  const known = normalizeUnit(unit || "dona");
  return known === "dona" || known === "xizmat" ? null : unit!;
}

/** What several goods add up to. Kilos and pieces don't: then `unit` is null and only the `kinds` count. */
export type QtyTotal = { qty: number; unit: string | null; kinds: number };

/** `key` tells products apart where one can be on several lines. */
export function totalOf(lines: { qty: number; unit?: string | null; key?: string }[]): QtyTotal {
  const units = new Set(lines.map((line) => normalizeUnit(line.unit || "dona")));
  return {
    qty: sumQty(lines),
    unit: units.size > 1 ? null : ([...units][0] ?? "dona"),
    kinds: new Set(lines.map((line, i) => line.key ?? i)).size,
  };
}

/** The same for a spreadsheet, where the number has to stay a number. */
export const totalCells = (total: QtyTotal): [number, string] => (total.unit === null ? [total.kinds, "xil"] : [total.qty, total.unit]);

/** The number and its word: ["7.5", "kg"], or ["3", "xil"] for mixed units. */
export const totalParts = (total: QtyTotal): [string, string] => {
  const [qty, unit] = totalCells(total);
  return [formatQty(qty), unit];
};

export const totalText = (total: QtyTotal) => totalParts(total).join(" ");

type OrderLine = { unit: string; orderedQty: number; receivedQty: number };

/** How much of an order has come. With mixed units it counts the goods that have fully come. */
export function orderTotals(items: OrderLine[]) {
  const total = totalOf(items.map((i) => ({ qty: i.orderedQty, unit: i.unit })));
  const [ordered, unit] = totalCells(total);
  const received = total.unit === null ? items.filter((i) => i.receivedQty >= i.orderedQty).length : sumQty(items.map((i) => ({ qty: i.receivedQty })));
  return { ordered, received, unit };
}

/** The same as text: "1.2 / 3.5 kg". */
export function orderProgress(items: OrderLine[]) {
  const { ordered, received, unit } = orderTotals(items);
  return `${formatQty(received)} / ${formatQty(ordered)} ${unit}`;
}

/** The same in percent. With mixed units each product weighs the same, however much of it was ordered. */
export function orderPercent(items: OrderLine[]) {
  const { ordered, received, unit } = orderTotals(items);
  const shares = items.map((i) => (i.orderedQty > 0 ? Math.min(1, i.receivedQty / i.orderedQty) : 1));
  const part = unit === "xil" ? shares.reduce((sum, share) => sum + share, 0) / items.length : ordered > 0 ? received / ordered : 0;
  // 100 only once everything has come.
  return part >= 1 ? 100 : Math.min(99, Math.round(part * 100));
}
