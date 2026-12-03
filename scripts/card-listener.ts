// Card listener: reads @CardXabarBot notifications from a Telegram account and records incoming transfers to the
// card pool, which pays the matching subscription invoices (src/lib/cardPayments.ts).
//
//   npx tsx scripts/card-listener.ts
//
// Runs as its own Railway service (same repo, start command above). Needs:
//   TELEGRAM_API_ID, TELEGRAM_API_HASH   from https://my.telegram.org
//   TELEGRAM_SESSION                     from scripts/card-listener-login.ts (one per environment)
//   DATABASE_URL                         the environment's database
//
// Two ways in, both idempotent (one record per Telegram message):
// - each new message from @CardXabarBot as it arrives;
// - every POLL_MS, the bot's latest messages after the last one handled (catches anything missed while the
//   connection was down, and everything since the last run on start).
// It only reads the @CardXabarBot chat. It never sends messages and never logs the session key.
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions";
import { NewMessage, type NewMessageEvent } from "telegram/events";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment (Railway).
}

const POLL_MS = 60 * 1000;
const BOT_USERNAME = "CardXabarBot";

function env(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`${name} is not set. See the header of scripts/card-listener.ts.`);
    process.exit(2);
  }
  return value;
}

async function main() {
  const apiId = Number(env("TELEGRAM_API_ID"));
  const apiHash = env("TELEGRAM_API_HASH");
  const session = env("TELEGRAM_SESSION");

  const { handleCardXabarMessage, listenerHeartbeat, listenerResumePoint, listenerStarted } = await import("../src/lib/cardListener");
  const { prisma } = await import("../src/lib/prisma");

  const client = new TelegramClient(new StringSession(session), apiId, apiHash, { connectionRetries: Infinity, autoReconnect: true });
  client.setLogLevel("error" as never);
  await client.connect();
  if (!(await client.checkAuthorization())) {
    console.error("The Telegram session is not signed in (revoked or expired). Run scripts/card-listener-login.ts again.");
    process.exit(3);
  }
  const bot = await client.getInputEntity(BOT_USERNAME);
  // Compared as a plain string: GramJS's own chat filter (NewMessage({ chats })) re-resolves entities inside its update
  // loop and crashed the process there, so the listener receives every new message and keeps only the bot's.
  const botId = (await client.getPeerId(bot, false)).toString();
  await listenerStarted();
  const resume = await listenerResumePoint();
  const notBefore = resume.notBefore;
  let afterId = resume.afterId;
  console.log(`card listener: connected, resuming after message ${afterId || "(first start)"}`);

  // One at a time, so the live handler and the poll never race on the same message.
  let queue = Promise.resolve();
  const handle = (message: Api.Message) =>
    (queue = queue.then(async () => {
      if (message.out || message.id <= afterId) return;
      if (message.chatId?.toString() !== botId) return;
      const date = new Date(message.date * 1000);
      if (date < notBefore) return;
      try {
        const result = await handleCardXabarMessage({ id: message.id, text: message.message ?? "", date });
        if (result.outcome !== "not-a-credit") console.log(`card listener: message ${message.id}: ${result.outcome}`);
        afterId = message.id;
        await listenerHeartbeat({ lastMessageId: message.id, lastMessageAt: date, lastError: null });
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error);
        console.error(`card listener: message ${message.id} failed: ${text}`);
        await listenerHeartbeat({ lastError: `${message.id}: ${text}`.slice(0, 500) }).catch(() => {});
      }
    }));

  async function poll() {
    try {
      const messages = await client.getMessages(bot, { limit: 50, minId: afterId });
      for (const message of [...messages].reverse()) await handle(message);
      await queue;
      await listenerHeartbeat();
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      console.error(`card listener: poll failed: ${text}`);
      await listenerHeartbeat({ lastError: `poll: ${text}`.slice(0, 500) }).catch(() => {});
    }
  }

  client.addEventHandler((event: NewMessageEvent) => {
    try {
      void handle(event.message);
    } catch (error) {
      console.error(`card listener: update skipped: ${error instanceof Error ? error.message : error}`);
    }
  }, new NewMessage({}));
  // A failure inside one update must never stop the listener; the minute poll picks up anything missed.
  process.on("unhandledRejection", (error) => {
    console.error(`card listener: unhandled: ${error instanceof Error ? error.message : error}`);
  });
  await poll();
  const timer = setInterval(poll, POLL_MS);

  const stop = async () => {
    clearInterval(timer);
    await queue.catch(() => {});
    await client.disconnect().catch(() => {});
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
