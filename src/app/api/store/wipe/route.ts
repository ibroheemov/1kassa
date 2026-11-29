import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { wipeStoreData } from "@/lib/storeWipe";

/** Deletes all store data. Needs the admin's password and the exact store name (the UI asks for a final confirmation too). */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const { password, storeName } = (await req.json().catch(() => ({}))) as { password?: string; storeName?: string };
  if (!password || !storeName) return NextResponse.json({ error: "Parol va do'kon nomini kiriting" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return NextResponse.json({ error: "Parol noto'g'ri" }, { status: 401 });
  }

  const store = await prisma.store.findUnique({ where: { id: session.storeId } });
  if (!store) return NextResponse.json({ error: "Do'kon topilmadi" }, { status: 404 });
  if (storeName.trim() !== store.name.trim()) {
    return NextResponse.json({ error: "Do'kon nomi mos kelmadi" }, { status: 400 });
  }

  const result = await wipeStoreData(store.id);
  return NextResponse.json({ ok: true, ...result });
}
