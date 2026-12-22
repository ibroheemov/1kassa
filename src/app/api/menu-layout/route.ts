import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { parseMenuLayout } from "@/lib/menuLayout";

/** Saves the signed-in person's own sidebar arrangement; `layout: null` goes back to the built-in menu. */
export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  // Employee logins see a single menu item, so there is nothing to arrange.
  if (session.role === "EMPLOYEE") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { layout?: unknown };
  const layout = body.layout === null ? null : parseMenuLayout(body.layout);
  if (body.layout !== null && !layout) return NextResponse.json({ error: "Menyu noto‘g‘ri" }, { status: 400 });

  await prisma.user.update({ where: { id: session.userId }, data: { menuLayout: layout ?? Prisma.DbNull } });
  return NextResponse.json({ ok: true });
}
