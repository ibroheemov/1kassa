"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2, type LucideIcon } from "lucide-react";
import {
  GROUP_NAME_MAX,
  GROUPS_MAX,
  isBuiltInGroup,
  ITEM_NAME_MAX,
  moveMenuItem,
  NEW_GROUP_NAME,
  newGroupId,
  type MenuLayout,
  type NavGroup,
} from "@/lib/menuLayout";
import { MenuIcon } from "./MobileNav";

export type EditorItem = { id: string; label: string; icon: LucideIcon };

/**
 * The sidebar while it is being arranged: items are dragged (or moved with the arrow keys) within and between
 * sections, headings and item names are text fields, and sections can be added, moved and (the person's own) deleted.
 */
export function SidebarMenuEditor({
  draft,
  items,
  homeOf,
  onChange,
}: {
  draft: MenuLayout;
  /** The items this store's menu shows. Hidden ones keep their place in the draft. */
  items: Map<string, EditorItem>;
  /** The built-in section an item goes back to when its section is deleted. */
  homeOf: (id: string) => NavGroup;
  onChange: (update: (draft: MenuLayout) => MenuLayout) => void;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function addGroup() {
    const id = newGroupId();
    onChange((current) => ({
      ...current,
      groups: [...current.groups, id],
      order: { ...current.order, [id]: [] },
      names: { ...current.names, [id]: NEW_GROUP_NAME },
    }));
    // The new name is selected, ready to be typed over.
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[data-menu-group="${id}"] input`)?.select());
  }

  function removeGroup(id: string) {
    onChange((current) => {
      const order = { ...current.order };
      const left = order[id];
      delete order[id];
      for (const item of left) order[homeOf(item)] = [...order[homeOf(item)], item];
      const names = { ...current.names };
      delete names[id];
      return {
        ...current,
        groups: current.groups.filter((group) => group !== id),
        order,
        names,
        closed: current.closed.filter((group) => group !== id),
      };
    });
  }

  function moveGroup(id: string, by: number) {
    onChange((current) => {
      const groups = [...current.groups];
      const at = groups.indexOf(id);
      if (at < 0 || at + by < 0 || at + by >= groups.length) return current;
      [groups[at], groups[at + by]] = [groups[at + by], groups[at]];
      return { ...current, groups };
    });
  }

  function move(id: string, group: string, beforeId: string | null) {
    onChange((current) => ({ ...current, order: moveMenuItem(current.order, id, group, beforeId) }));
  }

  // Followed on the window: the row is re-mounted when it changes section, which would drop a pointer capture.
  function start(event: React.PointerEvent<HTMLElement>, id: string) {
    // A press in the name field places the cursor instead of dragging the row.
    if (event.button !== 0 || (event.target as Element).closest("input")) return;
    event.preventDefault();
    stop.current?.();
    const sidebar = event.currentTarget.closest("aside");
    let over: string | null = null;
    setDragging(id);

    function follow(moved: PointerEvent) {
      const box = sidebar?.getBoundingClientRect();
      if (box && moved.clientY < box.top + 56) sidebar!.scrollBy(0, -12);
      else if (box && moved.clientY > box.bottom - 56) sidebar!.scrollBy(0, 12);

      const target = document.elementFromPoint(moved.clientX, moved.clientY);
      const row = target?.closest<HTMLElement>("[data-menu-id]")?.dataset.menuId ?? null;
      const group = target?.closest<HTMLElement>("[data-menu-group]")?.dataset.menuGroup;
      // Acts on entering a row or section only, so two rows can't keep swapping under a still pointer.
      const key = `${group}|${row}`;
      if (key === over) return;
      over = key;
      if (row === id || !group) return;
      onChange((current) => {
        const list = current.order[group];
        if (!row) return list.includes(id) ? current : { ...current, order: moveMenuItem(current.order, id, group, null) };
        // Moving down within a section lands after the row under the pointer, otherwise before it.
        const from = list.indexOf(id);
        const to = list.indexOf(row);
        const before = from >= 0 && from < to ? (list[to + 1] ?? null) : row;
        return { ...current, order: moveMenuItem(current.order, id, group, before) };
      });
    }
    function end() {
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stop.current = null;
      setDragging(null);
    }
    window.addEventListener("pointermove", follow);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    stop.current = end;
  }

  function step(event: React.KeyboardEvent, id: string, group: string) {
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!by) return;
    event.preventDefault();
    const list = draft.order[group].filter((item) => item === id || items.has(item));
    const at = list.indexOf(id);
    if (at + by >= 0 && at + by < list.length) move(id, group, by < 0 ? list[at - 1] : (list[at + 2] ?? null));
    else {
      // Past the end of a section: into the one next to it.
      const next = draft.groups[draft.groups.indexOf(group) + by];
      if (next) move(id, next, by < 0 ? null : (draft.order[next][0] ?? null));
    }
    // The row may have been re-mounted elsewhere.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-menu-id="${id}"] .rf-menu-grip`)?.focus());
  }

  return (
    <>
      {draft.groups.map((group, index) => {
        const builtIn = isBuiltInGroup(group);
        const fallback = builtIn ? group : NEW_GROUP_NAME;
        const name = draft.names[group] ?? fallback;
        const label = name.trim() || fallback;
        return (
        <div className="sb-group rf-menu-edit" key={group} role="group" aria-label={label} data-menu-group={group}>
          <div className="rf-menu-head">
            <input
              className="rf-menu-name"
              value={name}
              maxLength={GROUP_NAME_MAX}
              placeholder={fallback}
              aria-label={`${label} bo‘limi nomi`}
              onChange={(event) => {
                const value = event.target.value;
                onChange((current) => ({ ...current, names: { ...current.names, [group]: value } }));
              }}
            />
            <button type="button" className="rf-menu-tool" title="Yuqoriga" aria-label={`${label}: yuqoriga`} disabled={index === 0} onClick={() => moveGroup(group, -1)}>
              <ChevronUp size={16} />
            </button>
            <button type="button" className="rf-menu-tool" title="Pastga" aria-label={`${label}: pastga`} disabled={index === draft.groups.length - 1} onClick={() => moveGroup(group, 1)}>
              <ChevronDown size={16} />
            </button>
            {!builtIn && (
              <button type="button" className="rf-menu-tool" title="Bo‘limni o‘chirish" aria-label={`${label} bo‘limini o‘chirish`} onClick={() => removeGroup(group)}>
                <Trash2 size={16} />
              </button>
            )}
          </div>
          {!draft.order[group].some((id) => items.has(id)) && <p className="rf-menu-empty">Bandlarni shu yerga torting</p>}
          {draft.order[group].map((id) => {
            const item = items.get(id);
            if (!item) return null;
            return (
              <div
                key={id}
                data-menu-id={id}
                className={`sb-item rf-menu-row${dragging === id ? " is-dragging" : ""}`}
                onPointerDown={(event) => start(event, id)}
              >
                <MenuIcon label={item.label} />
                <item.icon className="ic" size={20} />
                <input
                  className="rf-menu-label"
                  value={draft.labels[id] ?? item.label}
                  maxLength={ITEM_NAME_MAX}
                  placeholder={item.label}
                  aria-label={`${item.label} nomi`}
                  onChange={(event) => {
                    const value = event.target.value;
                    onChange((current) => ({ ...current, labels: { ...current.labels, [id]: value } }));
                  }}
                />
                <button
                  type="button"
                  className="rf-menu-grip"
                  aria-label={`${item.label}: joyini o‘zgartirish uchun torting yoki yuqori/pastga tugmalarini bosing`}
                  onKeyDown={(event) => step(event, id, group)}
                >
                  <GripVertical className="ic" size={16} />
                </button>
              </div>
            );
          })}
        </div>
        );
      })}
      {draft.groups.length < GROUPS_MAX && (
        <div className="sb-group">
          <button type="button" className="sb-item rf-menu-add" onClick={addGroup}>
            <Plus className="ic" size={20} />
            <span>Bo‘lim qo‘shish</span>
          </button>
        </div>
      )}
    </>
  );
}
