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
  // In standalone local dev/start (outside Vercel Services edge routing), proxy /api/* to FastAPI.
  ...(!process.env.VERCEL
    ? {
        async rewrites() {
          const target = (process.env.API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
          return [
            {
              source: "/api/:path*",
              destination: `${target}/api/:path*`,
            },
          ];
        },
      }
    : {}),
};

export default withNextIntl(nextConfig);
