import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  noExternal: ["@shop/db", "@shop/shared"],
  external: [
    "@prisma/client",
    ".prisma/client",
    "hono",
    "@hono/node-server",
    "@hono/zod-validator",
    "ioredis",
    "bcryptjs",
    "jose",
    "pino",
    "dotenv",
    "zod",
  ],
});
