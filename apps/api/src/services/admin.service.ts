import { encryptSecret, fingerprintKey, prisma } from "@shop/db";
import type {
  AdminAuditQuery,
  AdminCreatePlanInput,
  AdminCreateProductInput,
  AdminImportKeysInput,
  AdminKeysQuery,
  AdminManualFulfillInput,
  AdminOrdersQuery,
  AdminRefundOrderInput,
  AdminUpdatePlanInput,
  AdminUpdateProductInput,
} from "@shop/shared";
import { env } from "../lib/env";
import { ServiceError } from "./auth.service";

interface AuditMeta {
  actorUserId: string;
  ip?: string;
}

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

export async function listAdminCategories() {
  return prisma.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true, slug: true, description: true, sortOrder: true },
  });
}

export async function listAdminProducts() {
  const products = await prisma.product.findMany({
    include: {
      category: { select: { id: true, name: true, slug: true } },
      plans: {
        orderBy: [{ sortOrder: "asc" }, { priceCents: "asc" }],
        include: {
          _count: {
            select: {
              inventoryKeys: true,
              orders: true,
            },
          },
        },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });

  const planIds = products.flatMap((p) => p.plans.map((pl) => pl.id));
  const availableRows =
    planIds.length > 0
      ? await prisma.inventoryKey.groupBy({
          by: ["planId"],
          where: { planId: { in: planIds }, status: "AVAILABLE" },
          _count: { _all: true },
        })
      : [];

  const availMap = new Map(availableRows.map((r) => [r.planId, r._count._all]));

  return products.map((p) => ({
    ...p,
    plans: p.plans.map((pl) => ({
      id: pl.id,
      productId: pl.productId,
      planCode: pl.planCode,
      title: pl.title,
      billingCycle: pl.billingCycle,
      durationDays: pl.durationDays,
      deliveryType: pl.deliveryType,
      priceCents: pl.priceCents,
      compareAtCents: pl.compareAtCents,
      quotaAmount: pl.quotaAmount,
      maxPerUser: pl.maxPerUser,
      requiresAccountInput: pl.requiresAccountInput,
      isActive: pl.isActive,
      sortOrder: pl.sortOrder,
      availableKeyCount: availMap.get(pl.id) ?? 0,
      totalKeyCount: pl._count.inventoryKeys,
      orderCount: pl._count.orders,
    })),
  }));
}

export async function createAdminProduct(input: AdminCreateProductInput, meta: AuditMeta) {
  const existing = await prisma.product.findUnique({ where: { slug: input.slug } });
  if (existing) {
    throw new ServiceError(409, `产品标识 slug "${input.slug}" 已存在`);
  }

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        title: input.title,
        slug: input.slug,
        subtitle: input.subtitle ?? null,
        description: input.description ?? null,
        categoryId: input.categoryId ?? null,
        status: input.status,
        sortOrder: input.sortOrder,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: meta.actorUserId,
        action: "CREATE_PRODUCT",
        targetType: "Product",
        targetId: product.id,
        detail: { title: product.title, slug: product.slug, status: product.status },
        ip: meta.ip ?? null,
      },
    });

    return product;
  });
}

export async function updateAdminProduct(
  productId: string,
  input: AdminUpdateProductInput,
  meta: AuditMeta
) {
  const existing = await prisma.product.findUnique({ where: { id: productId } });
  if (!existing) {
    throw new ServiceError(404, "产品不存在");
  }

  if (input.slug && input.slug !== existing.slug) {
    const dup = await prisma.product.findUnique({ where: { slug: input.slug } });
    if (dup) throw new ServiceError(409, `产品标识 slug "${input.slug}" 已被占用`);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.product.update({
      where: { id: productId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.subtitle !== undefined ? { subtitle: input.subtitle } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: meta.actorUserId,
        action: "UPDATE_PRODUCT",
        targetType: "Product",
        targetId: updated.id,
        detail: { changes: input } as object,
        ip: meta.ip ?? null,
      },
    });

    return updated;
  });
}

