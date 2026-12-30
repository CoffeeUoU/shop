import { Hono } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { zValidator } from "@hono/zod-validator";
import { loginSchema, registerSchema } from "@shop/shared";
import { SESSION_COOKIE_NAME } from "../lib/auth";
import { env } from "../lib/env";
import { requireAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";
import { getUserProfile, loginUser, registerUser } from "../services/auth.service";

const authRateLimit = rateLimit({
  windowSeconds: 60,
  maxRequests: 15,
  keyPrefix: "shop:auth",
});

function getClientIp(headerVal: string | undefined): string | undefined {
  return headerVal?.split(",")[0]?.trim() || undefined;
}

export const authRoutes = new Hono()
  .post("/register", authRateLimit, zValidator("json", registerSchema), async (c) => {
    const input = c.req.valid("json");
    const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
    const { user, token } = await registerUser(input, ip);

    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return c.json({ data: { user } }, 201);
  })
  .post("/login", authRateLimit, zValidator("json", loginSchema), async (c) => {
    const input = c.req.valid("json");
    const ip = getClientIp(c.req.header("x-forwarded-for") || c.req.header("x-real-ip"));
    const { user, token } = await loginUser(input, ip);

    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return c.json({ data: { user } });
  })
  .post("/logout", (c) => {
    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
    return c.json({ data: { ok: true } });
  })
  .get("/me", requireAuth, async (c) => {
    const session = c.get("session");
    const user = await getUserProfile(session.userId);
    if (!user) {
      return c.json({ error: "User not found" }, 404);
    }
    return c.json({ data: { user } });
  });
