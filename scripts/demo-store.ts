// A made-up shop for the screenshots on the landing page (scripts/shoot-landing-screens.mjs). It only ever adds its
// own store, and only to a database on this machine.
//   npx tsx --env-file=.env scripts/demo-store.ts [--reset]
import { prisma } from "../src/lib/prisma";
import { createStore } from "../src/lib/createStore";
import { wipeStoreData } from "../src/lib/storeWipe";

const SLUG = "baraka-savdo-demo";

// Simple drawn pictures, so the till and the shop page are not a wall of "no photo" boxes. One per product, in order.
const DRAWINGS: [tint: string, color: string, path: string][] = [
  ["#e6edff", "#2f6fe4", "M10 70c4-24 20-36 44-36h22l10 36ZM10 76h76v8H10ZM36 34v-10h34l6 10h-10l-3-4H44v4Z"],
  ["#fde8ef", "#d6457a", "M12 34a22 22 0 0 1 22-22h36v44H34a22 22 0 0 1-22-22Zm26 20 6 34h18l-4-32ZM74 18h12v32H74Z"],
  ["#e3f6ec", "#16955a", "M36 10h24v12H36ZM32 26h32a6 6 0 0 1 6 6v52H26V32a6 6 0 0 1 6-6Zm40 14h10v28H72v-8h4V48h-4Z"],
  ["#fff1dc", "#d98a0b", "M28 14h40l-6 46H34ZM34 62h28l8 26H26ZM70 24h12v24H66l1-8h7v-8h-5Z"],
  ["#e9e6fb", "#6a4fd6", "M10 28h52l10 8h16v8H72l-10 8H46l8 34H36l-6-34H10Z"],
  ["#e6f3f8", "#1c7f9e", "M8 46h80v30H8ZM14 76h8v10h-8ZM74 76h8v10h-8ZM22 40a12 6 0 0 1 24 0ZM52 40a12 6 0 0 1 24 0Z"],
  ["#e8ecf2", "#3d4b63", "M8 24h80v34H8ZM16 44h64v6H16ZM24 66c6 6-6 12 0 18M48 66c6 6-6 12 0 18M72 66c6 6-6 12 0 18"],
  ["#fde9e2", "#d05a2e", "M28 12h40a8 8 0 0 1 8 8v52a8 8 0 0 1-8 8H28a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8ZM34 80v10h6V80ZM56 80v10h6V80ZM48 56a8 8 0 1 0 .1 0Z"],
  ["#e5f4e4", "#3c8a34", "M30 56a22 22 0 1 1 .1 0ZM48 48h38v14H48ZM62 62h12l8 24H70Z"],
  ["#eef0e2", "#7a7a24", "M20 40h56v34a10 10 0 0 1-10 10H30a10 10 0 0 1-10-10ZM16 32h64v8H16ZM40 20h16v12H40ZM6 46h14v10H6ZM76 46h14v10H76Z"],
];

