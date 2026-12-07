# Security Policy — Lemniscate v2.1

Lemniscate v2.1 is a local-first reading room with optional private Google cloud
sync. By default, your library lives strictly in your browser's IndexedDB. If
you choose to sign in with Google, your books, chapters, bookmarks,
annotations, drafts, and reading logs sync to owner-isolated cloud storage
(Cloud Firestore and optional Cloud SQL PostgreSQL). AI companion requests
always go directly from your browser to the provider you configure with your
own API key (BYOK).

## What this means for security

- **API keys stay in browser memory only.** BYOK provider keys are never
  written to `localStorage`, `IndexedDB`, cloud databases, or server logs, and
  are cleared when the tab reloads or closes.
- **Owner-isolated cloud sync.** Cloud API routes (`/api/cloud/*`) verify
  Firebase ID tokens server-side, require verified account emails, enforce
  transactional per-user ownership checks before writing books, marks, or
  stories, and fail closed with HTTP `401` / `403` / `503`. Firestore rules
  (`firestore.rules`) deny all access by default and strictly isolate every
  collection under `/users/{uid}`.
- **Strict input validation.** Uploaded documents are validated via magic-byte
  headers, synced cover images are restricted to built-in presets or base64
  raster images, and persisted preferences are clamped to safe bounds.
- **No tracking or ad telemetry.** Security headers (`vercel.json` and
  `src/app/layout.tsx`) pin `Content-Security-Policy` to self, Firebase Auth,
  Cloud Firestore, and the six supported AI providers.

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
  `public/sw.js`, `vercel.json`, and Next.js configuration).
- Deployment behavior on Vercel (CSP/COOP headers, HTTPS, `/api/cloud/*`
  authentication and isolation).

Out of scope: vulnerabilities in third-party AI providers, browser engines, or
infrastructure you self-host independently.