export async function createAdminPlan(input: AdminCreatePlanInput, meta: AuditMeta) {
  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product) {
    throw new ServiceError(404, "所属产品不存在");
  }

  const dup = await prisma.productPlan.findUnique({ where: { planCode: input.planCode } });
  if (dup) {
    throw new ServiceError(409, `套餐编码 "${input.planCode}" 已存在`);
  }

  return prisma.$transaction(async (tx) => {
    const plan = await tx.productPlan.create({
      data: {
        productId: input.productId,
        planCode: input.planCode,
        title: input.title,
        billingCycle: input.billingCycle,
        durationDays: input.durationDays ?? null,
        deliveryType: input.deliveryType,
        priceCents: input.priceCents,
        compareAtCents: input.compareAtCents ?? null,
        quotaAmount: input.quotaAmount ?? null,
        maxPerUser: input.maxPerUser ?? null,
        requiresAccountInput: input.requiresAccountInput,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: meta.actorUserId,
        action: "CREATE_PLAN",
        targetType: "ProductPlan",
        targetId: plan.id,
        detail: {
          planCode: plan.planCode,
          title: plan.title,
          deliveryType: plan.deliveryType,
          priceCents: plan.priceCents,
        },
        ip: meta.ip ?? null,
      },
    });

    return plan;
  });
}

export async function updateAdminPlan(
  planId: string,
  input: AdminUpdatePlanInput,
  meta: AuditMeta
) {
  const existing = await prisma.productPlan.findUnique({ where: { id: planId } });
  if (!existing) {
    throw new ServiceError(404, "套餐不存在");
  }

  if (input.planCode && input.planCode !== existing.planCode) {
    const dup = await prisma.productPlan.findUnique({ where: { planCode: input.planCode } });
    if (dup) throw new ServiceError(409, `套餐编码 "${input.planCode}" 已被占用`);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.productPlan.update({
      where: { id: planId },
      data: {
        ...(input.planCode !== undefined ? { planCode: input.planCode } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.billingCycle !== undefined ? { billingCycle: input.billingCycle } : {}),
        ...(input.durationDays !== undefined ? { durationDays: input.durationDays } : {}),
        ...(input.deliveryType !== undefined ? { deliveryType: input.deliveryType } : {}),
        ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
        ...(input.compareAtCents !== undefined ? { compareAtCents: input.compareAtCents } : {}),
        ...(input.quotaAmount !== undefined ? { quotaAmount: input.quotaAmount } : {}),
        ...(input.maxPerUser !== undefined ? { maxPerUser: input.maxPerUser } : {}),
        ...(input.requiresAccountInput !== undefined
          ? { requiresAccountInput: input.requiresAccountInput }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: meta.actorUserId,
        action: "UPDATE_PLAN",
        targetType: "ProductPlan",
        targetId: updated.id,
        detail: {
          planCode: updated.planCode,
          previousPriceCents: existing.priceCents,
          changes: input,
        } as object,
        ip: meta.ip ?? null,
      },
    });

    return updated;
  });
}

