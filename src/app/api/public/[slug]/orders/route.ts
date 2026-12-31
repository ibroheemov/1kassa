import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { notifyNewOrder } from "@/lib/telegram";
import { verifyWebAppInitData } from "@/lib/telegramWebApp";
import { applyInstallmentMarkup } from "@/lib/installment";
import { routeOrderItems } from "@/lib/orderRouting";
import { findStoreBySlug } from "@/lib/storefront";
import { effectivePrice } from "@/lib/productPrice";
import { lineTotal } from "@/lib/qty";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/public/[slug]/orders">) {
  const { slug } = await ctx.params;
  const store = await findStoreBySlug(slug);
  if (!store) return NextResponse.json({ error: "Do'kon topilmadi" }, { status: 404 });

  const body = await req.json();
  const { customerName: typedName, customerPhone: typedPhone, customerAddress, customerLat, customerLng, telegramInitData, paymentMethod, installmentMonths, items } = body as {
    customerLat?: number;
    customerLng?: number;
    customerName: string;
    customerPhone?: string;
    customerAddress?: string;
    telegramInitData?: string;
    paymentMethod?: "CASH" | "CARD" | "CUSTOM";
    installmentMonths?: number;
    items: { productId: string; name: string; qty: number; price: number }[];
  };

  if (!typedName || !items?.length) {
    return NextResponse.json({ error: "Ism va mahsulotlarni kiriting" }, { status: 400 });
  }

  // Opened from the bot's "Do'konni ochish" button: Telegram tells us who the user is.
  // If they registered in the bot, file the order under that customer so it shows up
  // in the bot's "Buyurtmalarim" regardless of how the phone was typed in the form.
  const chatId = verifyWebAppInitData(telegramInitData, store.telegramBotToken);
  const tgCustomer = chatId
    ? await prisma.customer.findFirst({ where: { storeId: store.id, telegramChatId: chatId } })
    : null;
  const customerName = tgCustomer?.name || typedName;
  const customerPhone = tgCustomer?.phone || typedPhone?.trim();
  if (!customerPhone) {
    return NextResponse.json({ error: "Telefon raqamingizni kiriting" }, { status: 400 });
  }
  // The form's phone field is an *additional* number: kept separately when the order
  // is filed under the registered Telegram customer's own phone.
  const typedDigits = (typedPhone ?? "").replace(/\D/g, "");
  const extraPhone =
    tgCustomer?.phone && typedDigits && !tgCustomer.phone.replace(/\D/g, "").endsWith(typedDigits.slice(-9))
      ? typedPhone!.trim()
      : null;

  const months = [3, 6, 12].includes(Number(installmentMonths)) ? Number(installmentMonths) : null;

  // Names and prices come from this store's own products, never from the request: a product of another store, or
  // one that doesn't exist, refuses the order, and a typed-in price is ignored.
  if (!items.every((i) => typeof i.productId === "string" && Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 1000)) {
    return NextResponse.json({ error: "Buyurtma noto'g'ri" }, { status: 400 });
  }
  const products = await prisma.product.findMany({
    where: { storeId: store.id, id: { in: items.map((i) => i.productId) } },
    select: { id: true, name: true, price: true, onSale: true, salePrice: true, installmentMarkups: true },
  });
  const productById = new Map(products.map((p) => [p.id, p]));
  if (items.some((i) => !productById.has(i.productId))) {
    return NextResponse.json({ error: "Mahsulot topilmadi, sahifani yangilang" }, { status: 400 });
  }
  let orderItems = items.map((i) => {
    const product = productById.get(i.productId)!;
    return { productId: product.id, name: product.name, qty: i.qty, price: effectivePrice(product) };
  });

  // An installment raises each product's price by its own markup for that length. The percentages
  // are read from the database, never from the request, and the stored lines carry the raised
  // prices so the lines, the total and the monthly payment all agree.
  if (months) {
    orderItems = applyInstallmentMarkup(orderItems, new Map(products.map((p) => [p.id, p.installmentMarkups])), months);
  }
  // Each branch that has the goods gets its own order (one order when a single branch can fill it).
  const groups = await routeOrderItems(store.id, orderItems);
  const orders = await prisma.$transaction(
    groups.map((group) =>
      prisma.onlineOrder.create({
        data: {
          storeId: store.id,
          branchId: group.branchId,
          customerName,
          customerPhone,
          extraPhone,
          customerAddress: customerAddress || null,
          customerLat: Number.isFinite(customerLat) ? customerLat : null,
          customerLng: Number.isFinite(customerLng) ? customerLng : null,
          paymentMethod: months ? "CUSTOM" : paymentMethod === "CARD" ? "CARD" : "CASH",
          installmentMonths: months,
          items: group.items,
          total: group.items.reduce((sum, i) => sum + lineTotal(i.price, i.qty), 0),
        },
      })
    )
  );

  if (store.notifyNewOrders) {
    const showBranch = (await prisma.branch.count({ where: { storeId: store.id } })) > 1;
    for (const [index, order] of orders.entries()) {
      notifyNewOrder(
        {
          storeName: store.name,
          customerName,
          customerPhone,
          extraPhone,
          total: order.total,
          items: groups[index].items,
          installmentMonths: months,
          branchName: showBranch ? groups[index].branchName : null,
        },
        { token: store.telegramBotToken, chatId: store.telegramChatId }
      ).catch(() => {});
    }
  }

  return NextResponse.json({ order: orders[0], orders }, { status: 201 });
}
