# AI 订阅自营线上店铺系统 — 开发设计文档

> **项目仓库**：`https://github.com/CoffeeUoU/shop.git`  
> **架构模式**：前后端彻底分离 Monorepo（`Next.js 15` 纯前端 + `Hono` 独立后端 + `Prisma/PostgreSQL 17` + `Redis 7` + `Nginx`）  
> **业务形态**：自营 AI 订阅与数字权益线上商城（无实体物流，核心为自动发货、订阅周期管理、防并发重复发卡与安全风控）

---

## 1. 产品定位与核心业务形态

本系统面向个人或小团队独立运营，用于售卖各类 **AI 订阅与数字权益产品**，支持以下三种主流履约（发货）模式：

1. **自动发卡 / 兑换码模式（`AUTO_KEY`）**
   - 适用于：AI 会员兑换码、充值卡密、成品独享账号、预置 API Key 等。
   - 流程：管理员提前加密导入卡密池 → 买家支付成功 → 系统在数据库事务中原子抢占一条可用卡密并绑定至订单 → 买家在“我的权益”即时查看。
2. **周期订阅权益模式（`SUBSCRIPTION`）**
   - 适用于：自有 AI 服务或中转平台的月卡、季卡、年卡、Token 额度包。
   - 流程：买家支付成功 → 系统自动开通或顺延订阅有效期（以及增加配额额度） → 到期前自动发提醒 → 到期后自动回收权益。
3. **人工代充 / 工单履约模式（`MANUAL_FULFILLMENT`）**
   - 适用于：需要买家提供个人账号邮箱进行官方代充/升级的订阅套餐。
   - 流程：买家下单填写目标账号信息 → 支付后生成待履约工单 → 管理员在后台完成操作并回填凭证 → 系统通知买家履约完成。

---

## 2. 系统架构与技术栈

### 2.1 技术栈清单
| 层级 | 技术选型 | 职责说明 |
| :--- | :--- | :--- |
| **纯前端 (`apps/web`)** | Next.js 15 (App Router) + React 19 + TS + Tailwind CSS v4 + TanStack Query + Zustand + React Hook Form | 买家商城、下单支付页、我的订阅/卡密中心、商家管理后台（`/admin`）；**零数据库与密钥依赖** |
| **独立后端 (`apps/api`)** | Hono (`@hono/node-server`) + Zod Validator + Pino + `jose` (JWT) + `bcryptjs` | 业务 API、鉴权、防刷限流、支付回调验签、加密卡密自动发货、订阅状态机 |
| **数据层 (`packages/db`)** | PostgreSQL 17 + Prisma 6 | 核心交易、卡密池、订阅周期、支付流水与操作审计存储（强 ACID 事务） |
| **共享契约 (`packages/shared`)** | TypeScript + Zod v4 | 前后端共享入参校验、枚举、金额格式化，配合 Hono RPC 实现端到端类型安全 |
| **缓存与异步队列** | Redis 7 (`ioredis`) + BullMQ（Phase 4 接入） | IP/用户限流、支付回调幂等锁、15 分钟超时关单、订阅到期扫描提醒 |
| **网关与部署** | Nginx + Docker Compose + Cloudflare/WAF | 静态资源缓存、API 限流防 CC、HTTPS 终止、数据库与 Redis 仅内网隔离 |

### 2.2 系统拓扑图
```mermaid
flowchart LR
    U["买家 / 管理员浏览器"] --> CDN["Cloudflare / WAF + CDN"]
    CDN --> NGX["Nginx 网关 (80/443, IP 限流)"]
    NGX -->|"/ 商城与后台页面"| WEB["apps/web (Next.js :3000)"]
    NGX -->|"/api/* 核心接口"| API["apps/api (Hono :4000)"]
    WEB -.->|"SSR 内网调用"| API
    API --> PG["PostgreSQL 17 (内网)"]
    API --> REDIS["Redis 7 (内网)"]
    API --> PAY["支付渠道 (微信/支付宝/Stripe)"]
    API --> MAIL["邮件通知 (Resend / SMTP)"]
```

