# 00 — Plan Reconciliation: Structured Adaptive Lessons vs. Repo Reality

- **Plan under reconciliation:** [plan.md](./plan.md) (imported 2026-07-10 from `AIVO_Adaptive_Lesson_Implementation_Plan.docx`)
- **Reconciled at:** 2026-07-10, against the current working tree of `AIVO-LEARNING-ENTERPRISE-READY`
- **Method:** direct code inspection. Every `path:line` citation in this document was read in-tree during this reconciliation. Statuses use three grades: **EXISTS** (verified in code), **PARTIAL** (verified in code, with the missing part named), **PROPOSED** (no repo counterpart; a decision to be signed, not a fact).
- **Builds on:** the Adaptive-Learning Correction Initiative — [`docs/adaptive-learning/README.md`](../adaptive-learning/README.md), [`docs/adaptive-learning/adaptive-learning-audit.md`](../adaptive-learning/adaptive-learning-audit.md) (20 requirements, graded 2026-07-04: 19 partial, 1 missing), and [`docs/adaptive-learning/gap-matrix.json`](../adaptive-learning/gap-matrix.json). This document does not re-grade that initiative's requirements; it maps this plan's vocabulary and milestones onto the same code, and cross-references requirement IDs (R01–R20) where the two efforts demand the same thing.

**Read this first if you are new.** The single most expensive mistake available on this plan is rebuilding things that already exist under different names. A large fraction of the plan's target architecture is already in the tree — some of it live, some of it dark (built, tested, and consumed by nothing).

---

## (a) Verdict summary

The plan reads as a greenfield proposal; the repo is not greenfield. A server-owned, deterministic, resumable lesson state machine already exists and is live on web (`packages/lesson-shell/src/machine.ts`); a deterministic adaptive planner already resolves a never-lowered curriculum target, a 13-field access plan, a prerequisite bridge, and a scaffold rung on every lesson prepare and persists all of it with explainability (`services/learning-svc/src/services/adaptive-lesson-planner.ts:85-198`, `packages/db/src/schema/adaptive.ts`); and a bounded agent with a closed, pydantic-validated action vocabulary — including `remediate`, `switch_modality`, `insert_scaffold` — already exists in ai-svc/tutor-svc (`services/ai-svc/src/ai_svc/agent/actions.py:31-89`). What does **not** exist is exactly what the plan is for: these three systems are not connected. The lesson runtime consults no agent; the agent serves a beats protocol no lesson surface uses; mobile runs a third, older runtime. There is no reteach branch in any runtime, no per-objective lesson library (exactly one authored script per tutor), no per-learner misconception model, no binding envelope tying AI responses to `lesson_run_id`/`objective_id`/`policy_version`, no real-model evaluation gate, and no teacher surface. The honest framing for M1–M4 is therefore **unification and wiring, not construction** — and the pre-code gates should be signed against the existing entities (renamed or aliased), not against a parallel new data model.

### Architecture layers (plan §"Target technical operating model")

