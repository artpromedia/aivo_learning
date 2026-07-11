# ADR 0003 — Bounded agents for structured adaptive lessons: wire and bound, do not rebuild

**Status:** Proposed — Gate 3 artifact of the Structured Adaptive Lessons plan; awaiting pre-code gate sign-off
**Context tags:** agent boundaries (plan Gate 3), lesson runtime, ai-svc, tutor-svc, learning-svc
**Relates to:** [ADR 0001](./0001-learners-as-federated-units.md) (authorization model),
[`docs/structured-adaptive-lessons/plan.md`](../structured-adaptive-lessons/plan.md) (Gate 3, Milestone M3),
[`docs/adaptive-learning/README.md`](../adaptive-learning/README.md) and
[`docs/adaptive-learning/adaptive-learning-audit.md`](../adaptive-learning/adaptive-learning-audit.md)
(Adaptive-Learning Correction Initiative — this ADR builds on those artifacts and does not restate or supersede them),
and the Gate 2 companion artifact `docs/structured-adaptive-lessons/02-canonical-data-model.md`
(binding envelope; produced in the same pre-code package).

Every `path:line` citation below was verified by direct code inspection at the working tree on
2026-07-10, following the audit's method: no capability is credited on the strength of prompt
text, docs, or type definitions alone.

## Question

Plan Gate 3 requires: *"Choose bounded agents and tools; keep navigation, persistence, policy,
authorization, and safety deterministic. ADRs show inputs/outputs, allowed tools, timeouts,
fallback, and human override."* Milestone M3 then says *"Add planner/instruction/assessment/coach
services."* The open question this ADR answers:

> Do we build four new agent services, or do the plan's four bounded agents already exist in
> this repository under other names — and if so, what exactly is missing before they can be
> wired to the lesson runtime?

## Answer

**They largely exist, in scattered form, and the decision is to WIRE AND BOUND them — not
rebuild.** The repo already contains a deterministic planner that runs on every lesson-mode
prepare, a flag-gated bounded generation path with a triple validation gate, a fully
deterministic assessment layer (server scoring, BKT, typed non-LLM analyzers), and a complete
bounded tutor agent (closed action vocabulary, policy narrowing, structural guards, degradation
ladder, decision traces) that **no live surface currently calls**. What is missing is not
services; it is (a) wiring the dark Coach into the lesson shell, (b) typed-object contracts on
the one free-text instruction path, (c) a per-learner misconception model, (d) a per-request
LLM timeout, and (e) the binding envelope on every agent response.

| Plan agent | Repo reality | Status |
|---|---|---|
| Planner | `planAdaptiveLesson` (learning-svc) + selector/composer (`@aivo/lesson-shell`) + flag-gated generation (`lesson-script-generator.ts`) | **EXISTS** (deterministic core) / **PARTIAL** (generation is per-cell, not per-run; no lesson-graph proposal) |
| Instruction | ai-svc `/api/ai/generate` + quality gates | **PARTIAL** (free-text output violates typed-objects rule; the LESSON_SHELL generation path is already typed end-to-end) |
| Assessment | `score.ts` + mastery-svc BKT + math-recognizer-svc / science-solver-svc typed analyzers | **EXISTS** (deterministic, no LLM) / misconception classification **PROPOSED** (only a 6-entry static catalog exists) |
| Coach | Wave E tutor agent (ai-svc `agent/` + tutor-svc orchestrator) | **EXISTS but DARK** — zero live consumers; flag `tutorAgenticMode` default OFF |

## Decision

1. **Adopt the four existing implementations as the plan's four agents.** No greenfield
   Planner/Instruction/Assessment/Coach services are built. M3 becomes a wiring-and-contracts
   milestone, not a service-construction milestone.
2. **The Coach is the Wave E tutor agent**, wired to the lesson-shell runtime (the shell's
   `chat_message` events and step outcomes become its observations). It is not rebuilt, and the
   beat-runner surface is not the wiring target.
3. **The Planner stays deterministic.** The plan's "Planner proposes a lesson graph" is
   deliberately NOT adopted as a generative capability in the first slice; see §Planner for the
   divergence record.
4. **Assessment stays deterministic-first.** LLM-assisted scoring, if ever added, enters only as
   additive typed proposals behind the same validation discipline; it never replaces
   `score.ts` / BKT as the system of record.
