import { serve } from "@hono/node-server";
import { prisma } from "@shop/db";
import { app } from "./app";
import { env } from "./lib/env";
import { logger } from "./lib/logger";
import { redis } from "./lib/redis";

const server = serve(
  {
    fetch: app.fetch,
    port: env.API_PORT,
  },
  (info) => {
    logger.info({ port: info.port, env: env.NODE_ENV }, "@shop/api server listening");
  }
);

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down @shop/api...");
  server.close();
  await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
