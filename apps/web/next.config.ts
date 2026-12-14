import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Use standalone builds for Docker while letting Vercel manage native Next.js output.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  transpilePackages: ["three"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Proxy /api/* to FastAPI when API_URL is configured (or local dev fallback).
  ...(process.env.API_URL
    ? {
        async rewrites() {
          const target = process.env.API_URL!.replace(/\/$/, "");
          return [
            {
              source: "/api/:path*",
              destination: `${target}/api/:path*`,
            },
          ];
        },
      }
    : !process.env.VERCEL
      ? {
          async rewrites() {
            return [
              {
                source: "/api/:path*",
                destination: "http://127.0.0.1:8000/api/:path*",
              },
            ];
          },
        }
      : {}),
};

export default withNextIntl(nextConfig);
