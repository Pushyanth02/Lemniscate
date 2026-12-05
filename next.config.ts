import type { NextConfig } from "next";

const isStaticExport =
  process.env.STATIC_EXPORT === "true" || process.env.GITHUB_PAGES === "true";

const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").trim();
const basePath =
  isStaticExport && rawBasePath && rawBasePath !== "/"
    ? `/${rawBasePath.replace(/^\/+|\/+$/g, "")}`
    : undefined;

const nextConfig: NextConfig = {
  reactStrictMode: true,

  /* Production build isolation: `next build` normally shares .next with the
   * dev server, which can corrupt the dev cache mid-session. Setting
   * NEXT_DIST_DIR (e.g. .next-build) keeps a manual production build off the
   * dev server's turf; unset, everything stays stock. */
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),

  /* Dual-mode output:
   * - Default (Node / full-stack): enables authenticated Cloud SQL API routes (/api/cloud/*).
   * - GitHub Pages / static export (STATIC_EXPORT=true or GITHUB_PAGES=true): emits ./out
   *   with trailingSlash and optional repository basePath. */
  ...(isStaticExport
    ? {
        output: "export" as const,
        trailingSlash: true,
        ...(basePath ? { basePath, assetPrefix: basePath } : {}),
      }
    : {}),

  /* Photographic assets ship unoptimized so both server and static builds behave identically. */
  images: { unoptimized: true },

  /* Never ship browser source maps in production. */
  productionBrowserSourceMaps: false,

  /* Allow local dev origins plus the preview hosts the sandbox serves
   * the dev server under, so dev chunks/fonts aren't cross-origin blocked. */
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "*.run.app",
    "**.run.app",
    "*.space-z.ai",
  ],
};

export default nextConfig;
