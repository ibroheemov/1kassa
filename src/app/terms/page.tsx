import type { Metadata } from "next";
import Link from "next/link";
import { ContactLinks, LegalPage } from "@/components/marketing/LegalPage";
import { BUSINESS_ADDRESS, BUSINESS_NAME, EXTRA_BRANCH_PRICE, MONTHLY_PRICE, som, TAX_ID, TRIAL_DAYS } from "@/components/marketing/content";
import { OG_IMAGE } from "@/lib/site";

// What happens when a subscription ends follows lib/billing.ts.

const title = "Foydalanish shartlari — 1kassa";
const description = "1kassa xizmati, bepul sinov, oylik narx, to‘lov, obunani to‘xtatish va pulni qaytarish shartlari.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/terms" },
  openGraph: { title, description, url: "/terms", siteName: "1kassa", locale: "uz_UZ", type: "website", images: [OG_IMAGE] },
};

export default function TermsPage() {
  return (
    <LegalPage title="Foydalanish shartlari" effective="2027-yil 2-yanvar">
      <h2>1. 1kassa nima</h2>
      <p>
        1kassa — chakana savdo do‘konlari uchun dastur. U savdo, ombor, nasiya va qarzlar, xarajatlar, xodimlar,
        filiallar va onlayn buyurtmalar hisobini yuritadi. Brauzerda va telefonda ishlaydi.
      </p>
      <p>
        1kassa kredit yoki qarz bermaydi. Nasiya bo‘limi do‘kon o‘z mijozlariga bergan nasiyani hisobga olish uchun.
        Nasiya shartlarini do‘konning o‘zi belgilaydi va ular uchun o‘zi javob beradi.
      </p>

      <h2>2. Bepul sinov</h2>
      <p>
        Yangi do‘kon dasturni {TRIAL_DAYS} kun bepul sinab ko‘radi. Sinov uchun to‘lov olinmaydi. Dastur yoqsa, shartnoma
        tuzamiz va pullik obuna boshlanadi. Yoqmasa, hech narsa to‘lamaysiz.
      </p>

      <h2>3. Narx</h2>
      <ul>
        <li>Asosiy filial bilan birga: oyiga <span className="lp-legal-sum">{som(MONTHLY_PRICE)} so‘m</span>.</li>
        <li>Har bir qo‘shimcha filial: oyiga <span className="lp-legal-sum">{som(EXTRA_BRANCH_PRICE)} so‘m</span>.</li>
        <li>Xodimlar va mahsulotlar soni narxga ta’sir qilmaydi.</li>
      </ul>

      <h2>4. To‘lov</h2>
      <ul>
        <li>Obuna har oyga alohida to‘lanadi. Keyingi oy uchun hisob joriy muddat tugashidan oldin dasturda chiqadi.</li>
        <li>Hisob summasi u chiqarilgan paytdagi filiallar soniga qarab belgilanadi.</li>
        <li>To‘lov dasturda ko‘rsatilgan kartaga pul o‘tkazish orqali yoki biz bilan kelishib amalga oshiriladi.</li>
        <li>Kartangizdan pul avtomatik yechilmaydi.</li>
      </ul>

      <h2>5. To‘lov muddati o‘tsa</h2>
      <ul>
        <li>To‘langan muddat tugagach, dastur yana 7 kun to‘liq ishlaydi va to‘lovni eslatib turadi.</li>
        <li>
          Shundan keyin dastur faqat ko‘rish rejimiga o‘tadi: ma’lumotlaringizni ochib ko‘rasiz, lekin to‘lov
          qilinmaguncha yangi savdo va o‘zgartirishlarni saqlab bo‘lmaydi.
        </li>
        <li>Obuna tugagani uchun ma’lumotlaringiz avtomatik o‘chirilmaydi. To‘lovdan keyin ish davom etadi.</li>
      </ul>

      <h2>6. Obunani to‘xtatish va pulni qaytarish</h2>
      <ul>
        <li>Obunani istalgan vaqtda to‘xtatishingiz mumkin: bizga xabar bering yoki keyingi oy uchun to‘lamang.</li>
        <li>To‘langan oy uchun pul qaytarilmaydi. Dastur to‘langan muddat oxirigacha ishlaydi.</li>
        <li>Hisobingiz va undagi ma’lumotlarni o‘chirishni so‘rab bizga murojaat qilishingiz mumkin.</li>
      </ul>

      <h2>7. Do‘konning majburiyatlari</h2>
      <ul>
        <li>Login va parollarni begonalarga bermaslik.</li>
        <li>
          Xodimlar va mijozlarning ma’lumotlarini qonuniy asosda kiritish. Yuz orqali davomatdan foydalanishdan oldin
          xodimning roziligini olish.
        </li>
        <li>Dasturdan qonunga zid maqsadda foydalanmaslik.</li>
      </ul>

      <h2>8. Shaxsiy ma’lumotlar</h2>
      <p>
        Ma’lumotlar bilan qanday ishlashimiz <Link href="/privacy">maxfiylik siyosatida</Link> yozilgan.
      </p>

      <h2>9. Shartlardagi o‘zgarishlar</h2>
      <p>Shartlar o‘zgarsa, yangi matnni shu sahifada e’lon qilamiz va yuqoridagi sanani yangilaymiz.</p>

      <h2>10. Aloqa</h2>
      <ul>
        <li>Xizmat nomi: {BUSINESS_NAME}</li>
        <li>STIR: {TAX_ID}</li>
        <li>Manzil: {BUSINESS_ADDRESS}</li>
        <li>Aloqa: <ContactLinks /></li>
      </ul>
    </LegalPage>
  );
}
