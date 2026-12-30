import { Hono } from "hono";
import { prisma } from "@shop/db";
import { redis } from "../lib/redis";

export const healthRoutes = new Hono().get("/", async (c) => {
  const checks = {
    postgres: false,
    redis: false,
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.postgres = true;
  } catch {
    checks.postgres = false;
  }

  try {
    if (redis.status === "wait") {
      await redis.connect();
    }
    checks.redis = (await redis.ping()) === "PONG";
  } catch {
    checks.redis = false;
  }

  const ok = checks.postgres && checks.redis;

  return c.json(
    {
      status: ok ? ("ok" as const) : ("degraded" as const),
      service: "@shop/api",
      checks,
      timestamp: new Date().toISOString(),
    },
    ok ? 200 : 503
  );
});
