# Gap Ledger — Day-One Adaptive Intelligence (Workstream 0)

- **Ledger date:** 2026-08-27
- **Audited base:** `AUDITED_BASE_SHA=195371d9e8e6baf42db1f0d94833ba5e7b6f5dc5`
  (origin/main == branch `claude/handoff-implementation-a6d7oi` at audit time)
- **Sources:** red-team review §4 (capability rows 1–12) and §5.2 (service
  ownership); current verified conditions from `CURRENT_STATE_AUDIT.md` in
  this directory (file:line evidence lives there).

**Status vocabulary:** `ABSENT` (nothing exists) | `PARTIAL` (real pieces
exist, the capability as promised does not) | `EXISTS-UNWIRED` (built and
tested, not serving) | `EXISTS-WIRED` (built and serving).

**Ownership rule (red-team §5.2):** every row names the existing owner to
EXTEND. Creating a duplicate engine, store, or second canonical writer for
any row is a Workstream-0 violation.

## Ledger

| # | Day-One capability (§4) | Current verified condition (audit) | Owner to extend (§5.2) | Do not create | Priority | Status |
|---:|---|---|---|---|---|---|
| 1 | Cross-tutor "Today Plan" | No daily-plan/today/portfolio/plan_item concept anywhere: zero tables in `packages/db/src/schema`, zero routes, zero services, zero client surface (repo-wide grep). Decisions are strictly per-lesson-session within one subject/tutor (`adaptive_next_action_decisions.actionKind` default `lesson`); no cross-subject orchestrator; no learner "Today" route or nav destination. | `recommendation-svc` policy domain, served through `learning-svc`, composing the existing `planAdaptiveLesson`/`decideNextSkill` + A7 decision records | A second recommendation engine in a frontend | P0 | ABSENT |
| 2 | Forgetting-aware retention engine | Zero retention/forgetting/decay/stability/review-scheduling logic in mastery-svc (grep across all `.py`: zero hits); BKT has no forget parameter; `p_mastery` never decays; next-skill is `argmin(p_mastery)` only. No `pRetention`/`retentionStatus`/`nextReviewAt` in any contract or schema. `web_review_schedules` is an opaque legacy jsonb blob with no due-date/interval columns. Only usable substrate: `last_evidence_at` staleness anchor + full `mastery_observations` history. | `mastery-svc` (extend BKT state, do not replace) + observed-state contracts in `@aivo/aivo-intelligence-contracts` | Separate memory microservice unless current boundaries make it unavoidable | P0 | ABSENT |
| 3 | Learner-specific misconception loop | Learner hypothesis store ABSENT (no `learner_misconception*` table, zero repo matches). What exists: curriculum vocabulary schema-only and unseeded (0 rows shipped; serving API mock-test-only); subject-brain "detection" is a static 6-entry topic-regex table covering 3 of 14 subjects, learner-blind; item-level analyzer evidence (math-recognizer/science-solver → tutor agent) is produced but never persisted anywhere; the two misconception systems share no ids or code; subject-brain callers 401 on a missing service token even when flag-enabled. | `subject-brain-svc`, with evidence stored in the canonical adaptive schema (`packages/db/src/schema/adaptive.ts` family); detector inputs from `math-recognizer-svc`, `speech-eval-svc`, `mastery-svc`; vocabulary ids from `curriculum_misconceptions` | Static prompt-only diagnosis | P0 | PARTIAL |
| 4 | Production oral-reading and speech evidence | Better than the red-team text in one respect, worse in another. Live mode is NOT a 503 stub: real Whisper/Azure providers exist and production helm pins live+openai. But mock is the default whenever `SPEECH_EVAL_MODE` is unset; live scoring is a coarse token-set heuristic (word heard=95/missed=35, self-described "engineering floor" — no phoneme/acoustic scoring); no capability/mode discovery endpoint; no live-HTTP provider tests; and the apps/web SLP flow serves ungated in-process mock scores in production, bypassing all guards. | `speech-eval-svc` (AsrProvider seam + `scoreAgainstTarget` replacement point) | Direct app-to-ASR provider calls | P0 | PARTIAL |
| 5 | Production handwritten and worked-step understanding | Provider interface and injection seam exist, but the ONLY implementation is the rule-based recognizer, wired unconditionally with hardcoded confidences; no ML/vision provider, no selection mechanism, no image input, no shape recognition (stroke counts/lengths only); output envelope has no degraded flag or provider identity; tutor-svc homework path 401s (missing service token). | `math-recognizer-svc` (MathRecognizerProvider seam) plus symbolic/equivalence verification | LLM-only correctness decisions | P0 | PARTIAL |
| 6 | Curriculum-grounded generation with proof | Generation gates (safety/PII/schema/provenance) are real, and `stageplan-validator` enforces `subjectBrainEvidenceUsed` when context was fetched — but the subject-brain context feed is flag-gated default-off AND broken (401), the curriculum misconception vocabulary is empty, LLM lesson-script generation is flag-gated, and no deterministic standard/factuality gate over a full published curriculum context was verified. | `curriculum-svc` retrieval + `learning-svc` plan assembly + `ai-svc` validators | Vector store with no curriculum/version authority | P0 | PARTIAL |
| 7 | Qualified open-weight production worker plane | Machinery is landed, tested, blocking in CI: gateway, fixed model family, stage ladder, fail-closed receipt gate, readiness matrix, self-hosted-first routing (flag-gated), shadow-only ranker. But NO trained model exists (MTO-1), no real binding/receipt outside the E2E test DB, no training-eligible curriculum source (MTO-16), no GPU infra (MTO-18); model-serving-svc is now a component in `ci/components.json` (python-service, Helm deploy path), but it has no trained model and no real binding/receipt outside the E2E test DB. Hosted fallback remains in every environment. | `model-serving-svc` + `ai-svc`, vLLM runtime, Model Operations | Hard-coded model names in tutors/apps | P0 | EXISTS-UNWIRED |
| 8 | Instructional multilingualism | UI-bundle i18n is production-wired (next-intl, 10 locales, MT pipeline, language-preference authority migration 0238). Instruction is not: generated lesson scripts are English-only (route passes `locale:"en"` per red-team review), and live multilingual speech evaluation is absent. | Existing profile/account/i18n contracts plus lesson/assessment extensions (language-context contract across profile, lesson, model, speech, content, assessment) | A single global `locale` string pretending to cover instruction and assessment | P0 if multilingual launch is claimed; otherwise P1 | PARTIAL |
| 9 | Learner agency and interest-aware personalization | Profile schema (jsonb sub-profiles on `learner_adaptive_profiles`) can hold strengths/interests/motivation, but verified planner inputs are curriculum, access plan, mastery, accommodations, scaffolds, recency only — no interest/choice input reaches `planAdaptiveLesson` or the sequencer; no bounded-choice surface exists for learners. | Governed profile projection + portfolio/content policies (planner inputs in `learning-svc`, profile plane in `recommendation-svc`) | A parallel ungoverned interest store | P1 | PARTIAL |
| 10 | Support-efficacy engine | Evidence capture is real and wired: supports, prompt levels, independent-vs-supported outcomes, access barriers persist in `adaptive_mastery_evidence` and `learner_skill_mastery` (barrier never moves the posterior). No engine estimates which optional support improves independent learning for this learner/context; confidence calibration against `adaptive_policy_outcomes` is a code comment, not code. | `mastery-svc`/`recommendation-svc` outcome analysis with teacher review | Anything that withdraws required access based on efficacy stats | P1/P2 | PARTIAL |
| 11 | Teacher and care-team intervention operating system | Dashboards, reports, IEP, care-team evidence, assignments, and Main Brain findings (`main_brain_findings` + checkpoints) exist as inputs — but no unified closed-loop queue prioritizes retention risk, recurring misconceptions, barriers, support dependence, and conflicts with one-click approve/override. The recommendation approval saga is the only existing approve/override loop and covers profile changes only. | Projections in `reports-svc`/`family-svc`; actions through existing services (recommendation approval saga pattern) | Client-side joins over sensitive raw evidence | P1 | ABSENT |
| 12 | Day-one capability truth layer | Four real but fragmented systems: docs ledgers (core matrix/gap ledger), model-serving `/readiness` (model plane only), public-claims registry + 48-gate blocking release-gate CI job, `ci/components.json` deployables. No platform-wide runtime capability registry; no admin capability matrix; speech still defaults to mock when unset; per-response `degraded` flags are inconsistent (absent entirely on math-recognizer); no capability/mode discovery endpoints. | Release certification (`scripts/run-all-audits.mjs` GATES), admin capability matrix, CI, runtime health; contract seam `CapabilityReadiness`/`UnavailableStateEnvelope` in `@aivo/aivo-intelligence-contracts` | A second claims/ledger mechanism competing with public-claims or `.sweep` evidence | P0 | PARTIAL |

