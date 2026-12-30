"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Zap, AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import {
  BILLING_CYCLE_LABELS,
  DELIVERY_TYPE_LABELS,
  formatPrice,
} from "@shop/shared";
import { browserApiClient } from "@/lib/api-client";

export interface PlanOption {
  id: string;
  planCode: string;
  title: string;
  billingCycle: "ONE_TIME" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  durationDays: number | null;
  deliveryType: "AUTO_KEY" | "SUBSCRIPTION" | "MANUAL_FULFILLMENT";
  priceCents: number;
  compareAtCents: number | null;
  quotaAmount: number | null;
  maxPerUser: number | null;
  requiresAccountInput: boolean;
  availableKeyCount: number | null;
}

export function PlanCheckoutSelector({
  productSlug,
  plans,
}: {
  productSlug: string;
  plans: PlanOption[];
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string>(plans[0]?.id ?? "");
  const [quantity, setQuantity] = useState<number>(1);
  const [buyerAccount, setBuyerAccount] = useState<string>("");
  const [buyerNote, setBuyerNote] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const activePlan = plans.find((p) => p.id === selectedId) ?? plans[0];

  if (!activePlan) {
    return <p className="text-sm text-neutral-500">当前产品暂无可购套餐。</p>;
  }

  const isOutOfKeys =
    activePlan.deliveryType === "AUTO_KEY" && (activePlan.availableKeyCount ?? 0) <= 0;
  const maxQty =
    activePlan.deliveryType === "AUTO_KEY"
      ? Math.min(10, activePlan.availableKeyCount ?? 0, activePlan.maxPerUser ?? 10)
      : Math.min(10, activePlan.maxPerUser ?? 10);

  async function handleBuyNow() {
    setError(null);
    if (activePlan.requiresAccountInput && !buyerAccount.trim()) {
      setError("请填写需要代充/升级的目标账号邮箱");
      return;
    }

    setSubmitting(true);
    try {
      const res = await browserApiClient.api.orders.$post({
        json: {
          planId: activePlan.id,
          quantity,
          buyerAccount: buyerAccount.trim() || undefined,
          buyerNote: buyerNote.trim() || undefined,
        },
      });

      if (Number(res.status) === 401) {
        router.push(`/login?redirect=${encodeURIComponent(`/products/${productSlug}`)}`);
        return;
      }

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setError(errJson.error || "下单失败，请稍后重试");
        return;
      }

      const json = await res.json();
      router.push(`/orders/${json.data.orderNo}`);
    } catch {
      setError("无法连接后端服务，请检查网络或确认 API 已启动");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="text-3xl font-bold text-neutral-900">
          {formatPrice(activePlan.priceCents * quantity)}
        </span>
        {activePlan.compareAtCents && (
          <span className="text-sm text-neutral-400 line-through">
            {formatPrice(activePlan.compareAtCents * quantity)}
          </span>
        )}
        <span className="ml-auto rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-600">
          {DELIVERY_TYPE_LABELS[activePlan.deliveryType]}
        </span>
      </div>

      <div>
        <div className="mb-2 text-sm font-medium text-neutral-700">选择订阅周期 / 套餐</div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {plans.map((plan) => {
            const isSelected = plan.id === activePlan.id;
            const soldOut =
              plan.deliveryType === "AUTO_KEY" && (plan.availableKeyCount ?? 0) <= 0;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => {
                  setSelectedId(plan.id);
                  setQuantity(1);
                  setError(null);
                }}
                className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                  isSelected
                    ? "border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600"
                    : "border-neutral-200 bg-white hover:border-neutral-400"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-neutral-900">{plan.title}</span>
                  <span className="text-sm font-bold text-indigo-700">
                    {formatPrice(plan.priceCents)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-neutral-500">
                  <span>{BILLING_CYCLE_LABELS[plan.billingCycle]}</span>
                  {plan.deliveryType === "AUTO_KEY" ? (
                    <span className={soldOut ? "text-red-600" : "text-emerald-700"}>
                      {soldOut ? "已售罄" : `剩余 ${plan.availableKeyCount} 张卡密`}
                    </span>
                  ) : plan.durationDays ? (
                    <span>有效期 {plan.durationDays} 天</span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {activePlan.requiresAccountInput && (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="text-xs font-semibold text-amber-900">
            人工代充信息（必填）
          </div>
          <input
            type="text"
            value={buyerAccount}
            onChange={(e) => setBuyerAccount(e.target.value)}
            placeholder="请输入需要升级的官方账号邮箱（如 user@example.com）"
            className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
          <input
            type="text"
            value={buyerNote}
            onChange={(e) => setBuyerNote(e.target.value)}
            placeholder="可选备注（如期望联系时间或其他说明）"
            className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      )}

      <div className="flex items-center gap-4">
        <div className="flex items-center rounded-lg border border-neutral-200 bg-white">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="px-3 py-2.5 text-sm font-medium text-neutral-600 hover:text-neutral-900"
          >
            -
          </button>
          <span className="w-10 text-center text-sm font-medium">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(Math.max(1, maxQty), q + 1))}
            className="px-3 py-2.5 text-sm font-medium text-neutral-600 hover:text-neutral-900"
          >
            +
          </button>
        </div>

        <button
          type="button"
          disabled={isOutOfKeys || submitting}
          onClick={handleBuyNow}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              正在创建订单...
            </>
          ) : (
            <>
              <Zap className="h-4 w-4" />
              {isOutOfKeys ? "卡密已售罄" : "立即购买"}
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-neutral-400">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
        <span>订单保留 15 分钟 · 支付成功后自动触发发卡/开通订阅</span>
      </div>
    </div>
  );
}
