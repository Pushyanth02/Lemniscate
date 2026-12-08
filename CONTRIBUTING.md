# Contributing to Lemniscate (v2.1.2)

Thanks for reading the room before moving the furniture.

## Setup

```bash
git clone https://github.com/Pushyanth02/Lemniscate.git
cd Lemniscate
bun install          # Bun >= 1.1 & Node.js >= 22 — see README Quick Start
bun run dev          # http://localhost:3000
```

VS Code users get a prompt for the recommended extensions and an F5 debug
config on first open (see README → Development Environment).

## Ground rules

- **Local-first with optional private cloud sync.** Offline IndexedDB is always
  the primary store so the reading room works with zero network dependencies.
  Optional Google Sign-In syncs books, chapters, marks, stories, and reading
  logs to per-user Cloud Firestore and authenticated `/api/cloud/*` Cloud SQL
  PostgreSQL routes (`src/db/`). AI companion calls always go direct
  browser → provider (BYOK) using session-scoped in-memory keys.
- **One user-visible route (`/`).** The UI is an SPA view-switcher; new screens
  are new views under `src/views/`, loaded through `lazyView`, never new page
  routes. Backend routes live strictly under `src/app/api/cloud/*` and must
  verify Firebase ID tokens and per-user ownership.
- **Honesty is a feature.** Offline results state their reason, interpretations
  are labelled as interpretations, and empty states stay empty — never
  fabricate data to fill a UI.
- **Every grid declares its mobile column template** (`grid-cols-1 …` up to
  the responsive tiers). A bare `grid` with only `sm:`/`lg:` columns falls
  back to implicit *auto* tracks below that breakpoint, and auto tracks size
  by min-content — one long truncating line can then push the whole track
  past the viewport on phones (clipped, no ellipsis). `grid-cols-N`
  utilities use `minmax(0, 1fr)` and are immune.
- **Touch-target minimums exempt switches and color swatches.** The global
  44 px coarse-pointer control minimum intentionally excludes `role="switch"`
  tracks and `data-swatch="true"` circular color buttons so tracks and
  swatches keep their exact proportions.

## Before you push

CI (`.github/workflows/ci.yml`) runs all of these on every push and PR — run
them locally first:

```bash
bun run lint              # ESLint + Firestore security rules — 0 problems
bun run typecheck         # tsc --noEmit — 0 errors
bun test                  # bun:test unit & security regression suite
bun run check:pdf-worker  # pdf.js worker matches installed pdfjs-dist
bun run build             # Next.js 16 Webpack production build
```

For changes touching reader / annotation / import / sync / backup flows, also
run the browser journey — see “Deployment → End-to-end verification” in the
README.

## Pull requests

Open a PR against `main` using the template in
`.github/pull_request_template.md`. Keep diffs focused: one concern per PR.

## Reporting bugs

Use the issue templates in `.github/ISSUE_TEMPLATE/`. Questions go to
Discussions, not the issue tracker.
