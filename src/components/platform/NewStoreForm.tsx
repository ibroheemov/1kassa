"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button, Card, CardContent, ErrorText, Field, Input } from "./ui";
import { formatUzLocalInput } from "@/lib/phone";
import { suggestSlug } from "@/lib/storeSlug";

type Created = { store: { id: string; name: string; slug: string }; owner: { phone: string; login: string }; password: string };

export function NewStoreForm({ defaultTrialDays }: { defaultTrialDays: number }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [ownerName, setOwnerName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [trialDays, setTrialDays] = useState(String(defaultTrialDays));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Created | null>(null);

  const effectiveSlug = slugEdited ? slug : suggestSlug(name);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/platform/stores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, slug: effectiveSlug, ownerName, ownerPhone, trialDays }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCreated(data);
  }

  if (created) {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return (
      <Card className="max-w-xl">
        <CardContent className="flex flex-col gap-4">
          <div>
            <h2 className="t-h3">&ldquo;{created.store.name}&rdquo; yaratildi</h2>
            <p className="t-body-sm">Quyidagilarni do‘kon egasiga yuboring. Parol faqat hozir ko‘rinadi.</p>
          </div>
          <dl className="dl">
            <dt className="text-muted">Kirish</dt>
            <dd>{origin}/login</dd>
            <dt className="text-muted">Telefon</dt>
            <dd>{created.owner.phone}</dd>
            <dt className="text-muted">Parol</dt>
            <dd className="mono">{created.password}</dd>
            <dt className="text-muted">Onlayn do‘kon</dt>
            <dd>{origin}/{created.store.slug}</dd>
            <dt className="text-muted">Do‘kon kodi</dt>
            <dd>
              {created.store.slug} <span className="pf-sub">Xodimlar {origin}/login sahifasining «Xodim» bo‘limida kiritadi</span>
            </dd>
          </dl>
          <p className="help">Egasi birinchi kirishda parolini Sozlamalarda o‘zgartirsin.</p>
          <div className="flex gap-2">
            <Link href={`/platform/stores/${created.store.id}`} className="btn btn-primary">
              Do‘konni ochish
            </Link>
            <Link href="/platform" className="btn btn-outline">
              Ro‘yxatga qaytish
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="max-w-xl">
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Do‘kon nomi">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Dilshod Maishiy" autoFocus />
          </Field>
          <Field label="Manzil (onlayn do‘kon havolasi)" help="Xodimlar kirishda ham shu do‘kon kodini kiritadi">
            <Input
              prefix="/"
              value={effectiveSlug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value.toLowerCase());
              }}
              placeholder="dilshod-maishiy"
            />
          </Field>
          <Field label="Egasining ismi">
            <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Dilshod Karimov" />
          </Field>
          <Field label="Egasining telefoni (kirish uchun)">
            <Input
              prefix="+998"
              type="tel"
              inputMode="tel"
              value={ownerPhone.replace(/^\+998\s?/, "")}
              onChange={(e) => setOwnerPhone(formatUzLocalInput(e.target.value))}
              placeholder="90 123 45 67"
              maxLength={14}
            />
          </Field>
          <Field label="Sinov muddati, kun" help="0 — darhol to‘lov">
            <Input
              inputMode="numeric"
              className="w-32"
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
            />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <div>
            <Button type="submit" disabled={saving || !name || !ownerName || !ownerPhone || trialDays === ""}>
              {saving && <Loader2 size={16} className="animate-spin" />}
              Do‘konni yaratish
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