5. **Five conditions attach to this ADR** (§Conditions). The Coach is not wired to any live
   surface until C1 (per-request LLM timeout) lands; the remaining conditions gate M3 exit.

---

## The four agents

### 1. Planner — EXISTS (deterministic core), PARTIAL against the plan's wording

**What exists (verified):**

- `planAdaptiveLesson` (`services/learning-svc/src/services/adaptive-lesson-planner.ts:85`,
  version constant `adaptive-planner/1` at `:37`) — the single deterministic assembly point:
  curriculum target × access plan × prerequisite bridge × scaffold rung, with persisted
  explainability. Header comment `:15-16`: *"The planner is deterministic; the LLM only writes
  the words inside the plan the policy layer resolved."*
- It runs on **every** lesson-mode prepare (`services/learning-svc/src/routes/lesson-shell.ts:552-583`)
  and the call is pinned by the CI no-bypass gate (`scripts/check-adaptive-no-bypass.mjs`,
  in the repo's `scripts/` directory; the route comment at `lesson-shell.ts:554-555` records the pin).
- Deterministic template selection and composition: `SELECTOR_MODEL = lesson-selector/1`
  (`packages/lesson-shell/src/select.ts:17`) and `COMPOSER_MODEL = lesson-composer/1`
  (`packages/lesson-shell/src/compose.ts:21`). The composer already declares the future agent
  seam: *"a model-backed composer can replace it behind the same input/output contract + schema
  validation"* (`compose.ts:15-16`).
- Bounded generation: `resolveLeveledTemplate`
  (`services/learning-svc/src/services/lesson-script-generator.ts:111-192`) behind
  `AIVO_FEATURE_GENERATED_LESSONS` (`packages/feature-flags/src/enterprise-flags.ts:42`,
  runtime default `false` at `:140`). Three independent gates before a learner sees generated
  content (`lesson-script-generator.ts:10-18`): ai-svc quality gates, strict `lessonSchema`
  validation (discard, never patch, `:87-104`), and the human-retirable cache-row `status`
  (`packages/db/src/schema/lesson-shell.ts:47-48,65`).

**Inputs/outputs (typed):** `PlanAdaptiveLessonInput` → `PlannedAdaptiveLesson`
(`adaptive-lesson-planner.ts:45-77`); plan persisted with `plannerVersion`, `targetStandard`,
`accessPlan`, `prerequisiteBridge` (`packages/db/src/schema/adaptive.ts:61-90`); explanations
persisted with audience-specific summaries (`adaptive.ts:135-156`).

**Allowed tools:** none for the deterministic core (pure function over route-fetched inputs).
The generation arm makes exactly one outbound call, to ai-svc `/api/ai/generate` via
`generateLessonContent` (`lesson-script-generator.ts:30,134-144`).

**Timeouts:** deterministic core — not applicable (synchronous pure code). Generation arm —
**inherits the verified gateway gap** (§Conditions C1): the `litellm.acompletion` call in
`services/ai-svc/src/ai_svc/services/llm_gateway.py:174-186` carries no `timeout` kwarg.

**Fallback (deterministic, verified end-to-end):** every generation failure path returns `null`
and the authored template serves under the same plan — flag off (`:117`), cached-row schema
failure (`:125-131`), quality-gate failure (`:146-152`), invalid JSON (`:154-163`), schema
failure (`:165-172`), thrown error (`:185-191`) — with the canonical
`fallback_lesson_used` log event at `lesson-shell.ts:624-632`. A plan always exists for a placed
learner (`adaptive-lesson-planner.ts:79-84`).

**Human override:** EXISTS in two forms — the `generated_lesson_scripts.status` retire lever
(DB update, no deploy; `packages/db/src/schema/lesson-shell.ts:47-48`) and the target-grade
override, which only humans hold (`authorizedModifiedTarget` carrying
`authorizedBy: "iep" | "teacher" | "parent"`,
`packages/pedagogy/src/adaptive/curriculum-target.ts:50-54`). **PROPOSED:** a reviewer UI over
`generated_lesson_scripts` — today retirement is a raw DB status update by design
(`lesson-script-generator.ts:17-18`).

**Divergence from the plan, recorded honestly:** the plan's Planner *"proposes a lesson graph"*
per run. Today's planner is deterministic policy, and generation is cached **per
(tutor, skill, gradeTarget, deliveryLevel) cell, not per run** — the LLM cost is paid once per
cell (`lesson-script-generator.ts:22-24`; cache keyed exactly on those four columns at
`:198-228`), and generation happens before the run exists. A per-run generative planner tier is
**PROPOSED and deferred**: the `plan` model tier already exists in the wire contract
(`model_tier` pattern `^(decision|teach|plan)$`,
`services/ai-svc/src/ai_svc/agent/loop.py:71`) but the only live caller pins
`model_tier: "decision"` (`services/tutor-svc/src/agent/orchestrator.ts:715`). Signing this ADR
accepts the deterministic planner as the Planner for the vertical slice.

### 2. Instruction — PARTIAL

**What exists (verified):**

- ai-svc `POST /api/ai/generate` (`services/ai-svc/src/ai_svc/routes/generate.py:127-244`) with
  a real measured quality gate: `run_quality_gate`
  (`services/ai-svc/src/ai_svc/services/quality_gate.py:127`), Flesch-Kincaid readability
  against the **delivery level** with one targeted corrective regeneration — safety/PII failures
  never retry (`generate.py:142-197`), and LESSON_SHELL-specific checks (choices-array scan at
  `quality_gate.py:433`, access-plan `choiceCount` enforcement at `:550`).
- A fully typed instruction path already exists for lesson content: LESSON_SHELL generation →
  JSON extraction → `lessonSchema` strict validation → discard on failure
  (`lesson-script-generator.ts:154-172`). This path already satisfies the plan's Instruction
  contract.

**The violation:** the `/generate` response is free text —
`ContentResponse.content: str` (`generate.py:88-96`). The plan's rule is *"Agents return typed
objects, never UI markup."* Mitigations exist (quality gate on every response; the lesson-shell
consumer schema-validates and discards), but chat and prose-beat consumers receive raw markdown-ish
text. **Decision:** for structured adaptive lessons, Instruction output is valid only as typed
step/lesson objects validated against `lessonSchema`
(`packages/lesson-shell/src/types.ts:76-167`) or the Gate 2 canonical Step schema; the free-text
shape is a recorded violation to be retired from lesson-content paths (Condition C2 covers the
envelope; the typed-output migration is M3 scope).

