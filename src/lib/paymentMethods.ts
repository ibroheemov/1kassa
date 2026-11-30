/** Payment methods every store has. Naqd and Karta cannot be deleted, only reordered. */
export const BUILT_IN_PAYMENT_METHODS = ["Naqd", "Karta"] as const;

export function isBuiltInPaymentMethod(name: string) {
  return (BUILT_IN_PAYMENT_METHODS as readonly string[]).includes(name);
}

/**
 * All payment methods in display order: the saved order first (ignoring names that no longer exist),
 * then anything not mentioned yet (a newly added method goes last).
 */
export function orderPaymentMethods(custom: string[], saved: string[] | null | undefined): string[] {
  const all = [...BUILT_IN_PAYMENT_METHODS, ...custom.filter((name) => !isBuiltInPaymentMethod(name))];
  const ordered = (saved ?? []).filter((name, index, list) => all.includes(name) && list.indexOf(name) === index);
  return [...ordered, ...all.filter((name) => !ordered.includes(name))];
}
