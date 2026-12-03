import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function hasCurrentDelegates(client: PrismaClient | undefined): client is PrismaClient {
  if (!client) return false;
  const c = client as unknown as Record<string, unknown>;
  return (
    typeof c.inventoryAudit === "object" &&
    typeof c.supplierOrder === "object" &&
    typeof c.productRevaluation === "object"
  );
}

export const prisma = hasCurrentDelegates(globalForPrisma.prisma)
  ? globalForPrisma.prisma
  : new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
