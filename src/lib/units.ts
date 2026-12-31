// The units goods are counted in. A product keeps its unit as text, and imported ones can be anything.

export const UNITS = [
  { value: "dona", label: "Dona", fractions: false },
  { value: "kg", label: "Kg", fractions: true },
  { value: "tonna", label: "Tonna", fractions: true },
  { value: "litr", label: "Litr", fractions: true },
  { value: "metr", label: "Metr", fractions: true },
  { value: "m²", label: "m²", fractions: true },
  { value: "m³", label: "m³", fractions: true },
  { value: "qop", label: "Qop", fractions: false },
  { value: "quti", label: "Quti", fractions: false },
  { value: "rulon", label: "Rulon", fractions: false },
  { value: "list", label: "List", fractions: false },
  { value: "to‘plam", label: "To‘plam", fractions: false },
  { value: "xizmat", label: "Xizmat", fractions: false },
] as const;

/** Whether a part of one can be sold (2.5 kg). Units we don't know are sold whole. */
export function allowsFractions(unit: string) {
  const wanted = unit.trim().toLowerCase();
  return UNITS.some((known) => known.value === wanted && known.fractions);
}
