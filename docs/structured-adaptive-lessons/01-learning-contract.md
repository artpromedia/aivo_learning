# Gate 1 — The Learning Contract

> Structured Adaptive Lessons pre-code gate artifact (plan: [plan.md](./plan.md), Gate 1).
> Status: **DRAFT FOR SIGNATURE** · Prepared 2026-07-10 · Grounded in repo state at time of writing; every code claim carries a `file:line` citation verified by direct inspection.
>
> This contract **builds on** the Adaptive-Learning Correction Initiative
> ([docs/adaptive-learning/README.md](../adaptive-learning/README.md)) and its Phase-1 audit
> ([docs/adaptive-learning/adaptive-learning-audit.md](../adaptive-learning/adaptive-learning-audit.md)).
> Where that initiative already defined and enforced a rule, this contract adopts it by reference
> and cites the enforcement — it does not restate it as new work. Companion mapping of the full
> plan to repo reality: `docs/structured-adaptive-lessons/00-plan-reconciliation.md`.
>
> Status vocabulary used throughout:
> **EXISTS** — implemented and cited; **PARTIAL** — implemented with a named gap;
> **PROPOSED** — no repo counterpart; a decision for signatories, not a fact.

---

## (a) The lesson promise — non-negotiable

**Adapt HOW, never lower WHAT.** A learner enrolled in Grade 4 is taught Grade-4 curriculum
objectives, presented at whatever access level the evidence supports (language, modality, pacing,
scaffolds, response mode), with support that fades as independence is demonstrated. Access adapts
presentation; it never lowers the objective. (This is the standing constraint of
[docs/adaptive-learning/README.md](../adaptive-learning/README.md): adaptation must be
*data-represented, policy-resolved, and measured* — "the LLM will adapt it" is not an
implementation.)

This promise is not aspirational in this repo. It is already enforced at four mechanical layers,
and the contract's first clause is that **none of the four may be weakened by the Structured
Adaptive Lessons work**:

| # | Enforcement layer | Where | Status |
|---|---|---|---|
| 1 | **Never-lowered by construction** — `resolveCurriculumTarget` computes `targetGrade = modified?.grade ?? input.targetGrade ?? input.enrolledGrade`; access/reading/motor evidence is not an input to the resolver at all. The only downward path is an explicit `authorizedModifiedTarget` that must carry `authorizedBy: "iep" \| "teacher" \| "parent"`. | `packages/pedagogy/src/adaptive/curriculum-target.ts:53-55` (construction), `:45-50` (authorized-only override), guarantee comment `:9-13` | EXISTS |
| 2 | **Delivery-level clamp** — the θ-derived access band is an *offset below* the enrolled grade, clamped to `[K, enrolled]`; a delivery level can never exceed or redefine the target. | `packages/scoring/src/delivery-level.ts:105-114` (offset table applied at `:111-113`) | EXISTS |
| 3 | **No-bypass CI gate** — `pnpm adaptive:no-bypass` fails the build if any lesson-mode path stops flowing through the adaptive planner, if the never-lower construction is edited, if the two-axis generation instruction ("Aligned to {grade_target} grade objectives / Delivered at {delivery_level} comprehension level") or forced skill codes disappear, or if the canonical-scenario / negative tests are removed. | `scripts/check-adaptive-no-bypass.mjs:42-90`; wired at `package.json:73` and `.github/workflows/ci.yml:64` | EXISTS |
| 4 | **Pinned negative tests** — "there is no input by which access evidence can lower the target" (`:36`), "AAC response mode never reduces language complexity or choice richness by itself" (`:118`), "motor-access response modes never lower the language band" (`:162`), "a diagnosis label is not an input" (`:176`). | `packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts` | EXISTS |

Detailed rationale for layers 1–2 lives in
[docs/adaptive-learning/curriculum-target-resolution.md](../adaptive-learning/curriculum-target-resolution.md)
and is adopted here unchanged.

