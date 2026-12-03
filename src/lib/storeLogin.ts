// The store a staff member last signed in to, remembered so /login can point them back to /<slug>/login
// (staff don't sign in at /login, and a lapsed session or a logout sends everyone there).
export const LAST_STORE_COOKIE = "savdo_last_store";
export const LAST_STORE_MAX_AGE = 60 * 60 * 24 * 365;