---

## 3. 核心数据模型设计（从实物模型升级为 AI 订阅模型）

相比通用实物商城，AI 订阅店铺去掉了实体收货地址与快递发货，重点新增 **套餐周期（`ProductPlan`）**、**加密卡密池（`InventoryKey`）**、**用户订阅权益（`Subscription`）**、**发货记录（`DeliveryRecord`）**、**优惠码（`Coupon`）** 与 **审计日志（`AuditLog`）**。

> **金额规范**：全库金额一律使用 `Int` 类型以**“分”（`*Cents`）**存储（如 `¥149.00` 存为 `14900`），严禁使用浮点数。

### 3.1 核心表设计清单

1. **`User`（用户表）**
   - `id`, `email` (unique), `passwordHash`, `name`, `role` (`CUSTOMER | ADMIN`), `status` (`ACTIVE | BANNED`), `lastLoginIp`, `createdAt`, `updatedAt`
2. **`Category`（AI 产品分类表）**
   - `id`, `name`, `slug` (unique), `description`, `sortOrder`
   - 示例：AI 对话会员、AI 绘画与视频、API 额度包、效率插件
3. **`Product`（AI 产品主表）**
   - `id`, `title`, `slug` (unique), `subtitle`, `description` (Markdown 介绍), `coverImage`, `categoryId`, `status` (`DRAFT | ACTIVE | ARCHIVED`), `sortOrder`
4. **`ProductPlan`（订阅套餐 / 规格表，替代传统 SKU）**
   - `id`, `productId`, `planCode` (unique), `title`（如“月付 Pro”、“年付 Pro 享 8 折”）
   - `billingCycle`：`ONE_TIME | MONTHLY | QUARTERLY | YEARLY`
   - `durationDays`：`Int?`（例如 30 / 90 / 365 天）
   - `deliveryType`：`AUTO_KEY | SUBSCRIPTION | MANUAL_FULFILLMENT`
   - `priceCents` (`Int`), `compareAtCents` (`Int?`)
   - `quotaAmount` (`Int?`，如额度包对应的 Token/次数)
   - `maxPerUser` (`Int?`，单用户限购数，防黄牛扫货)
   - `requiresAccountInput` (`Boolean`，人工代充套餐需买家填写充值邮箱/账号)
   - `isActive` (`Boolean`)
5. **`InventoryKey`（加密卡密 / 账号库存池）**
   - `id`, `planId`, `ciphertext`（**AES-256-GCM 加密后的密文**）, `iv`, `authTag`, `keyFingerprint`（SHA-256 哈希，用于去重校验，防重复导入同一条卡密）
   - `status`：`AVAILABLE | RESERVED | DELIVERED | VOID`
   - `orderId` (`String?`), `reservedUntil` (`DateTime?`), `deliveredAt` (`DateTime?`)
   - **索引**：`@@index([planId, status])`、`@@unique([keyFingerprint])`
6. **`Order`（订单表）**
   - `id`, `orderNo` (unique，如 `AI20261230xxxxxx`), `userId`, `planId`
   - `quantity` (`Int`, 默认 1)
   - `unitPriceCents`, `discountCents`, `totalCents`
   - `planSnapshot` (`Json`，锁死下单时的产品名、套餐名、周期、发货模式)
   - `buyerInput` (`Json?`，人工代充时买家填写的目标账号/备注)
   - `status`：`PENDING_PAYMENT | PAID | FULFILLING | FULFILLED | FAILED | CANCELLED | REFUNDED`
   - `clientIp`, `userAgent`（风控留痕）
   - `paidAt`, `fulfilledAt`, `expiresAt`（下单后 15 分钟自动过期）, `cancelledAt`
7. **`Payment`（支付流水表）**
   - `id`, `orderId`, `provider` (`WECHAT | ALIPAY | STRIPE | MOCK`)
   - `outTradeNo` (unique), `transactionId` (`String?`, unique，第三方支付单号)
   - `amountCents`, `status` (`PENDING | SUCCEEDED | FAILED | REFUNDED`)
   - `rawPayload` (`Json?`), `paidAt`
