import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Package } from "lucide-react";
import { createServerApiClient } from "@/lib/api-client";
import { ProductSkuSelector } from "@/components/product-sku-selector";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const api = createServerApiClient();

  const res = await api.api.products[":slug"].$get({ param: { slug } });
  if (!res.ok) {
    notFound();
  }

  const { data: product } = await res.json();

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-neutral-500 transition hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        返回商品目录
      </Link>

      <div className="grid gap-8 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 md:grid-cols-2">
        <div className="flex aspect-square items-center justify-center rounded-xl bg-gradient-to-br from-amber-50 to-neutral-100 text-amber-800/40">
          <Package className="h-24 w-24" />
        </div>

        <div className="flex flex-col justify-between space-y-6">
          <div>
            {product.category && (
              <span className="text-xs font-medium text-amber-700">{product.category.name}</span>
            )}
            <h1 className="mt-1 text-2xl font-bold text-neutral-900">{product.title}</h1>
            {product.subtitle && (
              <p className="mt-2 text-sm text-neutral-500">{product.subtitle}</p>
            )}
            {product.description && (
              <p className="mt-4 text-sm leading-relaxed text-neutral-600">{product.description}</p>
            )}
          </div>

          <ProductSkuSelector
            skus={product.skus.map((sku) => ({
              id: sku.id,
              skuCode: sku.skuCode,
              title: sku.title,
              priceCents: sku.priceCents,
              compareAtCents: sku.compareAtCents,
              stock: sku.stock,
            }))}
          />
        </div>
      </div>
    </div>
  );
}
