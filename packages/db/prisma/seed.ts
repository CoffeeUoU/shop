import {
  BillingCycle,
  DeliveryType,
  PrismaClient,
  ProductStatus,
  Role,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { encryptSecret, fingerprintKey } from "../src/crypto";

const prisma = new PrismaClient();

async function main() {
  const masterSecret =
    process.env.KEY_ENCRYPTION_SECRET ||
    "dev-local-aes256-gcm-master-key-1a2b3c4d5e6f7a8b9c0d";

  // 1. Seed admin & demo customer accounts
  const [adminPasswordHash, demoPasswordHash] = await Promise.all([
    bcrypt.hash("Admin123456!", 10),
    bcrypt.hash("Demo123456!", 10),
  ]);

  await prisma.user.upsert({
    where: { email: "admin@shop.local" },
    update: {},
    create: {
      email: "admin@shop.local",
      passwordHash: adminPasswordHash,
      name: "系统管理员",
      role: Role.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: "demo@shop.local" },
    update: {},
    create: {
      email: "demo@shop.local",
      passwordHash: demoPasswordHash,
      name: "体验用户",
      role: Role.CUSTOMER,
    },
  });

  // 2. Seed AI categories
  const categories = [
    {
      name: "AI 对话会员",
      slug: "ai-chat",
      description: "旗舰级多模态对话与编程助手订阅",
      sortOrder: 1,
    },
    {
      name: "AI 绘画与视频",
      slug: "ai-creative",
      description: "图像生成、设计出图与视频创作会员",
      sortOrder: 2,
    },
    {
      name: "API 额度包",
      slug: "api-credits",
      description: "开发者高并发通用大模型 API 密钥与 Token 额度",
      sortOrder: 3,
    },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categories) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        sortOrder: cat.sortOrder,
      },
      create: cat,
    });
    categoryMap.set(cat.slug, record.id);
  }

  // 3. Seed 4 AI subscription products covering all 3 fulfillment modes
  interface SeedPlanDef {
    planCode: string;
    title: string;
    billingCycle: BillingCycle;
    durationDays?: number | null;
    deliveryType: DeliveryType;
    priceCents: number;
    compareAtCents?: number | null;
    quotaAmount?: number | null;
    maxPerUser?: number | null;
    requiresAccountInput?: boolean;
    sortOrder: number;
    seedKeyPrefix?: string;
    seedKeyCount?: number;
  }

  interface SeedProductDef {
    title: string;
    slug: string;
    subtitle: string;
    description: string;
    status: ProductStatus;
    sortOrder: number;
    categorySlug: string;
    plans: SeedPlanDef[];
  }

  const demoProducts: SeedProductDef[] = [
    {
      title: "Nebula AI Pro 旗舰对话订阅",
      slug: "nebula-ai-pro",
      subtitle: "极速推理 · 代码助手 · 128K 长上下文 · 付款即时开通",
      description:
        "支持多模态文档解析、深度推理与全栈代码生成。下单付款后系统自动为您开通或顺延订阅有效期，续费绝不吞剩余天数。",
      status: ProductStatus.ACTIVE,
      sortOrder: 1,
      categorySlug: "ai-chat",
      plans: [
        {
          planCode: "NEBULA-PRO-1M",
          title: "月付 Pro（30天）",
          billingCycle: BillingCycle.MONTHLY,
          durationDays: 30,
          deliveryType: DeliveryType.SUBSCRIPTION,
          priceCents: 14900,
          compareAtCents: 16800,
          quotaAmount: 1000,
          sortOrder: 1,
        },
        {
          planCode: "NEBULA-PRO-3M",
          title: "季付 Pro（90天 · 省¥48）",
          billingCycle: BillingCycle.QUARTERLY,
          durationDays: 90,
          deliveryType: DeliveryType.SUBSCRIPTION,
          priceCents: 39900,
          compareAtCents: 44700,
          quotaAmount: 3500,
          sortOrder: 2,
        },
        {
          planCode: "NEBULA-PRO-1Y",
          title: "年付 Pro（365天 · 享8折）",
          billingCycle: BillingCycle.YEARLY,
          durationDays: 365,
          deliveryType: DeliveryType.SUBSCRIPTION,
          priceCents: 139900,
          compareAtCents: 178800,
          quotaAmount: 15000,
          sortOrder: 3,
        },
      ],
    },
    {
      title: "PixelForge AI 绘画创作兑换卡",
      slug: "pixelforge-creative-card",
      subtitle: "4K 商业出图 · 视频生成 · 付款秒发加密兑换码",
      description:
        "下单支付成功后系统自动从 AES-256-GCM 加密卡密池中原子分配唯一兑换码，支持在「我的权益」随时解密复制。",
      status: ProductStatus.ACTIVE,
      sortOrder: 2,
      categorySlug: "ai-creative",
      plans: [
        {
          planCode: "PIXEL-CARD-1M",
          title: "月卡兑换码（30天）",
          billingCycle: BillingCycle.MONTHLY,
          durationDays: 30,
          deliveryType: DeliveryType.AUTO_KEY,
          priceCents: 6900,
          compareAtCents: 8900,
          maxPerUser: 5,
          sortOrder: 1,
          seedKeyPrefix: "PXF-1M-DEMO",
          seedKeyCount: 10,
        },
        {
          planCode: "PIXEL-CARD-1Y",
          title: "年卡兑换码（365天）",
          billingCycle: BillingCycle.YEARLY,
          durationDays: 365,
          deliveryType: DeliveryType.AUTO_KEY,
          priceCents: 59900,
          compareAtCents: 82800,
          maxPerUser: 3,
          sortOrder: 2,
          seedKeyPrefix: "PXF-1Y-DEMO",
          seedKeyCount: 5,
        },
      ],
    },
    {
      title: "OmniGateway 通用大模型 API 额度包",
      slug: "omnigateway-api-credits",
      subtitle: "兼容 OpenAI 接口格式 · 永不过期 · 付款秒发独立 API Key",
      description:
        "面向开发者的统一模型网关额度包，支持主流对话与代码模型调用，付款后立即自动发放专属 API Key。",
      status: ProductStatus.ACTIVE,
      sortOrder: 3,
      categorySlug: "api-credits",
      plans: [
        {
          planCode: "OMNI-API-5M",
          title: "500 万 Tokens 额度密钥",
          billingCycle: BillingCycle.ONE_TIME,
          durationDays: null,
          deliveryType: DeliveryType.AUTO_KEY,
          priceCents: 4900,
          compareAtCents: 6900,
          quotaAmount: 5000000,
          sortOrder: 1,
          seedKeyPrefix: "sk-omni-5m-demo",
          seedKeyCount: 10,
        },
        {
          planCode: "OMNI-API-30M",
          title: "3000 万 Tokens 开发者包",
          billingCycle: BillingCycle.ONE_TIME,
          durationDays: null,
          deliveryType: DeliveryType.AUTO_KEY,
          priceCents: 24900,
          compareAtCents: 34900,
          quotaAmount: 30000000,
          sortOrder: 2,
          seedKeyPrefix: "sk-omni-30m-demo",
          seedKeyCount: 5,
        },
      ],
    },
    {
      title: "海外旗舰 AI 个人账号官方代充",
      slug: "overseas-ai-official-topup",
      subtitle: "保留个人历史记录 · 正规渠道直充 · 人工快速履约",
      description:
        "下单时请填写您需要升级的个人账号邮箱，付款后生成专属履约工单，客服在 10-30 分钟内完成正规升级并回填官方收据凭证。",
      status: ProductStatus.ACTIVE,
      sortOrder: 4,
      categorySlug: "ai-chat",
      plans: [
        {
          planCode: "TOPUP-PRO-1M",
          title: "个人账号直充 1 个月",
          billingCycle: BillingCycle.MONTHLY,
          durationDays: 30,
          deliveryType: DeliveryType.MANUAL_FULFILLMENT,
          priceCents: 16800,
          compareAtCents: 18800,
          requiresAccountInput: true,
          sortOrder: 1,
        },
      ],
    },
  ];

  let seededKeys = 0;

  for (const item of demoProducts) {
    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        subtitle: item.subtitle,
        description: item.description,
        status: item.status,
        sortOrder: item.sortOrder,
        categoryId: categoryMap.get(item.categorySlug),
      },
      create: {
        title: item.title,
        slug: item.slug,
        subtitle: item.subtitle,
        description: item.description,
        status: item.status,
        sortOrder: item.sortOrder,
        categoryId: categoryMap.get(item.categorySlug),
      },
    });

    for (const planDef of item.plans) {
      const plan = await prisma.productPlan.upsert({
        where: { planCode: planDef.planCode },
        update: {
          title: planDef.title,
          billingCycle: planDef.billingCycle,
          durationDays: planDef.durationDays ?? null,
          deliveryType: planDef.deliveryType,
          priceCents: planDef.priceCents,
          compareAtCents: planDef.compareAtCents ?? null,
          quotaAmount: planDef.quotaAmount ?? null,
          maxPerUser: "maxPerUser" in planDef ? (planDef.maxPerUser ?? null) : null,
          requiresAccountInput:
            "requiresAccountInput" in planDef ? Boolean(planDef.requiresAccountInput) : false,
          sortOrder: planDef.sortOrder,
        },
        create: {
          productId: product.id,
          planCode: planDef.planCode,
          title: planDef.title,
          billingCycle: planDef.billingCycle,
          durationDays: planDef.durationDays ?? null,
          deliveryType: planDef.deliveryType,
          priceCents: planDef.priceCents,
          compareAtCents: planDef.compareAtCents ?? null,
          quotaAmount: planDef.quotaAmount ?? null,
          maxPerUser: "maxPerUser" in planDef ? (planDef.maxPerUser ?? null) : null,
          requiresAccountInput:
            "requiresAccountInput" in planDef ? Boolean(planDef.requiresAccountInput) : false,
          sortOrder: planDef.sortOrder,
        },
      });

      if ("seedKeyPrefix" in planDef && planDef.seedKeyPrefix && planDef.seedKeyCount) {
        for (let i = 1; i <= planDef.seedKeyCount; i++) {
          const rawKey = `${planDef.seedKeyPrefix}-${String(i).padStart(4, "0")}`;
          const fp = fingerprintKey(rawKey);
          const encrypted = encryptSecret(rawKey, masterSecret);
          await prisma.inventoryKey.upsert({
            where: { keyFingerprint: fp },
            update: {},
            create: {
              planId: plan.id,
              ciphertext: encrypted.ciphertext,
              iv: encrypted.iv,
              authTag: encrypted.authTag,
              keyFingerprint: fp,
            },
          });
          seededKeys++;
        }
      }
    }
  }

  console.log(
    `AI store seed completed: admin@shop.local + demo@shop.local + 3 categories + 4 AI products + ${seededKeys} encrypted keys`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
