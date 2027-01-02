import { clsx } from "clsx";

/** Marks made-up names, sums and orders, so nobody takes them for real customers or results. */
export function Sample({ className }: { className?: string }) {
  return <span className={clsx("lp-sample", className)}>Namuna</span>;
}