| Plan layer | Grade | Most load-bearing citation | What is missing |
|---|---|---|---|
| 1 • Lesson shell | **PARTIAL** | Web shell is real and server-driven: `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` rendering `packages/lesson-shell/src/types.ts:20` | Mobile does not use it — `apps/mobile/src/screens/TutorStage.tsx:12` imports the older `useBeatRunner` instead; zero React Native ports of the shell components |
| 2 • Lesson runtime | **PARTIAL** | Durable, pure, idempotent 6-stage machine: `packages/lesson-shell/src/machine.ts:15-69` (7-day resume, pause-aware clock, idempotent transitions) | No ADAPT/RETEACH state; the only mid-lesson adaptation is trimming challenge steps after 2 supported outcomes (`services/learning-svc/src/routes/lesson-shell.ts:230-238`) plus the hint ladder |
| 3 • Agent services | **PARTIAL** | Closed typed action vocabulary with `extra="forbid"`, incl. remediate/switch_modality/insert_scaffold: `services/ai-svc/src/ai_svc/agent/actions.py:28,31-89` | The agent is **dark** (no live lesson surface consumes it); no Planner/Instruction/Assessment/Coach decomposition; lesson-shell runtime calls no agent at all |
| 4 • Policy + tools | **PARTIAL** | Per-functioning-level action policy + machine guard + degradation ladder: `services/tutor-svc/src/agent/orchestrator.ts:11-24`; deterministic planner as single assembly point: `services/learning-svc/src/routes/lesson-shell.ts:552-558` | No binding envelope on AI responses (see §b); policy layers are per-path, not unified; curriculum-svc's standards catalogue is not in the lesson loop |
| 5 • Learning data | **PARTIAL** | Adaptation decisions, mastery evidence, and profiles persisted with versions and audience summaries: `packages/db/src/schema/adaptive.ts:20-156` | Event capture fragmented across 5+ per-domain logs; no per-learner misconception model; no lesson-run-scoped SafetyEvent; six-state evidence not consumed by sequencing |
| 6 • Quality plane | **PARTIAL** | Flags with kill switches incl. `generatedLessons` and eval-gated `tutorAgenticMode`: `packages/feature-flags/src/enterprise-flags.ts:42,280-289` | No real-model eval gate (the flag's own description says tutors must stay OFF until one exists); no lesson-run trace viewer or replay UI; no experiment/assignment system |

### Milestones M0–M7

| Milestone | Grade | Most load-bearing citation | Note |
|---|---|---|---|
| M0 Discovery + contracts | **PARTIAL** | The tutor/lesson/mock inventory the plan asks for largely exists as the Correction Initiative audit: `docs/adaptive-learning/adaptive-learning-audit.md` | This document set (see §c) is the remaining M0 deliverable; gates 1–5 need sign-off, not research |
| M1 Lesson runtime foundation | **PARTIAL** | Scripted lesson already completes, resumes, replays events, and fails safely without an LLM: `packages/lesson-shell/src/machine.ts` + fallback at `services/learning-svc/src/routes/lesson-shell.ts:624-632` | Missing: reteach branch, unified event spine for services/, trace viewer, binding envelope |
| M2 Learner + adaptation engine | **PARTIAL** | Objective/access separation is built and enforced: `packages/pedagogy/src/adaptive/types.ts:126-162`; planner wired on every lesson prepare | Missing: misconception model, unified SkillState of record (BKT flag-gated OFF; sequencer reads session JSONB) |
| M3 Bounded agent orchestration | **PARTIAL** | Agent loop with validation retry, quality gate, typed fallback: `services/ai-svc/src/ai_svc/agent/loop.py:84-139` | The whole stack is unwired to any lesson runtime; no agent quartet; no per-request LLM timeout; no golden evals against a live model |
| M4 Shared lesson shell | **PARTIAL** | Web: one shell, 14 skins, structure never changes (verified against `packages/lesson-shell/src/registry.ts` + `LessonShellClient.tsx`) | Mobile: **MISSING** — beat-runner protocol, no shell client (`apps/mobile/src/screens/TutorStage.tsx:12`) |
| M5 Production vertical slice | **MISSING** | Exactly one authored template per tutor (`packages/lesson-shell/src/templates/` — 14 tutor scripts + homework); no per-objective library, no Grade-4 ELA slice, no educator replay | The definition-of-done ("no MOCK/placeholder path reachable") is also blocked by §d items |
| M6 Scale by capability family | **MISSING** | Persona and pedagogy are fused in prompt layers (ai-svc `TUTOR_PERSONAS` / `prompt_builder.py`) and re-declared in ~10 places (canonical list: `packages/billing-entitlements/src/tutors.ts`) | No persona/pedagogy templating separation exists; no parity matrix |
| M7 Controlled rollout | **PARTIAL** | Precursors exist: per-tenant flags + kill switches, budget ledger, Grafana dashboards, `agent_turns_total` metrics (`services/tutor-svc/src/agent/orchestrator.ts` via `@aivo/observability`) | Missing: experiment/assignment system, shadow-run tooling, real-model eval gate, drift monitoring |

---

## (b) The central architectural finding: three parallel lesson runtimes

The plan assumes one lesson runtime to be built. The repo has **three**, mutually unaware, with three different step vocabularies. Any signed architecture must say explicitly which one wins and what happens to the other two.

| Runtime | Where it runs | Step vocabulary | Live consumer? |
|---|---|---|---|
| **1. Lesson shell** (web stage) | `packages/lesson-shell` engine, executed identically by `services/learning-svc/src/routes/lesson-shell.ts` and the web-local BFF; rendered by `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` at `/learner/stage/[tutorId]` | 6 stages `ready/learn/guided/practice/show/reflect` × 10 `StepKind`s (`packages/lesson-shell/src/types.ts:20,23-35`) | **Yes — the live web learner experience.** Deterministic; the adaptive planner and all four `adaptive_*` tables hang off this path. Consults no agent. |
| **2. Beat runner** (mobile stage) | `apps/mobile/src/screens/TutorStage.tsx:12` → `useBeatRunner` (`apps/web/src/lib/tutor-stage/useBeatRunner.ts`, shared into mobile via path alias) → learning-svc sessions API slicing ai-svc prose through `services/learning-svc/src/services/stageplan-builder.ts` | teach/interaction beats; linear advance; canned encouragement on turn failure (`useBeatRunner.ts:206-210`) | **Yes — the live mobile learner experience.** No planner, no scaffold fading, no evidence rows, no resume UX (Correction Initiative R19). |
| **3. Tutor-svc agentic pipeline** (Wave E) | `services/tutor-svc/src/agent/orchestrator.ts` (session state, action policy, `SessionMachine` guard, `AgentLadder`, `tutor_decision_traces`, `tutor_session_evidence`) calling ai-svc `/api/ai/tutor-agent/turn` (`services/ai-svc/src/ai_svc/agent/loop.py`) | 10 `LessonBeatKind`s `welcome/goal/story/micro/example/guided/check/celebrate/progress/next` (`orchestrator.ts:51-61`) | **No.** Dark. Web and mobile call tutor-svc only for entitlements and homework. This is the closest existing implementation of the plan's layer 3, and nothing renders it. |

Consequences the plan must confront, spelled out:

1. **The plan's "bounded agents" are already built — on the runtime nobody uses.** The action set at `services/ai-svc/src/ai_svc/agent/actions.py:31-89` (`advance`, `remediate`, `switch_modality`, `insert_scaffold`, `offer_break`, `end_early`, `present_surface`, `say`) is a direct implementation of the plan's ADAPT/RETEACH semantics, with strict validation, one retry, a quality gate on learner-visible text, and a typed fallback (`loop.py:84-139`). The lesson shell — the runtime learners actually use on web — is 100% deterministic and consults none of it. The decision to sign is: **wire runtime 3's agent stack into runtime 1's state machine**, not build a fourth system.
2. **Mobile is a parity cliff.** Every adaptive guarantee the Correction Initiative built (planner, never-lowered target, scaffold fading, evidence rows, explainability) runs only on the lesson-shell path; mobile learners bypass all of it (audit R19). "Shared web/mobile shell" (plan layer 1, M4) is not a refinement — it is a port or protocol unification that does not exist today in any form.
3. **The three step vocabularies block a single `LessonRun`/`Step` model.** `StepKind` (shell), `StagePlanBeat` (beat runner), and `LessonBeatKind` (agent pipeline) are disjoint enums. Gate 2's canonical data model must pick one (the shell's zod-validated `stepSchema` is the strongest candidate — it is the only one with structural invariants and server-side scoring) and define migration/retirement for the other two.
4. **A fourth, dead vocabulary is a trap.** `packages/db/src/schema/lesson-runs.ts` defines `lesson_runs`/`lesson_interactions`/`lesson_parent_summaries` whose header (lines 1-20) references `apps/web-v2/lib/db/persistence/types.ts` — an app that does not exist (`apps/` contains only `help-center`, `mobile`, `platform-admin`, `web`; verified). Despite the name, **this table family is NOT the plan's `LessonRun`** — see §d.

