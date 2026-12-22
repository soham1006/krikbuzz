import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@krikbuzz/shared"],
  reactStrictMode: true,
};

export default nextConfig;
