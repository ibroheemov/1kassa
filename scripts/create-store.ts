// Creates a new store (until the platform admin page exists).
//
//   npx tsx scripts/create-store.ts --name "Dilshod Maishiy" --owner-name "Dilshod Karimov" --owner-phone "+998 90 123 45 67"
//
// Options:
//   --name         business name (required)
//   --owner-name   the owner's name (required)
//   --owner-phone  the owner's phone; they sign in with it at /login (required, unique across stores)
//   --slug         public address /<slug>; suggested from --name when left out
//   --owner-login  the owner's login for /<slug>/login; "admin" when left out
//   --password     the owner's first password; generated when left out
//   --yes          create without the confirmation prompt
//
// Uses DATABASE_URL (or .env). For production, open the tunnel and pass DATABASE_URL explicitly; the script prints
// the database host and asks before writing. The first password is printed once: hand it to the owner and ask them
// to change it.
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

async function main() {
  const { values } = parseArgs({
    options: {
      name: { type: "string" },
      slug: { type: "string" },
      "owner-name": { type: "string" },
      "owner-phone": { type: "string" },
      "owner-login": { type: "string" },
      password: { type: "string" },
      yes: { type: "boolean", default: false },
    },
  });
  if (!values.name || !values["owner-name"] || !values["owner-phone"]) {
    console.error('Usage: npx tsx scripts/create-store.ts --name "..." --owner-name "..." --owner-phone "+998 ..." [--slug ...]');
    process.exit(2);
  }

  const { createStore, CreateStoreError } = await import("../src/lib/createStore");
  const { suggestSlug } = await import("../src/lib/storeSlug");
  const { prisma } = await import("../src/lib/prisma");

  const host = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? "").host;
    } catch {
      return "(unknown)";
    }
  })();
  const slug = values.slug ?? suggestSlug(values.name);
  console.log(`Database: ${host}`);
  console.log(`Store:    ${values.name}  ->  /${slug}`);
  console.log(`Owner:    ${values["owner-name"]}, ${values["owner-phone"]}, login "${values["owner-login"] ?? "admin"}"`);

  if (!values.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question("Create it? [y/N] ");
    rl.close();
    if (answer.trim().toLowerCase() !== "y") {
      console.log("Nothing created.");
      await prisma.$disconnect();
      return;
    }
  }

  try {
    const result = await createStore({
      name: values.name,
      slug,
      ownerName: values["owner-name"],
      ownerPhone: values["owner-phone"],
      ownerLogin: values["owner-login"],
      ownerPassword: values.password,
    });
    console.log(`\nCreated "${result.store.name}" (${result.store.id})`);
    console.log(`  Storefront:   /${result.store.slug}`);
    console.log(`  Owner signs in at /login with ${result.owner.phone}`);
    console.log(`  or at /${result.store.slug}/login with login "${result.owner.login}"`);
    if (!values.password) console.log(`  First password (shown once): ${result.password}`);
  } catch (error) {
    if (error instanceof CreateStoreError) {
      console.error(`Not created: ${error.message}`);
      process.exitCode = 1;
    } else {
      throw error;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
