import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { env } from "./lib/env";
import { logger } from "./lib/logger";
import { rateLimit } from "./middleware/rate-limit";
import { ServiceError } from "./services/auth.service";
import { healthRoutes } from "./routes/health";
import { authRoutes } from "./routes/auth";
import { productRoutes } from "./routes/products";
import { orderRoutes } from "./routes/orders";
import { paymentRoutes } from "./routes/payments";
import { meRoutes } from "./routes/me";
import { adminRoutes } from "./routes/admin";

const allowedOrigins = env.CORS_ORIGIN.split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const baseApp = new Hono();

baseApp.use("*", secureHeaders());
baseApp.use(
  "/api/*",
  cors({
    origin: allowedOrigins,
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);
baseApp.use(
  "/api/*",
  rateLimit({
    windowSeconds: 60,
    maxRequests: 120,
    keyPrefix: "shop:api",
  })
);

baseApp.onError((err, c) => {
  if (err instanceof ServiceError) {
    return c.json({ error: err.message }, err.status);
  }
  logger.error({ err, path: c.req.path, method: c.req.method }, "Unhandled API error");
  return c.json({ error: "服务器内部错误，请稍后重试" }, 500);
});

const routes = baseApp
  .route("/api/health", healthRoutes)
  .route("/api/auth", authRoutes)
  .route("/api/products", productRoutes)
  .route("/api/orders", orderRoutes)
  .route("/api/payments", paymentRoutes)
  .route("/api/me", meRoutes)
  .route("/api/admin", adminRoutes);

export { routes as app };
export type AppType = typeof routes;
