import { Hono } from "hono";
import { getAdminOverview } from "../services/admin.service";

export const adminRoutes = new Hono().get("/overview", async (c) => {
  const overview = await getAdminOverview();
  return c.json({ data: overview });
});
