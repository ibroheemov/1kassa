"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { KassaLogo } from "@/components/refine/KassaMark";
import { Button, Field, Input, PlatformRoot } from "./ui";

export function PlatformLoginForm() {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/platform/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login, password, code }),
    });
    if (!res.ok) {
      setLoading(false);
      setError((await res.json().catch(() => ({}))).error ?? "Xatolik yuz berdi");
      setCode("");
      return;
    }
    router.push("/platform");
    router.refresh();
  }

  return (
    <PlatformRoot className="pf-login">
      <div className="pf-login-wrap">
        <div className="pf-brand" style={{ justifyContent: "center" }}>
          <KassaLogo size={36} />
        </div>
        <form onSubmit={submit} className="card pf-login-card">
          <div>
            <h1>Platformaga kirish</h1>
            <p className="pf-lead">Login, parol va ilovadagi 6 xonali kodni kiriting</p>
          </div>
          <div className="flex flex-col gap-4">
            <Field label="Login">
              <Input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" autoFocus />
            </Field>
            <Field label="Parol">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </Field>
            <Field label="Ilovadagi 6 xonali kod" help="Google Authenticator yoki shunga o‘xshash ilovadan">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
              />
            </Field>
          </div>
          {error && (
            <div className="alert alert-danger" role="alert">
              <AlertCircle className="a-ic" size={16} />
              {error}
            </div>
          )}
          <Button type="submit" size="lg" className="btn-block" disabled={loading}>
            {loading && <Loader2 size={18} className="animate-spin" />}
            Kirish
          </Button>
        </form>
      </div>
    </PlatformRoot>
  );
}
