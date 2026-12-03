"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

/** Suspend or restore a store. */
export function SuspendControl({ storeId, suspended }: { storeId: string; suspended: boolean }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function send(nextSuspended: boolean) {
    if (nextSuspended && !window.confirm("Do'kon to'xtatilsinmi? Hech kim kira olmaydi, onlayn do'kon yopiladi.")) return;
    setSaving(true);
    setError("");
    const res = await fetch(`/api/platform/stores/${storeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suspended: nextSuspended, reason }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error ?? "Xatolik");
      return;
    }
    setReason("");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      {suspended ? (
        <Button variant="secondary" disabled={saving} onClick={() => send(false)}>
          {saving && <Loader2 size={16} className="animate-spin" />}
          Qayta yoqish
        </Button>
      ) : (
        <div className="flex gap-2">
          <Input className="flex-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Sababi (masalan: to'lov qilinmagan)" />
          <Button variant="danger" disabled={saving || !reason.trim()} onClick={() => send(true)}>
            {saving && <Loader2 size={16} className="animate-spin" />}
            To&apos;xtatish
          </Button>
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Give one of the store's administrators a new password, shown once. */
export function ResetPasswordButton({ storeId, userId, userName }: { storeId: string; userId: string; userName: string }) {
  const [password, setPassword] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  async function reset() {
    if (!window.confirm(`${userName} uchun yangi parol yaratilsinmi? Eski parol ishlamay qoladi.`)) return;
    setSaving(true);
    const res = await fetch(`/api/platform/stores/${storeId}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    setSaving(false);
    if (res.ok) {
      setPassword((await res.json()).password);
      router.refresh();
    }
  }

  return password ? (
    <span className="text-sm">
      Yangi parol: <b className="font-mono">{password}</b> <span className="text-muted">(faqat hozir ko&apos;rinadi)</span>
    </span>
  ) : (
    <Button size="sm" variant="secondary" disabled={saving} onClick={reset}>
      <KeyRound size={14} /> Parolni tiklash
    </Button>
  );
}
