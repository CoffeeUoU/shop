"use client";

import { useState } from "react";
import { ShoppingBag, Check } from "lucide-react";
import { formatPrice } from "@shop/shared";

export interface SkuOption {
  id: string;
  skuCode: string;
  title: string;
  priceCents: number;
  compareAtCents: number | null;
  stock: number;
}

export function ProductSkuSelector({ skus }: { skus: SkuOption[] }) {
  const [selectedId, setSelectedId] = useState<string>(skus[0]?.id ?? "");
  const [quantity, setQuantity] = useState<number>(1);
  const [notice, setNotice] = useState<string | null>(null);

  const activeSku = skus.find((s) => s.id === selectedId) ?? skus[0];

  if (!activeSku) {
    return <p className="text-sm text-neutral-500">当前商品暂无可售规格。</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-baseline gap-3">
        <span className="text-3xl font-bold text-neutral-900">
          {formatPrice(activeSku.priceCents)}
        </span>
        {activeSku.compareAtCents && (
          <span className="text-sm text-neutral-400 line-through">
            {formatPrice(activeSku.compareAtCents)}
          </span>
        )}
        <span className="ml-auto text-xs text-neutral-500">
          SKU: {activeSku.skuCode} · 库存 {activeSku.stock} 件
        </span>
      </div>

      <div>
        <div className="mb-2 text-sm font-medium text-neutral-700">选择规格</div>
        <div className="flex flex-wrap gap-2">
          {skus.map((sku) => {
            const isSelected = sku.id === activeSku.id;
            return (
              <button
                key={sku.id}
                type="button"
                onClick={() => {
                  setSelectedId(sku.id);
                  setQuantity(1);
                  setNotice(null);
                }}
                className={`rounded-lg border px-4 py-2 text-sm font-medium transition ${
                  isSelected
                    ? "border-neutral-900 bg-neutral-900 text-white"
                    : "border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400"
                }`}
              >
                {sku.title}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center rounded-lg border border-neutral-200 bg-white">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="px-3 py-2 text-sm font-medium text-neutral-600 hover:text-neutral-900"
          >
            -
          </button>
          <span className="w-10 text-center text-sm font-medium">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(Math.max(1, activeSku.stock), q + 1))}
            className="px-3 py-2 text-sm font-medium text-neutral-600 hover:text-neutral-900"
          >
            +
          </button>
        </div>

        <button
          type="button"
          disabled={activeSku.stock <= 0}
          onClick={() =>
            setNotice(`已选择「${activeSku.title}」× ${quantity}（后续调用 POST /api/cart 即可落库）`)
          }
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-neutral-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-300"
        >
          <ShoppingBag className="h-4 w-4" />
          {activeSku.stock > 0 ? "加入购物车" : "暂时缺货"}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
}
