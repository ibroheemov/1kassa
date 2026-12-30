import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { posSnapshot } from "@/lib/posSnapshot";

/**
 * The till's copy for selling offline (lib/deviceCopy.ts). `?known=<hash>` is the copy the till already has: when
 * nothing changed, only the time comes back.
 */
export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const copy = await posSnapshot(scope);
  const known = new URL(req.url).searchParams.get("known");
  const body = copy && copy.hash === known ? { unchanged: true, takenAt: copy.takenAt } : { copy };
  // It names customers, so it is kept only where the till puts it, not in the browser's cache as well.
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