**Contract clause A1 (sign):** every new lesson runtime state, agent, or generation path introduced
under this plan must (i) consume its curriculum target only via `resolveCurriculumTarget`, (ii) keep
the target/access separation of `CurriculumTarget` vs `AccessPlan`
(`packages/pedagogy/src/adaptive/types.ts:126-138`, `:146-162`), and (iii) extend
`scripts/check-adaptive-no-bypass.mjs` in the same PR whenever enforcement moves — the gate is part
of the promise, not scaffolding around it.

---

## (b) The lesson state machine

The plan names eight runtime phases: ORIENT → ACTIVATE → MODEL → GUIDED PRACTICE → CHECK →
ADAPT/RETEACH → INDEPENDENT PRACTICE → REFLECT/EXIT. The repo already runs a **server-owned,
durable, idempotent six-stage lesson state machine**: `LESSON_STAGES = ["ready", "learn",
"guided", "practice", "show", "reflect"]` (`packages/lesson-shell/src/types.ts:20`), executed by
pure transitions in `packages/lesson-shell/src/machine.ts` (idempotent `applyAnswer` keyed by
`stepId + clientEventId` at `:99-106`, pause-aware clock `:53-61`, 7-day resume `:15`, `:63-69`)
and persisted in `lesson_sessions.session_data` (`packages/db/src/schema/learning.ts:34` table,
`:60` column; state shape at `packages/lesson-shell/src/types.ts:254-281`).

The plan's vocabulary maps onto repo reality as follows. **This mapping table is itself part of
the contract** — the plan's phase names are the product language; the persisted stage enum is the
storage language.

| Plan phase | Persisted stage / mechanic | Evidence | Status |
|---|---|---|---|
| ORIENT | `ready` stage: `welcome` + `checkin` step kinds; the ready-stage check-in seeds `confidenceStart` | `types.ts:20,23-34`; `machine.ts:111-115` | EXISTS |
| ACTIVATE | **No persisted stage.** Partial coverage by two mechanics: the lesson header's `already` field ("Activation of prior knowledge — *You already know…*", `types.ts:133-134`) rendered on the welcome card, and the planner's prerequisite bridge (unmastered prerequisites taught inside the lesson walk, `services/learning-svc/src/services/adaptive-lesson-planner.ts:123-139`) | — | PARTIAL → decision D1 |
| MODEL | `learn` stage: `teach` steps with `chunks` (one idea per chunk; chunked profiles page them) | `types.ts:20,87-88` | EXISTS |
| GUIDED PRACTICE | `guided` stage: `guided` step kind, scored with the support ladder | `types.ts:20`; `packages/lesson-shell/src/score.ts:1-19` | EXISTS |
| CHECK | `show` stage + the `isCheck` step flag (`types.ts:124`); the planner records which steps count as mastery evidence (`masteryEvidencePlan … kind: "isCheck_steps"`, `adaptive-lesson-planner.ts:247-249`) | `types.ts:20,124` | EXISTS |
| ADAPT / RETEACH | **No persisted stage and no reteach branch.** The walk is strictly linear (`stepIndex + 1`, `machine.ts:160`). What exists mid-lesson: the hint ladder, solve-together, challenge-step trimming via `replacementSteps`, and rung-driven composition (all in §c). What does not exist: reteach-step insertion, branch-back to `learn`, mid-lesson modality switch in the shell path | `machine.ts:160`; trimming at `services/learning-svc/src/routes/lesson-shell.ts:230-238` | PARTIAL → decision D1 |
| INDEPENDENT PRACTICE | `practice` stage: scored steps without guided framing; challenge tier marked by `difficultyTier` | `types.ts:20,116` | EXISTS |
| REFLECT / EXIT | `reflect` stage: `reflect` + `exit` step kinds; reflect/exit check-in seeds `confidenceEnd`; lesson must include a reflect-stage step (schema invariant) | `types.ts:20,143-151`; `machine.ts:116-118` | EXISTS |

