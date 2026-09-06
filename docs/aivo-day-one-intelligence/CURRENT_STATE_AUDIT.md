# Current-State Audit — Day-One Adaptive Intelligence (Workstream 0)

- **Audit date:** 2026-08-27
- **Audited base:** `AUDITED_BASE_SHA=195371d9e8e6baf42db1f0d94833ba5e7b6f5dc5`
  (origin/main == branch `claude/handoff-implementation-a6d7oi` at audit time)
- **Method:** eight parallel read-only subsystem audits (shared contracts,
  mastery, planner/recommendation, db schema, subject-brain/misconceptions,
  speech/math evidence services, web app, capability/model plane), each citing
  file paths and line numbers against the audited base.
- **Companion:** `GAP_LEDGER.md` in this directory maps the red-team review's
  twelve Day-One capabilities to owners and status.

This document records what is REAL in the repository at the audited base. It
outranks stale docs, old branch claims, and design intent. Do not reimplement
anything classified `implemented-production-wired` or `implemented-flag-gated`
below; extend the named owner instead.

**Classification vocabulary** (used verbatim throughout):
`implemented-production-wired` | `implemented-flag-gated` | `shadow-only` |
`mock-test-only` | `schema-only` | `designed-not-implemented` | `absent`.

**Headline absences** (verified by repo-wide search, stated plainly):

- No `LearnerInteractionEvent` contract under any name or version — ABSENT.
- No retention/memory state (`pRetention`, `retentionStatus`, `nextReviewAt`,
  stability, forgetting) anywhere in contracts, schema, or mastery-svc — ABSENT.
- No learner-specific misconception hypothesis store (`learner_misconception`
  or equivalent) — ABSENT.
- No cross-tutor Today Plan / daily-plan / portfolio concept (tables, routes,
  services, or client surface) — ABSENT.
- No single platform-wide capability registry — ABSENT (capability truth is
  fragmented across four systems, see §10).
- No production/trained AIVO model, deployment binding, or signed training
  receipt outside the CI E2E test database — ABSENT.

---

## 1. Shared contracts (`packages/aivo-intelligence-contracts`, `packages/state-contract`, public-claims packages)

`@aivo/aivo-intelligence-contracts` is a frozen V1 contract set,
CONTRACT_VERSION `1.3.0` (`packages/aivo-intelligence-contracts/src/version.ts:18`),
in three layers: zero-dependency TS interfaces/const vocabularies, Zod
`.strict()` schemas (`src/schema.ts:1-10`), and 38 generated JSON Schema
artifacts under `schemas/` with a staleness gate
(`scripts/generate-json-schemas.mjs`, `schemas:check`). Cross-language parity
is twin literals + CI parity tests, no codegen
(`services/mastery-svc/src/mastery_svc/codecs.py:8-11`,
`services/mastery-svc/tests/test_codecs_parity.py`; analogous suites in
ai-svc, brain-svc, model-serving-svc).

| Capability | Classification | Evidence |
|---|---|---|
| `LearnerSkillState` contract (TS + Zod + JSON Schema + fixture + codecs) | implemented-production-wired | `packages/aivo-intelligence-contracts/src/learner-state.ts:49-84`; `src/schema.ts:258`; `schemas/LearnerSkillState.schema.json`; producer wired at `services/mastery-svc/src/mastery_svc/routes/mastery.py:146` |
| `LearnerInteractionEvent` contract (any version) | **absent** | Repo-wide grep: zero hits. Nearest: `LEARNING_EVENT_TYPES`/`LearningEventBase` (`packages/events/src/learning-events.ts:1-40`), `AssessmentEvidence` (`packages/aivo-intelligence-contracts/src/assessment.ts:97-126`) |
| Skill memory / retention state contract (`pRetention`, `retentionStatus`, `nextReviewAt`) | **absent** | Grep for `pRetention`/`retentionStatus`: zero hits. `nextReviewAt` exists only for public-claim re-review (`packages/public-claims-contract/src/index.ts:188`) and an IEP review date (`services/assessment-svc/src/services/iep-packet.ts:52`). Only adjacent tokens: `retention` reward-signal kind (`src/policy.ts:118`), `review` action kind (`src/policy.ts:30`), `RETRIEVAL_PRACTICE` explanation label (`src/explanation.ts:51`) |
| Capability-registry contract | **absent** | No package/type named capability-registry. Partial neighbors: `CapabilityReadiness` (`src/refs.ts:226-233` + schema artifact), `TutorCapabilityPack` (`src/tutor-capability-pack.ts`), `UnavailableStateEnvelope` (`src/envelopes.ts:52+`) |
| Golden fixture / parity harness | implemented-production-wired | `src/fixtures.ts` (CONTRACT_FIXTURES, line 746) + `src/schema.test.ts:33-41`; Python re-asserts fixture values in `test_codecs_parity.py` |
| JSON Schema generation with staleness gate | implemented-production-wired | `scripts/generate-json-schemas.mjs` (`--check` mode); consumed by Python parity tests |
| Public claims contract + governed registry + build gate | implemented-production-wired | `packages/public-claims-contract/src/index.ts:203-247`; `packages/public-claims-registry/src/records.json`; `scripts/check-public-claims.mjs`; rendered via `apps/web/src/components/marketing/GovernedClaim.tsx` |
| Surface state vocabulary (`@aivo/state-contract`) | implemented-production-wired | `packages/state-contract/src/index.ts:14-38` (22 STATE_IDS) — UI/analytics states, NOT learner cognitive state |

