# B00 integration base and overlap map (2026-10-30)

Scope: backend red-team remediation prompts B01–B10
(`AIVO_Claude_Code_Backend_Integration_Prompts_2026-10-29`, findings BR01–BR13).
This document records the reconciled integration base, the certification-harness
repair, and the overlap map that B01–B10 work must build on instead of
re-inventing contracts.

## Integration base

| What | Value |
| --- | --- |
| Audited `main` | `aae80ede113e3b68f5d6745e60b23bdcbab154b9` |
| Current `origin/main` at reconciliation | `aae80ede` (unchanged since the audit) |
| Integration branch base | `origin/claude/busy-ride-8rg9wt` @ `777dd35b` (4 commits on top of `aae80ede`) |
| Latest migration on `main` | `0354_model_binding_invariants_reassert.sql` |
| Latest migration on the integration base | `0358_speech_eval_attempts.sql` |

New personal-data or operational migrations for B01–B10 must number from **0359**
with matching `down/` rollbacks.

The integration base already carries (from `claude/busy-ride-8rg9wt`):

- `dad7a16d` — one lesson-readiness decision for tutors hub and prepare
  (`learning-svc` `lesson-readiness.ts`, migration 0355).
- `6938a607` — homework correction/read/version contract (`tutor-svc`
  `homework.ts`, migration 0356).
- `3d1b98ed` — scoped lesson-readiness subscriptions with a real producer
  (`comms-svc`, migration 0357).
- `777dd35b` — speech capture contract, speechTarget, consent and capabilities
  (`speech-eval-svc`, migration 0358).

## Certification harness repair (BR13)

Build & Publish Artifacts #878 failed at the certification smoke gate with
`ModuleNotFoundError: No module named 'ai_svc'`. Cause: the certify workflow
(`.github/workflows/agent-certification.yml`) runs
`python3 services/ai-svc/tests/agent_quality_eval/smoke.py` as a plain script
from the repo root; under pytest, `tests/conftest.py` puts
`services/ai-svc/src` on `sys.path`, but the script did not, so the post-turn
import of `corpus` → `ai_svc.certification.scorecard` failed.

Resolution on this branch:

- PR #327 (`fix/cert-smoke-import`, `0a890d32`) is **reused as-is** (cherry-pick,
  same author, no duplicate fix): `smoke.py` mirrors conftest's src-path setup,
  and a subprocess regression in
  `scripts/ops/tests/test_agent_certification_smoke.py` imports
  `agent_quality_eval.corpus` with no inherited `PYTHONPATH`.
