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
  // The token lasts 30 days, so the account is looked up on every request: switching off or removing a person, or
  // the platform admin suspending (or deleting) the store, ends the session at once (pages go to /login, APIs get 401).
  return (await accountAllowed(session)) ? session : null;
}

async function accountAllowed({ role, userId, employeeId, storeId }: SessionPayload) {
  const store = { suspendedAt: null };
  if (role === "EMPLOYEE") {
    if (!employeeId) return false;
    return Boolean(await prisma.employee.findFirst({ where: { id: employeeId, storeId, active: true, store }, select: { id: true } }));
  }
  if (!userId) return false;
  return Boolean(await prisma.user.findFirst({ where: { id: userId, storeId, store }, select: { id: true } }));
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
