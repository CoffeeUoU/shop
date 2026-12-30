import Link from "next/link";
import { Layers, Package, ShoppingCart, Users, AlertTriangle } from "lucide-react";
import { formatPrice } from "@shop/shared";
import { createServerApiClient, getBrowserApiBaseUrl } from "@/lib/api-client";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const api = createServerApiClient();

  let overview: {
    stats: { productCount: number; skuCount: number; orderCount: number; userCount: number };
    recentProducts: Array<{
      id: string;
      title: string;
      slug: string;
      status: string;
      category: { name: string } | null;
      skus: Array<{ priceCents: number; stock: number }>;
    }>;
  } | null = null;

  try {
    const res = await api.api.admin.overview.$get();
    if (res.ok) {
      const json = await res.json();
      overview = json.data;
    }
  } catch {
    overview = null;
  }

  const stats = [
    { label: "商品总数", value: overview?.stats.productCount ?? 0, icon: Package },
    { label: "SKU 规格数", value: overview?.stats.skuCount ?? 0, icon: Layers },
    { label: "订单总数", value: overview?.stats.orderCount ?? 0, icon: ShoppingCart },
    { label: "注册用户", value: overview?.stats.userCount ?? 0, icon: Users },
  ];

  const healthUrl = `${getBrowserApiBaseUrl()}/api/health`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">商家管理后台</h1>
          <p className="mt-1 text-sm text-neutral-500">
            前后端分离控制台 · 数据来自独立后端 GET /api/admin/overview（默认管理员：admin@shop.local）
          </p>
        </div>
        <a
          href={healthUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100"
        >
          查看后端健康状态 (/api/health)
        </a>
      </div>

      {!overview && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <span>未能连接到独立后端服务（@shop/api），请先运行 npm run dev。</span>
        </div>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-xl border border-neutral-200 bg-white p-5">
              <div className="flex items-center justify-between text-neutral-500">
                <span className="text-xs font-medium">{item.label}</span>
                <Icon className="h-4 w-4" />
              </div>
              <div className="mt-3 text-3xl font-bold text-neutral-900">{item.value}</div>
            </div>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 px-6 py-4">
          <h2 className="text-base font-semibold text-neutral-900">商品列表概览</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-neutral-50 text-xs text-neutral-500">
              <tr>
                <th className="px-6 py-3 font-medium">商品名称</th>
                <th className="px-6 py-3 font-medium">分类</th>
                <th className="px-6 py-3 font-medium">状态</th>
                <th className="px-6 py-3 font-medium">起售价</th>
                <th className="px-6 py-3 font-medium">总库存</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {(overview?.recentProducts ?? []).map((product) => {
                const minPrice = product.skus[0]?.priceCents;
                const totalStock = product.skus.reduce((sum, s) => sum + s.stock, 0);
                return (
                  <tr key={product.id} className="hover:bg-neutral-50">
                    <td className="px-6 py-4 font-medium text-neutral-900">
                      <Link href={`/products/${product.slug}`} className="hover:underline">
                        {product.title}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-neutral-600">{product.category?.name ?? "-"}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        {product.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-neutral-900">
                      {minPrice !== undefined ? formatPrice(minPrice) : "-"}
                    </td>
                    <td className="px-6 py-4 text-neutral-600">{totalStock}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
