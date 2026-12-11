# Devin Follow-Ups Report (`followups-2026-12-11`)

- **Branch:** `integration/followups-2026-12-11`
- **Base commit:** `a4ac3d8b659fb809ba9d32d16fca8dc2f697ebf7`
- **Lane:** Devin (D-1, D-2, D-3)
- **Guardrails observed:** No PR opened; `docs/release/focus-scope-decision.json` not created; `scripts/ci/candidate-evidence-policy.json` not edited; no real approver names, approval links, approval dates, kube contexts, database URLs, or tenant names written; no command run against production or staging.

---

## D-1 — Approval packet for the Focus scope decision

- **Commit SHA:** `568286ef139f10e5885c9bb82f74a60516bc1b95`
- **Files changed:**
  - `docs/release/focus-scope-decision-packet.md` (created)
- **Commands run & results:**
  - `pnpm audit:doc-hygiene` — **PASS** (`21 governed canonical docs checked`, `0 findings`, `P0:0 P1:0 P2:0 P3:0`, exit `0`)
- **Not verified / skipped:**
  - Owner approval itself (open decision O-6: product, legal, and accessibility owners must review and commit `docs/release/focus-scope-decision.json`).

---

## D-2 — Local completeness check

- **Commit SHA:** `1515c13c2b92b93bf7dd86bf03c237a2582c3db3`
- **Files changed:**
  - `scripts/release/check-focus-scope-decision.mjs` (created)
  - `scripts/release/__tests__/check-focus-scope-decision.test.mjs` (created)
  - `package.json` (modified — added `"focus:scope-decision:check": "node scripts/release/check-focus-scope-decision.mjs"`)
- **Commands run & results:**
  - `node --test scripts/release/__tests__/check-focus-scope-decision.test.mjs` — **8 passed, 0 failed** (exit `0`)
  - `node --test scripts/release/__tests__/*.test.mjs` — **837 passed, 0 failed** across 65 suites (exit `0`)
  - `pnpm focus:scope-decision:check` — **expected exit `2`** (`docs/release/focus-scope-decision.json does not exist; only the product, legal, and accessibility owners create this record after approving Focus out of scope.`)
  - `node scripts/ci/check-script-tests-run.mjs` — **PASS** (`228 script test file(s): 228 run on changes to main, 0 exempt with a reason`, exit `0`)
- **Not verified / skipped:**
  - Running `pnpm focus:scope-decision:check` against a committed `docs/release/focus-scope-decision.json` (the real file must only be created by the owners; all 8 cases are exercised against temp-dir fixtures in `check-focus-scope-decision.test.mjs`).

---

## D-3 — Read-back runbook and staging report wording fix

- **Commit SHA:** `b26a181f7169290d16648c827f4e191664097f60`
- **Files changed:**
  - `docs/focus/production-readback-runbook.md` (created)
  - `docs/agent-handoff/staging-evidence-2026-12-11/report-devin.md` (modified — corrected line 47 to state tenant ids and tenant types only, never tenant names)
- **Commands run & results:**
  - `node --test scripts/ops/__tests__/focus-production-readback.test.mjs` — **7 passed, 0 failed** (exit `0`)
  - `pnpm audit:doc-hygiene` — **PASS** (`21 governed canonical docs checked`, `0 findings`, exit `0`)
- **Not verified / skipped:**
  - Running `scripts/ops/focus-production-readback.mjs` against a live Kubernetes cluster or PostgreSQL database (prohibited; awaits production operator under O-7).
  - Live `billing-svc` container name in `aivo-prod`: repository sources (`ci/components.json`, `scripts/deploy/deploy-from-manifest.sh`, `infra/helm/aivo-service/templates/deployment.yaml`, `infra/helm/aivo-service/values-production-billing-svc.yaml`) show a Helm-rendered Deployment with container name `billing-svc` (so `readDeploymentFlags` falls back to `containers[0]`), and no `infra/k8s/` manifest exists for `billing-svc`; the operator must confirm the live `container` field in the JSON output.
