"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Copy,
  Check,
  KeyRound,
  Loader2,
  AlertCircle,
  CreditCard,
} from "lucide-react";
import { DELIVERY_TYPE_LABELS, ORDER_STATUS_LABELS, formatPrice } from "@shop/shared";
import { browserApiClient } from "@/lib/api-client";

interface PlanSnapshot {
  productTitle?: string;
  planTitle?: string;
  deliveryType?: "AUTO_KEY" | "SUBSCRIPTION" | "MANUAL_FULFILLMENT";
  durationDays?: number | null;
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderNo: string }>;
}) {
  const { orderNo } = use(params);
  const queryClient = useQueryClient();

  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const {
    data: order,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["orders", orderNo],
    queryFn: async () => {
      const res = await browserApiClient.api.orders[":orderNo"].$get({
        param: { orderNo },
      });
      if (Number(res.status) === 401) throw new Error("UNAUTHORIZED");
      if (!res.ok) throw new Error("订单不存在或无权查看");
      const json = await res.json();
      return json.data;
    },
    retry: false,
  });

  const { data: deliveryData, refetch: refetchDelivery } = useQuery({
    queryKey: ["deliveries", orderNo],
    enabled: order?.status === "FULFILLED",
    queryFn: async () => {
      const res = await browserApiClient.api.me.deliveries[":orderNo"].$get({
        param: { orderNo },
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json.data;
    },
    retry: false,
  });

  async function handleMockPay() {
    setActionError(null);
    setPaying(true);
    try {
      const res = await browserApiClient.api.payments.mock.pay.$post({
        json: { orderNo },
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error || "支付失败");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["orders", orderNo] });
      await queryClient.invalidateQueries({ queryKey: ["me", "subscriptions"] });
      await refetchDelivery();
    } catch {
      setActionError("网络请求失败");
    } finally {
      setPaying(false);
    }
  }

  async function handleCancel() {
    setActionError(null);
    setCancelling(true);
    try {
      const res = await browserApiClient.api.orders[":orderNo"].cancel.$post({
        param: { orderNo },
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(errJson.error || "取消订单失败");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["orders", orderNo] });
    } finally {
      setCancelling(false);
    }
  }

  function handleCopy(text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-neutral-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        正在加载订单...
      </div>
    );
  }

  if (error) {
    if (error.message === "UNAUTHORIZED") {
      return (
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <p className="text-sm text-neutral-600">请先登录后查看您的订单。</p>
          <Link
            href={`/login?redirect=${encodeURIComponent(`/orders/${orderNo}`)}`}
            className="mt-4 inline-block rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white"
          >
            前往登录
          </Link>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-red-600">
        {error.message}
      </div>
    );
  }

  if (!order) return null;

  const snapshot = (order.planSnapshot ?? {}) as PlanSnapshot;
  const statusLabel =
    ORDER_STATUS_LABELS[order.status as keyof typeof ORDER_STATUS_LABELS] ?? order.status;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-5">
          <div>
            <div className="text-xs text-neutral-400">订单号</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-neutral-900">
              {order.orderNo}
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              order.status === "FULFILLED"
                ? "bg-emerald-50 text-emerald-700"
                : order.status === "PENDING_PAYMENT"
                  ? "bg-amber-50 text-amber-700"
                  : order.status === "FULFILLING"
                    ? "bg-indigo-50 text-indigo-700"
                    : "bg-neutral-100 text-neutral-600"
            }`}
          >
            {order.status === "FULFILLED" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Clock className="h-3.5 w-3.5" />
            )}
            {statusLabel}
          </span>
        </div>

        <div className="mt-5 space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-neutral-500">产品名称</span>
            <span className="font-medium text-neutral-900">{snapshot.productTitle ?? "-"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-500">所选套餐</span>
            <span className="font-medium text-neutral-900">
              {snapshot.planTitle ?? "-"} × {order.quantity}
            </span>
          </div>
          {snapshot.deliveryType && (
            <div className="flex justify-between">
              <span className="text-neutral-500">履约方式</span>
              <span className="text-neutral-700">
                {DELIVERY_TYPE_LABELS[snapshot.deliveryType]}
              </span>
            </div>
          )}
          <div className="flex justify-between border-t border-neutral-100 pt-3">
            <span className="font-medium text-neutral-700">应付金额</span>
            <span className="text-xl font-bold text-indigo-700">
              {formatPrice(order.totalCents)}
            </span>
          </div>
        </div>

        {actionError && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {order.status === "PENDING_PAYMENT" && (
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-neutral-100 pt-6">
            <button
              type="button"
              disabled={paying}
              onClick={handleMockPay}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:bg-neutral-400"
            >
              {paying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              模拟支付并触发自动发货（开发测试）
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancel}
              className="rounded-lg border border-neutral-200 px-4 py-2.5 text-sm font-medium text-neutral-600 transition hover:bg-neutral-100"
            >
              取消订单
            </button>
          </div>
        )}

        {order.status === "FULFILLING" && (
          <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs leading-relaxed text-indigo-900">
            付款已确认！您的订单属于<strong>人工代充履约</strong>，已进入客服处理队列，完成后将回填充值凭证并更新状态。
          </div>
        )}
      </div>

      {order.status === "FULFILLED" && deliveryData && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8">
          <div className="mb-4 flex items-center gap-2 text-emerald-700">
            <KeyRound className="h-5 w-5" />
            <h2 className="text-base font-bold">已安全解密您的数字交付凭证</h2>
          </div>

          <div className="space-y-4">
            {deliveryData.deliveries.map((del) => {
              const payload = del.payload as {
                type?: string;
                keys?: string[];
                expiresAt?: string;
                addedDays?: number;
                addedQuota?: number | null;
              };

              return (
                <div key={del.id} className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs text-neutral-500">
                    <span>{del.note}</span>
                    <span>已查看 {del.viewCount} 次</span>
                  </div>

                  {payload.keys && payload.keys.length > 0 && (
                    <div className="space-y-2">
                      {payload.keys.map((rawKey) => (
                        <div
                          key={rawKey}
                          className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5"
                        >
                          <code className="break-all font-mono text-sm font-semibold text-neutral-900">
                            {rawKey}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopy(rawKey)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                          >
                            {copiedText === rawKey ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                已复制
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                复制
                              </>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {payload.type === "SUBSCRIPTION" && (
                    <div className="space-y-1 text-sm text-neutral-700">
                      <div>本次顺延天数：+{payload.addedDays} 天</div>
                      {payload.expiresAt && (
                        <div>
                          最新有效期至：
                          <span className="font-semibold text-emerald-700">
                            {new Date(payload.expiresAt).toLocaleString("zh-CN")}
                          </span>
                        </div>
                      )}
                      {payload.addedQuota && <div>新增配额额度：+{payload.addedQuota}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-5 text-right">
            <Link
              href="/account"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              前往「我的权益中心」查看全部订阅与历史卡密 →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
