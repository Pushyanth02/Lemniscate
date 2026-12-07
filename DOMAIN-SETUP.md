# Custom domain setup — Lemniscate v2.1

Lemniscate v2.1 is deployed as a full-stack **Next.js 16** application on
**Vercel** with `https://lemniscate02.vercel.app` as its live origin. This file
records everything already wired in the codebase and the steps to attach a
custom domain when desired.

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
| Security headers | `vercel.json` | CSP, COOP (`same-origin-allow-popups`), HSTS, `no-store` on `/api/*` |

To switch to a custom domain (for example `lemniscate.app`), update the single
`SITE_URL` constant in `src/app/layout.tsx` and the absolute URLs in
`public/robots.txt`, `public/sitemap.xml`, and `public/llms.txt`.

## Operator steps (custom domain on Vercel)

1. **Add domain in Vercel**: Open **Vercel → Project Settings → Domains**, add
   your apex domain (and optional `www` redirect), and follow Vercel's DNS
   instructions (`A` / `CNAME` records).
2. **TLS**: Vercel provisions and renews HTTPS certificates automatically.
3. **Firebase Authorized Domains**: Add your custom domain (and
   `lemniscate02.vercel.app`) under **Firebase Console → Authentication →
   Settings → Authorized domains** so Google Sign-In popups succeed.
4. **Cloud SQL Environment Variables (optional)**: If using PostgreSQL
   alongside Cloud Firestore, configure `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`,
   and `SQL_PASSWORD` in **Vercel → Project Settings → Environment Variables**.
   When unset, `/api/cloud/*` returns HTTP `503` and Lemniscate seamlessly
   falls back to Cloud Firestore sync.
5. **Verify**:
   - `curl -I https://<your-domain>/` returns HTTP `200` with CSP and COOP headers.
   - `curl -I https://<your-domain>/manifest.webmanifest` returns HTTP `200`.
   - Submit `https://<your-domain>/sitemap.xml` in Google Search Console and
     Bing Webmaster Tools.

## Self-hosted Node / reverse proxy

For self-hosting outside Vercel, run `bun run build && bun run start` on Node
`22.x` behind a TLS reverse proxy (such as Caddy or Nginx) forwarding all
requests (including `/api/cloud/*`) to `127.0.0.1:3000`.
