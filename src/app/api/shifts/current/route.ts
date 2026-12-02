import { NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { currentShift } from "@/lib/shiftView";

export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  return NextResponse.json(await currentShift(scope));
}
