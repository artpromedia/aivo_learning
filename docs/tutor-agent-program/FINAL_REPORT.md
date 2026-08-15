# All-Tutors Agentic Program — Final Report

> Audited starting SHA: `60e9c405a7046e6c1d6d7eccf02ad8b45a1ac5c3` (origin/main)
> Branch: `claude/all-tutors-agentic-adaptive-engine`
> Companion docs: CURRENT_STATE_AUDIT.md · FOURTEEN_TUTOR_MATRIX.md ·
> GAP_LEDGER.md · IMPLEMENTATION_PLAN.md · ROLLBACK_PLAN.md

## Release-state definitions (Definition of Done #18)

Every tutor's public program state uses exactly these words, each backed by a
named receipt; using a later word without its receipt is a release-gate
failure (`false-self-hosted-claim` is additionally a certification hard-fail):

| State | Receipt required |
|---|---|
| structurally agent-capable | contract-valid TutorAgentProfile + executor-backed domain tool + passing matrix test |
| training-data ready | approved dataset manifest above the tutor's coverage floor |
| trained | signed training receipt binding the approved mixture + artifact digest |
| evaluated | passing per-tutor scorecard against that exact artifact digest |
| shadow / canary / production | model-serving-svc deployment binding at that stage (real-data scorecard + rollback target for traffic stages) |
| hosted fallback | routing receipt naming the hosted provider (per turn) |
| deterministic fallback | decision trace with `serving_mode = deterministic_fallback` + reason |

**Current state of all 14 tutors (updated 2026-08-12, blocker-closure
session): structurally agent-capable AND trained — campaign
`camp-aivo-educore-0.1.0-cpu-real-data` produced a real, receipt-signed
artifact over the licensed corpus + the approved 14-tutor mixture
(`ml/artifacts/aivo-educore-v0.1.0/`). Hosted and deterministic fallback
remain the serving paths. NO tutor is evaluated (against the artifact),
shadow, canary, or production; the artifact carries a hard SHADOW stage
ceiling, is CPU-demonstration scale, and its dataset approvals are
delegated pending operator ratification (see the reason codes on every
profile and ml/datasets/tutor-agent/RIGHTS_AND_REVIEW.md).**

## What was delivered

**Contracts** (`@aivo/aivo-intelligence-contracts` 1.1.0 → 1.2.0, additive):
TutorAgentProfile, TutorAgentTurnEnvelope, TutorAgentObservation,
TutorAgentActionCandidate, TutorAgentDecision, TutorAgentToolCall,
TutorAgentToolResult, TutorAgentOutcome, TutorAgentTrajectory,
TutorAgentTrainingExample, TutorAgentScorecard, TutorAgentReadiness — TS
types + strict Zod + JSON Schema artifacts + golden fixtures + fail-closed
issue-list validators + Python parity tests. 161 contract tests green.

**Migrations**: `0216_tutor_agent_program` (+ down): `tutor_agent_controls`
(per-tutor pause/kill), nine envelope-binding columns on
`tutor_decision_traces`, `tutor_agent_outcomes`.

**Runtime changes** (tutor-svc / ai-svc):
- 14-profile registry, contract-validated, honest program state.
- Per-tutor gate at session open (AGENT_ENABLED_TUTORS fail-closed in
  production + DB pause/kill), layered after the untouched global dual gate.
- Every decision trace binds profile/policy/prompt versions, model id,
  serving mode, fallback reason, deployment id, artifact digest,
  correlation id.
- Honest serving receipts: `aivo_self_hosted` only with the gateway's own
  artifact attribution; `hosted_fallback` otherwise; `deterministic_fallback`
  whenever no model answer served the learner.
- Outcome loop: one `tutor_agent_outcomes` row per closed agent session.
- Service-token fix on the three previously-401ing HTTP tool adapters.
- Fabricated tool results in the web-embedded chat loop replaced with honest
  refusals; per-student LoRA confirmed retired (MTO Phase 10 gate).

**Domain tools by tutor** (all executor-backed, 240 tests):
nova `read_math_work`· sage `analyze_writing` · spark
`evaluate_science_answer` · chrono `inspect_historical_source` · pixel
`run_code` (fail-closed sandbox) · echo `score_pronunciation` · harmony
`select_regulation_activity` · atlas `lookup_geography_fact` · cadence
`analyze_rhythm_pattern` · vigor `adapt_movement_activity` · lingua
`get_language_activity` (+ shared `score_pronunciation`) · forge
`run_engineering_calc` · compass `break_down_task` · muse
`critique_artwork_composition`.

**Web/mobile routes changed**: lesson-shell prepare now carries a
server-authoritative `agentic` block (tutor-svc
`GET /api/tutor/agent/availability` combines global + per-tutor gates); the
shared `useLessonSession` hook (web + mobile) opens
`/api/tutor/agent/session/{open,turn,close}`, sends typed observations,
applies say/offer_break/insert_scaffold/end_early via existing mechanics,
acknowledges the four structural actions `applied:false` (GAP TAP-12), and
never hardcodes availability. New ops surface:
`/api/tutor/agent/ops/{readiness,:tutorKey/pause|resume|kill|restore,:tutorKey/traces}`.

