import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { answerParts, readKnown } from "@/lib/copyParts";
import { posSnapshot } from "@/lib/posSnapshot";
import { snapshotRecords } from "@/lib/snapshotRecords";

/**
 * The till's copy for selling offline (lib/deviceCopy.ts). `?parts=` names the parts the till already has with their
 * hashes (lib/copyParts.ts), and only those that changed come back. Without it, for screens still open on the version
 * before the parts, the whole copy comes, or only the time when `?known=<hash>` is still right.
 */
export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const copy = await posSnapshot(scope);
  const params = new URL(req.url).searchParams;
  const have = params.get("parts");
  const known = readKnown(have ?? "");
  const body =
    copy && have !== null
      ? { ...answerParts(copy, known), records: await snapshotRecords(scope, copy.settings.features, known) }
      : copy && copy.hash === params.get("known")
        ? { unchanged: true, takenAt: copy.takenAt }
        : { copy };
  // It names customers, so it is kept only where the till puts it, not in the browser's cache as well.
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
