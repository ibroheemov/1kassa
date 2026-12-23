import { NextResponse } from "next/server";
import { appVersion } from "@/lib/appVersion";

export const dynamic = "force-dynamic";

// Which build is live, so that an open app can tell it is behind (components/refine/UpdateBanner).
export function GET() {
  return NextResponse.json({ version: appVersion() }, { headers: { "Cache-Control": "no-store" } });
}