---

## (c) Per-gate status (pre-code gates 1–5)

The five gate artifacts are drafted as this documentation set (the M0 deliverable this file belongs to). None is signed. Per the plan: "Coding begins only after the five pre-code gates are signed."

| Gate | Artifact (this directory / ADRs) | What the repo already supplies | What remains for sign-off |
|---|---|---|---|
| 1 • Learning contract | [01-learning-contract.md](./01-learning-contract.md) | The core promise is already policy-in-code: never-lowered target (`packages/pedagogy/src/adaptive/types.ts:128-129`), 13-field AccessPlan (`:146-162`), six honest mastery states (`:187-193`), required-accommodation never-fade, and the Correction Initiative's own contract doc `docs/adaptive-learning/tutor-agent-contract.md`. Overlaps R04, R05, R07. | Sign the state-machine extension (ADAPT/RETEACH), the "what an agent may never change" list, and the worked objective→evidence→adaptation→mastery example. Decide stage naming: the plan's 8 phases vs the persisted 6-stage enum (renaming breaks stored `lesson_sessions.session_data`; a mapping layer is the cheaper decision). |
| 2 • Canonical data model | [02-canonical-data-model.md](./02-canonical-data-model.md) | Most plan entities exist under other names — see the mapping table below. Migration 0151 tables are committed and written. Overlaps R02, R03, R16. | Sign the name mapping (alias vs rename), the `LessonDefinition`/`objective_id` entity (genuinely new), the `SafetyEvent` entity (genuinely new), retention rules, and the retirement plan for the dead `lesson_runs` family and the beat-runner tables. |
| 3 • Agent boundaries | [../adr/0003-bounded-agents-for-structured-adaptive-lessons.md](../adr/0003-bounded-agents-for-structured-adaptive-lessons.md) | Inputs/outputs, allowed tools, fallback, and per-level policy all exist for the one tutor agent (`services/tutor-svc/src/agent/orchestrator.ts:11-24`; `packages/tutor-sdk/src/agent-policy.ts`). The `plan` model tier is defined with zero callers (ai-svc tiering). Overlaps R10, R18. | Sign the quartet decomposition (or explicitly a single-agent-with-modes alternative), the binding envelope, per-request LLM timeouts (none exist in either gateway today — digest finding, spot-check pending), and human-override paths. |
| 4 • Evaluation system | [04-evaluation-system.md](./04-evaluation-system.md) | Scripted-model decision-pipeline evals across all 14 tutors (`services/tutor-svc/tests/agent-eval/`), red-team suites, FK-readability gate, RAI eval harness. Overlaps R18, R20. | The critical gap is **the real-model eval gate** — `packages/feature-flags/src/enterprise-flags.ts:280-289` states agentic mode "must stay OFF for a tutor until that tutor passes the real-model eval gate," and that gate does not exist in the repo. Sign golden-set contents, thresholds, and CI wiring. |
| 5 • Vertical slice | [05-vertical-slice-spec.md](./05-vertical-slice-spec.md) | The canonical Grade-4-target/Grade-2-delivery scenario already runs as an executable Postgres-backed integration test (`services/learning-svc/tests/golden-path-adaptive.test.ts`, per audit R20) — but at the service tier, on math, via the **generated** leveled-lesson path (ai-svc stubbed at the fetch seam; test title "leveled generation → skill walk → upward evidence") — not authored templates and not the ELA slice the plan names. Overlaps R09, R19. | Sign the lesson choice (plan says Grade-4 ELA informational text — no such lesson content exists), the zero-mock definition of done against §d, and educator replay/override scope (no lesson-run trace viewer exists). |

