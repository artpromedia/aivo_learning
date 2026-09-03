# CC-05 follow-up — platform-admin console proxy presents workload identity

Base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · program start
`2026-09-01T19:55:22Z` · follow-up end `2026-09-01T23:40:34Z` · digests in
`followup-digests.json` (this directory). Implemented by the follow-up
implementer outside CC-05's original file areas (the `orchestratorActions`
entry for `infra/k8s/web/platform-admin/base/kustomization.yaml +
apps/platform-admin/src/lib/platform-api/server.ts`). No commit was made.

## What changed

| Path | Change |
|---|---|
| `apps/platform-admin/src/lib/platform-api/model-serving-identity.ts` | NEW. `readModelServingWorkloadToken(scope)` re-reads `AIVO_WORKLOAD_TOKEN_FILE_MODEL_SERVING_READ` / `…_GOVERN` on every call, trims, returns null on unset/missing/unreadable/empty, never logs. `modelServingScopeFor(method)`: GET/HEAD → `read`, else `govern`. |
| `apps/platform-admin/src/lib/platform-api/server.ts` | `svcJsonMeta("model-serving", …)` overrides `authorization` with the projected `read` token (audience `model-serving:read`); session-derived `x-aivo-user` / `x-aivo-active-role` / `x-aivo-surface` unchanged; session bearer kept only when no token file is readable. |
| `apps/platform-admin/src/app/api/bff/[svc]/[...path]/route.ts` | The ONE mutation path (browser `bffMutate` → BFF proxy; `intel.ts` / `intel-source-cards.ts` hold no mutation helpers). For `svc === "model-serving"` the bearer is the projected token for the verb's scope (`program.govern` for source-card decide/revoke and any other POST/PUT/PATCH/DELETE; `read` for GET). A browser-supplied `Authorization` can never reach the gateway. |
| `infra/k8s/web/platform-admin/base/platform-admin.cc05.patch.yaml` | Copy of `k8s/platform-admin.cc05.patch.yaml` with the container renamed `web-platform-admin` → `app`. |
| `infra/k8s/web/platform-admin/base/kustomization.yaml` | `patches:` entry exactly as the CC-05 snippet. |
| `docs/aivo-model-program/PRODUCTION_AUTH_MIGRATION.md` | §3.7, §6.3, §8 now state the proxy is implemented and describe the real fallback semantics. |
| tests | `src/lib/__tests__/model-serving-identity.test.ts` (13), `src/app/api/bff/[svc]/[...path]/__tests__/bff-model-serving-identity.test.ts` (7) — temp-file token present → `Bearer <file>`; rotation picked up per call; unset/missing/empty/unreadable → session bearer; value never on any console channel; other services untouched. |

## Findings

1. **Evidence patch container name (P1, fixed here).** The render-validated
   `k8s/platform-admin.cc05.patch.yaml` names the container
   `web-platform-admin`; the base Deployment's container is `app`. Kustomize
   strategic-merge keys containers by name, so the evidence patch rendered a
   SECOND, imageless container (`kustomize build --load-restrictor
   LoadRestrictionsNone` on a scratch overlay: containers `[web-platform-admin
   (env+mount only), app]`). kubeconform does not catch it (`image` is optional).
   The applied copy names `app`; both real overlays now render one `app`
   container carrying both env vars, the read-only mount and the two projected
   sources.
2. **Session-bearer fallback semantics (documented, not a code change).**
   `workload_identity.authorize()` verifies ANY presented bearer as a workload
   assertion in `dual`/`identity` (`audience-foreign` → 401, audited) and
   ignores it on open reads in `static`. So the specified fallback preserves
   today's behaviour only in `static` mode; an unmounted pod on `dual`/`identity`
   fails visibly (console renders `unavailable http_401`, gateway log shows the
   rejection). Governance mutations need the mount in every mode — the console
   has never carried the static `x-service-token`.

## Commands (all run from the repo root unless noted; all PASS)

| command | result |
|---|---|
| `cd apps/platform-admin && npx tsc --noEmit` | exit 0 |
| `cd apps/platform-admin && npx tsc --noEmit -p tsconfig.tests.json` | exit 0 |
| `cd apps/platform-admin && npx vitest run src/lib/__tests__/model-serving-identity.test.ts src/lib/__tests__/curriculum-preview.test.ts "src/app/api/bff" src/lib/__tests__/intel-source-cards-adapter.test.ts src/lib/__tests__/model-readiness-adapter.test.ts src/lib/__tests__/grid-adapter.test.ts` | 7 files, 50 passed |
| `cd apps/platform-admin && npx vitest run` | 41 files, 338 passed, 0 failed (22.4 s) |
| `cd apps/platform-admin && npx eslint <6 touched files>` | exit 0 |
| `node scripts/check-platform-admin-no-fixtures.mjs` | PASS |
| `PATH=/root/.local/bin:$PATH kustomize build infra/k8s/web/platform-admin/overlays/staging \| kubeconform -strict -ignore-missing-schemas -summary` | 4 resources, Valid 4 |
| same for `overlays/production` | 4 resources, Valid 4 |

## Not done here / operator

- Live cutover remains `BLOCKED_REAL_ENV` (no cluster). Operator: publish the
  trust ConfigMap with a grant for `system:serviceaccount:<platform-admin ns>:web-platform-admin`
  scopes `["read", "program.govern"]` (PRODUCTION_AUTH_MIGRATION.md §3.4), roll the
  platform-admin Deployment, confirm `auth_decision … authMode=identity` for
  the console's reads and source-card decisions.
- The release pipeline (register/promote/rollback, CI OIDC) is still HOLD
  (outside this follow-up).

## Rollback

Delete the two new `apps/platform-admin/src/lib/platform-api/model-serving-identity.ts`
imports and the two `if (svc === "model-serving") {…}` blocks (server.ts,
BFF route); remove the `patches:` block from
`infra/k8s/web/platform-admin/base/kustomization.yaml` and the copied patch
file; delete the two test files; revert the three doc sections. No data or
schema is touched.
