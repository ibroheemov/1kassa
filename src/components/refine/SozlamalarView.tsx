"use client";

import { useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Banknote,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  DatabaseBackup,
  DollarSign,
  KeyRound,
  LockKeyhole,
  Link2,
  Loader2,
  Moon,
  Palette,
  Languages,
  Printer,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Store,
} from "lucide-react";
import { FEATURES, type FeatureKey, type Features } from "@/lib/features";
import { LoginPhoneCard } from "./LoginPhoneCard";
import { UnsentSalesCard } from "./sozlamalar/UnsentSalesCard";
import { PinCard } from "./sozlamalar/PinCard";
import { AccountCard } from "./sozlamalar/AccountCard";
import { BrandColorCard } from "./sozlamalar/BrandColorCard";
import { LanguageCard } from "./sozlamalar/LanguageCard";
import type { Lang } from "@/lib/i18n/lang";
import { STATE_TEXT, SubscriptionCard, type SubscriptionView } from "./SubscriptionCard";
import {
  DataExportCard,
  NotificationsCard,
  PasswordCard,
  PaymentMethodsCard,
  ReceiptCard,
  StoreInfoCard,
  StorefrontLinkCard,
  TelegramBotCard,
  UsdRateCard,
  WipeStoreCard,
  type StoreSettings,
} from "./sozlamalar/StoreSettingsCards";
import "./sozlamalar.css";

async function saveFeature(key: FeatureKey, on: boolean) {
  const res = await fetch("/api/store", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ features: { [key]: on } }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "Saqlab bo‘lmadi");
  }
}

type Section = {
  id: string;
  group: string;
  icon: ReactNode;
  title: string;
  description: string;
  /** A small tag on the tile, e.g. the subscription state. */
  badge?: string;
  danger?: boolean;
  content: ReactNode;
};

