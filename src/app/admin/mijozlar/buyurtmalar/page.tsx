import { BuyurtmalarView } from "@/components/refine/BuyurtmalarView";

export default async function NewDesignBuyurtmalarPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  // ?tab=yetkazish opens the delivery list (linked from the delivery reminders).
  const { tab } = await searchParams;
  return <BuyurtmalarView initialSection={tab === "yetkazish" ? "yetkazish" : "buyurtmalar"} />;
}
