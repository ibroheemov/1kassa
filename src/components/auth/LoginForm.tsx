"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { KassaLogo } from "@/components/refine/KassaMark";
import { RfField } from "@/components/refine/RfModal";
import { formatUzLocalInput } from "@/lib/phone";
import { useSavedDarkTheme } from "@/lib/useSavedTheme";
import "@/components/refine/refine-tokens.css";
import "@/components/refine/refine-ui.css";
import "./login.css";

type Mode = "phone" | "store";

type Props = {
  // The store to prefill on the staff tab: from ?store=<slug> or the store last signed in to on this device.
  // When present the page opens on the staff tab.
  store: { slug: string; name: string } | null;
};

// The one sign-in page, in the New design (same tokens and form controls as /admin). Store owners use their phone
// (unique across stores); staff use the store's code plus their login, because logins are only unique within a store.
export function LoginForm({ store }: Props) {
  const [mode, setMode] = useState<Mode>(store ? "store" : "phone");
  const [phone, setPhone] = useState("");
  const [storeSlug, setStoreSlug] = useState(store?.slug ?? "");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const dark = useSavedDarkTheme();
  const router = useRouter();

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const body =
      mode === "phone" ? { phone, password } : { store: storeSlug.trim().toLowerCase(), login, password };
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setLoading(false);
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <div className={`refine-ds lg-root${dark ? " theme-dark" : ""}`}>
      <div className="lg-wrap">
        <div className="lg-brand">
          <KassaLogo size={36} />
        </div>
        <form className="card lg-card" onSubmit={onSubmit}>
          <div className="lg-head">
            <h1>Kabinetga kirish</h1>
            <p>
              {mode === "store"
                ? "Do‘kon kodi, login va parolingizni kiriting"
                : "Telefon raqamingiz va parolingizni kiriting"}
            </p>
          </div>
          <div className="seg" role="tablist" aria-label="Kim sifatida kirish">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "phone"}
              className={mode === "phone" ? "is-active" : undefined}
              onClick={() => switchMode("phone")}
            >
              Do‘kon egasi
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "store"}
              className={mode === "store" ? "is-active" : undefined}
              onClick={() => switchMode("store")}
            >
              Xodim
            </button>
          </div>
          <div className="lg-fields">
            {mode === "phone" ? (
              <RfField label="Telefon raqam" required>
                <span className="control">
                  <span className="addon" aria-hidden="true">
                    +998
                  </span>
                  <span className="addon-sep" aria-hidden="true" />
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phone.replace(/^\+998\s?/, "")}
                    onChange={(e) => setPhone(formatUzLocalInput(e.target.value))}
                    placeholder="90 123 45 67"
                    maxLength={14}
                    autoFocus
                  />
                </span>
              </RfField>
            ) : (
              <>
                <RfField label="Do‘kon kodi" required help="Do‘kon kodini do‘kon egasidan so‘rang">
                  <span className="control">
                    <input
                      autoComplete="organization"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={storeSlug}
                      onChange={(e) => setStoreSlug(e.target.value)}
                      placeholder="masalan: texno-chegirma"
                      autoFocus={!storeSlug}
                    />
                  </span>
                </RfField>
                <RfField label="Login" required>
                  <span className="control">
                    <input
                      autoComplete="username"
                      autoCapitalize="none"
                      value={login}
                      onChange={(e) => setLogin(e.target.value)}
                      autoFocus={Boolean(storeSlug)}
                    />
                  </span>
                </RfField>
              </>
            )}
            <RfField label="Parol" required>
              <span className="control">
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </span>
            </RfField>
          </div>
          {error && (
            <div className="alert alert-danger" role="alert">
              <AlertCircle className="a-ic" size={16} />
              {error}
            </div>
          )}
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading}>
            {loading && <Loader2 className="lg-spin" size={18} />}
            Kirish
          </button>
        </form>
      </div>
    </div>
  );
}
