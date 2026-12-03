import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

const SESSION_COOKIE = "savdo_session";
const secret = new TextEncoder().encode(
  process.env.SESSION_SECRET ?? "dev-secret-change-me"
);

export type SessionPayload = {
  userId: string;
  storeId: string;
  role: "ADMIN" | "CASHIER" | "EMPLOYEE";
  /** Set only for EMPLOYEE sessions; userId then holds the employee id too. */
  employeeId?: string;
};

export async function createSession(payload: SessionPayload) {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret);

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function destroySession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  let session: SessionPayload;
  try {
    const { payload } = await jwtVerify(token, secret);
    session = payload as unknown as SessionPayload;
  } catch {
    return null;
  }
  // A store the platform admin suspended (or deleted) ends every session at once: pages go to /login, APIs get 401.
  const active = await prisma.store.findUnique({ where: { id: session.storeId }, select: { suspendedAt: true } });
  if (!active || active.suspendedAt) return null;
  return session;
}

export async function requireSession(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new Error("UNAUTHENTICATED");
  }
  return session;
}

export async function getCurrentStore() {
  const session = await getSession();
  if (!session) return null;
  return prisma.store.findUnique({ where: { id: session.storeId } });
}