## Closed in this branch (2026-08-27)

Branch `claude/handoff-implementation-a6d7oi` addresses the following items.
Scope statement, stated precisely: each is the **web-local
self-contained-topology seam, not the platform service**. They follow the
established lesson-shell pattern — a REAL local store in the web app's own
Postgres schema, never a fixture — and remain the honest fallback seam when
the platform services later own these planes.

| Item | What landed | Seam, not platform |
|---|---|---|
| (a) `@aivo/adaptive-states` | Shared state vocabulary (DataState, WorkflowState, LearnerSkillState, `SourceEnvelope<T>`, `MutationResult`/`OperationReceipt`, chip tones, i18n key resolvers) + plan/review view models package (`packages/adaptive-states/src/index.ts`, `view-models.ts`) | Vocabulary package consumed by web; not a platform contract in `@aivo/aivo-intelligence-contracts` |
| (b) Web-local Today Plan composer | Deterministic composer + `/api/learn/plan/today` + start/choose mutation routes with operation receipts (apps/web); one plan per (tenant, learner, plan_date), append-only plan-event ledger with client-op idempotency (`apps/web/src/server/db/schema/adaptive_plan.ts`: `web_adaptive_daily_plans`, `web_adaptive_plan_events`; client `apps/web/src/lib/api/adaptive-plan.ts`) | NOT the recommendation-svc/learning-svc platform Today Plan of ledger row 1 |
| (c) Web-local retention checks | `web_retention_checks` reusing REAL scored mcq check steps from completed lessons (correctness key server-side only), deterministic review scheduler + server-side scoring at `/api/learn/retention/checks/*`; learner-safe outcome vocabulary, never pass/fail | NOT the mastery-svc retention engine of ledger row 2 — no `pRetention`, no forgetting model, no `LearnerSkillMemoryState` |
| (d) Learner Today surface | Today surface + why-this drawer + review flow UI integrated with the existing LearnerHomeV2 home, behind a plan-live gate with honest fallback to the current home (`apps/web/src/components/adaptive/`, adaptive-states StateChip/ReceiptToast now reach a learner surface) | UI over the web-local seam only; renders `unavailable`/`degraded` honestly when the seam is absent |

