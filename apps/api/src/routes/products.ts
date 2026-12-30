import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { productListQuerySchema, productSlugParamSchema } from "@shop/shared";
import {
  getActiveProductBySlug,
  listActiveProducts,
  listCategories,
} from "../services/product.service";

export const productRoutes = new Hono()
  .get("/categories", async (c) => {
    const categories = await listCategories();
    return c.json({ data: categories });
  })
  .get("/", zValidator("query", productListQuerySchema), async (c) => {
    const query = c.req.valid("query");
    const result = await listActiveProducts(query);
    return c.json({
      data: result.items,
      pagination: result.pagination,
    });
  })
  .get("/:slug", zValidator("param", productSlugParamSchema), async (c) => {
    const { slug } = c.req.valid("param");
    const product = await getActiveProductBySlug(slug);
    if (!product) {
      return c.json({ error: "Product not found" }, 404);
    }
    return c.json({ data: product });
  });