Version pins use the marked hash grammar (`sha256:<hex64>`,
`fnv1a64-<hex16>`, `cv-<hex16>`; fail-closed normalizers in `src/pins.ts`).
Non-success answers use `ApiErrorEnvelope`/`UnavailableStateEnvelope`
(`src/envelopes.ts`), never fabricated success.

## 2. Events plane (`packages/events`)

`@aivo/events` defines the versioned `AivoEventEnvelope`
(`packages/events/src/envelope.ts:18-37`: ENVELOPE_VERSION=1, producer id as
idempotency anchor, correlationId/causationId, RFC3339 `occurredAt`) with
hand-rolled zero-dependency validation and the single JetStream subject rule
`subjectFor(type) = aivo.events.<type>` (`envelope.ts:106-108`).

| Capability | Classification | Evidence |
|---|---|---|
| Versioned event envelope + subject rule | implemented-production-wired | `packages/events/src/envelope.ts:18-108`; adopted by `services/iep-svc/src/lib/outbox.ts` (makeEnvelope); legacy `AivoEvent`/`LearningEventBase` shapes remain valid during migration (`envelope.ts:8-11`) |
| Learner interaction telemetry (`LEARNING_EVENT_TYPES`: answer_attempted, hint_requested, scratchpad_*, frustration_signal_detected) | implemented-production-wired (shape caveat) | `packages/events/src/learning-events.ts:1-40` — older `LearningEventBase` shape (no envelopeVersion/causationId), payloads are `Record<string, unknown>` with no Zod/JSON-Schema validation or fixtures |
| Decision-plane event names (`learning.next_action.decided`, `learning.policy_outcome.recorded`, `assessment.access_barrier.recorded`) | schema-only | `packages/events/src/index.ts:107-114` — names registered with comment "producers land as the corresponding workstreams wire them" |
| Python twin / parity test for `@aivo/events` itself | **absent** | Parity mechanisms exist only for aivo-intelligence-contracts, brain-svc, and model-serving vocabularies |

Idempotency/dedupe via `idempotencyKeyFor(type|tenantId|id)`
(`src/index.ts:423`); transactional-outbox producers documented per service
(iep-svc `sped_outbox`, integration-svc).

## 3. mastery-svc

Python FastAPI service (no package.json; `requirements*.txt`, `pyproject.toml`,
`pytest.ini`). BKT is the committed floor model
(`services/mastery-svc/src/mastery_svc/services/bkt.py:71-86`); DKT (PyTorch
LSTM) is a drop-in behind the same contract with five stacked gates
(backend map, weights path, `n_obs >= DKT_MIN_OBS`, PASSED `model_scorecards`
row matching version + sha256 digest, dark-launch off —
`services/dkt.py:131-168`, `services/mastery_store.py:174-209`,
`config.py:63-100`). The whole evidence loop is gated on
`AIVO_MASTERY_MODEL_ENABLED` (default OFF) at the learning-svc emitter.

