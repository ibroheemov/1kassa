import { redirect } from "next/navigation";

// Old design Moliya is retired: every tab has a New design page under /admin/yangi-dizayn/moliya
// (Nasiya -> Mijozlar qarzlari, Tovar beruvchi -> Yetkazib beruvchilar).
export default function MoliyaPage() {
  redirect("/admin/yangi-dizayn/moliya");
}
