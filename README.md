<div align="center">

<a href="https://lemniscate02.vercel.app">
  <img src="./public/readme-hero.svg" alt="Lemniscate v2.2.0 — Local-First AI Reading Room" width="100%" />
</a>

<br />

[![Live App](https://img.shields.io/badge/Live%20Reading%20Room-lemniscate02.vercel.app-c9a24b?style=for-the-badge&logo=vercel&logoColor=0d1210)](https://lemniscate02.vercel.app)
[![Version](https://img.shields.io/badge/Version-2.2.0-17221d?style=for-the-badge&labelColor=c9a24b&color=17221d)](#releases)
[![CI](https://img.shields.io/github/actions/workflow/status/Pushyanth02/Lemniscate/ci.yml?branch=main&style=for-the-badge&label=CI&logo=githubactions&logoColor=efeae0)](https://github.com/Pushyanth02/Lemniscate/actions/workflows/ci.yml)

[![Next.js 16](https://img.shields.io/badge/Next.js-16.5-0d1210?style=flat-square&logo=next.js&logoColor=efeae0)](https://nextjs.org/)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind-v4%20%40theme-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Cloud Sync](https://img.shields.io/badge/Sync-Cloud%20SQL%20%2B%20Firestore-c9a24b?style=flat-square&logo=firebase&logoColor=0d1210)](#deployment)
[![Zero Proxy BYOK](https://img.shields.io/badge/AI-Direct%20BYOK%20%2B%20Offline%20Anchor-55917e?style=flat-square)](#zero-proxy-ai--security-model)
[![Security Hardened](https://img.shields.io/badge/Security-v2.2.0%20Hardened-6cbb81?style=flat-square)](#security-hardening-v220)

<p align="center">
  <a href="#overview">Overview</a> •
  <a href="#the-three-companions">Companions</a> •
  <a href="#system-pipeline">Architecture</a> •
  <a href="#zero-proxy-ai--security-model">Security</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#deployment">Deployment</a> •
  <a href="#releases">Releases</a>
</p>

</div>

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ Overview

**Lemniscate** turns PDFs, EPUBs, DOCX manuscripts, slide decks, Markdown, HTML, and plain text into a calm, chapter-aware reading room designed for sustained focus. Built from first principles as a **local-first** engine, your library, reading positions, highlights, annotations, and study sets live immediately in your browser's `IndexedDB` — zero sign-up wall, zero tracking, instant offline boot.

When you choose to sign in with Google, Lemniscate mirrors your library privately across devices using **owner-isolated Cloud Firestore** and optional **Cloud SQL for PostgreSQL** (`/api/cloud/*`). When you add a session-scoped API key, three specialized AI companions work right in the margins via direct browser-to-provider HTTPS (**OpenRouter, Gemini, Grok, Groq, Mistral, Cerebras**). When offline or without a key, the built-in **Anchor** NLP engine takes over transparently with TextRank summarization, BM25 cited passage retrieval, YAKE keyword motifs, and deterministic cloze quizzes.

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>Local-First & Sovereign</h3>
      Instant offline reading in <code>IndexedDB</code> with scoped JSON backup/restore (<code>full</code>, <code>library</code>, <code>prefs</code>) and optional private Google cloud sync across devices.
    </td>
    <td width="33%" valign="top">
      <h3>Editorial Typography</h3>
      Eight curated serif stacks (Literata, EB Garamond, Spectral, Source Serif 4, Bookerly, Georgia, Baskerville, Palatino), 12 parchment &amp; gradient archive themes, per-book reader memory, live in-book search, read-aloud audio sync, and Scene Mode.
    </td>
    <td width="33%" valign="top">
      <h3>Security-Hardened</h3>
      Magic-byte file verification, archive decompression limits, allowlisted cover images &amp; CSS gradients, server-verified Firebase tokens, and memory-only BYOK keys.
    </td>
  </tr>
</table>

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ The Three Companions

<p align="center">
  <img src="./public/readme-companions.svg" alt="Luma, Ouro, and Ankaa AI Companions" width="100%" />
</p>

| Companion | Archetype | Online Mode (Meridian BYOK) | Offline Mode (Anchor Engine) |
| :--- | :--- | :--- | :--- |
| **Luma** | *Marginalia Conversationalist* | Token-by-token SSE streaming, BM25 chapter citations, quote extraction, side-by-side **Compare** mode | Extractive BM25 passage retrieval with scored inline evidence |
| **Ouro** | *Seminar & Study Architect* | Zod-validated executive summaries, themes, character rosters, vocabulary, quizzes, **SM-2 flashcards**, and Markdown export (7-day content-hash cache) | TextRank sentence-graph summaries, YAKE bigram motifs, cloze quizzes & flashcards |
| **Ankaa** | *Writing & Synthesis Desk* | Long-form essays, chapters, lore, and critiques (~2,500 words) via an **async background job queue** with live word counts, recovery, and `.md`/`.html` exports | Multi-pass heuristic synthesis grounded in source chapters |

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ System Pipeline

```mermaid
graph TD
    A[Document Input: PDF / EPUB / DOCX / PPTX / MD / HTML / TXT] --> B[Magic-Byte & Archive Budget Verifier]
    B --> C{Format Adapter}
    C -->|PDF| D1[pdf.js Worker-Isolated Parser]
    C -->|EPUB / DOCX / PPTX| D2[JSZip Container & XML Extractor]
    C -->|MD / HTML / TXT| D3[DOM & Gutenberg Sanitizer]
    D1 & D2 & D3 --> E[Chapter Segmenter & Quality Scorer]
    E --> F[(IndexedDB Local Vault)]

    F <-->|Optional Google Sign-In| S[(Cloud SQL PostgreSQL + Cloud Firestore)]
    F --> G[Reader Runtime Engine]
    G --> H[8 Serif Stacks · 3 Scopes · Read-Aloud]
    G --> I[⌘K Universal Spotlight & Scene Atlas]

    F --> J{AI Orchestrator}
    J -->|Direct BYOK| K[Meridian Dynamic Model Router]
    J -->|Offline / No Key| L[Anchor Extractive NLP Engine]

    K & L --> M1[Luma: Cited Margin Stream]
    K & L --> M2[Ouro: Study Sets & SM-2 Cards]
    K & L --> M3[Ankaa: Async Writing Queue]
```

### Core Layers

```text
┌──────────────────────────────────────────────────────────────────────┐
│                  LEMNISCATE v2.2.0 BROWSER RUNTIME                   │
├────────────────┬─────────────────────────────────┬───────────────────┤
│ Ingestion      │ pdf.js worker + JSZip XML       │ Magic-Byte & Zip  │
│ Engine         │ (EPUB, DOCX, PPTX, MD, HTML)    │ Bomb Protection   │
├────────────────┼─────────────────────────────────┼───────────────────┤
│ Local & Cloud  │ IndexedDB (lemniscate)          │ Owner-Isolated    │
│ Vault          │ + Cloud SQL & Firestore Sync    │ Firebase Auth     │
├────────────────┼─────────────────────────────────┼───────────────────┤
│ Orchestration  │ Meridian (6-Provider BYOK)      │ Anchor (100%      │
│ Layer          │ Adaptive Health & Self-Repair   │ Offline NLP)      │
├────────────────┼─────────────────────────────────┼───────────────────┤
│ Reader         │ 8 Serif Stacks · 12 Themes      │ Live Search, ⌘K,  │
│ Runtime        │ Per-Book Memory · Read-Aloud    │ .md/.html Exports │
└────────────────┴─────────────────────────────────┴───────────────────┘
```

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ Document Ingestion & Magic Bytes

Lemniscate verifies binary headers and enforces archive decompression budgets (`80 MB` per entry, `100 MB` total) instead of trusting file extensions or MIME strings:

| Format | Signature / Structure | Adapter | Output |
| :--- | :--- | :--- | :--- |
| **PDF** | `%PDF-` (`0x25 0x50 0x44 0x46 0x2D`) | `pdfjs-dist` (worker-isolated) | Font-size heuristic chapters & sections |
| **EPUB** | `PK\x03\x04` (`application/epub+zip`) | `JSZip` + OPF Spine Walk | Ordered spine items as native chapters |
| **DOCX** | `PK\x03\x04` (`word/document.xml`) | `JSZip` XML Parser | Heading-style mapped chapters & prose |
| **PPTX** | `PK\x03\x04` (`ppt/presentation.xml`) | `JSZip` Slide Extractor | Discrete readable slide chapters |
| **Markdown** | UTF-8 Text Validation | Native Heading Parser | ATX (`#`) & Setext (`===`) hierarchies |
| **HTML** | `<!DOCTYPE html` / `<html>` | DOMParser Readability | Boilerplate stripped, clean prose kept |
| **Plain Text** | UTF-8 / ASCII Validation | Mojibake & Gutenberg Cleaner | Clean chapter splits & metadata |

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ Zero-Proxy AI & Security Model

```text
  ┌──────────────────┐       Direct HTTPS (Bearer Key)       ┌──────────────────┐
  │   User Browser   │ ────────────────────────────────────> │   AI Provider    │
  │   (Lemniscate)   │ <──────────────────────────────────── │ (6 BYOK Catalogs)│
  └──────────────────┘            SSE Stream Tokens          └──────────────────┘
           │
           ├──► AI keys live in JS memory ONLY (cleared on refresh / tab close)
           ├──► No AI proxy route, no third-party analytics, no tracking cookies
           └──► Optional cloud sync verifies Firebase ID tokens + email_verified
```

### Security Hardening (v2.2.0)

- **Bounded Streaming API Payloads & DB Guards**: Every `/api/cloud/*` write route parses JSON through a streaming byte-budget guard (`readBoundedJson()` returning HTTP `413` on oversized bodies and `400` on malformed JSON), Cloud SQL queries enforce explicit row `LIMIT` caps with `pool.on("error")` idle disconnect protection, and `firestore.rules` enforces list-element type and length checks (`isValidStringList`) on `tags` and `collections`.
- **Automated Public Env Injection**: `src/lib/public-env.ts` + `next.config.ts` auto-inject `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_VERSION`, and any future `NEXT_PUBLIC_*` variables at build time while strictly excluding private server secrets (`SQL_*`). `.env.example` contains only optional private server-side database credentials.
- **Strict Visual Metadata Allowlists**: Book cover images accept only curated presets (`preset:*`) or bounded base64 raster images (`jpeg`, `png`, `webp`, `gif`), and cover gradients are validated against a strict CSS gradient/hex allowlist across API schemas, backup restores, cloud sync ingest, and UI render sinks (blocking `url()`, `image-set()`, `var()`, `expression()`, and CSS injection).
- **Backup & Preference Hygiene**: Backup JSON imports recursively strip `__proto__`, `constructor`, and `prototype` keys, sanitize every restored cover image and gradient, and clamp reader/profile preferences to strict safe bounds.
- **Owner-Isolated Cloud Persistence**: `/api/cloud/*` routes verify Firebase ID tokens via `firebase-admin`, enforce `email_verified`, execute transactional per-user ownership checks (`HTTP 403` on cross-tenant writes), and fail closed with `HTTP 503` when Cloud SQL is unconfigured. `firestore.rules` denies all unspecified paths by default.
- **Full-Stack Security Headers & Zero-Vuln Dependencies**: Both `vercel.json` and `next.config.ts` send HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Permissions-Policy`, `/fonts/*` immutable cache headers, `/sw.js` revalidation headers, and `Cache-Control: no-store` on `/api/*`. Pinned overrides (`@grpc/grpc-js` `^1.14.7`, `esbuild` `>=0.25.0`) keep `bun audit` at **0 vulnerabilities**.

See [`.github/SECURITY.md`](./.github/SECURITY.md), [`security_spec.md`](./security_spec.md), and [`AUDIT_REPORT.md`](./AUDIT_REPORT.md) for the complete security architecture and audit ledger.

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ Design System ("Parchment & Gradient Archive")

Styled with Tailwind CSS v4 `@theme` tokens featuring **12 curated parchment and gradient archive themes** (6 light-native starting with **Parchment**, 6 dark-native starting with **Walnut Study**) with subtle ambient gradient washes and fine paper grain. Pairs **Cormorant Garamond** (display) with **Instrument Sans** (UI) and **JetBrains Mono** (shortcuts & data), with independent **Vellum** (light), **Parchment** (sepia), and **Cloth** (dark) reader scopes — optionally remembered per book.

| Token | Value | Role |
| :--- | :--- | :--- |
| `--color-ink-950` | `#0d1210` | Deep cloth green-black canvas |
| `--color-ink-900` | `#111815` | Reading room surface |
| `--color-mist-100` | `#efeae0` | Primary bone ink |
| `--color-gold-500` | `#c9a24b` | Antique gilt signature accent |
| `--color-ouro-500` | `#55917e` | Ouro study pine |
| `--color-ankaa-500` | `#d5854f` | Ankaa writing ember |
| `--color-ok-500` | `#6cbb81` | Reading progress moss |

<details>
<summary><strong>✦ Keyboard Shortcuts (Click to expand)</strong></summary>

<br />

| Shortcut | Scope | Action |
| :--- | :--- | :--- |
| <kbd>⌘</kbd> + <kbd>K</kbd> / <kbd>Ctrl</kbd> + <kbd>K</kbd> | Global | Open Universal Spotlight Search & Command Palette |
| <kbd>Alt</kbd> + <kbd>→</kbd> / <kbd>←</kbd> | Reader | Next / Previous Chapter |
| <kbd>/</kbd> or <kbd>⌘</kbd>+<kbd>F</kbd> | Reader | Live In-Book Search with Match Highlighting |
| <kbd>L</kbd> | Reader | Toggle Luma & Ouro Margin Drawer |
| <kbd>T</kbd> | Reader | Toggle Table of Contents |
| <kbd>B</kbd> | Reader | Bookmark & Annotations |
| <kbd>F</kbd> | Reader | Toggle Focus Mode |
| <kbd>S</kbd> | Reader | Toggle Cinematic Scene Atlas |
| <kbd>?</kbd> | Reader | All Keyboard Shortcuts |
| <kbd>Esc</kbd> | Overlays | Close Active Sheet or Modal |

</details>

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ Quick Start

**Prerequisites:** [Bun](https://bun.sh) `>= 1.1` and Node.js `>= 22`.

```bash
git clone https://github.com/Pushyanth02/Lemniscate.git
cd Lemniscate
bun install
bun run dev          # http://localhost:3000
```

The library starts honestly empty — import your own documents or opt in to two sample classics from the Library empty state.

### Scripts & Verification

```bash
bun run lint              # ESLint + Firestore security rules (0 errors/warnings)
bun run typecheck         # TypeScript strict check (tsc --noEmit)
bun test                  # Unit & security regression suite (bun:test)
bun run check:pdf-worker  # Verify pdf.js worker matches installed pdfjs-dist
bun run build             # Production Next.js 16 Webpack build (.next-build/)
bun run ci                # Run the entire CI pipeline locally
```

<details>
<summary><strong>✦ Development Environment & E2E Journey (Click to expand)</strong></summary>

<br />

- **VS Code ready**: Ships `.vscode/extensions.json`, `.vscode/settings.json`, `.vscode/launch.json` (`F5` Chrome debugging on `:3000`), `.vscode/tasks.json`, and `.editorconfig`.
- **GitHub CI**: `.github/workflows/ci.yml` runs Bun `1.4.5`, Node `22`, frozen lockfile install, ESLint + Firestore rules lint, TypeScript strict check, `bun test`, `check:pdf-worker`, and production build on every push and PR.
- **Browser E2E Journey**: Run `BASE=http://localhost:3000 bun run e2e` (`tests/browser/e2e-journey.sh`) to verify import → read → progress → bookmark → reload → backup export → new profile → restore → erasure end-to-end.

</details>

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ Deployment

Lemniscate v2.2.0 runs as a full-stack **Next.js 16** app on **Vercel** ([`https://lemniscate02.vercel.app`](https://lemniscate02.vercel.app)) with offline-first IndexedDB, automatic Firebase Auth + Cloud Firestore sync, and optional Cloud SQL PostgreSQL persistence (`/api/cloud/*`).

```bash
# Deploy to Vercel Production
bunx vercel --prod

# Or self-host on Node 22.x with Cloud SQL
cp .env.example .env      # configure SQL_* and optional NEXT_PUBLIC_FIREBASE_* overrides
bun run db:push           # push Drizzle PostgreSQL schema
bun run build && bun run start
```

> **Configuration checklist** (see [`DOMAIN-SETUP.md`](./DOMAIN-SETUP.md) for details):
> 1. Add your production domain (`lemniscate02.vercel.app`) to **Firebase Console → Authentication → Settings → Authorized domains**.
> 2. Restrict your Firebase Web API key in **Google Cloud Console → Credentials** by HTTP referrer & Firebase APIs; rotate anytime without code edits via `NEXT_PUBLIC_FIREBASE_*` env vars.
> 3. Optionally set `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, and `SQL_PASSWORD` in Vercel Project Settings for Cloud SQL PostgreSQL sync alongside Firestore.

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ Releases

### v2.2.0 — Parchment & Gradient Themes, Live In-Book Search, Per-Book Memory & Story Exports (December 2026)

- **12 Parchment & Gradient Archive Themes**: Replaced flat accent dots with 5-stop gradient swatch cards spanning 6 light-native presets (anchored by **Parchment**) and 6 dark-native presets (anchored by **Walnut Study**), with ambient `.theme-canvas-wash`, subtle `/noise.svg` paper grain, hyphenated anti-FOUC theme restoration, automatic migration of retired v2.1.2 IDs (`gold`/`sand` → `parchment`, `stone` → `walnut`), and hardened dark-mode surface/contrast tokens across `parchment`, `walnut`, and `black-satin`.
- **Live In-Book Search & Match Highlighting (`src/lib/in-book-search.ts`, `src/views/reader-panels/doc-search-bar.tsx`)**: Added a persistent find bar (`⌘F` / `Ctrl+F` / `/`) with live match counts (`1 / 5`), `Enter`/`Shift+Enter` Prev/Next stepping, a compact expandable match list, and inline passage highlights safely merged with user annotations so overlapping ranges never corrupt or drop prose.
- **Per-Book Reader Theme & Typography Memory (`src/lib/book-reader-prefs.ts`)**: Readers can now toggle **Remember for this book** (and reset back to global defaults anytime) inside the Reader settings sheet to persist per-book theme, font family, size, line height, letter spacing, measure width, contrast, and accent in `localStorage`.
- **Expanded Global Highlight & Note Search (`src/lib/search.ts`)**: Upgraded `⌘K` Universal Spotlight to search across highlight quotes, attached notes, bookmark text, book titles, highlight colors, and kind keywords (`highlight`, `note`, `bookmark`) with increased result capacity (`marks: 10`).
- **Writing Desk Markdown & Printable HTML Exports (`src/lib/story-export.ts`, `src/views/Create.tsx`)**: Added clean **Export .md** and XSS-safe printable **Export .html** downloads on both the finished draft panel and preview dialog.
- **PWA & Test Coverage**: Bumped service worker cache to `lemniscate-v10`, added `tests/reader-enhancements.test.ts`, and verified 191 passing unit & regression tests, strict TypeScript, ESLint + Firestore rules, PDF worker alignment, `bun audit` (0 vulnerabilities), and production Next.js Webpack build.

### v2.1.2 — Automated Public Env, Popup-Free Google Sign-In, Delta Sync & PWA Suite (December 2026)

- **Embedded Popup-Free Google Sign-In**: Replaced popup-only sign-in with an embedded sign-in dialog (`src/components/sign-in-modal.tsx`) using popup-free same-tab redirect (`signInWithRedirect` + safe hash restoration) and browser-embedded Google Identity Services / FedCM (`signInWithCredential`), with automatic iframe detection offering a full-tab link when embedded in restrictive previews.
- **Automated Public Env Injection**: Added `src/lib/public-env.ts` wired into `next.config.ts` to auto-inject `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_VERSION`, and any future `NEXT_PUBLIC_*` environment variables at build time while removing all manual `NEXT_PUBLIC_*` entries from `.env.example`.
- **Comprehensive 5-Pillar Audit Hardening (`AUDIT_REPORT.md`)**: Enforced streaming HTTP `413`/`400` payload limits across all `/api/cloud/*` write endpoints (`readBoundedJson`), eliminated `esbuild` advisory (`bun audit` → 0 vulnerabilities), moved dev tools to `devDependencies`, added Firestore array-element validation (`isValidStringList`), bounded Cloud SQL/Firestore reads, implemented fingerprint-based delta cloud sync + bi-directional reading-log sync, upgraded `⌘K` Command Palette with full ARIA combobox semantics, and shipped crisp PNG/maskable PWA icons, in-app `PWAInstallButton`, quiet `OfflineNotice`, and service worker `lemniscate-v9`.

### v2.1.1 — Security Hardening, Env-Ready Firebase Config & Animated Docs (December 2026)

- **CSS Gradient & Backup Restore Sanitization**: Introduced a strict CSS gradient/hex allowlist (`isSafeCoverGradient` / `sanitizeCoverGradient` / `coverGradientSchema`) enforced across Cloud API schemas, backup JSON restores, cloud sync ingest, and cover render sinks (`CoverArt` & Command Palette) to prevent injected `url()`, `image-set()`, or arbitrary CSS values. Backup restore now also sanitizes restored `coverImage` fields to built-in presets or base64 raster images.
- **Zero-Code Firebase Web API Key Rotation**: Updated `src/lib/firebase.ts`, `src/lib/firebase-admin.ts`, and `.env.example` so `NEXT_PUBLIC_FIREBASE_*` environment variables override `firebase-applet-config.json` whenever configured, accompanied by updated key-restriction guidance in `.github/SECURITY.md` and `DOMAIN-SETUP.md`.
- **Self-Hosted Security Headers Parity & Dependency Remediation**: Added `async headers()` in `next.config.ts` (`X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` on `/api/*`) to match `vercel.json`, pinned `@grpc/grpc-js` (`^1.14.7`) to eliminate transitive high/low security advisories, bumped the service worker cache to `lemniscate-v7`, and shipped a redesigned animated README & v2.1.1 branding across all docs and metadata.

### v2.1 — Full-Stack Audit, Serverless Hardening & Cross-Device Polish (December 2026)

- **Vercel Serverless & Cloud Sync Reliability**: Switched production builds to Webpack (`next build --webpack`), pinned Node `22.x`, lazy-loaded Cloud SQL and Firebase Admin inside `/api/cloud/*` handlers for clean `503` fallback to Firestore, and added cross-device `lastReadAt` progress merging when `updatedAt` timestamps tie.
- **Ownership & Preference Hardening**: Enforced transactional per-user ownership checks (`HTTP 403`) for marks and stories, cover image scheme validation, and strict clamping on persisted reader/profile preferences.
- **Reader, Writing Desk & Cross-Device UX**: Resolved the Writing Desk infinite render loop, added route-keyed error boundary recovery, isolated Reader state when switching books while mounted, added touch-selection support, fixed circular swatch wrapping, and eliminated Library list-view dropdown clipping.

<details>
<summary><strong>Older releases (v2.0, v1.1, v1.0)</strong></summary>

<br />

#### v2.0 — Cloud Library, Editorial Refresh & Vercel Full-Stack (December 2026)
- Added optional Google Sign-In with Cloud SQL PostgreSQL (Drizzle schema) + Cloud Firestore sync, hardened `firestore.rules`, fine-art photographic covers, duotone Phosphor iconography, `⌘K` universal search, read-aloud audio sync, SM-2 flashcards, side-by-side Luma Compare mode, collections, and custom goals.

#### v1.1 — Mobile Layout Hardening (October 2026)
- Eliminated 390 px grid blowouts, refined continue-reading card layout, fixed `role="switch"` touch targets, wrapped Settings nav on mobile, and fixed responsive `hidden` overrides for WCAG 320 px reflow.

#### v1.0 — First Full Release (October 2026)
- Initial local-first reading room with magic-byte ingestion, 8 typography stacks, 3 lighting scopes, Luma/Ouro/Ankaa + offline Anchor NLP engine, direct BYOK routing, backup/restore/erase ladder, and CI + browser E2E journey.

</details>

<p align="center">
  <img src="./public/readme-divider.svg" alt="" width="100%" />
</p>

## ✦ License

Private & proprietary. All rights reserved.

<div align="center">
  <sub>∞ Lemniscate v2.2.0 · Parchment &amp; Gradient edition · Read, annotate, create, return.</sub>
</div>
