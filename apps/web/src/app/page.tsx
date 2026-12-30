import Link from "next/link";
import { ArrowRight, Sparkles, KeyRound, Zap, ShieldCheck, AlertTriangle } from "lucide-react";
import { DELIVERY_TYPE_LABELS, formatPrice } from "@shop/shared";
import { createServerApiClient } from "@/lib/api-client";

export const dynamic = "force-dynamic";

const DELIVERY_BADGE_STYLES: Record<string, string> = {
  AUTO_KEY: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SUBSCRIPTION: "bg-indigo-50 text-indigo-700 border-indigo-200",
  MANUAL_FULFILLMENT: "bg-amber-50 text-amber-700 border-amber-200",
};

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
    plans: Array<{
      id: string;
      title: string;
      deliveryType: "AUTO_KEY" | "SUBSCRIPTION" | "MANUAL_FULFILLMENT";
      priceCents: number;
      compareAtCents: number | null;
      availableKeyCount: number | null;
    }>;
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
      <section className="mb-10 rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-8 text-white sm:p-12">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-indigo-200">
          <Zap className="h-3.5 w-3.5" />
          自营 AI 订阅与数字权益商城 · 付款自动交付
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          一站式获取旗舰 AI 会员与 API 额度
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
          支持周期订阅即时开通（续费自动顺延天数）、AES-256-GCM 加密卡密池秒发、以及正规个人账号代充履约。
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="#catalog"
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
          >
            选购 AI 套餐
            <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/account"
            className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
          >
            <KeyRound className="h-4 w-4" />
            查看我的权益与卡密
          </Link>
        </div>

        <div className="mt-8 grid gap-3 border-t border-white/10 pt-6 text-xs text-slate-300 sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-emerald-400" />
            <span>付款秒发卡密，事务防并发重复发放</span>
          </div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            <span>周期订阅自动续费顺延，绝不吞剩余天数</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-400" />
            <span>卡密全量加密落库，查看记录全程审计</span>
          </div>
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
          <h2 className="text-xl font-semibold text-neutral-900">精选 AI 订阅服务</h2>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/"
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                !activeCategorySlug
                  ? "bg-neutral-900 text-white"
                  : "border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              全部服务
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
            暂无上架 AI 订阅产品。
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => {
              const lowestPlan = product.plans[0];
              const deliveryType = lowestPlan?.deliveryType;
              const badgeStyle = deliveryType
                ? DELIVERY_BADGE_STYLES[deliveryType]
                : "bg-neutral-100 text-neutral-600 border-neutral-200";
              const totalAutoKeys = product.plans.reduce(
                (sum, pl) => sum + (pl.availableKeyCount ?? 0),
                0
              );

              return (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="relative flex aspect-[4/3] items-center justify-center bg-gradient-to-br from-indigo-50 via-slate-50 to-purple-50 text-indigo-600/40">
                    <Sparkles className="h-12 w-12 transition group-hover:scale-105 group-hover:text-indigo-600/70" />
                    {deliveryType && (
                      <span
                        className={`absolute left-3 top-3 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeStyle}`}
                      >
                        {DELIVERY_TYPE_LABELS[deliveryType]}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <span className="text-xs font-medium text-indigo-600">
                      {product.category?.name ?? "AI 订阅"}
                    </span>
                    <h3 className="mt-1 line-clamp-1 text-base font-semibold text-neutral-900 group-hover:text-indigo-700">
                      {product.title}
                    </h3>
                    {product.subtitle && (
                      <p className="mt-1 line-clamp-2 text-xs text-neutral-500">
                        {product.subtitle}
                      </p>
                    )}

                    <div className="mt-auto flex items-baseline justify-between pt-4">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-lg font-bold text-neutral-900">
                          {lowestPlan ? formatPrice(lowestPlan.priceCents) : "待定价"}
                        </span>
                        <span className="text-[11px] text-neutral-400">起</span>
                      </div>
                      <span className="text-xs text-neutral-400">
                        {deliveryType === "AUTO_KEY"
                          ? `余卡 ${totalAutoKeys}`
                          : `${product.plans.length} 个套餐`}
                      </span>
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
