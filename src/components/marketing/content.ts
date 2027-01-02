// Contacts and formatting shared by the landing page sections.
export const PHONE_DISPLAY = "+998 99 270 72 55";
export const PHONE_HREF = "tel:+998992707255";
export const TELEGRAM_HANDLE = "@BirKassaSupport";
export const TELEGRAM_HREF = "https://t.me/BirKassaSupport";

// Who runs the service, as shown in the footer, /privacy and /terms. There is no registered company name yet: put it
// in BUSINESS_NAME once there is one.
export const BUSINESS_NAME = "1kassa";
export const TAX_ID = "954376877";
export const BUSINESS_ADDRESS = "Namangan viloyati, Uychi tumani";

const DEMO_MESSAGE = "Assalomu alaykum! 1kassani bepul sinab ko‘rmoqchiman.";
/** Opens the support chat with the request already typed. */
export const DEMO_HREF = `${TELEGRAM_HREF}?text=${encodeURIComponent(DEMO_MESSAGE)}`;

export const NAV_LINKS = [
  { href: "#imkoniyatlar", label: "Imkoniyatlar" },
  { href: "#filiallar", label: "Filiallar" },
  { href: "#onlayn", label: "Onlayn do‘kon" },
  { href: "#narx", label: "Narx" },
] as const;

// Published prices (so‘m a month). The amounts actually invoiced are set at /platform/billing: keep them in step.
export const MONTHLY_PRICE = 299_000;
export const EXTRA_BRANCH_PRICE = 99_000;
export const TRIAL_DAYS = 7;

/** 1250000 -> "1 250 000" (fixed spacing, so server and browser render the same text). */
export function som(value: number) {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
