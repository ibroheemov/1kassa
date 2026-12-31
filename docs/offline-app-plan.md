# The rest of the app offline: plan

Status, 2026-12-30: stage 1 is built; the rest is a plan. It builds on
`docs/offline-sales-plan.md` (cash and card sales offline), which is live and being tried in one store, Anjon texnika.

## Goal

When the internet or the 1kassa server is down, a shop can still look things up on every device, sell for cash and card
on every till, and do the rest of its daily work on one chosen computer. What was done is sent by itself afterwards,
each thing exactly once.

**Agreed:**
- One **main device per branch** ("Asosiy qurilma") may do more than sell while offline.
- **Cash and card sales work on every till**, as they do now.
- Every till may also open its own shift. Everything else on other devices is read only while they are offline.

| While offline | Main device | Other devices | Stage |
|---|---|---|---|
| See products, stock, customers, debts, nasiya, sales, cash book | Yes | Yes | 1 |
| Cash and card sales | Yes | Yes | Built |
| New customers | Yes | No | 2 |
| Nasiya and Qarzga sales | Yes | No | 2 |
| Taking nasiya and debt payments | Yes | No | 2 |
| Income and expenses | Yes | No | 2 |
| Opening a shift | Yes | Yes | 2 |
| Closing a shift | Yes | No | 2 |
| Goods received, returns, price edits | Yes | No | 3 |
| Stock counts, transfers, write-offs, staff, pay, settings, reports | No | No | Online only |
| Signing in, online orders, Telegram, subscription | No | No | Need the internet |

## What one main device solves, and what it doesn't

When the **server** is down, everyone is offline and only one device per branch changes anything beyond selling.

When only the **shop's internet** is down, the server still works for others. While the main device works offline:
- the owner at home, or a phone on mobile data, can change the same product or take the same debt payment;
- the other branches can do the same, and **nasiya contracts and customers are shared by the whole store**. Two
  branches' main devices can both take a payment on one contract.

The server can't tell that a silent device is busy, so it does not lock anyone out. Every change is checked again when it
arrives, by the rules below.

## The main rule

**What already happened is accepted and flagged. What is only a wish can be refused.**

Goods that left the shop and money that was taken are facts: refusing them would leave the books wrong. A price edit is a
wish: if someone changed that price since, the newer one stays and the edit goes back to the person.

A change is refused only when it can't be recorded at all: another store's data, a sum that doesn't add up, a date in
the future or older than 30 days. A refused change stays on the device with its reason, as unsent sales do.

## Rules for each kind of change (stage 2)

Every change carries its own id, when it was made, who made it, the branch, drawer and shift. The person's usual rights
apply: an employee can sell on nasiya but not take debt payments, as today.

### New customer
- The id is made on the device, so a sale made a minute later can already point at it.
- **The same phone already exists on the server:** both are kept and flagged "Takror mijoz". They are never joined by
  themselves: a family may share a phone. There is no way to join two customers today; it is worth building with this.

### Nasiya (contract) and Qarzga (Qarz daftari)
- The device works the price and the schedule out with the same code as the server (`installment.ts`,
  `installmentPlan.ts`). The copy must gain each product's markups for this.
- The customer agreed to those figures, so **the server keeps the agreed prices, markup and dates** and does not work
  them out again. It checks that they add up. Dates are checked against the day of the sale, not the day it arrived.
- Before saving, the seller sees what the customer owes, late payments, and how old that information is.
- **Limits:** a largest sum for one offline nasiya and for a customer's whole debt, set by the admin. Above it, the sale
  waits for the connection. With no limit set, nasiya offline is off.
- **Always listed for the admin** to look at, with what the customer owed on the device and what they really owed.
- Stock is treated as in cash sales: a shortage is accepted and flagged.
- The contract can be printed offline, as it is today.

### Nasiya and debt payments
- **More than is left on arrival** (someone paid elsewhere meanwhile): the whole sum goes into the drawer, because it is
  there. The debt takes what fits. The rest is recorded as income "Ortiqcha to'lov" and flagged, to be given back.
- **The debt was cancelled or deleted since** (cancelling an unpaid nasiya sale deletes its contract): the whole sum is
  treated as extra in the same way.
- Two payments with the same id count once. Payments have no id today, so a retry after a lost answer can record one
  twice **even online**. Step 2 of stage 2 fixes that for everyone.

### Income and expenses
- Online, an expense can't take more than the drawer or card holds. Offline, the device checks it against the last known
  sum plus its own unsent changes, for people who may see that sum.
