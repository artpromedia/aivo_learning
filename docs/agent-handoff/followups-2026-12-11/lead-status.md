# Lead status: follow-ups 2026-12-11

## F-2 Focus production read-back: PASS (2026-12-11)

The operator from O-7 ran `scripts/ops/focus-production-readback.mjs` against
production. The full JSON and the filled record stay off-repo on aivo-app1 in
`/var/lib/aivo/evidence/focus-readback/`, as O-7 says.

| Field | Value |
|---|---|
| Date | 2026-12-11 |
| Deployed images | `web-learner` revision 94, rolled out 2026-12-03 by Deploy - Production run 47185937202 (`195069a37ec1`). `billing-svc` revision 93, rolled out 2026-11-22 by run 45070789341 (`b186bba3eadc`) |
| Script | from `a4ac3d8b6`, sha256 `c9546edbc6f5312a2319a14f9cef5753e23e311686f9de8f522720d66aae73d4`. Unit tests pass 7/7 on Linux (node v22.22.1) |
| Context | `default`, namespace `aivo-prod` |
| Exit code | 0 |
| `web-learner` (container `app`) | `AIVO_FEATURE_FOCUS_SESSIONS=false` from configmap `aivo-web-flags`; `AIVO_KILL_FOCUS` unset |
| `billing-svc` (container `billing-svc`) | `AIVO_FEATURE_FOCUS_SESSIONS=false` from explicit env; `AIVO_KILL_FOCUS` unset |
| Secret check | `aivo-common-env`, `billing-svc-secrets` and `billing-svc-external` define neither Focus key. Only key names were checked, never values |
| Tenant overrides | 0 enabling, 0 in total |
| JSON sha256 | `ec0899a0f2225f99feec912a1345a4e79e019acbb08b642a35e3428d4970d636` |
| Judgement | PASS: exit 0, Focus sessions off on web and billing, and no tenant override turns Focus on |

### Notes

- **Container name.** The live `billing-svc` container is named
  `billing-svc`, which settles the open point in `report-devin.md`.
- **Mixed deploys.** The two deployments come from different Deploy -
  Production runs. Both runs ended `failure` after the rollout step, so no
  single candidate SHA covers production.
- **Test on PATH.** The CLI end-to-end test writes fixture binaries with
  `#!/usr/bin/env node`. It fails when `node` is not on `PATH` (and always on
  Windows), so put `node` on `PATH` before running it.
- **Still open.** F-2 is done once the D-3 runbook is merged.