/** The switches for optional features (Qarz daftari, Xaqdorlar, ...). */
function FeaturesCard({ initialFeatures }: { initialFeatures: Features }) {
  const router = useRouter();
  const [features, setFeatures] = useState(initialFeatures);
  const [pending, setPending] = useState<FeatureKey | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function toggle(key: FeatureKey, on: boolean) {
    const previous = features;
    setFeatures({ ...features, [key]: on });
    setPending(key);
    setError("");
    setSaved(false);
    try {
      await saveFeature(key, on);
      setSaved(true);
      // Re-render the shell so the sidebar and the Kassa pick the change up.
      router.refresh();
      window.setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      setFeatures(previous);
      setError(err instanceof Error ? err.message : "Saqlab bo‘lmadi");
    }
    setPending(null);
  }

  const areas = Array.from(new Set(FEATURES.map((feature) => feature.area)));

  return (
      <div className="card sz-card">
        <div className="sz-head">
          <span className="ic-tile">
            <SlidersHorizontal className="ic" size={20} />
          </span>
          <div className="sz-head-text">
            <h3>Funksiyalar</h3>
            <p>O‘chirilgan funksiya faqat yashiriladi, uning ma’lumotlari saqlanib qoladi.</p>
          </div>
          <span className="sz-status" role="status">
            {pending ? (
              <>
                <Loader2 className="ic sz-spin" size={16} /> Saqlanmoqda…
              </>
            ) : saved ? (
              <>
                <Check className="ic" size={16} /> Saqlandi
              </>
            ) : null}
          </span>
        </div>

        {areas.map((area) => (
          <section key={area} className="sz-group">
            <h4 className="t-overline">{area}</h4>
            <ul className="sz-list">
              {FEATURES.filter((feature) => feature.area === area && !feature.hidden).map((feature) => (
                <li key={feature.key}>
                  <label className="sz-row">
                    <span className="sz-text">
                      <b>{feature.label}</b>
                      <span>{feature.description}</span>
                    </span>
                    <span className="switch">
                      <input
                        type="checkbox"
                        checked={features[feature.key]}
                        disabled={pending === feature.key}
                        onChange={(event) => void toggle(feature.key, event.target.checked)}
                        aria-label={feature.label}
                      />
                      <span className="track" />
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {error && <div className="alert alert-danger sz-error">{error}</div>}
      </div>
  );
}

const ic = (Icon: typeof Store) => <Icon className="ic" size={22} />;

export function SozlamalarView({
  initialFeatures,
  loginPhone,
  userId,
  store,
  subscription,
  lang,
}: {
  lang: Lang;
  initialFeatures: Features;
  loginPhone: string | null;
  userId: string;
  store: StoreSettings;
  subscription: SubscriptionView;
}) {
  const sections: Section[] = [
    { id: "funksiyalar", group: "Umumiy", icon: ic(SlidersHorizontal), title: "Funksiyalar", description: "Qo‘shimcha sahifa va imkoniyatlarni yoqish yoki o‘chirish", content: <FeaturesCard initialFeatures={initialFeatures} /> },
    { id: "til", group: "Umumiy", icon: ic(Languages), title: "Til / Язык", description: "O‘zbekcha yoki ruscha", content: <LanguageCard lang={lang} /> },
    { id: "rang", group: "Umumiy", icon: ic(Palette), title: "Ilova rangi", description: "Tugma va belgilarning asosiy rangi", content: <BrandColorCard initialColor={store.primaryColor} /> },
    { id: "obuna", group: "Umumiy", icon: ic(CreditCard), title: "Obuna", badge: STATE_TEXT[subscription.state], description: "To‘lov muddati, narx va hisob-fakturalar", content: <SubscriptionCard view={subscription} /> },
    { id: "dokon", group: "Do‘kon", icon: ic(Store), title: "Do‘kon ma’lumotlari", description: "Nomi, aloqa ma’lumotlari va joylashuvi", content: <StoreInfoCard store={store} /> },
    { id: "link", group: "Do‘kon", icon: ic(Link2), title: "Do‘kon linki", description: "Do‘kon sahifasi manzili va QR kod", content: <StorefrontLinkCard slug={store.slug} /> },
    { id: "tolov", group: "Do‘kon", icon: ic(Banknote), title: "To‘lov usullari", description: "Kassada ko‘rinadigan to‘lov turlari", content: <PaymentMethodsCard store={store} /> },
    { id: "dollar", group: "Do‘kon", icon: ic(DollarSign), title: "Dollar kursi", description: "Standart kurs va qarzni dollarda ko‘rsatish", content: <UsdRateCard store={store} /> },
    { id: "bildirishnoma", group: "Do‘kon", icon: ic(Bell), title: "Bildirishnomalar", description: "Yangi buyurtma, ovozli signal va eslatmalar", content: <NotificationsCard store={store} /> },
    { id: "chek", group: "Do‘kon", icon: ic(Printer), title: "Printer va chek", description: "Chek chiqarish va unda ko‘rinadigan ma’lumotlar", content: <ReceiptCard store={store} /> },
    { id: "telegram", group: "Do‘kon", icon: ic(Send), title: "Telegram bot", description: "Buyurtma xabarlari va mijozlar uchun bot", content: <TelegramBotCard store={store} /> },
    { id: "korinish", group: "Hisob va xavfsizlik", icon: ic(Moon), title: "Ko‘rinish va hisob", description: "Qorong‘i rejim va tizimdan chiqish", content: <AccountCard /> },
    { id: "kirish", group: "Hisob va xavfsizlik", icon: ic(Smartphone), title: "Kirish", description: "Telefon raqam va xodimlar kirishi", content: <LoginPhoneCard initialPhone={loginPhone} storeSlug={store.slug} /> },
    { id: "parol", group: "Hisob va xavfsizlik", icon: ic(KeyRound), title: "Parol", description: "Kabinet parolini o‘zgartirish", content: <PasswordCard /> },
    ...(initialFeatures.offlineSales
      ? [{ id: "pin", group: "Hisob va xavfsizlik", icon: ic(LockKeyhole), title: "PIN kod", description: "Boshqalar ham ishlaydigan qurilmada sonlarni yashirish", content: <PinCard userId={userId} /> }]
      : []),
    { id: "malumotlar", group: "Hisob va xavfsizlik", icon: ic(DatabaseBackup), title: "Ma’lumotlar", description: "Mahsulot va mijozlarni Excelga yuklab olish", content: <><DataExportCard />{initialFeatures.offlineSales && <UnsentSalesCard />}</> },
    { id: "xavfli", group: "Hisob va xavfsizlik", icon: ic(ShieldAlert), title: "Xavfli hudud", description: "Barcha ma’lumotlarni o‘chirish", danger: true, content: <WipeStoreCard storeName={store.name} /> },
  ];

  // Which setting is open lives in the address (?section=), so a refresh or a shared link lands on the same one, and
  // the sidebar's Sozlamalar link takes you back to the grid.
  const openId = useSearchParams().get("section");
  const open = sections.find((section) => section.id === openId) ?? null;

  // Next keeps useSearchParams in step with history.replaceState, so this changes the view without a server round trip.
  function show(id: string | null) {
    window.history.replaceState(null, "", id ? `?section=${id}` : window.location.pathname);
    window.scrollTo({ top: 0 });
  }

  if (open) {
    return (
      <>
        <div className="sz-back">
          <button type="button" className="btn btn-ghost" onClick={() => show(null)}>
            <ChevronLeft className="ic" size={18} />
            Sozlamalar
          </button>
        </div>
        {open.content}
      </>
    );
  }

  const groups = Array.from(new Set(sections.map((section) => section.group)));

  return (
    <>
      <div className="page-h">
        <div className="ttl">
          <span className="t-overline" style={{ color: "var(--primary-text)" }}>
            Tizim
          </span>
          <h1 className="t-h1">Sozlamalar</h1>
          <p className="t-body-sm">Sozlamani tanlang: ochilganda uning to‘liq ko‘rinishi chiqadi.</p>
        </div>
      </div>

      {groups.map((group) => (
        <section key={group} className="sz-grid-group">
          <h2 className="t-overline">{group}</h2>
          <div className="sz-grid">
            {sections
              .filter((section) => section.group === group)
              .map((section) => (
                <button
                  type="button"
                  key={section.id}
                  className={`card sz-tile${section.danger ? " sz-tile-danger" : ""}`}
                  onClick={() => show(section.id)}
                >
                  <span className="ic-tile">{section.icon}</span>
                  <span className="sz-tile-text">
                    <b>
                      {section.title}
                      {section.badge && <span className="badge badge-sm badge-primary sz-tile-badge">{section.badge}</span>}
                    </b>
                    <span>{section.description}</span>
                  </span>
                  <ChevronRight className="ic sz-tile-go" size={18} aria-hidden="true" />
                </button>
              ))}
          </div>
        </section>
      ))}
    </>
  );
}
