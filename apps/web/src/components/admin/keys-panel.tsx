"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload, Check, AlertCircle, Loader2, Ban } from "lucide-react";
import { browserApiClient } from "@/lib/api-client";

const KEY_STATUS_LABELS: Record<string, string> = {
  AVAILABLE: "可用",
  RESERVED: "预占中",
  DELIVERED: "已发放",
  VOID: "已作废",
};

export function AdminKeysPanel() {
  const queryClient = useQueryClient();

  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [rawText, setRawText] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const { data: products = [] } = useQuery({
    queryKey: ["admin", "products"],
    queryFn: async () => {
      const res = await browserApiClient.api.admin.products.$get();
      if (!res.ok) return [];
      const json = await res.json();
      return json.data;
    },
  });

  const autoKeyPlans = products.flatMap((p) =>
    p.plans
      .filter((pl) => pl.deliveryType === "AUTO_KEY")
      .map((pl) => ({
        id: pl.id,
        label: `${p.title} - ${pl.title} (${pl.planCode} · 余 ${pl.availableKeyCount})`,
      }))
  );

  const activePlanId = selectedPlanId || autoKeyPlans[0]?.id || "";

  const { data: keysRes, isLoading } = useQuery({
    queryKey: ["admin", "keys", filterStatus],
    queryFn: async () => {
      const res = await browserApiClient.api.admin.keys.$get({
        query: {
          ...(filterStatus
            ? { status: filterStatus as "AVAILABLE" | "RESERVED" | "DELIVERED" | "VOID" }
            : {}),
          pageSize: "50",
        },
      });
      if (!res.ok) return { data: [], pagination: { total: 0 } };
      return res.json();
    },
  });

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setResultMsg(null);

    if (!activePlanId) {
      setResultMsg({ type: "err", text: "请先选择一个 AUTO_KEY 类型的套餐" });
      return;
    }

    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setResultMsg({ type: "err", text: "请输入至少一条卡密（每行一条）" });
      return;
    }

    setImporting(true);
    try {
      const res = await browserApiClient.api.admin.plans[":id"].keys.import.$post({
        param: { id: activePlanId },
        json: { keys: lines },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setResultMsg({ type: "err", text: err.error || "导入失败" });
        return;
      }
      const json = await res.json();
      setRawText("");
      setResultMsg({
        type: "ok",
        text: `导入完成：共提交 ${json.data.submitted} 条，成功加密入库 ${json.data.imported} 条，自动去重 ${json.data.duplicated} 条`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "keys"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "products"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "overview"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
      ]);
    } finally {
      setImporting(false);
    }
  }

  async function handleVoidKey(keyId: string) {
    const res = await browserApiClient.api.admin.keys[":id"].void.$post({
      param: { id: keyId },
    });
    if (res.ok) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "keys"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "products"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "overview"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
      ]);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleImport} className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">批量加密导入卡密池</h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            每行一条卡密 / 兑换码 / API Key；服务端使用 AES-256-GCM 加密入库并按 SHA-256 指纹自动去重，绝不明文落库。
          </p>
        </div>

        <div className="grid gap-3">
          <select
            value={activePlanId}
            onChange={(e) => setSelectedPlanId(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
          >
            {autoKeyPlans.length === 0 ? (
              <option value="">暂无 AUTO_KEY 套餐</option>
            ) : (
              autoKeyPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))
            )}
          </select>

          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={"每行粘贴一条卡密，例如：\nPXF-1M-NEW-0001\nPXF-1M-NEW-0002"}
            className="w-full rounded-lg border border-neutral-200 p-3 font-mono text-xs outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {resultMsg && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
              resultMsg.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {resultMsg.type === "ok" ? (
              <Check className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{resultMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={importing || !activePlanId}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:bg-neutral-300"
        >
          {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          加密导入卡密
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-5 py-3.5">
          <div className="text-sm font-semibold text-neutral-900">
            卡密池记录（脱敏展示 · 共 {keysRes?.pagination?.total ?? 0} 条）
          </div>
          <div className="flex gap-1.5 text-xs">
            {["", "AVAILABLE", "DELIVERED", "VOID"].map((st) => (
              <button
                key={st || "ALL"}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`rounded-full px-3 py-1 font-medium ${
                  filterStatus === st
                    ? "bg-neutral-900 text-white"
                    : "border border-neutral-200 text-neutral-600 hover:bg-neutral-100"
                }`}
              >
                {st ? KEY_STATUS_LABELS[st] : "全部"}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="py-10 text-center text-xs text-neutral-400">加载卡密池...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 text-neutral-500">
                <tr>
                  <th className="px-5 py-3 font-medium">脱敏指纹</th>
                  <th className="px-5 py-3 font-medium">所属套餐</th>
                  <th className="px-5 py-3 font-medium">状态</th>
                  <th className="px-5 py-3 font-medium">绑定订单 / 买家</th>
                  <th className="px-5 py-3 font-medium text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {(keysRes?.data ?? []).map((item) => (
                  <tr key={item.id} className="hover:bg-neutral-50">
                    <td className="px-5 py-3 font-mono text-neutral-700">
                      {item.maskedFingerprint}
                    </td>
                    <td className="px-5 py-3">
                      <div className="font-medium text-neutral-900">{item.productTitle}</div>
                      <div className="text-neutral-500">
                        {item.planTitle} ({item.planCode})
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          item.status === "AVAILABLE"
                            ? "bg-emerald-50 text-emerald-700"
                            : item.status === "DELIVERED"
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-neutral-100 text-neutral-500"
                        }`}
                      >
                        {KEY_STATUS_LABELS[item.status] ?? item.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-neutral-600">
                      {item.orderNo ? `${item.orderNo} (${item.buyerEmail ?? "-"})` : "-"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {item.status === "AVAILABLE" && (
                        <button
                          type="button"
                          onClick={() => handleVoidKey(item.id)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-red-600 hover:bg-red-50"
                        >
                          <Ban className="h-3 w-3" />
                          作废
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
