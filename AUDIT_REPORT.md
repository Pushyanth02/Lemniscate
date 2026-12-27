# Lemniscate v2.2.0 — Comprehensive Audit Report & Remediation Ledger

**Audit Date:** December 2026  
**Codebase:** Lemniscate v2.2.0 (Next.js 16.5.0 App Router · React 19 · TypeScript · Tailwind CSS v4 · Zustand · IndexedDB · Cloud Firestore · Optional Cloud SQL PostgreSQL via Drizzle ORM)  
**Audit Scope:** Full 5-pillar review covering Public Environment Automation, Security & Database Hardening, Architecture & Code Quality, UX/Accessibility/Visual Polish, Performance & Offline/Cloud Sync, and SEO/PWA/Deployment Readiness.

---

## Executive Scorecard

| Pillar | Pre-Audit Status | Post-Remediation Status | Key Outcome |
|---|---|---|---|
| **1. Public Env Automation** | Manual `NEXT_PUBLIC_*` duplication in `.env.example` | **Automated** | `src/lib/public-env.ts` + `next.config.ts` auto-inject all public vars; zero `NEXT_PUBLIC_*` left in `.env.example` |
| **2. Security, Auth, DB & Deps** | 1 moderate vuln (`esbuild`), unbounded API bodies/queries, missing array element rule checks | **Hardened (0 vulns)** | `bun audit` clean (`0` vulns across 695 packages), HTTP `413` streaming body limits, DB pool error guard & row limits, Firestore list-element validation |
| **3. Architecture & Code Quality** | Dev tools in prod `dependencies`, dead `AppHeader` & `booksPath`, duplicated `isCloudSqlConfigured` | **Cleaned** | Dev packages moved to `devDependencies`, dead code removed, helpers deduplicated |
| **4. Performance & Cloud Sync** | Unconditional re-upload of all marks/stories on every sync; unbounded Firestore reads; reading logs missing Firestore sync & pull merge | **Optimized** | Fingerprint-based delta sync eliminates write amplification; `limit(...)` bounds all Firestore queries; bi-directional reading-log sync across SQL + Firestore |
| **5. UX, Accessibility, PWA & SEO** | Missing PNG/maskable PWA icons & install prompt; dark splash color mismatch; Command Palette missing ARIA combobox; `/api/` crawlable | **Upgraded** | Crisp 192/512/maskable PNG icons, in-app `PWAInstallButton` + iOS guide, quiet `OfflineNotice`, ARIA `combobox`/`listbox`/`option`, trimmed 150-char SEO description, `Disallow: /api/` |

---

## Pillar 1 — Automated Public Environment Variable Injection

