import { NextRequest, NextResponse } from "next/server";
import { getCurrentStore } from "@/lib/auth";

// The storefront used to live at /do-kon; it is now /<slug>. Old links (shared links, QR codes, keyboards already
// sent by the Telegram bot) still arrive here:
// - signed-in staff go to their own store's storefront (the admin sidebar's "Do'kon" link relies on this);
// - everyone else goes to LEGACY_STOREFRONT_SLUG, the store that owned /do-kon on this deployment;
// - with neither, "not found": never a guessed store.
export async function GET(req: NextRequest) {
  const store = await getCurrentStore();
  const slug = store?.slug ?? process.env.LEGACY_STOREFRONT_SLUG;
  if (!slug) return new NextResponse("Do'kon topilmadi", { status: 404 });

  // A relative Location: behind Railway's proxy req.url carries the container's own host (localhost:8080), so an
  // absolute URL built from it would send people there. The browser resolves this against the address it used.
  return new NextResponse(null, { status: 307, headers: { Location: `/${slug}${req.nextUrl.search}` } });
}
