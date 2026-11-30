import { prisma } from "./prisma";

// Product photos are stored as data URLs in the database, which can be megabytes each. Lists must never carry
// those bytes: they load the rows with `omit: productImageOmit` and then swap in small, cacheable URLs here.
export const productImageOmit = { imageUrl: true, images: true } as const;

type ImageFields = { imageUrl: string | null; images: string[] | null };

function imageUrl(id: string, updatedAt: Date, index?: number) {
  const version = updatedAt.getTime();
  return `/api/products/${id}/image?${index === undefined ? "" : `i=${index}&`}v=${version}`;
}

/** Adds `imageUrl` / `images` back as URLs to `/api/products/[id]/image` (one cheap query for "has photos?"). */
export async function withImageUrls<T extends { id: string; updatedAt: Date }>(
  products: T[]
): Promise<(T & ImageFields)[]> {
  if (products.length === 0) return [];
  const ids = products.map((p) => p.id);
  const rows = await prisma.$queryRaw<{ id: string; has: boolean; n: number }[]>`
    SELECT id,
           ("imageUrl" IS NOT NULL) AS has,
           COALESCE(CASE WHEN jsonb_typeof(images) = 'array' THEN jsonb_array_length(images) ELSE 0 END, 0)::int AS n
    FROM "Product" WHERE id = ANY(${ids})`;
  const info = new Map(rows.map((r) => [r.id, r]));
  return products.map((p) => {
    const row = info.get(p.id);
    const count = row?.n ?? 0;
    if (count > 0) {
      const urls = Array.from({ length: count }, (_, i) => imageUrl(p.id, p.updatedAt, i));
      return { ...p, imageUrl: urls[0], images: urls };
    }
    return { ...p, imageUrl: row?.has ? imageUrl(p.id, p.updatedAt, 0) : null, images: null };
  });
}

/** For pages that never show photos: keeps the type but drops the bytes. */
export function withoutImages<T>(products: T[]): (T & ImageFields)[] {
  return products.map((p) => ({ ...p, imageUrl: null, images: null }));
}

const OWN_URL = /^\/api\/products\/[^/]+\/image\?(?:i=(\d+)&)?v=\d+$/;

/**
 * Edit forms get photo URLs (see withImageUrls) and send them back when a photo is kept. Turn those back into
 * the stored data; anything else (a newly picked, resized photo) passes through. URLs that match nothing are dropped.
 */
export function resolveSubmittedImages(
  submitted: string[],
  existing: { imageUrl: string | null; images: unknown } | null
): string[] {
  const stored = Array.isArray(existing?.images)
    ? (existing.images as unknown[]).filter((u): u is string => typeof u === "string")
    : existing?.imageUrl
      ? [existing.imageUrl]
      : [];
  const out: string[] = [];
  for (const item of submitted) {
    const own = OWN_URL.exec(item);
    if (!own) {
      out.push(item);
      continue;
    }
    const kept = stored[Number(own[1] ?? 0)];
    if (kept) out.push(kept);
  }
  return out;
}
