import { syncUsdPrices } from "@/lib/usdRate";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSalesList, parseSalesQuery } from "@/lib/salesList";
import { branchStockQty, changeStock } from "@/lib/stock";
import { getScope, type Scope } from "@/lib/scope";
import { isSaleId, repeatedSale, saleRequestHash, saveOnce } from "@/lib/saleRepeat";
import { workDrawer } from "@/lib/shift";
import { saleIncomeRows, writeSaleRows } from "@/lib/saleLedger";
import { sessionName } from "@/lib/shift";
import { resolveFeatures } from "@/lib/features";
import { INSTALLMENT_MONTHS, installmentUnitPrice, type InstallmentMonths, MAX_MARKUP_PERCENT } from "@/lib/installment";
import { addMonths, buildSchedule, isYmd } from "@/lib/installmentPlan";
import { dueDateFromYmd, isValidYmd, todayYmd } from "@/lib/debtBook";
import { lineTotal } from "@/lib/qty";
import { fitsUnit, misfitMessage, qtyText, timesText } from "@/lib/units";

export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;

  const query = parseSalesQuery(new URL(req.url).searchParams);
  const result = await getSalesList(session.storeId, query, session.role !== "EMPLOYEE", scope.branchId);
  return NextResponse.json(result);
}

type CartItem = { productId: string; qty: number; unitPrice?: number };

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const body = await req.json();
  // Screens opened before sales had ids send none; those are saved as before.
  if (body.id === undefined) return createSale(scope, body);
  if (!isSaleId(body.id)) return NextResponse.json({ error: "Savdo raqami noto'g'ri" }, { status: 400 });

  const id = body.id;
  const requestHash = saleRequestHash(body);
  return saveOnce(
    () => repeatedSale(id, scope.storeId, requestHash),
    () => createSale(scope, body, { id, requestHash }),
  );
}

