import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  annotations,
  bookChapters,
  bookmarks,
  books,
  readingLogs,
  stories,
  users,
} from "../src/db/schema";
import {
  deleteMarkSchema,
  patchBookSchema,
  readingLogSchema,
  safeIdSchema,
  upsertBookSchema,
  upsertMarkSchema,
  upsertStorySchema,
} from "../src/lib/cloud-schemas";

const ROOT = resolve(import.meta.dir, "..");

describe("Lemniscate v2.1.2 Cloud SQL Schema, Validation & Vercel Readiness", () => {
  test("Drizzle schema defines all 7 required PostgreSQL tables", () => {
    expect(users).toBeDefined();
    expect(books).toBeDefined();
    expect(bookChapters).toBeDefined();
    expect(bookmarks).toBeDefined();
    expect(annotations).toBeDefined();
    expect(stories).toBeDefined();
    expect(readingLogs).toBeDefined();
  });

  test("safeIdSchema rejects traversal, slashes, empty strings, and oversized ids", () => {
    expect(safeIdSchema.safeParse("doc_abc123").success).toBe(true);
    expect(safeIdSchema.safeParse("").success).toBe(false);
    expect(safeIdSchema.safeParse(".").success).toBe(false);
    expect(safeIdSchema.safeParse("..").success).toBe(false);
    expect(safeIdSchema.safeParse("a/b").success).toBe(false);
    expect(safeIdSchema.safeParse("a\\b").success).toBe(false);
    expect(safeIdSchema.safeParse("x".repeat(129)).success).toBe(false);
  });

  test("upsertBookSchema accepts valid book + chapters and rejects invalid values", () => {
    const valid = upsertBookSchema.safeParse({
      id: "doc_test_1",
      title: "The Left Hand of Darkness",
      author: "Ursula K. Le Guin",
      sourceType: "epub",
      mimeType: "application/epub+zip",
      byteSize: 120_000,
      status: "ready",
      error: null,
      warnings: [],
      summary: null,
      language: "en",
      coverGradient: "linear-gradient(135deg, #222, #555)",
      chapterCount: 1,
      wordCount: 500,
      charCount: 3000,
      readingProgress: 25.5,
      lastChunkIndex: 3,
      favorite: true,
      tags: ["sci-fi"],
      collection: "Favorites",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastReadAt: Date.now(),
      chapters: [
        {
          id: "ch_0",
          title: "A Parade in Erhenrang",
          startChunk: 0,
          chunks: [{ id: "c_0", kind: "p", text: "I'll make my report as if I told a story." }],
        },
      ],
    });
    expect(valid.success).toBe(true);

    expect(
      upsertBookSchema.safeParse({
        id: "doc_bad",
        title: "",
        sourceType: "exe",
        readingProgress: 250,
        createdAt: -1,
        updatedAt: 0,
      }).success,
    ).toBe(false);
  });

  test("patchBookSchema, mark, story, and readingLog schemas validate properly", () => {
    expect(patchBookSchema.safeParse({ readingProgress: 42.5, favorite: true }).success).toBe(true);
    expect(patchBookSchema.safeParse({ readingProgress: 105 }).success).toBe(false);

    expect(
      upsertMarkSchema.safeParse({
        kind: "bookmark",
        id: "bm_1",
        bookId: "doc_1",
        chunkIndex: 4,
        label: "Key passage",
        note: "",
        createdAt: Date.now(),
      }).success,
    ).toBe(true);

    expect(
      upsertMarkSchema.safeParse({
        kind: "annotation",
        id: "an_1",
        bookId: "doc_1",
        chunkIndex: 4,
        startOffset: 0,
        endOffset: 12,
        text: "Selected text",
        note: "Great insight",
        color: "gold",
        createdAt: Date.now(),
      }).success,
    ).toBe(true);

    expect(deleteMarkSchema.safeParse({ kind: "bookmark", id: "bm_1" }).success).toBe(true);
    expect(
      upsertStorySchema.safeParse({
        id: "st_1",
        sourceDocumentId: "doc_1",
        title: "Epilogue",
        mode: "continue",
        body: "The snow fell softly.",
        status: "done",
        progress: 100,
        step: "Complete",
        error: null,
        createdAt: Date.now(),
      }).success,
    ).toBe(true);

    expect(readingLogSchema.safeParse({ dateIso: "2026-12-05", seconds: 900 }).success).toBe(true);
    expect(readingLogSchema.safeParse({ dateIso: "bad-date", seconds: 900 }).success).toBe(false);
  });

  test("package.json is upgraded to v2.1.2 with start, db:push scripts, devDependencies hygiene, and security overrides", () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")) as {
      version: string;
      scripts: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      overrides?: Record<string, string>;
    };
    expect(pkg.version).toBe("2.1.2");
    expect(pkg.scripts.start).toBeDefined();
    expect(pkg.scripts["db:push"]).toBeDefined();
    expect(pkg.scripts["build:pages"]).toBeUndefined();
    expect(pkg.overrides?.["@grpc/grpc-js"]).toBeDefined();
    expect(pkg.overrides?.esbuild).toBeDefined();
    expect(pkg.dependencies?.["drizzle-kit"]).toBeUndefined();
    expect(pkg.dependencies?.["@types/pg"]).toBeUndefined();
    expect(pkg.devDependencies?.["drizzle-kit"]).toBeDefined();
    expect(pkg.devDependencies?.["@types/pg"]).toBeDefined();
  });

  test("Vercel configuration, CI workflow, security rules, and automated public env config are properly configured", () => {
    expect(existsSync(resolve(ROOT, ".github/workflows/ci.yml"))).toBe(true);
    expect(existsSync(resolve(ROOT, ".github/workflows/pages.yml"))).toBe(false);
    expect(existsSync(resolve(ROOT, "scripts/build-pages.mjs"))).toBe(false);
    expect(existsSync(resolve(ROOT, "vercel.json"))).toBe(true);
    expect(existsSync(resolve(ROOT, ".env.example"))).toBe(true);
    expect(existsSync(resolve(ROOT, "firebase-blueprint.json"))).toBe(true);
    expect(existsSync(resolve(ROOT, "firestore.rules"))).toBe(true);
    expect(existsSync(resolve(ROOT, "security_spec.md"))).toBe(true);
    expect(existsSync(resolve(ROOT, "AUDIT_REPORT.md"))).toBe(true);

    const vercelConfig = readFileSync(resolve(ROOT, "vercel.json"), "utf8");
    const layoutSource = readFileSync(resolve(ROOT, "src/app/layout.tsx"), "utf8");
    for (const target of [vercelConfig, layoutSource]) {
      expect(target).toContain("firestore.googleapis.com");
      expect(target).toContain("accounts.google.com");
      expect(target).toContain("apis.google.com");
      expect(target).toContain("ssl.gstatic.com");
      expect(target).toContain("https://*.firebaseapp.com");
    }
    expect(vercelConfig).toContain("same-origin-allow-popups");

    const envExample = readFileSync(resolve(ROOT, ".env.example"), "utf8");
    expect(envExample).toContain("SQL_HOST=");
    expect(envExample).toContain("SQL_USER=");
    expect(envExample).not.toContain("NEXT_PUBLIC_");
    expect(envExample).not.toContain("DATABASE_URL");
    expect(envExample).not.toContain("GITHUB_PAGES");

    const nextConfigSrc = readFileSync(resolve(ROOT, "next.config.ts"), "utf8");
    expect(nextConfigSrc).toContain("buildPublicEnv");
    expect(nextConfigSrc).toContain("env: buildPublicEnv()");
  });
});
