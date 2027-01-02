import type { Metadata } from "next";
import { ContactLinks, LegalPage } from "@/components/marketing/LegalPage";
import { BUSINESS_ADDRESS, BUSINESS_NAME, TAX_ID } from "@/components/marketing/content";
import { OG_IMAGE } from "@/lib/site";

// What is said here about the app follows prisma/schema.prisma and the code that sends data out. When those change
// (a new kind of personal data, a new outside service), change this page and its date too.

const title = "Maxfiylik siyosati — 1kassa";
const description = "1kassa qanday shaxsiy ma’lumotlarni oladi, nima uchun ishlatadi, kimga beradi va ularni qanday o‘chirish mumkin.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/privacy" },
  openGraph: { title, description, url: "/privacy", siteName: "1kassa", locale: "uz_UZ", type: "website", images: [OG_IMAGE] },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Maxfiylik siyosati" effective="2027-yil 2-yanvar">
      <p>
        1kassa — chakana savdo do‘konlari uchun boshqaruv dasturi: kassa, ombor, nasiya hisobi, xodimlar va onlayn
        do‘kon. Bu sahifada qanday shaxsiy ma’lumotlarni olishimiz va ular bilan nima qilishimiz yozilgan.
      </p>

      <h2>1. Kim javobgar</h2>
      <ul>
        <li>Xizmat nomi: {BUSINESS_NAME}</li>
        <li>STIR: {TAX_ID}</li>
        <li>Manzil: {BUSINESS_ADDRESS}</li>
        <li>Aloqa: <ContactLinks /></li>
      </ul>
      <p>
        Reklama shakli orqali yoki bizga yozib qoldirgan ma’lumotlaringiz uchun biz javobgarmiz. Do‘kon dasturga
        kiritgan ma’lumotlarni (o‘z xodimlari, mijozlari, qarzlar, buyurtmalar) esa do‘konning o‘zi belgilaydi, biz
        ularni do‘kon uchun saqlaymiz va qayta ishlaymiz.
      </p>

      <h2>2. Facebook va Instagram reklama shakllari</h2>
      <p>
        Facebook yoki Instagramdagi reklamamizda lid shaklini (lead form) to‘ldirib yuborsangiz, biz quyidagilarni
        olamiz:
      </p>
      <ul>
        <li>ismingiz;</li>
        <li>telefon raqamingiz;</li>
        <li>shakldagi bitta savolga bergan javobingiz.</li>
      </ul>
      <p>
        Bu ma’lumotlar sizga qo‘ng‘iroq qilish yoki yozish, dasturni ko‘rsatish va xohlasangiz bepul sinovni ochib
        berish uchun kerak. Boshqa maqsadda ishlatmaymiz.
      </p>
      <p>
        Shakldagi ma’lumotlarni Meta kompaniyasi ham o‘z qoidalari asosida qayta ishlaydi:{" "}
        <a href="https://www.facebook.com/privacy/policy" target="_blank" rel="noopener noreferrer">Meta maxfiylik siyosati</a>.
      </p>

      <h2>3. 1kassa dasturidagi ma’lumotlar</h2>
      <h3>Do‘kon va foydalanuvchi hisoblari</h3>
      <p>
        Do‘kon nomi, telefoni, manzili va joylashuvi; foydalanuvchining ismi, logini va telefon raqami. Parollar ochiq
        holda saqlanmaydi, faqat ularning qaytarib bo‘lmaydigan xeshi turadi. Obuna bo‘yicha hisoblar va to‘lovlar ham
        saqlanadi: summa, vaqt, karta raqamining oxirgi to‘rt raqami va bankning to‘lov xabari matni.
      </p>
      <h3>Do‘kon xodimlari</h3>
      <p>
        Ism, telefon, lavozim, ish vaqti, ish haqi va to‘lovlar, davomat (kelgan va ketgan vaqti), sotuvlari. Xodim
        kelganini belgilaganda qurilma joylashuvga ruxsat bergan bo‘lsa, o‘sha paytdagi joylashuvi ham saqlanadi.
      </p>
      <h3>Yuz orqali davomat</h3>
      <ul>
        <li>
          Do‘kon xodimning yuzini ro‘yxatga olsa, ikki narsa saqlanadi: xodimning surati va yuzning raqamli ifodasi
          (yuz belgilarini bildiruvchi sonlar ketma-ketligi). Ular serverimizdagi ma’lumotlar bazasida turadi.
        </li>
        <li>Raqamli ifoda suratdan xodimning yoki do‘konning qurilmasida, brauzerning o‘zida hisoblanadi.</li>
        <li>
          Xodim har safar kelganini belgilaganda yangi surat serverga yuborilmaydi va saqlanmaydi. Serverga faqat yangi
          raqamli ifoda keladi, u saqlangani bilan solishtiriladi, so‘ng faqat “yuz tasdiqlandi” degan natija yoziladi.
        </li>
        <li>Yuz ma’lumotlari faqat davomatni tasdiqlash uchun ishlatiladi va tashqi yuz tanish xizmatiga yuborilmaydi.</li>
        <li>Bu imkoniyat ixtiyoriy: yuzi ro‘yxatga olinmagan xodimning davomati yuzsiz belgilanadi.</li>
      </ul>
      <h3>Do‘kon mijozlari</h3>
      <p>
        Ism, telefon, manzil, do‘kon yozgan izoh, xaridlar tarixi, nasiya va qarzlar (summa, muddat, to‘lovlar). Mijoz
        do‘konning Telegram boti orqali ro‘yxatdan o‘tgan bo‘lsa, Telegram suhbat raqami ham saqlanadi.
      </p>
      <h3>Onlayn buyurtmalar</h3>
      <p>
        Ism, telefon (qo‘shimcha raqam bo‘lsa, u ham), yetkazish manzili, mijoz o‘zi yuborgan bo‘lsa xaritadagi
        joylashuvi, buyurtma tarkibi, summasi va to‘lov turi.
      </p>
      <h3>Yetkazib beruvchilar</h3>
      <p>Nomi, telefonlari, manzili, rekvizitlari va do‘kon yuklagan hujjatlar.</p>
      <h3>Qurilmangizda saqlanadigan ma’lumotlar</h3>
      <p>
        Saytda reklama yoki kuzatuv cookie’lari yo‘q. Dasturga kirganda tizimda qolish va til, filial kabi sozlamalarni
        eslab qolish uchun zarur cookie’lar qo‘yiladi. Internet uzilganda ham ishlash uchun dastur do‘kon qurilmasida mahsulotlar,
        mijozlar, qarzlar va oxirgi savdolarning nusxasini saqlashi mumkin.
      </p>

      <h2>4. Ma’lumotlar nima uchun kerak</h2>
      <ul>
        <li>so‘rovingizga javob berish, qo‘ng‘iroq qilish va dasturni ko‘rsatish;</li>
        <li>bepul sinovni va do‘kon hisobini ochish;</li>
        <li>xizmatni ishlatish: savdo, ombor, qarz, davomat, ish haqi va buyurtmalar hisobini yuritish;</li>
        <li>obuna to‘lovlarini hisobga olish, yordam ko‘rsatish va xavfsizlikni ta’minlash.</li>
      </ul>

      <h2>5. Ma’lumotlarni kim oladi</h2>
      <p><strong>Shaxsiy ma’lumotlarni sotmaymiz.</strong> Ularni faqat quyidagilar ko‘rishi yoki qayta ishlashi mumkin:</p>
      <ul>
        <li>bizning xodimlarimiz — ishi uchun kerak bo‘lgan hajmda;</li>
        <li>do‘kon egasi va u ruxsat bergan xodimlar — faqat o‘z do‘konining ma’lumotlarini;</li>
        <li>hosting: dastur va ma’lumotlar bazasi O‘zbekistondan tashqarida, Hetzner kompaniyasining Finlyandiyadagi serverida joylashgan;</li>
        <li>
          Telegram: do‘kon o‘z botini ulagan bo‘lsa, yangi buyurtmalar, yetkazish va qarz eslatmalari hamda kunlik
          hisobotlar do‘kon tanlagan suhbatga yuboriladi. Ularda mijozning ismi, telefoni, manzili va qarz summasi
          bo‘lishi mumkin. Botda ro‘yxatdan o‘tgan mijozning o‘ziga ham qarz eslatmasi borishi mumkin;
        </li>
        <li>
          OpenStreetMap (Nominatim): onlayn do‘kon mijozi joylashuvini yuborsa, uni manzilga aylantirish uchun
          koordinatalar shu xizmatga yuboriladi, ism va telefon yuborilmaydi;
        </li>
        <li>Meta — 2-bo‘limda aytilgan reklama shakllari bo‘yicha.</li>
      </ul>

      <h2>6. Qancha vaqt saqlanadi</h2>
      <ul>
        <li>
          Facebook va Instagram shakllaridan kelgan ma’lumotlar — olingan kundan boshlab 3 oy. Keyin o‘chiramiz. Shu
          vaqt ichida mijozimizga aylansangiz, aloqa ma’lumotlaringiz do‘kon hisobining bir qismi sifatida qoladi.
        </li>
        <li>
          Dasturdagi ma’lumotlar — do‘kon hisobi mavjud bo‘lgan vaqt davomida yoki do‘kon ularni o‘chirguncha. Obuna
          tugashi bilan ular o‘z-o‘zidan o‘chib ketmaydi.
        </li>
        <li>O‘chirilgan ma’lumotlar zaxira nusxalarda ular yangilanguncha yana bir muddat turishi mumkin.</li>
      </ul>

      <h2>7. Sizning huquqlaringiz</h2>
      <p>Istalgan vaqtda bizdan quyidagilarni so‘rashingiz mumkin:</p>
      <ul>
        <li>siz haqingizdagi ma’lumotlarning nusxasini berish;</li>
        <li>xato ma’lumotni tuzatish;</li>
        <li>ma’lumotlaringizni o‘chirish;</li>
        <li>sizga boshqa qo‘ng‘iroq qilmaslik va yozmaslik.</li>
      </ul>
      <p>
        Buning uchun <ContactLinks /> orqali murojaat qiling. So‘rov haqiqatan sizdan kelganini tekshirish uchun telefon
        raqamingizni tasdiqlashni so‘rashimiz mumkin.
      </p>
      <p>
        Siz biror do‘konning xodimi yoki mijozi bo‘lsangiz, avval o‘sha do‘konga murojaat qilganingiz ma’qul. Bizga
        yozsangiz ham, so‘rovingizni do‘kon bilan birga ko‘rib chiqamiz. Savdo va qarz hisobiga bog‘langan ayrim
        yozuvlarni do‘kon hisob-kitobi uchun saqlab qolishi mumkin.
      </p>

      <h2>8. Davlat organlarining so‘rovlari</h2>
      <p>
        Ma’lumotni davlat organlariga faqat qonunda belgilangan tartibdagi so‘rov bo‘lsa beramiz. Avval so‘rovning
        qonuniyligini tekshiramiz va faqat unda talab qilingan ma’lumotni taqdim etamiz.
      </p>

      <h2>9. Siyosatdagi o‘zgarishlar</h2>
      <p>
        Siyosat o‘zgarsa, yangi matnni shu sahifada e’lon qilamiz va yuqoridagi sanani yangilaymiz. Muhim o‘zgarishlar
        haqida amaldagi mijozlarimizga telefon yoki Telegram orqali ham xabar beramiz.
      </p>
    </LegalPage>
  );
}