### Plan vocabulary → repo reality (the rename/alias map)

| Plan entity | Repo counterpart | Status |
|---|---|---|
| `LearnerProfile` | `learner_adaptive_profiles` (append-only versioned, `packages/db/src/schema/adaptive.ts:20-54`; typed as `LearnerAdaptiveProfile`, `packages/pedagogy/src/adaptive/types.ts:98-112`), plus legacy fragments (`learners`, `learner_profiles`, `brain_states`) | **EXISTS** (adaptive layer; written since commit `d6a4fa3` per gap-matrix R02) — adopt as-is, alias only |
| `SkillState` | `learner_skill_mastery` + `mastery_observations` (BKT, mastery-svc) | **PARTIAL** — exists but flag-gated (`AIVO_MASTERY_MODEL_ENABLED` default OFF) and not the sequencer's input; adopting it as the state of record is a decision, not a build |
| `LessonDefinition` | Authored templates in `packages/lesson-shell/src/templates/` + `generated_lesson_scripts` rows keyed by (tutor, skill, gradeTarget, deliveryLevel) | **PARTIAL** — content exists; a first-class per-objective entity with an `objective_id` an AI response could FK-bind to does **not** (objectives live inside jsonb) |
| `LessonRun` | `lesson_sessions` (+ `session_data.lessonShell` = `LessonShellState`) | **EXISTS** under this name-mapping. **Warning:** the table literally named `lesson_runs` is the dead web-v2 family (§d), not this |
| `Step` | `Step`/`stepSchema` (`packages/lesson-shell/src/types.ts:76+`), zod-validated with structural invariants | **EXISTS** |
| `EvidenceRecord` | `adaptive_mastery_evidence` (`adaptive.ts:98-128`) + `tutor_session_evidence` + `lesson_shell_events` | **PARTIAL** — three ledgers, no shared envelope or correlation key |
| `AdaptationDecision` | `adaptive_explainability_events` (`adaptive.ts:135-156`) + `tutor_decision_traces` | **EXISTS** (two ledgers; unification is a gate-2 decision) |
| `SafetyEvent` | Nearest: `rai_incidents`, audit events — model/item-scoped, not lesson-run-scoped | **PROPOSED** — a lesson-run-bound safety entity has no repo counterpart |
| ORIENT→ACTIVATE→MODEL→GUIDED→CHECK→ADAPT/RETEACH→INDEPENDENT→REFLECT/EXIT | `ready/learn/guided/practice/show/reflect` (`types.ts:20`) | **PARTIAL** — ~6 of 8 phases map; ACTIVATE and ADAPT/RETEACH have no counterpart anywhere (grep for reteach in `packages/lesson-shell` is empty per digest, consistent with `machine.ts` inspection) |
| Planner / Instruction / Assessment / Coach | Planner ≈ `planAdaptiveLesson` (deterministic); Instruction/Coach ≈ the dark tutor agent; Assessment ≈ `packages/lesson-shell/src/score.ts` (deterministic) + typed analyzers (math-recognizer, science-solver) | **PARTIAL** — capabilities exist scattered; the four-service decomposition is **PROPOSED** |
| Binding envelope (`lesson_run_id`, `objective_id`, `step_id`, `adaptation_reason`, `evidence_ids`, `policy_version`, model/prompt version) | Fragments only: `adaptive_lesson_plans.plannerVersion/profileVersion` (`adaptive.ts:70-71`), `lessonRunId` held session-side in tutor-svc (`orchestrator.ts:94`), `prompt_version` in ai-svc logs. `TurnResult` (`loop.py:84-90`) carries none of these fields | **PROPOSED** — no AI response anywhere carries the envelope today |

