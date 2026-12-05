#!/usr/bin/env node
/**
 * Builds the static GitHub Pages bundle into ./out.
 *
 * Next.js `output: "export"` does not allow dynamic App Router API routes,
 * so this script temporarily stashes `src/app/api` during the static export
 * and unconditionally restores it in a `finally` block. On GitHub Pages,
 * Lemniscate seamlessly uses Firebase Auth + Cloud Firestore + IndexedDB.
 */

import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const root = process.cwd();
const apiDir = resolve(root, "src/app/api");
const backupDir = resolve(root, ".api-pages-backup");
const outDir = resolve(root, "out");
const buildDir = resolve(root, ".next-pages");

let movedApi = false;

function restoreApi() {
  if (movedApi && existsSync(backupDir) && !existsSync(apiDir)) {
    renameSync(backupDir, apiDir);
    movedApi = false;
  }
}

process.on("SIGINT", () => {
  restoreApi();
  process.exit(130);
});
process.on("SIGTERM", () => {
  restoreApi();
  process.exit(143);
});

try {
  if (existsSync(backupDir)) {
    if (!existsSync(apiDir)) {
      renameSync(backupDir, apiDir);
    } else {
      throw new Error(
        "Found both src/app/api and .api-pages-backup. Resolve manually before running build:pages.",
      );
    }
  }
  if (existsSync(outDir)) {
    rmSync(outDir, { recursive: true, force: true });
  }
  if (existsSync(buildDir)) {
    rmSync(buildDir, { recursive: true, force: true });
  }

  if (existsSync(apiDir)) {
    renameSync(apiDir, backupDir);
    movedApi = true;
  }

  const nextBin = resolve(root, "node_modules/.bin/next");
  const result = spawnSync(nextBin, ["build"], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "production",
      STATIC_EXPORT: "true",
      GITHUB_PAGES: "true",
      NEXT_DIST_DIR: ".next-pages",
    },
  });

  if (result.status !== 0) {
    throw new Error(`Next.js static export failed with code ${result.status ?? 1}`);
  }

  // With custom distDir + output:"export", Next.js 16 writes static export to out/ or distDir.
  const indexInOut = resolve(outDir, "index.html");
  const indexInDist = resolve(buildDir, "index.html");

  if (!existsSync(indexInOut) && existsSync(indexInDist)) {
    renameSync(buildDir, outDir);
  } else if (existsSync(buildDir)) {
    rmSync(buildDir, { recursive: true, force: true });
  }

  if (!existsSync(resolve(outDir, "index.html"))) {
    throw new Error("Static export did not produce out/index.html.");
  }

  // Rewrite root-relative /fonts/ CSS URLs when deploying under a project subpath (e.g. /Lemniscate).
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (basePath && basePath !== "/") {
    const rewriteFontsInDir = (dir) => {
      if (!existsSync(dir)) return;
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        const st = statSync(full);
        if (st.isDirectory()) {
          rewriteFontsInDir(full);
        } else if (entry.endsWith(".css")) {
          const css = readFileSync(full, "utf8");
          if (css.includes("url(/fonts/")) {
            writeFileSync(full, css.replaceAll("url(/fonts/", `url(${basePath}/fonts/`));
          }
        }
      }
    };
    rewriteFontsInDir(resolve(outDir, "_next/static"));
  }

  // Prevent GitHub Pages Jekyll from ignoring _next/ static asset folders.
  writeFileSync(resolve(outDir, ".nojekyll"), "");
  process.stdout.write(
    "GitHub Pages static export ready in ./out (with .nojekyll).\n",
  );
} finally {
  restoreApi();
}
