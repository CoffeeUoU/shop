"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Check, AlertCircle, Send, RotateCcw } from "lucide-react";
import { ORDER_STATUS_LABELS, formatPrice } from "@shop/shared";
import { browserApiClient } from "@/lib/api-client";

export function AdminOrdersPanel() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [activeFulfillOrderNo, setActiveFulfillOrderNo] = useState<string | null>(null);
  const [credential, setCredential] = useState("");
  const [fulfillNote, setFulfillNote] = useState("");
  const [activeRefundOrderNo, setActiveRefundOrderNo] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [revokeSub, setRevokeSub] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const { data: ordersRes, isLoading } = useQuery({
    queryKey: ["admin", "orders", statusFilter, searchQ],
    queryFn: async () => {
      const res = await browserApiClient.api.admin.orders.$get({
        query: {
          ...(statusFilter
            ? {
                status: statusFilter as
                  | "PENDING_PAYMENT"
                  | "PAID"
                  | "FULFILLING"
                  | "FULFILLED"
                  | "FAILED"
                  | "CANCELLED"
                  | "REFUNDED",
              }
            : {}),
          ...(searchQ.trim() ? { q: searchQ.trim() } : {}),
          pageSize: "30",
        },
      });
      if (!res.ok) return { data: [], pagination: { total: 0 } };
      return res.json();
    },
  });

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "orders"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "overview"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
    ]);
  }

  async function handleFulfill(e: React.FormEvent, orderNo: string) {
    e.preventDefault();
    setFeedback(null);
    const res = await browserApiClient.api.admin.orders[":orderNo"].fulfill.$post({
      param: { orderNo },
      json: { credential, note: fulfillNote || undefined },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setFeedback({ type: "err", text: err.error || "履约发货失败" });
      return;
    }
    setActiveFulfillOrderNo(null);
    setCredential("");
    setFulfillNote("");
    setFeedback({ type: "ok", text: `订单 ${orderNo} 已完成人工履约并加密交付凭证` });
    await refresh();
  }

  async function handleRefund(e: React.FormEvent, orderNo: string) {
    e.preventDefault();
    setFeedback(null);
    const res = await browserApiClient.api.admin.orders[":orderNo"].refund.$post({
      param: { orderNo },
      json: { reason: refundReason, revokeSubscription: revokeSub },
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setFeedback({ type: "err", text: err.error || "退款失败" });
      return;
    }
    const json = await res.json();
    setActiveRefundOrderNo(null);
    setRefundReason("");
    setFeedback({
      type: "ok",
      text: `订单 ${orderNo} 已标记退款${json.data.revokedSubscription ? "，并已自动回收对应订阅权益" : ""}`,
    });
    await refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {["", "FULFILLING", "FAILED", "FULFILLED", "PENDING_PAYMENT", "REFUNDED"].map((st) => (
            <button
              key={st || "ALL"}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3 py-1 font-medium ${
                statusFilter === st
                  ? "bg-neutral-900 text-white"
                  : "border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              {st ? ORDER_STATUS_LABELS[st as keyof typeof ORDER_STATUS_LABELS] : "全部订单"}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-neutral-400" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="搜索订单号或买家邮箱"
            className="rounded-lg border border-neutral-200 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-indigo-500"
          />
        </div>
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
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="space-y-3">
        {isLoading ? (
          <div className="rounded-xl border border-neutral-200 bg-white py-10 text-center text-xs text-neutral-400">
            加载订单列表...
          </div>
        ) : (ordersRes?.data ?? []).length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white py-10 text-center text-xs text-neutral-500">
            暂无符合条件的订单
          </div>
        ) : (
          (ordersRes?.data ?? []).map((order) => {
            const snap = (order.planSnapshot ?? {}) as {
              productTitle?: string;
              planTitle?: string;
            };
            const buyerInput = (order.buyerInput ?? null) as {
              account?: string;
              note?: string;
            } | null;
            const canFulfill = order.status === "FULFILLING" || order.status === "FAILED";
            const canRefund = ["PAID", "FULFILLING", "FULFILLED", "FAILED"].includes(order.status);

            return (
              <div
                key={order.id}
                className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-neutral-900">
                        {order.orderNo}
                      </span>
                      <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700">
                        {ORDER_STATUS_LABELS[order.status as keyof typeof ORDER_STATUS_LABELS] ??
                          order.status}
                      </span>
                      <span className="text-xs text-neutral-500">
                        买家：{order.user.email}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-neutral-900">
                      {snap.productTitle ?? "-"} · {snap.planTitle ?? "-"} × {order.quantity}
                    </div>
                    {buyerInput?.account && (
                      <div className="rounded bg-amber-50 px-2.5 py-1 text-xs text-amber-900">
                        待充账号：<strong>{buyerInput.account}</strong>
                        {buyerInput.note ? `（备注：${buyerInput.note}）` : ""}
                      </div>
                    )}
                  </div>

                  <div className="text-right space-y-2">
                    <div className="text-base font-bold text-neutral-900">
                      {formatPrice(order.totalCents)}
                    </div>
                    <div className="flex justify-end gap-2">
                      {canFulfill && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveFulfillOrderNo(
                              activeFulfillOrderNo === order.orderNo ? null : order.orderNo
                            );
                            setActiveRefundOrderNo(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          <Send className="h-3 w-3" />
                          回填发货
                        </button>
                      )}
                      {canRefund && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveRefundOrderNo(
                              activeRefundOrderNo === order.orderNo ? null : order.orderNo
                            );
                            setActiveFulfillOrderNo(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          退款
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {activeFulfillOrderNo === order.orderNo && (
                  <form
                    onSubmit={(e) => handleFulfill(e, order.orderNo)}
                    className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-indigo-900">
                      人工履约回填（加密交付给买家）
                    </div>
                    <input
                      required
                      value={credential}
                      onChange={(e) => setCredential(e.target.value)}
                      placeholder="填写官方升级回执号、补发卡密或登录凭证"
                      className="w-full rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      value={fulfillNote}
                      onChange={(e) => setFulfillNote(e.target.value)}
                      placeholder="履约说明（可选，例如：已完成 1 个月 Pro 升级）"
                      className="w-full rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveFulfillOrderNo(null)}
                        className="rounded px-2.5 py-1 text-xs text-neutral-500"
                      >
                        取消
                      </button>
                      <button
                        type="submit"
                        className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
                      >
                        确认发货并完成订单
                      </button>
                    </div>
                  </form>
                )}

                {activeRefundOrderNo === order.orderNo && (
                  <form
                    onSubmit={(e) => handleRefund(e, order.orderNo)}
                    className="rounded-lg border border-red-200 bg-red-50/50 p-3.5 space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-red-900">发起退款并记录审计</div>
                    <input
                      required
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="请输入退款原因（必填）"
                      className="w-full rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-xs text-neutral-700">
                        <input
                          type="checkbox"
                          checked={revokeSub}
                          onChange={(e) => setRevokeSub(e.target.checked)}
                        />
                        若为周期订阅，同步回收生效中的订阅权益
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveRefundOrderNo(null)}
                          className="rounded px-2.5 py-1 text-xs text-neutral-500"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          className="rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          确认退款
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
