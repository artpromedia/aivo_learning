# AIVO Learning

An imported neurodiverse-first learning platform for learners, families, schools, and educators.

## Run & Operate

- Run the managed `artifacts/aivo: web` and `artifacts/api-server: API Server` workflows for the full app.
- `node --test scripts/src/migration-smoke.test.mjs` — preserved-route inventory and running API/security smoke checks
- `pnpm --filter @workspace/scripts exec node src/browser-smoke.mjs` — public-page browser checks and mobile overflow check
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- The imported backend retains its original development PGlite store. Do not automatically move it into the scaffold database.
- Real adult login requires the original `IDENTITY_SVC_URL`; other domain services also require their original configuration. Missing services return explicit unavailable states.
- Session signing uses the existing `SESSION_SECRET` when `COOKIE_SECRET` / `AUTH_SECRET` are not set.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/aivo` — Vite frontend; original app routes/components retained, Next functionality adapted under `src/next-compat`
- `artifacts/api-server/imported` — retained original backend, service clients, API handlers, database schema and migrations
- `artifacts/api-server/src` — Express adapters, allowlisted client loaders/server actions, request-local cookies and headers
- `imported-packages` — original shared AIVO runtime packages; names intentionally retained for compatibility
- `.migration-backup` — untouched original project for reference; excluded from deployment

## Architecture decisions

- This is a preservation port, not a redesign. Keep original flows, wording, routes, styles and access rules.
- Preserve the original service ownership and auth provider. Do not enable Clerk, create demo login, or replace unavailable upstream services without explicit direction.
- Client bridges use an explicit operation allowlist and server-verified identity; never expose generic module execution, token minting, or arbitrary upstream URLs.
- Production does not run database DDL at server startup. Schema provisioning must be explicitly prepared before production use.

## Product

Public marketing, family pricing, blog, multilingual information pages, original account and learner entry flows, and protected learner/family/educator/admin surfaces. Signed-in flows require the original identity/domain services and were not end-to-end verified during the port.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Imported source retains Next imports, but Vite/esbuild resolve these to local compatibility adapters; no Next runtime is installed.
- Public server-component reads execute through allowlisted API loaders. Never import database or identity-token code into the browser.
- Token packages regenerate ignored outputs with their prepare scripts.
- Development permits the Replit preview iframe; production preserves the original restrictive framing/CSP policy.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
