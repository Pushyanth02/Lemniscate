# Custom domain & deployment setup — Lemniscate v2.1.2

Lemniscate v2.1.2 is deployed as a full-stack **Next.js 16** application on
**Vercel** with `https://lemniscate02.vercel.app` as its live origin. This file
records everything already wired in the codebase and the steps to attach a
custom domain or rotate Firebase web keys when desired.

## Already configured in the repo

| Artifact | Where | Value |
|---|---|---|
| Canonical origin | `src/app/layout.tsx` → `metadataBase` | `https://lemniscate02.vercel.app` |
| Canonical tag | `src/app/layout.tsx` → `alternates.canonical` | `/` (resolves to `https://lemniscate02.vercel.app/`) |
| Sitemap URL | `public/robots.txt` → `Sitemap:` | `https://lemniscate02.vercel.app/sitemap.xml` |
| Sitemap loc | `public/sitemap.xml` | `https://lemniscate02.vercel.app/` |
| Structured data | `src/app/layout.tsx` JSON-LD `@id`s | `https://lemniscate02.vercel.app/#webapp`, `/#organization`, `/#website` |
| OG/Twitter URLs | `src/app/layout.tsx` | absolute under `https://lemniscate02.vercel.app` |
| llms.txt | `public/llms.txt` | references `https://lemniscate02.vercel.app` |
| Security headers | `vercel.json` & `next.config.ts` | CSP, COOP (`same-origin-allow-popups`), HSTS, `Permissions-Policy`, `no-store` on `/api/*` |

To switch to a custom domain (for example `lemniscate.app`), set
`NEXT_PUBLIC_SITE_URL=https://lemniscate.app` in your hosting environment
(automatically picked up by `next.config.ts` via `src/lib/public-env.ts` and
wired into `src/app/layout.tsx`) and update the static absolute URLs in
`public/robots.txt`, `public/sitemap.xml`, and `public/llms.txt`.

## Operator steps (custom domain & key hardening on Vercel)

1. **Add domain in Vercel**: Open **Vercel → Project Settings → Domains**, add
   your apex domain (and optional `www` redirect), and follow Vercel's DNS
   instructions (`A` / `CNAME` records).
2. **TLS**: Vercel provisions and renews HTTPS certificates automatically.
3. **Firebase Authorized Domains**: Add your custom domain (and
   `lemniscate02.vercel.app`) under **Firebase Console → Authentication →
   Settings → Authorized domains** so Google Sign-In popups succeed.
4. **Automated Public Env Injection & Zero-Code Key Rotation**:
   - All public `NEXT_PUBLIC_*` variables (`NEXT_PUBLIC_FIREBASE_*`,
     `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_VERSION`, and any future
     `NEXT_PUBLIC_*` flags) are injected automatically at build time by
     `next.config.ts` via `buildPublicEnv()` in `src/lib/public-env.ts`. You do
     **not** need to configure them manually in `.env` or `.env.example`.
   - In **Google Cloud Console → APIs & Services → Credentials**, restrict your
     Firebase browser API key by **HTTP referrers** (your production domain,
     `https://lemniscate02.vercel.app/*`, and `http://localhost:3000/*` for
     local dev) and by **API restrictions** (Identity Toolkit API, Token
     Service API, Cloud Firestore API, Firebase Installations API).
   - If you ever need to rotate the Firebase Web API key without editing source
     files, set `NEXT_PUBLIC_FIREBASE_API_KEY` in **Vercel → Project Settings →
     Environment Variables** and redeploy; explicit environment overrides always
     take precedence over the auto-injected defaults.
5. **Cloud SQL Environment Variables (optional)**: If using PostgreSQL
   alongside Cloud Firestore, configure the private server-side secrets listed
   in `.env.example` (`SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`) in
   **Vercel → Project Settings → Environment Variables**. When unset,
   `/api/cloud/*` returns HTTP `503` and Lemniscate seamlessly falls back to
   Cloud Firestore sync.
6. **Verify**:
   - `curl -I https://<your-domain>/` returns HTTP `200` with CSP and COOP headers.
   - `curl -I https://<your-domain>/manifest.webmanifest` returns HTTP `200`.
   - Submit `https://<your-domain>/sitemap.xml` in Google Search Console and
     Bing Webmaster Tools.

## Self-hosted Node / reverse proxy

For self-hosting outside Vercel, run `bun run build && bun run start` on Node
`22.x` behind a TLS reverse proxy (such as Caddy or Nginx) forwarding all
requests (including `/api/cloud/*`) to `127.0.0.1:3000`. `next.config.ts`
automatically attaches core security headers (`X-Content-Type-Options`,
`Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`, and
`Cache-Control: no-store` on `/api/*`).
