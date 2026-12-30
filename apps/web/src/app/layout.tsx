import type { Metadata } from "next";
import { AppProviders } from "@/components/providers";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "CoffeeUoU AI Store";

export const metadata: Metadata = {
  title: {
    default: storeName,
    template: `%s | ${storeName}`,
  },
  description: "自营 AI 订阅与数字权益线上商城（付款秒发加密卡密、即时开通订阅、人工代充履约）",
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
          <SiteHeader storeName={storeName} />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-neutral-200 bg-white py-8 text-center text-xs text-neutral-500">
            <div className="mx-auto max-w-6xl px-4">
              <p>
                {storeName} · 自营 AI 订阅商城（前后端分离：Next.js + Hono API + PostgreSQL + Redis）
              </p>
            </div>
          </footer>
        </AppProviders>
      </body>
    </html>
  );
}
