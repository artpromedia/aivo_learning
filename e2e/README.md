# E2E API suite (P1)

Black-box **HTTP** tests for `apps/web` using Playwright's `request` fixture. They prove the ported
enterprise surfaces over the wire: deny-by-default RBAC (401/403) and real, computed response shapes
(not fixtures).

## Why standalone

This package is **deliberately outside the pnpm workspace** (`pnpm-workspace.yaml` only globs
`apps/web`, `packages/*`, `services/*`). It has its own `package.json`/lockfile so the root
`pnpm install --frozen-lockfile` CI gate is never touched. No browser binaries are downloaded — the
specs use the API request context only.

## Run

```bash
cd e2e
npm install                 # installs @playwright/test here only
npx playwright test         # boots `next dev` (apps/web) + runs the specs
```

Override the server command (e.g. to test a production build):

```bash
E2E_WEB_CMD="pnpm --filter @aivo/web build && pnpm --filter @aivo/web start" npx playwright test
```

The server auto-migrates + seeds the demo tenant (`tenant-demo`) on first request, so the seeded
roster (`liam`, `maya`, …) is queryable. Auth cookies are minted in `utils/session.ts` to match the
BFF's `aivo_session` format exactly.

## Coverage

| Spec | Surface | Asserts |
|---|---|---|
| `auth-rbac.spec.ts` | all | 401 unauthenticated · 403 wrong role |
| `iep-ingestion.spec.ts` | S1 IEP ingestion | review-ready extraction + items; learner 403 |
| `brain.spec.ts` | S2 AivoBrain | master-brain stats; admin-only |
| `learner-surfaces.spec.ts` | S5 work surfaces | surface config + capture |
| `progress-bkt.spec.ts` | S8 BKT mastery | calibrated series; learner 403 |
| `devices.spec.ts` | S9 device fleet | fleet KPIs; teacher 403 |
