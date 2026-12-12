"use client";

import { useEffect, useRef, useState } from "react";

/** Width of the "O‘chirish" strip a swipe uncovers. */
const REVEAL = 80;
/** A swipe this long removes the line without a second tap. */
const THROW = 180;

/**
 * A cart card on the phone: swipe left to uncover "O‘chirish", swipe far to remove at once. Every way of removing
 * goes through `remove`, so the card shrinks away before the line leaves the cart.
 */
export function SwipeCard({
  onRemove,
  children,
}: {
  onRemove: () => void;
  children: (remove: () => void) => React.ReactNode;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const slot = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; from: number; swiping: boolean } | null>(null);
  // A swipe that ends over a button must not press it.
  const swiped = useRef(false);

  // An uncovered card closes when the cashier touches anything else.
  useEffect(() => {
    if (!offset || dragging) return;
    function close(event: PointerEvent) {
      if (!slot.current?.contains(event.target as Node)) setOffset(0);
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [offset, dragging]);

  function remove() {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onRemove, 180);
  }

  function end() {
    const gesture = start.current;
    start.current = null;
    setDragging(false);
    if (!gesture?.swiping) return;
    if (offset <= -THROW) remove();
    else setOffset(offset <= -REVEAL / 2 ? -REVEAL : 0);
  }

  return (
    <div ref={slot} className={`m-slot${offset ? " is-slid" : ""}${leaving ? " is-leaving" : ""}`}>
      <button type="button" className="m-del" tabIndex={offset ? 0 : -1} onClick={remove}>
        O‘chirish
      </button>
      <article
        className={`m-card${dragging ? " is-dragging" : ""}`}
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
        onPointerDown={(event) => {
          swiped.current = false;
          if (event.pointerType === "mouse" && event.button !== 0) return;
          start.current = { x: event.clientX, y: event.clientY, from: offset, swiping: false };
        }}
        onPointerMove={(event) => {
          const gesture = start.current;
          if (!gesture) return;
          const dx = event.clientX - gesture.x;
          if (!gesture.swiping) {
            const dy = Math.abs(event.clientY - gesture.y);
            // Vertical movement is the list scrolling.
            if (dy > 10 && dy > Math.abs(dx)) start.current = null;
            if (Math.abs(dx) < 10 || Math.abs(dx) <= dy) return;
            gesture.swiping = swiped.current = true;
            setDragging(true);
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          setOffset(Math.min(0, gesture.from + dx));
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onClickCapture={(event) => {
          if (!swiped.current) return;
          swiped.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {children(remove)}
      </article>
    </div>
  );
}
