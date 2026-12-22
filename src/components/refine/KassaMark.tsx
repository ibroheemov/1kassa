// "kassa" wordmark of the 1kassa logo (Sora Bold, tight tracking). The "1" lives in the mark, so the two
// read as "1kassa" side by side. Sized relative to the mark height, as in the design (120px text / 140px mark).
export function KassaWordmark({ size = 36 }: { size?: number }) {
  return (
    <span
      style={{ fontFamily: "Sora, sans-serif", fontSize: size * (120 / 140), lineHeight: 1, letterSpacing: "-0.045em", fontWeight: 700 }}
    >
      kassa
    </span>
  );
}

// 1kassa mark: the number 1 on a receipt with three dashes. Colors follow the "Navy" variant of the
// "1kassa logo" design (bright blue receipt, white 1, yellow dashes), which suits the dark sidebar.
export function KassaMark({ size = 36, mono = false, className }: { size?: number; mono?: boolean; className?: string }) {
  if (mono) {
    // One color (currentColor): the receipt is filled and the "1" and the dashes are cut out of it.
    return (
      <svg
        viewBox="0 0 80 100"
        width={(size * 4) / 5}
        height={size}
        role="img"
        aria-label="1kassa"
        focusable="false"
        className={className}
      >
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M4 4L13 11L22 4L31 11L40 4L49 11L58 4L67 11L76 4V96L67 89L58 96L49 89L40 96L31 89L22 96L13 89L4 96Z M28 27L42 19H51V64H41V32L31 37Z M19 73H27A2 2 0 0 1 29 75V76A2 2 0 0 1 27 78H19A2 2 0 0 1 17 76V75A2 2 0 0 1 19 73Z M36 73H44A2 2 0 0 1 46 75V76A2 2 0 0 1 44 78H36A2 2 0 0 1 34 76V75A2 2 0 0 1 36 73Z M53 73H61A2 2 0 0 1 63 75V76A2 2 0 0 1 61 78H53A2 2 0 0 1 51 76V75A2 2 0 0 1 53 73Z"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 100" width={(size * 4) / 5} height={size} role="img" aria-label="1kassa" focusable="false">
      <path
        d="M4 4L13 11L22 4L31 11L40 4L49 11L58 4L67 11L76 4V96L67 89L58 96L49 89L40 96L31 89L22 96L13 89L4 96Z"
        // Set only when the store picked its own colour (lib/primaryColor.ts); elsewhere the logo stays 1kassa blue.
        style={{ fill: "var(--logo-fill, #2E6BFF)" }}
      />
      <path d="M28 27L42 19H51V64H41V32L31 37Z" fill="#FFFFFF" />
      <g fill="#FFC83D">
        <rect x="17" y="73" width="12" height="5" rx="2" />
        <rect x="34" y="73" width="12" height="5" rx="2" />
        <rect x="51" y="73" width="12" height="5" rx="2" />
      </g>
    </svg>
  );
}

// Mark + wordmark side by side, with the mark scaled so its "1" is exactly as tall as the "k" and placed so the two
// share a top and a baseline. In the 100-unit mark the 1 spans y 19-64 (0.45 of the height, its middle 8.5% above
// the receipt's middle); Sora Bold's "k" is 0.73em, its middle 0.02em above the line box's middle.
// `size` is the wordmark size (as KassaWordmark); the mark is 1.39x that.
export const LOCKUP_MARK_SCALE = (0.73 * (120 / 140)) / 0.45;

export function KassaLogo({ size = 36, mono = false, className }: { size?: number; mono?: boolean; className?: string }) {
  const mark = size * LOCKUP_MARK_SCALE;
  const shift = 0.085 * mark - 0.02 * size * (120 / 140);
  return (
    <span className={className} style={{ display: "inline-flex", alignItems: "center" }} aria-label="1kassa" role="img">
      <span style={{ display: "flex", transform: `translateY(${shift.toFixed(2)}px)` }} aria-hidden="true">
        <KassaMark size={mark} mono={mono} />
      </span>
      <span aria-hidden="true">
        <KassaWordmark size={size} />
      </span>
    </span>
  );
}