- **Not enough on arrival:** accepted, since the money was spent, and flagged. This is the one case where the drawer
  may go below zero.
- The device then knows roughly what the drawer should hold. Counts are blind on purpose, so the count never shows that
  figure, and it is kept only for people who already see drawer sums online. Others are told only that the server will
  check it.

### Opening and closing a shift
- Without this, a store that requires shifts can't sell at all if the outage starts before the shop opens.
- The count is saved with its time. The server works out the expected cash **as of that moment**, after everything done
  earlier in that drawer has arrived, and only then makes the difference for the admin to approve. Today it works out the
  expected cash as of now, so this part needs new code.
- **Someone else opened or closed that drawer meanwhile:** the shift that was open on the server stays; the count made
  offline is kept as a flagged note and changes nothing.
- A shift closed offline waits for its own unsent changes, and changes made after it belong to the next shift.

## How it works

### The main device
- An admin presses "Bu qurilmani asosiy qilish" in Sozlamalar **on that device, while online**. One per branch; choosing
  another replaces it.
- The server keeps a record (branch, name, who, when) and gives the device a secret cookie that page code can't read. A
  copied browser profile would carry it too: this stops mistakes, not a determined thief.
- It stays through signing out and in, since staff change during the day. An admin sees in Sozlamalar when it was last in
  touch and how many changes it reported unsent.
- **It breaks during an outage:** another device can't take over until the connection is back. Tills go on selling.
- **It was replaced while it still had unsent changes:** what was made before it learned of this is accepted and flagged.
- It should be the shop's fixed computer. An iPhone may clear a site's data after a week unused unless the app is
  installed.

### Seeing everything (stage 1)
- `/app/kassa` grows into an offline app with a menu. Pages of `/admin` are still never cached: they hold one person's
  data as of one moment.
- The pages are small read-only ones of their own, made from the copy (see step 2).
- Each page says "Ma'lumot 14:20 holatiga" at the top.
- The copy is split into parts, each with its own fingerprint, so a sale doesn't download all customers again:

| Part | Holds | Not kept |
|---|---|---|
| Products (exists) | Name, code, price, branch stock; new: nasiya markups | Cost price, photos |
| Customers (exists) | Name, phone; new: what they owe | Address, notes |
| Nasiya, Qarz daftari | Open ones with schedule and payments | Paid off over 30 days ago |
| Sales | The branch's last 30 days | Profit |
| Cash book, shifts | The branch's last 30 days | Drawer sums, for people who don't see them online |

- **Each person gets only what their pages show them online.** An employee sees only the sale screen, so their copy stays
  as it is today.
- An admin looking at "all branches" has no copy; the device keeps the last single branch they worked in.

### Sending changes
- The sales queue becomes a queue of changes. Each may name others it needs: a nasiya needs its new customer, a closed
  shift needs everything before it in that drawer. If one is refused, **only those that need it wait**; the rest go on.
- Sales keep their present road, `POST /api/sales/offline`. Everything new goes to `POST /api/offline/changes`, one change
  per request.
- A new table, `OfflineChange` (id, branch, device, person, kind, made, arrived, fingerprint of the content), is written in
  the same transaction as the change. It makes a repeat harmless and shows an admin what came from where.
- Old and new versions must both be able to read the queue: a device can hold changes over an app update.

### Flags for the admin
- "E'tibor kerak" on Sotuvlar covers sales only (`SaleIssue`). It becomes one list for all kinds, also shown on Kassa,
  with the same "Hal qilindi" button.
- New kinds: duplicate customer, nasiya to look at, extra payment, not enough money, shift counted twice, sent by a
  replaced device.

### Privacy
- Debts and sales on a device are readable by anyone who can open that browser profile. Three things limit it: only the
  parts above are kept, signing out deletes the copy, and **after 7 days without the server** debts and sales are no
  longer shown. Unsent changes are never deleted by any of this.
- A PIN hides every page but the sale screen after a while unused. It keeps passers-by out, not someone who knows
  computers: a short PIN can be guessed. The real protection is a password on the computer itself.
- Signing out still waits for unsent changes.

## Steps

Each step ships alone, checked, and hidden from stores until tried in one.

### Stage 1: see everything
1. **Copy in parts** (built: `src/lib/copyParts.ts`, checked by `scripts/check-device-copy.ts`). `/api/pos/snapshot`
   sends only the parts that changed: till, products, customers. On the device the sale screen's copy stays one record in
   the same shape, so an old tab or offline page still sells from it during an update. The parts to come, such as debts,
   get records of their own, so searching products doesn't read them.
