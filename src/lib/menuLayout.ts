// The sidebar as each person arranged it: its sections (the built-in ones plus their own), which section every item sits
// in, in what order, which sections are folded away, and what the person calls the items. Saved on User.menuLayout; null means the built-in menu.

export const NAV_GROUPS = ["Savdo", "Boshqaruv", "Ombor"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export const GROUP_NAME_MAX = 24;
export const ITEM_NAME_MAX = 30;
export const GROUPS_MAX = 12;
export const NEW_GROUP_NAME = "Yangi bo‘lim";

export type MenuOrder = Record<string, string[]>;

export type MenuLayout = {
  /** Section ids from top to bottom: the built-in ones and the person's own ("s-…"). */
  groups: string[];
  order: MenuOrder;
  /** The names of the person's own sections, and of the built-in ones they renamed. */
  names: Record<string, string>;
  /** What the person calls the menu items they renamed, by item id. */
  labels: Record<string, string>;
  /** Folded sections. */
  closed: string[];
};

export const isBuiltInGroup = (id: string): id is NavGroup => (NAV_GROUPS as readonly string[]).includes(id);

const isCustomGroup = (id: string) => /^s-[a-z0-9]{1,12}$/.test(id);

export const newGroupId = () => `s-${Math.random().toString(36).slice(2, 10)}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Every section id in order: the listed ones, then any built-in section the list leaves out. */
function sectionIds(listed: unknown): string[] {
  const ids = (Array.isArray(listed) ? listed : []).filter(
    (id): id is string => typeof id === "string" && (isBuiltInGroup(id) || isCustomGroup(id))
  );
  const unique = [...new Set(ids)];
  const custom = unique.filter(isCustomGroup).slice(0, GROUPS_MAX - NAV_GROUPS.length);
  return [...unique.filter((id) => isBuiltInGroup(id) || custom.includes(id)), ...NAV_GROUPS.filter((id) => !unique.includes(id))];
}

/** A saved or posted value as a MenuLayout, dropping anything malformed. */
export function parseMenuLayout(raw: unknown): MenuLayout | null {
  if (!isRecord(raw) || !isRecord(raw.order)) return null;
  const order = raw.order;
  const names = isRecord(raw.names) ? raw.names : {};
  const seen = new Set<string>();
  const layout: MenuLayout = { groups: sectionIds(raw.groups), order: {}, names: {}, labels: {}, closed: [] };
  for (const group of layout.groups) {
    const ids = Array.isArray(order[group]) ? (order[group] as unknown[]) : [];
    layout.order[group] = [];
    for (const id of ids.slice(0, 100)) {
      if (typeof id !== "string" || id.length > 100 || seen.has(id)) continue;
      seen.add(id);
      layout.order[group].push(id);
    }
    const name = names[group];
    if (typeof name === "string" && name.trim()) layout.names[group] = name.slice(0, GROUP_NAME_MAX);
    else if (isCustomGroup(group)) layout.names[group] = NEW_GROUP_NAME;
  }
  const labels = isRecord(raw.labels) ? Object.entries(raw.labels) : [];
  for (const [id, label] of labels.slice(0, 100)) {
    if (id.length <= 100 && typeof label === "string" && label.trim()) layout.labels[id] = label.trim().slice(0, ITEM_NAME_MAX);
  }
  const closed = Array.isArray(raw.closed) ? raw.closed : [];
  layout.closed = layout.groups.filter((group) => closed.includes(group));
  return layout;
}

/**
 * Every menu item placed in its section: the saved order first, then items the saved layout does not know (added to the
 * app later, or left behind by a deleted section) at the end of their built-in section.
 */
export function arrangeMenu(items: { id: string; group: NavGroup }[], layout: MenuLayout | null): MenuOrder {
  const known = new Set(items.map((item) => item.id));
  const groups = layout?.groups ?? [...NAV_GROUPS];
  const order: MenuOrder = {};
  for (const group of groups) order[group] = (layout?.order[group] ?? []).filter((id) => known.has(id));
  const placed = new Set(Object.values(order).flat());
  for (const item of items) if (!placed.has(item.id)) order[item.group].push(item.id);
  return order;
}

/** Puts `id` into `group` before the item `beforeId`, or at its end. */
export function moveMenuItem(order: MenuOrder, id: string, group: string, beforeId: string | null): MenuOrder {
  const next: MenuOrder = {};
  for (const [key, ids] of Object.entries(order)) next[key] = ids.filter((item) => item !== id);
  const at = beforeId ? next[group].indexOf(beforeId) : -1;
  next[group].splice(at < 0 ? next[group].length : at, 0, id);
  return next;
}
