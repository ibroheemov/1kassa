import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createPlatformSession, platformAudit } from "@/lib/platformAuth";
import { clearFailures, isThrottled, recordFailure } from "@/lib/loginThrottle";

// Platform sign-in: login + password.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { login?: string; password?: string };
  const login = body.login?.trim() ?? "";
  if (!login || !body.password) {
    return NextResponse.json({ error: "Login va parolni kiriting" }, { status: 400 });
  }
  const throttleKey = `platform:${login}`;
  if (isThrottled(throttleKey)) {
    return NextResponse.json({ error: "Juda ko'p urinish. 15 daqiqadan keyin qayta urining" }, { status: 429 });
  }

  const admin = await prisma.platformAdmin.findUnique({ where: { login } });
  const ok = admin && (await bcrypt.compare(body.password, admin.password));
  if (!admin || !ok) {
    recordFailure(throttleKey);
    return NextResponse.json({ error: "Login yoki parol noto'g'ri" }, { status: 401 });
  }

  clearFailures(throttleKey);
  await prisma.platformAdmin.update({ where: { id: admin.id }, data: { lastSignInAt: new Date() } });
  await platformAudit(admin.id, "sign-in", null);
  await createPlatformSession(admin.id);
  return NextResponse.json({ ok: true });
}
