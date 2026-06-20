# Frontend ↔ Backend Wiring (REPO-MIGRATION PROMPT 4 / M4)

Connect the rebuilt `apps/web` to the migrated services. **Status: integration seam built + proven
end-to-end; per-surface flips are itemized below.** The seam is env-gated, so `apps/web` keeps
running on its in-process PGlite backend until a surface is explicitly switched — nothing breaks by
default.

## The seam (built, tested, proven)
- **BFF proxy** — `apps/web/src/app/api/bff/[svc]/[...path]/route.ts`: browser →
  `/api/bff/<svc>/<path>` → the configured microservice. Injects identity hints
  (`x-aivo-user`/`x-aivo-active-role`) from the session, forwards auth/cookies, passes the upstream
  response straight through. Matches the api-client's intended `baseUrl=""` (relative-to-BFF) design.
- **Service registry** — `apps/web/src/lib/services/registry.ts`: short key → `*_SVC_URL` env
  (13 services). Unset URL ⇒ BFF returns **503** ⇒ the caller stays on PGlite.
- **Typed client** — `@aivo/api-client` (from M3) provides the per-service OpenAPI types + zod
  schemas the surfaces validate against.
- **Config** — `apps/web/.env.example` lists every `*_SVC_URL`. **Tests:** `bff.test.ts`
  (7, registry + URL building + traversal guard) — `apps/web` green at **104 tests**.

### Proven end-to-end (live)
Booted `i18n-svc` on :3011 against local Postgres and called through the running `apps/web`:
- `GET /api/bff/i18n/api/i18n/locales` → real data (10 locales) from the migrated service ✓
- `GET /api/bff/i18n/api/i18n/health` → `{status:"ok",service:"i18n-svc"}` HTTP 200 ✓
- `GET /api/bff/billing/...` (unconfigured) → HTTP 503 `SERVICE_UNCONFIGURED` (PGlite fallback) ✓

## Surface → service map (the remaining flips)
The 32 enterprise-surface calls already hit real route handlers (the PGlite Phase-2 backend). The
**58 mock (fixture) calls** in `apps/web/src/lib/api/index.ts` are what M4 flips onto the migrated
services, by pointing each at `/api/bff/<svc>/…` via `@aivo/api-client`:

| Frontend surface (lib/api group) | Migrated service(s) | OpenAPI? |
|---|---|---|
| Parent/learner: learners, engagement, mastery, lessonRuns, brain | `family-svc`, `learning-svc` | ✓ |
| Tutors / stage | `tutor-svc` | ✓ |
| Parent assessment | `assessment-svc` | ✓ |
| Messaging, notifications, activity | `comms-svc` | ✓ |
| Team & invites | `family-svc` + `identity-svc` | ✓ |
| Sessions / calendar | `learning-svc` | ✓ |
| Billing (plans, invoices, plan change) | `billing-svc` | ✓ |
| Teacher console (kpis, students, reports, syllabus) | `admin-svc` + `learning-svc` | ✓ |
| Therapist console (caseload, goals, sessions) | `family-svc` + `learning-svc` | ✓ |
| Admin console (users, districts, tenants, pilots, flags) | `admin-svc` + `identity-svc` | ✓ |
| Reports / recommendations | `reports-svc` / `recommendation-svc` | **internal — no public OpenAPI; expose first** |

## Two honest caveats before a full flip
1. **Auth** — services verify a signed JWT (`@aivo/security` `verifyJWT`, claims: sub/tenantId/roles).
   The BFF currently forwards auth + identity hints; a full flip needs the BFF to mint a service JWT
   from the session via `identity-svc`/`sso`. That's the first real wiring step (PROMPT 4 item 2).
2. **Enterprise surfaces have no legacy equivalent** — IEP/progress/integrations/trust/content were
   built fresh as Phase-2 features in `apps/web`'s PGlite backend; the legacy services don't expose
   matching endpoints. They either stay on PGlite or get endpoints added via the Phase-2 backend
   prompts (rebased to `services/*`). Do **not** point them at a legacy service that can't serve them.

## Exit criterion (for the full M4)
Each mock surface returns real service data through the BFF + renders loading/empty/error/permission
states; auth routes through `identity-svc`; every child-record read hits `audit-svc`; the Phase-3
E2E suite passes against the wired stack (needs all services up via the migrated docker-compose).
The seam + proof here make those flips mechanical and low-risk — done one surface at a time behind
the env gate.
