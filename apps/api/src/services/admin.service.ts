import { prisma } from "@shop/db";

export async function getAdminOverview() {
  const [productCount, skuCount, orderCount, userCount, recentProducts] = await Promise.all([
    prisma.product.count(),
    prisma.productSku.count(),
    prisma.order.count(),
    prisma.user.count(),
    prisma.product.findMany({
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        category: { select: { name: true } },
        skus: {
          orderBy: { priceCents: "asc" },
          select: { priceCents: true, stock: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  return {
    stats: {
      productCount,
      skuCount,
      orderCount,
      userCount,
    },
    recentProducts,
  };
}
