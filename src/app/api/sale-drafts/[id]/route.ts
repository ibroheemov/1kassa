import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { itemsToJson, parseDraftFields } from "@/lib/saleDrafts";

const MAX_NOTE = 500;

/** A draft of the branch being worked in (any branch of the store in the admin's "all branches" view). */
function draftScope(scope: { storeId: string; branchId: string | null }) {
  return { storeId: scope.storeId, ...(scope.branchId ? { branchId: scope.branchId } : {}) };
}

// Updates a draft in three ways:
//  - { items, ... }                       autosave of the active cart
//  - { postpone: { expiresAt, note } }    "Kechiktirish" (optionally together with the cart snapshot)
//  - { resume: true }                     a draft/postponed sale becomes the active cart again
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/sale-drafts/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;

  const existing = await prisma.saleDraft.findFirst({ where: { id, ...draftScope(scope) } });
  if (!existing) return NextResponse.json({ error: "Topilmadi" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });

  const data: Record<string, unknown> = {};

  if (body.items !== undefined) {
    const parsed = parseDraftFields(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { items, ...rest } = parsed.data;
    Object.assign(data, rest, { items: itemsToJson(items) });
  }

  if (body.postpone && typeof body.postpone === "object") {
    const { expiresAt, note } = body.postpone as Record<string, unknown>;
    const expires = typeof expiresAt === "string" ? new Date(expiresAt) : null;
    if (!expires || Number.isNaN(expires.getTime()) || expires.getTime() <= Date.now()) {
      return NextResponse.json({ error: "Kechiktirish sanasini kelajakdan tanlang" }, { status: 400 });
    }
    data.kind = "POSTPONED";
    data.expiresAt = expires;
    data.postponedAt = new Date();
    data.note = typeof note === "string" && note.trim() ? note.trim().slice(0, MAX_NOTE) : null;
  } else if (body.resume === true) {
    data.kind = "DRAFT";
    data.expiresAt = null;
    data.postponedAt = null;
  }

  if (!Object.keys(data).length) return NextResponse.json({ error: "O'zgarish yo'q" }, { status: 400 });
  await prisma.saleDraft.update({ where: { id }, data });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/sale-drafts/[id]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { id } = await ctx.params;
  // deleteMany: a draft already removed (e.g. autosave of an emptied cart racing a manual delete) is not an error.
  await prisma.saleDraft.deleteMany({ where: { id, ...draftScope(scope) } });
  return NextResponse.json({ ok: true });
}
