import Link from "next/link";
import {
  Banknote,
  Building2,
  Package,
  Phone,
  ScanLine,
  Store,
  Truck,
  UserCheck,
  Users,
} from "lucide-react";
import { KassaLogo } from "@/components/refine/KassaMark";
import { OrderFlowDiagram } from "@/components/marketing/OrderFlowDiagram";
import { ThemeToggle } from "@/components/marketing/ThemeToggle";
import { TelegramGlyph } from "@/components/marketing/icons";
import "./landing.css";

const PHONE_DISPLAY = "+998 99 270 72 55";
const PHONE_HREF = "tel:+998992707255";
const TELEGRAM_DISPLAY = "@BirKassaSupport";
const TELEGRAM_HREF = "https://t.me/BirKassaSupport";

// The platform's own top-level sections (src/components/refine/RefineShell.tsx nav), not invented
// module names — e.g. there is no standalone "Nasiya" page (it's "Bo‘lib to‘lash" under Savdo),
// and "Buyurtmalar" is a feature a store switches on in Sozlamalar, not a default-on headline.
const FEATURES = [
  {
    icon: ScanLine,
    title: "Savdo",
    body: "Yangi sotuv, sotuvlar tarixi, kassa hisobi va bo‘lib to‘lash shartnomalari.",
  },
  {
    icon: Users,
    title: "Mijozlar",
    body: "Xaridlar tarixi, qarzi va — yoqilsa — do‘kon sahifasidan kelgan buyurtmalari bitta joyda.",
  },
  {
    icon: Package,
    title: "Ombor",
    body: "Mahsulotlar, inventarizatsiya, kategoriyalar va omborlar orasidagi o‘tkazmalar.",
  },
  {
    icon: Truck,
    title: "Yetkazib beruvchilar",
    body: "Qabul qilingan yuklar va yetkazib beruvchilar bilan hisob-kitob.",
  },
  {
    icon: Banknote,
    title: "Moliya",
    body: "Kirim-chiqim, hisobotlar va davr bo‘yicha moliyaviy ko‘rsatkichlar.",
  },
  {
    icon: UserCheck,
    title: "Xodimlar",
    body: "Xodimlar ro‘yxati, kunlik davomat va eng yaxshi sotuvchilar reytingi.",
  },
  {
    icon: Building2,
    title: "Filiallar",
    body: "Bir nechta filialni bitta hisobdan boshqarish va hisobotlarini solishtirish.",
  },
  {
    icon: Store,
    title: "Onlayn do‘kon",
    body: "Mijozlar ro‘yxatdan o‘tmasdan ko‘rib, buyurtma beradigan ochiq sahifa.",
  },
] as const;

function ContactLinks({ className }: { className?: string }) {
  return (
    <div className={className}>
      <a href={PHONE_HREF} className="ls-contact-link text-[13px]">
        <Phone size={14} />
        {PHONE_DISPLAY}
      </a>
      <a href={TELEGRAM_HREF} target="_blank" rel="noopener noreferrer" className="ls-contact-link text-[13px]">
        <TelegramGlyph size={14} />
        {TELEGRAM_DISPLAY}
      </a>
    </div>
  );
}