// The body is checked field by field below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function createSale(scope: Scope, body: any, named?: { id: string; requestHash: string }) {
  const { session } = scope;
  // A sale belongs to one branch: the seller's own, or the one the admin picked.
  const branchId = scope.branchId;
  if (!branchId) return NextResponse.json({ error: "Sotish uchun avval filialni tanlang" }, { status: 400 });

  const items: CartItem[] = body.items ?? [];
  let paymentMethod: "CASH" | "CARD" | "CREDIT" | "MIXED" | "CUSTOM" = body.paymentMethod;
  // "Nasiya" (installments): the cash and card parts are the down payment, the rest becomes a nasiya with a monthly
  // schedule. The server prices it from the products' markups, or the one the seller typed for this sale
  // (`markupPercent`), so the client sends no total.
  const installment: { months: InstallmentMonths; firstDueDate: string; markupPercent?: number | null } | null = body.installment ?? null;
  // "Qarzga": whatever the cash, card and other parts leave unpaid is written into Qarz daftari.
  const debt: { dueDate: string } | null = body.debt ?? null;
  const customerId: string | undefined = body.customerId || undefined;
  // Employee accounts always sell as themselves.
  const employeeId: string | undefined =
    session.role === "EMPLOYEE" ? session.employeeId : body.employeeId || undefined;
  const cashAmount: number = body.cashAmount ?? 0;
  const cardAmount: number = body.cardAmount ?? 0;
  let creditAmount: number = body.creditAmount ?? 0;
  const discountAmount: number = body.discountAmount ?? 0;
  const customAmountsInput: Record<string, number> =
    body.customAmounts && typeof body.customAmounts === "object" ? body.customAmounts : {};
  const customAmounts = Object.fromEntries(
    Object.entries(customAmountsInput).filter(([, v]) => typeof v === "number" && v > 0)
  );
  const store = await prisma.store.findUnique({
    where: { id: session.storeId },
    select: { deferredPaymentMethods: true, features: true },
  });
  // Credit is given either as an installment contract or as a debt in Qarz daftari.
  if (!installment && !debt && (paymentMethod === "CREDIT" || creditAmount > 0)) {
    return NextResponse.json({ error: "Qarzga savdo uchun “Qarzga” yoki “Nasiya”ni tanlang" }, { status: 400 });
  }
  if (debt) {
    const today = todayYmd();
    const refuse = (error: string) => NextResponse.json({ error }, { status: 400 });
    if (installment) return refuse("“Qarzga” va “Nasiya” birga bo‘lmaydi");
    if (!resolveFeatures(store?.features).debtBook) return refuse("Qarz daftari yoqilmagan");
    if (!isYmd(debt.dueDate) || debt.dueDate < today || debt.dueDate > addMonths(today, 12)) {
      return refuse("Qarz muddati bugundan bir yilgacha bo‘lishi kerak");
    }
    if (!customerId) return refuse("Qarzga berish uchun mijozni tanlang");
  }
  if (installment) {
    const today = todayYmd();
    const refuse = (error: string) => NextResponse.json({ error }, { status: 400 });
    if (!resolveFeatures(store?.features).installments) return refuse("Nasiya yoqilmagan");
    if (!INSTALLMENT_MONTHS.includes(installment.months)) return refuse("Muddatni tanlang");
    if (!isYmd(installment.firstDueDate) || installment.firstDueDate < today || installment.firstDueDate > addMonths(today, 2)) {
      return refuse("Birinchi to‘lov sanasi bugundan ikki oygacha bo‘lishi kerak");
    }
    const markup = installment.markupPercent;
    if (markup != null && !(typeof markup === "number" && markup >= 0 && markup <= MAX_MARKUP_PERCENT)) {
      return refuse(`Ustama 0 dan ${MAX_MARKUP_PERCENT} foizgacha bo‘lishi kerak`);
    }
    if (!customerId) return refuse("Nasiya uchun mijoz tanlang");
    if (Object.keys(customAmounts).length) return refuse("Boshlang‘ich to‘lov faqat naqd yoki karta bo‘ladi");
  }
  const deferredConfig: Record<string, boolean> =
    store?.deferredPaymentMethods && typeof store.deferredPaymentMethods === "object"
      ? (store.deferredPaymentMethods as Record<string, boolean>)
      : {};
  const deferredEntries = Object.entries(customAmounts).filter(([name]) => name in deferredConfig);
  const instantCustomTotal = Object.entries(customAmounts)
    .filter(([name]) => !(name in deferredConfig))
    .reduce((sum, [, v]) => sum + v, 0);

  const settlementDate: string | undefined = body.settlementDate;
  const settlementNote: string = typeof body.settlementNote === "string" ? body.settlementNote.trim() : "";
  if (deferredEntries.length > 0 && !settlementDate) {
    return NextResponse.json({ error: "Pul kelish sanasini tanlang" }, { status: 400 });
  }
  if (deferredEntries.length > 0 && (!isValidYmd(settlementDate) || settlementDate < todayYmd())) {
    return NextResponse.json({ error: "Pul kelish sanasi bugundan oldin bo‘lmasligi kerak" }, { status: 400 });
  }

  const needsDelivery: boolean = Boolean(body.needsDelivery);
  const deliveryAddress: string = typeof body.deliveryAddress === "string" ? body.deliveryAddress.trim() : "";
  const deliveryDate: string | undefined = typeof body.deliveryDate === "string" && body.deliveryDate ? body.deliveryDate : undefined;

  if (needsDelivery && !deliveryDate) {
    return NextResponse.json({ error: "Yetkazib berish sanasini tanlang" }, { status: 400 });
  }

  if (!items.length) {
    return NextResponse.json({ error: "Savatcha bo'sh" }, { status: 400 });
  }
  if (!items.every((item) => typeof item.qty === "number" && item.qty > 0)) {
    return NextResponse.json({ error: "Mahsulot soni butun musbat son bo‘lsin" }, { status: 400 });
  }
  const work = await workDrawer(session, branchId);
  if (!work.ok) return work.response;
  const drawerId = work.drawerId;
  if (employeeId) {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, storeId: session.storeId, OR: [{ branchId }, { branchId: null }] },
    });
    if (!employee) return NextResponse.json({ error: "Sotuvchi topilmadi" }, { status: 400 });
  }

  await syncUsdPrices(session.storeId);
  const productIds = items.map((i) => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, storeId: session.storeId },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));
  const fractions = resolveFeatures(store?.features).fractionalQty;

  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product) {
      return NextResponse.json({ error: "Mahsulot topilmadi" }, { status: 400 });
    }
    if (!fitsUnit(item.qty, product.unit, fractions)) {
      const error = fractions ? `${product.name}: ${misfitMessage(product.unit, fractions)}` : "Mahsulot soni butun musbat son bo‘lsin";
      return NextResponse.json({ error }, { status: 400 });
    }
    // Only this branch's own stock can be sold.
    const available = await branchStockQty(prisma, product.id, branchId);
    if (available < item.qty) {
      return NextResponse.json(
        { error: `${product.name} uchun bu filialda yetarli zaxira yo'q (${qtyText(available, product.unit)} qoldi)` },
        { status: 400 }
      );
    }
    if (item.unitPrice !== undefined && (!Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
      return NextResponse.json({ error: "Mahsulot narxi noto'g'ri" }, { status: 400 });
    }
  }

  let total = 0;
  let profit = 0;
  let markupTotal = 0;
  const saleItemsData = items.map((item) => {
    const product = productMap.get(item.productId)!;
    const basePrice = item.unitPrice ?? (product.onSale && product.salePrice ? product.salePrice : product.price);
    let unitPrice = basePrice;
    if (installment) {
      const markups = installment.markupPercent == null ? product.installmentMarkups : { [installment.months]: installment.markupPercent };
      unitPrice = installmentUnitPrice(basePrice, markups, installment.months);
    }
    const sum = lineTotal(unitPrice, item.qty);
    markupTotal += sum - lineTotal(basePrice, item.qty);
    total += sum;
    profit += sum - lineTotal(product.costPrice, item.qty);
    return {
      productId: product.id,
      name: product.name,
      qty: item.qty,
      unit: product.unit,
      price: unitPrice,
      costPrice: product.costPrice,
    };
  });
  if (!Number.isSafeInteger(discountAmount) || discountAmount < 0 || discountAmount > total) {
    return NextResponse.json({ error: "Chegirma summasi noto'g'ri" }, { status: 400 });
  }
  total -= discountAmount;
  profit -= discountAmount;
  if (installment) {
    creditAmount = total - cashAmount - cardAmount;
    if (!(creditAmount >= installment.months)) {
      return NextResponse.json({ error: "Boshlang‘ich to‘lov jami summadan kam bo‘lishi kerak" }, { status: 400 });
    }
    paymentMethod = cashAmount + cardAmount > 0 ? "MIXED" : "CREDIT";
  }

  if (debt) {
    // The server works the debt out itself, so it is exactly what was left unpaid.
    creditAmount = total - cashAmount - cardAmount - Object.values(customAmounts).reduce((sum, v) => sum + v, 0);
    if (!(creditAmount > 0)) {
      return NextResponse.json({ error: "Qarz summasi qolmadi: to‘lov jami summani qoplagan" }, { status: 400 });
    }
    paymentMethod = creditAmount === total ? "CREDIT" : "MIXED";
  }
  // A debt is written under the customer's name, so it has to be one of this store's customers.
  const debtor = debt ? await prisma.customer.findFirst({ where: { id: customerId, storeId: session.storeId } }) : null;
  if (debt && !debtor) return NextResponse.json({ error: "Mijoz topilmadi" }, { status: 400 });

  // The books are written from what the till says was paid, so it has to add up to what the sale costs.
  const customTotal = Object.values(customAmounts).reduce((sum, v) => sum + v, 0);
  const parts = [cashAmount, cardAmount, creditAmount, ...Object.values(customAmounts)];
  if (!parts.every((v) => Number.isSafeInteger(v) && v >= 0)) {
    return NextResponse.json({ error: "To'lov summalari noto'g'ri" }, { status: 400 });
  }
  if (cashAmount + cardAmount + creditAmount + customTotal !== total) {
    return NextResponse.json(
      { error: `To'lov summalari jami summaga teng emas (jami ${total}, to'lov ${cashAmount + cardAmount + creditAmount + customTotal})` },
      { status: 400 },
    );
  }

  const schedule = installment ? buildSchedule(creditAmount, installment.months, installment.firstDueDate) : null;
  const sellerName = installment ? await sessionName(session) : "";

  const sale = await prisma.$transaction(async (tx) => {
    const created = await tx.sale.create({
      data: {
        ...named,
        storeId: session.storeId,
        branchId,
        drawerId,
        customerId,
        soldById: employeeId,
        total,
        discountAmount,
        profit,
        paymentMethod,
        cashAmount,
        cardAmount,
        creditAmount,
        customAmounts: Object.keys(customAmounts).length ? customAmounts : undefined,
        items: { create: saleItemsData },
      },
    });

    for (const item of items) {
      await changeStock(tx, { productId: item.productId, branchId, delta: -item.qty });
    }

    // One book row per method: the cash part must land in the drawer even when the rest is paid by card.
    await writeSaleRows(
      tx,
      saleIncomeRows({ cash: cashAmount, card: cardAmount, custom: instantCustomTotal }),
      { storeId: session.storeId, branchId, drawerId, saleId: created.id, direction: "IN" },
    );

    for (const [methodName, amount] of deferredEntries) {
      await tx.thirdPartySettlement.create({
        data: {
          storeId: session.storeId,
          branchId,
          saleId: created.id,
          methodName,
          amount,
          expectedDate: new Date(settlementDate!),
          note: settlementNote || null,
        },
      });
    }

    if (debt && debtor) {
      await tx.debtEntry.create({
        data: {
          storeId: session.storeId,
          branchId,
          saleId: created.id,
          customerId: debtor.id,
          debtorName: debtor.name,
          phone: debtor.phone,
          item: saleItemsData.map((i) => (i.qty !== 1 ? `${i.name} × ${timesText(i.qty, i.unit)}` : i.name)).join(", "),
          totalAmount: creditAmount,
          dueDate: dueDateFromYmd(debt.dueDate),
        },
      });
    } else if (creditAmount > 0 && customerId) {
      await tx.creditLedger.create({
        data: {
          storeId: session.storeId,
          branchId,
          saleId: created.id,
          customerId,
          totalAmount: creditAmount,
          paidAmount: 0,
          dueDate: new Date(schedule![0].date),
          ...(installment && schedule
            ? {
                plan: {
                  create: {
                    months: installment.months,
                    baseTotal: total - markupTotal,
                    downPayment: cashAmount + cardAmount,
                    createdByName: sellerName,
                    dues: { create: schedule.map((due) => ({ seq: due.seq, dueDate: new Date(due.date), amount: due.amount })) },
                  },
                },
              }
            : {}),
        },
      });
    }

    if (needsDelivery && customerId) {
      const customer = await tx.customer.findUnique({ where: { id: customerId } });
      if (customer) {
        await tx.onlineOrder.create({
          data: {
            storeId: session.storeId,
            branchId,
            saleId: created.id,
            source: "POS",
            customerName: customer.name,
            customerPhone: customer.phone ?? "",
            customerAddress: deliveryAddress || customer.address || null,
            items: saleItemsData.map((i) => ({
              productId: i.productId,
              name: i.name,
              qty: i.qty,
              price: i.price,
            })),
            total,
            paymentMethod,
            status: "PENDING",
            deliveryDate: deliveryDate ? new Date(deliveryDate) : undefined,
          },
        });
      }
    }

    return created;
  });

  return NextResponse.json({
    ok: true,
    saleId: sale.id,
    // The installment's own prices, for the receipt: the till only knows the ones without the markup.
    ...(installment ? { total, items: saleItemsData.map((i) => ({ name: i.name, qty: i.qty, unit: i.unit, price: i.price })) } : {}),
  });
}
