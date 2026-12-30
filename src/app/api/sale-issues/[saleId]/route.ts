import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getScope } from "@/lib/scope";
import { sessionName } from "@/lib/shift";
import { settleFlags } from "@/lib/saleIssues";

const input = z.strictObject({ resolved: z.boolean() });

// "Hal qilindi" on a flagged sale, and taking it back.
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/sale-issues/[saleId]">) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  const body = input.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Ma'lumot noto'g'ri" }, { status: 400 });
  const { saleId } = await ctx.params;
  if (!(await settleFlags(scope, saleId, body.data.resolved, await sessionName(scope.session)))) {
    return NextResponse.json({ error: "Savdo topilmadi" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
