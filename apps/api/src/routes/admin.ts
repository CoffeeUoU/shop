import { Hono } from "hono";
import { requireAdmin } from "../middleware/auth";
import { getAdminOverview } from "../services/admin.service";

export const adminRoutes = new Hono()
  .use("*", requireAdmin)
  .get("/overview", async (c) => {
    const overview = await getAdminOverview();
    return c.json({ data: overview });
  });
