import type { NextConfig } from "next";
import { buildPublicEnv } from "./src/lib/public-env";

const isProd = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  reactStrictMode: true,

  /* Automatically inject all public NEXT_PUBLIC_* variables from project
   * metadata (firebase-applet-config.json, package.json, hosting context)
   * with explicit process.env override precedence for zero-code rotation. */
  env: buildPublicEnv(),

  /* Production build isolation: `next build` normally shares .next with the
   * dev server, which can corrupt the dev cache mid-session. Setting
   * NEXT_DIST_DIR (e.g. .next-build) keeps a manual production build off the
   * dev server's turf; on Vercel (unset) Next.js uses standard .next/. */
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),

  /* Photographic assets ship unoptimized so server and local runs match identically. */
  images: { unoptimized: true },

  /* Never ship browser source maps in production. */
  productionBrowserSourceMaps: false,

  /* Keep native Node database and Firebase Admin packages external for Vercel serverless builds. */
  serverExternalPackages: ["pg", "firebase-admin"],

  /* Allow local dev origins plus preview hosts so dev chunks/fonts aren't blocked. */
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "*.run.app",
    "**.run.app",
    "*.vercel.app",
    "*.space-z.ai",
  ],

  /* Security and caching response headers for self-hosted `next start` parity with vercel.json. */
  async headers() {
    const globalHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Cross-Origin-Opener-Policy",
        value: "same-origin-allow-popups",
      },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      ...(isProd
        ? [
            {
              key: "Strict-Transport-Security",
              value: "max-age=63072000; includeSubDomains; preload",
            },
          ]
        : []),
    ];

    return [
      {
        source: "/(.*)",
        headers: globalHeaders,
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
