import { z } from "zod";

export const createOrderSchema = z.object({
  planId: z.string().trim().min(1, "请选择订阅套餐"),
  quantity: z.coerce.number().int().min(1).max(10).default(1),
  buyerAccount: z.string().trim().max(200).optional(),
  buyerNote: z.string().trim().max(500).optional(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const orderNoParamSchema = z.object({
  orderNo: z.string().trim().min(1),
});

export const mockPaySchema = z.object({
  orderNo: z.string().trim().min(1, "缺少订单号"),
});

export type MockPayInput = z.infer<typeof mockPaySchema>;
