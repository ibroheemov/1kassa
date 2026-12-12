"use client";

import { openSubscription } from "@/components/refine/billingLock";

/** The banner's "To'lash": opens the subscription modal (from the sidebar's "Obuna" card). */
export function BillingBannerPay() {
  return (
    <button
      type="button"
      onClick={openSubscription}
      style={{
        flex: "none",
        height: 32,
        padding: "0 14px",
        border: 0,
        borderRadius: 8,
        // Neutral, high contrast in both themes (dark on light, light on dark): white on amber would not read.
        background: "var(--foreground)",
        color: "var(--background)",
        font: "inherit",
        fontSize: 13,
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      To‘lash
    </button>
  );
}
