"use client";

import { useQuery } from "@tanstack/react-query";
import { AUDIT_ACTION_LABELS } from "@shop/shared";
import { browserApiClient } from "@/lib/api-client";

export function AdminAuditLogsPanel() {
  const { data: logsRes, isLoading } = useQuery({
    queryKey: ["admin", "audit-logs"],
    queryFn: async () => {
      const res = await browserApiClient.api.admin["audit-logs"].$get({
        query: { pageSize: "50" },
      });
      if (!res.ok) return { data: [], pagination: { total: 0 } };
      return res.json();
    },
  });

  if (isLoading) {
    return <div className="py-10 text-center text-xs text-neutral-400">加载审计日志...</div>;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
      <div className="border-b border-neutral-200 px-5 py-3.5 text-sm font-semibold text-neutral-900">
        后台敏感操作审计日志（共 {logsRes?.pagination?.total ?? 0} 条）
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-neutral-50 text-neutral-500">
            <tr>
              <th className="px-5 py-3 font-medium">时间</th>
              <th className="px-5 py-3 font-medium">操作人</th>
              <th className="px-5 py-3 font-medium">动作</th>
              <th className="px-5 py-3 font-medium">目标</th>
              <th className="px-5 py-3 font-medium">明细</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {(logsRes?.data ?? []).length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-neutral-400">
                  暂无审计日志记录
                </td>
              </tr>
            ) : (
              (logsRes?.data ?? []).map((log) => (
                <tr key={log.id} className="hover:bg-neutral-50">
                  <td className="whitespace-nowrap px-5 py-3 text-neutral-500">
                    {new Date(log.createdAt).toLocaleString("zh-CN")}
                  </td>
                  <td className="px-5 py-3 text-neutral-700">{log.actor.email}</td>
                  <td className="px-5 py-3">
                    <span className="rounded bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">
                      {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-mono text-neutral-600">
                    {log.targetType}:{log.targetId}
                  </td>
                  <td className="max-w-md truncate px-5 py-3 font-mono text-[11px] text-neutral-500">
                    {log.detail ? JSON.stringify(log.detail) : "-"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
