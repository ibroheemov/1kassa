"use client";

import { createContext, useContext } from "react";

/**
 * Whether the store is read-only because its subscription ran out (sales and changes are refused by the server), and
 * whether the signed-in user is the owner who can pay. Provided by the /admin shell so pages such as the Kassa can say
 * so up front instead of failing on save.
 */
export type BillingLock = { readOnly: boolean; isOwner: boolean };

const BillingLockContext = createContext<BillingLock>({ readOnly: false, isOwner: false });

export const BillingLockProvider = BillingLockContext.Provider;

export function useBillingLock() {
  return useContext(BillingLockContext);
}

/** Opens the subscription modal (the sidebar's "Obuna" card listens for it), e.g. from the banner or the Kassa. */
export const OPEN_SUBSCRIPTION_EVENT = "rf-open-subscription";

export function openSubscription() {
  window.dispatchEvent(new Event(OPEN_SUBSCRIPTION_EVENT));
}
