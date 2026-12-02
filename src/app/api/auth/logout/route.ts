import { NextResponse } from "next/server";
import { destroySession, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Answers where to go next: administrators back to /login (phone), everyone else to their store's own sign-in page.
export async function POST() {
  const session = await getSession();
  let redirect = "/login";
  if (session && session.role !== "ADMIN") {
    const store = await prisma.store.findUnique({ where: { id: session.storeId }, select: { slug: true } });
    if (store) redirect = `/${store.slug}/login`;
  }
  await destroySession();
  return NextResponse.json({ ok: true, redirect });
}
