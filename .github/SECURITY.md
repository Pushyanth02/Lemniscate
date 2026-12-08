# Security Policy — Lemniscate v2.1.2

Lemniscate v2.1.2 is a local-first reading room with optional private Google
cloud sync. By default, your library lives strictly in your browser's
IndexedDB. If you choose to sign in with Google, your books, chapters,
bookmarks, annotations, drafts, and reading logs sync to owner-isolated cloud
storage (Cloud Firestore and optional Cloud SQL PostgreSQL). AI companion
requests always go directly from your browser to the provider you configure
with your own API key (BYOK).

## Security safeguards in v2.1.2

- **BYOK AI keys stay in browser memory only.** Provider keys are never written
  to `localStorage`, `IndexedDB`, cloud databases, or server logs, and are
  cleared when the tab reloads or closes.
- **Owner-isolated cloud sync.** Cloud API routes (`/api/cloud/*`) verify
  Firebase ID tokens server-side, require verified account emails, enforce
  transactional per-user ownership checks before writing books, marks, or
  stories, and fail closed with HTTP `401` / `403` / `503`. Firestore rules
  (`firestore.rules`) deny all access by default and strictly isolate every
  collection under `/users/{uid}`.
- **Strict input & visual metadata sanitization.** Uploaded documents are
  validated via magic-byte headers and archive decompression limits, synced and
  restored cover images are restricted to curated presets or base64 raster
  images, cover gradients are allowlisted to safe CSS gradients/hex colors
  (blocking `url()` or CSS injection), backup files strip prototype-polluting
  keys, and persisted preferences are clamped to safe bounds.
- **Automated public env injection & zero-code rotation.** Firebase web client
  config (`firebase-applet-config.json`) contains a public browser project
  identifier, not a private backend credential; data access is enforced by
  `firestore.rules`, Authorized Domains, and Google Cloud Console API key
  restrictions (HTTP referrers + Firebase APIs). `next.config.ts` automatically
  injects all `NEXT_PUBLIC_*` values at build time via `src/lib/public-env.ts`
  (strictly filtering out non-public secrets), while allowing zero-code key
  rotation via host environment overrides.
- **Defense-in-depth HTTP headers & payload guards.** Both `vercel.json` and
  `next.config.ts` send `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
  `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Permissions-Policy`,
  production `Strict-Transport-Security`, and `Cache-Control: no-store` on
  `/api/*`. Every `/api/cloud/*` write route enforces strict byte-size payload
  limits (returning HTTP `413` on oversized bodies). Production CSP pins network
  access to self, Firebase Auth, Cloud Firestore, and the six supported AI
  providers.

## Reporting a vulnerability

If you find a security-relevant bug (for example: cross-user data access,
authentication bypass, prompt-injection leading to key exfiltration, or a
Content-Security-Policy bypass), please report it privately:

1. Open a **private security advisory** via GitHub's
   *Report a vulnerability* button on the **Security** tab of this repository,
   or
2. Email the repository owner via the address listed on their GitHub profile.

Please include reproduction steps and, where possible, a minimal example.
Do **not** open a public issue for security reports.

## Scope

- The application code in this repository (`src/`, `firestore.rules`,
  `public/sw.js`, `vercel.json`, and `next.config.ts`).
- Deployment behavior on Vercel (CSP/COOP headers, HTTPS, `/api/cloud/*`
  authentication and isolation).

Out of scope: vulnerabilities in third-party AI providers, browser engines, or
infrastructure you self-host independently.