8. **`Subscription`（用户有效订阅权益表）**
   - `id`, `userId`, `productId`, `planId`, `lastOrderId`
   - `status`：`ACTIVE | EXPIRING_SOON | EXPIRED | REVOKED`
   - `startedAt`, `expiresAt`, `remainingQuota` (`Int?`)
   - `autoRenew` (`Boolean`, 默认 `false`)
   - **约束**：`@@unique([userId, productId])`（同一产品的续费自动顺延有效期）
9. **`DeliveryRecord`（数字发货凭证表）**
   - `id`, `orderId`, `userId`, `deliveryType`
   - `payloadCiphertext` / `iv` / `authTag`（发出的卡密或代充凭证密文）
   - `note`（人工代充说明）
   - `viewCount` (`Int`, 默认 0，记录买家查看次数便于售后核查), `lastViewedAt`
10. **`Coupon` & `CouponRedemption`（优惠码表）**
    - 支持满减/百分比折扣、总发放上限、单人限用次数、有效期、指定套餐生效。
11. **`AuditLog`（后台敏感操作审计表）**
    - `id`, `actorUserId`, `action`（如 `IMPORT_KEYS`, `MANUAL_FULFILL`, `REFUND_ORDER`, `UPDATE_PRICE`）, `targetType`, `targetId`, `detail` (`Json`), `ip`, `createdAt`

---

## 4. 核心业务流程与高并发防坑设计

### 4.1 下单支付与自动发货时序图
```mermaid
sequenceDiagram
    actor Buyer as 买家
    participant Web as apps/web
    participant API as apps/api
    participant Redis as Redis 7
    participant DB as PostgreSQL 17
    participant Pay as 支付网关

    Buyer->>Web: 选择 AI 套餐并点击购买
    Web->>API: POST /api/orders (幂等键 + 套餐ID)
    API->>DB: 校验套餐状态/限购/可用卡密数 -> 创建 PENDING_PAYMENT 订单 (15分钟过期)
    API-->>Web: 返回 orderNo 与支付参数
    Buyer->>Pay: 完成付款
    Pay->>API: POST /api/payments/webhook/:provider (异步通知)
    API->>API: 1. 校验签名与金额
    API->>Redis: 2. 获取幂等分布式锁 lock:pay:{orderNo}
    API->>DB: 3. 事务: 更新 Payment=SUCCEEDED, Order=PAID
    alt AUTO_KEY 自动发卡
        API->>DB: SELECT ... FROM InventoryKey WHERE planId=? AND status='AVAILABLE' FOR UPDATE SKIP LOCKED LIMIT qty
        API->>DB: 标记卡密 DELIVERED + 写入 DeliveryRecord + Order=FULFILLED
    else SUBSCRIPTION 订阅开通/顺延
        API->>DB: expiresAt = max(now, currentExpiresAt) + durationDays -> Order=FULFILLED
    else MANUAL_FULFILLMENT 人工代充
        API->>DB: Order=FULFILLING (等待管理员后台处理)
    end
    API-->>Pay: 返回 200 SUCCESS
    Buyer->>Web: 轮询订单状态 / 进入“我的权益”查看卡密与有效期
```

### 4.2 四个必须守住的并发与资金底线
1. **绝不重复发卡（核心防线）**
   - 严禁“先 `findFirst` 再 `update`”的非原子写法！
   - 必须在 PostgreSQL 事务内使用 `FOR UPDATE SKIP LOCKED` 锁定并抢占 `AVAILABLE` 状态卡密，保证高并发下任意两条并发支付请求绝对不会分配到同一条卡密。
2. **支付回调幂等与金额校验**
   - 支付平台可能重复推送多次 Webhook。必须同时满足：
     - 严格验证第三方签名；
     - 核对回调金额 `callbackAmountCents === order.totalCents`；
     - 在事务内使用条件更新 `WHERE id = orderId AND status = 'PENDING_PAYMENT'`，若影响行数为 0 直接返回成功、绝不二次发货。
