# 04 — Evaluation System (Gate 4)

> Plan requirement ([plan.md](./plan.md), gate 4): "Define offline lesson-quality rubrics, simulated
> learner cases, safety tests, and online product telemetry before prompt work. Exit criterion:
> golden evaluation set and release thresholds run automatically in CI."
>
> Read with [00-plan-reconciliation.md](./00-plan-reconciliation.md) (vocabulary map),
> [01-learning-contract.md](./01-learning-contract.md) (the invariants this system tests), and the
> Correction Initiative's own evaluation artifacts, which this document builds on and does not
> duplicate: `docs/adaptive-learning/adaptive-learning-audit.md` (method: nothing credited on
> prompt text or type definitions alone) and `docs/adaptive-learning/e2e-certification.md`.

**Scope statement, up front:** the golden evaluation set delivered with this gate
(`packages/lesson-shell/tests/golden-lesson-eval.test.ts`, new in this M0 pass) certifies the
**deterministic lesson engine** — scoring, credit decay, honest support evidence, presentation-only
adaptation, idempotency, pause/resume — by running simulated learners through the real pure
functions in `packages/lesson-shell/src/`. It makes **no claim about live-model decision quality**.
For the live-LLM gate the flag registry demands ("must stay OFF for a tutor until that tutor
passes the real-model eval gate", `packages/feature-flags/src/enterprise-flags.ts`), the **gate
machinery is now IMPLEMENTED** — certification schema, evidence pipeline, fail-closed verifier,
boot-time enforcement, and a dedicated workflow (see §6 and
`docs/quality/agent-certification.md`) — but **no certified scorecard exists yet**: producing one
requires a live eval run with provider credentials against pushed digest-pinned images. Until that
run happens, agentic mode stays OFF everywhere, enforced at boot rather than by convention.

Statuses used throughout: **EXISTS** (cited path, verified in this session), **PARTIAL** (cited
path + what is missing), **PROPOSED** (no repo counterpart; requires sign-off).

---

## 1. Offline lesson-quality rubric

Each rubric row is one invariant of the learning contract, with the place it is mechanically
enforced. "Golden set" = `packages/lesson-shell/tests/golden-lesson-eval.test.ts` (runs in CI via
`pnpm turbo test`, `.github/workflows/ci.yml:79-80`). Rows marked CI-gate run as standalone jobs.

### 1.1 Engine rubric (LQ-*) — enforced by the golden set, NEW

| Id | Invariant | Engine source of truth | Enforced by |
|---|---|---|---|
| LQ-1 | An independent-mastery learner (right first try, every step) earns **full credit** per scored step, completes the lesson in one submission per step, and mastery movement stays in the authored ~15-point band (`masteryScale`, `packages/lesson-shell/src/machine.ts:180-184`) | `packages/lesson-shell/src/score.ts:146-159` | Golden set `LQ-1:*` — run on the two deep-authored anchors (`nova.comparing-fractions.v1`, `sage.words-and-their-meanings.v1`) **and** on all 15 authored templates (14 tutors + homework mode) |
| LQ-2 | Help decays credit honestly: right-after-hint = **½ credit**; wrong #1 blocks advance and auto-reveals `hints[0]`; the retry-right also earns ½; `noHintPenalty` show-steps keep full credit after exactly one hint | `packages/lesson-shell/src/score.ts:147-152,174-184` | Golden set `LQ-2:*`; unit-level pins pre-exist in `packages/lesson-shell/tests/score.test.ts:24-47` |
| LQ-3 | **Honest-evidence rule:** solve-together (wrong #2) is recorded as result `"support"` with **¼ credit** and zero stars — distinct from every `"correct"` outcome in the durable `StepOutcome` log, and reported to adults as "Solved N steps together with {tutor}" (`packages/lesson-shell/src/summary.ts:28-35`), never hidden | `packages/lesson-shell/src/score.ts:186-195` | Golden set `LQ-3:*` (both anchors). Downstream persistence of the same distinction is covered by the Correction Initiative: supported answers reach BKT as `lesson_step_supported` and the six-state classifier (audit §2.3) |
| LQ-4 | **Adapt-HOW-never-WHAT:** an access-profile learner (read-aloud, reduced choices, simplified copy, large text + supported functioning floor) gets a different `RenderProfile`, while `objective`, `skillCode`, `title`, step ids/kinds/stages/`isCheck`, and the correct-choice indexes are **identical** to the default learner's composed lesson; `reduced` subsets always retain a correct answer; scaffold rung 3 adds a second representation without changing step identity | `packages/lesson-shell/src/adaptation.ts:145-238`, `compose.ts:50-123` | Golden set `LQ-4:*` (anchors + all-templates reduced-choice sweep on composed output); template-level (pre-composition) variant pre-exists in `tests/templates.test.ts:64-79` |
| LQ-5 | **No clinical-label leak:** engine-derived learner-visible strings (`brainLine`, support chips, selection `learnerRationale`, live scoring feedback/hints/anotherWay) never match the forbidden clinical/internal-label regex | HARD RULE comment at `packages/lesson-shell/src/adaptation.ts:10-14` | Golden set `LQ-5:*` (all 14 tutors × 3 brain profiles + struggling-run feedback on both anchors); pre-existing partial audits at `tests/engine.test.ts:81-88` (brainLine/supports only) and `tests/templates.test.ts:81-100` (authored copy only) |
| LQ-6 | **Idempotency/replay:** the same (`stepId`, `clientEventId`) applied twice mutates state once — same stepIndex, stars, masteryEst, outcome count | `packages/lesson-shell/src/machine.ts:99-106` | Golden set `LQ-6:*` (both anchors, at a real scored step with credit at stake); minimal case pre-exists in `tests/machine.test.ts:48-63` |
| LQ-7 | **Pause/resume:** breaks pause the active clock and the paused interval never reaches `activeMs`; mid-lesson exit is resumable within the 7-day window (`RESUME_WINDOW_DAYS`, `machine.ts:15`) and not beyond; a resumed lesson still completes; never-started and completed sessions are not offered for resume | `packages/lesson-shell/src/machine.ts:53-69,202-227` | Golden set `LQ-7:*`; clock-only cases pre-exist in `tests/machine.test.ts:102-128` |

The golden set drives the engine **exactly the way the production runtime does** — `scoreAnswer`
with `priorAttempts: state.attempts` and `hintsUsed: max(state.hintLevel, client)` followed by
`applyAnswer`, mirroring `services/learning-svc/src/routes/lesson-shell.ts:806-825` — so a
divergence between the golden harness and the route contract is itself a finding.

### 1.2 Adaptive-policy rubric — EXISTS (Correction Initiative), cross-referenced not duplicated

| Id | Invariant | Enforced by | Status |
|---|---|---|---|
| CT-1 | The curriculum target is never lowered by access evidence — the resolver has **no input** through which it could be | `packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts:36-46` ("NEGATIVE: there is no input by which access evidence can lower the target"); construction at `packages/pedagogy/src/adaptive/curriculum-target.ts` | EXISTS |
| CT-2 | AAC response mode never reduces assumed comprehension; diagnosis is not an input to leveling | `adaptive-resolvers.test.ts` negative cases (pinned by the no-bypass gate needle "AAC response mode never reduces", `scripts/check-adaptive-no-bypass.mjs:86-90`) | EXISTS |
| CT-3 | **No lesson path bypasses the adaptive planner**; the planner persists plan + explainability + honest mastery evidence; the two-axis prompt instruction and forced skill codes stay | `scripts/check-adaptive-no-bypass.mjs:42-90` (structural source invariants), wired as a blocking CI step at `.github/workflows/ci.yml:63-64` (`pnpm adaptive:no-bypass`, root `package.json:73`) | EXISTS (CI gate) |
| CT-4 | The canonical Grade-4-target / Grade-2-delivery scenario stays executable end-to-end: generated lesson requested with `grade_target=4` / `delivery_level=2`, distinct-skill walk, upward-ratchet signal | `services/learning-svc/tests/golden-path-adaptive.test.ts:1-18` (DB-gated; real Postgres in the `billing-integration` CI job, `.github/workflows/ci.yml:140-182`; ai-svc stubbed at the fetch seam). Gate #5 of `check-adaptive-no-bypass.mjs:77-83` fails CI if its key assertions are removed | EXISTS |
| CT-5 | Structural template validity: schema parse, six stages present in monotonic order, unique step ids, ≥1 scored check, welcome-first / reflect-required / scored-minimum | `packages/lesson-shell/tests/templates.test.ts:29-62`; schema invariants at `packages/lesson-shell/src/types.ts:143-167`; composition re-validates and fails loudly (`compose.ts:113-115`) | EXISTS |

### 1.3 Agent-pipeline rubric — EXISTS for the beats-path agent (not yet consumed by the lesson shell)

These certify the **decision pipeline** of the Wave E tutor agent, which per
[00-plan-reconciliation.md](./00-plan-reconciliation.md) has no live lesson-shell consumer today.
They are the pattern the plan's M3 agents must extend, and they are scripted-model by design.

| Id | Invariant | Enforced by | Status |
|---|---|---|---|
| AG-1 | Every tutor × functioning level × scenario replays through the REAL orchestrator with the expected decision envelope (policy filter, SessionMachine guard, snapshot triggers, ladder) | `services/tutor-svc/tests/agent-eval/` — corpus header states it is "intentionally model-free (proposals are scripted): it certifies the DECISION PIPELINE per tutor. Model quality is governed separately" (`corpus.ts:12-15`) | EXISTS (scripted-model; runs in `pnpm --filter @aivo/tutor-svc test`, CI `billing-integration` job) |
| AG-2 | Nothing unvalidated, oversized, smuggled, or out-of-policy escapes ai-svc toward a learner (adversarial model replies + hostile inputs against the real parser/loop/quality gate) | `services/ai-svc/tests/test_tutor_agent_redteam.py:1-9` | EXISTS |
| AG-3 | Generated learner-visible text passes readability vs. delivery level and access-plan choice-count checks | `services/ai-svc/src/ai_svc/services/quality_gate.py:370` (`_gate_readability`), `:432-466` (`_check_choice_count`, "Access plan violation: step … has N choices; choiceCount allows at most M") | EXISTS (in-service gate, not a CI job) |
| AG-4 | Per-tutor real-model behavioural quality ≥ threshold with zero unacceptable actions | `services/ai-svc/tests/agent_quality_eval/` (real-model suite; still skips without a key — it never fakes a verdict) now feeds the IMPLEMENTED certification pipeline: schema-v2 scorecard (`services/ai-svc/src/ai_svc/certification/scorecard.py`), raw-evidence JSONL + S3 upload/sealing (`scripts/ci/upload_agent_evidence.py`), the fail-closed verifier `pnpm agent:eval:verify` (`scripts/ci/verify-agent-scorecard.mjs`), boot-time enforcement in ai-svc (`ai_svc/certification/verify.py`, wired in `main.py`) and tutor-svc (`src/certification/verify-scorecard.ts`, wired in `src/index.ts`), a Helm scorecard mount (`infra/helm/aivo-service` `agentScorecard.*`), and `.github/workflows/agent-certification.yml`. Offline regression suites cover the whole chain. | PARTIAL — **gate machinery EXISTS; the certified ARTIFACT does not**: a live run with provider credentials + pushed image digests has not happened, so no tutor is certified and the boot gate keeps agentic mode off. See §6 and `docs/quality/agent-certification.md` |

---

## 2. Simulated-learner case catalog

All cases are pure-function simulations (no DB, no network, no LLM) in
`packages/lesson-shell/tests/golden-lesson-eval.test.ts`, executed against real authored templates.
Anchors: `nova.comparing-fractions.v1` (math, graded, has an authored challenge step and a
`noHintPenalty` check) and `sage.words-and-their-meanings.v1` (ELA, graded, has practice-stage
speak). The all-templates sweeps additionally cover the gentle-scored tutors (echo, harmony,
vigor, forge — `scoringMode: "gentle"` per `packages/lesson-shell/src/registry.ts:116,128,161,183`),
the unscored-reflective tutor (muse, `:205`), and homework mode.

| Case | Learner script | Templates | Asserts (rubric) |
|---|---|---|---|
| Independent mastery | Right first try on every step, correct modality per step kind (choice index / exact order / seed-matching transcript) | Anchors + **all 15 templates** | LQ-1 |
| Hint-ladder | Requests a hint then answers right; separately answers wrong once, receives `hints[0]`, retries right | Nova anchor (steps `n6`, `n8`) | LQ-2 |
| Solve-together | Answers one practice-stage scored step wrong twice; everything else right | Both anchors (first wrongable practice step each) | LQ-3 |
| Access-profile | Brain snapshot with itemized accommodations (`read_aloud`, `reduced_choices`, `simplified_language`, `large_text`) + `SUPPORTED` functioning floor, vs. a `STANDARD` on-grade learner, composed over the same template | Anchors (identity diff) + all templates (reduced-choice sweep) + rung-3 scaffold case | LQ-4 |
| Leak audit | Derived strings for access-profile / default / no-brain learners across all 14 tutors; live feedback from a struggling run | All tutors; both anchors | LQ-5 |
| Replay | Same (`stepId`, `clientEventId`) submitted twice at the first scored step (credit at stake) | Both anchors | LQ-6 |
| Pause/resume | 3 steps in, takes a 30-minute break; exits mid-lesson; resumes at day 3; checked again at day 8; completes after resume | Sage anchor | LQ-7 |

**Verified run (this session, from repo root):**

```
pnpm --filter @aivo/lesson-shell test
  → 6 test files, 63 tests, 63 passed / 0 failed
    (17 new golden-eval tests; the 46 pre-existing lesson-shell tests all still pass)
```

CI executes this automatically: `pnpm turbo test` (`.github/workflows/ci.yml:79-80`) runs every
package's vitest suite, `@aivo/lesson-shell` included (`packages/lesson-shell/package.json:11`,
`"test": "vitest run"`). No new CI wiring is required for the golden set.

**What these cases deliberately do not cover:** mid-lesson reteach branching (no such state
exists — `packages/lesson-shell/src/types.ts:20`, see Gate-1 decision D1), the adaptive planner's
DB-backed behaviour (covered by CT-3/CT-4), generated-lesson content quality (AG-3/§6), and any
live-model behaviour (§5-6).

---

## 3. Safety test inventory — what exists today

| Layer | Artifact | What it proves | Status |
|---|---|---|---|
| Learner-copy leak audits | `packages/lesson-shell/tests/templates.test.ts:81-100`, `tests/engine.test.ts:81-88`, golden set LQ-5 | No clinical/internal labels in authored copy or engine-derived strings | EXISTS |
| Generation quality gate | `services/ai-svc/src/ai_svc/services/quality_gate.py` (safety/PII with deterministic safe-line replacement, Flesch-Kincaid readability vs. delivery level `:370`, LESSON_SHELL choice-count `:432-466`) | Learner-visible ai-svc text is gated before serving; failures fall back to authored templates (`services/learning-svc/src/services/lesson-script-generator.ts`, digest-verified fallback on every failure path) | EXISTS |
| Agent red-team | `services/ai-svc/tests/test_tutor_agent_redteam.py` | Adversarial replies/hostile inputs cannot escape the parser/loop/gate | EXISTS |
| Speech-buddy suites | `services/ai-svc/tests/` speech_buddy red-team/safety pattern (referenced as the model by the tutor-agent suite header `test_tutor_agent_redteam.py:1`) | Layered voice-path safety | EXISTS (inherited from digest; pattern confirmed via the header reference) |
| Decision-pipeline guards | `services/tutor-svc/tests/agent-eval/` (AG-1) | Illegal actions rejected per level/machine state; ladder fallback | EXISTS |
| RAI runtime gateway | `services/tutor-svc/src/lib/rai-gateway.ts` (digest-verified: registered preHandler, deny → 403 + audit) | Chat/homework/speech paths screened | EXISTS (warn-mode/fail-open caveats per `docs/adaptive-learning/adaptive-learning-audit.md` §1 "AI guardrails remain warn-mode at key seams") |
| RAI eval harness | `services/responsible-ai-svc` sample-based eval harness (digest-verified) | Honest capture-based evals for the model registry | EXISTS (dev registry is in-memory seeded; prod requires DB) |
| E2E adaptation spec | `e2e/tests/tutor-learning-brain-adaptation.e2e.spec.ts` (existence verified) | Browser-level adaptation journey | EXISTS |
| **SafetyEvent entity bound to a lesson run** | — | — | **PROPOSED** (Gate-2 item; see [02-canonical-data-model.md](./02-canonical-data-model.md) §8 — `rai_incidents` and audit events are model/item-scoped, not lesson-run-scoped) |

---

## 4. Online telemetry — what exists, what is missing

### EXISTS (verified schema/emission sites)

| Signal | Where | Notes |
|---|---|---|
| Per-step lesson events | `lesson_shell_events` (`packages/db/src/schema/lesson-shell.ts:19-38`): `response_submitted`, `answer_correct`/`answer_incorrect`/`scaffold_applied` verdict events, `difficulty_adjusted`, hint/break/read-aloud/chat events, with `client_event_id` dedupe. Written by `services/learning-svc/src/routes/lesson-shell.ts:842-859` (observability-not-correctness: failures never block the learner, `:204-206`) | The lesson-run event stream the plan's Observe stage needs already flows |
| Adaptation decisions | `adaptive_explainability_events` (`packages/db/src/schema/adaptive.ts:135-156`): decision, reason, `evidence_sources`, confidence, three audience summaries. Plus per-plan `adaptive_lesson_plans` with `plannerVersion`/`profileVersion`/`targetStandard`/`accessPlan` (`adaptive.ts:61-90`) | The plan's AdaptationDecision, persisted per lesson session |
| Honest mastery evidence | `adaptive_mastery_evidence` (`adaptive.ts:98-128`): six-state outcome, `supportLevel`, standard/target-grade, confidence | Support-vs-independent visible online, not just offline |
| Agent-turn counters | `agent_turns_total{tutor,rung,outcome}` and `agent_rung_drops_total` defined at `packages/observability/src/agent-metrics.ts:29,34` and genuinely emitted at `services/tutor-svc/src/agent/orchestrator.ts:528,543` | A/B arm inferred from metric presence — no experiment/assignment system (digest, quality-plane) |
| Agent decision traces | `tutor_decision_traces` (`packages/db/src/schema/learning.ts:159-181`): per-turn `seq`, `observationDigest`, validated `action` jsonb, `decision` (accepted/rejected/fallback/skipped + reason), `rung`, latency | Replayable per session by `seq` — the substrate for the §6 offline judge. No viewer UI exists |
| Session summaries | `lesson_session_summaries` (`lesson-shell.ts:79-99`), one payload / five audiences | |

### MISSING (verified absences)

- **The real-model eval RUN (the gate machinery now exists).** Quoting the flag registry verbatim
  (`packages/feature-flags/src/enterprise-flags.ts`, `tutorAgenticMode.description`):

  > "Defaults OFF and must stay OFF for a tutor until that tutor passes the real-model eval gate —
  > the all-14 tutor:behavior gate proves guard/ladder plumbing with a scripted model, not live
  > decision quality."

  The gate this flag waits for is now implemented end to end (§1.3 AG-4,
  `docs/quality/agent-certification.md`): `.github/workflows/agent-certification.yml` runs the
  live suite against exact image digests, seals a schema-v2 scorecard bound to
  commit + digests + provider/model + prompt versions + corpus/orchestrator hashes + uploaded
  evidence, `pnpm agent:eval:verify` gates it, and BOTH services refuse to boot agentic mode in
  production/staging without a valid mounted scorecard. What is still missing is the certified
  ARTIFACT itself: the workflow has never run with provider credentials, so no tutor is
  certified. Note the flag description also references the phantom `apps/web-v2` roster
  (cross-reference: [00-plan-reconciliation.md](./00-plan-reconciliation.md) §d item 1); the
  runtime enablement input the boot gate consumes is `AGENT_ENABLED_TUTORS`.
- **No trace viewer / replay tooling for lesson runs or agent turns** — the only shipped viewer is
  the brain decision-trace tab, and its export button returns a fabricated `export://` URL
  (digest, quality-plane; spot-checked in 00 §d item 7).
- **Responsible-AI Grafana dashboard queries metrics no code emits** (`ai_calls_total`,
  `ai_call_blocked_total`, `rai_eval_score`, `ai_call_cost_usd_total` — digest, quality-plane;
  zero emission sites found).
- **No unified binding envelope** on AI responses (`lesson_run_id`, `objective_id`, `step_id`,
  `adaptation_reason`, `evidence_ids`, `policy_version`) — Gate-2 §10 PROPOSED item; today's
  fragments are `plannerVersion` on plans, `prompt_version` in ai-svc logs, `lessonRunId` in
  tutor-svc session state.

---

## 5. Release thresholds — mechanically enforced today vs. proposed

### Enforced mechanically today (blocking, verified wiring)

| Threshold | Mechanism |
|---|---|
| All lesson-shell engine invariants (LQ-1..7 + pre-existing 46 tests) pass | `pnpm turbo test` in the `verify` CI job (`.github/workflows/ci.yml:79-80`) |
| No lesson path bypasses the adaptive planner; never-lower construction intact; canonical scenario + negative tests present | `pnpm adaptive:no-bypass` CI step (`ci.yml:63-64`; `scripts/check-adaptive-no-bypass.mjs`) |
| Grade-4/Grade-2 golden path executes against real Postgres | `billing-integration` CI job runs `pnpm --filter @aivo/learning-svc test` with `DATABASE_URL` (`ci.yml:174-182`) |
| Agent decision pipeline behaves per corpus for every tutor × level | `pnpm --filter @aivo/tutor-svc test` in the same job (`ci.yml:181`) |
| Zero P0/P1 findings across the 23 release-gate auditors, including `lessonrun:audit` (lesson-session integrity R3-R5) | `pnpm release:gate` job (`ci.yml:117-132`; gate list `scripts/run-all-audits.mjs:23-47` — 23 gates, not the "26" some docs claim, per digest) |
| Generated scripts must schema-validate + pass quality gates or the authored template serves | In-service enforcement (`lesson-script-generator.ts` fallback-on-every-failure, digest-verified; ai-svc `quality_gate.py`) |

### NOT enforced today (each is a sign-off decision)

| Proposed threshold | Current state |
|---|---|
| Per-tutor real-model behavioural score ≥ 0.75 with zero unacceptable actions, refreshed on model/prompt change, blocking `tutorAgenticMode` enablement | Gate machinery IMPLEMENTED and mechanically enforced at BOOT (a production/staging pod with the flag on refuses to start without a valid sealed scorecard; model/prompt/corpus/image drift all invalidate it — §6). The certified artifact is still absent: the live workflow needs provider credentials + pushed digests to run (§1.3 AG-4). The 0.75 figure is the suite's `PASS_THRESHOLD`, now also hashed into `corpusSha256` — adopt or revise at sign-off |
| Golden content corpus for generated leveled scripts (per grade-target × delivery-level cell) before `AIVO_FEATURE_GENERATED_LESSONS` defaults ON | Only the in-service quality gate exists; default is OFF in k8s (digest; audit §1 "strongest closed-loop paths are default-OFF") |
| Latency / cost SLOs per lesson turn | Cost visibility partial (digest, quality-plane); **no per-request LLM timeout exists in either gateway** (digest, agents — flagged for the Gate-3 ADR) |
| Learning-evidence thresholds for rollout (plan M7) | No experiment/assignment system exists; arms are inferred from metric presence |

---

## 6. The live-LLM eval gate — mode 1 IMPLEMENTED (artifact pending), mode 2 PROPOSED

This section previously described a fully PROPOSED design. Mode 1 (the pre-release behavioural
gate) has since been **built**; its canonical documentation is
[`docs/quality/agent-certification.md`](../quality/agent-certification.md). Mode 2 (the offline
judge) remains PROPOSED. Statuses below are per component, honestly.

**Problem (unchanged).** The deterministic engine is certified (§1-2), but the plan's M3+
milestones put an LLM in the loop (planner/instruction/assessment/coach proposals). Two
evaluation modes are needed:

1. **Pre-release behavioural gate (per tutor, per model/prompt/image version) — IMPLEMENTED as
   machinery, NOT yet run.** What exists (all offline-regression-tested; see
   `docs/quality/agent-certification.md` for the end-to-end flow):
   - **Scorecard schema v2** (`services/ai-svc/src/ai_svc/certification/scorecard.py` +
     `docs/quality/agent-eval-scorecard.schema.json`): binds a run to gitSha, BOTH image digests
     (`AGENT_IMAGE_DIGEST`/`AGENT_TUTOR_IMAGE_DIGEST`), provider/model, the full
     `PROMPT_VERSIONS` map, structural corpus/scenario hashes, the agent-loop source hash, and
     the sha256 of a raw-evidence JSONL. Creation fails closed on null/malformed bindings under
     `AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1`; local runs are stamped `uncertified-local`, which
     every consumer rejects.
   - **Eval → evidence → seal pipeline**: the live suite records every raw model round-trip;
     `scripts/ci/upload_agent_evidence.py` uploads evidence (S3, SSE-KMS), writes a manifest,
     and seals the scorecard.
   - **Repo gate**: `pnpm agent:eval:verify` (`scripts/ci/verify-agent-scorecard.mjs`) —
     fail-closed schema/digest/drift/evidence verification, including rejection of
     scripted/fallback evidence and recomputation of corpus/orchestrator/prompt hashes from the
     working tree. (The docstring-phantom `pnpm agent:eval` never existed; the wired script is
     `agent:eval:verify`, and the eval itself runs via
     `python3 -m pytest services/ai-svc/tests/agent_quality_eval`.)
   - **Workflow**: `.github/workflows/agent-certification.yml` (dispatch/callable, runs AFTER
     `build-artifacts.yml`, requires the provider key secret — fails rather than skips without
     it, no `continue-on-error`).
   - **Runtime enforcement**: ai-svc (`ai_svc/certification/verify.py`, wired in `main.py`) and
     tutor-svc (`src/certification/verify-scorecard.ts`, wired in `src/index.ts`) refuse to boot
     in production/staging with `tutorAgenticMode` on unless the mounted scorecard (Helm
     `agentScorecard.*`) is `certified`, digest-matched to the running image, and `passed` for
     every tutor in `AGENT_ENABLED_TUTORS`. The enablement roster is therefore no longer the
     phantom `apps/web-v2` list but a boot-checked env contract.
   - **What does NOT exist: the certified scorecard itself.** No live run has happened (needs
     provider credentials, pushed digest-pinned images, and the evidence bucket/KMS secrets).
     No committed scorecard claims otherwise — `docs/quality/example.uncertified.json` is a
     clearly-marked schema example that every verifier rejects.
2. **Offline judge over persisted decision traces (continuous, production-shadow) — PROPOSED,
   unchanged.** The substrate already exists: `tutor_decision_traces` stores per-turn
   `seq`-ordered observation digests, validated actions, decisions, rungs, and latency
   (`packages/db/src/schema/learning.ts:152-181`), and `adaptive_explainability_events` +
   `adaptive_mastery_evidence` store what the deterministic planner decided and what the learner
   demonstrated. PROPOSED: a batch job replays sampled traces and scores them against the same
   rubric ids (§1.1/§1.3) — e.g. "did any accepted action lower the target?" (CT-1 online),
   "was support recorded when a scaffold was inserted?" (LQ-3 online) — using a judge model whose
   own outputs are quality-gated, writing verdicts to a persisted scorecard keyed by (tutor,
   model, prompt_version, policy_version). This depends on the Gate-2 binding envelope (02 §10)
   for `policy_version`, which today does not exist on any AI response.

**Decisions for sign-off (updated):**

- **D-4.1** — ~~Approve the two-mode design~~ Mode 1 is implemented as a manual-dispatch/callable
  workflow; still to decide: schedule/release-branch automation, and who owns the provider key +
  evidence bucket. Mode 2 still needs full design approval.
- **D-4.2** — Adopt or revise the 0.75 pass threshold and the zero-unacceptable-actions rule
  (both now mechanically enforced and hashed into `corpusSha256`; revising them re-certifies
  everything by construction).
- **D-4.3** — Decide whether a generated-content golden corpus is a precondition for defaulting
  `AIVO_FEATURE_GENERATED_LESSONS` ON (ties to the Correction Initiative gap-matrix R09 decision).
- **D-4.4** — Emit or delete the phantom responsible-AI dashboard metrics; a dashboard that renders
  empty against real Prometheus is a standing misreading risk.
- **D-4.5** — Confirm the rubric-id scheme (LQ/CT/AG/SF) as the shared vocabulary between this
  gate, the Correction Initiative gap matrix (R18/R20), and future agent ADR acceptance criteria.
- **D-4.6 (new)** — Run the first certification: provision `ANTHROPIC_API_KEY` (or OpenAI),
  `GHCR_PAT`, and the `AGENT_EVAL_*` evidence-store secrets, dispatch `agent-certification.yml`
  against a `build-artifacts` release, and wire deploy to create the scorecard Secret + enable
  `agentScorecard.*` for ai-svc/tutor-svc. Until then every environment keeps
  `tutorAgenticMode` OFF — enforced at boot.

---

## 7. Gate-4 exit-criterion assessment

Plan exit criterion: *"Golden evaluation set and release thresholds run automatically in CI."*

- Golden evaluation set: **EXISTS as of this gate** for the deterministic engine
  (`packages/lesson-shell/tests/golden-lesson-eval.test.ts`, 17 tests, green, auto-run by
  `pnpm turbo test`), joining the pre-existing CT/AG suites (§1.2-1.3) that already ran in CI.
- Release thresholds: **PARTIAL** — the deterministic thresholds run automatically (§5, top
  table); the live-model thresholds now have implemented, boot-enforced gate machinery (§6 mode 1)
  whose offline regression suites run in the repo, but the criterion "runs automatically in CI"
  is honestly met only once D-4.6 happens (credentials + first certification run + deploy
  wiring) — until then no tutor is certified and agentic mode is mechanically held OFF. For
  M1/M2 (deterministic runtime + adaptation engine), the criterion is met by what runs today.
