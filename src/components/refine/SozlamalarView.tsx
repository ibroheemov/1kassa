"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, SlidersHorizontal } from "lucide-react";
import { FEATURES, type FeatureKey, type Features } from "@/lib/features";
import { LoginPhoneCard } from "./LoginPhoneCard";
import { AccountCard } from "./sozlamalar/AccountCard";
import { SubscriptionCard, type SubscriptionView } from "./SubscriptionCard";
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

export function SozlamalarView({
  initialFeatures,
  loginPhone,
  store,
  subscription,
}: {
  initialFeatures: Features;
  loginPhone: string | null;
  store: StoreSettings;
  subscription: SubscriptionView;
}) {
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
    <>
      <div className="page-h">
        <div className="ttl">
          <span className="t-overline" style={{ color: "var(--primary-text)" }}>
            Tizim
          </span>
          <h1 className="t-h1">Sozlamalar</h1>
          <p className="t-body-sm">Do‘kon, kassa, chek, bildirishnomalar va qo‘shimcha funksiyalar sozlamalari.</p>
        </div>
      </div>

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
              {FEATURES.filter((feature) => feature.area === area).map((feature) => (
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

      <SubscriptionCard view={subscription} />

      <StoreInfoCard store={store} />
      <StorefrontLinkCard slug={store.slug} />
      <PaymentMethodsCard store={store} />
      <UsdRateCard store={store} />
      <NotificationsCard store={store} />
      <ReceiptCard store={store} />
      <TelegramBotCard store={store} />

      <AccountCard />

      <LoginPhoneCard initialPhone={loginPhone} storeSlug={store.slug} />
      <PasswordCard />
      <DataExportCard />
      <WipeStoreCard storeName={store.name} />
    </>
  );
}
