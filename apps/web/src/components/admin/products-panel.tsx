"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Loader2, Check, AlertCircle } from "lucide-react";
import {
  BILLING_CYCLE_LABELS,
  DELIVERY_TYPE_LABELS,
  formatPrice,
} from "@shop/shared";
import { browserApiClient } from "@/lib/api-client";

export function AdminProductsPanel() {
  const queryClient = useQueryClient();

  const [showNewProduct, setShowNewProduct] = useState(false);
  const [addingPlanFor, setAddingPlanFor] = useState<string | null>(null);
  const [editingPricePlanId, setEditingPricePlanId] = useState<string | null>(null);
  const [editingPriceYuan, setEditingPriceYuan] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // New Product state
  const [pTitle, setPTitle] = useState("");
  const [pSlug, setPSlug] = useState("");
  const [pSubtitle, setPSubtitle] = useState("");
  const [pCategoryId, setPCategoryId] = useState("");
  const [pStatus, setPStatus] = useState<"DRAFT" | "ACTIVE" | "ARCHIVED">("ACTIVE");

  // New Plan state
  const [planCode, setPlanCode] = useState("");
  const [planTitle, setPlanTitle] = useState("");
  const [planCycle, setPlanCycle] = useState<"ONE_TIME" | "MONTHLY" | "QUARTERLY" | "YEARLY">(
    "MONTHLY"
  );
  const [planDays, setPlanDays] = useState("30");
  const [planDelivery, setPlanDelivery] = useState<
    "AUTO_KEY" | "SUBSCRIPTION" | "MANUAL_FULFILLMENT"
  >("AUTO_KEY");
  const [planPriceYuan, setPlanPriceYuan] = useState("99");
  const [planRequiresAccount, setPlanRequiresAccount] = useState(false);

  const { data: categories = [] } = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () => {
      const res = await browserApiClient.api.admin.categories.$get();
      if (!res.ok) return [];
      const json = await res.json();
      return json.data;
    },
  });

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["admin", "products"],
    queryFn: async () => {
      const res = await browserApiClient.api.admin.products.$get();
      if (!res.ok) return [];
      const json = await res.json();
      return json.data;
    },
  });

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "overview"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
    ]);
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await browserApiClient.api.admin.products.$post({
        json: {
          title: pTitle,
          slug: pSlug,
          subtitle: pSubtitle || undefined,
          categoryId: pCategoryId || null,
          status: pStatus,
        },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setFeedback({ type: "err", msg: err.error || "新建产品失败" });
        return;
      }
      setPTitle("");
      setPSlug("");
      setPSubtitle("");
      setShowNewProduct(false);
      setFeedback({ type: "ok", msg: "产品已创建并写入审计日志" });
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleProductStatus(
    productId: string,
    nextStatus: "ACTIVE" | "DRAFT" | "ARCHIVED"
  ) {
    setFeedback(null);
    const res = await browserApiClient.api.admin.products[":id"].$patch({
      param: { id: productId },
      json: { status: nextStatus },
    });
    if (res.ok) {
      setFeedback({ type: "ok", msg: `产品状态已更新为 ${nextStatus}` });
      await refreshAll();
    }
  }

  async function handleCreatePlan(e: React.FormEvent, productId: string) {
    e.preventDefault();
    setFeedback(null);
    const priceCents = Math.round(Number(planPriceYuan) * 100);
    if (!Number.isFinite(priceCents) || priceCents <= 0) {
      setFeedback({ type: "err", msg: "请输入有效的售价金额（元）" });
      return;
    }

    setBusy(true);
    try {
      const res = await browserApiClient.api.admin.plans.$post({
        json: {
          productId,
          planCode,
          title: planTitle,
          billingCycle: planCycle,
          durationDays: planDays ? Number(planDays) : null,
          deliveryType: planDelivery,
          priceCents,
          requiresAccountInput: planRequiresAccount,
        },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setFeedback({ type: "err", msg: err.error || "新建套餐失败" });
        return;
      }
      setPlanCode("");
      setPlanTitle("");
      setAddingPlanFor(null);
      setFeedback({ type: "ok", msg: "新订阅套餐已创建" });
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePrice(planId: string) {
    const priceCents = Math.round(Number(editingPriceYuan) * 100);
    if (!Number.isFinite(priceCents) || priceCents <= 0) {
      setFeedback({ type: "err", msg: "请输入有效价格" });
      return;
    }
    const res = await browserApiClient.api.admin.plans[":id"].$patch({
      param: { id: planId },
      json: { priceCents },
    });
    if (res.ok) {
      setEditingPricePlanId(null);
      setFeedback({ type: "ok", msg: "套餐价格已更新并记入审计日志" });
      await refreshAll();
    }
  }

  async function handleTogglePlanActive(planId: string, currentActive: boolean) {
    const res = await browserApiClient.api.admin.plans[":id"].$patch({
      param: { id: planId },
      json: { isActive: !currentActive },
    });
    if (res.ok) {
      await refreshAll();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">AI 产品与订阅套餐管理</h2>
          <p className="text-xs text-neutral-500">
            支持新建产品、配置周期套餐、快速上下架及调价（全部变更自动记入审计日志）
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewProduct((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          新建 AI 产品
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "ok" ? (
            <Check className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {showNewProduct && (
        <form
          onSubmit={handleCreateProduct}
          className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 space-y-4"
        >
          <div className="text-sm font-semibold text-neutral-900">新建 AI 订阅产品</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
              placeholder="产品名称（如：Cursor Pro 订阅）"
              className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
            />
            <input
              required
              value={pSlug}
              onChange={(e) => setPSlug(e.target.value)}
              placeholder="URL 标识 slug（小写字母/数字/连字符，如 cursor-pro）"
              className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
            />
            <input
              value={pSubtitle}
              onChange={(e) => setPSubtitle(e.target.value)}
              placeholder="副标题卖点（可选）"
              className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <select
                value={pCategoryId}
                onChange={(e) => setPCategoryId(e.target.value)}
                className="flex-1 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">不选分类</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <select
                value={pStatus}
                onChange={(e) => setPStatus(e.target.value as "DRAFT" | "ACTIVE" | "ARCHIVED")}
                className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
              >
                <option value="ACTIVE">立即上架 (ACTIVE)</option>
                <option value="DRAFT">草稿 (DRAFT)</option>
                <option value="ARCHIVED">归档 (ARCHIVED)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewProduct(false)}
              className="rounded-lg border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-600"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              保存产品
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="py-10 text-center text-sm text-neutral-400">加载产品列表...</div>
      ) : (
        <div className="space-y-4">
          {products.map((product) => (
            <div key={product.id} className="rounded-xl border border-neutral-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-neutral-900">{product.title}</h3>
                    <span className="font-mono text-xs text-neutral-400">/{product.slug}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        product.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-neutral-100 text-neutral-600"
                      }`}
                    >
                      {product.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    分类：{product.category?.name ?? "未分类"} · {product.subtitle ?? "无副标题"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {product.status !== "ACTIVE" ? (
                    <button
                      type="button"
                      onClick={() => handleToggleProductStatus(product.id, "ACTIVE")}
                      className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      上架
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleProductStatus(product.id, "DRAFT")}
                      className="rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-100"
                    >
                      下架为草稿
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setAddingPlanFor(addingPlanFor === product.id ? null : product.id)
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新增套餐
                  </button>
                </div>
              </div>

              {addingPlanFor === product.id && (
                <form
                  onSubmit={(e) => handleCreatePlan(e, product.id)}
                  className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-3"
                >
                  <div className="text-xs font-semibold text-neutral-700">
                    为「{product.title}」添加订阅套餐
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <input
                      required
                      value={planCode}
                      onChange={(e) => setPlanCode(e.target.value)}
                      placeholder="唯一编码（如 CURSOR-1M）"
                      className="rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      required
                      value={planTitle}
                      onChange={(e) => setPlanTitle(e.target.value)}
                      placeholder="套餐名称（如 月付 Pro）"
                      className="rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={planPriceYuan}
                      onChange={(e) => setPlanPriceYuan(e.target.value)}
                      placeholder="售价（元）"
                      className="rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={planCycle}
                      onChange={(e) =>
                        setPlanCycle(
                          e.target.value as "ONE_TIME" | "MONTHLY" | "QUARTERLY" | "YEARLY"
                        )
                      }
                      className="rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="MONTHLY">按月订阅</option>
                      <option value="QUARTERLY">按季订阅</option>
                      <option value="YEARLY">按年订阅</option>
                      <option value="ONE_TIME">一次性买断</option>
                    </select>
                    <select
                      value={planDelivery}
                      onChange={(e) =>
                        setPlanDelivery(
                          e.target.value as "AUTO_KEY" | "SUBSCRIPTION" | "MANUAL_FULFILLMENT"
                        )
                      }
                      className="rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="AUTO_KEY">付款秒发卡密 (AUTO_KEY)</option>
                      <option value="SUBSCRIPTION">即时开通订阅 (SUBSCRIPTION)</option>
                      <option value="MANUAL_FULFILLMENT">人工直充履约 (MANUAL)</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={planDays}
                      onChange={(e) => setPlanDays(e.target.value)}
                      placeholder="有效天数（可留空）"
                      className="rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-xs text-neutral-600">
                      <input
                        type="checkbox"
                        checked={planRequiresAccount}
                        onChange={(e) => setPlanRequiresAccount(e.target.checked)}
                      />
                      下单时要求买家填写目标账号邮箱（人工代充适用）
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-md bg-neutral-900 px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      确认添加套餐
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-neutral-400">
                    <tr>
                      <th className="py-2 pr-4 font-medium">套餐编码 / 名称</th>
                      <th className="py-2 pr-4 font-medium">周期 / 履约</th>
                      <th className="py-2 pr-4 font-medium">售价</th>
                      <th className="py-2 pr-4 font-medium">卡密池 / 订单数</th>
                      <th className="py-2 font-medium text-right">状态操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {product.plans.map((pl) => (
                      <tr key={pl.id}>
                        <td className="py-2.5 pr-4">
                          <div className="font-medium text-neutral-900">{pl.title}</div>
                          <div className="font-mono text-[11px] text-neutral-400">{pl.planCode}</div>
                        </td>
                        <td className="py-2.5 pr-4 text-neutral-600">
                          {BILLING_CYCLE_LABELS[pl.billingCycle]} ·{" "}
                          {DELIVERY_TYPE_LABELS[pl.deliveryType]}
                        </td>
                        <td className="py-2.5 pr-4">
                          {editingPricePlanId === pl.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="0.01"
                                value={editingPriceYuan}
                                onChange={(e) => setEditingPriceYuan(e.target.value)}
                                className="w-20 rounded border border-indigo-400 px-1.5 py-0.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSavePrice(pl.id)}
                                className="rounded bg-indigo-600 px-2 py-0.5 text-white"
                              >
                                保存
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPricePlanId(null)}
                                className="text-neutral-400"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPricePlanId(pl.id);
                                setEditingPriceYuan((pl.priceCents / 100).toFixed(2));
                              }}
                              className="font-semibold text-neutral-900 underline decoration-dotted hover:text-indigo-600"
                              title="点击快速调价"
                            >
                              {formatPrice(pl.priceCents)}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-neutral-600">
                          {pl.deliveryType === "AUTO_KEY"
                            ? `可用 ${pl.availableKeyCount} / 总 ${pl.totalKeyCount}`
                            : "-"}{" "}
                          · 订单 {pl.orderCount}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleTogglePlanActive(pl.id, pl.isActive)}
                            className={`rounded px-2 py-0.5 font-medium ${
                              pl.isActive
                                ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "bg-neutral-100 text-neutral-500 hover:bg-neutral-200"
                            }`}
                          >
                            {pl.isActive ? "在售（点击停售）" : "已停售（点击启用）"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
