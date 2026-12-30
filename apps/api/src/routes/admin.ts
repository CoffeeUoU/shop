import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import {
  adminAuditQuerySchema,
  adminCreatePlanSchema,
  adminCreateProductSchema,
  adminImportKeysSchema,
  adminKeysQuerySchema,
  adminManualFulfillSchema,
  adminOrdersQuerySchema,
  adminRefundOrderSchema,
  adminUpdatePlanSchema,
  adminUpdateProductSchema,
  idParamSchema,
  orderNoParamSchema,
} from "@shop/shared";
import { requireAdmin } from "../middleware/auth";
import {
  createAdminPlan,
  createAdminProduct,
  fulfillManualOrder,
  getAdminOverview,
  importPlanKeys,
  listAdminAuditLogs,
  listAdminCategories,
  listAdminKeys,
  listAdminOrders,
  listAdminProducts,
  refundAdminOrder,
  updateAdminPlan,
  updateAdminProduct,
  voidAdminKey,
} from "../services/admin.service";

function getClientIp(headerVal: string | undefined): string | undefined {
  return headerVal?.split(",")[0]?.trim() || undefined;
}

export const adminRoutes = new Hono()
  .use("*", requireAdmin)
  .get("/overview", async (c) => {
    const overview = await getAdminOverview();
    return c.json({ data: overview });
  })
  .get("/categories", async (c) => {
    const categories = await listAdminCategories();
    return c.json({ data: categories });
  })
  .get("/products", async (c) => {
    const products = await listAdminProducts();
    return c.json({ data: products });
  })
  .post("/products", zValidator("json", adminCreateProductSchema), async (c) => {
    const session = c.get("session");
    const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
    const product = await createAdminProduct(c.req.valid("json"), {
      actorUserId: session.userId,
      ip,
    });
    return c.json({ data: product }, 201);
  })
  .patch(
    "/products/:id",
    zValidator("param", idParamSchema),
    zValidator("json", adminUpdateProductSchema),
    async (c) => {
      const session = c.get("session");
      const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
      const { id } = c.req.valid("param");
      const updated = await updateAdminProduct(id, c.req.valid("json"), {
        actorUserId: session.userId,
        ip,
      });
      return c.json({ data: updated });
    }
  )
  .post("/plans", zValidator("json", adminCreatePlanSchema), async (c) => {
    const session = c.get("session");
    const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
    const plan = await createAdminPlan(c.req.valid("json"), {
      actorUserId: session.userId,
      ip,
    });
    return c.json({ data: plan }, 201);
  })
  .patch(
    "/plans/:id",
    zValidator("param", idParamSchema),
    zValidator("json", adminUpdatePlanSchema),
    async (c) => {
      const session = c.get("session");
      const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
      const { id } = c.req.valid("param");
      const updated = await updateAdminPlan(id, c.req.valid("json"), {
        actorUserId: session.userId,
        ip,
      });
      return c.json({ data: updated });
    }
  )
  .get("/keys", zValidator("query", adminKeysQuerySchema), async (c) => {
    const result = await listAdminKeys(c.req.valid("query"));
    return c.json({ data: result.items, pagination: result.pagination });
  })
  .post(
    "/plans/:id/keys/import",
    zValidator("param", idParamSchema),
    zValidator("json", adminImportKeysSchema),
    async (c) => {
      const session = c.get("session");
      const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
      const { id } = c.req.valid("param");
      const result = await importPlanKeys(id, c.req.valid("json"), {
        actorUserId: session.userId,
        ip,
      });
      return c.json({ data: result }, 201);
    }
  )
  .post("/keys/:id/void", zValidator("param", idParamSchema), async (c) => {
    const session = c.get("session");
    const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
    const { id } = c.req.valid("param");
    const result = await voidAdminKey(id, { actorUserId: session.userId, ip });
    return c.json({ data: result });
  })
  .get("/orders", zValidator("query", adminOrdersQuerySchema), async (c) => {
    const result = await listAdminOrders(c.req.valid("query"));
    return c.json({ data: result.items, pagination: result.pagination });
  })
  .post(
    "/orders/:orderNo/fulfill",
    zValidator("param", orderNoParamSchema),
    zValidator("json", adminManualFulfillSchema),
    async (c) => {
      const session = c.get("session");
      const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
      const { orderNo } = c.req.valid("param");
      const result = await fulfillManualOrder(orderNo, c.req.valid("json"), {
        actorUserId: session.userId,
        ip,
      });
      return c.json({ data: result });
    }
  )
  .post(
    "/orders/:orderNo/refund",
    zValidator("param", orderNoParamSchema),
    zValidator("json", adminRefundOrderSchema),
    async (c) => {
      const session = c.get("session");
      const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
      const { orderNo } = c.req.valid("param");
      const result = await refundAdminOrder(orderNo, c.req.valid("json"), {
        actorUserId: session.userId,
        ip,
      });
      return c.json({ data: result });
    }
  )
  .get("/audit-logs", zValidator("query", adminAuditQuerySchema), async (c) => {
    const result = await listAdminAuditLogs(c.req.valid("query"));
    return c.json({ data: result.items, pagination: result.pagination });
  });