**Everything else in the ledger above is OPEN.** Explicitly OPEN and NOT
claimed by this branch:

- mastery-svc retention state (`LearnerSkillMemoryState`: `pRetention`,
  `memoryStabilityDays`, `retentionStatus`, `nextReviewAt`) — row 2 platform
  engine;
- `LearnerInteractionEventV2` platform contract in
  `@aivo/aivo-intelligence-contracts` / `@aivo/events` — Workstream 1;
- misconception hypothesis lifecycle (learner-level store, evidence,
  confidence, refutation, remediation, delayed verification) — row 3;
- production speech and math providers (phoneme-level scoring, ML/vision
  math recognition) — rows 4–5;
- curriculum grounding with deterministic standard/factuality proof — row 6;
- open-weight worker plane qualification (trained model, real receipts,
  deploy path, GPU infra) — row 7;
- multilingual instruction and assessment — row 8;
- learner agency in the platform planner (row 9), support-efficacy engine
  (row 10), care-team action queue (row 11), and the platform capability
  registry / capability truth layer (row 12).

The platform-level rows 1 and 2 remain OPEN as well: the web-local seam in
this branch satisfies the self-contained topology only and must be treated as
the fallback the platform services eventually stand behind, exactly as the
web-local lesson-shell store relates to learning-svc.

## Closed in this branch — second wave (2026-08-27, platform level)

Eleven parallel implementation tracks closed the ENGINEERING of every
remaining row. Externally-gated evidence (trained models, GPU infra,
per-language speech evaluation corpora, retention calibration, psychometric
locale equivalence, human sign-offs) cannot be produced from a code branch —
those rows are built, wired, tested and render their HOLD truthfully.

