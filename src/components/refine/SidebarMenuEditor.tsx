"use client";

import { useEffect, useRef, useState } from "react";
import { GripVertical, type LucideIcon } from "lucide-react";
import { GROUP_NAME_MAX, moveMenuItem, NAV_GROUPS, type MenuLayout, type NavGroup } from "@/lib/menuLayout";
import { MenuIcon } from "./MobileNav";

export type EditorItem = { id: string; label: string; icon: LucideIcon };

/**
 * The sidebar while it is being arranged: items are dragged (or moved with the arrow keys) within and between
 * sections, and the section headings are text fields.
 */
export function SidebarMenuEditor({
  draft,
  items,
  onChange,
}: {
  draft: MenuLayout;
  /** The items this store's menu shows. Hidden ones keep their place in the draft. */
  items: Map<string, EditorItem>;
  onChange: (update: (draft: MenuLayout) => MenuLayout) => void;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function move(id: string, group: NavGroup, beforeId: string | null) {
    onChange((current) => ({ ...current, order: moveMenuItem(current.order, id, group, beforeId) }));
  }

  // Followed on the window: the row is re-mounted when it changes section, which would drop a pointer capture.
  function start(event: React.PointerEvent<HTMLElement>, id: string) {
    if (event.button !== 0) return;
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
      const group = target?.closest<HTMLElement>("[data-menu-group]")?.dataset.menuGroup as NavGroup | undefined;
      // Acts on entering a row only, so two rows can't keep swapping under a still pointer.
      if (row === over) return;
      over = row;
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

  function step(event: React.KeyboardEvent, id: string, group: NavGroup) {
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!by) return;
    event.preventDefault();
    const list = draft.order[group].filter((item) => item === id || items.has(item));
    const at = list.indexOf(id);
    if (at + by >= 0 && at + by < list.length) move(id, group, by < 0 ? list[at - 1] : (list[at + 2] ?? null));
    else {
      // Past the end of a section: into the one next to it.
      const next = NAV_GROUPS[NAV_GROUPS.indexOf(group) + by];
      if (next) move(id, next, by < 0 ? null : (draft.order[next][0] ?? null));
    }
    // The row may have been re-mounted elsewhere.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-menu-id="${id}"]`)?.focus());
  }

  return (
    <>
      {NAV_GROUPS.map((group) => (
        <div className="sb-group rf-menu-edit" key={group} role="group" aria-label={draft.names[group] || group} data-menu-group={group}>
          <input
            className="rf-menu-name"
            value={draft.names[group] ?? group}
            maxLength={GROUP_NAME_MAX}
            placeholder={group}
            aria-label={`${group} bo‘limi nomi`}
            onChange={(event) => {
              const name = event.target.value;
              onChange((current) => ({ ...current, names: { ...current.names, [group]: name } }));
            }}
          />
          {draft.order[group].map((id) => {
            const item = items.get(id);
            if (!item) return null;
            return (
              <div
                key={id}
                data-menu-id={id}
                className={`sb-item rf-menu-row${dragging === id ? " is-dragging" : ""}`}
                role="button"
                tabIndex={0}
                aria-label={`${item.label}: joyini o‘zgartirish uchun torting yoki yuqori/pastga tugmalarini bosing`}
                onPointerDown={(event) => start(event, id)}
                onKeyDown={(event) => step(event, id, group)}
              >
                <MenuIcon label={item.label} />
                <item.icon className="ic" size={20} />
                <span>{item.label}</span>
                <span className="end">
                  <GripVertical className="ic" size={16} />
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}
