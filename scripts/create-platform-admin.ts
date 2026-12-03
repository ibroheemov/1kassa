// Creates a platform admin: someone who signs in at /platform to create, suspend and support stores.
//
//   npx tsx scripts/create-platform-admin.ts --login shohjahon --name "Shohjahon"
//
// Options:
//   --login      sign-in name (required, unique)
//   --name       shown in the platform header and the audit log (required)
//   --password   generated when left out
//   --reset-2fa  for an existing login: issue a new 2-step secret (and a new password if --password is given)
//   --yes        skip the confirmation prompt
//
// Prints the password once and a QR code for the authenticator app (Google Authenticator, Microsoft Authenticator...).
// Uses DATABASE_URL (or .env); for production, open the tunnel and pass DATABASE_URL explicitly.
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
      login: { type: "string" },
      name: { type: "string" },
      password: { type: "string" },
      "reset-2fa": { type: "boolean", default: false },
      yes: { type: "boolean", default: false },
    },
  });
  const login = values.login?.trim();
  if (!login || (!values.name && !values["reset-2fa"])) {
    console.error('Usage: npx tsx scripts/create-platform-admin.ts --login <login> --name "<name>" [--password ...] [--reset-2fa]');
    process.exit(2);
  }

  const bcrypt = (await import("bcryptjs")).default;
  const QRCode = await import("qrcode");
  const { prisma } = await import("../src/lib/prisma");
  const { newTotpSecret, totpUri } = await import("../src/lib/totp");
  const { generatePassword } = await import("../src/lib/createStore");

  const host = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? "").host;
    } catch {
      return "(unknown)";
    }
  })();
  const existing = await prisma.platformAdmin.findUnique({ where: { login } });
  if (existing && !values["reset-2fa"]) {
    console.error(`"${login}" already exists. Use --reset-2fa to give it a new 2-step secret.`);
    await prisma.$disconnect();
    process.exit(1);
  }
  if (!existing && values["reset-2fa"]) {
    console.error(`No platform admin "${login}".`);
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log(`Database: ${host}`);
  console.log(existing ? `Reset 2-step secret for "${login}"` : `Create platform admin "${login}" (${values.name})`);
  if (!values.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question("Continue? [y/N] ");
    rl.close();
    if (answer.trim().toLowerCase() !== "y") {
      console.log("Nothing changed.");
      await prisma.$disconnect();
      return;
    }
  }

  const totpSecret = newTotpSecret();
  const password = values.password ?? (existing ? null : generatePassword());
  if (existing) {
    await prisma.platformAdmin.update({
      where: { id: existing.id },
      data: { totpSecret, ...(password ? { password: await bcrypt.hash(password, 10) } : {}) },
    });
  } else {
    await prisma.platformAdmin.create({
      data: { login, name: values.name!, password: await bcrypt.hash(password!, 10), totpSecret },
    });
  }

  const uri = totpUri(totpSecret, login);
  console.log(`\nScan this with your authenticator app:\n`);
  console.log(await QRCode.toString(uri, { type: "terminal", small: true }));
  console.log(`Or enter this key by hand: ${totpSecret}`);
  if (password) console.log(`Password (shown once): ${password}`);
  console.log(`Sign in at /platform/login with "${login}", the password and the app's 6-digit code.`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
