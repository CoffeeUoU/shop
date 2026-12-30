"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, KeyRound, ShieldCheck, LogOut, User } from "lucide-react";
import { browserApiClient } from "@/lib/api-client";

interface SiteHeaderProps {
  storeName: string;
}

export function SiteHeader({ storeName }: SiteHeaderProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: user } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const res = await browserApiClient.api.auth.me.$get();
      if (!res.ok) return null;
      const json = await res.json();
      return json.data.user;
    },
    retry: false,
  });

  async function handleLogout() {
    await browserApiClient.api.auth.logout.$post();
    queryClient.setQueryData(["auth", "me"], null);
    router.refresh();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 text-lg font-semibold tracking-tight text-neutral-900"
        >
          <Sparkles className="h-5 w-5 text-indigo-600" />
          <span>{storeName}</span>
        </Link>

        <nav className="flex items-center gap-4 text-sm font-medium text-neutral-600 sm:gap-6">
          <Link href="/" className="transition hover:text-neutral-900">
            AI 订阅商城
          </Link>

          <Link
            href="/account"
            className="flex items-center gap-1.5 transition hover:text-neutral-900"
          >
            <KeyRound className="h-4 w-4" />
            <span>我的权益</span>
          </Link>

          {user?.role === "ADMIN" && (
            <Link
              href="/admin"
              className="flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-indigo-700 transition hover:bg-indigo-100"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>管理后台</span>
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-3 border-l border-neutral-200 pl-4">
              <span className="hidden items-center gap-1.5 text-xs text-neutral-500 sm:flex">
                <User className="h-3.5 w-3.5" />
                {user.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
              >
                <LogOut className="h-3.5 w-3.5" />
                退出
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
              >
                登录
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-neutral-900 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-neutral-800"
              >
                注册
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