2. **Offline menu, products and customers** (built: `src/components/pos/OfflinePages.tsx`, `src/lib/deviceRecords.ts`).
   The pages are small ones of their own rather than the usual components: those are mostly forms for changing things,
   cost figures and photos. What customers owe is a record beside the copy, never sent to an employee's device and
   deleted after 7 days without the server. `/admin/ombor` and `/admin/mijozlar` open their own offline page.
3. **Nasiya, Qarz daftari and sales**, with the 7-day rule (built: `src/components/pos/OfflineMoneyPages.tsx`,
   `src/lib/snapshotRecords.ts`). What is late is worked out on the device, since the days go on. Today's sales and the 29
   days before travel apart, or every sale would download the whole month again; of those days the latest 5,000 sales are
   kept. The till's own unsent sales are in the list and the sums. Phones have the usual bottom bar with "Menu".
4. **Kassa and the cash book**, and the PIN lock (built: `src/components/pos/OfflineCashPages.tsx`, `src/lib/pin.ts`).
   Transfers between drawers and the differences waiting for approval are not shown offline. The PIN is set in Sozlamalar
   by an admin, for that device and person, and works online too. It is asked for on every page **but the sale screen**: a
   till is shared, and a forgotten PIN must not stop anyone selling during an outage. Forgotten, it goes by signing in
   again.

### Stage 2: daily work on the main device
1. **Choosing the main device** in Sozlamalar. Nothing depends on it yet.
2. **One id per payment, expense and customer online.** Useful alone: a retry can no longer record one twice.
3. **The server accepts late changes**: `OfflineChange`, the rules above and the list of flags. No screen uses it yet.
4. **Queue of changes** on the device, with new customers, debt payments, income and expenses.
5. **Nasiya and Qarzga** at the till, with the limits.
6. **Shifts.** Closing comes last, because the count depends on everything else having arrived. Opening, on every till,
   comes before step 4.

### Stage 3: goods and prices (to be planned after stage 2 has been used)
- **Goods received:** a fact, accepted. If the cost price changed meanwhile, flagged.
- **Returns and cancelling:** accepted if the sale is still whole, otherwise flagged. Never cancelled twice.
- **Price edits:** a wish. Refused if the price changed on the server since the copy was taken.

## Checks before release

- Each kind of change sent twice, and at the same moment: recorded once.
- The server stopped before, during and just after saving each kind.
- The same debt paid on the main device and online; and on two branches' main devices.
- A payment on a debt cancelled meanwhile; an expense larger than the drawer holds.
- A nasiya for a new customer, where the customer is refused: the nasiya waits, the other changes go on.
- A shift opened and closed offline across midnight, with sales from it arriving in any order.
- The main device replaced while it has unsent changes; an app update with unsent changes.
- An employee, a cashier and an admin each find only their own data on the device.
- Another store's or branch's ids are refused (`check-store-isolation.ts`, `check-branch-isolation.ts`).
- Real devices: Windows with a receipt printer, Android, iPhone.

## Release

1. **First finish the present trial:** a week at Anjon texnika with a planned disconnect. Stage 1 can be built meanwhile;
   stage 2 should wait for it, since it uses the same queue with more at stake.
2. Stage 1 for every store at once: the `offlineSales` feature is on by default since 2026-12-31.
3. Stage 2 in one store for two weeks, including a month's start, when nasiya payments come in.
4. Switching it off stops new offline work but still lets waiting changes be sent.

## Known limits

- Unsent changes exist only on that device. A lost sale leaves cash in the drawer; **a lost nasiya leaves no record of who
  owes**. Print the contract, and let the customer sign it.
- The information is as old as the last connection. Nothing offline can know what others did since.
- Nobody can sign in offline, so a change of staff during an outage works under the person already signed in.
- Changing the main device needs a connection.
- Debt reminders and messages to the owner go out only once the changes have arrived.

## Decided on 2026-12-30

1. **Every till may open its own shift offline.** A shift belongs to one drawer, so two tills can't get in each other's
   way. Otherwise a second till that needs a shift couldn't sell when the outage starts before opening.
2. **Each store's admin sets the nasiya limits**, and nasiya stays off offline until they do.
3. **Cost price and profit are not kept on devices.** Profit can't be seen offline, and a stolen computer doesn't show it.
4. **Phones keep debts and sales too**, for admins and cashiers, with the 7-day rule.
