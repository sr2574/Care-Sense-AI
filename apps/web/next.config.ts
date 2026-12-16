import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Use standalone builds only when building Docker images (`DOCKER_BUILD=1`),
  // keeping native Node (`npm start` on Render) and Vercel builds standard.
  ...(process.env.DOCKER_BUILD === "1" ? { output: "standalone" as const } : {}),
  // CI runs `tsc --noEmit` directly; skip duplicate tsc pass during Render builds to avoid heap OOM.
  typescript: {
    ignoreBuildErrors: process.env.RENDER === "true",
  },
  transpilePackages: ["three"],
  async rewrites() {
    return [
      {
        source: "/understanding",
        destination: "/understanding.html",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