---

## (d) Mock/placeholder inventory relevant to the definition of done

The plan's vertical-slice DoD: "no MOCK, TODO, placeholder, or 'coming soon' path is reachable." The discovery digest inventoried learner-reachable fabrication paths; the following were **spot-checked directly in this reconciliation** (first block) or inherited from the digest with its own verification (second block). Two of the digest's write-fabrication findings (rows 2–3) were **re-checked against the current tree and found already remediated** — the digest snapshot predated the fix — which is itself a useful signal: the repo now enforces no-fabricated-success on writes via a CI guard, so the DoD's hardest class of violation (a learner seeing "done" for a write that never happened) is already closed for the `apps/web` API layer.

### Spot-checked in this session

| # | Path | What it fabricates | Learner-reachable? |
|---|---|---|---|
| 1 | `packages/db/src/schema/lesson-runs.ts:1-20` | Table family (`lesson_runs`, `lesson_interactions`, `lesson_parent_summaries`) whose header references `apps/web-v2/lib/db/persistence/types.ts` — **no `apps/web-v2` exists** (verified: `apps/` = help-center, mobile, platform-admin, web). Written only by seed scripts; read by parent/admin dashboards, which can therefore display seeded fixture lesson counts the real runtime never updates. The `tutorAgenticMode` flag description (`enterprise-flags.ts:285`) also references the phantom `apps/web-v2`. | Indirectly — parents/admins see fixture-fed numbers |
| 2 | `apps/web/src/lib/api/index.ts:527-533` | **Already remediated — no longer a fabrication.** The discovery digest flagged `uploadHomework` as fabricating a READY assignment; the current tree returns a typed `unavailable("TUTOR_SERVICE_UNCONFIGURED", …, "AIVO-TUTOR-503")` with an explicit `// No fixture fallback` comment (`:532-533`). Writes are now guarded repo-wide by `scripts/check-api-no-fabricated-success.mjs` (see the header contract at `:520-522`). | No — fails loud |
| 3 | `apps/web/src/lib/api/index.ts:565-569, 579+` | **Already remediated — no longer a fabrication.** `purchaseShopItem`/`awardXp` now fall back to typed `unavailable("ENGAGEMENT_SERVICE_UNCONFIGURED", …)`; the `() => ({ purchased: true })` at `:568` is the **success adapter** applied to a real 2xx engagement-svc response, not an unconditional fabrication. Same CI guard as #2. | No — fails loud |
| 4 | `services/learning-svc/src/services/stageplan-builder.ts:84-87` | If ai-svc returns nothing usable, the mobile-path lesson becomes a single fabricated teach beat "Let's explore {topic}." — the lesson renders but teaches nothing | Yes — mobile beat path |
| 5 | `apps/web/src/lib/tutor-stage/useBeatRunner.ts:206-210` | Any failed tutor turn silently replaced with canned "Nice effort. Try the next step when you are ready." | Yes — every beat-path turn failure (incl. all of mobile) |
| 6 | `services/subject-brain-svc/src/services/misconception-store.ts:9+` | The misconception "store" is a hardcoded in-memory array of 6 regex-matched topic rules — no DB, no per-learner state | Indirect — this is the entire repo-wide misconception capability |
| 7 | `apps/web/src/server/services/progress/service.ts:232-236` | `exportTrace` returns a fabricated `export://trace/<learnerId>.json` URL (the TraceTab export button toasts success on it) | Educator-reachable |
| 8 | `apps/mobile/src/screens/TutorStage.tsx:18` | Hardcoded fallback `learnerId "liam"` when no signed-in user | Yes — mobile misconfig |

