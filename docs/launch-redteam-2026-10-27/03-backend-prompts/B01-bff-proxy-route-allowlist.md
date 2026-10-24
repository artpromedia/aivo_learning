# [B01] BFF proxy: per-service route allowlist

## Gaps closed
- G-013 BFF catch-all proxy has no per-service route allowlist
- G-103 Generic BFF proxy will reach iep-svc around the `iep_canonical_cutover` flag
- G-053 (partial) status-page subscriber endpoints browser-reachable
- Defense in depth for G-001, G-002, G-003, G-004, G-014 (each still gets its own service fix in B02 to B06)

## Prerequisites
None. Land this first: it shrinks the browser-reachable surface for every later prompt.

## Context
`apps/web/src/app/api/bff/[svc]/[...path]/route.ts` is the single seam between browsers (web and mobile) and 18 backend services. It resolves `svc` through `SERVICE_ENV` in `apps/web/src/lib/services/registry.ts`, attaches the caller's verified identity token, and forwards **any method and any path** (`buildUpstreamUrl` only strips `.` and `..`). Production sets the upstream URLs in `infra/k8s/web/base/svc-urls-configmap.yaml`. Consequently service routes meant for internal callers or admins (for example `POST /api/comms/email`, `POST /consent` on data-governance, `/api/statuspage/subscribers`) are reachable from any browser session, including a learner's. The registry also lists `iepCanonical`, which its own comment says must only be reached through `app/api/iep-canonical/[...path]/route.ts` (flag-gated), but the generic proxy does not exclude it.
Required behavior: the proxy forwards a request only when `(svc, method, path)` matches an explicit allowlist entry; everything else returns the existing 404 envelope shape without contacting the upstream. `iepCanonical` is never reachable through the generic proxy.

## Files to read first
1. `apps/web/src/app/api/bff/[svc]/[...path]/route.ts`
2. `apps/web/src/lib/services/registry.ts`
3. `apps/web/src/lib/api/wire/transport.ts` (`viaService` at :58, `viaServiceWrite` at :122)
4. `apps/web/src/lib/api/index.ts` (318 `viaService*` call sites)
5. `apps/platform-admin/src/lib/platform-api/client.ts` (browser calls `/api/bff/${path}` at :27, :62) and `apps/platform-admin/src/app/api/bff/` if it has its own proxy
6. `apps/mobile/babel.config.js` (mobile reuses the web API layer)
7. `apps/web/src/lib/services/childDataGates.ts`, `learnerSafetyGates.ts` (existing per-path logic in the proxy)
8. `apps/web/src/server/__tests__/` (existing BFF tests, for conventions)

## Required changes
1. Create `apps/web/src/lib/services/bff-allowlist.ts` exporting `BFF_ALLOWLIST: Record<ServiceKey, Array<{ method: "GET"|"POST"|"PUT"|"PATCH"|"DELETE"; pattern: string }>>` where `pattern` is a path template with `:param` segments and an optional trailing `/*`. Export `isAllowed(svc, method, segments): boolean`.
2. Populate it from real usage, not guesswork: write a script `apps/web/scripts/extract-bff-calls.mjs` that statically extracts every `viaService(` / `viaServiceWrite(` call in `apps/web/src/**` and every `/api/bff/` fetch in `apps/platform-admin/src/**` and `apps/mobile/src/**`, normalizing template literals (`${learnerId}` → `:param`). Commit its output as the initial allowlist. Where a call's path is built dynamically and cannot be resolved, list it in a `MANUAL_REVIEW` comment block and add the narrowest pattern that covers it.
3. Hard denials that win over the allowlist (return 404, log `bff_route_denied` with svc, method, normalized path, never the body): any path containing a segment `internal`, `__governance`, `__test__`, or `admin` under `comms`; `comms` `POST /api/comms/send`, `/api/comms/email`, `/api/comms/email/batch`, `/api/comms/push`; `governance` `POST` to `/consent` and `/consent/revoke` paths; `status` `GET|POST /api/statuspage/subscribers`; the whole `iepCanonical` key.
4. In `route.ts`, call `isAllowed` immediately after `serviceBaseUrl` resolves and before any header work. Denied: `404 { status: "error", error: { code: "NOT_FOUND", message: "Not found", ref: "AIVO-BFF-404" } }`.
5. Remove `iepCanonical` from what `serviceBaseUrl` will resolve for the generic proxy: either a separate `GENERIC_PROXY_SERVICES` set, or a check in `route.ts`. The dedicated `app/api/iep-canonical/[...path]/route.ts` must keep working.
6. Add a CI check `node apps/web/scripts/extract-bff-calls.mjs --check` that fails when a `viaService*` call site exists with no matching allowlist entry, and wire it into the `verify-static` job in `.github/workflows/ci.yml` next to the other `scripts/ci/check-*.mjs` gates.

No API contract changes for allowlisted calls. Response shape for denied calls is the existing envelope with a new `code: "NOT_FOUND"`.

## Constraints
- Do not change request or response shapes for any allowlisted route.
- Do not change `viaService` / `viaServiceWrite` signatures or any frontend file outside `apps/web/src/lib/services/`, `apps/web/src/app/api/bff/`, `apps/web/scripts/`.
- Preserve the existing COPPA child-data gate and learner-safety gate order in `route.ts`.
- No new dependencies. Path matching is a small hand-written matcher.
- Follow existing conventions: vitest in apps/web, conventional commits (commitlint).

## Tests to write
In `apps/web/src/server/__tests__/bff-allowlist.test.ts`:
- Every path extracted by the script matches the allowlist (snapshot-free: run the extractor in-process).
- `POST /api/bff/comms/api/comms/email` → 404, upstream fetch never called (mock `fetch`).
- `POST /api/bff/governance/consent` and `/consent/revoke` → 404.
- `GET /api/bff/engagement/api/engagement/internal/reports/engagement` → 404.
- `GET /api/bff/iepCanonical/api/iep/plans` → 404 even with `IEP_SVC_URL` set.
- `GET /api/bff/status/api/statuspage/subscribers` → 404.
- An allowlisted learner-progress GET still proxies with the identity headers attached.
- Unknown method on a known path → 404.
- Path traversal attempts (`..`, encoded `%2e%2e`) still blocked.

## Verification commands
```
pnpm --filter @aivo/web typecheck
pnpm --filter @aivo/web lint
pnpm --filter @aivo/web exec vitest run src/server/__tests__/bff-allowlist.test.ts
pnpm --filter @aivo/web test
node apps/web/scripts/extract-bff-calls.mjs --check
pnpm --filter @aivo/platform-admin typecheck
cd apps/mobile && npm test
```
Manual against a local `pnpm web:dev` with a signed-in parent:
`curl -i -X POST -b <cookie> localhost:3000/api/bff/comms/api/comms/email -d '{}'` → 404.

## Definition of done
- All verification commands pass.
- Denied tuples above return 404 without an upstream request; every frontend call site still matches the allowlist (the `--check` script is green in CI).
- Summary of changes written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B01`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. List every call site you placed under `MANUAL_REVIEW`.
