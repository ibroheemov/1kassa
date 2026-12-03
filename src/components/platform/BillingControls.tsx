"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import type { BillingSettingsValues } from "@/lib/billing";

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Xatolik");
  return data;
}

/** /platform/billing: prices and periods. */
export function BillingSettingsForm({ initial }: { initial: BillingSettingsValues }) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  const field = (key: keyof BillingSettingsValues, label: string) => (
    <Field label={label}>
      <Input
        inputMode="numeric"
        value={String(values[key])}
        onChange={(e) => setValues({ ...values, [key]: Number(e.target.value.replace(/\D/g, "")) || 0 })}
      />
    </Field>
  );

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!window.confirm("Saqlansinmi? Yangi narxlar bundan keyin chiqariladigan hisoblarga qo'llanadi.")) return;
    setSaving(true);
    setMessage("");
    try {
      await send("/api/platform/billing", "PATCH", values);
      setMessage("Saqlandi");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Xatolik");
    }
    setSaving(false);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {field("monthlyPrice", "Oylik narx, so'm (1 filial bilan)")}
        {field("extraBranchPrice", "Har bir qo'shimcha filial, so'm/oy")}
        {field("trialDays", "Yangi do'konga sinov, kun")}
        {field("graceDays", "Muddat tugagach ishlash, kun")}
        {field("invoiceLeadDays", "Hisob necha kun oldin chiqadi")}
        {field("paymentWindowMinutes", "Karta bir to'lovchiga necha daqiqa beriladi")}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 size={16} className="animate-spin" />}
          Saqlash
        </Button>
        {message && <span className="text-sm text-muted">{message}</span>}
      </div>
    </form>
  );
}

/** "To'landi" / "Bekor qilish" on an unpaid invoice. */
export function InvoiceActions({ invoiceId, label }: { invoiceId: string; label: string }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function act(action: "pay" | "void") {
    const note = window.prompt(
      action === "pay" ? `${label} — qanday to'landi? (masalan: naqd, Humo ***1234)` : `${label} — nega bekor qilinmoqda?`
    );
    if (note === null) return;
    setSaving(true);
    setError("");
    try {
      await send(`/api/platform/invoices/${invoiceId}`, "POST", { action, note });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xatolik");
    }
    setSaving(false);
  }

  return (
    <span className="flex items-center gap-2">
      <Button size="sm" disabled={saving} onClick={() => act("pay")}>
        To&apos;landi
      </Button>
      <Button size="sm" variant="ghost" disabled={saving} onClick={() => act("void")}>
        Bekor qilish
      </Button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}

/** Store page: free or paid, and extra days. */
export function SubscriptionControls({ storeId, free }: { storeId: string; free: boolean }) {
  const [days, setDays] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function patch(body: Record<string, unknown>) {
    setSaving(true);
    setError("");
    try {
      await send(`/api/platform/stores/${storeId}/subscription`, "PATCH", body);
      setDays("");
      setReason("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xatolik");
    }
    setSaving(false);
  }

  return (
    <div className="flex flex-col gap-3">
      {!free && (
        <div className="flex flex-wrap gap-2">
          <Input className="w-24" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} placeholder="Kun" />
          <Input className="min-w-48 flex-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Sababi (masalan: sinov uzaytirildi)" />
          <Button variant="secondary" disabled={saving || !days || !reason.trim()} onClick={() => patch({ extendDays: Number(days), reason })}>
            Muddatni uzaytirish
          </Button>
        </div>
      )}
      <div>
        <Button
          size="sm"
          variant="ghost"
          disabled={saving}
          onClick={() => {
            if (window.confirm(free ? "Do'kon pullik qilinsinmi?" : "Do'kon bepul qilinsinmi? Ochiq hisoblar bekor qilinadi.")) {
              void patch({ free: !free, reason: free ? "pullik qilindi" : "bepul qilindi" });
            }
          }}
        >
          {free ? "Pullik qilish" : "Bepul qilish"}
        </Button>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
