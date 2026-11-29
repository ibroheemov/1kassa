import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { WIPE_CODE_TTL_MS, WIPE_RESEND_AFTER_MS, hashWipeCode, sendBotMessage } from "@/lib/storeWipe";

/** Step 1: checks the admin's password, then sends a one-time code to the store's Telegram chat. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!password) return NextResponse.json({ error: "Parolni kiriting" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return NextResponse.json({ error: "Parol noto'g'ri" }, { status: 401 });
  }

  const store = await prisma.store.findUnique({ where: { id: session.storeId } });
  if (!store) return NextResponse.json({ error: "Do'kon topilmadi" }, { status: 404 });
  if (!store.telegramBotToken || !store.telegramChatId) {
    return NextResponse.json(
      { error: "Tasdiqlash uchun Telegram bot tokeni va Chat ID ni saqlang (Telegram bot bo'limi)" },
      { status: 400 }
    );
  }

  const last = await prisma.storeWipeRequest.findFirst({ where: { storeId: store.id }, orderBy: { createdAt: "desc" } });
  if (last && Date.now() - last.createdAt.getTime() < WIPE_RESEND_AFTER_MS) {
    return NextResponse.json({ error: "Kod yaqinda yuborilgan. Bir daqiqadan keyin qayta urinib ko'ring" }, { status: 429 });
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // Only the newest code is valid.
  await prisma.storeWipeRequest.deleteMany({ where: { storeId: store.id } });
  const created = await prisma.storeWipeRequest.create({
    data: { storeId: store.id, userId: user.id, codeHash: "", expiresAt: new Date(Date.now() + WIPE_CODE_TTL_MS) },
  });
  await prisma.storeWipeRequest.update({ where: { id: created.id }, data: { codeHash: hashWipeCode(created.id, code) } });

  const sent = await sendBotMessage(
    store.telegramBotToken,
    store.telegramChatId,
    `⚠️ <b>${escapeHtml(store.name)}</b> do'konining BARCHA ma'lumotlarini (mahsulotlar, savdolar, moliya, mijozlar) o'chirish so'ralmoqda.\n\n` +
      `Tasdiqlash kodi: <code>${code}</code>\n` +
      `Kod ${WIPE_CODE_TTL_MS / 60000} daqiqa amal qiladi.\n\n` +
      `Agar bu siz bo'lmasangiz, kodni hech kimga bermang va parolni almashtiring.`
  );
  if (!sent) {
    await prisma.storeWipeRequest.delete({ where: { id: created.id } });
    return NextResponse.json({ error: "Kodni Telegramga yuborib bo'lmadi. Bot tokeni va Chat ID ni tekshiring" }, { status: 502 });
  }

  return NextResponse.json({ requestId: created.id, expiresAt: created.expiresAt.toISOString() });
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