export async function importPlanKeys(
  planId: string,
  input: AdminImportKeysInput,
  meta: AuditMeta
) {
  const plan = await prisma.productPlan.findUnique({
    where: { id: planId },
    select: { id: true, planCode: true, title: true, deliveryType: true },
  });

  if (!plan) {
    throw new ServiceError(404, "套餐不存在");
  }
  if (plan.deliveryType !== "AUTO_KEY") {
    throw new ServiceError(400, "只有「付款秒发卡密（AUTO_KEY）」类型的套餐支持导入卡密池");
  }

  // Deduplicate within batch by SHA-256 fingerprint
  const uniqueMap = new Map<string, string>();
  for (const raw of input.keys) {
    const cleaned = raw.trim();
    if (!cleaned) continue;
    const fp = fingerprintKey(cleaned);
    if (!uniqueMap.has(fp)) {
      uniqueMap.set(fp, cleaned);
    }
  }

  const allFingerprints = Array.from(uniqueMap.keys());
  const existingRows = await prisma.inventoryKey.findMany({
    where: { keyFingerprint: { in: allFingerprints } },
    select: { keyFingerprint: true },
  });
  const existingSet = new Set(existingRows.map((r) => r.keyFingerprint));

  const recordsToInsert: Array<{
    planId: string;
    ciphertext: string;
    iv: string;
    authTag: string;
    keyFingerprint: string;
  }> = [];
  for (const [fp, rawKey] of uniqueMap.entries()) {
    if (existingSet.has(fp)) continue;
    const encrypted = encryptSecret(rawKey, env.KEY_ENCRYPTION_SECRET);
    recordsToInsert.push({
      planId: plan.id,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      keyFingerprint: fp,
    });
  }

  const submitted = input.keys.length;
  const imported = await prisma.$transaction(async (tx) => {
    let insertedCount = 0;
    if (recordsToInsert.length > 0) {
      const res = await tx.inventoryKey.createMany({
        data: recordsToInsert,
        skipDuplicates: true,
      });
      insertedCount = res.count;
    }

    await tx.auditLog.create({
      data: {
        actorUserId: meta.actorUserId,
        action: "IMPORT_KEYS",
        targetType: "ProductPlan",
        targetId: plan.id,
        detail: {
          planCode: plan.planCode,
          submitted,
          imported: insertedCount,
          duplicated: submitted - insertedCount,
        },
        ip: meta.ip ?? null,
      },
    });

    return insertedCount;
  });

  return {
    planId: plan.id,
    planCode: plan.planCode,
    submitted,
    imported,
    duplicated: submitted - imported,
  };
}

