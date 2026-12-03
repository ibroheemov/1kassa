import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";
import { getBillingSettings } from "@/lib/billing";

const FIELDS = {
  monthlyPrice: { min: 0, max: 100_000_000 },
  extraBranchPrice: { min: 0, max: 100_000_000 },
  trialDays: { min: 0, max: 365 },
  graceDays: { min: 0, max: 60 },
  invoiceLeadDays: { min: 0, max: 28 },
  paymentWindowMinutes: { min: 2, max: 30 },
} as const;
type Field = keyof typeof FIELDS;

// Platform-wide prices and billing periods. A price change applies to invoices issued from now on.
export async function PATCH(req: NextRequest) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const data: Partial<Record<Field, number>> = {};
  for (const [key, range] of Object.entries(FIELDS) as [Field, { min: number; max: number }][]) {
    if (body[key] === undefined) continue;
    const value = Number(body[key]);
    if (!Number.isInteger(value) || value < range.min || value > range.max) {
      return NextResponse.json({ error: `${key}: ${range.min}–${range.max} oralig'idagi butun son kiriting` }, { status: 400 });
    }
    data[key] = value;
  }
  const before = await getBillingSettings();
  const after = await prisma.billingSettings.update({ where: { id: 1 }, data });
  await platformAudit(admin.id, "billing-settings", null, { before: { ...before, updatedAt: undefined }, changed: data });
  return NextResponse.json({ settings: after });
}