| Capability | Classification | Evidence |
|---|---|---|
| BKT online knowledge tracing | implemented-flag-gated | `services/bkt.py:71-86`; observe pipeline `services/mastery_store.py:54-171`; emitter gate `services/learning-svc/src/services/mastery-signal-emitter.ts:31-34` (default OFF, `config.py:16-19`) |
| DKT serving (LSTM replaces BKT posterior) | implemented-flag-gated | `services/dkt.py:97-217`; `mastery_store.py:174-209`; default backend map `{'*': 'bkt'}`, no shipped weights, torch optional |
| DKT dark-launch (compute, don't serve) | implemented-flag-gated | `config.py:76-79`; `mastery_store.py:191-192` |
| DKT scorecard runtime gate | implemented-production-wired | `services/dkt.py:124-168` (gate default ON); table `packages/db/src/schema/main-brain.ts:363-391`; test `tests/test_dkt_scorecard_gate.py` |
| Calibration/replay eval (Brier/log-loss/ECE/AUC) | implemented-production-wired | `services/calibration.py`; `tests/test_calibration.py`; feeds Phase-13 scorecards |
| Idempotent observe (unique `event_id`) | implemented-production-wired | `mastery_store.py:56-63`; `tables.py:92`; `tests/test_observe.py` |
| Supported-vs-independent mastery + access-barrier evidence | implemented-production-wired | `mastery_store.py:90-133` (barrier never moves the posterior); `tests/test_support_and_barriers.py` |
| Event consumption (graded answers → mastery) | implemented-flag-gated | HTTP push only, no bus consumer: learning-svc transactional outbox → per-observation POST `/api/mastery/observe` (`mastery-signal-emitter.ts:256-275,318-372`); direct POSTs from `scratch-pad-mastery.ts:31` and brain-svc `clone_pipeline.py:596` |
| `brain_states.mastery_levels` derived aggregate | implemented-production-wired | `services/aggregate.py:56-108` (per-subject mean-p + snapshot on band crossing); read by brain-svc `iep_progress_sync.py:73` |
| Theta reconciliation report (baseline anchor vs live BKT) | implemented-production-wired | `services/theta_reconciliation.py:26-60+`; route `routes/mastery.py:109-119`; read-only, no in-service consumer |
| Retention / forgetting / decay / spaced repetition / review scheduling | **absent** | `grep -riE 'retention|forgetting|spacing|spaced|decay|stability|review'` over `services/mastery-svc/**/*.py`: zero matches. `bkt.py:71-76` has no forget step; no time-based posterior adjustment; only temporal signal is `last_evidence_at` staleness anchor (`tables.py:54`); next-skill is `argmin(p_mastery)` only (`mastery_store.py:212-222`) |
| Tenant scoping / learner authorization on reads | **absent** | `routes/mastery.py:74-146` — every read keys on `learner_id` path param only; `tenant_id` stored on writes but never filtered; any service-token holder or any valid JWT reads any learner (`auth.py:53-81`) |

mastery-svc does NOT write `learner_observed_state_checkpoints` — checkpoint
writers are learning-svc (`lesson-shell.ts:1990-2083`) and recommendation-svc
(`apply-persistence.ts`, `main-brain-monitor.ts`); mastery-svc carries only
the compact-form Python codec (`codecs.py:155-213`).

## 4. Adaptive planner and recommendation plane

### 4.1 learning-svc (per-lesson planner, decisions, outcomes)

`planAdaptiveLesson`
(`services/learning-svc/src/services/adaptive-lesson-planner.ts:109-251`,
PLANNER_VERSION `adaptive-planner/1` line 45) is the mandated single assembly
point, called only from lesson-shell prepare
(`src/routes/lesson-shell.ts:694`, CI no-bypass gate per lines 687-691).
`decideNextSkill` (`src/services/skill-sequencer.ts:126-274`, SEQUENCER_VERSION
`skill-sequencer/2`) walks `@aivo/skill-graphs` with mastered-skip,
prerequisite gating, recency rotation, and a complete candidate/exclusion
record (detail cap 40).

| Capability | Classification | Evidence |
|---|---|---|
| Deterministic adaptive lesson planning (target × access × mastery × bridge) | implemented-production-wired | `adaptive-lesson-planner.ts:109-251`; caller `lesson-shell.ts:694`; live re-resolution in `src/routes/adaptive.ts` |
| `adaptive_next_action_decisions` writes (one per prepare, incl. "nothing eligible") | implemented-production-wired | `adaptive-lesson-planner.ts:363-392`; pins at `lesson-shell.ts:1120-1145`; schema `packages/db/src/schema/adaptive.ts:312-356` |
| `adaptive_policy_outcomes` closed loop (decision → mastery-gain reward) | implemented-production-wired | `lesson-shell.ts:1758-1793` (only writer in repo); schema `adaptive.ts:366-389`; only outcomeKind is `completed` — abandonment/pause not recorded |
| `adaptive_explainability_events` (learner/parent/teacher summaries per decision) | implemented-production-wired | `adaptive-lesson-planner.ts:341-356`; read API `src/routes/adaptive.ts`; schema `adaptive.ts:277-298` |
| Approved-profile-revision-pinned planner inputs | implemented-production-wired | `lesson-shell.ts:649-685` (newest `reviewStatus='approved'` revision); pins persisted at 1131-1132 |
| Honest mastery evidence (independent/supported/barrier/prerequisite-gap) | implemented-production-wired | `adaptive-lesson-planner.ts:403-486`; called from complete at `lesson-shell.ts:2069-2082` |
| LLM lesson-script generation inside the resolved plan | implemented-flag-gated | `lesson-shell.ts:725-800` — `AIVO_LESSON_SCRIPT_MODE` (llm_required/llm_preferred/authored_only) |
| Learned ranker for next-skill selection | shadow-only (and unwired) | `src/services/shadow-ranker.ts` (RANKER_VERSION `shadow-ranker-heuristic/1.0.0`) — imported by NOTHING in `src` except its own test, so even the shadow computation does not run in production; no agreement/disagreement records accrue |
| Adaptive planning in the web-local (PGlite) lesson-shell fallback | **absent** | `apps/web/src/server/services/lesson-shell/store.ts` has zero references to the planner/sequencer/adaptive tables; the `dual()` client (`apps/web/src/lib/api/lesson-shell.ts` ~62-70) silently drops to this path when the BFF is unconfigured — that topology serves lessons without decision/plan/explainability persistence |
| Daily plan / today view / portfolio / plan_item model | **absent** | Repo-wide grep for `daily_plan|dailyPlan|plan_item|planItem|today-plan` matches nothing in `services/` or `packages/`; decisions are strictly per-lesson-session (`actionKind` default `lesson`, `adaptive.ts:322`) |
| Cross-subject / multi-item next-best-action | **absent** | `decideNextSkill` scoped to one subject/tutor per prepare (`skill-sequencer.ts:70-80`); no orchestrator ranks actions across subjects or composes a day |

### 4.2 recommendation-svc (profile-change recommendations, Main Brain monitor)

recommendation-svc recommends PROFILE CHANGES, not content or daily plans.

| Capability | Classification | Evidence |
|---|---|---|
| Profile-change candidates (surface/support/delivery-level/rebaseline/stretch) with human approval saga | implemented-production-wired | `src/services/recommendation-generator.ts:56+` (static CANDIDATES), `progression-candidates.ts:59-77` (CANDIDATE_POLICY_VERSION `candidate-policy-v2`), `apply-persistence.ts:422-615` (writes learner_profiles, new `learner_adaptive_profiles` revision at 520, brain_states, checkpoints); Drizzle store enforced in production (`server.ts` ~84-95) |
| Main Brain monitor (skill-window classification → findings → checkpoints → candidates) | implemented-production-wired | `src/services/main-brain-monitor.ts`; wired in `server.ts:186` (event-driven + fleet-safe cron) |
| Evidence pipeline learning-svc → recommendation-svc (transactional outbox) | implemented-flag-gated | `mastery-signal-emitter.ts:36-44` — `AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2` default ON |
| Tutor-agent proposals | implemented-production-wired | `src/routes/propose.ts` (type allowlist 40-44, dedupe, 14-day cooldown) |
| Confidence calibration against `adaptive_policy_outcomes` | designed-not-implemented | `candidate-scoring.ts` header names the decision→outcome pairs as a future calibration input — comment only, no reader |
| Content/lesson/subject/plan-of-activities recommendation | **absent** | The candidate vocabulary is profile/support changes only |

Policy identities are registered in the closed `POLICY_VERSION_REGISTRY`
(`packages/aivo-intelligence-contracts/src/policy-registry.ts:29-37`) with
boot-time assertion (`routes/candidates.ts:38`) and parity tests.

## 5. DB / adaptive schema (`packages/db`)

Single Drizzle workspace: ~130 schema files, ~608 `pgTable()`s, hand-written
journaled SQL migrations 0000..0238 (`drizzle/meta/_journal.json`, 239
entries) with generated down-migrations, drift/reversibility CI gates
(`scripts/check-schema-drift.ts`, `db:check:down`, `db:verify:reversibility`).
No `db:generate` script — new tables require schema TS + hand-written SQL +
journal entry + regenerated down file. RLS is opt-in per service via
`withTenantContext` (`src/tenant-context.ts`, migration 0106 + per-domain).

| Concept | Classification | Evidence |
|---|---|---|
| Adaptive core (7 tables: profiles, lesson plans, acknowledgements, mastery evidence, explainability, decisions, outcomes) | implemented-production-wired | `packages/db/src/schema/adaptive.ts:33-389`; version pins nullable-never-fabricated (AIVO-P1-11, `adaptive.ts:341`) |
| Mastery state + observation log | implemented-production-wired | `src/schema/learner-skill-mastery.ts:12-92` (owned by mastery-svc) |
| Interaction events (three forms) | implemented-production-wired | `mastery_observations` (learner-skill-mastery.ts:64), `lesson_interactions` (lesson-runs.ts:60-76), `adaptive_event_outbox` transactional outbox (main-brain.ts:138 + `src/adaptive-outbox.ts`) |
| Learner-level misconception attribution table | **absent** | Only curriculum-level: `curriculum_misconceptions` (curriculum.ts:175-188) + `curriculum_skill_misconceptions` (curriculum.ts:192-202); comment at curriculum.ts:171-173: "Nothing here asserts a learner holds a misconception — only what one looks like." No `learner_misconception*` table anywhere in `src/schema/` |
| Learner-level daily plan table | **absent** | Nearest: `learner_pacing_plans`/`learner_pacing_weeks` (pacing.ts:80,120 — week granularity), `adaptive_lesson_plans` (per session), `district_*_daily` (aggregates), `learner_plan_assignments` (billing) |
| Spaced-review / retention table with typed columns | schema-only (legacy blob) | `web_review_schedules` (web-domain.ts:275-283) is an opaque legacy-port `{id, learner_id, tenant_id, data jsonb}` blob with no due-date/interval/strength columns; `retention_policies`/`web_data_retention_policies` are data-governance, not learning retention |
| Capability registry table | **absent** | No such table; `delegated_admin_grants` uses the word "capability" but is admin RBAC |
| Postgres RLS tenant isolation | implemented-flag-gated | Policies in migrations (0050, 0071, 0074, 0081-0086, 0106) but enforced only for services using the `app_runtime` role + `withTenantContext`; table owners bypass (no FORCE) |
| Reversible migration tooling | implemented-production-wired | 239 down files in `drizzle/down/`; root scripts wire `db:check:down`/reversibility gates |

## 6. subject-brain-svc and misconceptions

subject-brain-svc is a stateless in-memory Fastify service (no DB dependency
at all): 14-subject brain registry (`src/services/index.ts:22-39`), static
skill graph (`src/services/skill-graph-store.ts`), and misconception
"detection" that is a hardcoded 6-entry regex-vs-topic table
(`src/services/misconception-store.ts:9-74`; math/science/ela only — the
other 11 subjects always return empty risks). `learnerId` and `brainContext`
are never consulted for misconceptions.

| Capability | Classification | Evidence |
|---|---|---|
| Topic → misconception-risk lookup in subject-brain-svc | implemented-production-wired (static) | `misconception-store.ts:9-74`; returned via `math-subject-brain.ts:69` etc. Static topic regex; no learner state; 3 of 14 subjects covered |
| Learner-specific misconception hypothesis state | **absent** | Grep `learner_misconception|learnerMisconception` repo-wide: zero matches. No per-learner misconception rows in any schema or service |
| Curriculum misconception vocabulary schema | schema-only | `packages/db/src/schema/curriculum.ts:174-202`; migration `drizzle/0211_curriculum_misconceptions.sql`; ZERO seed rows — bundled snapshot `services/curriculum-svc/src/curriculum_svc/data/skill_graphs.json` has no `misconceptions` key |
| Curriculum misconception serving API (`GET /api/curriculum/misconceptions`) | mock-test-only | Implemented and registered (`services/curriculum-svc/src/curriculum_svc/routes/lookup.py:311-362`, `catalogue.py:433-452`, `store.py:247-304`) but the only caller in the repo is `services/curriculum-svc/tests/test_misconceptions.py`; at runtime it serves an empty vocabulary |
| POST `/api/subject-brain/context` (skills, masteryGaps, misconceptionRisks, scaffolds, standards) | implemented-production-wired | `src/routes/subject-context.ts:6-22`; per-learner extends only as far as caller-supplied `brainContext.masteryLevels` |
| Callers (tutor-svc chat, learning-svc sessions) | implemented-flag-gated (and broken as wired) | Gated on `AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS` default-off (`tutor-svc/src/routes/chat.ts:94-136`, `learning-svc/src/routes/sessions.ts:338-384`). Even flag-on, neither caller sends `x-service-token` (chat.ts:114-118, sessions.ts:357-361) while the route's `requireServiceToken` preHandler 401s without it (`require-service-token.ts:29-32`) — calls fail and degrade to `undefined` |
| Item-level misconception evidence (math-recognizer / science-solver analyzers → tutor agent) | implemented-production-wired (dead-ends) | `services/tutor-svc/src/agent/tools.ts:97-236`, `homework.ts:119,748` — evidence reaches the LLM agent and homework summaries only; never written to any store, subject-brain-svc, or the curriculum vocabulary |
| Plan-level evidence enforcement (`subjectBrainEvidenceUsed`) | implemented-production-wired | `services/learning-svc/src/services/stageplan-validator.ts:196-218,245-248` |
| Sprint-5 item loop (selectNextItem/score/adapt, IRT-lite) | designed-not-implemented (at the service boundary) | Contracts `src/services/types.ts:93-161` + in-process brains, but no HTTP route exposes the item loop — only `context()` is served |

The two misconception systems are entirely disconnected: subject-brain-svc's
static ids (e.g. `perimeter_for_area`) share no ids, shape, or code with the
curriculum vocabulary (e.g. `mis.math.multiply-always-bigger`); nothing maps
between them and subject-brain-svc never queries curriculum-svc.

## 7. speech-eval-svc

One business route: POST `/api/speech-eval/evaluate`
(`src/routes/evaluate.ts:94-96`). Mode is selected per-request by
`SPEECH_EVAL_MODE`; anything other than `live` — including unset — is mock
(`evaluate.ts:89-92`), so **mock is the default**.

| Capability | Classification | Evidence |
|---|---|---|
| Mock (deterministic FNV-1a) scoring mode | implemented-flag-gated (dev/test only, triple-guarded) | Mock scorer `evaluate.ts:61-85` (`degraded:true`); guards: boot refusal in production (`src/index.ts:66-73`), in-route prod 503 (`evaluate.ts:214-223`), boot-env forbiddenValues (`src/boot-env.ts:20-23`) |
| Live ASR transcription (OpenAI Whisper / Azure Speech) | implemented-production-wired | Real HTTP providers, not stubs: `src/services/asr-provider.ts:74-79` (Whisper POST), `:121-133` (Azure STT); selection at `:186-218`; production helm pins `SPEECH_EVAL_MODE=live`, `ASR_PROVIDER=openai` (`infra/helm/aivo-service/values-production.yaml:248-249`). No live-HTTP integration tests exist |
| Live pronunciation/fluency scoring quality | implemented-production-wired (coarse heuristic) | `scoreAgainstTarget` (`evaluate.ts:264-295`): token-set membership — target word heard=95, missed=35; the code self-describes as "the engineering floor" with phoneme alignment deferred to an unbuilt separate service (`evaluate.ts:259-263`). No phoneme-level or acoustic scoring exists |
| Fail-closed 503 when ASR unavailable (no fabricated scores) | implemented-production-wired | `evaluate.ts:245-254`; NullProvider `asr-provider.ts:44-49`; tutor-svc honest pass-through (`tools.ts:289-293`) |
| Capability/mode discovery endpoint | **absent** | Health returns only status/service/timestamp (`src/routes/health.ts:14-19`); clients cannot query the active mode/provider |
| Audio retention/TTL policy | **absent** (as policy machinery) | Audio is transient in-memory only (`evaluate.ts:186-191,232`; 10MB cap `index.ts:32-37`) — never persisted, but no TTL machinery, no documented retention statement, no DPA note on forwarding to OpenAI/Azure |
| apps/web SLP speech scoring via this service | mock-test-only (mock runs in production) | The SLP articulation flow uses an in-process deterministic stand-in `scoreSpeech(priorTrials)=min(95, 70+trials*4)` at `apps/web/src/server/services/special-needs/service.ts:74-76`, ungated by NODE_ENV or any flag, and persists scores as slpTrials rows — the strongest live "mock score in production" surface, and it bypasses all speech-eval-svc guards |

Deployment caveat: no k8s base manifest for speech-eval-svc under
`infra/k8s/base/enterprise` (its prod config appears only in helm
values-production.yaml).

## 8. math-recognizer-svc

One business route: POST `/api/math-recognizer/recognize`
(`src/routes/recognize.ts:9-11`), service-token guarded.

| Capability | Classification | Evidence |
|---|---|---|
| Provider abstraction with pluggable live/ML provider | designed-not-implemented | Interface exists (`src/services/provider-interface.ts:39-41`), `buildApp` accepts injection (`src/server.ts:12-19`), but the ONLY implementation is `RuleBasedMathRecognizer`, wired unconditionally as default (`server.ts:19`). No env var, flag, or config selects any other provider; no ML/vision provider exists |
| Rule-based recognition (typed work, stroke counts, geometry misconceptions, numeric correctness) | implemented-production-wired | `src/services/rule-based-recognizer.ts:13-81`; deployed via `infra/k8s/base/enterprise/math-recognizer-svc.yaml`. Confidences are hardcoded constants (0.7/0.9 per step, overall 0.6/0.4 at :79) |
| Handwriting/ink shape recognition | **absent** | `stroke-feature-extractor.ts:21-50` computes counts/lengths/eraser-presence only; no symbol/shape recognition; no image input in `RecognizeInput` |
| Degraded/capability envelope | **absent** | `RecognizeOutput` (`provider-interface.ts:30-37`) has numeric confidence but no `degraded` flag, provider identity, or mode reporting; no capability endpoint |
| tutor-svc agent tools (`read_math_work`, `score_pronunciation`) | implemented-production-wired | `services/tutor-svc/src/agent/tools.ts:181-197, 244-306` with correct internal headers and honest 503 pass-through. Caveat: fallback URLs localhost:3030/3032 disagree with service defaults 3062/3080 |
| tutor-svc homework flow → math-recognizer | implemented-flag-gated (broken as wired) | `homework.ts:110-144` gated on `AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS`, but the fetch sends no `x-service-token` (:135-139) — every call 401s in every environment and is swallowed to `undefined` |
| learning-svc scratch-pad delegation | implemented-production-wired | `scratch-pad-recognizer.ts:40-93` (correct token, 2.5s timeout, privacy-minimized stroke counts, silent local fallback). Note env-name split: `MATH_RECOGNIZER_URL` vs tutor-svc's `MATH_RECOGNIZER_SVC_URL` |
| apps/web math recognition via this service | **absent** | `apps/web/src/server/brain/subjectBrain.ts:60` is a local port explicitly "NOT the math-recognizer service and must not claim to be"; no fetch from apps/web to either evidence service |

## 9. Web app frontend (`apps/web`, `apps/mobile`)

Next.js 15 App Router, React 19. Learner area production-wired under
`src/app/learner/(app)/` (requireRole gate, `layout.tsx:12-16`), home is
`LearnerHomeV2.tsx` (mission/homework/recs/journey from real lesson-run
state, no-fabrication lint gates). Data access: typed `lib/api` functions →
`viaService` → BFF proxy `/api/bff/[svc]/[...path]` (identity injection,
service JWT mint, 503 SERVICE_UNCONFIGURED); fixture fallback hard-disabled
in production builds (`transport.ts:16-21`).

| Capability | Classification | Evidence |
|---|---|---|
| Learner shell + home dashboard | implemented-production-wired | `src/app/learner/(app)/layout.tsx:12-16`; `src/components/learner/LearnerHomeV2.tsx` |
| Registry-driven navigation (Home/Learn/Homework/Rewards + rail) | implemented-production-wired | `packages/nav-registry/src/registry.ts:25-82`; parity audits enforce mobile/web/i18n consistency |
| "Today" learner surface / today-plan page | **absent** | No `today` route or nav id under `apps/web/src/app/learner` or the nav registry; home tab labelKey `learner.nav.home` = "Home". Closest concept: `resolveLearnerMission` in `src/components/home/contract.ts` |
| BFF proxy + typed `Result<T>` API layer | implemented-production-wired | `src/app/api/bff/[svc]/[...path]/route.ts:42-90`; `src/lib/contracts/types.ts:19-25`; `src/lib/api/useResult.ts` |
| Fixture/mock fallback for unwired services | implemented-flag-gated | `src/lib/api/wire/transport.ts:9-24` — `NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK`, impossible in production builds |
| Day-One adaptive state vocabulary (`@aivo/adaptive-states`: DataState, SourceEnvelope, MutationResult/OperationReceipt, chip tones, i18n keys) | implemented-production-wired (package) | `packages/adaptive-states/src/index.ts:22-140` (tested; view-models) |
| Adaptive-state rendering (StateChip/ReceiptToast) | implemented-production-wired (staff surfaces only) | `src/components/adaptive/StateChip.tsx`, `ReceiptToast.tsx` — consumed by brain/staff-iep/iep-canonical surfaces; NOT by any learner-facing surface (zero imports under `src/components/learner` or `src/app/learner`) |
| Source-state (stale/partial/unavailable) in the learner-facing client envelope | designed-not-implemented | `Result<T>` has only loading/error/success; `SourceEnvelope<T>` exists in the package but is not threaded through `viaService`/`useResult` |
| Surface-state kit + learner-ui (StateBanner, UnavailableCard) | implemented-production-wired | `src/components/states/index.ts` (+ state-coverage.test.ts); `packages/learner-ui` used by LearnerHomeV2.tsx:36 |
| i18n (next-intl, 10 locales, MT pipeline) | implemented-production-wired | `src/i18n/config.ts`; `messages/*.json`; scripts `i18n:mt`/`i18n:check`. UI-bundle localization only — generated lesson scripts remain English-only per the red-team review |
| Mobile learner home (Expo ~54, custom nav from same registry) | implemented-production-wired | `apps/mobile/src/screens/LearnerHome.tsx`; `src/nav.ts`; W1 parity test |
| Storybook | **absent** | No storybook config anywhere; in-app gallery at `src/app/design-system/page.tsx` + Playwright visual references in `/e2e` |

## 10. Capability / claims machinery

No single platform-wide capability registry exists — **absent**. Capability
truth is fragmented across four systems:

| System | Classification | Evidence |
|---|---|---|
| Core-plane docs ledgers (CURRENT_STATE_MATRIX + GAP_LEDGER) | implemented-production-wired (maintained docs, not runtime) | `docs/aivo-intelligence-engine/core/CURRENT_STATE_MATRIX.md` (audited base 11b3d513, 2026-08-10); `GAP_LEDGER.md` — nearly all A1-A9 rows closed@sha; standing open: GL-WS7-3 (copy-lint guard not on mobile/platform-admin, line 138), GL-A8-3 (per-student LoRA handoff, line 109), GL-A8-7 remainder "NO MODEL HAS BEEN TRAINED" (line 113) |
| Model-plane readiness matrix (runtime) | implemented-production-wired | `services/model-serving-svc/.../routes/readiness.py` — GET /readiness from real `model_deployment_bindings` rows, honest never-deployed nulls, 503 UnavailableStateEnvelope when unconfigured |
| Public-claims registry + release gate | implemented-production-wired | `packages/public-claims-registry/src/records.json` (27 records: 21 verified; 4 evidence_pending — disaster-recovery, rpo-rto, waf-ddos, app-availability; 2 withdrawn — efficacy-metrics, testimonials); enforced by `scripts/check-public-claims.mjs` inside the blocking `release-gate` CI job (`.github/workflows/ci.yml:334,351,880`; 48 zero-tolerance gates, evidence in `.sweep/`) |
| Deployable-component registry | implemented-production-wired | `ci/components.json` — drives build/deploy/smoke. model-serving-svc is now a component in it (python-service, Helm deploy path); the deploy path exists but no model is served end-to-end |
| Platform-wide runtime capability registry | **absent** | No such service/package; per-envelope `capabilityId` strings (`aivo-intelligence-contracts/src/envelopes.ts:59`) and tutor capability packs are scoped shapes, not a registry |

status-page-svc is a conventional operational status page
(`services/status-page-svc/src/index.ts`) and plays no role in capability
certification.

## 11. Model plane

Verdict recorded in `docs/aivo-model-program/FINAL_REPORT.md`: CONDITIONAL GO
(line 18) — every pipeline phase is landed, tested, and blocking in CI, but:

| Capability | Classification | Evidence |
|---|---|---|
| Production AIVO model (any trained artifact serving traffic) | **absent** | `docs/aivo-model-program/GAP_LEDGER.md:11` (MTO-1 open: "No production AIVO model exists"); `FINAL_REPORT.md:33-38`; core `GAP_LEDGER.md:113` |
| Deployment bindings + signed training receipts (real rows) | schema-only | Machinery real (migrations 0201, 0215; receipt gate `routes/deployments.py:97-128` fail-closed per ADR 0018) but zero real bindings/receipts outside the E2E test DB (`FINAL_REPORT.md:34` — "pipeline proof") |
| Model gateway + registry (model-serving-svc) | implemented-production-wired (deployable, not serving) | `contracts.py:23-52` (fixed 10-member AIVO_MODEL_FAMILY — no `aivo-general` alias exists anywhere; enforced stage ladder offline→shadow→staging→canary→production); invoke serves only active canary/production bindings, otherwise UnavailableStateEnvelope, no mock inference. Now a component in `ci/components.json` (python-service, Helm deploy path); the deploy path exists but zero canary/production bindings, so no model is served |
| Training-eligible curriculum data | **absent** (blocked-external) | MTO-16: every sync source ships `modelTrainingUseAllowed=false` |
| GPU/training infrastructure | **absent** (blocked-external) | MTO-18: no GPU infra in IaC |
| Self-hosted-first routing in ai-svc | implemented-flag-gated | GL-A8-2 closed: `AIVO_SELF_HOSTED_MODELS` allowlist + `AIVO_SELF_HOSTED_DEFAULT_MODEL=aivo-educore`; unset = byte-identical hosted behavior; hosted fallback remains in every environment (`FINAL_REPORT.md:44-46`) |
| Learned policy ranker | shadow-only | GL-A7-5: serves nothing; promotion caps at `promote_to_canary`; needs accumulated real `adaptive_policy_outcomes` volume; see also §4.1 (module not even imported in learning-svc src) |

---

## Cross-cutting defects worth naming (found during audit, not softened)

1. **Subject-brain caller auth is broken end to end**: tutor-svc and
   learning-svc omit `x-service-token` on `/api/subject-brain/context`, so the
   flag-gated integration 401s silently even when enabled (§6).
2. **tutor-svc homework → math-recognizer cannot authenticate** (same missing
   header, `homework.ts:135-139`) — the flag-gated path no-ops (§8).
3. **apps/web SLP flow serves ungated deterministic mock speech scores in all
   environments including production and persists them** (§7) — it bypasses
   every speech-eval-svc fail-closed guard.
4. **mastery-svc has no tenant/learner authorization on reads** — any
   authenticated caller reads any learner's mastery (§3).
5. **The web-local lesson fallback bypasses the adaptive planner entirely** —
   no decisions, plans, explainability, or policy outcomes in the
   self-contained topology (§4.1).
6. **Shadow ranker is dead code** — imported only by its test; the promotion
   evidence it is chartered to earn does not accrue (§4.1).
