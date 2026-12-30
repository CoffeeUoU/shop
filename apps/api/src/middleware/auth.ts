import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { SESSION_COOKIE_NAME, verifySessionToken, type SessionPayload } from "../lib/auth";

export type AuthVariables = {
  session: SessionPayload;
};

function extractToken(authHeader: string | undefined, cookieToken: string | undefined): string | null {
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return cookieToken ?? null;
}

export const requireAuth: MiddlewareHandler<{ Variables: AuthVariables }> = async (c, next) => {
  const token = extractToken(c.req.header("authorization"), getCookie(c, SESSION_COOKIE_NAME));
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const session = await verifySessionToken(token);
  if (!session) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }
  c.set("session", session);
  await next();
};

export const requireAdmin: MiddlewareHandler<{ Variables: AuthVariables }> = async (c, next) => {
  const token = extractToken(c.req.header("authorization"), getCookie(c, SESSION_COOKIE_NAME));
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const session = await verifySessionToken(token);
  if (!session) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }
  if (session.role !== "ADMIN") {
    return c.json({ error: "Forbidden: admin role required" }, 403);
  }
  c.set("session", session);
  await next();
};