**Inputs/outputs:** `ContentRequest` → `ContentResponse` (`generate.py:88-96`) today;
target state is request + binding envelope → schema-valid lesson/step objects.

**Allowed tools:** none (single-shot prompt). Retrieval grounding is **PROPOSED** (plan M3);
no retrieval exists on this path today.

**Timeouts:** none — same gateway gap (C1).

**Fallback:** the authored template (Planner §fallback covers the lesson path); for gated chat,
a deterministic locale-keyed safe line replaces the reply on safety/PII failure — the
`TutorChatResponse` contract documents replace-not-retry (`generate.py:118-124`).

**Human override:** the `generated_lesson_scripts.status` retire lever (above). **PROPOSED:**
educator review queue for generated instructional content — no reviewer UI exists.

### 3. Assessment — EXISTS (deterministic, no LLM); misconception classification PROPOSED

**What exists (verified):**

- Server-side scoring with the hint ladder: pure functions, scored kinds mcq/guided/order/
  speak/exit, full/half/quarter credit, wrong #2 → "solve together" support mode
  (`packages/lesson-shell/src/score.ts:1-53`). The `support` result is a distinct outcome
  (`score.ts:42`) — support is measurable, not inferred.
- Mastery model of record: BKT per (learner, skill) in mastery-svc — pure, inspectable, *"the
  model decides the level; the LLM decides the words"*
  (`services/mastery-svc/src/mastery_svc/services/bkt.py:1-18`), persisted to
  `learner_skill_mastery` with `pMastery`/`theta`/`lastTrend`/`modelVersion`
  (`packages/db/src/schema/learner-skill-mastery.ts:12-39`). Flag-gated on
  `AIVO_MASTERY_MODEL_ENABLED`
  (`services/learning-svc/src/services/mastery-signal-emitter.ts:21`), default OFF per the
  audit (`docs/adaptive-learning/adaptive-learning-audit.md` §Executive summary).
- Six honest mastery outcomes: `classifyMasteryOutcome`
  (`services/learning-svc/src/services/adaptive-lesson-planner.ts:276`) producing the 6-member
  union `MasteryEvidenceOutcome` (`packages/pedagogy/src/adaptive/types.ts:187-193`), persisted
  with `supportLevel` and `confidence` to `adaptive_mastery_evidence`
  (`packages/db/src/schema/adaptive.ts:98-128`).
