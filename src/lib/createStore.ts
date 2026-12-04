import bcrypt from "bcryptjs";
import { randomInt } from "crypto";
import { prisma } from "./prisma";
import { MAIN_BRANCH_NAME } from "./branches";
import { MAIN_DRAWER_NAME } from "./drawers";
import { normalizeUzPhone } from "./phone";
import { slugProblem, SLUG_PROBLEM_TEXT, suggestSlug } from "./storeSlug";
import { getBillingSettings } from "./billing";

export type NewStore = {
  /** Business name, shown on the storefront, receipts and the bot. */
  name: string;
  /** Public address /<slug>; suggested from the name when left out. */
  slug?: string;
  ownerName: string;
  /** The owner signs in at /login with this phone. */
  ownerPhone: string;
  /** Generated when left out; either way it is returned once and never stored in plain text. */
  ownerPassword?: string;
  /** The owner's staff-tab login at /login; "admin" when left out. */
  ownerLogin?: string;
  /** Free days before the first invoice; the platform's billing setting when left out. */
  trialDays?: number;
};

export class CreateStoreError extends Error {}

/** A first password that is easy to read out over the phone: 4 letters + 4 digits, no look-alike characters. */
export function generatePassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz";
  const pick = (chars: string, n: number) => Array.from({ length: n }, () => chars[randomInt(chars.length)]).join("");
  return pick(letters, 4) + pick("23456789", 4);
}

/**
 * Creates a store ready to use, in one transaction: the store with its slug, its main branch, and its owner as the
 * first administrator, and its trial subscription. Every other setting starts from the schema defaults (so'm, mixed payment on, order
 * notifications on, no Telegram bot). Throws CreateStoreError with a message for the person creating the store.
 */
export async function createStore(input: NewStore) {
  const name = input.name.trim();
  if (!name) throw new CreateStoreError("Do'kon nomini kiriting");
  const ownerName = input.ownerName.trim();
  if (!ownerName) throw new CreateStoreError("Egasining ismini kiriting");

  const slug = (input.slug ?? suggestSlug(name)).trim();
  const problem = slugProblem(slug);
  if (problem) throw new CreateStoreError(`Manzil "${slug}": ${SLUG_PROBLEM_TEXT[problem]}`);

  const phone = normalizeUzPhone(input.ownerPhone);
  if (!phone) throw new CreateStoreError("Egasining to'liq telefon raqamini kiriting (+998 XX XXX XX XX)");

  const ownerLogin = (input.ownerLogin ?? "admin").trim();
  if (!ownerLogin) throw new CreateStoreError("Login bo'sh bo'lmasin");

  const password = input.ownerPassword ?? generatePassword();
  if (password.length < 6) throw new CreateStoreError("Parol kamida 6 belgidan iborat bo'lsin");
  const passwordHash = await bcrypt.hash(password, 10);

  const trialDays = input.trialDays ?? (await getBillingSettings()).trialDays;
  if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) throw new CreateStoreError("Sinov muddati 0–365 kun bo'lsin");

  const [slugTaken, phoneTaken] = await Promise.all([
    prisma.store.findUnique({ where: { slug }, select: { id: true } }),
    prisma.user.findUnique({ where: { phone }, select: { id: true } }),
  ]);
  if (slugTaken) throw new CreateStoreError(`"${slug}" manzili band`);
  if (phoneTaken) throw new CreateStoreError("Bu telefon raqam boshqa hisobga biriktirilgan");

  const { store, branch, owner, subscription } = await prisma.$transaction(async (tx) => {
    const store = await tx.store.create({ data: { name, slug } });
    const branch = await tx.branch.create({
      data: {
        storeId: store.id,
        name: MAIN_BRANCH_NAME,
        isMain: true,
        drawers: { create: { storeId: store.id, name: MAIN_DRAWER_NAME, isMain: true } },
      },
    });
    const owner = await tx.user.create({
      data: { storeId: store.id, name: ownerName, login: ownerLogin, phone, password: passwordHash, role: "ADMIN" },
    });
    // The trial: paid until trialDays from now; the first invoice is issued shortly before that.
    const subscription = await tx.subscription.create({
      data: { storeId: store.id, paidUntil: new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000) },
    });
    return { store, branch, owner, subscription };
  });

  return { store, branch, owner: { id: owner.id, name: owner.name, login: owner.login, phone }, password, paidUntil: subscription.paidUntil };
}
