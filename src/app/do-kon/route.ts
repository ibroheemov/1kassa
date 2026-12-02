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

  const target = new URL(`/${slug}`, req.url);
  target.search = req.nextUrl.search; // keeps ?aksiya=1
  return NextResponse.redirect(target, 307);
}