### Inherited from the discovery digest (verified there; not independently re-read here)

- `apps/mobile/src/components/TutorSurfaceRenderer.tsx:24-26` — mobile voice-response surface is a text input placeholder.
- `apps/web/src/server/services/integrations/egress-emit.ts:21` — analytics egress fabricates `egress://` URLs; no LRS/warehouse push exists.
- `ops/dashboards/responsible-ai.json` — panels query metric series (`ai_calls_total` etc.) that no service emits.
- `services/responsible-ai-svc/src/registry/store.ts` — model registry backed by in-memory seeded demo data in dev.
- `services/ai-svc/.../speech_buddy/` — deterministic planner stub, MockSTT default outside production, stub safety judge by default.
- `AIVO_FEATURE_GENERATED_LESSONS` default OFF in k8s means the default config serves the single authored on-grade script per tutor regardless of ability band (acknowledged in `docs/agentic-tutor-runtime-gap-audit.md` per digest) — not a mock, but the adaptive-content promise is dark by default. Ties to gap-matrix R09 ("default-ON decision" open).

**DoD implication:** the still-live items 4–5 sit directly on learner journeys the vertical slice will exercise (mobile lesson content, beat-path turn failure); both live on the beat-runner path (§b runtime 2), reinforcing that mobile unification is where the DoD is most at risk. Item 1 (the dead `lesson_runs` family) should be retired or reconciled before any entity named `LessonRun` ships, to avoid two tables with the same conceptual name where one is fixture-fed. Rows 2–3 are already closed (see above).

---

## (e) Recommended dependency-ordered backlog (genuinely missing work only)

