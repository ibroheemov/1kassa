import { NextResponse } from "next/server";
import { destroySession, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Answers where to go next: /login, with the staff tab prefilled with the store for everyone but administrators.
export async function POST() {
  const session = await getSession();
  let redirect = "/login";
  if (session && session.role !== "ADMIN") {
    const store = await prisma.store.findUnique({ where: { id: session.storeId }, select: { slug: true } });
    if (store) redirect = `/login?store=${encodeURIComponent(store.slug)}`;
  }
  await destroySession();
  return NextResponse.json({ ok: true, redirect });
}
