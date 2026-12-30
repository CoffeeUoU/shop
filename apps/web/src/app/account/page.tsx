"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Sparkles, KeyRound, Calendar, Loader2, ExternalLink } from "lucide-react";
import {
  ORDER_STATUS_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  formatPrice,
} from "@shop/shared";
import { browserApiClient } from "@/lib/api-client";

export default function AccountPage() {
  const { data: user, isLoading: authLoading } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const res = await browserApiClient.api.auth.me.$get();
      if (!res.ok) return null;
      const json = await res.json();
      return json.data.user;
    },
    retry: false,
  });

  const { data: subscriptions = [] } = useQuery({
    queryKey: ["me", "subscriptions"],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await browserApiClient.api.me.subscriptions.$get();
      if (!res.ok) return [];
      const json = await res.json();
      return json.data;
    },
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["me", "orders"],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await browserApiClient.api.orders.$get();
      if (!res.ok) return [];
      const json = await res.json();
      return json.data;
    },
  });

  if (authLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-neutral-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        加载账号信息中...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <KeyRound className="mx-auto h-10 w-10 text-neutral-300" />
        <h1 className="mt-4 text-lg font-bold text-neutral-900">登录后查看您的 AI 订阅与卡密</h1>
        <p className="mt-1 text-xs text-neutral-500">
          所有已购卡密均经 AES-256-GCM 加密保护，仅限账号本人登录后解密查看。
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/login?redirect=/account"
            className="rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
          >
            前往登录
          </Link>
          <Link
            href="/register"
            className="rounded-lg border border-neutral-200 bg-white px-5 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
          >
            注册账号
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-10">
      <div>
        <h1 className="text-2xl font-bold text-neutral-900">我的订阅与权益中心</h1>
        <p className="mt-1 text-sm text-neutral-500">
          当前账号：{user.email}（{user.name ?? "用户"}）
        </p>
      </div>

      {/* Active Subscriptions */}
      <section>
        <div className="mb-4 flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-semibold text-neutral-900">我的周期订阅权益</h2>
        </div>

        {subscriptions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center text-sm text-neutral-500">
            暂无生效中的周期订阅。{" "}
            <Link href="/" className="font-medium text-indigo-600 hover:underline">
              去商城选购 →
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl border border-neutral-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-neutral-900">{sub.product.title}</h3>
                    <p className="mt-0.5 text-xs text-neutral-500">{sub.plan.title}</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    {SUBSCRIPTION_STATUS_LABELS[
                      sub.status as keyof typeof SUBSCRIPTION_STATUS_LABELS
                    ] ?? sub.status}
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3 text-xs text-neutral-600">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-neutral-400" />
                    到期：{new Date(sub.expiresAt).toLocaleDateString("zh-CN")}
                  </span>
                  {sub.remainingQuota !== null && (
                    <span className="font-medium text-indigo-700">
                      剩余额度：{sub.remainingQuota}
                    </span>
                  )}
                </div>

                <div className="mt-3 text-right">
                  <Link
                    href={`/products/${sub.product.slug}`}
                    className="text-xs font-medium text-indigo-600 hover:underline"
                  >
                    续费顺延 →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Orders & Delivery Keys */}
      <section>
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-semibold text-neutral-900">我的订单与卡密交付记录</h2>
        </div>

        {orders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center text-sm text-neutral-500">
            您还没有任何订单记录。
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-neutral-50 text-xs text-neutral-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">订单号</th>
                    <th className="px-5 py-3 font-medium">套餐内容</th>
                    <th className="px-5 py-3 font-medium">金额</th>
                    <th className="px-5 py-3 font-medium">状态</th>
                    <th className="px-5 py-3 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {orders.map((order) => {
                    const snap = (order.planSnapshot ?? {}) as {
                      productTitle?: string;
                      planTitle?: string;
                    };
                    return (
                      <tr key={order.id} className="hover:bg-neutral-50">
                        <td className="px-5 py-3.5 font-mono text-xs text-neutral-700">
                          {order.orderNo}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-neutral-900">
                            {snap.productTitle ?? "-"}
                          </div>
                          <div className="text-xs text-neutral-500">
                            {snap.planTitle ?? "-"} × {order.quantity}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-medium text-neutral-900">
                          {formatPrice(order.totalCents)}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-700">
                            {ORDER_STATUS_LABELS[
                              order.status as keyof typeof ORDER_STATUS_LABELS
                            ] ?? order.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            href={`/orders/${order.orderNo}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                          >
                            {order.status === "PENDING_PAYMENT"
                              ? "去支付"
                              : order.status === "FULFILLED"
                                ? "查看卡密/凭证"
                                : "查看详情"}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
