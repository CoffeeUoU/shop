import { z } from "zod";

export const productListQuerySchema = z.object({
  category: z.string().trim().min(1).optional(),
  q: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const productSlugParamSchema = z.object({
  slug: z.string().trim().min(1),
});

export const BILLING_CYCLE_LABELS = {
  ONE_TIME: "一次性买断",
  MONTHLY: "按月订阅",
  QUARTERLY: "按季订阅",
  YEARLY: "按年订阅",
} as const;

export const DELIVERY_TYPE_LABELS = {
  AUTO_KEY: "付款秒发卡密",
  SUBSCRIPTION: "即时开通订阅",
  MANUAL_FULFILLMENT: "人工直充履约",
} as const;

export const ORDER_STATUS_LABELS = {
  PENDING_PAYMENT: "待支付",
  PAID: "已支付",
  FULFILLING: "人工履约中",
  FULFILLED: "已完成交付",
  FAILED: "履约异常（待补发）",
  CANCELLED: "已取消",
  REFUNDED: "已退款",
} as const;

export const SUBSCRIPTION_STATUS_LABELS = {
  ACTIVE: "生效中",
  EXPIRING_SOON: "即将到期",
  EXPIRED: "已过期",
  REVOKED: "已回收",
} as const;
