import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,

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

  /* Security response headers for self-hosted `next start` parity with vercel.json. */
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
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
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
    ];
  },
};

export default nextConfig;
