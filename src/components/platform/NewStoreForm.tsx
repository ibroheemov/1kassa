"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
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
        <CardContent className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">&ldquo;{created.store.name}&rdquo; yaratildi</h2>
          <p className="text-sm text-muted">Quyidagilarni do&apos;kon egasiga yuboring. Parol faqat hozir ko&apos;rinadi.</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg bg-surface-muted p-4 text-sm">
            <dt className="text-muted">Kirish</dt>
            <dd>{origin}/login</dd>
            <dt className="text-muted">Telefon</dt>
            <dd>{created.owner.phone}</dd>
            <dt className="text-muted">Parol</dt>
            <dd className="font-mono text-base font-semibold">{created.password}</dd>
            <dt className="text-muted">Onlayn do&apos;kon</dt>
            <dd>{origin}/{created.store.slug}</dd>
            <dt className="text-muted">Xodimlar kirishi</dt>
            <dd>{origin}/{created.store.slug}/login</dd>
          </dl>
          <p className="text-xs text-muted">Egasi birinchi kirishda parolini Sozlamalarda o&apos;zgartirsin.</p>
          <div className="flex gap-2">
            <Link href={`/platform/stores/${created.store.id}`} className="flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground">
              Do&apos;konni ochish
            </Link>
            <Link href="/platform" className="flex h-10 items-center rounded-lg border border-border px-4 text-sm">
              Ro&apos;yxatga qaytish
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
          <Field label="Do'kon nomi">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Dilshod Maishiy" autoFocus />
          </Field>
          <Field label="Manzil (onlayn do'kon havolasi)">
            <div className="flex items-center gap-1 text-sm">
              <span className="text-muted">/</span>
              <Input
                className="flex-1"
                value={effectiveSlug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="dilshod-maishiy"
              />
            </div>
          </Field>
          <Field label="Egasining ismi">
            <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Dilshod Karimov" />
          </Field>
          <Field label="Egasining telefoni (kirish uchun)">
            <Input
              type="tel"
              inputMode="tel"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(formatUzLocalInput(e.target.value))}
              placeholder="+998 90 123 45 67"
            />
          </Field>
          <Field label="Sinov muddati, kun (0 = darhol to'lov)">
            <Input
              inputMode="numeric"
              className="w-32"
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
            />
          </Field>
          {error && <p className="text-sm text-danger">{error}</p>}
          <div>
            <Button type="submit" disabled={saving || !name || !ownerName || !ownerPhone || trialDays === ""}>
              {saving && <Loader2 size={16} className="animate-spin" />}
              Do&apos;konni yaratish
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
