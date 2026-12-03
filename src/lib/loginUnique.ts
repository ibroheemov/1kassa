import { prisma } from "./prisma";

/**
 * Staff sign in at /login with their store's code and a login that names one account in the store, whether an admin/cashier user or
 * an employee, so a login must be free across both within the store. Other stores may use the same login.
 */
export async function isLoginTaken(storeId: string, login: string, exceptEmployeeId?: string) {
  const [user, employee] = await Promise.all([
    prisma.user.findUnique({ where: { storeId_login: { storeId, login } }, select: { id: true } }),
    prisma.employee.findFirst({
      where: { storeId, login, ...(exceptEmployeeId ? { id: { not: exceptEmployeeId } } : {}) },
      select: { id: true },
    }),
  ]);
  return Boolean(user || employee);
}
