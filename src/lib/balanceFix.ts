// Ledger entries tagged with this category correct the Naqd or Karta balance to what is really there (the owner sets
// the amount; see /api/ledger/balance). They move the balance only: never income, expense or profit.
// Its own module (no server imports) so the Kirim/Chiqim page can use it too.
export const BALANCE_FIX_CATEGORY = "Qoldiq tuzatish";
