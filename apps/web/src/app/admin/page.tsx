"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  DollarSign,
  Sparkles,
  ClipboardList,
  Users,
  AlertTriangle,
  ShieldAlert,
  Loader2,
  LayoutDashboard,
  Package,
  KeyRound,
  FileClock,
} from "lucide-react";
import { DELIVERY_TYPE_LABELS, formatPrice } from "@shop/shared";
import { browserApiClient, getBrowserApiBaseUrl } from "@/lib/api-client";
import { AdminProductsPanel } from "@/components/admin/products-panel";
import { AdminKeysPanel } from "@/components/admin/keys-panel";
import { AdminOrdersPanel } from "@/components/admin/orders-panel";
import { AdminAuditLogsPanel } from "@/components/admin/audit-logs-panel";

type AdminTab = "overview" | "products" | "keys" | "orders" | "audit";

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: async () => {
      const res = await browserApiClient.api.admin.overview.$get();
      if (Number(res.status) === 401) throw new Error("UNAUTHORIZED");
      if (Number(res.status) === 403) throw new Error("FORBIDDEN");
      if (!res.ok) throw new Error("加载管理后台失败");
      const json = await res.json();
      return json.data;
    },
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-neutral-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        正在验证管理员权限...
      </div>
    );
  }

  if (error) {
    const isAuthErr = error.message === "UNAUTHORIZED" || error.message === "FORBIDDEN";
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
        <h1 className="mt-4 text-lg font-bold text-neutral-900">
          {error.message === "FORBIDDEN" ? "权限不足（仅限管理员访问）" : "请先使用管理员账号登录"}
        </h1>
        <p className="mt-2 text-xs text-neutral-500">
          {isAuthErr
            ? "后台接口 /api/admin/* 已强制挂载 requireAdmin 鉴权中间件。本地测试管理员：admin@shop.local / Admin123456!"
            : error.message}
        </p>
        <Link
          href="/login?redirect=/admin"
          className="mt-6 inline-block rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
        >
          前往管理员登录
        </Link>
      </div>
    );
  }

  if (!data) return null;

  const stats = [
    { label: "累计营收", value: formatPrice(data.stats.totalRevenueCents), icon: DollarSign },
    { label: "生效订阅数", value: data.stats.activeSubscriptionCount, icon: Sparkles },
    { label: "待人工代充工单", value: data.stats.pendingManualOrders, icon: ClipboardList },
    { label: "注册用户", value: data.stats.userCount, icon: Users },
  ];

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number }> =
    [
      { id: "overview", label: "数据总览", icon: LayoutDashboard },
      { id: "products", label: "产品与套餐", icon: Package },
      {
        id: "keys",
        label: "卡密池管理",
        icon: KeyRound,
        badge: data.lowStockAlerts.length || undefined,
      },
      {
        id: "orders",
        label: "订单与工单",
        icon: ClipboardList,
        badge: data.stats.pendingManualOrders || undefined,
      },
      { id: "audit", label: "审计日志", icon: FileClock },
    ];

  const healthUrl = `${getBrowserApiBaseUrl()}/api/health`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">AI 订阅商家管理后台</h1>
          <p className="mt-1 text-sm text-neutral-500">
            总产品 {data.stats.productCount} 个 · 总套餐 {data.stats.planCount} 个 · 总订单{" "}
            {data.stats.orderCount} 笔
          </p>
        </div>
        <a
          href={healthUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100"
        >
          后端健康状态 (/api/health)
        </a>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                isActive
                  ? "bg-neutral-900 text-white"
                  : "border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.badge ? (
                <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" && (
        <div className="space-y-6">
          {data.lowStockAlerts.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                低库存卡密预警（可用卡密少于 5 张）
              </div>
              <ul className="mt-2 space-y-1 text-xs text-amber-800">
                {data.lowStockAlerts.map((item) => (
                  <li key={item.planId}>
                    {item.productTitle} - {item.planTitle}（{item.planCode}）：仅剩{" "}
                    <strong>{item.availableKeys}</strong> 张
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="rounded-xl border border-neutral-200 bg-white p-5">
                  <div className="flex items-center justify-between text-neutral-500">
                    <span className="text-xs font-medium">{item.label}</span>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="mt-3 text-2xl font-bold text-neutral-900">{item.value}</div>
                </div>
              );
            })}
          </div>

          <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
            <div className="border-b border-neutral-200 px-6 py-4">
              <h2 className="text-base font-semibold text-neutral-900">AI 产品与卡密池概览</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-neutral-50 text-xs text-neutral-500">
                  <tr>
                    <th className="px-6 py-3 font-medium">产品名称</th>
                    <th className="px-6 py-3 font-medium">分类</th>
                    <th className="px-6 py-3 font-medium">履约模式</th>
                    <th className="px-6 py-3 font-medium">起售价</th>
                    <th className="px-6 py-3 font-medium">可用卡密数</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {data.recentProducts.map((product) => (
                    <tr key={product.id} className="hover:bg-neutral-50">
                      <td className="px-6 py-4 font-medium text-neutral-900">
                        <Link href={`/products/${product.slug}`} className="hover:underline">
                          {product.title}
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-neutral-600">{product.categoryName}</td>
                      <td className="px-6 py-4 text-xs text-neutral-600">
                        {product.deliveryTypes
                          .map(
                            (t) => DELIVERY_TYPE_LABELS[t as keyof typeof DELIVERY_TYPE_LABELS] ?? t
                          )
                          .join(" / ")}
                      </td>
                      <td className="px-6 py-4 text-neutral-900">
                        {product.minPriceCents !== null ? formatPrice(product.minPriceCents) : "-"}
                      </td>
                      <td className="px-6 py-4 text-neutral-600">{product.availableKeysTotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "products" && <AdminProductsPanel />}
      {activeTab === "keys" && <AdminKeysPanel />}
      {activeTab === "orders" && <AdminOrdersPanel />}
      {activeTab === "audit" && <AdminAuditLogsPanel />}
    </div>
  );
}
