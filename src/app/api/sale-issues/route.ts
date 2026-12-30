import { NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { flaggedSales } from "@/lib/saleIssues";

// Sales made offline that need an admin's look.
export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role !== "ADMIN") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });
  return NextResponse.json(await flaggedSales(scope));
}
