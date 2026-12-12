import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Landing } from "@/components/marketing/Landing";

const title = "1kassa — do‘kon boshqaruv tizimi: kassa, ombor, nasiya, filiallar";
const description =
  "Savdo, ombor, nasiya, moliya, xodimlar, filiallar va onlayn do‘kon — bitta tizimda. O‘zbekistondagi chakana savdo do‘konlari uchun.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: "1kassa", locale: "uz_UZ", type: "website" },
};

export default async function Home() {
  const session = await getSession();
  if (session) redirect("/admin");
  return <Landing />;
}
