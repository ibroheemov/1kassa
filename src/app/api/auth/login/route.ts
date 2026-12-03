import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { normalizeUzPhone } from "@/lib/phone";
import { LAST_STORE_COOKIE, LAST_STORE_MAX_AGE } from "@/lib/storeLogin";

const suspended = () =>
  NextResponse.json({ error: "Do‘kon vaqtincha to‘xtatilgan. Savdo bilan bog‘laning" }, { status: 403 });

// Two ways in, both from the tabs on /login:
// - { phone, password }: a store administrator. The phone is unique across all stores, so it finds the store.
// - { store, login, password }: anyone in the store (admin, cashier or employee). Logins are only unique within a
//   store, so the store's code (its slug) comes with them.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { phone?: string; store?: string; login?: string; password?: string };
  const password = body.password ?? "";

  if (body.phone !== undefined) {
    const phone = normalizeUzPhone(body.phone);
    if (!phone || !password) return NextResponse.json({ error: "Telefon raqam va parolni kiriting" }, { status: 400 });
    const invalid = NextResponse.json({ error: "Telefon raqam yoki parol noto‘g‘ri" }, { status: 401 });

    const user = await prisma.user.findUnique({ where: { phone }, include: { store: { select: { suspendedAt: true } } } });
    if (!user || user.role !== "ADMIN" || !(await bcrypt.compare(password, user.password))) return invalid;
    if (user.store.suspendedAt) return suspended();
    await createSession({ userId: user.id, storeId: user.storeId, role: user.role });
    return NextResponse.json({ ok: true });
  }

  const login = body.login?.trim() ?? "";
  if (!body.store || !login || !password) {
    return NextResponse.json({ error: "Login va parolni kiriting" }, { status: 400 });
  }
  const store = await prisma.store.findUnique({ where: { slug: body.store.trim().toLowerCase() } });
  if (!store) return NextResponse.json({ error: "Do‘kon topilmadi" }, { status: 404 });
  if (store.suspendedAt) return suspended();
  const invalid = NextResponse.json({ error: "Login yoki parol noto‘g‘ri" }, { status: 401 });

  const user = await prisma.user.findUnique({ where: { storeId_login: { storeId: store.id, login } } });
  if (user) {
    if (!(await bcrypt.compare(password, user.password))) return invalid;
    await createSession({ userId: user.id, storeId: user.storeId, role: user.role });
  } else {
    const employee = await prisma.employee.findFirst({ where: { storeId: store.id, login, active: true } });
    if (!employee?.passwordHash || !(await bcrypt.compare(password, employee.passwordHash))) return invalid;
    await createSession({ userId: employee.id, employeeId: employee.id, storeId: store.id, role: "EMPLOYEE" });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(LAST_STORE_COOKIE, store.slug, { sameSite: "lax", path: "/", maxAge: LAST_STORE_MAX_AGE });
  return res;
}
