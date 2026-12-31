# Offline sales: build plan

Status, 2026-12-30: all six steps are built. What is left is the trial on real devices in one store (see Release).
The `offlineSales` feature is on by default for every store since 2026-12-31 (decided before the trial was done).
What comes after this, the rest of the app offline, is planned in `docs/offline-app-plan.md`.

## Goal

A seller whose device was set up and signed in beforehand can keep making cash and card sales when the internet or
the 1kassa server is down. The sales reach the server by themselves afterwards, each exactly once.

**Agreed:** an installable web app (PWA), cash and card only, oversold items accepted and flagged for the admin.

| Offline | Online only |
|---|---|
| Open the sale screen, also after a restart | Signing in, setting up a new device |
| Search and scan products from the last saved copy | Nasiya, qarz, custom methods (Click, Payme...) |
| Cash, card, or cash + card; discounts and price changes | Delivery, new customers, shared drafts |
| Pick an existing customer | Opening or closing a shift, cash transfers |
| Print the receipt | Cancelling a sale, reports, all other pages |

## How it works

1. While online, the device saves a copy of what the sale screen needs.
2. When the server can't be reached, the service worker opens an offline sale screen from the device.
3. A finished sale is written to a queue on the device **before** the screen says it is saved.
4. When the server answers again, the queue is sent, oldest first.

"Offline" means the server did not answer in time, the connection failed, or it returned 502, 503 or 504. The
browser's own online signal is only a hint. A refusal such as 400 is a real answer and is never treated as offline.

## Design decisions

**One id per sale.** The till creates the sale's id when checkout starts, and it becomes `Sale.id`. A repeat of the
same id returns the sale already saved. This also covers a request that timed out after the server had saved it. Ids
are lower case, so the printed receipt number still finds the sale (`salesList.ts` searches the end of the id).

**A separate offline page, `/app/kassa`.** It is a public page with no store data in its HTML; it reads the device's
copy and shows the same `PosView`. Caching `/admin` itself would keep one person's signed-in page on the device.
`app` is already a reserved store slug.

**Stock.** The till still stops at the last stock it knows, less its own unsent sales. Overselling therefore comes
from other tills or stale counts. The server accepts such a sale, lets stock go below zero and records the shortage.

**Real sale time.** `createdAt` on the sale and its cash-book rows is when it was sold, so it lands on the right day.
Reports for a past day can change after a late sync. The server refuses future times and very old ones (30 days).

**Shift and drawer.** Each queued sale keeps the shift and drawer it was made in. If the shift has been closed since,
the sale is still accepted into that drawer and flagged, because the closing count did not include it. A till with
unsent sales cannot close its shift.

**Who can send.** The queue belongs to a store, branch and user. It is sent when that user, or an admin of the same
store, is signed in. The server checks the branch, drawer, shift and seller again.

**Nothing is dropped silently.** A sale the server refuses stays on the device under "E'tibor kerak" with the reason.
An expired sign-in or a read-only subscription pauses the queue and says why.

## Steps

### 1. Safe retries on the server (built)
- Take an optional sale id in `POST /api/sales`; return the existing sale on a repeat, 409 if it belongs to another store.
- Send the id from `PosView.tsx`.

This is useful alone: today a retry after a lost answer can record a sale twice.

### 2. Accept late sales (built: `src/lib/lateSale.ts`, checked by `scripts/check-late-sales.ts`)
- Migration: `Sale.syncedAt` (set only on offline sales) and a `SaleIssue` table (sale, product, kind, short quantity, resolved by and when).
- `POST /api/sales/offline`: one sale per request, cash and card only, using the rules above. It skips `syncUsdPrices`,
  since the price was fixed at the till. Allow it for employees in `src/proxy.ts`.
- Issue kinds: `OVERSOLD`, `SHIFT` (the drawer was counted without this sale, or no shift was open), `DRAWER_CLOSED`
  (the drawer was switched off since; the cash went to the main one), `STOCK_COUNTED` (stock was counted after the
  sale but before it arrived, so the quantity may have been taken off twice). Only a finished inventarizatsiya is
  noticed, not a stock number edited by hand or by import.
- Ordinary checkout keeps refusing what is not in stock.

### 3. The device's copy (built: `src/lib/deviceCopy.ts`, checked by `scripts/check-device-copy.ts`)
- `GET /api/pos/snapshot`: products with branch stock, categories, customers (id, name, phone), sellers, payment and
  receipt settings, current shift and drawer. No cost prices or photos.
- Kept in IndexedDB, one per browser: the last person and branch that worked there. Refreshed on opening, when the
  shift changes, about 20 seconds after a sale and every 5 minutes.
