// Signs in to the Telegram account that receives @CardXabarBot notifications and prints a session key for the card
// listener (scripts/card-listener.ts). Run it yourself, in your own terminal:
//
//   npx tsx scripts/card-listener-login.ts
//
// It asks for the api_id and api_hash from https://my.telegram.org ("API development tools"), your phone number, the
// code Telegram sends you, and your 2-step password if you have one. Nothing is saved to disk; the session key is
// printed once.
//
// The session key is a full sign-in to your account: anyone holding it can read and send messages as you. Put it only
// into Railway's variables (TELEGRAM_SESSION) for the card-listener service. Never paste it into a chat, a file or git.
// Sign in once per environment (staging, production): two places using one key at the same time get it revoked.
// To cut the listener off at any time: Telegram -> Settings -> Devices -> end its session.
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";

async function main() {
  const rl = createInterface({ input, output });
  const ask = (q: string) => rl.question(q);

  const apiId = Number(process.env.TELEGRAM_API_ID || (await ask("api_id (my.telegram.org): ")));
  const apiHash = (process.env.TELEGRAM_API_HASH || (await ask("api_hash: "))).trim();
  if (!Number.isInteger(apiId) || !apiHash) throw new Error("api_id and api_hash are required");
  const label = (await ask("Which environment is this key for? [production/staging]: ")).trim() || "production";

  const client = new TelegramClient(new StringSession(""), apiId, apiHash, {
    connectionRetries: 3,
    deviceModel: `Savdo card listener (${label})`,
    appVersion: "1.0",
  });
  client.setLogLevel("error" as never);

  await client.start({
    phoneNumber: () => ask("Phone number (+998...): "),
    phoneCode: () => ask("Code Telegram sent you: "),
    password: () => ask("2-step password (leave empty if none): "),
    onError: (error) => console.error(error.message),
  });

  const me = await client.getMe();
  const bot = await client.getEntity("CardXabarBot").catch(() => null);
  rl.close();

  console.log(`\nSigned in as ${"firstName" in me ? me.firstName : "your account"}.`);
  console.log(bot ? "@CardXabarBot found in this account." : "Warning: @CardXabarBot was not found in this account's chats.");
  console.log(`\nTELEGRAM_SESSION for ${label} (shown once; put it only into Railway's variables):\n`);
  console.log(client.session.save());
  console.log("\nAlso set TELEGRAM_API_ID and TELEGRAM_API_HASH on the same service.");
  await client.disconnect();
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
