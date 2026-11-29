# CC-2 hand-over: Anthropic backup timeouts and tenant/consent check

Agent: Claude Code. Date: 2026-11-29.
Branch: `claude/zen-galileo-rg8mhj` (this session's assigned branch, used as the wip branch). The CC-2 commits are the ones whose subject carries `CC-2`.
Base: `main` at `68fca8b2`. `release/e2e-closure` did not exist when this work started, so the branch does not contain an AG-0 commit.

## Findings and acceptance steps

- E2E-12 (serving plan items A6 and A7). No acceptance step S1 to S16 depends on it directly; it protects S4, S6 and S8 once an owned model serves.

## What changed

1. One per-surface owned-first timeout, `AIVO_OWNED_FIRST_TIMEOUT_SECONDS` (`services/ai-svc/src/ai_svc/services/owned_first_timeout.py`), replaces `AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS` and `AIVO_TEST_BRIDGE_OWNED_TIMEOUT_SECONDS`. Surfaces: `tutoring`, `hints`, `explanations`, `lesson_generation`, `other`. The path that uses it is `llm_gateway.generate_completion`, which every text route calls (`/tutor/chat`, `/generate`, homework chat, lesson generation).
2. A slow owned model is no longer abandoned where policy forbids the backup. Before, a listed tenant's learner without consent lost the owned call at 5 s and then received a refusal. Now the gateway reads consent when the timeout fires and, if the backup is refused, keeps waiting for the owned call. The consent rule of both hosted paths moved into one function, `_hosted_consent_denial`, with no change to the rule itself.
3. Boot guard in `main.py`: a malformed value, or either replaced knob still set, refuses boot.
4. Counter `aivo_owned_first_timeout_total{surface,outcome}` and log event `owned_first_wait_extended` (no tenant or learner identifier).
5. Operator check `python -m ai_svc.ops.hosted_tenant_consent_check` (read-only): tenant lists as ai-svc parses them, compared with the intended lists, plus consent coverage per listed tenant. Tenant ids and counts only.
6. `scope_grants_third_party_ai` in `third_party_ai_permission.py`: the per-request gate and the operator check share one reading of the `scope` column.
7. Report for step 3: `docs/e2e-closure/cc-2-app-review-ai-readiness.md`.

## Configuration changed on this branch (needs the lead's reviewed pull request)

| File | Change |
| --- | --- |
| `infra/helm/aivo-service/values-staging-ai-svc.yaml` | `AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS: "5"` replaced by `AIVO_OWNED_FIRST_TIMEOUT_SECONDS: "tutoring=5,hints=5,explanations=5,lesson_generation=150,other=5"` |
| `infra/helm/aivo-service/values-production-ai-svc.yaml` | The same replacement. This is a production configuration change. The package asks for it ("replace the two knobs", "documented production values"); the interactive surfaces keep 5 s, so the only behaviour change is that lesson generation waits up to 150 s for an owned model before the bridge is considered. No owned model serves today, so nothing changes until one does. |
| `.github/workflows/ci.yml`, `.github/workflows/agent-certification.yml` | The `docker run` environment for the ai-svc boot uses the new name. Left as it was, ai-svc would refuse to boot in those jobs. I edited the files; I did not run either workflow. |

The values and the image must deploy together (exact-SHA deploys already do this). An ai-svc image from this branch with values that still set the old knob refuses to boot, by design. DV-1's hotfix branches also edit `values-production-ai-svc.yaml`; expect a small textual conflict near the hosted-window keys.

## Local tests (run on 2026-11-29, Python 3.11, from `services/ai-svc`)

```text
$ python -m pytest tests/test_owned_first_timeout.py tests/test_hosted_tenant_consent_check.py -q
76 passed

$ python -m pytest -q
3525 passed, 22 skipped, 1 warning in 59.29s

$ ruff check src tests
All checks passed!

$ python -m mypy
Success: no issues found in 158 source files
```

The 22 skips are pre-existing (live-model evals that skip without a key). The warning is pre-existing (`cryptography not installed` in a Speech Buddy test).

What the new tests prove, through `generate_completion` with a fake owned plane and a fake vendor:

- each of the four surfaces is given its own value: with one surface short and the rest long, only that surface moves to the backup, and the reverse;
- without consent, on both hosted paths, a slow owned generation is awaited and served, the vendor is never called, the counter and the log record it, and the log carries no learner id;
- without consent and with an unavailable owned plane, the answer is the typed refusal (`third_party_ai_permission_missing`), with consent read once;
- an unlisted tenant, an empty list and a caller veto all wait for the owned model with no clock;
- an owned answer that lands while consent is being read is served; a cancelled request cancels the owned call.

Two checks that the tests can fail: with the consent read removed, 5 of them fail; with every surface given the tutoring value, 6 fail. Both mutations were reverted.

The operator check was also run against a local PostgreSQL 16 with fictional rows. Output:

```text
environment: staging
hosted window: not applicable outside production
legacy fallback (AIVO_ANTHROPIC_FALLBACK_TENANTS): enabled; 2 listed: tenant-a, tenant-b; cut over: (none)
test bridge (AIVO_TEST_BRIDGE_TENANTS): enabled; 1 listed: *; cut over: (none)

expected lists:
  AIVO_ANTHROPIC_FALLBACK_TENANTS: differs from the expected list
  AIVO_TEST_BRIDGE_TENANTS: matches the expected list

consent coverage (tenant id, learners, with third_party_ai consent, without):
  tenant-a  2  1  1
  tenant-b  1  0  1

findings:
  - AIVO_ANTHROPIC_FALLBACK_TENANTS lists tenant(s) that were not expected: tenant-b
  - tenant tenant-a: 1 of 2 learner(s) have no active guardian third_party_ai consent (ai-svc refuses hosted AI for them)
  - tenant tenant-b: 1 of 1 learner(s) have no active guardian third_party_ai consent (ai-svc refuses hosted AI for them)

result: FINDINGS
exit=1
```

An `INSERT` through the same connection options was refused: `cannot execute INSERT in a read-only transaction`.

## What the lead must run

1. CI on the integration branch (`ci.yml`, job `python-validate` for ai-svc, and the ai-svc boot in the agent-eval job, which now passes `AIVO_OWNED_FIRST_TIMEOUT_SECONDS=5`).
2. On the staging candidate, after deploy:

```bash
kubectl -n aivo-staging get deploy
```

```bash
kubectl -n aivo-staging exec deploy/ai-svc -- python -m ai_svc.ops.hosted_tenant_consent_check --environment staging --expect-bridge-tenants '*' --expect-fallback-tenants ''
```

   Replace the two expected lists with what staging is meant to hold. Written and run locally; not run in a pod. The deployment name is an assumption.
3. One consented tutoring turn on staging and one without consent, to confirm the receipt and the typed refusal are unchanged.

The owner or an operator runs the same command with `-n aivo-prod --environment production`. I did not run anything against production.

## Docs changed

- `docs/devops/anthropic-fallback.md`: the new setting, the per-surface table with staging and production values, the operator check. Also corrected one wrong line: the table said an empty `AIVO_ANTHROPIC_FALLBACK_TENANTS` "permits all otherwise eligible tenants"; the code permits none.
- `docs/aivo-model-program/ANTHROPIC_FALLBACK_RETIREMENT.md`, `docs/release/k12-7-agentic-enablement.md`: the knob's name.
- `docs/e2e-closure/cc-2-app-review-ai-readiness.md`: new.

## Assumptions, limits and open questions

- Assumption: the surface mapping. "Explanations" is not a term in the code, so I mapped it to the routing task types that explain or rework content (listed in the runbook table). Homework coaching counts as `hints`. Say if a task belongs elsewhere.
- Assumption: 150 s for lesson generation, taken from the staging gateway's runtime deadline. Production's gateway values do not set that deadline in the file I read, so the production figure mirrors staging.
- The interactive surfaces stay at 5 s in both environments. Raising them is a latency decision that needs measured owned latency from DV-3's shadow run.
- The operator check takes its learner list from the `learners` table of the consent (web) database. If a tenant's learners exist only in the platform database, it reports "listed but has no learner". I did not verify that the learner id ai-svc receives always equals the web consent row's `learner_id`.
- The legacy fallback still has no date check (finding N-01). That is DV-1 step 5 and depends on D1; CC-2 did not change it.
- Inferred, not run: the command inside a pod, and the two edited workflow steps.
