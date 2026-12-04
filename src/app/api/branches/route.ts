import { NextRequest, NextResponse } from "next/server";
import { MAIN_DRAWER_NAME } from "@/lib/drawers";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ensureMainBranch, readBranchPlace } from "@/lib/branches";

const BRANCH_SELECT = {
  id: true,
  name: true,
  address: true,
  isMain: true,
  lat: true,
  lng: true,
  radius: true,
} as const;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  await ensureMainBranch(session.storeId);
  const branches = await prisma.branch.findMany({
    where: { storeId: session.storeId },
    select: BRANCH_SELECT,
    orderBy: [{ isMain: "desc" }, { name: "asc" }],
  });
  return NextResponse.json({ branches });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Faqat administrator uchun" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "Filial nomini kiriting" }, { status: 400 });
  const place = readBranchPlace(body);
  if ("error" in place) return NextResponse.json({ error: place.error }, { status: 400 });

  const existing = await prisma.branch.findFirst({ where: { storeId: session.storeId, name } });
  if (existing) return NextResponse.json({ error: "Bu filial allaqachon mavjud" }, { status: 409 });

  const branch = await prisma.branch.create({
    data: {
      storeId: session.storeId,
      name,
      address: typeof body.address === "string" && body.address.trim() ? body.address.trim() : null,
      lat: place.lat,
      lng: place.lng,
      radius: place.radius,
      // Every branch starts with its main cash drawer.
      drawers: { create: { storeId: session.storeId, name: MAIN_DRAWER_NAME, isMain: true } },
    },
    select: BRANCH_SELECT,
  });
  return NextResponse.json({ branch }, { status: 201 });
}
