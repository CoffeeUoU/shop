import crypto from "node:crypto";
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { mockPaySchema } from "@shop/shared";
import { env } from "../lib/env";
import { requireAuth } from "../middleware/auth";
import { getUserOrderByNo, processPaymentAndFulfill } from "../services/order.service";

export const paymentRoutes = new Hono().post(
  "/mock/pay",
  requireAuth,
  zValidator("json", mockPaySchema),
  async (c) => {
    if (!env.ENABLE_MOCK_PAYMENT) {
      return c.json({ error: "Mock payment is disabled in this environment" }, 403);
    }

    const session = c.get("session");
    const { orderNo } = c.req.valid("json");

    // Verify ownership before mocking payment
    const order = await getUserOrderByNo(session.userId, orderNo);

    const result = await processPaymentAndFulfill(order.orderNo, {
      provider: "MOCK",
      transactionId: `MOCK-TX-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
      amountCents: order.totalCents,
      rawPayload: { simulatedBy: session.email },
    });

    return c.json({ data: result });
  }
);
