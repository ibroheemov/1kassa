import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { normalizeUzPhone } from "@/lib/phone";

// The signed-in administrator's own sign-in phone (for /login). Changing who can sign in needs the current password.
export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { phone: true } });
  return NextResponse.json({ phone: user?.phone ?? null });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { phone?: string; currentPassword?: string };
  const phone = normalizeUzPhone(body.phone ?? "");
  if (!phone) return NextResponse.json({ error: "To'liq telefon raqam kiriting" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });
  if (!body.currentPassword || !(await bcrypt.compare(body.currentPassword, user.password))) {
    return NextResponse.json({ error: "Joriy parol noto'g'ri" }, { status: 401 });
  }

  const taken = await prisma.user.findUnique({ where: { phone }, select: { id: true } });
  if (taken && taken.id !== user.id) {
    return NextResponse.json({ error: "Bu raqam boshqa hisobga biriktirilgan" }, { status: 400 });
  }
  await prisma.user.update({ where: { id: user.id }, data: { phone } });
  return NextResponse.json({ ok: true, phone });
}
