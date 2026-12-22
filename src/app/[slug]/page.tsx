import { productImageOmit, withImageUrls } from "@/lib/productImageUrls";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CATEGORY_ORDER } from "@/lib/categories";
import { findStoreBySlug } from "@/lib/storefront";
import { syncUsdPrices } from "@/lib/usdRate";
import { StorefrontView } from "@/components/storefront/StorefrontView";
import { TelegramWebAppInit } from "@/components/storefront/TelegramWebAppInit";
import { Logo } from "@/components/ui/Logo";

// Shows live stock/prices, so it must not be statically prerendered.
export const dynamic = "force-dynamic";

export default async function StorefrontPage(props: PageProps<"/[slug]">) {
  const { slug } = await props.params;
  const { aksiya } = await props.searchParams;
  const store = await findStoreBySlug(slug);
  if (!store) notFound();

  await syncUsdPrices(store.id);

  const [products, categories] = await Promise.all([
    prisma.product.findMany({
      where: { storeId: store.id, stock: { gt: 0 }, hidden: false },
      orderBy: { name: "asc" },
      include: { category: true },
      // Shoppers can read everything sent here, so buying data stays on the server.
      omit: { ...productImageOmit, costPrice: true, wholesalePrice: true, wholesalePriceUsd: true, supplierId: true },
    }).then(withImageUrls),
    prisma.category.findMany({ where: { storeId: store.id }, orderBy: CATEGORY_ORDER }),
  ]);

  return (
    <div className="min-h-screen bg-background">
      <TelegramWebAppInit />
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4">
          <Logo imgClassName="h-8" />
          <div>
            <h1 className="text-lg font-bold">{store.name}</h1>
            <p className="text-xs text-muted">Onlayn do&apos;kon</p>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-6">
        <StorefrontView storeSlug={store.slug} products={products} categories={categories} initialOnSaleOnly={aksiya === "1"} />
      </div>
    </div>
  );
}
