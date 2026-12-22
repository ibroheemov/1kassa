import {
  AirVent, Bike, Car, CookingPot, Heater, Refrigerator, Smartphone, Sparkles, Speaker, Tag, ToyBrick, Tv,
  WashingMachine, Wrench, type LucideIcon,
} from "lucide-react";
import { CATEGORY_COLORS, isCategoryColor, isCategoryIcon, type CategoryIconKey } from "@/lib/categories";

const ICONS: Record<CategoryIconKey, LucideIcon> = {
  tag: Tag, tv: Tv, fridge: Refrigerator, washer: WashingMachine, phone: Smartphone, kitchen: CookingPot,
  air: AirVent, heater: Heater, audio: Speaker, bike: Bike, car: Car, toy: ToyBrick, beauty: Sparkles, tools: Wrench,
};

/** A category's own icon in its own color; the plain tag in the surrounding color when neither is set. */
export function CategoryIcon({ icon, color, size = 16 }: { icon?: string | null; color?: string | null; size?: number }) {
  const Icon = isCategoryIcon(icon) ? ICONS[icon] : Tag;
  return <Icon className="ic" size={size} color={isCategoryColor(color) ? CATEGORY_COLORS[color] : undefined} />;
}