**Training datasets by tutor**: 15 manifests
(`ml/datasets/tutor-agent/*-agent.manifest.json` + shared mixture), all
`draft`, zero examples, provably unapprovable until rights + reviews exist.
Coverage floors and the anti-masking mixture gate are executable
(`ml/src/aivo_ml/corpus/tutor_agent.py`, 15 tests).

**Training campaign ids / model artifacts / artifact digests / training
receipts**: ~~none exist~~ — **STALE PARAGRAPH, corrected 2026-08-15**
(EduCore production audit, docs/aivo-educore-production/GAP_LEDGER.md
EP-42): this paragraph predates the 2026-08-12 update earlier in this
same document and contradicted it. Current state: ONE toy-scale CPU
campaign (`camp-aivo-educore-0.1.0-cpu-real-data`) produced
`ml/artifacts/aivo-educore-v0.1.0/` with signed receipts — a pipeline
demonstration hard-ceilinged at `shadow`, with ZERO measured evaluation
categories (see that directory's `CORRECTION.md`). No production-scale
campaign, artifact, or measured scorecard exists. The contracts still
make an unbacked "trained" claim a validation failure.

**Per-tutor scorecards**: certification machinery (per-tutor v2 scorecard,
live-model, image-digest-bound) unchanged and extended: the eval corpus now
carries 42 per-tutor scenarios (domain / tool-failure / unsafe per tutor) and
the runner certifies each tutor on shared + its own scenarios. No sealed
scorecard ships in-repo (by design; requires credentialed CI at release).

**Deployment stages**: all 14 profiles `offline`, rollout 0%,
`readinessState: wired`, reasons `training_dataset_pending`,
`aivo_artifact_not_deployed`.

**Hosted/self-hosted routing evidence**: hosted cascade with durable routing
receipts (unchanged); self-hosted router inert until operators name models;
per-turn serving receipts now persist on every decision trace.

**E2E / test results** (this branch, all green):
- contracts: 161 · tutor-svc full suite: 598 pass / 2 skip / 0 fail
  (includes the 102-assertion all-14 matrix) · domain tools: 240 ·
  ml corpus: 15 · ai-svc tutor-agent suites: 51 pass / 1 skip ·
  apps/web touched suites: 136 · lesson-shell: 101 ·
  CI gate script: PASS + 18-case self-test.
- Known pre-existing failure (untouched): `test_tutor_agent_redteam.py`
  fails 14 cases in a plain-pytest env — repo-documented harness issue,
  identical on clean HEAD.

## Remaining blockers (external; see GAP_LEDGER for the full ledger)

1. **Data rights** (TAP-EXT-1): no source with `modelTrainingUseAllowed=true`
   exists; nothing can enter an approvable manifest.
2. **Compute + real campaign** (TAP-EXT-2): the pipeline has only ever run
   CPU/synthetic fixtures; no distributed run has been exercised.
3. **Expert review capacity** (TAP-EXT-3): preference data and synthetic
   trajectories cannot reach `approved`.
4. Internal debt: legacy chat consolidation (TAP-15), structural action
   renderers (TAP-12), de-identification extractor + PII/secrets scanners
   (TAP-18/19).

## Rollout plan

1. Merge; CI gates (existing + new tutor-agent gate) enforce the structure
   permanently.
2. Run release certification (credentialed CI) against the v2 corpus; enable
   tutors via `AGENT_ENABLED_TUTORS` per passing scorecard; rollout flag ON
   for pilot tenants; per-tutor pause/kill available from day one.
3. In parallel: rights acquisition → first approved per-tutor manifests →
   coverage gate green → first real educore campaign → signed receipt →
   per-tutor scorecards vs the artifact → shadow → canary → production,
   tutor by tutor, hosted fallback attributable throughout.

## Rollback plan

See ROLLBACK_PLAN.md — config-first ladder (per-tutor kill ≤15 s, global
flag, scorecard removal, client `agentic` default-unavailable), committed
down-migration, additive-only contracts.

## Final recommendation

**Software layer (agent runtime, contracts, tools, gates, ops, clients):
CONDITIONAL GO** — conditions: (a) release certification run against the new
corpus before enabling any tutor; (b) TAP-15 fabrication fix is merged with
this branch (it is); (c) per-tutor enablement only via AGENT_ENABLED_TUTORS
with passing scorecards.

**Self-hosted AIVO tutor engine ("trained with the AIVO engine" claims):
HOLD — narrowed but standing (updated 2026-08-12).** The first real
campaign now exists: licensed data, signed receipts, a real-data scorecard,
and a campaign record binding every digest. What still bars a production
self-hosted claim, in order: (1) CPU-demonstration scale — the artifact is
~1.4M parameters with a hard SHADOW ceiling and honest eval failures at
this scale; (2) dataset approvals are delegated, pending the operator's
own ratification and independent SME review; (3) the CC-BY-SA share-alike
question as applied to model weights needs legal review before any
distribution decision; (4) no model-serving-svc deployment binding serves
the artifact; (5) per-tutor behavioural certification against the artifact
has not run. HOLD lifts only when a production-scale campaign on ratified
data passes per-tutor evaluations and earns a deployment binding through
the unchanged ladder.
