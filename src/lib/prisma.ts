import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const isDev = process.env.NODE_ENV !== "production";

/**
 * Dev only: after a schema change (`prisma migrate` / `prisma generate`) a running `next dev` still holds the client
 * it loaded at start, which has no delegate for the new models, so `prisma.newModel.findMany` throws
 * "Cannot read properties of undefined (reading 'findMany')". When a model is missing, drop the cached client code
 * and load the freshly generated one, so the server picks up the new schema without a restart.
 */
function loadFreshClient(): PrismaClient {
  // getBuiltinModule rather than an import: this file also lands in client bundles (through shared lib files that
  // export types and labels next to their queries), where "node:module" can't be bundled.
  const { createRequire } = process.getBuiltinModule("module") as typeof import("node:module");
  const req = createRequire(`${process.cwd()}/package.json`);
  for (const key of Object.keys(req.cache)) {
    if (key.includes("/.prisma/client/") || key.includes("/@prisma/client/")) delete req.cache[key];
  }
  const fresh = req("@prisma/client") as { PrismaClient: typeof PrismaClient };
  return new fresh.PrismaClient();
}

function withFreshModels(initial: PrismaClient): PrismaClient {
  let client = initial;
  return new Proxy({} as PrismaClient, {
    get(_target, prop) {
      let value = Reflect.get(client, prop, client);
      // Delegates are lower-camel model names; anything else ($transaction, $connect...) always exists.
      if (value === undefined && typeof prop === "string" && /^[a-z]/.test(prop)) {
        const fresh = loadFreshClient();
        if (Reflect.get(fresh, prop, fresh) !== undefined) {
          void client.$disconnect().catch(() => {});
          client = fresh;
          globalForPrisma.prisma = fresh;
          value = Reflect.get(client, prop, client);
        } else {
          void fresh.$disconnect().catch(() => {});
        }
      }
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
}

const base = globalForPrisma.prisma ?? new PrismaClient();
if (isDev) globalForPrisma.prisma = base;

export const prisma: PrismaClient = isDev ? withFreshModels(base) : base;
