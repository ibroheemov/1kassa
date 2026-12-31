import { shownUnit } from "@/lib/units";

/** "/ kg" after a price, for goods that aren't sold by the piece. */
export function PerUnit({ unit }: { unit: string }) {
  const shown = shownUnit(unit);
  return shown ? (
    <span className="figma-per-unit">
      / <span>{shown}</span>
    </span>
  ) : null;
}
