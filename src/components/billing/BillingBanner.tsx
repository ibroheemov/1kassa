import { daysUntil, type BillingStatus } from "@/lib/billing";
import { formatSom } from "@/lib/format";

const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric" });

// Shown above every admin page (Old and New design) when the store has to pay soon, is in its grace period, or is
// read-only. Plain inline styles: it sits outside both design systems.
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

  const action = isAdmin ? " To'lov: Sozlamalar → Obuna." : " Do'kon egasiga xabar bering.";
  let text: string;
  let danger = false;
  if (status.state === "active") {
    text = `Obuna ${dateFmt.format(status.paidUntil)} gacha to'langan (${daysLeft} kun qoldi). Keyingi oy: ${formatSom(amountDue)}.${action}`;
  } else if (status.state === "grace") {
    text = `Obuna muddati tugadi. ${dateFmt.format(status.readOnlyFrom)} dan boshlab faqat ko'rish rejimi yoqiladi: sotuv va o'zgartirishlar to'xtaydi.${action}`;
    danger = true;
  } else {
    text = `Obuna muddati tugagan: faqat ko'rish rejimi. Sotuv va o'zgartirishlar to'lov qilinguncha to'xtatilgan.${action}`;
    danger = true;
  }

  return (
    <div
      role="status"
      style={{
        padding: "10px 16px",
        fontSize: 14,
        lineHeight: 1.4,
        background: danger ? "#fdecec" : "#fff6e0",
        color: danger ? "#8a1c1c" : "#6b4a00",
        borderBottom: `1px solid ${danger ? "#f3c2c2" : "#f1dc9e"}`,
      }}
    >
      {text}
    </div>
  );
}
