import crypto from "node:crypto";
import { decryptSecret, encryptSecret, prisma } from "@shop/db";
import type { CreateOrderInput } from "@shop/shared";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { redis } from "../lib/redis";
import { ServiceError } from "./auth.service";

function generateOrderNo(): string {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const randomPart = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `AI${datePart}${randomPart}`;
}

export async function createOrder(
  userId: string,
  input: CreateOrderInput,
  meta: { clientIp?: string; userAgent?: string }
) {
  const plan = await prisma.productPlan.findFirst({
    where: {
      id: input.planId,
      isActive: true,
      product: { status: "ACTIVE" },
    },
    include: {
      product: {
        select: { id: true, title: true, slug: true },
      },
    },
  });

  if (!plan) {
    throw new ServiceError(404, "所选订阅套餐不存在或已下架");
  }

  if (plan.requiresAccountInput && !input.buyerAccount?.trim()) {
    throw new ServiceError(400, "该人工代充套餐需要填写待充值的目标账号或邮箱");
  }

  // Prevent pending-order spam
  const activePendingCount = await prisma.order.count({
    where: {
      userId,
      status: "PENDING_PAYMENT",
      expiresAt: { gt: new Date() },
    },
  });

  if (activePendingCount >= 5) {
    throw new ServiceError(422, "您有过多未支付订单，请先完成支付或取消旧订单");
  }

  // Check per-user purchase limit
  if (plan.maxPerUser !== null) {
    const purchasedAgg = await prisma.order.aggregate({
      where: {
        userId,
        planId: plan.id,
        status: { notIn: ["CANCELLED", "REFUNDED", "FAILED"] },
      },
      _sum: { quantity: true },
    });
    const alreadyOrdered = purchasedAgg._sum.quantity ?? 0;
    if (alreadyOrdered + input.quantity > plan.maxPerUser) {
      throw new ServiceError(422, `该套餐每人限购 ${plan.maxPerUser} 件`);
    }
  }

  // Pre-check available key inventory for AUTO_KEY plans
  if (plan.deliveryType === "AUTO_KEY") {
    const availableCount = await prisma.inventoryKey.count({
      where: { planId: plan.id, status: "AVAILABLE" },
    });
    if (availableCount < input.quantity) {
      throw new ServiceError(422, `当前可用卡密库存不足（剩余 ${availableCount} 件）`);
    }
  }

  const orderNo = generateOrderNo();
  const unitPriceCents = plan.priceCents;
  const totalCents = unitPriceCents * input.quantity;
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  const planSnapshot = {
    productId: plan.product.id,
    productTitle: plan.product.title,
    productSlug: plan.product.slug,
    planId: plan.id,
    planCode: plan.planCode,
    planTitle: plan.title,
    billingCycle: plan.billingCycle,
    durationDays: plan.durationDays,
    deliveryType: plan.deliveryType,
    quotaAmount: plan.quotaAmount,
    unitPriceCents,
  };

  const buyerInput =
    input.buyerAccount || input.buyerNote
      ? {
          account: input.buyerAccount?.trim() || undefined,
          note: input.buyerNote?.trim() || undefined,
        }
      : undefined;

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        orderNo,
        userId,
        planId: plan.id,
        quantity: input.quantity,
        unitPriceCents,
        discountCents: 0,
        totalCents,
        planSnapshot,
        buyerInput,
        status: "PENDING_PAYMENT",
        clientIp: meta.clientIp ?? null,
        userAgent: meta.userAgent ?? null,
        expiresAt,
      },
    });

    await tx.payment.create({
      data: {
        orderId: created.id,
        provider: "MOCK",
        outTradeNo: `PAY-${orderNo}`,
        amountCents: totalCents,
        status: "PENDING",
      },
    });

    return created;
  });

  return order;
}

