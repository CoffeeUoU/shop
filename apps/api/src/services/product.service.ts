import { prisma } from "@shop/db";
import type { ProductListQuery } from "@shop/shared";

export async function listCategories() {
  return prisma.category.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      sortOrder: true,
    },
    orderBy: { sortOrder: "asc" },
  });
}

export async function listActiveProducts(query: ProductListQuery) {
  const { category, q, page, pageSize } = query;

  const where = {
    status: "ACTIVE" as const,
    ...(category ? { category: { slug: category } } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" as const } },
            { subtitle: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      select: {
        id: true,
        title: true,
        slug: true,
        subtitle: true,
        images: true,
        category: { select: { id: true, name: true, slug: true } },
        skus: {
          where: { isActive: true },
          orderBy: { priceCents: "asc" },
          select: {
            id: true,
            skuCode: true,
            title: true,
            priceCents: true,
            compareAtCents: true,
            stock: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

export async function getActiveProductBySlug(slug: string) {
  return prisma.product.findFirst({
    where: {
      slug,
      status: "ACTIVE",
    },
    select: {
      id: true,
      title: true,
      slug: true,
      subtitle: true,
      description: true,
      images: true,
      category: { select: { id: true, name: true, slug: true } },
      skus: {
        where: { isActive: true },
        orderBy: { priceCents: "asc" },
        select: {
          id: true,
          skuCode: true,
          title: true,
          attributes: true,
          priceCents: true,
          compareAtCents: true,
          stock: true,
        },
      },
    },
  });
}
