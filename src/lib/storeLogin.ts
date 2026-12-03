// The store a staff member last signed in to, remembered so /login can prefill the staff tab with it
// (a lapsed session or a logout sends everyone to /login).
export const LAST_STORE_COOKIE = "savdo_last_store";
export const LAST_STORE_MAX_AGE = 60 * 60 * 24 * 365;
