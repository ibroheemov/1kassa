// Reads and cleans the supplier card fields sent by the New design form.

export type SupplierDocument = { name: string; type: string; size: number; dataUrl: string };

export type SupplierInput = {
  name?: string;
  phone?: string | null;
  extraPhones?: string[];
  markupPercent?: number;
  note?: string | null;
  legalName?: string | null;
  legalAddress?: string | null;
  country?: string | null;
  bankAccount?: string | null;
  inn?: string | null;
  mfo?: string | null;
  documents?: SupplierDocument[];
};

export const MAX_DOCUMENTS = 5;
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;
export const DOCUMENT_TYPES = ["image/jpeg", "image/png", "application/pdf"];

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, max);
  return trimmed || null;
}

function digits(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  return value.replace(/\D/g, "").slice(0, max) || null;
}

/** Only the keys present in `body` end up in the result, so the same function serves create and partial update. */
export function parseSupplierInput(body: Record<string, unknown>): { data: SupplierInput } | { error: string } {
  const data: SupplierInput = {};

  if ("name" in body) {
    const name = text(body.name, 120);
    if (!name) return { error: "Nomini kiriting" };
    data.name = name;
  }
  if ("phone" in body) data.phone = text(body.phone, 30);
  if ("extraPhones" in body) {
    data.extraPhones = Array.isArray(body.extraPhones)
      ? body.extraPhones.map((p) => text(p, 30)).filter((p): p is string => !!p).slice(0, 10)
      : [];
  }
  if ("markupPercent" in body) {
    const value = Number(body.markupPercent);
    if (!Number.isFinite(value) || value < 0 || value > 1000) return { error: "Ustama 0 dan 1000 gacha bo‘lishi kerak" };
    data.markupPercent = Math.round(value * 100) / 100;
  }
  if ("note" in body) data.note = text(body.note, 1000);
  if ("legalName" in body) data.legalName = text(body.legalName, 160);
  if ("legalAddress" in body) data.legalAddress = text(body.legalAddress, 240);
  if ("country" in body) data.country = text(body.country, 60);
  if ("bankAccount" in body) data.bankAccount = digits(body.bankAccount, 24);
  if ("inn" in body) data.inn = digits(body.inn, 9);
  if ("mfo" in body) data.mfo = digits(body.mfo, 5);

  if ("documents" in body) {
    const list = Array.isArray(body.documents) ? body.documents : [];
    if (list.length > MAX_DOCUMENTS) return { error: `Ko‘pi bilan ${MAX_DOCUMENTS} ta hujjat yuklash mumkin` };
    const documents: SupplierDocument[] = [];
    for (const item of list as Record<string, unknown>[]) {
      const name = text(item?.name, 160);
      const type = typeof item?.type === "string" ? item.type : "";
      const dataUrl = typeof item?.dataUrl === "string" ? item.dataUrl : "";
      if (!name || !DOCUMENT_TYPES.includes(type) || !dataUrl.startsWith(`data:${type};base64,`)) {
        return { error: "Hujjat JPG, PNG yoki PDF formatida bo‘lishi kerak" };
      }
      // Base64 is about a third larger than the file itself.
      if (dataUrl.length > MAX_DOCUMENT_BYTES * 1.4) return { error: `“${name}” hajmi 2 MB dan oshmasligi kerak` };
      documents.push({ name, type, size: Number(item.size) || 0, dataUrl });
    }
    data.documents = documents;
  }

  return { data };
}
