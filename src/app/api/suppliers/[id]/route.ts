import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { parseSupplierInput } from "@/lib/supplierInput";

// The full supplier card, including uploaded documents (the list endpoint leaves those out).
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/suppliers/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const supplier = await prisma.supplier.findFirst({ where: { id, storeId: session.storeId } });
  if (!supplier) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  return NextResponse.json({ supplier });
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/suppliers/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const supplier = await prisma.supplier.findFirst({ where: { id, storeId: session.storeId }, select: { id: true } });
  if (!supplier) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const parsed = parseSupplierInput(await req.json());
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const updated = await prisma.supplier.update({ where: { id }, data: parsed.data, select: { id: true, name: true } });
  return NextResponse.json({ supplier: updated });
}
