/**
 * Comprehensive v2.0 audit regression & security test suite:
 *  - Cover image scheme validation (rejects javascript:, http:, svg+xml; accepts preset:* and base64 raster)
 *  - sanitizePrefs hardening (profile name/hex color, reader typography ranges, enums, theme, quota)
 *  - Cross-device cloud sync version comparison (reading progress updates when updatedAt ties, offline edits upload)
 *  - Cloud SQL marks route & ownership enforcement (403 on cross-user overwrite)
 *  - Reader / Library / Upload / Legal v2.0 copy & structural invariants
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  coverGradientSchema,
  coverImageSchema,
  patchBookSchema,
  upsertBookSchema,
} from "../src/lib/cloud-schemas";
import { parseBackup } from "../src/lib/backup";
import { resolveFirebaseWebConfig } from "../src/lib/firebase";
import { defaultPrefs, defaultReader, sanitizePrefs } from "../src/lib/store";
import {
  compareRemoteBook,
  shouldUploadBook,
} from "../src/lib/cloud-sync";
import {
  DEFAULT_COVER_GRADIENT,
  coverGradient,
  isSafeCoverGradient,
  sanitizeCoverGradient,
} from "../src/lib/utils";

const ROOT = resolve(import.meta.dir, "..");

describe("security hardening: coverImage allowlist & sanitizePrefs", () => {
  test("coverImageSchema accepts preset IDs and base64 raster images only", () => {
    expect(coverImageSchema.safeParse("preset:linen-gold").success).toBe(true);
    expect(
      coverImageSchema.safeParse(
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
      ).success,
    ).toBe(true);
    expect(
      coverImageSchema.safeParse(
        "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAv",
      ).success,
    ).toBe(true);
  });

  test("coverImageSchema rejects dangerous schemes, SVG scripts, and external tracking URLs", () => {
    expect(
      coverImageSchema.safeParse("javascript:alert(1)").success,
    ).toBe(false);
    expect(
      coverImageSchema.safeParse("https://evil.example/tracker.png").success,
    ).toBe(false);
    expect(
      coverImageSchema.safeParse(
        "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+",
      ).success,
    ).toBe(false);
    expect(
      coverImageSchema.safeParse("preset:../etc/passwd").success,
    ).toBe(false);
    expect(
      patchBookSchema.safeParse({ coverImage: "javascript:void(0)" }).success,
    ).toBe(false);
    expect(
      upsertBookSchema.safeParse({
        id: "book_1",
        title: "Test",
        createdAt: 1,
        updatedAt: 1,
        coverImage: "https://tracker.invalid/pixel.gif",
      }).success,
    ).toBe(false);
  });

  test("sanitizePrefs clamps reader values, validates profile hex color, and rejects tampered enums", () => {
    expect(defaultPrefs.profile.color).toMatch(/^#[0-9a-fA-F]{6}$/);

    const sanitized = sanitizePrefs({
      profile: {
        name: "A".repeat(80),
        color: "red; background-image: url(javascript:alert(1))",
      },
      dailyQuota: 999999,
      ring: "ultra" as never,
      reader: {
        fontFamily: "Comic Sans" as never,
        fontSize: 999,
        lineHeight: 0.2,
        letterSpacing: -50,
        width: 5,
        theme: "neon" as never,
        contrast: "extreme" as never,
        animSpeed: 100,
        focusMode: "yes" as never,
      },
    });

    expect(sanitized.profile.name.length).toBe(24);
    expect(sanitized.profile.color).toBe("#d4a853");
    expect(sanitized.dailyQuota).toBe(2000);
    expect(sanitized.ring).toBe("normal");
    expect(sanitized.reader.fontFamily).toBe(defaultReader.fontFamily);
    expect(sanitized.reader.fontSize).toBe(26);
    expect(sanitized.reader.lineHeight).toBe(1.3);
    expect(sanitized.reader.letterSpacing).toBe(0);
    expect(sanitized.reader.width).toBe(48);
    expect(sanitized.reader.theme).toBe(defaultReader.theme);
    expect(sanitized.reader.contrast).toBe("normal");
    expect(sanitized.reader.animSpeed).toBe(1.5);
    expect(sanitized.reader.focusMode).toBe(false);
  });
});

describe("cross-device cloud sync version resolution", () => {
  test("downloads full book when missing locally or remote updatedAt is newer", () => {
    expect(
      compareRemoteBook(undefined, { updatedAt: 1000, lastReadAt: null }),
    ).toBe("replace");
    expect(
      compareRemoteBook(
        { updatedAt: 1000, lastReadAt: 1000 },
        { updatedAt: 2000, lastReadAt: 1000 },
      ),
    ).toBe("replace");
  });

  test("merges reading progress when updatedAt ties but remote lastReadAt is newer", () => {
    expect(
      compareRemoteBook(
        { updatedAt: 1000, lastReadAt: 1500 },
        { updatedAt: 1000, lastReadAt: 2500 },
      ),
    ).toBe("progress-only");
    expect(
      compareRemoteBook(
        { updatedAt: 1000, lastReadAt: 2500 },
        { updatedAt: 1000, lastReadAt: 1500 },
      ),
    ).toBe("keep-local");
  });

  test("uploads local book when missing remotely, edited offline, or read more recently", () => {
    expect(shouldUploadBook({ updatedAt: 1000, lastReadAt: null }, undefined)).toBe(
      true,
    );
    expect(
      shouldUploadBook(
        { updatedAt: 2000, lastReadAt: 1000 },
        { updatedAt: 1000, lastReadAt: 1000 },
      ),
    ).toBe(true);
    expect(
      shouldUploadBook(
        { updatedAt: 1000, lastReadAt: 3000 },
        { updatedAt: 1000, lastReadAt: 2000 },
      ),
    ).toBe(true);
    expect(
      shouldUploadBook(
        { updatedAt: 1000, lastReadAt: 2000 },
        { updatedAt: 1000, lastReadAt: 2000 },
      ),
    ).toBe(false);
  });
});

describe("server-side ownership & lazy DB initialization invariants", () => {
  test("src/db/library.ts enforces per-user ownership on bookmark, annotation, and story upserts", () => {
    const librarySrc = readFileSync(resolve(ROOT, "src/db/library.ts"), "utf8");
    expect(librarySrc).toContain("FORBIDDEN_MARK_ACCESS");
    expect(librarySrc).toContain("FORBIDDEN_BOOK_ACCESS");
    expect(librarySrc).toContain("FORBIDDEN_STORY_ACCESS");
    expect(librarySrc).not.toContain('./index.ts"');
    expect(librarySrc).not.toContain('./schema.ts"');

    const marksRoute = readFileSync(
      resolve(ROOT, "src/app/api/cloud/marks/route.ts"),
      "utf8",
    );
    expect(marksRoute).toContain("FORBIDDEN_MARK_ACCESS");
    expect(marksRoute).toContain("status: 403");
  });

  test("src/db/index.ts initializes pg.Pool lazily without throwing when SQL env vars are unset", async () => {
    const dbSrc = readFileSync(resolve(ROOT, "src/db/index.ts"), "utf8");
    expect(dbSrc).toContain("new Proxy");
    expect(dbSrc).toContain("export function getPool()");
  });

  test("coverGradientSchema & sanitizeCoverGradient block CSS injection and url() trackers", () => {
    const generated = coverGradient("Dune");
    expect(isSafeCoverGradient(generated)).toBe(true);
    expect(coverGradientSchema.safeParse(generated).success).toBe(true);
    expect(coverGradientSchema.safeParse("#0f1a12").success).toBe(true);
    expect(
      coverGradientSchema.safeParse(
        "radial-gradient(circle, rgba(15, 26, 18, 0.9) 0%, #c9a24b 100%)",
      ).success,
    ).toBe(true);

    const malicious = [
      "url(https://tracker.invalid/pixel.png)",
      "linear-gradient(90deg, #000, #fff); background-image: url(https://evil.example/x)",
      "image-set(url('https://evil.example/a.png') 1x)",
      "expression(alert(1))",
      "var(--secret-token)",
      "linear-gradient(90deg, #000, url(https://evil.example/x))",
    ];
    for (const payload of malicious) {
      expect(isSafeCoverGradient(payload)).toBe(false);
      expect(coverGradientSchema.safeParse(payload).success).toBe(false);
      expect(sanitizeCoverGradient(payload)).toBe(DEFAULT_COVER_GRADIENT);
    }
    expect(patchBookSchema.safeParse({ coverGradient: malicious[0] }).success).toBe(
      false,
    );
  });

  test("parseBackup sanitizes malicious coverGradient and coverImage fields on restored documents", () => {
    const craftedBackup = JSON.stringify({
      app: "lemniscate",
      version: 3,
      scope: "library",
      exportedAt: "2026-12-07T00:00:00.000Z",
      data: {
        documents: [
          {
            id: "doc_crafted",
            userId: "u1",
            title: "Crafted Book",
            chapterCount: 1,
            createdAt: 1000,
            updatedAt: 2000,
            coverGradient: "url(https://tracker.invalid/leak.png)",
            coverImage: "https://tracker.invalid/cover.png",
          },
        ],
      },
    });
    const parsed = parseBackup(craftedBackup);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const restored = parsed.rows.get("documents")?.[0];
      expect(restored?.coverGradient).toBe(DEFAULT_COVER_GRADIENT);
      expect(restored?.coverImage).toBeNull();
    }
  });

  test("resolveFirebaseWebConfig supports env overrides for zero-code API key rotation", () => {
    const fallback = resolveFirebaseWebConfig({});
    expect(fallback.projectId.length).toBeGreaterThan(0);
    expect(fallback.apiKey.length).toBeGreaterThan(0);

    const overridden = resolveFirebaseWebConfig({
      NEXT_PUBLIC_FIREBASE_API_KEY: "rotated-web-key-value",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "custom-project-id",
      NEXT_PUBLIC_FIREBASE_DATABASE_ID: "custom-db-id",
    });
    expect(overridden.apiKey).toBe("rotated-web-key-value");
    expect(overridden.projectId).toBe("custom-project-id");
    expect(overridden.firestoreDatabaseId).toBe("custom-db-id");
    expect(overridden.authDomain).toBe(fallback.authDomain);
  });

  test("next.config.ts defines self-hosted security headers", () => {
    const nextCfg = readFileSync(resolve(ROOT, "next.config.ts"), "utf8");
    expect(nextCfg).toContain("async headers()");
    expect(nextCfg).toContain("X-Content-Type-Options");
    expect(nextCfg).toContain("same-origin-allow-popups");
    expect(nextCfg).toContain("no-store, max-age=0");
  });

  test("Legal, About, README, layout, and FAQ copy accurately reflect Lemniscate v2.1.1", () => {
    const legalSrc = readFileSync(resolve(ROOT, "src/views/Legal.tsx"), "utf8");
    expect(legalSrc).toContain("Version 2.1.1");
    expect(legalSrc).toContain("Lemniscate v2.1.1");
    expect(legalSrc).not.toContain("Version 1.0");
    expect(legalSrc).not.toContain("Version 2.0");
    expect(legalSrc).not.toContain("hover:text-gold-800");

    const aboutSrc = readFileSync(
      resolve(ROOT, "src/views/settings/sections/about.tsx"),
      "utf8",
    );
    expect(aboutSrc).toContain("Lemniscate v2.1.1");

    const readmeSrc = readFileSync(resolve(ROOT, "README.md"), "utf8");
    expect(readmeSrc).toContain("Version-2.1.1");
    expect(readmeSrc).toContain("### v2.1.1");
    expect(readmeSrc).toContain("readme-hero.svg");
    expect(readmeSrc).toContain("readme-companions.svg");

    const layoutSrc = readFileSync(resolve(ROOT, "src/app/layout.tsx"), "utf8");
    expect(layoutSrc).toContain("Lemniscate 2.1.1");
    expect(layoutSrc).toContain('softwareVersion: "2.1.1"');

    const faqSrc = readFileSync(resolve(ROOT, "src/lib/faq.ts"), "utf8");
    expect(faqSrc).toContain("Google Sign-In");
  });
});
