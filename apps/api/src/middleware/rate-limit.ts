import type { MiddlewareHandler } from "hono";
import { redis } from "../lib/redis";

interface RateLimitOptions {
  windowSeconds: number;
  maxRequests: number;
  keyPrefix?: string;
}

export function rateLimit({
  windowSeconds,
  maxRequests,
  keyPrefix = "rl",
}: RateLimitOptions): MiddlewareHandler {
  return async (c, next) => {
    const forwarded = c.req.header("x-forwarded-for");
    const ip = forwarded?.split(",")[0]?.trim() || c.req.header("x-real-ip") || "unknown";
    const key = `${keyPrefix}:${ip}`;

    try {
      if (redis.status === "wait") {
        await redis.connect();
      }
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }
      const remaining = Math.max(0, maxRequests - count);
      c.header("X-RateLimit-Limit", String(maxRequests));
      c.header("X-RateLimit-Remaining", String(remaining));

      if (count > maxRequests) {
        return c.json({ error: "Too many requests, please retry later." }, 429);
      }
    } catch {
      // Fail-open if Redis is temporarily unavailable so normal traffic is not blocked
    }

    await next();
  };
}