export function Landing() {
  return (
    <div className="ls">
      {/* ---------- hero (one screen, alone) ---------- */}
      <header className="ls-band relative overflow-hidden">
        <div className="ls-line-t mx-auto hidden max-w-6xl items-center justify-end gap-6 border-b px-6 py-2 sm:flex sm:px-8">
          <ContactLinks className="flex items-center gap-6" />
        </div>

        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5 sm:px-8">
          <KassaLogo size={30} />
          <nav className="hidden items-center gap-8 text-sm sm:flex">
            <a href="#imkoniyatlar" className="ls-nav-link">
              Imkoniyatlar
            </a>
            <a href="#narx" className="ls-nav-link">
              Narx
            </a>
            <a href="#qanday-ishlaydi" className="ls-nav-link">
              Qanday ishlaydi
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle className="ls-btn ls-btn-ghost-dark h-10 w-10 !p-0" />
            <Link href="/login" className="ls-btn ls-btn-ghost-dark h-10 px-4 text-sm">
              Hisobga kirish
            </Link>
          </div>
        </div>

        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-10 sm:px-8 sm:pb-28 sm:pt-16 lg:grid-cols-[1.05fr_1fr]">
          <div className="ls-enter">
            <p className="ls-chip ls-ink-70 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium">
              Do‘kon uchun yagona tizim
            </p>
            <h1 className="ls-display mt-5 text-4xl leading-[1.08] sm:text-5xl">
              Do‘koningizni boshqarish uchun bitta tizim
            </h1>
            <p className="ls-ink-70 mt-5 max-w-lg text-[17px] leading-relaxed">
              Savdo, mijozlar, ombor, moliya va onlayn do‘kon — kichik va o‘rta do‘konlar uchun,
              bitta ilovada.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={TELEGRAM_HREF}
                target="_blank"
                rel="noopener noreferrer"
                className="ls-btn ls-btn-primary ls-btn-pulse h-14 px-7 text-base"
              >
                <TelegramGlyph size={18} />
                Telegram orqali bog‘lanish
              </a>
              <Link href="/login" className="ls-btn ls-btn-ghost-dark h-14 px-6 text-base">
                Hisobga kirish
              </Link>
            </div>
            <dl className="ls-ink-70 mt-10 flex flex-wrap gap-x-8 gap-y-4 text-sm">
              <div>
                <dt className="ls-display text-xl">299 000 so‘m</dt>
                <dd>oyiga, bitta do‘kon uchun</dd>
              </div>
              <div>
                <dt className="ls-display text-xl">8</dt>
                <dd>bo‘lim, bitta tizimda</dd>
              </div>
              <div>
                <dt className="ls-display text-xl">PWA</dt>
                <dd>telefonga o‘rnatiladi</dd>
              </div>
            </dl>
          </div>

          {/* product mock: the Kassa screen itself, not a stock photo or a fake screenshot */}
          <div className="ls-mock rounded-2xl p-3 sm:p-4">
            <div className="overflow-hidden rounded-xl bg-white text-[#0b1222]">
              <div className="flex items-center gap-2 border-b border-[#eef1f5] px-4 py-3">
                <ScanLine size={16} className="text-[#2e6bff]" />
                <div className="h-8 flex-1 rounded-lg bg-[#f4f6f8] px-3 text-sm leading-8 text-[#8a93a1]">
                  Mahsulot qidirish…
                </div>
              </div>
              <ul className="divide-y divide-[#eef1f5]">
                {[
                  { name: "Coca-Cola 1.5L", qty: "2 x 14 000", sum: "28 000" },
                  { name: "Osh guruchi 5kg", qty: "1 x 62 000", sum: "62 000" },
                  { name: "Yog‘ \"Oila\" 1L", qty: "1 x 24 500", sum: "24 500" },
                ].map((row) => (
                  <li key={row.name} className="flex items-center justify-between px-4 py-3 text-sm">
                    <div>
                      <p className="font-medium">{row.name}</p>
                      <p className="text-[13px] text-[#8a93a1]">{row.qty}</p>
                    </div>
                    <p className="font-medium tabular-nums">{row.sum}</p>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between bg-[#f8fafc] px-4 py-4">
                <p className="text-sm text-[#475569]">Jami</p>
                <p className="ls-display text-lg">114 500 so‘m</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ---------- features (one screen) ---------- */}
      <section id="imkoniyatlar" className="bg-background py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-6 sm:px-8">
          <h2 className="ls-display text-3xl sm:text-4xl">Bitta tizimda sakkiz bo‘lim</h2>
          <p className="mt-3 max-w-xl text-[15px] text-muted">
            Har bir bo‘lim alohida ekranda, lekin bir xil tizimda — ma’lumot bo‘limlar o‘rtasida
            qayta kiritilmaydi.
          </p>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="ls-card rounded-xl border border-border bg-surface p-5"
              >
                <span className="ls-card-icon mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg">
                  <f.icon size={19} />
                </span>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- the one moment: live order flow ---------- */}
      <section id="qanday-ishlaydi" className="bg-surface-muted py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-6 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
            <div>
              <h2 className="ls-display text-3xl sm:text-4xl">Buyurtma — kassada bir zumda</h2>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted">
                Mijoz onlayn do‘kondan buyurtma bersa, u kassa ekraniga xabar sifatida keladi va
                ombordagi qoldiq o‘zi kamayadi. Sozlamalar → Mijozlar bo‘limida yoqsangiz,
                barcha buyurtmalar alohida ro‘yxatda ham ko‘rinadi; xohlasangiz, Telegram
                guruhingizga ham xabar keladi.
              </p>
            </div>
            <OrderFlowDiagram />
          </div>
        </div>
      </section>

      {/* ---------- pricing (one screen) ---------- */}
      <section id="narx" className="bg-background py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-6 sm:px-8">
          <h2 className="ls-display text-center text-3xl sm:text-4xl">Bitta narx, barcha bo‘limlar</h2>
          <p className="mx-auto mt-3 max-w-md text-center text-[15px] text-muted">
            Qo‘shimcha to‘lovlarsiz — savdo, mijozlar, ombor, moliya, xodimlar va onlayn do‘kon
            birga keladi.
          </p>
          <div className="mx-auto mt-10 max-w-sm rounded-2xl border border-border bg-surface p-8 text-center shadow-[var(--shadow-card)]">
            <p className="ls-display text-4xl">
              299 000 <span className="text-2xl">so‘m</span>
            </p>
            <p className="mt-1 text-sm text-muted">oyiga, bitta do‘kon uchun</p>
            <ul className="mt-6 space-y-2.5 text-left text-[14px]">
              {["Savdo, ombor, moliya, xodimlar, filiallar", "Onlayn do‘kon va Telegram bildirishnomalar", "Barcha yangilanishlar"].map(
                (line) => (
                  <li key={line} className="flex items-start gap-2.5 text-foreground">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2e6bff]" />
                    {line}
                  </li>
                )
              )}
            </ul>
            <a
              href={TELEGRAM_HREF}
              target="_blank"
              rel="noopener noreferrer"
              className="ls-btn ls-btn-primary mt-7 h-14 w-full text-base"
            >
              <TelegramGlyph size={18} />
              Buyurtma bering
            </a>
            <a href={PHONE_HREF} className="ls-contact-link mt-4 justify-center text-[13.5px]">
              <Phone size={14} />
              {PHONE_DISPLAY}
            </a>
          </div>
        </div>
      </section>

      {/* ---------- final CTA + footer (bookends the hero) ---------- */}
      <section className="ls-band py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6 text-center sm:px-8">
          <h2 className="ls-display text-3xl sm:text-4xl">Do‘koningiz tayyor bo‘lsin</h2>
          <p className="ls-ink-70 mx-auto mt-4 max-w-md text-[15px]">
            Hisobingiz bor bo‘lsa, kiring. Do‘koningizni ulashni xohlasangiz, Telegram yoki
            telefon orqali yozing.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href={TELEGRAM_HREF}
              target="_blank"
              rel="noopener noreferrer"
              className="ls-btn ls-btn-primary h-14 px-7 text-base"
            >
              <TelegramGlyph size={18} />
              Telegram orqali bog‘lanish
            </a>
            <Link href="/login" className="ls-btn ls-btn-ghost-dark h-14 px-6 text-base">
              Hisobga kirish
            </Link>
          </div>
          <ContactLinks className="mt-6 flex items-center justify-center gap-6" />
        </div>

        <div className="ls-line-t mx-auto mt-16 flex max-w-6xl flex-col items-center justify-between gap-4 border-t px-6 pt-8 text-sm sm:flex-row sm:px-8">
          <KassaLogo size={22} mono className="ls-ink-45" />
          <p className="ls-ink-45">© {new Date().getFullYear()} 1kassa</p>
        </div>
      </section>
    </div>
  );
}
