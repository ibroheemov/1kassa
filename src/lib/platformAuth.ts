import { createHash } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

// Platform admins (/platform) have their own session, separate from store sessions: a different cookie, signed with
// a different key, and marked "platform". A store session can never open /platform, and a platform session is never
// read as a store session.
const COOKIE = "savdo_platform";
const MAX_AGE = 60 * 60 * 12; // 12 hours: platform access should not linger
const key = createHash("sha256")
  .update(`${process.env.SESSION_SECRET ?? "dev-secret-change-me"}|savdo-platform`)
  .digest();

export async function createPlatformSession(adminId: string) {
  const token = await new SignJWT({ adminId, kind: "platform" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroyPlatformSession() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in platform admin, or null. */
export async function getPlatformAdmin() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    if (payload.kind !== "platform" || typeof payload.adminId !== "string") return null;
    return prisma.platformAdmin.findUnique({ where: { id: payload.adminId }, select: { id: true, name: true, login: true } });
  } catch {
    return null;
  }
}

/** Records what a platform admin did. */
export function platformAudit(adminId: string, action: string, storeId: string | null, detail?: Record<string, unknown>) {
  return prisma.platformAuditLog.create({
    data: { adminId, action, storeId, detail: detail ? JSON.parse(JSON.stringify(detail)) : undefined },
  });
}