- Only for stores with the `offlineSales` feature, which is on by default and hidden from Sozlamalar. To switch one
  store off, save `offlineSales: false` in its `features` in the database.
- Search it with the existing `src/lib/productSearch.ts`, which needs no database.
- Ask the browser for persistent storage. Signing in or out deletes the copy.

### 4. Selling offline (built: `src/lib/till.ts`, checked by `scripts/check-offline-queue.ts`)
- `till.ts` holds the connection, the queue and the sender; `tillData.ts` finds products on the server or in the copy;
  `tillCart.ts` keeps the open cart on the device while the server is away.
- A search waits 6 seconds for the server and a sale 12, then the till goes offline. A sale whose answer was lost is
  queued under the same id, so it counts once even if the server had saved it.
- One tab sends at a time (Web Locks), oldest first, with pauses growing from 5 to 60 seconds. A sale the server fails
  on goes behind the others. `lateAnswer.ts` decides what an answer means: only a clear yes about that very sale
  takes it off the device, so a parked domain's page never does.
- After sending, the cart's draft on the server is deleted, or another till could sell the same cart again.
- What needs the server is hidden while offline. Closing the shift and signing out wait for unsent sales, except
  refused ones, or when sending itself waits for a sign-in or a payment.
- Unsent sales can be saved to a file from the list, and an admin can send that file in Sozlamalar > Ma'lumotlar.
- The page is refreshed only once the server has answered: with no server, Next's refresh reloads the whole page.

### 5. Opening without a connection (built: `public/sw.js`, `src/components/pos/OfflineTill.tsx`)
- The service worker keeps the page `/app/kassa` and every file it names, about 2 MB, and opens it when `/admin`,
  `/login` or `/` doesn't come within 10 seconds, fails, or answers 5xx. Answers of the server are never kept.
- `/api/version` is asked alongside each page, so a parked domain's or a café's page is not taken for the app.
- Written by hand instead of with Serwist: it is one page and one rule, and needs no build step.
- The app's version is in the worker's address, so each release brings its own files. The old set serves until the new
  one is complete, and stays one release longer for windows still open on it.
- `lib/offlineApp.ts` registers it where the store sells offline, and removes it once that is switched off. Not in `next dev`.
- `/app/kassa` goes back to `/admin` by itself once the server answers and the cart is empty, at most every 2 minutes in
  case `/admin` keeps failing. It must never call `router.refresh()`: a refresh that fails reloads the page, over and over.
- The feature stays hidden from Sozlamalar until it has been tried in one store on real devices (see Release).

### 6. Admin review (built: `src/lib/saleIssues.ts`, `FlaggedSales.tsx`, checked by `scripts/check-sale-issues.ts`)
- A strip on Sotuvlar counts the flagged sales of the branch being looked at, whatever period is picked, and opens the
  list: sale, till, seller, what went wrong and what to do about it. Nothing is shown when there are none.
- "Hal qilindi" settles a sale with all its flags and keeps who did it and when; it can be taken back while the list is
  open. It only removes the flag: stock and money are put right in Inventarizatsiya and Kassa.
- For admins only, or a seller could clear the flags on their own sales.
- Sales made offline carry an "Oflayn" mark in the list, and their details say when they reached the server.
- Cancelling a sale settles its flags for good.

## Checks before release

- The same sale sent twice, and at the same moment: one sale, one stock change, one set of cash-book rows.
- The server stopped before, during and just after saving.
- Two offline tills selling the last item: both saved, stock at -1, one issue.
- Restart the device offline with unsent sales; open two tabs; install an update with unsent sales.
- Shift closed, employee switched off, product deleted, sign-in expired, or subscription read-only before sending.
- Another store's or branch's ids are refused (`check-store-isolation.ts`, `check-branch-isolation.ts`).
- Real devices: Chrome on Windows with the receipt printer, Android, and iPhone.

There is no test runner today. Add Node's built-in one for the sale rules and the queue, and run it in CI.

## Release

1. Ship step 1 to everyone.
2. Ship the rest behind a store setting that is off by default, and switch it on for one store and one till.
3. Watch it for a week, including a planned disconnect, then offer it to other stores.

Changed on 2026-12-31: on by default for every store, without waiting for the week. The test on real devices is still to do.

Switching it off must stop new offline sales but still let queued ones be sent.

## Known limits

- Unsent sales exist only on that device. Losing it or clearing browser data loses them.
- Prices and stock are as old as the last copy.
- Card payments need the bank terminal to have its own connection.
- Product and customer names are readable by anyone who can open that device's browser profile.
- This does not protect server data. `deploy/backup.sh` keeps backups on the database's own disk; copy them elsewhere.
