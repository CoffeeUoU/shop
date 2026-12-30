import { PrismaClient, ProductStatus, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = "admin@shop.local";
  const adminPasswordHash = await bcrypt.hash("Admin123456!", 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash: adminPasswordHash,
      name: "系统管理员",
      role: Role.ADMIN,
    },
  });

  const categories = [
    { name: "精品咖啡豆", slug: "coffee-beans", description: "单一产区与经典拼配烘焙豆", sortOrder: 1 },
    { name: "手冲器具", slug: "brewing-gear", description: "滤杯、手冲壶与电子秤", sortOrder: 2 },
    { name: "随行杯具", slug: "drinkware", description: "保温随行杯与双层玻璃杯", sortOrder: 3 },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categories) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, sortOrder: cat.sortOrder },
      create: cat,
    });
    categoryMap.set(cat.slug, record.id);
  }

  const demoProducts = [
    {
      title: "埃塞俄比亚 耶加雪菲 水洗",
      slug: "ethiopia-yirgacheffe-washed",
      subtitle: "茉莉花香 · 柠檬柑橘 · 蜂蜜甜感",
      description: "产自高海拔 2000m 产区，浅中度烘焙，适合手冲与冷萃，酸质明亮干净。",
      status: ProductStatus.ACTIVE,
      categorySlug: "coffee-beans",
      skus: [
        { skuCode: "BEAN-YRG-250", title: "250g 整豆", attributes: { weight: "250g", grind: "整豆" }, priceCents: 8800, compareAtCents: 10800, stock: 60 },
        { skuCode: "BEAN-YRG-500", title: "500g 整豆", attributes: { weight: "500g", grind: "整豆" }, priceCents: 15800, compareAtCents: 18800, stock: 35 },
      ],
    },
    {
      title: "意式经典 榛果黑巧拼配",
      slug: "classic-espresso-blend",
      subtitle: "烘焙榛果 · 黑巧克力 · 焦糖余韵",
      description: "中深度烘焙，油脂绵密醇厚，美式与拿铁皆宜。",
      status: ProductStatus.ACTIVE,
      categorySlug: "coffee-beans",
      skus: [
        { skuCode: "BEAN-ESP-250", title: "250g 意式豆", attributes: { weight: "250g" }, priceCents: 6800, compareAtCents: 7900, stock: 80 },
        { skuCode: "BEAN-ESP-1000", title: "1kg 商业装", attributes: { weight: "1kg" }, priceCents: 21800, compareAtCents: 25800, stock: 25 },
      ],
    },
    {
      title: "温控细口手冲壶 600ml",
      slug: "precision-gooseneck-kettle-600ml",
      subtitle: "±1℃ 精准控温 · 垂直水流鹅颈嘴",
      description: "304 食品级不锈钢内胆，支持 40℃-100℃ 自由控温与 60 分钟保温。",
      status: ProductStatus.ACTIVE,
      categorySlug: "brewing-gear",
      skus: [
        { skuCode: "GEAR-KTL-BLK", title: "哑光黑 600ml", attributes: { color: "哑光黑", volume: "600ml" }, priceCents: 32900, compareAtCents: 39900, stock: 20 },
        { skuCode: "GEAR-KTL-WHT", title: "奶油白 600ml", attributes: { color: "奶油白", volume: "600ml" }, priceCents: 32900, compareAtCents: 39900, stock: 18 },
      ],
    },
    {
      title: "陶瓷内胆真空随行杯 380ml",
      slug: "ceramic-lined-tumbler-380ml",
      subtitle: "不串味陶瓷涂层 · 6 小时保温保冷",
      description: "专为咖啡风味设计的陶瓷内胆，防漏硅胶密封圈，通勤放包安心携带。",
      status: ProductStatus.ACTIVE,
      categorySlug: "drinkware",
      skus: [
        { skuCode: "CUP-CER-GRN", title: "森系绿 380ml", attributes: { color: "森系绿" }, priceCents: 11900, compareAtCents: 14900, stock: 45 },
        { skuCode: "CUP-CER-OAT", title: "燕麦米 380ml", attributes: { color: "燕麦米" }, priceCents: 11900, compareAtCents: 14900, stock: 52 },
      ],
    },
  ];

  for (const item of demoProducts) {
    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        subtitle: item.subtitle,
        description: item.description,
        status: item.status,
        categoryId: categoryMap.get(item.categorySlug),
      },
      create: {
        title: item.title,
        slug: item.slug,
        subtitle: item.subtitle,
        description: item.description,
        status: item.status,
        categoryId: categoryMap.get(item.categorySlug),
      },
    });

    for (const sku of item.skus) {
      await prisma.productSku.upsert({
        where: { skuCode: sku.skuCode },
        update: {
          title: sku.title,
          attributes: sku.attributes,
          priceCents: sku.priceCents,
          compareAtCents: sku.compareAtCents,
          stock: sku.stock,
        },
        create: {
          productId: product.id,
          ...sku,
        },
      });
    }
  }

  console.log("Seed completed: admin@shop.local + 3 categories + 4 demo products");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
