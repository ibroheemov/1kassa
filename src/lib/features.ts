// Optional features of the New design. A store switches each one on in Sozlamalar; until then it stays hidden.
// Turning a feature off only hides it: the data behind it (groups, tags, loyalty tiers, orders) is kept.

export type FeatureKey = "requireShift" | "offlineSales" | "installments" | "wholesale" | "delivery" | "customerGroups" | "loyalty" | "debtBook" | "xaqdorlar" | "thirdParty" | "customerOrders" | "fractionalQty";

export type FeatureDefinition = {
  key: FeatureKey;
  label: string;
  description: string;
  area: "Kassa" | "Mijozlar" | "Savdo" | "Moliya";
  default: boolean;
  /** Not ready for stores yet: left out of Sozlamalar, and switched on in the database for a trial. */
  hidden?: true;
};

export const FEATURES: FeatureDefinition[] = [
  {
    key: "requireShift",
    label: "Smenasiz sotishni taqiqlash",
    description: "Kassir smena ochmaguncha sotuv, to‘lov qabul qilish va kassadan pul chiqarish mumkin emas. Administrator kassadan pulni smenasiz ham olishi mumkin.",
    area: "Kassa",
    default: false,
  },
  {
    key: "offlineSales",
    label: "Oflayn savdo",
    description: "Internet yoki server ishlamay qolganda kassada naqd va karta bilan sotish mumkin. Buning uchun mahsulotlar va mijozlar ro‘yxati shu qurilmada saqlanadi.",
    area: "Kassa",
    default: false,
    hidden: true,
  },
  {
    key: "installments",
    label: "Nasiya",
    description: "Kassada va “Nasiya” sahifasida yangi shartnoma tuzish mumkin. O‘chirilsa, mavjud shartnomalar sahifada qoladi.",
    area: "Savdo",
    default: true,
  },
  {
    key: "wholesale",
    label: "Ulgurji savdo",
    description: "Kassada “Ulgurji” belgisi ko‘rinadi.",
    area: "Kassa",
    default: false,
  },
  {
    key: "delivery",
    label: "Yetkazib berish",
    description: "Kassada “Yetkazib berish kerak” bo‘limi va yetkazib berish sanasi, manzili ko‘rinadi.",
    area: "Kassa",
    default: false,
  },
  {
    key: "customerGroups",
    label: "Guruhlar va teglar",
    description: "Mijozlar bo‘limida “Guruhlar va teglar” sahifasi ochiladi.",
    area: "Mijozlar",
    default: false,
  },
  {
    key: "loyalty",
    label: "Sodiqlik dasturi",
    description: "Mijozlar bo‘limida “Sodiqlik dasturi” sahifasi ochiladi.",
    area: "Mijozlar",
    default: false,
  },
  {
    key: "debtBook",
    label: "Qarz daftari",
    description: "Yon menyuda “Qarz daftari” sahifasi ochiladi, kassada esa “Qarzga” sotish mumkin bo‘ladi.",
    area: "Savdo",
    default: true,
  },
  {
    key: "xaqdorlar",
    label: "Xaqdorlar",
    description: "Moliya bo‘limida “Xaqdorlar” sahifasi ochiladi.",
    area: "Moliya",
    default: false,
  },
  {
    key: "thirdParty",
    label: "Uchinchi tomon to‘lovlari",
    description: "Moliya bo‘limida “Uchinchi tomon to‘lovlari” sahifasi ochiladi: keyin tushadigan to‘lovlar hisobi.",
    area: "Moliya",
    default: false,
  },
  {
    key: "customerOrders",
    label: "Buyurtmalar",
    description: "Mijozlar bo‘limida “Buyurtmalar” sahifasi ochiladi: do‘kon sahifasidan va yetkazib berish uchun kelgan buyurtmalar, yangi buyurtma va yetkazish eslatmalari.",
    area: "Mijozlar",
    default: false,
  },
  {
    key: "fractionalQty",
    label: "Kasr miqdorlar",
    description: "Kg, litr, metr, m² va m³ da o‘lchanadigan tovarlar miqdorini kasr bilan kiritish mumkin (2,5 kg), o‘lchov birliklari ro‘yxati esa kengayadi.",
    area: "Savdo",
    default: false,
    hidden: true,
  },
];

export type Features = Record<FeatureKey, boolean>;

/** The stored JSON (possibly missing or partial) merged over the defaults. */
export function resolveFeatures(raw: unknown): Features {
  const stored = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(
    FEATURES.map((feature) => [feature.key, typeof stored[feature.key] === "boolean" ? stored[feature.key] : feature.default])
  ) as Features;
}

/**
 * True while the store can still be owed money by a third party: a payment method is marked “Kechiktirilgan”, or a
 * payment is still waiting. Its page must then stay reachable, whatever the switch says.
 */
export function needsThirdParty(deferredPaymentMethods: unknown, hasPending: boolean) {
  const methods = deferredPaymentMethods && typeof deferredPaymentMethods === "object" ? Object.keys(deferredPaymentMethods) : [];
  return hasPending || methods.length > 0;
}

/** The features a store's screens show: the saved switches, with “Uchinchi tomon to‘lovlari” on while it is needed. */
export function storeFeatures(raw: unknown, deferredPaymentMethods: unknown, hasPending: boolean): Features {
  const features = resolveFeatures(raw);
  return { ...features, thirdParty: features.thirdParty || needsThirdParty(deferredPaymentMethods, hasPending) };
}

/** Keeps only known keys with boolean values, for saving. */
export function sanitizeFeatures(raw: unknown): Partial<Features> {
  const stored = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Partial<Features> = {};
  for (const feature of FEATURES) {
    if (typeof stored[feature.key] === "boolean") out[feature.key] = stored[feature.key] as boolean;
  }
  return out;
}
