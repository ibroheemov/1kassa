# Offline sales: build plan

Status, 2026-12-29: steps 1 and 2 are built. Tills can't sell offline yet: that starts with steps 3 to 5.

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

### 3. The device's copy
- `GET /api/pos/snapshot`: products with branch stock, categories, customers (id, name, phone), sellers, payment and
  receipt settings, current shift and drawer. No cost prices or photos.
- Store it in IndexedDB per store, branch and user; refresh on opening, after a sale and every few minutes.
- Search it with the existing `src/lib/productSearch.ts`, which needs no database.
- Ask the browser for persistent storage. Signing out deletes the copy, and is blocked while sales are unsent.

### 4. Selling offline
- Put the requests in `PosView`, `ProductCatalog` and `ShiftGate` behind one data layer with a server and a device version.
- Hide what is online only, and keep the open cart on the device.
- Queue and sender: one sender at a time across tabs, with growing pauses between tries.
- Export unsent sales to a file and import them as an admin, in case the domain is lost and the app has to move.
- Count a sale as sent only on a proper 1kassa answer: a parked domain can answer 200 with an advert.
- Status on the sale screen: "Oflayn", "Yuborilmagan: 3", the time of the saved prices, and "Hozir yuborish".

### 5. Opening without a connection
- Service worker: keep the `/app/kassa` page and its files; send a failed `/admin` visit there. Never cache API answers.
- Start with a short trial of Serwist (the option the bundled Next.js guide names for Turbopack) against this Next version.
- Keep the old build's files until the new set is complete, and work with the existing "Yangi versiya" banner.
- Return to `/admin` once the server is back and the cart is empty.

### 6. Admin review
- A list of issues with the sale, till, seller and shortage, a count on Sotuvlar, and an "Hal qilindi" button.
- An offline mark on the sale. Cancelling a sale resolves its issues.
- Uzbek and Russian texts.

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

Switching it off must stop new offline sales but still let queued ones be sent.

## Known limits

- Unsent sales exist only on that device. Losing it or clearing browser data loses them.
- Prices and stock are as old as the last copy.
- Card payments need the bank terminal to have its own connection.
- Product and customer names are readable by anyone who can open that device's browser profile.
- This does not protect server data. `deploy/backup.sh` keeps backups on the database's own disk; copy them elsewhere.
