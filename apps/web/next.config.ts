import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@shop/shared"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