- Verified here: the regression **fails** against the pre-fix `smoke.py`
  (same `ModuleNotFoundError`) and **passes** with the fix; direct invocation
  from a clean checkout without `PYTHONPATH` now fails honestly on the missing
  `AIVO_SELF_HOSTED_DEFAULT_MODEL` env (`SmokeRefused:
  expected-model-must-be-owned`), not on imports;
  `corpus.py --json` (the zero-dep verifier's hash CLI) also runs standalone.
- `pytest services/ai-svc/tests/agent_quality_eval
  scripts/ops/tests/test_agent_certification_smoke.py`: 27 passed, 1 skipped.
  The skip is the in-process live eval refusing to fake a verdict without a
  model key — the fail-closed behavior the gate requires. No test invokes a
  paid provider; the certify workflow gives no provider key to pytest (the key
  lives inside the image under test, HTTP mode via `AGENT_EVAL_TARGET_URL`).
- Image/model/artifact/safety identities and evidence bindings are untouched:
  the fix changes `sys.path` setup only. It cannot grant a qualification stage.

### Candidate qualification status: BLOCKED

The import fix is not a certification. A completed **real** post-image
certification run (live owned tutor/reasoner turn and guardrail interaction
through `POST /api/ai/tutor-agent/turn` on the candidate image, sealed
scorecard with `executionMode: post-image-http`, evidence uploaded) has not
been executed in this environment — it requires the built image, the staging
access bridge and the owned-model serving path. Candidate qualification stays
**blocked** until that run completes. Related: open PR #331
(`fix/cert-installer-internal-eval`) fixes the certification access installer
to grant `invoke` + `internal-eval`; without it a rerun against the widened
staging grant refuses. #331 is pending merge and is intentionally **not**
duplicated on this branch.

## Overlap map for B01–B10

Existing code and open PRs that each prompt must reconcile with before adding
contracts. Open PRs below are unmerged as of this document's date; verify
merge state before building.

| Prompt | Existing implementations to reuse | Overlapping open PRs |
| --- | --- | --- |
| B00 | PR #327 reused on this branch; certify workflow smoke gate; `scripts/ci/verify-agent-scorecard.mjs`, `agent-eval-gate.mjs`, `upload_agent_evidence.py` | #327 (superseded by this branch once merged), #331 (access installer grant scope), #318 (RunPod snapshot inventory provider codes), #303 (evaluation suite V2 signing) |
| B01 | `dad7a16d` lesson-readiness decision (learning-svc); migration 0352 `learners.reported_iep_status` / `support_preferences`, `consent_records.expires_at`; `lib/instructional-context.ts` is the shared governed resolver (chat/homework/agent already use it). **Done on this branch:** plan + surface-beats routes gate human-caller context overrides and read canonical stores; `resolveInterestContext` enforces stored stop/pause/sensory constraints on every path, including over trusted service profiles. **Open:** per-field source/version/staleness metadata on the resolver; interests into `buildAdaptiveStateV2` via the objective-plan caller (B01.5); theme-delivery recording and age-band/fatigue inputs (B01.6, with B10); mid-session refresh/replan semantics (B01.8); minimized learner explanation view (B01.10) | #326/#286 (readiness UI consumes the contract), #282 (enrolled grade + IEP intake), #293 draft (codex launch backend) |
| B02 | `admin-svc` `content-cms.ts` immutable versions + `validateContentPack` floor; `packages/content-pack` seeds; item-bank coverage query | #323 (D00 coverage register — frontend of the coverage matrix), #295 draft (reviewed launch operations) |
| B03 | `6938a607` homework correction contract (migration 0356); `special-interest-engine` theme seeds. **Done on this branch:** nature taxonomy (nature/plants/habitats/ecosystems) with age-respectful bands in the theme catalog. **Open:** versioned explanation-strategy contract, concept-preserving validation, neutral-equivalent choice, delivered-representation persistence (B03.1–B03.7) | #328 (D03 homework correction web), #288 (guided-help credit semantics) |
| B04 | `3d1b98ed` readiness subscriptions + producer (migration 0357); `777dd35b` speech capture/capabilities (migration 0358); tutor availability authorities | #329 (D04 target-language audio), #330 (D02 native manipulatives), #325 (D06 removes false notify promise) |
| B05 | Migration 0351 `care_support_evidence` (adult-attributed evidence channel already exists — reuse, do not re-create); `surfaceSubmit.ts` receipts; independent-mastery guard. **Done on this branch:** migration 0359 `tutor_scoring_receipts.verdict`; uncertainty-to-correct coercion replaced by `needs_confirmation` (non-certifying, non-penalizing; refused as observation evidence). **Open:** server-owned per-attempt hint/scaffold/answer-exposure ledger (B05.4); server-side recognition/rubric authority (B05.3); confirmation flow that re-scores a needs_confirmation artifact (adult channel via 0351); reward/recommendation propagation (B05.5) | #284 (server-awarded completion rewards), #324 (D05 unscored completion parity), #291 draft (care evidence backend) |
| B06 | `packages/security` roles/capabilities; `admin-svc` namespace guards; migration 0353 impersonation-session consent/step-up columns. **Done on this branch:** support.ts and compliance.ts now authorize via canonical `support.read`/`support.manage`/`compliance.read` (BR07) | #295 draft (launch operations touch admin routes) |
| B07 | `identity-svc` `staff.ts`; migration 0352 `learner_provision_operations` + `auth_request_buckets`. **Done on this branch:** operator-provisioning contract in `@aivo/security`, `GET /api/admin/staff/assignable-roles`, full nine-role directory, honest `credentialDelivery` states, atomic account+audit, self-deactivation guard. **Open:** migrate platform staff from temp-password email to the hashed-token invite flow district staff already uses (`staff-invite-operations.ts`); session revocation on suspension; `AccessClient.tsx` must consume the assignable-roles endpoint (Devin) | platform-admin `AccessClient.tsx` is the consumer |
| B08 | Migration 0353 `billing_adjustment_*`, `privacy_execution_*`, `privacy_erasure_fences`; CMS quarantine/withdrawal flows | #295/#293/#291 drafts (codex launch stack — review for overlapping admin evidence work before writing) |
| B09 | Certify workflow + scorecard sealer/verifier; `docs/release/` certificates and coverage matrices; db-certification manifest (updated by 0355–0358 on this base) | all of the above — B09 gates on the final integrated SHA |
| B10 | XP/reward intake (idempotent); lesson/session event + outbox systems; `special-interest-engine` theme-use persistence gap (BR10) | #284 (reward semantics), #325 (notify honesty) |

## Devin handoff (B00)

Authoritative candidate certification state is the **agent-certification
workflow run for the exact candidate digests** plus the sealed scorecard in the
evidence store — not generic CI success:

- State: the certify workflow run conclusion for
  (`ai_svc_digest`, `tutor_svc_digest`); a green `ci.yml` or E2E run is **not**
  certification.
- Failing stage: the failed workflow step (boot/health, smoke, live eval,
  scorecard seal, evidence upload) — the smoke import failure of #878 is fixed;
  any new failure is a real tutor/guardrail/serving failure, never to be mapped
  to a generic retry.
- Retry eligibility: infrastructure-stage failures (boot, access bridge) are
  retryable after #331; a failed live eval or scorecard verdict is **not**
  retry-eligible without a new candidate.
- Evidence URL: the evidence-store object written by
  `scripts/ci/upload_agent_evidence.py` (evidence JSONL + sealed scorecard).

There is currently **no backend API** that surfaces candidate certification
state to the admin UI. Until one exists (B08/B09 scope), the UI must not
present any readiness claim derived from `tutor.capabilities`, tutor name or
ordinary CI status.
