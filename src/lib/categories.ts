// How categories are ordered and drawn. No server imports, so the browser can use it too.

/** Every category list: pinned first, then the hand-set order, then the name. */
export const CATEGORY_ORDER = [{ isPinned: "desc" as const }, { sortOrder: "asc" as const }, { name: "asc" as const }];

/** The same order for rows already in the browser. */
export function compareCategories(
  a: { isPinned: boolean; sortOrder: number; name: string },
  b: { isPinned: boolean; sortOrder: number; name: string },
): number {
  return Number(b.isPinned) - Number(a.isPinned) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
}

export const CATEGORY_COLORS = {
  blue: "#3b82f6",
  green: "#16a34a",
  rose: "#e11d48",
  violet: "#7c3aed",
  cyan: "#0891b2",
  orange: "#ea580c",
  pink: "#db2777",
  slate: "#64748b",
} as const;

export const CATEGORY_ICON_KEYS = [
  "tag", "tv", "fridge", "washer", "phone", "kitchen", "air", "heater",
  "audio", "bike", "car", "toy", "beauty", "tools",
] as const;

export type CategoryColor = keyof typeof CATEGORY_COLORS;
export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

export const isCategoryColor = (v: unknown): v is CategoryColor => typeof v === "string" && Object.hasOwn(CATEGORY_COLORS, v);
export const isCategoryIcon = (v: unknown): v is CategoryIconKey => (CATEGORY_ICON_KEYS as readonly string[]).includes(v as string);

/** The look and pin fields of a create or edit request. A field that wasn't sent is left as it is. */
export function categoryLook(body: { icon?: unknown; color?: unknown; isPinned?: unknown }) {
  return {
    ...(body.icon !== undefined ? { icon: isCategoryIcon(body.icon) ? body.icon : null } : {}),
    ...(body.color !== undefined ? { color: isCategoryColor(body.color) ? body.color : null } : {}),
    ...(typeof body.isPinned === "boolean" ? { isPinned: body.isPinned } : {}),
  };
}
