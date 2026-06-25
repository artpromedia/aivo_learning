# @aivo/help-center

The AIVO Help Center — production support site for **help.aivolearning.com**.
Next.js 15 (App Router), independently deployable, reusing the AIVO brand, i18n
registry, roles, and backend services.

## Develop

```bash
pnpm --filter @aivo/help-center dev        # http://localhost:3100
pnpm --filter @aivo/help-center build      # production build (standalone)
pnpm --filter @aivo/help-center typecheck
pnpm --filter @aivo/help-center test       # vitest (unit + integrity + drift gates)
pnpm --filter @aivo/help-center content:check   # broken-link + plan/tutor drift gates
```

No backend is required to run the public site: published articles render from the
file-backed seed catalog (`src/content/`), and Contact Support / feedback persist to a
local JSON store under `.data/` (or `HELP_DATA_DIR`). Set `DATABASE_URL` and the service
URLs (`SUPPORT_SVC_URL`, `COMMS_SVC_URL`, `AUDIT_SVC_URL`) to use the managed Postgres store
+ `admin-svc`/`comms-svc`/`audit-svc`. See `.env.example`.

## Layout

```
src/app/(site)/        public pages: home, [category], articles/[slug], search, contact, requests, status
src/app/admin/         RBAC-gated content management (drafts, workflow, reports)
src/app/api/           search, support/requests, feedback, search/failure, health
src/content/           model, registry (drift-gated), categories, articles/*, source (data layer), redirects
src/lib/               search, support, feedback, audit, auth, rate-limit, store, seo, admin/*
src/components/        shell (Header/Footer/MobileNav), SearchBox, Cards, content renderers, widgets
messages/              i18n (en full, es representative; deep-merge over English)
src/server/db/migrations/  self-contained Postgres schema + FTS
```

## Key invariants (enforced by tests)

- Every category card links to a populated page; every popular question resolves (`integrity.test`).
- Plan/tutor content matches the canonical registries (`registry.drift.test` vs `@aivo/billing-entitlements` + `@aivo/brand`).
- No internal link, related slug, or redirect target is broken; no draft/internal content is public.
- The app imports **no** `@aivo/*` packages at runtime — the registry is a drift-gated local snapshot — so the image install closure stays minimal.

## Docs

`docs/help-center-architecture.md`, `-audit.md`, `-content-matrix.md`, `-route-map.json`,
`-launch-runbook.md`, `-production-readiness.md`.