- Typed structured analyses **without an LLM**: math-recognizer-svc returns `RecognizeOutput`
  with `recognizedSteps` and typed `misconceptions`
  (`services/math-recognizer-svc/src/services/provider-interface.ts:30-37`); science-solver-svc
  returns `ScienceAnalysisOutput` with `misconceptionCandidates` and `missingElements`
  (`services/science-solver-svc/src/services/science-reasoning-analyzer.ts:21-28`). These are
  exactly the shape the plan's Assessment agent must return.

**The missing piece:** the plan's Interpret stage requires *"classify misconception"*. The only
misconception store in the repo is a hardcoded in-memory array of six regex-matched topic rules
(`services/subject-brain-svc/src/services/misconception-store.ts:9-64`) — no per-learner
persistence, no link from a misconception to (learner, skill, remediation history) anywhere in
`packages/db`. A per-learner misconception model is **PROPOSED** (Condition C4; entity shape
belongs to the Gate 2 data model).

**Inputs/outputs:** `ScoreInput` → `ScoreOutcome` (`score.ts:31-53`); analyzer contracts above;
BKT observations via the append-only `mastery_observations` log
(`learner-skill-mastery.ts:41-45`).

**Allowed tools:** none. Assessment makes no LLM calls today and this ADR keeps it that way as
the system of record.

**Timeouts:** the Coach's calls INTO these services carry a 2,500 ms default
(`services/tutor-svc/src/agent/tools.ts:38`); the services themselves are synchronous rule
engines.

**Fallback:** not applicable in the LLM sense — Assessment *is* the deterministic layer. Its
honesty discipline is the fallback: speech-eval refuses (503) rather than fabricating scores
when no ASR provider is configured, and the tool adapter passes the refusal through as an error,
never a score (`tools.ts:17-19`).

**Human override:** educator flag/override of adaptation decisions exists as a backend
precedent — `flagDecision` / `overrideDecision` with RBAC + audit
(`apps/web/src/server/services/progress/service.ts:217-230`), currently only for brain
`decision_traces`. **PROPOSED:** the same verbs over `adaptive_mastery_evidence` rows (e.g. a
teacher reclassifying `emerging` → `access_barrier`), which do not exist today.

### 4. Coach — EXISTS but DARK; the decision is to wire it

**What exists (verified) — this is the plan's Coach, already built:**

- **Closed action vocabulary, strictly validated:** eight pydantic action kinds —
  `advance`, `remediate`, `switch_modality`, `insert_scaffold`, `offer_break`, `end_early`,
  `present_surface`, `say` — as a discriminated union with `extra="forbid"`
  (`services/ai-svc/src/ai_svc/agent/actions.py:27-100`). Unknown kinds, extra keys, oversized
  text, unknown tools are validation errors; one retry with the error fed back, then a typed
  fallback (`services/ai-svc/src/ai_svc/agent/loop.py:159-249`). Route:
  `POST /api/ai/tutor-agent/turn` (`services/ai-svc/src/ai_svc/routes/tutor_agent.py:3,42`).
- **Per-functioning-level policy narrowing:** the TS side of the lockstep vocabulary
  (`packages/tutor-sdk/src/agent-policy.ts:17-29`), `standardActionPolicy` contracting the
  action space as support needs grow, with free-text `say` excluded at LOW_VERBAL and below
  (`agent-policy.ts:129-146`); the orchestrator applies the tutor's policy for the negotiated
  level (`services/tutor-svc/src/agent/orchestrator.ts:585-587`).
- **Structural guard with the last word:** `SessionMachine.proposeTransition` validates every
  proposed action against session state and functioning level; rejection forces a deterministic
  turn (`packages/stage-runtime/src/SessionMachine.ts:196`; enforcement at
  `orchestrator.ts:773-784`). The no-say floor is enforced a third time in the machine itself
  (`SessionMachine.ts:38`).
- **Degradation ladder:** three sticky rungs full → checkpoint → deterministic, dropped on p95
  latency over budget (default 1,500 ms), consecutive failures, or envelope exhaustion —
  *"agentic mode is never load-bearing"*
  (`packages/tutor-runtime/src/agent-ladder.ts:1-46`; rung gate at `orchestrator.ts:562-571`).
