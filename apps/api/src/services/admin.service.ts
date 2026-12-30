import { prisma } from "@shop/db";

export async function getAdminOverview() {
  const [
    productCount,
    planCount,
    orderCount,
    userCount,
    activeSubscriptionCount,
    pendingManualOrders,
    revenueAgg,
    autoKeyPlans,
    recentProducts,
  ] = await Promise.all([
    prisma.product.count(),
    prisma.productPlan.count(),
    prisma.order.count(),
    prisma.user.count(),
    prisma.subscription.count({
      where: { status: "ACTIVE", expiresAt: { gt: new Date() } },
    }),
    prisma.order.count({ where: { status: "FULFILLING" } }),
    prisma.order.aggregate({
      where: { status: { in: ["PAID", "FULFILLING", "FULFILLED"] } },
      _sum: { totalCents: true },
    }),
    prisma.productPlan.findMany({
      where: { deliveryType: "AUTO_KEY", isActive: true },
      select: {
        id: true,
        planCode: true,
        title: true,
        product: { select: { title: true } },
        _count: {
          select: {
            inventoryKeys: { where: { status: "AVAILABLE" } },
          },
        },
      },
    }),
    prisma.product.findMany({
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        category: { select: { name: true } },
        plans: {
          orderBy: { priceCents: "asc" },
          select: {
            id: true,
            title: true,
            deliveryType: true,
            priceCents: true,
            _count: {
              select: {
                inventoryKeys: { where: { status: "AVAILABLE" } },
              },
            },
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      take: 10,
    }),
  ]);

  const lowStockAlerts = autoKeyPlans
    .filter((p) => p._count.inventoryKeys < 5)
    .map((p) => ({
      planId: p.id,
      planCode: p.planCode,
      productTitle: p.product.title,
      planTitle: p.title,
      availableKeys: p._count.inventoryKeys,
    }));

  return {
    stats: {
      productCount,
      planCount,
      orderCount,
      userCount,
      activeSubscriptionCount,
      pendingManualOrders,
      totalRevenueCents: revenueAgg._sum.totalCents ?? 0,
    },
    lowStockAlerts,
    recentProducts: recentProducts.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      status: p.status,
      categoryName: p.category?.name ?? "-",
      planCount: p.plans.length,
      minPriceCents: p.plans[0]?.priceCents ?? null,
      deliveryTypes: Array.from(new Set(p.plans.map((pl) => pl.deliveryType))),
      availableKeysTotal: p.plans.reduce((sum, pl) => sum + pl._count.inventoryKeys, 0),
    })),
  };
}
