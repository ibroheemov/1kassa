// Uzbek mobile numbers: +998 XX XXX XX XX (9 digits after the country code).

/** Digits after the 998 country code, at most 9. Accepts pasted "+998 90 123-45-67", "998901234567" or "901234567". */
export function uzPhoneDigits(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("998")) digits = digits.slice(3);
  return digits.slice(0, 9);
}

/** Formats typed input as "+998 90 123 45 67"; returns "" for empty input. */
export function formatUzPhone(value: string): string {
  return formatUzDigits(uzPhoneDigits(value));
}

/** Same, from the (up to 9) digits that come after +998. */
export function formatUzDigits(d: string): string {
  if (!d) return "";
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return `+998 ${parts.join(" ")}`;
}

export function isValidUzPhone(value: string): boolean {
  return uzPhoneDigits(value).length === 9;
}

/**
 * Reads what was typed into a field that already shows "+998" beside it: plain digits are the local part
 * (so "99 812…" stays as typed), while a pasted "+998…" / "998…" full number has its country code dropped.
 */
export function formatUzLocalInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const local = raw.trim().startsWith("+") || digits.length > 9 ? uzPhoneDigits(raw) : digits.slice(0, 9);
  return formatUzDigits(local);
}

/** "+998901234567" for a complete Uzbek number in any typed form, else null. How sign-in phones are stored. */
export function normalizeUzPhone(value: string): string | null {
  const digits = uzPhoneDigits(value);
  return digits.length === 9 ? `+998${digits}` : null;
}
