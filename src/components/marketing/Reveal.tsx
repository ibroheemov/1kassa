"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { clsx } from "clsx";

/**
 * Marks its box with data-shown once it scrolls into view; landing.css animates off that attribute.
 * Without JavaScript (and before it runs) nothing is hidden.
 */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    // Already on screen at load: leave it as it is rather than hiding and replaying it.
    if (node.getBoundingClientRect().top < window.innerHeight * 0.9) return;
    node.dataset.shown = "false";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        node.dataset.shown = "true";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={clsx("lp-reveal", className)}>
      {children}
    </div>
  );
}
