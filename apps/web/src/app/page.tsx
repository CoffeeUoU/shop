import Link from "next/link";
import { ArrowRight, Package, AlertTriangle } from "lucide-react";
import { formatPrice } from "@shop/shared";
import { createServerApiClient } from "@/lib/api-client";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category: activeCategorySlug } = await searchParams;
  const api = createServerApiClient();

  let categories: Array<{ id: string; name: string; slug: string }> = [];
  let products: Array<{
    id: string;
    title: string;
    slug: string;
    subtitle: string | null;
    category: { name: string } | null;
    skus: Array<{ priceCents: number; compareAtCents: number | null; stock: number }>;
  }> = [];
  let apiUnavailable = false;

  try {
    const [catRes, prodRes] = await Promise.all([
      api.api.products.categories.$get(),
      api.api.products.$get({
        query: activeCategorySlug ? { category: activeCategorySlug } : {},
      }),
    ]);

    if (catRes.ok) {
      const catJson = await catRes.json();
      categories = catJson.data;
    }
    if (prodRes.ok) {
      const prodJson = await prodRes.json();
      products = prodJson.data;
    }
  } catch {
    apiUnavailable = true;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <section className="mb-10 rounded-2xl bg-gradient-to-br from-neutral-900 via-neutral-800 to-amber-950 p-8 text-white sm:p-12">
        <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-amber-200">
          前后端彻底分离 · Next.js 前端 (:3000) × Hono 独立后端 (:4000)
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          精选好物，直达日常
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-300 sm:text-base">
          前端零数据库依赖，全部通过强类型 Hono RPC 接口访问独立交易后端；支持独立部署、CDN 加速、Redis 限流与水平扩容。
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="#catalog"
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-100"
          >
            浏览商品
            <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
          >
            进入管理后台
          </Link>
        </div>
      </section>

      {apiUnavailable && (
        <div className="mb-8 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <span>未能连接到独立后端服务（@shop/api），请先运行 npm run dev 启动前后端服务。</span>
        </div>
      )}

      <section id="catalog">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-semibold text-neutral-900">商品目录</h2>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/"
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                !activeCategorySlug
                  ? "bg-neutral-900 text-white"
                  : "border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              全部
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/?category=${cat.slug}`}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  activeCategorySlug === cat.slug
                    ? "bg-neutral-900 text-white"
                    : "border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100"
                }`}
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </div>

        {products.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-12 text-center text-sm text-neutral-500">
            暂无上架商品。
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => {
              const lowestSku = product.skus[0];
              const totalStock = product.skus.reduce((sum, sku) => sum + sku.stock, 0);

              return (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex aspect-[4/3] items-center justify-center bg-gradient-to-br from-amber-50 to-neutral-100 text-amber-800/40">
                    <Package className="h-12 w-12 transition group-hover:scale-105" />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <span className="text-xs font-medium text-amber-700">
                      {product.category?.name ?? "精选"}
                    </span>
                    <h3 className="mt-1 line-clamp-1 text-base font-semibold text-neutral-900 group-hover:text-amber-800">
                      {product.title}
                    </h3>
                    {product.subtitle && (
                      <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{product.subtitle}</p>
                    )}
                    <div className="mt-auto flex items-baseline justify-between pt-4">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-lg font-bold text-neutral-900">
                          {lowestSku ? formatPrice(lowestSku.priceCents) : "待定价"}
                        </span>
                        {lowestSku?.compareAtCents && (
                          <span className="text-xs text-neutral-400 line-through">
                            {formatPrice(lowestSku.compareAtCents)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-neutral-400">库存 {totalStock}</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