| Row | What landed | Still HOLD (external evidence) |
|---|---|---|
| WS1 contracts | `@aivo/aivo-intelligence-contracts` V1.4.0 (additive): `LearnerInteractionEventV2` (raw keystrokes/deleted text/exact-ms timing structurally unrepresentable), `LearnerSkillMemoryState`, `LearnerMisconceptionHypothesis` + remediation recipe, `LanguageContext`, `GroundingReceipt`; strict zod + refinements, byte-stable fixtures, 45 regenerated schema artifacts, 6 new event names. Contracts 194/194, events 29/29. | — |
| 2 (retention) | mastery-svc retention engine: `learner_skill_memory` (packages/db migration 0240 + down + Drizzle twin), deterministic scheduler `mastery-retention-v1` (delayed independent retrieval only → retained; supported ≠ independent; barriers identity; insufficient-evidence honest nulls), probe/review-due/memory APIs, live contract parity. pytest 130 passed. | Curve calibration (temporal-holdout Brier/ECE) — `calibrationVersion` null by design |
| 3 (misconceptions) | `learner_misconception_hypotheses` (+evidence, +event audit; migration 0239 + down), pure lifecycle engine (considered-from-topic-match only; 2 independent evidence or closed high-specificity detector allowlist for confirmation; contradiction refutes; barriers structurally rejected; delayed verification for resolved; recurrence), detector ingestion + reads, math topic path now writes learner-specific `considered` rows; auth root-cause fixed + BOTH no-header callers (tutor-svc chat, learning-svc sessions) now send platform service identity. subject-brain 115/115; tutor-svc 631/631. | Detector precision/recall review; vocabulary seeding beyond the 3 real math ids (curriculum-svc plane) |
| 4 (speech) | Mock structurally impossible in production (boot + per-request; unset never resolves to mock), capability/mode endpoint (self-describes token-set scoring as degraded-grade, never phoneme-level), provider-native ASR confidence gating not-enough-evidence, envelope provenance; web SLP fabricated-score path DELETED with honest gating. speech-eval 30/30. | Forced-alignment/phoneme provider + per-language/device/noise evaluation; audio-capture UI |
| 5 (math) | Deterministic verification authority (exact rational arithmetic, polynomial/equation equivalence, units, first-divergence) as the only correctness source; honest confidences + needs-confirmation guard; provider registry (unbound fails closed); capability endpoint reports mlVision unavailable. math-recognizer 85/85. | Evaluated ML/vision handwriting provider |
| 6 (grounding) | Deterministic gates on EVERY serve (exact-target, answer-key structure + real arithmetic comparison, source-integrity digest match; readability soft) — hard-gate failure blocks serve, typed + uncached; GroundingReceipt persisted with real pins/verdicts. learning-svc 325/325 vs real Postgres. | Chunk-level curriculum retrieval (source-integrity honestly not-run until bound); NLP factuality-vs-source |
| 7 (model plane) | `approved_stock` identity + full lifecycle validation (never AIVO-trained, certified task classes, forbidden training receipt), canonical capability-registry endpoint (bindings-derived; all rows honestly unavailable today), runtime digest guard (mismatch → degraded + 503), deploy-path entry + Dockerfile ml/ fix, root health routes. model-serving 102 passed vs real Postgres. | Trained/qualified model, GPU infra, one verified image build (components entry stays required:false until then) |
| 8 (multilingual) | LanguageContext resolution over the real language-preference tables replaces every hard-coded locale:"en" in the lesson-shell generation route; explicit logged+persisted fallback; truthful per-locale instructional capability matrix + endpoint (en certified; others interface-only/unsupported). | Certified non-English instructional content, per-locale assessment equivalence |
| 9/11 (agency, teacher OS) | Teacher vertical: class overview strip, evidence-linked intervention queue, activity≠mastery≠memory report with explicit Unknown; REAL durable dismiss receipts (reopen on new evidence), approve honest-unavailable pending the platform action ledger; nav-registered. Learner bounded choice already live (wave 1). 16/16 tests. | Platform action ledger for approve/assign execution |
| 10 (support efficacy) | Descriptive signals live across surfaces (restored→almost upgrades, supports-that-helped in parent digest). | The estimation engine itself remains OPEN (correctly) — sparse-evidence guards and stop rules are prerequisites for any learned policy |
| 12 (capability truth) | Model-plane registry endpoint + Platform Admin Capability Matrix (never-green-by-default enforced by construction: unknown → not-run, live-without-evidence downgraded), State Gallery with the red internal-only mock tile, honest cross-plane unavailable for unexported telemetry; speech/math capability endpoints. platform-admin 300/300. | Row 12 stays PARTIAL: cross-service aggregation beyond the model plane + web-local telemetry export (backend dep 9) |
| Surfaces | Parent (this-week overview, plan-changes timeline, web digest with explicit missing-data sections), care-team (scoped real overview; contribute-evidence honest-unavailable — adult evidence never writes mastery), mobile parity (Today + review sharing the exact web contracts; Jest 245/245). | Email digest delivery; durable care-evidence store; Maestro device runs |