- **Decision traces:** every turn — accepted, rejected, fallback, rung-skipped — appends a
  `tutor_decision_traces` row (`orchestrator.ts:546-558`); ai-svc emits a structured trace log
  with `prompt_version` per turn (`loop.py:252-277`).
- **Bounded effects only:** write tools append to the evidence ledger with the supplemental
  mastery nudge hard-clamped to ±0.05 and per-session caps (5 evidence writes, 1 proposal)
  (`services/tutor-svc/src/agent/write-tools.ts:22-48`); recommendations are PENDING until a
  parent/teacher approves (`write-tools.ts:9-14`). Domain tools carry a 2,500 ms timeout and
  error-not-fabrication semantics (`tools.ts:11-19,38`).
- **Quality gate on learner-visible text:** every learner-visible field of an action passes the
  quality gate before it leaves ai-svc; gated actions retry once, then fall back
  (`loop.py:99-128`; field extraction at `actions.py:195-207`).

**DARK status (verified this session):** a search of `apps/` for
`agent-session | agentSession | tutor-agent | agent_lesson` returns **zero files** — no web or
mobile surface calls the agent session stack. The gate flag `tutorAgenticMode` defaults to
`false` and its metadata requires a real-model eval gate before any tutor turns it on
(`packages/feature-flags/src/enterprise-flags.ts:40,138,280-288`). Note: that flag description
references a runtime roster at `apps/web-v2/lib/bff/agent-pilot.ts`; no `apps/web-v2` exists in
the repo — a stale pointer to correct, not a capability.

**Decision:** this stack becomes the Coach. Wiring means: lesson-shell step outcomes and
`chat_message` events feed the orchestrator's observation contract (`LessonObservation`,
`orchestrator.ts:64-84`, currently phrased in beat vocabulary and needing the Gate 2
step-vocabulary mapping), and accepted actions render through the shell. The web BFF's separate
brain-turn orchestrator (the current live chat path) is a second bounded loop; whether it is
consolidated into the Coach or retired is a named open decision for sign-off, not silently
resolved here.

**Inputs/outputs:** `AgentTurnRequest` → `TurnResult` (`loop.py:59-90`);
`LessonObservation` → `TurnDecision` (`orchestrator.ts:64-84,116-120`).

**Allowed tools:** the closed `AGENT_TOOL_IDS` list — three read tools, four domain tools backed
by real services, two write tools, one consent-gated memory tool
(`agent-policy.ts:36-56`) — further filtered per turn to the executable subset
(`orchestrator.ts:593-599`).

**Timeouts:** downstream tool calls 2,500 ms (`tools.ts:38`); ladder p95 budget 1,500 ms
(`agent-ladder.ts:35-39`); token envelope per session (`orchestrator.ts:573-582`);
**but the model call itself has no timeout** — a hung provider stalls the whole fallback chain
and defeats both budgets (C1).

**Fallback:** typed `TurnResult(kind="fallback")` on envelope/roundtrip/gateway/validation
failure (`loop.py:131-149,249`); orchestrator maps every non-action outcome to
`kind: "deterministic"` (`orchestrator.ts:724-731,762-771`); the ladder makes fallbacks sticky.

**Human override:** precedents exist — educator flag/override on brain decision traces
(`progress/service.ts:217-230`, audited), parent/teacher approval of agent proposals
(`write-tools.ts:9-14`), parent-visible and parent-deletable memories
(`agent-policy.ts:52-55`). **What must be added (PROPOSED, C5):** a viewer over
`tutor_decision_traces` (none exists anywhere today) with the same flag/override verbs, and an
educator kill-switch per learner per lesson run — today the only off-switch is the tenant-level
flag.

---

## Cross-cutting rules

### The deterministic core (what no agent may ever own)

