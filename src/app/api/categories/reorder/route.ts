import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

/** Saves the hand-set order: `ids` lists every category of the store, first to last. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const body = await req.json();
  const ids: string[] = Array.isArray(body.ids) ? body.ids.filter((id: unknown) => typeof id === "string") : [];
  if (!ids.length) return NextResponse.json({ error: "Tartib yuborilmadi" }, { status: 400 });

  // Ordered rows get negative numbers, so a category added later (sortOrder 0) lands after them.
  await prisma.$transaction(
    ids.map((id, i) =>
      prisma.category.updateMany({ where: { id, storeId: session.storeId }, data: { sortOrder: i - ids.length } }),
    ),
  );
  return NextResponse.json({ ok: true });
}
