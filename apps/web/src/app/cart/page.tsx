import Link from "next/link";
import { ShoppingBag } from "lucide-react";

export default function CartPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold text-neutral-900">购物车</h1>
      <div className="mt-6 rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center">
        <ShoppingBag className="mx-auto h-10 w-10 text-neutral-300" />
        <p className="mt-4 text-sm font-medium text-neutral-700">购物车模块骨架已就绪</p>
        <p className="mt-1 text-xs text-neutral-500">
          后端 @shop/api 已准备好 PostgreSQL 的 Cart / CartItem / Order / Payment 表，下一步接入购物车与下单接口即可。
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800"
        >
          去逛逛商品
        </Link>
      </div>
    </div>
  );
}
