import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ALL_BRANCHES, BRANCH_COOKIE } from "@/lib/scope";

/** The admin's branch switcher: remembers the picked branch (or "all") in a cookie. Staff stay in their own branch. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator filialni almashtira oladi" }, { status: 403 });

  const { branchId } = await req.json().catch(() => ({}));
  if (branchId !== ALL_BRANCHES) {
    const branch = typeof branchId === "string" && (await prisma.branch.findFirst({ where: { id: branchId, storeId: session.storeId } }));
    if (!branch) return NextResponse.json({ error: "Filial topilmadi" }, { status: 404 });
  }

  (await cookies()).set(BRANCH_COOKIE, branchId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return NextResponse.json({ ok: true });
}
