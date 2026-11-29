import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { WIPE_MAX_ATTEMPTS, sendBotMessage, wipeCodeMatches, wipeStoreData } from "@/lib/storeWipe";

/** Step 2: the Telegram code and the typed store name must both match before anything is deleted. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const { requestId, code, storeName } = (await req.json().catch(() => ({}))) as {
    requestId?: string;
    code?: string;
    storeName?: string;
  };
  if (!requestId || !code || !storeName) return NextResponse.json({ error: "Kod va do'kon nomini kiriting" }, { status: 400 });

  const store = await prisma.store.findUnique({ where: { id: session.storeId } });
  if (!store) return NextResponse.json({ error: "Do'kon topilmadi" }, { status: 404 });

  const request = await prisma.storeWipeRequest.findFirst({
    where: { id: requestId, storeId: store.id, userId: session.userId },
  });
  if (!request || request.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ error: "Kod muddati tugagan. Yangi kod so'rang" }, { status: 410 });
  }
  if (request.attempts >= WIPE_MAX_ATTEMPTS) {
    await prisma.storeWipeRequest.delete({ where: { id: request.id } });
    return NextResponse.json({ error: "Urinishlar soni tugadi. Yangi kod so'rang" }, { status: 429 });
  }
  // Counted before checking, so a failed or abandoned attempt can never be retried for free.
  await prisma.storeWipeRequest.update({ where: { id: request.id }, data: { attempts: { increment: 1 } } });

  if (!wipeCodeMatches(request.id, code.trim(), request.codeHash)) {
    return NextResponse.json({ error: "Kod noto'g'ri" }, { status: 400 });
  }
  if (storeName.trim() !== store.name.trim()) {
    return NextResponse.json({ error: "Do'kon nomi mos kelmadi" }, { status: 400 });
  }

  const result = await wipeStoreData(store.id);

  if (store.telegramBotToken && store.telegramChatId) {
    await sendBotMessage(
      store.telegramBotToken,
      store.telegramChatId,
      `🗑 Do'kon ma'lumotlari o'chirildi: ${result.products} ta mahsulot, ${result.sales} ta savdo, ${result.customers} ta mijoz.`
    );
  }
  return NextResponse.json({ ok: true, ...result });
}
