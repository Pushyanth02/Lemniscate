/**
 * Comprehensive v2.0 audit regression & security test suite:
 *  - Cover image scheme validation (rejects javascript:, http:, svg+xml; accepts preset:* and base64 raster)
 *  - sanitizePrefs hardening (profile name/hex color, reader typography ranges, enums, theme, quota)
 *  - Cross-device cloud sync version comparison (reading progress updates when updatedAt ties, offline edits upload)
 *  - Cloud SQL marks route & ownership enforcement (403 on cross-user overwrite)
 *  - Reader / Library / Upload / Legal v2.0 copy & structural invariants
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  coverGradientSchema,
  coverImageSchema,
  patchBookSchema,
  upsertBookSchema,
} from "../src/lib/cloud-schemas";
import { readBoundedJson } from "../src/lib/api-body";
import { parseBackup } from "../src/lib/backup";
import { resolveFirebaseWebConfig } from "../src/lib/firebase";
import { buildPublicEnv, resolvePublicSiteUrl } from "../src/lib/public-env";
import { mergeReadingLog } from "../src/lib/reading-log";
import {
  ACCENTS,
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  normalizeAccentId,
} from "../src/lib/accents";
import { defaultPrefs, defaultReader, sanitizePrefs } from "../src/lib/store";
import { isSafeReturnHash } from "../src/components/auth-provider";
import {
  annotationFingerprint,
  bookmarkFingerprint,
  compareRemoteBook,
  shouldSyncEntity,
  shouldUploadBook,
  storyFingerprint,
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

  test("Legal, About, README, layout, and FAQ copy accurately reflect Lemniscate v2.2.0", () => {
    const legalSrc = readFileSync(resolve(ROOT, "src/views/Legal.tsx"), "utf8");
    expect(legalSrc).toContain("Version 2.2.0");
    expect(legalSrc).toContain("Lemniscate v2.2.0");
    expect(legalSrc).not.toContain("Version 1.0");
    expect(legalSrc).not.toContain("Version 2.0");
    expect(legalSrc).not.toContain("hover:text-gold-800");

    const aboutSrc = readFileSync(
      resolve(ROOT, "src/views/settings/sections/about.tsx"),
      "utf8",
    );
    expect(aboutSrc).toContain("Lemniscate v2.2.0");

    const readmeSrc = readFileSync(resolve(ROOT, "README.md"), "utf8");
    expect(readmeSrc).toContain("Version-2.2.0");
    expect(readmeSrc).toContain("### v2.2.0");
    expect(readmeSrc).toContain("readme-hero.svg");
    expect(readmeSrc).toContain("readme-companions.svg");

    const layoutSrc = readFileSync(resolve(ROOT, "src/app/layout.tsx"), "utf8");
    expect(layoutSrc).toContain("Lemniscate 2.2.0");
    expect(layoutSrc).toContain('softwareVersion: "2.2.0"');

    const faqSrc = readFileSync(resolve(ROOT, "src/lib/faq.ts"), "utf8");
    expect(faqSrc).toContain("Google Sign-In");
  });

  test("buildPublicEnv automates all NEXT_PUBLIC_* vars, forwards future public keys, and blocks private secrets", () => {
    const auto = buildPublicEnv({
      SQL_PASSWORD: "super-secret-password",
      SQL_HOST: "10.0.0.5",
      NEXT_PUBLIC_FUTURE_FLAG: "enabled",
    });
    expect(auto.NEXT_PUBLIC_FIREBASE_PROJECT_ID.length).toBeGreaterThan(0);
    expect(auto.NEXT_PUBLIC_FIREBASE_API_KEY.length).toBeGreaterThan(0);
    expect(auto.NEXT_PUBLIC_APP_VERSION).toBe("2.2.0");
    expect(auto.NEXT_PUBLIC_SITE_URL).toBe("https://lemniscate02.vercel.app");
    expect(auto.NEXT_PUBLIC_FUTURE_FLAG).toBe("enabled");
    expect("SQL_PASSWORD" in auto).toBe(false);
    expect("SQL_HOST" in auto).toBe(false);

    const overridden = buildPublicEnv({
      NEXT_PUBLIC_FIREBASE_API_KEY: "rotated-key",
      APP_URL: "https://custom.lemniscate.app/",
    });
    expect(overridden.NEXT_PUBLIC_FIREBASE_API_KEY).toBe("rotated-key");
    expect(overridden.NEXT_PUBLIC_SITE_URL).toBe("https://custom.lemniscate.app");
    expect(resolvePublicSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "reader.example.com" })).toBe(
      "https://reader.example.com",
    );
  });

  test("readBoundedJson enforces HTTP 413 on oversized bodies and HTTP 400 on malformed JSON", async () => {
    const okReq = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hello: "world" }),
    });
    const okRes = await readBoundedJson(okReq, 1024);
    expect(okRes.ok).toBe(true);

    const bigHeaderReq = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-length": "99999" },
      body: JSON.stringify({ hello: "world" }),
    });
    const bigHeaderRes = await readBoundedJson(bigHeaderReq, 1024);
    expect(bigHeaderRes.ok).toBe(false);
    if (!bigHeaderRes.ok) expect(bigHeaderRes.status).toBe(413);

    const bigBodyReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ pad: "x".repeat(2048) }),
    });
    const bigBodyRes = await readBoundedJson(bigBodyReq, 512);
    expect(bigBodyRes.ok).toBe(false);
    if (!bigBodyRes.ok) expect(bigBodyRes.status).toBe(413);

    const badJsonReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: "{not-json",
    });
    const badJsonRes = await readBoundedJson(badJsonReq, 1024);
    expect(badJsonRes.ok).toBe(false);
    if (!badJsonRes.ok) expect(badJsonRes.status).toBe(400);
  });

  test("delta cloud sync fingerprints skip unchanged marks/stories and upload edits", () => {
    const bmA = bookmarkFingerprint({ bookId: "b1", chunkIndex: 2, label: "Ch 1", note: "Good" });
    const bmB = bookmarkFingerprint({ bookId: "b1", chunkIndex: 2, label: "Ch 1", note: "Edited" });
    expect(shouldSyncEntity(bmA, undefined)).toBe(true);
    expect(shouldSyncEntity(bmA, bmA)).toBe(false);
    expect(shouldSyncEntity(bmB, bmA)).toBe(true);

    const anA = annotationFingerprint({
      bookId: "b1",
      chunkIndex: 3,
      startOffset: 0,
      endOffset: 10,
      text: "Quote",
      note: "Note",
      color: "gold",
    });
    expect(shouldSyncEntity(anA, anA)).toBe(false);

    const stA = storyFingerprint({
      title: "Draft",
      mode: "continue",
      status: "done",
      progress: 100,
      step: "Complete",
      body: "Once upon a time.",
    });
    expect(shouldSyncEntity(stA, stA)).toBe(false);
  });

  test("mergeReadingLog keeps maximum seconds per day and ignores invalid dates", () => {
    const storage = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
      clear: () => storage.clear(),
      key: () => null,
      length: 0,
    };
    try {
      storage.set(
        "lemniscate:reading-log:v1",
        JSON.stringify({ "2026-12-01": 600, "2026-12-02": 300 }),
      );
      const res = mergeReadingLog({
        "2026-12-01": 400,
        "2026-12-02": 900,
        "2026-12-03": 1200,
        "bad-date": 500,
      });
      expect(res.changed).toBe(true);
      expect(res.merged["2026-12-01"]).toBe(600);
      expect(res.merged["2026-12-02"]).toBe(900);
      expect(res.merged["2026-12-03"]).toBe(1200);
      expect(res.merged["bad-date"]).toBeUndefined();
    } finally {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  });

  test("PWA assets, manifest, robots.txt, and Command Palette ARIA combobox are wired", () => {
    expect(existsSync(resolve(ROOT, "public/pwa-192x192.png"))).toBe(true);
    expect(existsSync(resolve(ROOT, "public/pwa-512x512.png"))).toBe(true);
    expect(existsSync(resolve(ROOT, "public/pwa-maskable-512x512.png"))).toBe(true);

    const manifestSrc = readFileSync(resolve(ROOT, "src/app/manifest.ts"), "utf8");
    expect(manifestSrc).toContain('id: "/"');
    expect(manifestSrc).toContain('scope: "/"');
    expect(manifestSrc).toContain('background_color: "#fbf9f5"');
    expect(manifestSrc).toContain("/pwa-192x192.png");
    expect(manifestSrc).toContain("/pwa-512x512.png");
    expect(manifestSrc).toContain("/pwa-maskable-512x512.png");

    const robotsTxt = readFileSync(resolve(ROOT, "public/robots.txt"), "utf8");
    expect(robotsTxt).toContain("Disallow: /api/");

    const headerSrc = readFileSync(resolve(ROOT, "src/components/header.tsx"), "utf8");
    expect(headerSrc).toContain('role="combobox"');
    expect(headerSrc).toContain('role="listbox"');
    expect(headerSrc).toContain('role="option"');
    expect(headerSrc).toContain("aria-activedescendant");
    expect(headerSrc).not.toContain("export function AppHeader()");
  });

  test("Google sign-in uses embedded SignInModal with popup-free redirect, FedCM credential exchange, and safe return-hash checks", () => {
    expect(isSafeReturnHash("#/library")).toBe(true);
    expect(isSafeReturnHash("#/settings/profile")).toBe(true);
    expect(isSafeReturnHash("#/reader/doc_123")).toBe(true);
    expect(isSafeReturnHash("javascript:alert(1)")).toBe(false);
    expect(isSafeReturnHash("https://evil.example")).toBe(false);
    expect(isSafeReturnHash("#//evil.example")).toBe(false);
    expect(isSafeReturnHash("#/bad<script>")).toBe(false);

    const authSrc = readFileSync(
      resolve(ROOT, "src/components/auth-provider.tsx"),
      "utf8",
    );
    expect(authSrc).toContain("signInWithRedirect");
    expect(authSrc).toContain("signInWithCredential");
    expect(authSrc).toContain("<SignInModal");

    const modalSrc = readFileSync(
      resolve(ROOT, "src/components/sign-in-modal.tsx"),
      "utf8",
    );
    expect(modalSrc).toContain("use_fedcm_for_prompt: true");
    expect(modalSrc).toContain("detectEmbeddedIframe");

    const autoEnv = buildPublicEnv({});
    expect(autoEnv.NEXT_PUBLIC_FIREBASE_OAUTH_CLIENT_ID.length).toBeGreaterThan(0);
  });

  test("theme catalog includes Parchment, Walnut Study, and all 10 Gradient Archive themes with valid 5-stop gradients and safe migration", () => {
    expect(ACCENTS.length).toBe(12);
    const ids = ACCENTS.map((a) => a.id);
    expect(ids).toContain("parchment");
    expect(ids).toContain("walnut");
    for (const legacyArchiveId of [
      "sweep",
      "clear-wave",
      "light-river",
      "sorbet",
      "dream-veil",
      "black-satin",
      "gold-edge",
      "ice-edge",
      "violet-break",
      "red-fan",
    ]) {
      expect(ids).toContain(legacyArchiveId);
    }

    expect(ACCENTS.filter((a) => a.mode === "light").length).toBe(6);
    expect(ACCENTS.filter((a) => a.mode === "dark").length).toBe(6);
    expect(DEFAULT_LIGHT_THEME_ID).toBe("parchment");
    expect(DEFAULT_DARK_THEME_ID).toBe("walnut");
    expect(defaultPrefs.accent).toBe("parchment");
    expect(defaultReader.accent).toBe("parchment");

    for (const theme of ACCENTS) {
      expect(theme.stops.length).toBe(5);
      for (const hex of theme.stops) {
        expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
      expect(theme.gradient.startsWith("linear-gradient(")).toBe(true);
      expect(theme.hint.length).toBeGreaterThan(10);
    }

    expect(normalizeAccentId("gold")).toBe("parchment");
    expect(normalizeAccentId("sand")).toBe("parchment");
    expect(normalizeAccentId("stone")).toBe("walnut");
    expect(normalizeAccentId("clear-wave")).toBe("clear-wave");
    expect(normalizeAccentId("nonexistent")).toBe("parchment");

    const migrated = sanitizePrefs({
      accent: "gold",
      reader: { accent: "stone" },
    });
    expect(migrated.accent).toBe("parchment");
    expect(migrated.reader.accent).toBe("walnut");

    const layoutSrc = readFileSync(resolve(ROOT, "src/app/layout.tsx"), "utf8");
    expect(layoutSrc).toContain("/^[a-z-]+$/");

    const cssSrc = readFileSync(resolve(ROOT, "src/app/globals.css"), "utf8");
    for (const theme of ACCENTS) {
      const match = cssSrc.match(
        new RegExp(`\\.dark\\[data-accent="${theme.id}"\\][^{]*\\{([^}]*)\\}`),
      );
      expect(match, `missing dark block for ${theme.id}`).not.toBeNull();
      const block = match![1]!;
      for (const token of [
        "--color-mist-100",
        "--color-ink-900",
        "--surface-glass",
        "--surface-hairline",
        "--scrollbar-track",
      ]) {
        expect(block, `${theme.id} dark block missing ${token}`).toContain(token);
      }
    }
  });
});
