// The sidebar as each person arranged it: which section every item sits in, in what order, and what the sections are
// called. Saved on User.menuLayout; null means the built-in menu.

export const NAV_GROUPS = ["Savdo", "Boshqaruv", "Ombor"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export const GROUP_NAME_MAX = 24;

export type MenuLayout = {
  order: Record<NavGroup, string[]>;
  /** Only the sections the person renamed. */
  names: Partial<Record<NavGroup, string>>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** A saved or posted value as a MenuLayout, dropping anything malformed. */
export function parseMenuLayout(raw: unknown): MenuLayout | null {
  if (!isRecord(raw) || !isRecord(raw.order)) return null;
  const order = raw.order;
  const names = isRecord(raw.names) ? raw.names : {};
  const seen = new Set<string>();
  const layout: MenuLayout = { order: { Savdo: [], Boshqaruv: [], Ombor: [] }, names: {} };
  for (const group of NAV_GROUPS) {
    const ids = Array.isArray(order[group]) ? (order[group] as unknown[]) : [];
    for (const id of ids.slice(0, 100)) {
      if (typeof id !== "string" || id.length > 100 || seen.has(id)) continue;
      seen.add(id);
      layout.order[group].push(id);
    }
    const name = names[group];
    if (typeof name === "string" && name.trim()) layout.names[group] = name.slice(0, GROUP_NAME_MAX);
  }
  return layout;
}

/**
 * Every menu item placed in its section: the saved order first, then items the saved layout does not know (added to the
 * app later) at the end of their built-in section.
 */
export function arrangeMenu(items: { id: string; group: NavGroup }[], layout: MenuLayout | null): Record<NavGroup, string[]> {
  const known = new Set(items.map((item) => item.id));
  const order: Record<NavGroup, string[]> = { Savdo: [], Boshqaruv: [], Ombor: [] };
  for (const group of NAV_GROUPS) order[group] = (layout?.order[group] ?? []).filter((id) => known.has(id));
  const placed = new Set(NAV_GROUPS.flatMap((group) => order[group]));
  for (const item of items) if (!placed.has(item.id)) order[item.group].push(item.id);
  return order;
}

/** Puts `id` into `group` before the item `beforeId`, or at its end. */
export function moveMenuItem(order: Record<NavGroup, string[]>, id: string, group: NavGroup, beforeId: string | null) {
  const next = { ...order };
  for (const key of NAV_GROUPS) next[key] = order[key].filter((item) => item !== id);
  const at = beforeId ? next[group].indexOf(beforeId) : -1;
  next[group].splice(at < 0 ? next[group].length : at, 0, id);
  return next;
}
