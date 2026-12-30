import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { createOrderSchema, orderNoParamSchema } from "@shop/shared";
import { requireAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";
import {
  cancelUserOrder,
  createOrder,
  getUserOrderByNo,
  listUserOrders,
} from "../services/order.service";

const orderCreateLimit = rateLimit({
  windowSeconds: 60,
  maxRequests: 10,
  keyPrefix: "shop:order:create",
});

export const orderRoutes = new Hono()
  .use("*", requireAuth)
  .post("/", orderCreateLimit, zValidator("json", createOrderSchema), async (c) => {
    const session = c.get("session");
    const input = c.req.valid("json");
    const clientIp =
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || c.req.header("x-real-ip");
    const userAgent = c.req.header("user-agent");

    const order = await createOrder(session.userId, input, { clientIp, userAgent });
    return c.json({ data: order }, 201);
  })
  .get("/", async (c) => {
    const session = c.get("session");
    const orders = await listUserOrders(session.userId);
    return c.json({ data: orders });
  })
  .get("/:orderNo", zValidator("param", orderNoParamSchema), async (c) => {
    const session = c.get("session");
    const { orderNo } = c.req.valid("param");
    const order = await getUserOrderByNo(session.userId, orderNo);
    return c.json({ data: order });
  })
  .post("/:orderNo/cancel", zValidator("param", orderNoParamSchema), async (c) => {
    const session = c.get("session");
    const { orderNo } = c.req.valid("param");
    const result = await cancelUserOrder(session.userId, orderNo);
    return c.json({ data: result });
  });