export async function listAdminKeys(query: AdminKeysQuery) {
  const { planId, status, page, pageSize } = query;
  const where = {
    ...(planId ? { planId } : {}),
    ...(status ? { status } : {}),
  };

  const [total, items] = await Promise.all([
    prisma.inventoryKey.count({ where }),
    prisma.inventoryKey.findMany({
      where,
      select: {
        id: true,
        keyFingerprint: true,
        status: true,
        deliveredAt: true,
        createdAt: true,
        plan: {
          select: {
            id: true,
            planCode: true,
            title: true,
            product: { select: { title: true } },
          },
        },
        order: {
          select: { orderNo: true, user: { select: { email: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: items.map((k) => ({
      id: k.id,
      maskedFingerprint: `${k.keyFingerprint.slice(0, 8)}...${k.keyFingerprint.slice(-6)}`,
      status: k.status,
      planId: k.plan.id,
      planCode: k.plan.planCode,
      planTitle: k.plan.title,
      productTitle: k.plan.product.title,
      orderNo: k.order?.orderNo ?? null,
      buyerEmail: k.order?.user.email ?? null,
      deliveredAt: k.deliveredAt,
      createdAt: k.createdAt,
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

export async function voidAdminKey(keyId: string, meta: AuditMeta) {
  const key = await prisma.inventoryKey.findUnique({
    where: { id: keyId },
    select: { id: true, status: true, planId: true, keyFingerprint: true },
  });

  if (!key) {
    throw new ServiceError(404, "卡密记录不存在");
  }
  if (key.status === "DELIVERED") {
    throw new ServiceError(400, "已发放给买家的卡密不可作废");
  }
  if (key.status === "VOID") {
    return { id: key.id, status: "VOID" as const };
  }

  return prisma.$transaction(async (tx) => {
    await tx.inventoryKey.update({
      where: { id: keyId },
      data: { status: "VOID" },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: meta.actorUserId,
        action: "VOID_KEY",
        targetType: "InventoryKey",
        targetId: keyId,
        detail: {
          planId: key.planId,
          previousStatus: key.status,
          fingerprintPrefix: key.keyFingerprint.slice(0, 8),
        },
        ip: meta.ip ?? null,
      },
    });

    return { id: keyId, status: "VOID" as const };
  });
}

export async function listAdminOrders(query: AdminOrdersQuery) {
  const { status, q, page, pageSize } = query;

  const where = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { orderNo: { contains: q, mode: "insensitive" as const } },
            { user: { email: { contains: q, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      select: {
        id: true,
        orderNo: true,
        quantity: true,
        totalCents: true,
        planSnapshot: true,
        buyerInput: true,
        status: true,
        clientIp: true,
        paidAt: true,
        fulfilledAt: true,
        createdAt: true,
        user: { select: { id: true, email: true, name: true } },
        _count: { select: { deliveryRecords: true } },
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

export async function fulfillManualOrder(
  orderNo: string,
  input: AdminManualFulfillInput,
  meta: AuditMeta
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { orderNo },
      include: { plan: { include: { product: true } } },
    });

    if (!order) {
      throw new ServiceError(404, "订单不存在");
    }

    if (order.status !== "FULFILLING" && order.status !== "FAILED") {
      throw new ServiceError(400, `仅「人工履约中」或「履约异常」订单支持手动回填发货（当前状态：${order.status}）`);
    }

    const now = new Date();
    const deliveryPayload = JSON.stringify({
      type: order.plan.deliveryType,
      productTitle: order.plan.product.title,
      planTitle: order.plan.title,
      keys: [input.credential],
      manualNote: input.note || "管理员已完成人工直充/补发履约",
    });

    const encrypted = encryptSecret(deliveryPayload, env.KEY_ENCRYPTION_SECRET);

    await tx.deliveryRecord.create({
      data: {
        orderId: order.id,
        userId: order.userId,
        deliveryType: order.plan.deliveryType,
        payloadCiphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        note: input.note || "管理员已完成人工履约并回填凭证",
      },
    });

    const updated = await tx.order.update({
      where: { id: order.id },
      data: { status: "FULFILLED", fulfilledAt: now },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: meta.actorUserId,
        action: "MANUAL_FULFILL",
        targetType: "Order",
        targetId: order.orderNo,
        detail: {
          orderNo: order.orderNo,
          previousStatus: order.status,
          note: input.note ?? null,
        },
        ip: meta.ip ?? null,
      },
    });

    return { orderNo: updated.orderNo, status: updated.status, fulfilledAt: updated.fulfilledAt };
  });
}

export async function refundAdminOrder(
  orderNo: string,
  input: AdminRefundOrderInput,
  meta: AuditMeta
) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { orderNo },
      include: { plan: true },
    });

    if (!order) {
      throw new ServiceError(404, "订单不存在");
    }

    if (!["PAID", "FULFILLING", "FULFILLED", "FAILED"].includes(order.status)) {
      throw new ServiceError(400, `当前订单状态（${order.status}）不可发起退款`);
    }

    await tx.order.update({
      where: { id: order.id },
      data: { status: "REFUNDED" },
    });

    await tx.payment.updateMany({
      where: { orderId: order.id, status: "SUCCEEDED" },
      data: { status: "REFUNDED" },
    });

    let revokedSubscription = false;
    if (input.revokeSubscription && order.plan.deliveryType === "SUBSCRIPTION") {
      const subRes = await tx.subscription.updateMany({
        where: {
          userId: order.userId,
          productId: order.plan.productId,
          status: "ACTIVE",
        },
        data: { status: "REVOKED" },
      });
      revokedSubscription = subRes.count > 0;
    }

    await tx.auditLog.create({
      data: {
        actorUserId: meta.actorUserId,
        action: "REFUND_ORDER",
        targetType: "Order",
        targetId: order.orderNo,
        detail: {
          orderNo: order.orderNo,
          previousStatus: order.status,
          amountCents: order.totalCents,
          reason: input.reason,
          revokedSubscription,
        },
        ip: meta.ip ?? null,
      },
    });

    return {
      orderNo: order.orderNo,
      status: "REFUNDED" as const,
      revokedSubscription,
    };
  });
}

export async function listAdminAuditLogs(query: AdminAuditQuery) {
  const { page, pageSize } = query;
  const [total, items] = await Promise.all([
    prisma.auditLog.count(),
    prisma.auditLog.findMany({
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        detail: true,
        ip: true,
        createdAt: true,
        actor: { select: { email: true, name: true } },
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