| Concern | Deterministic owner | Evidence |
|---|---|---|
| Navigation / state transitions | `packages/lesson-shell/src/machine.ts` — pure, idempotent, durable transitions over `lesson_sessions.session_data` (`machine.ts:1-11`); for agent proposals, `SessionMachine.proposeTransition` (`packages/stage-runtime/src/SessionMachine.ts:196`) |
| Persistence | Runtime-owned writes only: `lesson_shell_events` append-only per-step log (`packages/db/src/schema/lesson-shell.ts:19-38`), plan/evidence/explainability tables (`packages/db/src/schema/adaptive.ts:61-156`). Agents never write UI or rows directly; the Coach's write tools are the bounded exception — append-only ledger, ±0.05 clamp, PENDING approvals (`write-tools.ts:1-26`) |
| Policy | Per-level `actionPolicy` (`agent-policy.ts:129-146`); adaptive planner policy (`adaptive-lesson-planner.ts:1-17`); the never-lowered curriculum target (`packages/pedagogy/src/adaptive/types.ts:128-129`, human-only override at `curriculum-target.ts:50-54`) |
| Authorization | Per ADR 0001: `learner_access_grants` + `resolveLearnerAccess` (fail-closed) + RLS via `withTenantContext`. No agent has, or gets, an authorization tool |
| Safety | Quality gate with deterministic safe-line replacement on safety/PII failure — replace, never retry (`generate.py:118-124`); gate on every learner-visible agent field (`loop.py:99-128`); no-say floor triple-enforced (`agent-policy.ts:142-146`, `SessionMachine.ts:38`, ai-svc allowlist); SEL phrase bank for emotional language (`services/tutor-svc/src/agent/sel-phrase-bank.ts:1-16`) |
| Scoring | `packages/lesson-shell/src/score.ts` (pure) + mastery-svc BKT — no LLM in the grading or mastery path |

This table is the Gate 3 contract: any change that moves one of these concerns behind a model
call requires a superseding ADR.

### Typed objects only — and the two current violations

The rule (plan): *"Agents return typed objects, never UI markup or direct database writes. The
runtime validates, authorizes, persists, and renders their proposals."* Already enforced for
agent actions (strict pydantic, `actions.py:27-28`) and generated lessons (`lessonSchema`
discard-never-patch, `lesson-script-generator.ts:87-104`). Two violations exist today:

1. **`/api/ai/generate` returns free text** (`ContentResponse.content: str`,
   `generate.py:88-96`) — the primary instruction path. Mitigation today: quality gates plus
   downstream schema validation on the LESSON_SHELL path. Resolution: typed-output migration
   (§Instruction).
2. **`SayAction` emits free-form learner-visible text** up to 600 characters
   (`actions.py:23,72-74`). Mitigations today, all verified: the quality gate screens every
   learner-visible field before the action leaves ai-svc (`loop.py:99-128`); `say` is excluded
   entirely at LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC (`agent-policy.ts:142-146`); Harmony's
   emotional language is constrained to a reviewed SEL phrase bank
   (`sel-phrase-bank.ts:17-40`). Resolution: accepted as a bounded residual — `say` is typed
   (length-capped, gated, floor-limited), not markup; it stays in the vocabulary.

### The binding envelope

The plan requires every AI response to bind to `lesson_run_id`, `objective_id`, `step_id`,
`adaptation_reason`, `evidence_ids`, `policy_version`, model/prompt version, and provenance.
**No response model in the repo carries this envelope today** (verified): `TurnResult` has
kind/action/tool_calls/rationale/fallback_reason/usage only (`loop.py:84-90`);
`ContentResponse` has content/model/tokens/quality only (`generate.py:88-96`). The nearest
fragments: `lessonRunId` held session-side in tutor-svc agent state (`orchestrator.ts:94`),
`plannerVersion` on `adaptive_lesson_plans` (`adaptive.ts:71`), and `prompt_version` in ai-svc
trace logs (`loop.py:270`). **Requirement of this ADR:** every agent response is validated into
the envelope defined in the Gate 2 artifact
`docs/structured-adaptive-lessons/02-canonical-data-model.md` before it is persisted or
rendered; envelope field semantics and the mapping of plan names onto existing columns are
owned by that artifact, not duplicated here.

---

## Conditions attached to this ADR

Signing Gate 3 accepts these as blocking conditions, in dependency order:

| # | Condition | Grounding | Blocks |
|---|---|---|---|
| C1 | **Per-request timeout on every `litellm` call in both gateways.** Verified gap: the `acompletion` kwargs in `services/ai-svc/src/ai_svc/services/llm_gateway.py:174-186` contain no `timeout` (a grep for `timeout` in the file returns nothing), and `services/brain-svc/src/brain_svc/services/llm_gateway.py:45` likewise. A hung provider currently stalls the entire model-priority fallback chain and defeats the ladder's 1,500 ms p95 budget | this session's inspection | Wiring the Coach to any live surface |
| C2 | **Binding envelope on every agent response**, per the Gate 2 data model | §Binding envelope | M3 exit |
| C3 | **Typed-output migration for Instruction lesson content** (retire free-text `/generate` consumption on lesson paths) | §Instruction | M3 exit |
| C4 | **Per-learner misconception entity decision** in the Gate 2 model (the 6-entry static catalog at `misconception-store.ts:9-64` is not a model) | §Assessment | M2/M3 boundary |
| C5 | **Educator override surfaces for agent decisions**: a `tutor_decision_traces` viewer with flag/override verbs and a per-run kill-switch | §Coach | M5 (educator replay/override gate) |

