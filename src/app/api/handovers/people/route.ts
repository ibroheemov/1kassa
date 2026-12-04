import { NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { storePeople } from "@/lib/cashHandover";

// The staff a cash removal can name as giver or receiver, and who is asking (the giver defaults to them).
export async function GET() {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const people = await storePeople(scope.session.storeId);
  return NextResponse.json({ people, meId: scope.session.userId });
}
