// Uzbek Latin apostrophes.
// Sora and DM Sans have no ʻ (U+02BB) or ʼ (U+02BC), so a script typed with those, or with a plain ' or `,
// would fall back to another font mid-word. The app writes o‘ g‘ with U+2018, and the tutuq belgisi with
// U+2019 (ma’lumot). uz() converts any of the variants to those two, so every on-screen string matches the app.

const MODIFIERS = /[ʻʼ'`´‘’]/g;

export const uz = (text: string): string =>
  text.replace(MODIFIERS, (_m, offset: number, whole: string) => {
    const prev = whole[offset - 1] ?? "";
    return /[oOgG]/.test(prev) ? "‘" : "’";
  });

// Every letter Uzbek (Latin + Cyrillic) and Russian use beyond basic ASCII, for BrandTest and font checks.
export const UZ_LATIN_SPECIALS = "O‘o‘ G‘g‘ Sh sh Ch ch Ng ng ’";
export const UZ_CYRILLIC_SPECIALS = "Ўў Ққ Ғғ Ҳҳ Ёё Ъъ Ээ Юю Яя Цц";
export const RU_SPECIALS = "Ыы Щщ Ьь Ъъ Ёё Ээ Юю Яя №";
