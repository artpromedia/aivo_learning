# N-10a hand-over: build `sha` on `/health` for the Python and remaining Node services

Agent: Claude Code. Date: 2026-11-29.
Base: `origin/release/e2e-closure` at `ee3b2743`. Local branch `n-10a`.
Finding: N-10 (P1, blocks AG-3 strict candidate verify). N-10b (Codex) is merged at `55c46692`.

## What the code showed, and the scope that follows from it

The assignment listed math-recognizer-svc, science-solver-svc and speech-eval-svc among the Python services. They are Node services. I scoped by what each service is and how its image is built (`ci/components.json`):

| Service | Language, image | `sha` on `/health` before | Change |
| --- | --- | --- | --- |
| brain-svc | Python, `docker/Dockerfile.python-service` | no | added |
| curriculum-svc | Python, same | no | added (all three paths) |
| mastery-svc | Python, same | no | added |
| model-serving-svc | Python, same | no | added (root and prefixed) |
| billing-svc | Node, `docker/Dockerfile.service` | no (own handler) | added |
| comms-svc | Node, same | no (own handlers) | added to liveness and readiness |
| research-svc | Node, same | no (own handler) | added, and the root `/health` alias now uses the response schema too |
| speech-eval-svc | Node, same | no (own handler) | added, and to the response schema |
| audit-svc, data-governance-svc, responsible-ai-svc, subject-brain-svc, math-recognizer-svc, science-solver-svc | Node, same | yes, through `registerEnterpriseHealth` (`packages/enterprise-core/src/fastify-health.ts`), which reads `GIT_SHA`, and `Dockerfile.service` sets `GIT_SHA` | none needed |
| ai-svc | Python, same | no | added on both paths (`/health`, `/api/ai/health`), after the lead asked for it |

`docker/Dockerfile.python-service` now sets `ENV GIT_SHA=${GIT_COMMIT}` beside the existing `GIT_COMMIT`, as `Dockerfile.service` does.

The value:

- Python: `GIT_SHA`, else `GIT_COMMIT`, else `null` (the rule the lead gave).
- Node: `GIT_SHA`, else `AGENT_BUILD_SHA`, else `null`, the rule `registerEnterpriseHealth`, tutor-svc and N-10b already use. In the image both come from `GIT_COMMIT`.

Like the Node image, a local image built without `--build-arg GIT_COMMIT` reports `"unknown"`, not `null`.

The response stays flat (`{ ..., "sha": ... }`), the shape `scripts/e2e/staging-release-verify.mjs` reads first.

## Tests (run 2026-11-29 in this worktree)

New route tests, each through the real app or the real route registration:

```text
brain-svc          tests/test_health_build_sha.py      6 passed   (/health, /api/brain/health)
curriculum-svc     tests/test_health_build_sha.py      9 passed   (/health, /healthz, /api/curriculum/health)
mastery-svc        tests/test_health_build_sha.py      6 passed   (/health, /api/mastery/health)
model-serving-svc  tests/test_health_build_sha.py      6 passed   (/health, /api/model-serving/health)
billing-svc        tests/health-build-sha.test.ts      # pass 1   (/health, /healthz, /api/billing/health)
comms-svc          tests/health-build-sha.test.ts      # pass 1   (/health, /healthz, /api/comms/health)
research-svc       tests/health-build-sha.test.ts      1 passed   (/health, /api/research/health)
speech-eval-svc    tests/health-build-sha.test.ts      # pass 1   (/health, /api/speech-eval/health)
```

Each covers `GIT_SHA` set, the fallback variable, and `null` with neither set (the key is present, the value null).

Full suites:

```text
brain-svc          967 passed, 123 skipped
curriculum-svc     807 passed, 6 skipped      (one earlier run had 1 failure that did not repeat; not captured)
mastery-svc        249 passed, 5 skipped
model-serving-svc  1289 passed, 190 skipped
research-svc       Test Files 5 passed | 5 skipped; Tests 16 passed | 42 skipped
speech-eval-svc    # pass 54  # fail 0
comms-svc          tests/health-email-rail.test.ts  # pass 7  # fail 0
tsc --noEmit       billing-svc, comms-svc, research-svc, speech-eval-svc: exit 0
ruff check         brain-svc, curriculum-svc, mastery-svc: clean; model-serving-svc: 1 finding (SIM102) in contracts.py, not touched here, probably a newer local ruff than CI's pin
```

Not run:

- billing-svc and comms-svc full suites. Their `test` scripts migrate a database first, and only the health tests were run.
- `pnpm --filter @aivo/api-client run api:check`. It needs every dumped service built into `dist/`. billing-svc's and comms-svc's health routes declare no response schema, so their generated documents cannot change. research-svc is not in the dump; I updated its committed snapshot (`packages/api-client/openapi/research-svc.json`, `researchHealth`) to match the new schema.
- An image build. The Dockerfile change is one `ENV` line; the lead's AG-3 build proves it.

## What the lead must run

1. CI on the merge (`ci.yml`; `python-validate` covers the four Python services).
2. AG-3: build the candidate, deploy, then `scripts/e2e/staging-release-verify.mjs` in strict mode. Expect every service above to report the candidate commit, with ai-svc the remaining exception.

## Follow-up after the merge into `release/e2e-closure` (`ac7ead03`)

1. ai-svc `/health` and `/api/ai/health` return `sha` (`tests/test_health_build_sha.py`, 7 passed). The test mounts the real health routers the way `ai_svc/main.py` does and checks that `main.py` includes both. It does not import `ai_svc.main`: an earlier version did, which installed the process-wide log redaction filter, and that made `tests/test_lesson_studio_v1.py::test_the_receipt_block_is_content_free` fail later in the same run. ai-svc full suite: 3619 passed, 22 skipped.
2. `scripts/check-prod-surface-contract.mjs` (CC-1). The full web suite on the CC branch (`1860d901`) had one failure out of 12,984: `src/server/__tests__/surface-contract-seam.test.ts`. The gate parsed only functions defined in `apps/web/src/lib/api/index.ts`, so the CC-1 web calls `api.getHomeworkCapabilities` and `api.listParentHomework`, defined in `homework-help.ts` and re-exported, read as dead calls. The gate now follows one-line named re-exports of sibling modules, judges those definitions by the same rules and reports against the defining file. `homeworkChatFailureOf` joins the pure-helper allowlist (it reads a failed reply and makes no request). Gate: 0 findings; the seam test passes 3/3. The web suite otherwise: 12,935 passed, 48 skipped.

N-10 should now be closed for every HTTP surface named in DV-4's list; AG-3's strict verify is the proof.