3. **订阅续费防“吞天数”**
   - 用户已有生效订阅且 `expiresAt > now` 时再次续费，新到期时间必须按 `currentExpiresAt + durationDays` 顺延；若已过期则从 `now + durationDays` 重新计算。
4. **库存不足异常兜底**
   - 若因极端情况付款后卡密池为空，事务不得静默丢单：将订单标记为 `FAILED`（待人工补发/自动告警管理员），绝不吞掉已支付状态。

---

## 5. API 接口规划（`apps/api`）

所有接口统一前缀 `/api`，采用 Zod 入参校验，通过 Hono 导出 `AppType` 供 `apps/web` 自动推导类型。

### 5.1 认证与账户（`/api/auth`）
- `POST /api/auth/register`：邮箱注册（限流 + 密码强度校验）
- `POST /api/auth/login`：邮箱密码登录，下发 `HttpOnly` JWT Cookie（同时支持返回 Bearer Token）
- `POST /api/auth/logout`：清除会话 Cookie
- `GET /api/auth/me`：获取当前登录用户信息

### 5.2 买家商城目录（`/api/products`）
- `GET /api/products/categories`：获取分类列表
- `GET /api/products`：分页查询上架 AI 产品及各周期套餐、实时可售状态
- `GET /api/products/:slug`：产品详情与全部激活套餐（自动计算 `AUTO_KEY` 的实时可用库存数）

### 5.3 订单、支付与用户权益（需 `requireAuth`）
- `POST /api/orders`：创建订单（校验限购、优惠码、库存、生成支付参数）
- `GET /api/orders`：我的订单列表
- `GET /api/orders/:orderNo`：订单详情（含支付状态轮询）
- `POST /api/orders/:orderNo/cancel`：手动取消未支付订单
- `POST /api/payments/mock/pay`（仅开发环境启用）：模拟支付成功并触发完整自动发货流程
- `POST /api/payments/webhook/:provider`：微信 / 支付宝 / Stripe 异步回调入口（无需用户登录，但强制签名验证）
- `GET /api/me/subscriptions`：我的有效订阅与到期时间列表
- `GET /api/me/deliveries/:orderNo`：解密查看该订单已发放的卡密/凭证（校验归属权 + 递增 `viewCount`）

### 5.4 商家管理后台（需 `requireAdmin`）
- `GET /api/admin/overview`：今日/累计营收、订单数、活跃订阅数、低库存卡密预警
- `GET / POST / PATCH /api/admin/products`：产品与订阅套餐增删改查、上下架
- `POST /api/admin/plans/:planId/keys/import`：批量加密导入卡密（自动按 `keyFingerprint` 去重，返回成功/重复数量）
- `GET / PATCH /api/admin/keys`：查看卡密池统计（仅展示脱敏前后缀，不批量明文导出）及作废异常卡密
- `GET /api/admin/orders`：订单检索与筛选
- `POST /api/admin/orders/:orderNo/fulfill`：人工代充订单回填凭证并完成履约
- `POST /api/admin/orders/:orderNo/refund`：发起退款、回收订阅权益并记录审计日志
- `GET / POST / PATCH /api/admin/coupons`：优惠码管理
- `GET /api/admin/audit-logs`：后台敏感操作日志查询

---

## 6. 安全、风控与生产运维规范

### 6.1 虚拟商品专项安全要求
1. **卡密加密落库**：
   - 使用独立环境变量 `KEY_ENCRYPTION_SECRET`（32 字节密钥）配合 Node 原生 `crypto` `aes-256-gcm` 加密；
   - 数据库泄露时攻击者也无法直接读取明文卡密；
   - 日志（Pino）严禁打印卡密明文、支付私钥、JWT 令牌与密码。