Effort classes: **S** ≤ 1 sprint-person, **M** = 1–3, **L** = 3+. Order is dependency order; items in the same block can parallelize. Everything below is **PROPOSED** work; nothing here exists yet unless a PARTIAL base is cited.

### Block 1 — contracts (blocks everything; maps to M0/M1)

| # | Item | Effort | Milestone | Notes / dependencies |
|---|---|---|---|---|
| 1 | **`LessonDefinition`/`objective_id` entity** — a first-class objective table AI responses can FK-bind to; today objectives live inside jsonb (`adaptive_lesson_plans.targetStandard`, templates) | M | M1/M2 | Prereq for #2, #7. Decide relationship to `generated_lesson_scripts` keying and to curriculum-svc skills (#10) |
| 2 | **Binding envelope** — `lesson_run_id`, `objective_id`, `step_id`, `adaptation_reason`, `evidence_ids`, `policy_version`, model/prompt version on every AI response. Base: `plannerVersion`/`profileVersion` already persisted per plan row (`adaptive.ts:70-71`); `TurnResult` (`loop.py:84-90`) and `ContentResponse` carry none of it | M | M1/M3 | Needs #1. Extend `TurnResult` + generation responses + `lesson_shell_events` columns |
| 3 | **Retire/reconcile the dead `lesson_runs` table family** (§d item 1) and fix the two `apps/web-v2` doc references | S | M0/M1 | Do before the canonical `LessonRun` alias lands |
| 4 | **`SafetyEvent` entity** bound to lesson run/step (rai_incidents are model/item-scoped) | S | M1/M3 | Depends on #2's id scheme |

### Block 2 — runtime (maps to M1/M2)