## Consequences

- **M3 shrinks.** "Add planner/instruction/assessment/coach services" becomes: wire the Coach,
  type the Instruction outputs, add the envelope, and land C1/C4/C5. The verified machinery —
  validation-retry-fallback loop, policy narrowing, structural guards, ladder, traces, clamped
  writes, quality gates — is reused, not rewritten.
- **The Correction Initiative's artifacts remain authoritative.** This ADR adds the agent
  boundary on top of the three-concept separation and the deterministic planner; it renames
  nothing. Where the plan says LessonRun/Step/EvidenceRecord and the repo says
  `lesson_sessions`/`lesson_shell_events`/`adaptive_mastery_evidence`, the mapping is a Gate 2
  decision — this ADR only fixes which components own which role.
- **The Coach exits dark status via the lesson shell**, not via the beat runner. Mobile (which
  runs the beat runner, not the shell) does not get the Coach until the shared-shell question is
  resolved — a Gate 5 / M4 concern, out of scope here.
- **Two bounded loops persist temporarily.** The web BFF brain-turn orchestrator keeps serving
  live chat until the consolidation decision (named in §Coach) is taken. Running both
  indefinitely is not an accepted end state.
- **The per-cell generation cache stays.** Accepting the deterministic Planner means the
  adaptive-content promise remains flag-gated (`AIVO_FEATURE_GENERATED_LESSONS` default OFF) and
  cell-cached; per-run lesson-graph proposal is deferred, and anyone reading the plan's Planner
  description should read §Planner's divergence record first.
- **New audit surface.** The conditions become checkable items; C1 in particular is a one-line
  grep (`timeout` in both `llm_gateway.py` files) suitable for the repo's existing
  self-auditing gate pattern.

## Alternatives considered

### A. Rebuild the four agents from scratch (plan M3 read literally)

Rejected. It would duplicate machinery this repo has already built, tested, and adversarially
audited: the closed-vocabulary loop with validation retry (`actions.py`, `loop.py`), four
independently enforced policy layers (`orchestrator.ts:11-21`), the degradation ladder, decision
traces, clamped write tools, and the deterministic planner with its CI no-bypass gate. A rebuild
would also re-open risks the existing eval and gate infrastructure already retired (the
scripted-model agent-eval corpus, the no-bypass gate, the leak audit). The honest gap analysis
shows the missing pieces are contracts and wiring — none of them requires a new service.

### B. UI-owned lesson behavior (the redesigned-chat path)

Rejected — this is precisely the *"smart chat regression"* the plan's contracts section exists
to prevent, and the repo has already paid to move away from it: the lesson-shell client is
deliberately thin (pedagogy server-owned, structure never changes), scoring and adaptation are
server-side pure functions, and the one place a client invents behavior on failure — the beat
runner silently substituting a canned line when a turn fails
(`apps/web/src/lib/tutor-stage/useBeatRunner.ts`, flagged in the discovery digest's mock-path
inventory) — is catalogued as a defect, not a pattern. Letting the UI own adaptation would also
bypass every guarantee in the deterministic-core table, including the no-say floor and the
never-lowered target.

## When we would revisit

- If the vertical slice shows the deterministic Planner cannot produce explainable multi-path
  lessons for representative profiles (the M2 release gate), the deferred generative planner
  tier (`plan` model tier, currently caller-less) gets its own ADR.
- If the Coach's action vocabulary proves insufficient for the ADAPT/RETEACH runtime states,
  the vocabulary is extended **in lockstep on both sides** (`actions.py` + `agent-policy.ts` +
  a SessionMachine transition rule — the lockstep requirement is documented at
  `actions.py:10-13`) under a superseding ADR, never ad hoc.
- If real-model evals (the gate `tutorAgenticMode` explicitly waits on, which does not exist in
  the repo today) surface decision-quality failures the scripted corpus cannot, the wiring
  decision is re-examined before any cohort expansion.
