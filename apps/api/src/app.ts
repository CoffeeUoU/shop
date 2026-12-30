import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { env } from "./lib/env";
import { logger } from "./lib/logger";
import { rateLimit } from "./middleware/rate-limit";
import { healthRoutes } from "./routes/health";
import { productRoutes } from "./routes/products";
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
  logger.error({ err, path: c.req.path, method: c.req.method }, "Unhandled API error");
  return c.json({ error: "Internal server error" }, 500);
});

const routes = baseApp
  .route("/api/health", healthRoutes)
  .route("/api/products", productRoutes)
  .route("/api/admin", adminRoutes);

export { routes as app };
export type AppType = typeof routes;