| # | Item | Effort | Milestone | Notes / dependencies |
|---|---|---|---|---|
| 5 | **CHECK→ADAPT/RETEACH branch** in the lesson-shell machine: reteach-step insertion, branch-back, mid-lesson modality switch. Base: machine is pure/durable (`machine.ts`); only existing adaptation is challenge-trimming (`lesson-shell.ts:230-238`). Decide stage mapping vs rename (persisted enum — rename breaks stored sessions) | M | M1/M2 | Independent of agents — a deterministic reteach policy can ship first, satisfying M1's "fails safely without an LLM" gate |
| 6 | **Per-learner misconception model** — persistence linking learner + skill + misconception state/remediation history. Base today is 6 hardcoded regex rules (`misconception-store.ts:9+`) and free-text evidence notes | M | M2 | Feeds #7 (Assessment agent output) and the six-state evidence; overlaps gap-matrix R03/R07 failure-type routing |
| 7 | **Unified event spine for the services/ runtime** — one envelope + correlation key across `lesson_shell_events`, `adaptive_*`, `tutor_decision_traces`, mastery observations. The durable event_log/DLQ spine exists only in the apps/web BFF (digest, quality-plane) | M | M1 | Needed for replay (#12) and evidence_ids (#2) |

### Block 3 — agents (maps to M3)

| # | Item | Effort | Milestone | Notes / dependencies |
|---|---|---|---|---|
| 8 | **Wire the existing bounded agent into the lesson-shell runtime** — the plan's Planner/Instruction/Assessment/Coach mapped onto the existing action vocabulary (`actions.py:31-89`), tiering (the `plan` tier has zero callers), orchestrator guard/ladder pattern, and deterministic `score.ts` as Assessment's floor. This supersedes the dark tutor-svc beats consumer question — decide reuse vs retire in ADR 0003 | L | M3 | Needs #2, #5. Includes per-request LLM timeouts (none today) and generation idempotency |
| 9 | **Real-model eval gate + golden set** — the gate `enterprise-flags.ts:283-288` explicitly waits on; scripted-model corpus exists (`services/tutor-svc/tests/agent-eval/`), live-model quality gate does not | M | M0 gate 4 / M3 | Blocks any `tutorAgenticMode` enablement; CI wiring into `pnpm release:gate` |

### Block 4 — content and surfaces (maps to M4/M5)

| # | Item | Effort | Milestone | Notes / dependencies |
|---|---|---|---|---|
| 10 | **curriculum-svc integration into lesson prepare** — live sequencing walks in-repo `@aivo/skill-graphs` seeds; the jurisdiction-scoped catalogue (`services/curriculum-svc/src/curriculum_svc/routes/lookup.py`) is unused by the lesson loop; two unlinked taxonomies | M | M2/M6 | Also closes gap-matrix R04's 3-of-6 source hierarchy |
| 11 | **Per-objective lesson library** — beyond one authored script per tutor; authoring workflow + leveled variants under the quality gates that already exist (`lesson-script-generator.ts` triple gate) | L | M5/M6 | Needs #1, #10. The Grade-4 ELA informational-text slice is the first entry |
| 12 | **Lesson-run trace viewer + educator replay/override** — nothing renders `tutor_decision_traces` or lesson-run history today; the only viewer is the brain decision-trace tab, and its export is a fake URL (`progress/service.ts:235`) | M | M1/M5 | Needs #7 |
| 13 | **Teacher surface** — gap-matrix R12, the initiative's only MISSING grade: data written (`teacher_facing_summary`, evidence, plans), zero readers | M | M5 | Read API + roster panels for the six R12 concepts |
| 14 | **Mobile shell unification** — RN port of the ~30 web shell components, or unify mobile onto the lesson-shell contract; retire the beat runner. Zero lesson-shell references in `apps/mobile` today | L | M4 | The single largest parity item; closes gap-matrix R19. No lesson-shell package usage or RN shell components in `apps/mobile` — the only `lesson-shell` matches there are build-config boilerplate (`babel.config.js:27`, `metro.config.js:18`) and a contract test (`__tests__/contract.test.ts:193`) that asserts the beat runner runs *instead* of the shell |

### Block 5 — scale (maps to M6/M7)

| # | Item | Effort | Milestone | Notes / dependencies |
|---|---|---|---|---|
| 15 | **Persona/pedagogy templating separation** — personas re-declared ~10 places, fused with pedagogy in three prompt layers | L | M6 | Needs #8 stable; parity matrix as the release gate |
| 16 | **Experiment/assignment system + shadow runs + drift monitoring** — A/B membership is currently inferred from metric presence, not assigned | M | M7 | Needs #9 |

### Overlap with the Correction Initiative's 20 requirements

This plan and `gap-matrix.json` demand the same thing in at least these places — work items above should be tagged with both IDs to prevent double-booking: gate 1 ↔ R04/R05/R07; gate 2 ↔ R02/R03/R16; gate 3 ↔ R10/R18; gate 4 ↔ R18/R20; gate 5 ↔ R09/R19; backlog #5 ↔ R06 (the 8-stage model) and R07 (failure-type routing); #6 ↔ R03; #9 ↔ R18/R20; #10 ↔ R04; #12 ↔ R17 (teacher/learner readers); #13 ↔ R12; #14 ↔ R19; item "default-ON decision" for `generatedLessons`/`AIVO_MASTERY_MODEL_ENABLED` ↔ R09 and is a **sign-off decision, not engineering**.

---

## Decisions this document surfaces for sign-off

1. Adopt runtime 1 (lesson shell) as THE lesson runtime; wire runtime 3's agent stack into it; retire runtime 2 (beat runner) after mobile unification — or state an alternative in ADR 0003.
2. Alias-not-rename: map plan entity names onto existing tables (`LessonRun` → `lesson_sessions`, etc.) and add only the genuinely new entities (`LessonDefinition`, `SafetyEvent`, binding envelope columns).
3. Stage naming: translation layer over the persisted 6-stage enum rather than a migration of stored sessions; add ADAPT/RETEACH as new machine states.
4. Default-ON (or per-tenant) enablement plan for `AIVO_FEATURE_GENERATED_LESSONS` and `AIVO_MASTERY_MODEL_ENABLED` — without it the adaptive-content loop stays dark in production (gap-matrix R09).
5. The real-model eval gate is a prerequisite for any agentic enablement, per the repo's own flag metadata — fund it in M0/M3, not M7.
6. Vertical-slice subject: the plan specifies Grade-4 ELA informational text; no such content exists — confirm or substitute the math golden-path scenario that already has executable test coverage.
