import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { orderNoParamSchema } from "@shop/shared";
import { requireAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";
import { listUserSubscriptions, revealOrderDelivery } from "../services/order.service";

const revealRateLimit = rateLimit({
  windowSeconds: 60,
  maxRequests: 20,
  keyPrefix: "shop:delivery:reveal",
});

export const meRoutes = new Hono()
  .use("*", requireAuth)
  .get("/subscriptions", async (c) => {
    const session = c.get("session");
    const subscriptions = await listUserSubscriptions(session.userId);
    return c.json({ data: subscriptions });
  })
  .get(
    "/deliveries/:orderNo",
    revealRateLimit,
    zValidator("param", orderNoParamSchema),
    async (c) => {
      const session = c.get("session");
      const { orderNo } = c.req.valid("param");
      const result = await revealOrderDelivery(session.userId, orderNo);
      return c.json({ data: result });
    }
  );