export async function listUserOrders(userId: string) {
  return prisma.order.findMany({
    where: { userId },
    select: {
      id: true,
      orderNo: true,
      quantity: true,
      unitPriceCents: true,
      discountCents: true,
      totalCents: true,
      planSnapshot: true,
      buyerInput: true,
      status: true,
      paidAt: true,
      fulfilledAt: true,
      expiresAt: true,
      createdAt: true,
      _count: { select: { deliveryRecords: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function getUserOrderByNo(userId: string, orderNo: string) {
  const order = await prisma.order.findFirst({
    where: { userId, orderNo },
    select: {
      id: true,
      orderNo: true,
      quantity: true,
      unitPriceCents: true,
      discountCents: true,
      totalCents: true,
      planSnapshot: true,
      buyerInput: true,
      status: true,
      paidAt: true,
      fulfilledAt: true,
      expiresAt: true,
      cancelledAt: true,
      createdAt: true,
      payments: {
        select: {
          provider: true,
          outTradeNo: true,
          transactionId: true,
          amountCents: true,
          status: true,
          paidAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
      _count: { select: { deliveryRecords: true } },
    },
  });

  if (!order) {
    throw new ServiceError(404, "订单不存在");
  }

  // Lazy expire pending order if past expiresAt
  if (order.status === "PENDING_PAYMENT" && order.expiresAt < new Date()) {
    await prisma.order.updateMany({
      where: { id: order.id, status: "PENDING_PAYMENT" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    return { ...order, status: "CANCELLED" as const };
  }

  return order;
}

export async function cancelUserOrder(userId: string, orderNo: string) {
  const updated = await prisma.order.updateMany({
    where: {
      userId,
      orderNo,
      status: "PENDING_PAYMENT",
    },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
    },
  });

  if (updated.count === 0) {
    throw new ServiceError(400, "订单无法取消（不存在或非待支付状态）");
  }

  return { orderNo, status: "CANCELLED" as const };
}

interface RawLockedKey {
  id: string;
  ciphertext: string;
  iv: string;
  authTag: string;
}

export async function processPaymentAndFulfill(
  orderNo: string,
  paymentInfo: {
    provider: "MOCK" | "WECHAT" | "ALIPAY" | "STRIPE";
    transactionId: string;
    amountCents: number;
    rawPayload?: Record<string, unknown>;
  }
) {
  const lockKey = `shop:lock:pay:${orderNo}`;
  let lockAcquired = false;

  try {
    if (redis.status === "wait") {
      await redis.connect();
    }
    const res = await redis.set(lockKey, "1", "EX", 30, "NX");
    lockAcquired = res === "OK";
    if (!lockAcquired) {
      throw new ServiceError(409, "订单正在处理支付中，请稍后刷新查看");
    }
  } catch (err) {
    if (err instanceof ServiceError) throw err;
    logger.warn({ err, orderNo }, "Redis lock unavailable, relying on DB transaction guard");
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { orderNo },
        include: {
          plan: {
            include: { product: true },
          },
        },
      });

      if (!order) {
        throw new ServiceError(404, "订单不存在");
      }

      if (order.status === "FULFILLED" || order.status === "FULFILLING" || order.status === "PAID") {
        return { orderNo: order.orderNo, status: order.status, alreadyProcessed: true };
      }

      if (order.status !== "PENDING_PAYMENT") {
        throw new ServiceError(400, `当前订单状态（${order.status}）不可支付`);
      }

      if (order.expiresAt < new Date()) {
        await tx.order.update({
          where: { id: order.id },
          data: { status: "CANCELLED", cancelledAt: new Date() },
        });
        throw new ServiceError(400, "订单已超时关闭，请重新下单");
      }

      if (order.totalCents !== paymentInfo.amountCents) {
        throw new ServiceError(400, "支付金额与订单金额不一致");
      }

      const now = new Date();

      // Atomic status transition guard against duplicate callbacks
      const claimed = await tx.order.updateMany({
        where: { id: order.id, status: "PENDING_PAYMENT" },
        data: { status: "PAID", paidAt: now },
      });

      if (claimed.count === 0) {
        return { orderNo: order.orderNo, status: "PAID" as const, alreadyProcessed: true };
      }

      await tx.payment.updateMany({
        where: { orderId: order.id, status: "PENDING" },
        data: {
          provider: paymentInfo.provider,
          transactionId: paymentInfo.transactionId,
          status: "SUCCEEDED",
          paidAt: now,
          rawPayload: (paymentInfo.rawPayload ?? {}) as object,
        },
      });

      const { plan } = order;

      // Mode 1: AUTO_KEY — atomic FOR UPDATE SKIP LOCKED claim to guarantee zero duplicate keys
      if (plan.deliveryType === "AUTO_KEY") {
        const lockedKeys = await tx.$queryRaw<RawLockedKey[]>`
          SELECT id, ciphertext, iv, "authTag"
          FROM "InventoryKey"
          WHERE "planId" = ${plan.id} AND status = 'AVAILABLE'
          ORDER BY "createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${order.quantity}
        `;

        if (lockedKeys.length < order.quantity) {
          await tx.order.update({
            where: { id: order.id },
            data: { status: "FAILED" },
          });
          logger.error(
            { orderNo, planId: plan.id, needed: order.quantity, found: lockedKeys.length },
            "Paid order failed auto-key fulfillment due to insufficient stock"
          );
          return { orderNo: order.orderNo, status: "FAILED" as const, alreadyProcessed: false };
        }

        const keyIds = lockedKeys.map((k) => k.id);
        await tx.inventoryKey.updateMany({
          where: { id: { in: keyIds } },
          data: {
            status: "DELIVERED",
            orderId: order.id,
            deliveredAt: now,
          },
        });

        const plainKeys = lockedKeys.map((k) =>
          decryptSecret(
            { ciphertext: k.ciphertext, iv: k.iv, authTag: k.authTag },
            env.KEY_ENCRYPTION_SECRET
          )
        );

        const deliveryBundle = JSON.stringify({
          type: "AUTO_KEY",
          productTitle: plan.product.title,
          planTitle: plan.title,
          keys: plainKeys,
        });
        const encryptedDelivery = encryptSecret(deliveryBundle, env.KEY_ENCRYPTION_SECRET);

        await tx.deliveryRecord.create({
          data: {
            orderId: order.id,
            userId: order.userId,
            deliveryType: "AUTO_KEY",
            payloadCiphertext: encryptedDelivery.ciphertext,
            iv: encryptedDelivery.iv,
            authTag: encryptedDelivery.authTag,
            note: `系统已自动发放 ${plainKeys.length} 条专属卡密`,
          },
        });

        await tx.order.update({
          where: { id: order.id },
          data: { status: "FULFILLED", fulfilledAt: now },
        });

        return { orderNo: order.orderNo, status: "FULFILLED" as const, alreadyProcessed: false };
      }

      // Mode 2: SUBSCRIPTION — extend from max(now, currentExpiresAt) so remaining days are never lost
      if (plan.deliveryType === "SUBSCRIPTION") {
        const existingSub = await tx.subscription.findUnique({
          where: {
            userId_productId: {
              userId: order.userId,
              productId: plan.productId,
            },
          },
        });

        const daysToAdd = (plan.durationDays ?? 30) * order.quantity;
        const baseTime =
          existingSub && existingSub.status === "ACTIVE" && existingSub.expiresAt > now
            ? existingSub.expiresAt
            : now;
        const newExpiresAt = new Date(baseTime.getTime() + daysToAdd * 24 * 60 * 60 * 1000);

        const addedQuota = plan.quotaAmount ? plan.quotaAmount * order.quantity : null;
        const newQuota =
          addedQuota !== null
            ? (existingSub && existingSub.expiresAt > now ? (existingSub.remainingQuota ?? 0) : 0) +
              addedQuota
            : (existingSub?.remainingQuota ?? null);

        await tx.subscription.upsert({
          where: {
            userId_productId: {
              userId: order.userId,
              productId: plan.productId,
            },
          },
          update: {
            planId: plan.id,
            lastOrderId: order.id,
            status: "ACTIVE",
            expiresAt: newExpiresAt,
            remainingQuota: newQuota,
          },
          create: {
            userId: order.userId,
            productId: plan.productId,
            planId: plan.id,
            lastOrderId: order.id,
            status: "ACTIVE",
            startedAt: now,
            expiresAt: newExpiresAt,
            remainingQuota: newQuota,
          },
        });

        const deliveryBundle = JSON.stringify({
          type: "SUBSCRIPTION",
          productTitle: plan.product.title,
          planTitle: plan.title,
          addedDays: daysToAdd,
          expiresAt: newExpiresAt.toISOString(),
          addedQuota,
        });
        const encryptedDelivery = encryptSecret(deliveryBundle, env.KEY_ENCRYPTION_SECRET);

        await tx.deliveryRecord.create({
          data: {
            orderId: order.id,
            userId: order.userId,
            deliveryType: "SUBSCRIPTION",
            payloadCiphertext: encryptedDelivery.ciphertext,
            iv: encryptedDelivery.iv,
            authTag: encryptedDelivery.authTag,
            note: `订阅权益已自动生效，有效期顺延 ${daysToAdd} 天`,
          },
        });

        await tx.order.update({
          where: { id: order.id },
          data: { status: "FULFILLED", fulfilledAt: now },
        });

        return { orderNo: order.orderNo, status: "FULFILLED" as const, alreadyProcessed: false };
      }

      // Mode 3: MANUAL_FULFILLMENT — mark as FULFILLING for admin ticket queue
      await tx.order.update({
        where: { id: order.id },
        data: { status: "FULFILLING" },
      });

      return { orderNo: order.orderNo, status: "FULFILLING" as const, alreadyProcessed: false };
    });
  } finally {
    if (lockAcquired) {
      await redis.del(lockKey).catch(() => {});
    }
  }
}

export async function listUserSubscriptions(userId: string) {
  return prisma.subscription.findMany({
    where: { userId },
    include: {
      product: { select: { id: true, title: true, slug: true, subtitle: true } },
      plan: { select: { id: true, title: true, billingCycle: true, durationDays: true } },
    },
    orderBy: { expiresAt: "desc" },
  });
}

export async function revealOrderDelivery(userId: string, orderNo: string) {
  const order = await prisma.order.findFirst({
    where: { userId, orderNo },
    select: {
      id: true,
      orderNo: true,
      status: true,
      deliveryRecords: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!order) {
    throw new ServiceError(404, "订单不存在或无权访问");
  }

  if (order.deliveryRecords.length === 0) {
    throw new ServiceError(404, "该订单暂无已发放的数字凭证");
  }

  const now = new Date();
  const decryptedRecords = await Promise.all(
    order.deliveryRecords.map(async (rec) => {
      const updated = await prisma.deliveryRecord.update({
        where: { id: rec.id },
        data: {
          viewCount: { increment: 1 },
          lastViewedAt: now,
        },
      });

      const plaintext = decryptSecret(
        {
          ciphertext: rec.payloadCiphertext,
          iv: rec.iv,
          authTag: rec.authTag,
        },
        env.KEY_ENCRYPTION_SECRET
      );

      return {
        id: rec.id,
        deliveryType: rec.deliveryType,
        note: rec.note,
        viewCount: updated.viewCount,
        lastViewedAt: updated.lastViewedAt,
        createdAt: rec.createdAt,
        payload: JSON.parse(plaintext) as Record<string, unknown>,
      };
    })
  );

  return {
    orderNo: order.orderNo,
    status: order.status,
    deliveries: decryptedRecords,
  };
}
