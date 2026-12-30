# CoffeeUoU Shop

基于 **全栈 TypeScript 前后端彻底分离架构（Next.js + Hono + Prisma + PostgreSQL + Redis）** 搭建的独立自营商城。

## 架构目录
```text
.
├── apps/
│   ├── web/              # @shop/web — 纯前端 Next.js 15 (:3000)，零数据库依赖
│   └── api/              # @shop/api — 独立后端 Hono API (:4000)，独占 DB/Redis/限流/鉴权
├── packages/
│   ├── db/               # @shop/db — PostgreSQL + Prisma 6 数据模型（10 张核心表）与种子脚本
│   └── shared/           # @shop/shared — 前后端共享 Zod 校验规则与金额格式化工具
├── deploy/
│   └── nginx/nginx.conf  # 生产 Nginx 网关（IP 限流 + 安全头 + 前后端路由分发）
├── docker-compose.yml        # 本地开发 PostgreSQL 17 + Redis 7
└── docker-compose.prod.yml   # 生产编排（Nginx + Web + API + 内网隔离 Postgres/Redis）
```

## 核心特性
- **物理前后端分离**：`apps/web` 与 `apps/api` 各自独立构建、独立端口、独立 Docker 镜像；前端零数据库依赖。
- **端到端类型安全**：后端 Hono 导出 `AppType`，前端通过 `hono/client` (`hc<AppType>`) 获得强类型提示，且前后端共享 `packages/shared` 中的 Zod 校验规则。
- **生产防护基础**：后端内置 `secureHeaders`、CORS 白名单、Redis IP 限流与 Pino 结构化日志；生产编排中数据库与 Redis 仅监听 Docker 内网不暴露公网端口。
- **完整自营电商数据模型**：用户、收货地址、分类、商品、多规格 SKU（整数“分”存价）、购物车、订单快照、支付流水。

## 本地快速启动
1. 启动本地 PostgreSQL 与 Redis：
   ```powershell
   docker compose up -d
   ```
2. 安装依赖、生成 Prisma 客户端并同步数据（数据库已初始化时可跳过建表和种子）：
   ```powershell
   npm install
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
3. 一键同时启动独立后端（`:4000`）与前端（`:3000`）：
   ```powershell
   npm run dev
   ```

访问地址：
- 商城前台：`http://localhost:3000`
- 管理后台：`http://localhost:3000/admin`
- 后端健康检查：`http://localhost:4000/api/health`
- 商品列表接口：`http://localhost:4000/api/products`

默认开发管理员（种子数据）：`admin@shop.local` / `Admin123456!`

## 生产构建与部署
```powershell
npm run typecheck
npm run lint
npm run build
```
云服务器一键部署（先配置强密码与 `AUTH_SECRET`）：
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
