import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";
import { generatePassword } from "@/lib/createStore";

// Gives one of the store's administrators a new password (there is no SMS reset). Shown once, to hand over.
export async function POST(req: NextRequest, ctx: RouteContext<"/api/platform/stores/[id]/reset-password">) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { userId?: string };

  const user = await prisma.user.findFirst({ where: { id: body.userId ?? "", storeId: id, role: "ADMIN" } });
  if (!user) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const password = generatePassword();
  await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(password, 10) } });
  await platformAudit(admin.id, "password-reset", id, { userId: user.id, userName: user.name });
  return NextResponse.json({ password });
}