function picture([tint, color, path]: (typeof DRAWINGS)[number]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -24 144 144" width="600" height="600"><rect x="-24" y="-24" width="144" height="144" fill="${tint}"/><path d="${path}" fill="${color}" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (host !== "localhost" && host !== "127.0.0.1") throw new Error("Demo data is for a local database only");
  const existing = await prisma.store.findUnique({ where: { slug: SLUG } });
  if (existing) {
    if (!process.argv.includes("--reset")) {
      console.log("The demo store already exists. Pass --reset to fill it again.");
      return;
    }
    await wipeStoreData(existing.id);
    await prisma.store.delete({ where: { id: existing.id } });
  }

  const { store, branch } = await createStore({
    name: "Baraka Savdo",
    slug: SLUG,
    ownerName: "Demo",
    ownerPhone: "+998900000001",
    ownerPassword: "demo1234",
    trialDays: 365,
  });
  const storeId = store.id;
  await prisma.store.update({ where: { id: storeId }, data: { logoUrl: "/icon-192.png" } });
  await prisma.branch.update({ where: { id: branch.id }, data: { name: "Chilonzor" } });
  const drawer = await prisma.drawer.findFirstOrThrow({ where: { branchId: branch.id } });

  const others = [];
  for (const name of ["Sergeli", "Yunusobod"]) {
    others.push(
      await prisma.branch.create({
        data: { storeId, name, drawers: { create: { storeId, name: "Asosiy kassa", isMain: true } } },
      }),
    );
  }

  const categories = [];
  for (const name of ["Maishiy texnika", "Asboblar", "Idish-tovoq"]) {
    categories.push(await prisma.category.create({ data: { storeId, name } }));
  }

  // name, code, price, cost, stock in each of the three branches, category
  const goods: [string, string, number, number, number[], number][] = [
    ["Dazmol Beltop 3502", "BL3502", 250_000, 190_000, [9, 7, 4], 0],
    ["Fen Sonifer 9635", "SF9635", 205_000, 140_000, [14, 2, 6], 0],
    ["Choy termos 9910", "TRM9910", 70_000, 48_000, [31, 12, 8], 2],
    ["Blender Shisha 2/1", "BL7007", 170_000, 120_000, [11, 5, 3], 0],
    ["Drell Pollwon 550Bt", "PW11010M", 280_000, 210_000, [6, 3, 2], 1],
    ["Gaz plita 2 xonalik", "AYUBA200", 180_000, 140_000, [8, 4, 5], 0],
    ["Konditsioner Avangard 12", "AV12XA", 3_400_000, 2_800_000, [5, 2, 1], 0],
    ["Ariston Pollwon 30L", "PW24030", 1_130_000, 920_000, [4, 2, 2], 0],
    ["Balgarka Pollwon 950Bt", "PW115125", 330_000, 250_000, [1, 2, 0], 1],
    ["Qozon to‘plami 7 dona", "QZ7001", 420_000, 300_000, [10, 6, 4], 2],
  ];
  const branches = [branch, ...others];
  const products: Awaited<ReturnType<typeof prisma.product.create>>[] = [];
  for (const [name, sku, price, costPrice, stock, cat] of goods) {
    products.push(
      await prisma.product.create({
        data: {
          storeId,
          categoryId: categories[cat].id,
          imageUrl: picture(DRAWINGS[products.length]),
          name,
          sku,
          price,
          costPrice,
          stock: stock.reduce((a, b) => a + b, 0),
          branchStock: { create: branches.map((b, i) => ({ branchId: b.id, qty: stock[i] })) },
        },
      }),
    );
  }

  const customers = [];
  for (const name of ["Dilnoza Karimova", "Aziz Rahimov", "Sardor Aliyev", "Madina Yusupova"]) {
    customers.push(await prisma.customer.create({ data: { storeId, name } }));
  }

  const employees = [];
  for (const [name, position, salary] of [
    ["Jasur Toshmatov", "Sotuvchi", 3_800_000],
    ["Madina Ergasheva", "Kassir", 4_100_000],
    ["Bekzod Nurmatov", "Kuryer", 3_200_000],
  ] as const) {
    const employee = await prisma.employee.create({ data: { storeId, branchId: branch.id, name, position, salary } });
    employees.push(employee);
    await prisma.attendance.create({ data: { employeeId: employee.id, date: new Date(), status: "PRESENT", checkIn: new Date() } });
  }

  // Six weeks of sales, busier towards today. A fixed pattern, so every run draws the same charts.
  const now = Date.now();
  const METHODS = ["CASH", "CARD", "CASH", "CASH", "CARD"] as const;
  let n = 0;
  for (let day = 41; day >= 0; day--) {
    const count = day === 0 ? 14 : 3 + ((day * 7) % 5) + (day < 14 ? 3 : 0);
    for (let i = 0; i < count; i++, n++) {
      const product = products[[0, 1, 2, 3, 2, 1, 4, 5, 9, 2, 7, 0, 6][n % 13]];
      const qty = n % 7 === 0 ? 2 : 1;
      const total = product.price * qty;
      const credit = n % 17 === 5;
      const method = credit ? "CREDIT" : METHODS[n % METHODS.length];
      const at = new Date(now - day * 86_400_000 - (day === 0 ? (count - i) * 9 : i * 47) * 60_000);
      const sale = await prisma.sale.create({
        data: {
          storeId,
          branchId: branch.id,
          drawerId: drawer.id,
          total,
          profit: (product.price - product.costPrice) * qty,
          paymentMethod: method,
          cashAmount: method === "CASH" ? total : 0,
          cardAmount: method === "CARD" ? total : 0,
          creditAmount: credit ? total : 0,
          customerId: credit ? customers[n % customers.length].id : undefined,
          soldById: employees[n % 2].id,
          createdAt: at,
          items: { create: [{ productId: product.id, name: product.name, qty, price: product.price, costPrice: product.costPrice }] },
        },
      });
      if (method === "CREDIT") {
        await prisma.creditLedger.create({
          data: {
            storeId,
            branchId: branch.id,
            saleId: sale.id,
            customerId: customers[n % customers.length].id,
            totalAmount: total,
            paidAmount: Math.round(total / 4),
            dueDate: new Date(now + ((n % 30) - 6) * 86_400_000),
            createdAt: at,
          },
        });
      } else {
        await prisma.ledgerEntry.create({
          data: { storeId, branchId: branch.id, drawerId: method === "CASH" ? drawer.id : undefined, saleId: sale.id, direction: "IN", amount: total, method, createdAt: at },
        });
      }
    }
  }

  // The other two branches sell too, a little less than the first.
  for (const [b, perDay] of [[1, 5], [2, 3]] as const) {
    for (let day = 0; day < 12; day++) {
      for (let i = 0; i < perDay; i++, n++) {
        const product = products[[0, 1, 2, 3, 4, 5, 9][n % 7]];
        const at = new Date(now - day * 86_400_000 - (i + 1) * 31 * 60_000);
        const sale = await prisma.sale.create({
          data: {
            storeId,
            branchId: branches[b].id,
            total: product.price,
            profit: product.price - product.costPrice,
            paymentMethod: "CARD",
            cardAmount: product.price,
            createdAt: at,
            items: { create: [{ productId: product.id, name: product.name, qty: 1, price: product.price, costPrice: product.costPrice }] },
          },
        });
        await prisma.ledgerEntry.create({
          data: { storeId, branchId: branches[b].id, saleId: sale.id, direction: "IN", amount: product.price, method: "CARD", createdAt: at },
        });
      }
    }
  }

  // Two sales set aside at the till.
  for (const [picks, note, minutes] of [
    [[0, 2], "Aziz aka", 40],
    [[1], "Qizil kurtkali mijoz", 12],
  ] as const) {
    await prisma.saleDraft.create({
      data: {
        storeId,
        branchId: branch.id,
        kind: "POSTPONED",
        items: picks.map((p) => ({ productId: products[p].id, qty: 1, adjustment: 0 })),
        itemCount: picks.length,
        total: picks.reduce<number>((sum, p) => sum + products[p].price, 0),
        note,
        createdById: "demo",
        createdByName: "Demo",
        postponedAt: new Date(now - minutes * 60_000),
        expiresAt: new Date(now + 86_400_000),
      },
    });
  }

  for (const [day, amount, note] of [
    [1, 180_000, "Kommunal to‘lov"],
    [3, 650_000, "Ijara"],
    [8, 240_000, "Yetkazib berish"],
  ] as const) {
    await prisma.ledgerEntry.create({
      data: { storeId, branchId: branch.id, drawerId: drawer.id, direction: "OUT", amount, method: "CASH", note, createdAt: new Date(now - day * 86_400_000) },
    });
  }

  await prisma.shift.create({
    data: {
      storeId,
      branchId: branch.id,
      drawerId: drawer.id,
      openedById: "demo",
      openedByName: "Demo",
      openedAt: new Date(now - 6 * 3_600_000),
      openingExpected: 500_000,
      openingCounted: 500_000,
    },
  });

  console.log(`Demo store ready: /${SLUG}. The owner's sign-in is in scripts/demo-store.ts.`);
}

main().finally(() => prisma.$disconnect());
