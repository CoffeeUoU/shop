import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingBag, ShieldCheck, Store } from "lucide-react";
import { AppProviders } from "@/components/providers";
import "./globals.css";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "CoffeeUoU Shop";

export const metadata: Metadata = {
  title: {
    default: storeName,
    template: `%s | ${storeName}`,
  },
  description: "前后端彻底分离的 TypeScript 独立自营商城（Next.js + Hono + PostgreSQL + Redis）",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen flex flex-col bg-neutral-50 text-neutral-900 antialiased">
        <AppProviders>
          <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/90 backdrop-blur">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
              <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight text-neutral-900">
                <Store className="h-5 w-5 text-amber-700" />
                <span>{storeName}</span>
              </Link>

              <nav className="flex items-center gap-6 text-sm font-medium text-neutral-600">
                <Link href="/" className="transition hover:text-neutral-900">
                  全部商品
                </Link>
                <Link href="/cart" className="flex items-center gap-1.5 transition hover:text-neutral-900">
                  <ShoppingBag className="h-4 w-4" />
                  <span>购物车</span>
                </Link>
                <Link
                  href="/admin"
                  className="flex items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-1.5 text-neutral-700 transition hover:border-neutral-300 hover:bg-neutral-100"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>管理后台</span>
                </Link>
              </nav>
            </div>
          </header>

          <main className="flex-1">{children}</main>

          <footer className="border-t border-neutral-200 bg-white py-8 text-center text-xs text-neutral-500">
            <div className="mx-auto max-w-6xl px-4">
              <p>{storeName} · 前后端分离全栈商城（Next.js + Hono API + Prisma + PostgreSQL + Redis）</p>
            </div>
          </footer>
        </AppProviders>
      </body>
    </html>
  );
}
