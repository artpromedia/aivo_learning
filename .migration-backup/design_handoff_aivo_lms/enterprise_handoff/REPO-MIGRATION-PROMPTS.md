# AIVO — Backend Migration & Frontend Wiring Prompts (Phase 2, Step 0)

**Decision:** AIVO-LMS's legacy frontend is broken and unsafe to merge. So we **migrate the backend
services into the new repo** (the one holding the rebuilt frontend), **leave the legacy frontend
behind**, and wire the new frontend to the migrated services. This is the **first step of Phase 2** —
it runs before the Phase 2 backend prompts (rebase their paths to the new repo afterward).

**Golden rule:** the backend moves *unchanged*. Prove it survived the move by getting every existing
service test green in the new repo **before** touching the frontend. No refactor-while-migrating, no
stub, no skipped test.

### Move vs. leave
- **MOVE:** `services/*` (all), the `packages/*` those services import (`db`, `events`, `sso`,
  `audit-client`, `billing-entitlements`, `security`, `observability`, `otel-bootstrap`,
  `enterprise-core`, `accessibility-contract`, `aac-bridge`, `level-transforms`, `feature-flags`,
  `scoring`, `pedagogy`, `skill-graphs`, `item-bank`, `curriculum-authoring`, `content-pack`, etc.),
  `infra/`, `ops/`, `docker/`, and root build config (`turbo.json`, `pnpm-workspace.yaml`,
  `tsconfig.base.json`, `pyproject.toml`, lockfiles).
- **LEAVE (discard):** `apps/web-v2`, `apps/web-admin`, `apps/marketing`, `apps/mobile`, and the
  frontend-only UI packages superseded by the new design system (`learner-ui`, `admin-ui`,
  `mobile-ui`, `nav`, `ui`) — unless a service imports one (the dependency graph in PROMPT 1 decides).

---

## PROMPT 1 — Inventory & dependency graph (run first, no migration yet)
```
You are migrating the AIVO backend from the legacy AIVO-LMS monorepo into the new repo (which holds
the rebuilt frontend). Before moving anything, produce docs/migration/DEPENDENCY-GRAPH.md:
1. List every service under services/* with its language/runtime and its package.json/requirements.
2. Build the import graph: for each service, which packages/* does it actually import (static
   analysis, not assumption)? Transitively close it. The union = the EXACT set of packages to move.
3. Flag any service that imports a frontend-only UI package (learner-ui/admin-ui/mobile-ui/nav/ui) —
   that coupling must be broken or the package moved; call it out explicitly.
4. List shared root config + infra/ops/docker files the services need.
5. Output: MOVE list, LEAVE list, and any COUPLING risks. No files moved in this step.
```

## PROMPT 2 — Lift the backend into the new repo (CI green before anything else)
```
Using DEPENDENCY-GRAPH.md, move the MOVE set into the new repo, preserving structure (services/*,
packages/*, infra/, ops/, docker/). Preserve git history if feasible (git subtree/filter-repo);
otherwise import with a documented provenance note.
1. Reconcile the workspace: merge pnpm-workspace.yaml, turbo.json, tsconfig.base.json, lockfiles,
   .nvmrc, pyproject.toml so the new repo builds both the existing frontend and the moved backend.
2. `pnpm install` clean; `turbo build` green across all moved services + their packages.
3. Run EVERY moved service's existing test suite (vitest/pytest) until green. Do NOT modify service
   logic to make tests pass — fix only path/workspace/config drift from the move. If a test needs the
   service's logic changed, STOP and report; that's a migration defect, not a fix.
4. Stand the stack up via the moved docker-compose; confirm health endpoints. Output
   docs/migration/LIFT-REPORT.md: what moved, test results, and any provenance/history notes.
Exit criterion: identical test pass-rate to the legacy repo. The backend is unchanged — proven.
```

## PROMPT 3 — Capture & freeze the service contract
```
The new frontend must speak to the migrated services exactly as the legacy frontend did. Snapshot the
contract so drift fails CI:
1. For every service, enumerate its public routes (method, path, auth, request/response shape). Source
   from the route definitions + any OpenAPI/Fastify schema already present — do not invent shapes.
2. Generate/refresh a typed client package (api-client) and shared types (lib/contracts/types.ts) from
   those real shapes. This is the single source of truth the frontend imports.
3. Add contract tests asserting each service response matches the captured type. A breaking change
   must fail CI. Output docs/migration/CONTRACT.md (the route catalog) + the generated client/types.
```

## PROMPT 4 — Wire the rebuilt frontend to the migrated services
```
Connect the new frontend (apps/* in the new repo) to the migrated services via the api-client from
PROMPT 3. Replace every Phase-1 mock data hook with a real call:
1. Per surface, swap the mock for the typed client call; render real data, then loading/empty/error/
   permission states (STATE-COVERAGE.md). Keep i18n keys.
2. Auth: route the new frontend through the migrated identity-svc/sso (real sessions, role-gating);
   every child-record read still hits audit-svc.
3. Config: env-driven service URLs; dev via the moved docker-compose; one command brings up
   frontend + backend in the new repo.
4. Run the Phase-3 E2E suite against the wired stack. Output docs/migration/WIRING-REPORT.md:
   each surface → wired? states? contract-conformant?
Exit criterion: the rebuilt frontend runs end-to-end on the migrated backend in the new repo, legacy
frontend fully discarded, all E2E green.
```

---

## After this step
The new repo now holds: rebuilt frontend + migrated (unchanged) backend, CI green, contract frozen,
legacy frontend gone. **Now run the Phase 2 backend prompts** (living-IEP engine, CBM/standards,
interop egress, trust/safety, content CMS) with paths rebased to the new repo, then Phase 3.

## Cross-cutting (every PR)
- Backend logic is **not** edited during migration — only workspace/path/config. Logic changes are a
  separate, later PR.
- Multi-tenant isolation + audit logging re-verified post-move. Tenant scoping unchanged.
- Every doc in docs/migration/ is evidence-backed (file refs), CI is the gate, no skipped tests.
- Secrets do NOT travel in git history — scrub and re-provision (gitleaks stays green).