The step-replacement channel the runtime already has — `AnswerResponse.replacementSteps` ("when
set, the client replaces steps[stepIndex+1..]", `types.ts:365-366`) — is today used only to *remove*
steps (challenge trimming). It is the natural insertion point for a reteach branch, whichever
option below is signed.

### DECISION D1 (sign one): how ACTIVATE and ADAPT/RETEACH become real

Two states in the plan have no persisted counterpart. Both implementation options are viable;
neither is free. **This is a decision to sign, not a fact.**

| | Option A — extend the persisted stage enum | Option B — overlay / translation layer |
|---|---|---|
| What changes | Add `"activate"` and `"adapt"` to `LESSON_STAGES` (`types.ts:20`); author/generate steps in the new stages; add reteach transitions to `machine.ts` | Keep the six persisted stages as the storage vocabulary; publish this table as the normative mapping; implement ADAPT/RETEACH as machine *mechanics* (reteach-step insertion via `replacementSteps`, branch-back rules) and ACTIVATE as a `ready`/`learn`-stage step convention |
| Stored-data compatibility | `stepSchema.stage` is `z.enum(LESSON_STAGES)` (`types.ts:78`) validating every stored lesson in `lesson_sessions.session_data`. *Adding* enum values keeps old sessions readable, but sessions written with new stage values fail validation on any consumer not yet deployed — and the machine runs in **two lockstep executors** (learning-svc route + the web in-process PGlite mirror, `types.ts:2-4`), so deployment must be coordinated | No stored-data change at all; old and new sessions are indistinguishable at rest |
| Content surface | All 14 canonical tutor templates plus the homework mode template (`packages/lesson-shell/src/templates/`), the `generated_lesson_scripts` cache (`packages/db/src/schema/lesson-shell.ts:40-45`), the generation prompt, and the `lessonSchema` structural invariants (`types.ts:143-167`) must all learn the new stages | Authored/generated content untouched; reteach steps are inserted at runtime and can reuse existing stages/kinds |
| Honesty of telemetry | ADAPT becomes a first-class, queryable stage in events and summaries | ADAPT remains visible only through event types (`scaffold_applied`, `difficulty_adjusted` — `types.ts:371-391`) and explainability rows; the plan phase never appears in persisted state — permanent two-vocabulary drift risk |
| Shared cost either way | A genuinely branchable ADAPT/RETEACH requires new `machine.ts` transition logic regardless — the linear `stepIndex + 1` walk (`machine.ts:160`) is the actual constraint, not the enum | same |
| Recommendation posture | Higher one-time migration cost, lower permanent ambiguity | Lower entry cost, permanent mapping-maintenance burden |

**Contract clause B1 (sign):** whichever option is chosen, ADAPT/RETEACH decisions must be
persisted as data with reasons (extending the existing `adaptive_explainability_events` pattern,
`packages/db/src/schema/adaptive.ts:135-156`) — a reteach that leaves no explainability row is a
contract violation.

---

## (c) Supported adaptations — exhaustive, from code

This is the closed catalogue of adaptations the platform performs today. **The contract rule:
an adaptation exists only if it is data-represented, policy-resolved, and measured** (the
Correction Initiative's standing constraint). Anything an agent proposes outside this catalogue is
rejected by policy, not negotiated at runtime.

### c.1 The 13-field AccessPlan (per lesson, per subject) — EXISTS

Resolved by `resolveAccessLevel` (`packages/pedagogy/src/adaptive/access-plan.ts:87-225`; type at
`packages/pedagogy/src/adaptive/types.ts:146-162`), called on every lesson-mode prepare by the
adaptive planner (`services/learning-svc/src/services/adaptive-lesson-planner.ts:148-156`), and
persisted per session to `adaptive_lesson_plans.access_plan`
(`packages/db/src/schema/adaptive.ts:75`). The resolver "NEVER touches the curriculum target"
(`access-plan.ts:12-13`). Non-default decisions emit audience-specific explanations
(`access-plan.ts:110-120,134-145,212-222`). Full field semantics:
[docs/adaptive-learning/access-level-resolution.md](../adaptive-learning/access-level-resolution.md).

| Field | Driving evidence signal | Resolver site |
|---|---|---|
| `languageComplexity` | per-subject delivery band (θ-derived), capped only by an ADULT-set `languageComplexityLevel` (one with an adult `languageComplexitySource`); the baseline's global band (`baselineLanguageLevel`) never drives it (D7) | `access-plan.ts` (`adultLanguageComplexityCap`) |
| `readingDemand` | floor of `readingAccessLevel` and language band — a math lesson can run at band 3 with word problems at reading band 2 | `access-plan.ts:107-109` |
| `visualSupport` | access profile → functioning level → baseline modality order (`visual` first) | `access-plan.ts:149-152` |
| `audioSupport` | `requiresReadAloud`/`audioSupportRequired`, baseline reading difficulty, `read_aloud`/`text_to_speech` accommodation tokens, auditory-beats-reading modality order | `access-plan.ts:123-133` |
| `responseMode` | access profile response mode, or `aac` accommodation token | `access-plan.ts:155-157` |
| `choiceCount` | min(`choiceCountMax` on file, functioning-level cap 4/3/2) | `access-plan.ts:159-162` (caps `:51-57`) |
| `stepSize` | `instructionChunkSize`, scaffold rung ≥3, functioning level, low frustration tolerance | `access-plan.ts:167-172` |
| `examplesRequired` | scaffold rung ≥2 → 2 examples | `access-plan.ts:185` |
| `hintPolicy` | scaffold rung ≥2 → `after_first_error`, else `on_request` | `access-plan.ts:186-187` |
| `promptHierarchy` | fixed 5-step ladder: independent_attempt → visual_model → worked_example → verbal_hint → guided_solve_together | `access-plan.ts:188-194` |
| `breakPolicy` | `requiresSensoryBreaks` or frustration tolerance | `access-plan.ts:173-178` |
| `estimatedSessionLengthMinutes` | attention endurance × processing-time multiplier, clamped [5,30] | `access-plan.ts:179-181,208` |
| `scaffoldLevel` | persisted rung 0–3 → tier independent/light/moderate/high | `access-plan.ts:184` (map `:59-64`) |

**PARTIAL — downstream enforcement gap** (inherited from the audit, §2.2 of
[adaptive-learning-audit.md](../adaptive-learning/adaptive-learning-audit.md)): `readingDemand` is
enforced by ai-svc's readability gate and `scaffoldLevel` by composition, but `hintPolicy`,
`promptHierarchy`, `breakPolicy`, and `estimatedSessionLengthMinutes` are resolved and persisted
without a downstream consumer that enforces them. The vertical slice (Gate 5) must either enforce
or explicitly defer each of these four fields.

### c.2 RenderProfile flags — the ONLY personalization surface the client sees — EXISTS

`RenderProfile` (`packages/lesson-shell/src/types.ts:179-195`): ten booleans (`readAloudAuto`,
`chunking`, `reducedChoices`, `largeText`, `visualsFirst`, `simplifiedCopy`, `breakReminders`,
`confidenceGoal`, `voiceSupport`, `extraWaitTime`) plus learner-friendly support chips and a
learner-safe `brainLine`. Derived deterministically in
`packages/lesson-shell/src/adaptation.ts` from accommodation tokens (`:51-76`), functioning-level
floors (`:170-181`), and baseline frustration signals (`:183-186`). The client re-renders the
*same script* under different flags; pedagogy never moves client-side (`types.ts:7-10`).

### c.3 Scaffold rungs 0–3, fade slow / restore fast — EXISTS

Per-skill ladder persisted on `brain_states.scaffold_levels`
(`services/learning-svc/src/services/scaffold-fading.ts`):

- **Evidence signal:** a session at ≥80% unaided-correct with zero solve-together advances a
  streak; **two** such sessions fade one rung (`scaffold-fading.ts:36-38,84-89`). **Any**
  solve-together restores one rung immediately and resets the streak (`:80-83`) — support returns
  fast, fades slow.
- **Composition effect per rung** (`packages/lesson-shell/src/compose.ts:30-38,55-99`): rung ≥1
  softens challenge steps for below/approaching bands (`:64-76`); rung ≥2 serves `simplePrompt`
  on scored core steps (`:80-88`); rung 3 (or slow pacing) guarantees an `anotherWay`
  representation on every hinted step (`:93-99`); rung 0 serves the script as authored — earned
  challenge included.
- **Every rung change is persisted explainability**: fade/restore writes
  `adaptive_explainability_events` rows with learner/parent/teacher summaries
  (`services/learning-svc/src/routes/lesson-shell.ts:1236-1258`).

Full model: [docs/adaptive-learning/scaffold-fade-model.md](../adaptive-learning/scaffold-fade-model.md).

### c.4 Hint ladder and solve-together — EXISTS

Server-side, deterministic (`packages/lesson-shell/src/score.ts`):

- **Wrong #1:** stay on the step, auto-reveal `hints[0]`, no credit yet (`score.ts:174-184`).
- **Wrong #2:** "solve together" — result `support`, correct answer highlighted, `anotherWay`
  opens, ¼ credit, advance enabled (`score.ts:186-195`).
- **Credit ladder:** right first try = full `masteryDelta` + 1 star; right after help = ½ credit
  (`noHintPenalty` show-steps forgive exactly one hint) (`score.ts:146-159`).
- **"I'm stuck" ladder:** next hint → `anotherWay` → courage-to-guess encouragement, each reveal
  recorded (`score.ts:202-218`; wired at `services/learning-svc/src/routes/lesson-shell.ts:926-932`).
- **Evidence signal downstream:** `support` outcomes reach BKT as `source: "lesson_step_supported"`
  (`services/learning-svc/src/services/mastery-signal-emitter.ts:225`) — help is never laundered
  into independent mastery.

### c.5 Challenge-step trimming (adaptive continuation v1) — EXISTS

**Evidence signal:** two solve-together outcomes in a session. **Action:** remaining unanswered
challenge-tier practice steps are removed via `replacementSteps` so a struggling learner lands on
the check having practiced the core path
(`services/learning-svc/src/routes/lesson-shell.ts:230-238`, applied at `:832`, logged as a
`difficulty_adjusted` event at `:856`). Challenge identification is the shared `isChallengeStep`
(`packages/lesson-shell/src/compose.ts:133-137` — explicit `difficultyTier` wins; copy-sniff
survives only for pre-field authored templates).

### c.6 Prerequisite bridge — EXISTS

Unmastered prerequisites of the target skill become at most **two** explicit bridge entries taught
inside the lesson walk — "a bridge, not a detour"
(`services/learning-svc/src/services/adaptive-lesson-planner.ts:123-139`, cap at `:137`). Bridge
work **never credits the target standard** (§d.3).

### c.7 Leveled generated scripts (grade-target × delivery-level) — EXISTS, default OFF

When a learner's delivery level differs from the enrolled grade (or the authored skill is
mastered), learning-svc requests a generated script with `grade_target` and `delivery_level` as
separate axes, gated by schema validation + ai-svc quality gates, falling back to the authored
template on any failure (`services/learning-svc/src/routes/lesson-shell.ts:592-634`; fallback
logged as `fallback_lesson_used` at `:624-632`). Flag `AIVO_FEATURE_GENERATED_LESSONS`, **default
false** (`packages/feature-flags/src/enterprise-flags.ts:42,112-116`). PARTIAL in effect: in
default configuration the adaptive-content promise is dark and every learner receives the single
authored on-grade script per tutor — acknowledged in the audit and a standing Gate-5 decision.

### c.8 Agent-path adaptations (typed, bounded) — EXISTS but NOT wired to the lesson shell

The Wave E tutor agent speaks a closed eight-action vocabulary — `advance`, `remediate`,
`switch_modality`, `insert_scaffold`, `offer_break`, `end_early`, `present_surface`, `say` —
strict-pydantic validated with `extra="forbid"`
(`services/ai-svc/src/ai_svc/agent/actions.py:27-28,31-100`), narrowed per functioning level in
lockstep TypeScript policy (`packages/tutor-sdk/src/agent-policy.ts:18-27,129-139`; free-text
`say` is banned outright at LOW_VERBAL and below, `:142-146`). These actions are the plan's
ADAPT/RETEACH semantics *in an already-audited form* — but they serve the beats/TutorStage path,
not `@aivo/lesson-shell`, whose adaptation today is entirely deterministic. Wiring (or explicitly
superseding) this vocabulary is Gate 3 scope; this contract only fixes the rule that **any**
agent-driven adaptation must land inside the catalogue above.

---

## (d) What may NEVER be changed by an agent

Derived from enforcement that already exists. Items marked PARTIAL are policy the repo states but
does not yet mechanically enforce — signing this contract commits Gate 3/4 to close them, and
until then they bind by review, not by machine.

| # | Never-rule | Enforced today at | Status |
|---|---|---|---|
| 1 | **The target objective / standard.** No agent, model, or resolver input can lower `targetGrade`; only an `authorizedModifiedTarget` with `authorizedBy` may, and generated scripts have the skill code **forced verbatim** — the LLM never picks the standard. | `packages/pedagogy/src/adaptive/curriculum-target.ts:45-55`; `packages/scoring/src/delivery-level.ts:111-113`; CI gate checks #3–#4 (`scripts/check-adaptive-no-bypass.mjs:58-75`, incl. `skillCode: cell.skillCode` in `lesson-script-generator.ts`); negative tests `packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts:36,48` | EXISTS (mechanical) |
| 2 | **Required accommodations are never auto-faded.** IEP/therapist/parent-sourced accommodations are a contract (`AccommodationEntry.required`, `packages/pedagogy/src/adaptive/types.ts:80-89`); the fade ladder writes only `brain_states.scaffold_levels` and by stated design "IEP accommodations … are NEVER touched by this ladder" (`services/learning-svc/src/services/scaffold-fading.ts:20-21,60-100`). | Structural separation exists (the ladder has no code path to accommodations), **but** `AccommodationEntry.required` has no mechanical consumer yet — `learner_adaptive_profiles` had no writer at audit close (audit R02) and no test pins "required ⇒ never removed" | PARTIAL — close in Gate 2/4 |
| 3 | **Mastery credit rules.** (i) A bridge skill never credits the target standard: `standardCode` is written `null` for bridge skills (`services/learning-svc/src/services/adaptive-lesson-planner.ts:314`). (ii) Helped answers earn reduced credit and are flagged to BKT as supported (`packages/lesson-shell/src/score.ts:146-159,186-195`; `mastery-signal-emitter.ts:225`). (iii) An agent's supplemental mastery nudge is hard-clamped to ±0.05 and must land its evidence-ledger receipt first (`services/tutor-svc/src/agent/write-tools.ts:22,44-48`, header `:1-18`). | cited inline | EXISTS |
| 4 | **The six honest evidence states.** `MasteryEvidenceOutcome` is a closed 6-member union (`packages/pedagogy/src/adaptive/types.ts:187-193`); classification is deterministic code (`adaptive-lesson-planner.ts:276-291`) persisted to `adaptive_mastery_evidence` (`packages/db/src/schema/adaptive.ts:98-128`). No agent may add states, reclassify outcomes, or record an access barrier as low ability. Model detail: [docs/adaptive-learning/mastery-model.md](../adaptive-learning/mastery-model.md). | cited inline | EXISTS |
| 5 | **Safety policy.** Learner-visible ai-svc text passes the quality gate; safety/PII failures are **replaced with a deterministic safe line, never re-rolled** (`services/ai-svc/src/ai_svc/routes/generate.py:307-321`). Free-text `say` is banned below LOW_VERBAL by policy + validator + machine guard (`packages/tutor-sdk/src/agent-policy.ts:142-146`). **However**, the semantic responsible-AI evaluation is flag-gated, warn-mode, fire-and-forget — "any network or upstream failure returns None so the generation flow is never blocked" (`services/ai-svc/src/ai_svc/services/responsible_ai_client.py:3-6,25-27,38`). | cited inline | PARTIAL — regex gate enforcing; semantic plane advisory |
| 6 | **Clinical-label leak ban.** No diagnoses, IEP language, internal levels, or percentiles in any learner-facing string — a HARD RULE (`packages/lesson-shell/src/adaptation.ts:10-14`) with an executable leak audit (`FORBIDDEN` regex over derived learner strings, `packages/lesson-shell/tests/engine.test.ts:12,81-88`). Accommodation state travels to the client only as boolean render flags (`packages/lesson-shell/src/types.ts:7-10`). | cited inline | EXISTS (mechanically tested) |
| 7 | **No direct DB writes / no UI markup from agents.** Agents return strict typed objects only (`services/ai-svc/src/ai_svc/agent/actions.py:1-14`); the runtime validates, authorizes, persists, renders. The only agent write paths are the two bounded write tools, and "neither tool mutates live session state, lesson content, or the learner profile directly" (`services/tutor-svc/src/agent/write-tools.ts:1-18`). | Structural for the existing agent path; **no repo-wide mechanical gate** prevents a future agent service from acquiring a db handle — this rule binds new Gate-3 services by ADR + review until a gate exists | PARTIAL (structural, not gated) |
| 8 | **Lesson structural invariants.** Every lesson opens with welcome/intake, includes a reflect-stage step and ≥1 scored activity; generated output failing `lessonSchema` is **discarded, never patched** (`packages/lesson-shell/src/types.ts:143-167`; validate-or-null at `services/learning-svc/src/services/lesson-script-generator.ts` per CI gate check #4). No agent may emit or mutate a script that skips validation. | cited inline | EXISTS |

**Contract clause D1 (sign):** rules #2, #5 and #7 are accepted as PARTIAL at signing, with the
explicit commitment that Gate 2 (canonical data model) delivers the `required`-accommodation
consumer, and Gate 3/4 deliver an enforcing safety plane and a mechanical no-direct-write gate for
agent services. Presenting any PARTIAL row as "enforced" in product or sales material is a
violation of this contract.

---

## (e) Worked example: objective → evidence → adaptation → mastery

This is not a hypothetical. It is the repo's **executable canonical scenario** —
`services/learning-svc/tests/golden-path-adaptive.test.ts`, "GOLDEN PATH — the executable
definition of the product promise" (`:1-18`) — whose key assertions the no-bypass CI gate forbids
removing (`scripts/check-adaptive-no-bypass.mjs:79-83`). The test is DB-gated (skips without
`DATABASE_URL`, `:23`) and stubs ai-svc/recommendation-svc at the fetch seam (`:66-94`), so it
proves learning-svc's side of every contract. Narrated from the test's actual steps:

1. **Objective.** A learner ("Leo Golden") is seeded enrolled in **Grade 4** with math delivered
   at **Grade 2**: `gradeLevel: "4"`, `curriculumAlignment: { grade_band: "4",
   delivery_levels: { math: "2" } }`, baseline θ = −0.6, math mastery 0.55
   (`golden-path-adaptive.test.ts:116-145`).
2. **Plan.** `POST /api/learning/lesson-shell/prepare` (tutor `nova`, mode `lesson`, `:162-166`)
   runs the adaptive planner. The test asserts the generation request carried **both axes
   separately**: `grade_target = "4"` ("objectives anchored to the ENROLLED grade") and
   `delivery_level = "2"` ("language written at the DELIVERY level"), `content_type =
   "LESSON_SHELL"` (`:201-205`). The selected skill is a real prerequisite-graph node
   (`ccss-math.*`) whose grade band must fall inside **[2..4]** (`:206-208`) — bridge-range
   content on the way to the Grade-4 target, never unrelated lower-grade material.
3. **Evidence.** The learner answers every step; each answer is server-scored and applied
   idempotently through the durable machine (`:175-182`); completion closes the session (`:183-184`).
   (On real Postgres this same path persists the plan, explainability, and honest mastery-evidence
   rows — verified live in the Correction Initiative's certification run: 21 plan rows, 31
   explainability rows, 11 evidence rows including `mastered_with_support` @ support level 2;
   [adaptive-learning-audit.md](../adaptive-learning/adaptive-learning-audit.md) §1.)
4. **Adaptation over time.** Sessions 2 and 3 must rotate through **distinct** skills as mastery
   accrues (`:210-214`) — "the walk, not the same script forever" (`:8-9`).
5. **Mastery → the upward ratchet.** After three strong sessions, the completion signal must carry
   the learner's real placement profile (`gradeBand "4"`, `deliveryLevels.math "2"`, baseline age)
   plus **≥ 3 distinct skills at on-grade-or-better mastery** (`mastery_signal ≥ 0.65` with
   `levelAfter ∈ {on_grade_level, stretching}`) — exactly the qualifying conditions the
   recommendation service's upward rule needs to **propose raising the delivery level for parent
   approval** (`:216-242`). The access level rises on evidence; the objective never moved.

**Contract clause E1 (sign):** this scenario remains the acceptance definition for Gate 5's
vertical slice. Any runtime change that makes it un-executable, or that requires weakening its
assertions, reopens this contract.

---

## (f) Signatures and change control

### Signature block

Signing asserts: *I have read the promise (§a), the state-machine decision D1 (§b), the closed
adaptation catalogue (§c), the never-rules including their PARTIAL statuses (§d), and the
executable worked example (§e). I accept the EXISTS/PARTIAL/PROPOSED statuses as the honest
description of the platform, and I sign the decisions — not the aspirations.*

| Role | Signs for | Name | Date | Decision D1 (Option A / B) |
|---|---|---|---|---|
| Product | The promise (§a) and the plan-phase vocabulary (§b) | | | |
| Pedagogy | The adaptation catalogue (§c), mastery credit + six states (§d.3–4), the worked example (§e) | | | |
| Engineering | Feasibility and cost of D1; the enforcement citations; commitment to extend the no-bypass gate | | | |
| Safety | The never-rules (§d), incl. explicit acceptance of the three PARTIAL rows and their closure plan | | | |

### Change-control rule

1. This contract is amended only by a pull request modifying this file, approved by **all four
   signatory roles** (re-signature rows appended, never overwritten — same append-only discipline
   as `learner_adaptive_profiles`, `packages/db/src/schema/adaptive.ts:5-7`).
2. Any PR that changes an enforcement site cited in §a or §d **must** update
   `scripts/check-adaptive-no-bypass.mjs` in the same PR so the gate keeps pinning the moved
   enforcement; the CI gate failing is the intended behavior of forgetting this.
3. Moving any row between EXISTS / PARTIAL / PROPOSED requires a citation change in this file in
   the same PR — status changes without evidence are rejected.
4. A signed Option under D1 may be revisited only via a full amendment (rule 1); implementation
   PRs may not quietly implement the unsigned option.
