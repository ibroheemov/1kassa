import { NextRequest, NextResponse } from "next/server";
import { getPlatformAdmin, platformAudit } from "@/lib/platformAuth";
import { createStore, CreateStoreError } from "@/lib/createStore";

// Platform admin -> "New store".
export async function POST(req: NextRequest) {
  const admin = await getPlatformAdmin();
  if (!admin) return NextResponse.json({ error: "Kirish kerak" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as Record<string, string | undefined>;
  try {
    const result = await createStore({
      name: body.name ?? "",
      slug: body.slug?.trim() || undefined,
      ownerName: body.ownerName ?? "",
      ownerPhone: body.ownerPhone ?? "",
      ownerLogin: body.ownerLogin?.trim() || undefined,
    });
    await platformAudit(admin.id, "store-created", result.store.id, {
      name: result.store.name,
      slug: result.store.slug,
      ownerPhone: result.owner.phone,
    });
    // The first password is shown once, here, and never again.
    return NextResponse.json(
      { store: { id: result.store.id, name: result.store.name, slug: result.store.slug }, owner: result.owner, password: result.password },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof CreateStoreError) return NextResponse.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