### Finding
- **Severity:** Medium (Operational Friction & Configuration Drift)
- **Before:** `.env.example` manually listed all 6 `NEXT_PUBLIC_FIREBASE_*` keys even though they were already sourced from `firebase-applet-config.json`. Any future public variable (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_VERSION`, feature flags) required manual synchronization across `.env.example`, hosting dashboards, and source files.

### Remediation Implemented
1. **Created `src/lib/public-env.ts`:**
   - Exports `buildPublicEnv()` and `resolvePublicSiteUrl()`.
   - Automatically derives `NEXT_PUBLIC_FIREBASE_*` from `firebase-applet-config.json`, `NEXT_PUBLIC_APP_VERSION` from `package.json`, and `NEXT_PUBLIC_SITE_URL` from `NEXT_PUBLIC_SITE_URL` → `APP_URL` → `VERCEL_PROJECT_PRODUCTION_URL` → production fallback (`https://lemniscate02.vercel.app`).
   - Preserves explicit `process.env.NEXT_PUBLIC_*` override precedence for zero-code Firebase key rotation or custom domains.
   - Automatically forwards any future `NEXT_PUBLIC_*` variable present in the build environment matching `/^NEXT_PUBLIC_[A-Z0-9_]+$/` while strictly blocking non-public variables so server secrets (`SQL_*`, etc.) can never leak into the client bundle.
2. **Wired `env: buildPublicEnv()` in `next.config.ts`:** Next.js injects all public variables seamlessly into both server and client bundles at dev and build time.
3. **Cleaned `.env.example`:** Removed all `NEXT_PUBLIC_*` lines so `.env.example` holds only optional private server-side `SQL_*` secrets.
4. **Updated `src/app/layout.tsx`, `DOMAIN-SETUP.md`, and `.github/SECURITY.md`:** Canonical origin now resolves dynamically via `resolvePublicSiteUrl()`, and operator docs reflect the automated build-time flow.

---

## Pillar 2 — Security, Authentication, Database & Dependency Audit

### Findings & Remediations

| Severity | Finding | Remediation Implemented |
|---|---|---|
| **High** | **Unbounded JSON request bodies on `/api/cloud/*`:** All 5 Cloud SQL write endpoints (`books`, `books/[id]`, `marks`, `stories`, `reading-log`) called `req.json()` without payload size guards, allowing oversized payloads to exhaust serverless memory. | Added streaming UTF-8 byte-budget reader `readBoundedJson()` in `src/lib/api-body.ts` checking both `Content-Length` and chunked streams, returning HTTP `413` on oversized bodies and HTTP `400` on malformed JSON across all 5 routes (12 MB books, 2 MB patches, 1 MB stories, 128 KB marks, 8 KB reading logs & deletes). |
| **Medium** | **Transitive dependency vulnerability (`esbuild <= 0.24.2`):** `bun audit` flagged 1 moderate advisory (`GHSA-67mh-4wv8-2f99`) via `drizzle-kit > esbuild`. | Added `"esbuild": ">=0.25.0"` to `package.json` `overrides` and refreshed lockfile; `bun audit` now reports **0 vulnerabilities** across 695 packages. |
| **Medium** | **Missing array element validation in `firestore.rules`:** `data.tags` (on books) and `data.collections` (on workspace settings) bounded list length (`<= 32` / `<= 64`) but did not validate individual list element types or lengths. | Added `isValidStringList(val, maxItems, maxItemLen)` in `firestore.rules` enforcing string type and `<= 64` char bounds on list elements for both `tags` and `collections`, verified via ESLint security rules plugin and deployed to Firestore. |
| **Medium** | **Unbounded Cloud SQL bootstrap queries & missing pool error handler:** `src/db/library.ts` `getUserBootstrap()` had no row `LIMIT` clauses, and `src/db/index.ts` lacked `pool.on("error", ...)` (idle client disconnects can crash Node processes). | Added explicit `.limit(...)` bounds to `getUserBootstrap` & `listUserBooks` (500 books, 5,000 chapters, 2,000 marks, 500 stories, 365 logs) and attached `pool.on("error", ...)` + `idleTimeoutMillis: 30_000` in `src/db/index.ts`. |
| **Low** | **Self-hosted header parity gap:** `next.config.ts` omitted production `Strict-Transport-Security` and cache headers for `/fonts/:path*` and `/sw.js` present in `vercel.json`. | Added production HSTS (`max-age=63072000; includeSubDomains; preload`), immutable 1-year `/fonts/:path*` cache headers, and `max-age=0, must-revalidate` for `/sw.js` in `next.config.ts`. |

### Existing Safeguards Verified Intact
- **BYOK API key handling:** AI provider keys remain strictly in memory (`src/lib/ai/core.ts` / `useSessionKeys`), never written to `localStorage`, `IndexedDB`, or cloud databases.
- **Server-side auth & ownership isolation:** `src/lib/server-auth.ts` verifies Firebase ID tokens with `email_verified === true` and fails closed (`401`/`403`/`503`). `src/db/library.ts` enforces transactional per-user ownership checks (`FORBIDDEN_BOOK_ACCESS`, `FORBIDDEN_MARK_ACCESS`, `FORBIDDEN_STORY_ACCESS`).
- **Firestore access control:** `firestore.rules` enforces default deny-all, verified-email auth, strict `/users/{uid}` owner isolation, field whitelists, immutable ownership/timestamp fields, and server timestamps.
- **Input & visual sanitization:** `coverImageSchema` restricts covers to `preset:*` or base64 raster images; `coverGradientSchema` & `sanitizeCoverGradient` block `url()` / CSS injection; `parseBackup` strips prototype-polluting keys; document ingestion enforces magic-byte validation and archive decompression limits.

---

## Pillar 3 — Architecture, Code Quality & Dead Code Cleanup

### Remediations Implemented
- **Dependency Hygiene (`package.json`):** Moved dev-only packages (`drizzle-kit`, `@types/pg`, `@firebase/eslint-plugin-security-rules`) from `dependencies` to `devDependencies`. Confirmed `sonner` is actively used by `ToastHost` in `src/components/ui.tsx` and retained it.
- **Dead Code Removal:**
  - Removed unused `export function AppHeader() { return null; }` from `src/components/header.tsx`.
  - Removed unused `booksPath` variable and `void booksPath` statement from `src/lib/cloud-sync.ts`.
- **Helper Deduplication:** Replaced duplicated `isCloudSqlConfigured` logic in `src/db/index.ts` with the shared `isCloudSqlConfigured()` helper from `src/lib/cloud-env.ts`.

### Recommended Next-Phase Architectural Refactors (Backlog)
The following larger modules work cleanly and pass all lint/typecheck/unit checks today, but are top candidates for incremental modularization in future feature sprints:
1. **`src/views/Library.tsx` (~1,885 lines):** Extract cover-picker modal, collection sidebar, bulk-action bar, and book-card grid into `src/views/library/*` sub-modules (mirroring `src/views/settings/*` and `src/views/landing/*`).
2. **`src/views/Reader.tsx` (~1,775 lines):** Split read-aloud TTS controller, highlight/bookmark popover, chapter navigation drawer, and typography panel into dedicated hooks/components under `src/views/reader/*`.
3. **`src/views/Create.tsx` (~1,231 lines):** Separate Ankaa draft prompt composer from the live streaming preview and chapter export panel.
4. **Root legacy check:** Verify whether `src/App.tsx` (Vite-era shell) or `next.config.ts` custom scripts retain any unused shims during the next major release.

---

## Pillar 4 — Performance, Offline Resilience & Cloud Sync

### Findings & Remediations
1. **Eliminated Mark & Story Write Amplification (`src/lib/cloud-sync.ts`):**
   - *Before:* Step 6 of `syncLibraryWithCloud()` re-uploaded every local bookmark, annotation, and story to both Cloud SQL and Firestore on every sign-in or manual sync.
   - *After:* Added `bookmarkFingerprint()`, `annotationFingerprint()`, `storyFingerprint()`, and `shouldSyncEntity()`. During Cloud SQL and Firestore pulls, remote fingerprints are indexed; Step 6 now pushes **only** items missing from or edited relative to the target remote store.
2. **Bounded All Firestore Collection Reads (`src/lib/cloud-sync.ts`):**
   - Wrapped every `getDocs(...)` call (`books`, `chapters`, `marks`, `stories`, and `deleteFirestoreBook` chapter sweep) with `query(..., limit(...))` (`250` books/stories, `500` chapters, `1000` marks) to prevent runaway Firestore read billing.
3. **Completed Bi-Directional Reading-Log Sync (`src/lib/reading-log.ts` & `src/lib/cloud-sync.ts`):**
   - *Before:* `queueCloudReadingLog()` only hit Cloud SQL (never Firestore) and `syncLibraryWithCloud()` never merged remote reading logs back into `localStorage`.
   - *After:* Added `mergeReadingLog()` (taking `Math.max` seconds per ISO date without echoing back to cloud), wired bi-directional sync across both Cloud SQL (`readingLogs`) and Firestore (`/users/{uid}/settings/workspace` `readingLogJson`), and added a 10-second debounced Firestore mirror inside `queueCloudReadingLog()`.

---

## Pillar 5 — UX, Accessibility, PWA, SEO & Deployment

### Remediations Implemented
- **Complete PWA Icon Suite & Manifest Upgrade:**
  - Generated crisp anti-aliased `public/pwa-192x192.png`, `public/pwa-512x512.png`, and safe-zone-padded `public/pwa-maskable-512x512.png` matching the Daylight Editorial `#fbf9f5` + `#9a6b22` lemniscate mark.
  - Updated `src/app/manifest.ts` with `id: "/"`, `scope: "/"`, Daylight Editorial `#fbf9f5` `background_color`/`theme_color`, and explicit `any` + `maskable` PNG entries.
  - Bumped `public/sw.js` cache generation to `lemniscate-v9` and added `/^\/pwa-.*\.png$/` to the immutable cache list.
- **Embedded Popup-Free Google Sign-In (`src/components/sign-in-modal.tsx`, `src/components/auth-provider.tsx`):**
  - Replaced popup-only Google Sign-In with an embedded dialog supporting popup-free same-tab redirect (`signInWithRedirect` + `isSafeReturnHash` return restoration) and browser-embedded Google Identity Services / FedCM (`signInWithCredential`), plus automatic iframe detection with a full-tab link when embedded in preview iframes.
- **In-App PWA Install & Offline Experience (`src/components/pwa-controls.tsx`):**
  - Added `usePWAInstall()` + `PWAInstallButton` (mounted in the sidebar utility rail and Settings → About when installable, automatically hiding in standalone mode, with an accessible iOS Safari Share-sheet guide dialog).
  - Added `useOnlineStatus()` + quiet `OfflineNotice` bar inside `WorkspaceShell` (`role="status"`, `aria-live="polite"`) informing readers when offline without intrusive chrome.
- **Accessibility Upgrades (`src/components/header.tsx`):**
  - Upgraded `SearchOverlay` (Command Palette `⌘K`) with full ARIA `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `role="listbox"`, `role="group"`, `role="option"`, `aria-selected`, and `scrollIntoView({ block: "nearest" })` for keyboard navigation.
  - Added `aria-live="polite"` to the cloud sync status label in the sidebar account area.
- **Visual Consistency (`src/app/not-found.tsx`):**
  - Aligned the 404 page canvas (`bg-ink-900`) and CTA button geometry (`rounded-lg`) with the Daylight Editorial design system.
- **SEO & Metadata Polish (`src/app/layout.tsx`, `public/robots.txt`):**
  - Trimmed `SITE_DESCRIPTION` from 167 to **150 characters** (optimal SERP length) while retaining `"Lemniscate 2.2.0"`.
  - Added `appleWebApp` metadata (`capable: true`, `statusBarStyle: "default"`, `title: "Lemniscate"`) and PNG icon links.
  - Added `Disallow: /api/` in `public/robots.txt`.

---

## Verification Summary

- **Dependency Security:** `bun audit` → **0 vulnerabilities** (695 packages checked).
- **Static Analysis & Security Rules:** `bun run lint` (including `@firebase/eslint-plugin-security-rules`) → **0 errors, 0 warnings**.
- **Type Safety:** `bun run typecheck` → **0 errors**.
- **Automated Test Suite:** `bun test` → **all tests passing**, including new regression tests for `buildPublicEnv()`, `.env.example` hygiene, `readBoundedJson()` HTTP `413`/`400` bounds, delta sync fingerprints, `mergeReadingLog()`, Firestore array element guards, PWA icons/manifest, and ARIA combobox semantics.
- **PDF Worker Alignment:** `bun run check:pdf-worker` → matched (`6.3.289`).
- **Production Build:** `bun run build` (`compile_applet`) → clean production Next.js 16 build.

---

## v2.2.0 Release Addendum (December 2026)

- **12 Parchment & Gradient Archive Themes:** Added photo-matched **Parchment** (light default) and **Walnut Study** (dark default) plus 10 gradient archive themes with ambient `.theme-canvas-wash`, `/noise.svg` texture, hyphenated anti-FOUC theme regex, legacy ID migration (`gold`/`sand` → `parchment`, `stone` → `walnut`), and hardened dark-mode contrast tokens (`--color-mist-*`, `--surface-glass`, `--surface-hairline`, `--scrollbar-*`) on `parchment`, `walnut`, and `black-satin`.
- **Live In-Book Search (`src/lib/in-book-search.ts`, `src/views/reader-panels/doc-search-bar.tsx`):** Persistent find bar (`⌘F`/`Ctrl+F`/`/`), match counter, `Enter`/`Shift+Enter` navigation, compact expandable match list, and safe inline range merging alongside user annotations.
- **Per-Book Reader Preferences (`src/lib/book-reader-prefs.ts`):** Validated `localStorage`-backed per-book overrides for theme, typography, width, contrast, and accent with **Remember for this book** toggle and reset action in `ReaderSettingsSheet`.
- **Global Mark Search & Writing Desk Exports (`src/lib/search.ts`, `src/lib/story-export.ts`):** Expanded `⌘K` search across quotes, notes, colors, and kind keywords (`marks: 10`), and added `.md` and XSS-safe printable `.html` exports to `Create.tsx`.
- **Service Worker & Tests:** Bumped `public/sw.js` to `lemniscate-v10` and added `tests/reader-enhancements.test.ts` (191 total unit & regression tests passing).

