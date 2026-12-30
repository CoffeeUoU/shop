import { z } from "zod";

export const idParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const adminCreateProductSchema = z.object({
  title: z.string().trim().min(1, "请输入产品名称").max(120),
  slug: z
    .string()
    .trim()
    .min(2, "请输入合法 URL 标识（slug）")
    .max(100)
    .regex(/^[a-z0-9-]+$/, "slug 只能包含小写字母、数字和连字符"),
  subtitle: z.string().trim().max(200).optional(),
  description: z.string().trim().max(5000).optional(),
  categoryId: z.string().trim().min(1).nullable().optional(),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("DRAFT"),
  sortOrder: z.coerce.number().int().default(0),
});

export type AdminCreateProductInput = z.infer<typeof adminCreateProductSchema>;

export const adminUpdateProductSchema = adminCreateProductSchema.partial();

export type AdminUpdateProductInput = z.infer<typeof adminUpdateProductSchema>;

export const adminCreatePlanSchema = z.object({
  productId: z.string().trim().min(1, "请选择所属产品"),
  planCode: z
    .string()
    .trim()
    .min(2, "请输入唯一套餐编码")
    .max(60)
    .regex(/^[A-Za-z0-9_-]+$/, "套餐编码只能包含字母、数字、下划线和连字符"),
  title: z.string().trim().min(1, "请输入套餐名称").max(100),
  billingCycle: z.enum(["ONE_TIME", "MONTHLY", "QUARTERLY", "YEARLY"]).default("MONTHLY"),
  durationDays: z.coerce.number().int().min(1).max(3650).nullable().optional(),
  deliveryType: z.enum(["AUTO_KEY", "SUBSCRIPTION", "MANUAL_FULFILLMENT"]).default("AUTO_KEY"),
  priceCents: z.coerce.number().int().min(1, "售价必须大于 0 分"),
  compareAtCents: z.coerce.number().int().min(1).nullable().optional(),
  quotaAmount: z.coerce.number().int().min(1).nullable().optional(),
  maxPerUser: z.coerce.number().int().min(1).max(999).nullable().optional(),
  requiresAccountInput: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
});

export type AdminCreatePlanInput = z.infer<typeof adminCreatePlanSchema>;

export const adminUpdatePlanSchema = adminCreatePlanSchema.omit({ productId: true }).partial();

export type AdminUpdatePlanInput = z.infer<typeof adminUpdatePlanSchema>;

export const adminImportKeysSchema = z.object({
  keys: z
    .array(z.string().trim().min(1, "卡密不能为空").max(1000))
    .min(1, "至少导入 1 条卡密")
    .max(500, "单次最多导入 500 条卡密"),
});

export type AdminImportKeysInput = z.infer<typeof adminImportKeysSchema>;

export const adminKeysQuerySchema = z.object({
  planId: z.string().trim().min(1).optional(),
  status: z.enum(["AVAILABLE", "RESERVED", "DELIVERED", "VOID"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type AdminKeysQuery = z.infer<typeof adminKeysQuerySchema>;

export const adminOrdersQuerySchema = z.object({
  status: z
    .enum([
      "PENDING_PAYMENT",
      "PAID",
      "FULFILLING",
      "FULFILLED",
      "FAILED",
      "CANCELLED",
      "REFUNDED",
    ])
    .optional(),
  q: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;

export const adminManualFulfillSchema = z.object({
  credential: z.string().trim().min(1, "请填写履约凭证、兑换码或升级回执").max(2000),
  note: z.string().trim().max(500).optional(),
});

export type AdminManualFulfillInput = z.infer<typeof adminManualFulfillSchema>;

export const adminRefundOrderSchema = z.object({
  reason: z.string().trim().min(1, "请填写退款原因").max(500),
  revokeSubscription: z.boolean().default(true),
});

export type AdminRefundOrderInput = z.infer<typeof adminRefundOrderSchema>;

export const adminAuditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

export type AdminAuditQuery = z.infer<typeof adminAuditQuerySchema>;

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  CREATE_PRODUCT: "新建产品",
  UPDATE_PRODUCT: "修改产品",
  CREATE_PLAN: "新建套餐",
  UPDATE_PLAN: "修改套餐/调价",
  IMPORT_KEYS: "批量导入卡密",
  VOID_KEY: "作废卡密",
  MANUAL_FULFILL: "人工履约发货",
  REFUND_ORDER: "订单退款",
};
