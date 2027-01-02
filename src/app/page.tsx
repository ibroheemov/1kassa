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
  openGraph: {
    title,
    description,
    url: "/",
    siteName: "1kassa",
    locale: "uz_UZ",
    type: "website",
    // Set here and not as app/opengraph-image, which every store's own page (/[slug]) would inherit.
    images: [{ url: "/landing/og.png", width: 1200, height: 630, type: "image/png", alt: "1kassa — do‘kon boshqaruv tizimi" }],
  },
  twitter: { card: "summary_large_image" },
};

export default async function Home() {
  const session = await getSession();
  if (session) redirect("/admin");
  return <Landing />;
}
