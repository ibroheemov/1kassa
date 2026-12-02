"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { formatUzLocalInput } from "@/lib/phone";

const inputClass = "h-11 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-accent";

type Props =
  // /login: store administrators, by phone. `lastStore` links staff to the store they last signed in to.
  | { mode: "phone"; lastStore: { slug: string; name: string } | null }
  // /<slug>/login: anyone working in that store, by login.
  | { mode: "store"; store: { slug: string; name: string } };

export function LoginForm(props: Props) {
  const [phone, setPhone] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const body =
      props.mode === "phone" ? { phone, password } : { store: props.store.slug, login, password };
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <Logo className="rounded-2xl px-3 py-2" imgClassName="h-16" />
          <h1 className="text-xl font-bold">{props.mode === "store" ? props.store.name : "Kabinetga kirish"}</h1>
          <p className="text-sm text-muted">
            {props.mode === "store"
              ? "Xodim sifatida kirish uchun login va parolingizni kiriting"
              : "Do'kon egasi sifatida telefon raqamingiz va parolingizni kiriting"}
          </p>
        </div>
        <form
          onSubmit={onSubmit}
          className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-[var(--shadow-card)]"
        >
          {props.mode === "phone" ? (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="login-phone">
                Telefon raqam
              </label>
              <input
                id="login-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(formatUzLocalInput(e.target.value))}
                className={inputClass}
                placeholder="+998 90 123 45 67"
                autoFocus
              />
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="login-name">
                Login
              </label>
              <input
                id="login-name"
                autoComplete="username"
                autoCapitalize="none"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                className={inputClass}
                autoFocus
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-foreground" htmlFor="login-password">
              Parol
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder="••••••••"
            />
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit" size="lg" disabled={loading} className="mt-2">
            {loading && <Loader2 size={16} className="animate-spin" />}
            Kirish
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-muted">
          {props.mode === "store" ? (
            <>
              Do&apos;kon egasimisiz? <Link href="/login" className="font-medium text-accent">Telefon raqam bilan kirish</Link>
            </>
          ) : props.lastStore ? (
            <>
              Xodimmisiz?{" "}
              <Link href={`/${props.lastStore.slug}/login`} className="font-medium text-accent">
                {props.lastStore.name} xodimlari uchun kirish
              </Link>
            </>
          ) : (
            <>Xodimlar do&apos;koningiz sahifasidagi kirish havolasidan foydalanadi.</>
          )}
        </p>
      </div>
    </div>
  );
}
