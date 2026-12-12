import { daysUntil, type BillingStatus } from "@/lib/billing";
import { formatSom } from "@/lib/format";
import { BillingBannerPay } from "./BillingBannerPay";

const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric" });

// Shown above every admin page when the store has to pay soon, is in its grace period, or is read-only. It sits
// outside the New design's token scope, so it uses the global theme colours (they follow light and dark mode).
// The owner gets a "To'lash" button that opens the subscription modal; staff are told to tell the owner.
export function BillingBanner({
  status,
  amountDue,
  isAdmin,
}: {
  status: BillingStatus;
  amountDue: number;
  isAdmin: boolean;
}) {
  if (status.state === "free" || !status.paidUntil || !status.readOnlyFrom) return null;
  const now = new Date();
  const daysLeft = daysUntil(status.paidUntil, now);
  if (status.state === "active" && (amountDue === 0 || daysLeft > 5)) return null;

  const action = isAdmin ? "" : " Do'kon egasiga xabar bering.";
  let text: string;
  let tone: "warning" | "danger" = "warning";
  if (status.state === "active") {
    text = `Obuna ${dateFmt.format(status.paidUntil)} gacha to'langan (${daysLeft} kun qoldi). Keyingi oy: ${formatSom(amountDue)}.${action}`;
  } else if (status.state === "grace") {
    text = `Obuna muddati tugadi. ${dateFmt.format(status.readOnlyFrom)} dan boshlab sotuv va o'zgartirishlar to'xtaydi.${action}`;
    tone = "danger";
  } else {
    text = `Obuna muddati tugagan: sotuv va o'zgartirishlar to'lov qilinguncha to'xtatilgan.${action}`;
    tone = "danger";
  }

  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "8px 16px",
        fontSize: 14,
        lineHeight: 1.4,
        background: `var(--${tone}-soft)`,
        color: "var(--foreground)",
        borderBottom: `1px solid color-mix(in srgb, var(--${tone}) 30%, transparent)`,
      }}
    >
      <span
        aria-hidden="true"
        style={{ flex: "none", width: 8, height: 8, borderRadius: "50%", background: `var(--${tone})` }}
      />
      <span style={{ flex: 1, minWidth: 0 }}>{text}</span>
      {isAdmin && <BillingBannerPay />}
    </div>
  );
}
