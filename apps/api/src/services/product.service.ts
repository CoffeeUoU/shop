import { prisma } from "@shop/db";
import type { ProductListQuery } from "@shop/shared";

async function getAvailableKeyCountMap(planIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (planIds.length === 0) return map;

  const grouped = await prisma.inventoryKey.groupBy({
    by: ["planId"],
    where: {
      planId: { in: planIds },
      status: "AVAILABLE",
    },
    _count: { _all: true },
  });

  for (const row of grouped) {
    map.set(row.planId, row._count._all);
  }
  return map;
}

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

  const [total, rawItems] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      select: {
        id: true,
        title: true,
        slug: true,
        subtitle: true,
        coverImage: true,
        category: { select: { id: true, name: true, slug: true } },
        plans: {
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { priceCents: "asc" }],
          select: {
            id: true,
            planCode: true,
            title: true,
            billingCycle: true,
            durationDays: true,
            deliveryType: true,
            priceCents: true,
            compareAtCents: true,
            quotaAmount: true,
            maxPerUser: true,
            requiresAccountInput: true,
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const autoKeyPlanIds = rawItems
    .flatMap((p) => p.plans)
    .filter((pl) => pl.deliveryType === "AUTO_KEY")
    .map((pl) => pl.id);

  const keyCountMap = await getAvailableKeyCountMap(autoKeyPlanIds);

  const items = rawItems.map((p) => ({
    ...p,
    plans: p.plans.map((pl) => ({
      ...pl,
      availableKeyCount:
        pl.deliveryType === "AUTO_KEY" ? (keyCountMap.get(pl.id) ?? 0) : null,
    })),
  }));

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
  const product = await prisma.product.findFirst({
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
      coverImage: true,
      category: { select: { id: true, name: true, slug: true } },
      plans: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { priceCents: "asc" }],
        select: {
          id: true,
          planCode: true,
          title: true,
          billingCycle: true,
          durationDays: true,
          deliveryType: true,
          priceCents: true,
          compareAtCents: true,
          quotaAmount: true,
          maxPerUser: true,
          requiresAccountInput: true,
        },
      },
    },
  });

  if (!product) return null;

  const autoKeyPlanIds = product.plans
    .filter((pl) => pl.deliveryType === "AUTO_KEY")
    .map((pl) => pl.id);
  const keyCountMap = await getAvailableKeyCountMap(autoKeyPlanIds);

  return {
    ...product,
    plans: product.plans.map((pl) => ({
      ...pl,
      availableKeyCount:
        pl.deliveryType === "AUTO_KEY" ? (keyCountMap.get(pl.id) ?? 0) : null,
    })),
  };
}