2. **多层防刷限流**：
   - **第一层（Nginx）**：全站 `/api/*` 按 IP 限流 `20r/s`（见 [nginx.conf](file:///c:/Users/Administrator/Desktop/dy/deploy/nginx/nginx.conf)）。
   - **第二层（Redis 业务限流）**：
     - 登录/注册：每 IP 每分钟 ≤ 10 次；
     - 创建订单：每用户每分钟 ≤ 5 次，且限制同一用户未支付订单数 ≤ 3 笔（防止恶意锁单/刷单）；
     - 解密查看卡密：每用户每分钟 ≤ 20 次。
3. **后台访问隔离**：
   - 所有 `/api/admin/*` 接口必须强制挂载 `requireAdmin` 中间件；
   - 生产上线可在 Nginx 层为 `/admin` 与 `/api/admin/*` 配置独立二级域名或 IP 白名单。
4. **端口与内网隔离（本地 vs 生产）**：
   - **本地开发**：前端直接运行在 `localhost:3000`，独立后端直接运行在 `localhost:4000` 方便调试。
   - **生产上线**：通过 [docker-compose.prod.yml](file:///c:/Users/Administrator/Desktop/dy/docker-compose.prod.yml) 与 [nginx.conf](file:///c:/Users/Administrator/Desktop/dy/deploy/nginx/nginx.conf) 运行，**云服务器防火墙仅对外开放 `80` / `443`（Nginx）**；前端 `:3000`、后端 `:4000`、PostgreSQL `:5432`、Redis `:6379` **全部仅监听 Docker 内网，严禁暴露公网端口**，公网统一通过域名 `/` 与 `/api/*` 访问。

### 6.2 备份与容灾
- 每日定时执行 `pg_dump` 压缩备份数据库并同步至对象存储（OSS/COS/R2），保留最近 30 天；
- **务必离线妥善备份 `.env` 中的 `KEY_ENCRYPTION_SECRET`**，否则数据库恢复后无法解密历史卡密。

---

## 7. 分阶段开发实施计划（Milestone）

### Phase 1：AI 订阅核心 MVP 闭环（预计优先完成）
- [ ] 升级 `packages/db/prisma/schema.prisma` 为 AI 订阅模型并写入演示数据（AI 会员月卡/年卡、加密测试卡密池）
- [ ] 实现加密工具（AES-256-GCM）与 `packages/shared` 共享 Schema
- [ ] 实现用户注册/登录/登出（`/api/auth/*` + 登录注册页）
- [ ] 实现商品与订阅套餐展示页（支持选择月付/季付/年付周期与实时库存显示）
- [ ] 实现创建订单 + 开发期模拟支付 + **自动发卡（`FOR UPDATE SKIP LOCKED`）与订阅顺延开通**
- [ ] 实现买家“我的订单与权益中心”（查看订阅到期日、安全解密复制卡密）

### Phase 2：商家管理后台（`/admin` 完整可用）
- [ ] 为 `/admin` 页面与 `/api/admin/*` 接入严格管理员鉴权拦截
- [ ] 产品与订阅套餐管理（新增/编辑/上下架/定价）
- [ ] **卡密池批量导入与去重** + 低库存预警展示
- [ ] 订单管理列表 + 人工代充工单履约回填 + 退款与权益回收
- [ ] 敏感操作审计日志（`AuditLog`）

### Phase 3：真实支付、通知与营销增长
- [ ] 接入真实支付渠道（按目标市场优先接 **微信支付 / 支付宝** 或 **Stripe**）与 Webhook 验签回调
- [ ] 接入邮件服务（Resend / SMTP）：付款成功自动发收据与订阅通知、到期前 3 天续费提醒
- [ ] 上线优惠码系统（折扣券、限时活动价）

### Phase 4：高并发加固、定时任务与生产上线
- [ ] 接入 **BullMQ** Worker：15 分钟未支付自动关单、每日订阅到期状态扫描
- [ ] 配置域名 HTTPS（Let's Encrypt / Cloudflare）、WAF 规则、数据库定时自动备份
- [ ] 压测验证（并发抢同一条卡密测试 + 限流测试）并正式部署上线
