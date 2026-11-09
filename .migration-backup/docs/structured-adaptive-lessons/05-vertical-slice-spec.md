# 05 — Vertical Slice Spec (Gate 5)

> **Slice:** one Grade-4 ELA informational-text lesson, entered near Grade-2 access, scaffolding
> toward Grade-4 independent evidence, with educator replay and override. Zero mock content.
> **Plan anchor:** [plan.md](./plan.md) §"Five gates" row 5, §M5, and §"Definition of done for the
> first vertical slice".
> **Companions:** [00-plan-reconciliation.md](./00-plan-reconciliation.md) (backlog item numbers
> referenced below), [01-learning-contract.md](./01-learning-contract.md) (contract + DECISION D1),
> [02-canonical-data-model.md](./02-canonical-data-model.md) (entity aliases, binding envelope).
> **Builds on:** the Adaptive-Learning Correction Initiative
> ([docs/adaptive-learning/README.md](../adaptive-learning/README.md),
> [adaptive-learning-audit.md](../adaptive-learning/adaptive-learning-audit.md)) — this spec reuses
> its planner, evidence, and explainability machinery; it does not re-specify them.

**Status legend** (used throughout): **EXISTS** — verified in code this session, path cited.
**PARTIAL** — exists with a named missing piece. **MISSING/PROPOSED** — no repo counterpart; a
decision to be signed, not a fact.

Every `file:line` below was read in this session. Two claims were additionally verified by
executing the repo's built code (§a.3).

---

## (a) The objective: CCSS-ELA 4.RI.2

### a.1 The standard, from the repo's own skill graph

The repo's ELA skill graph carries exactly one Grade-4 informational-text skill, and it is the
right one for the slice:

| Field | Value | Evidence |
|---|---|---|
| Skill id | `ccss-ela.4.RI.2` | `packages/skill-graphs/src/seeds/ccss-ela-1-8.ts:114` |
| Title / lessonObjective | "Determine the main idea and supporting details" | `ccss-ela-1-8.ts:115` |
| Learner-facing description | "I can find the main idea of a text and the details that support it." | `ccss-ela-1-8.ts:116` |
| frameworkRef | `{ framework: "CCSS-ELA", code: "4.RI.2" }` | `ccss-ela-1-8.ts:119` |
| gradeBand | `"4"` | `ccss-ela-1-8.ts:118` |
| Prerequisites | `["ccss-ela.2.RI.2"]` | `ccss-ela-1-8.ts:120` |

### a.2 Prerequisite chain to Grade 2

The chain is a single hop, which is exactly the plan's north-star shape (Grade-4 objective,
Grade-2 entry point):

```
ccss-ela.2.RI.2  (grade 2)  "Identify the main topic of an informational text"
       │  prerequisites: []            ccss-ela-1-8.ts:63-71
       ▼
ccss-ela.4.RI.2  (grade 4)  "Determine the main idea and supporting details"
                                       ccss-ela-1-8.ts:113-121
```

Related informational-text skills in the same graph (not on the 4.RI.2 chain, but inside the
slice learner's [2..4] sequencing window and therefore visited by the skill walk):
`ccss-ela.3.RI.7` "Use illustrations and text together" (grade 3, prerequisite `ccss-ela.2.RI.2`,
`ccss-ela-1-8.ts:92-100`). Downstream, `ccss-ela.6.RI.6` lists `ccss-ela.4.RI.2` as its
prerequisite (`ccss-ela-1-8.ts:144-152`), so evidence produced by this slice feeds the graph
forward. The seed graphs are representative, not full-CCSS coverage (7 skills in the [2..4]
window of `ccss-ela-1-8`); that is sufficient for the slice.

How the target formalizes at runtime: `resolveCurriculumTarget` anchors `targetGrade` to the
**enrolled** grade regardless of the picked skill's band, and takes `standardCode` from the
skill's first frameworkRef (`packages/pedagogy/src/adaptive/curriculum-target.ts:53-59`). The
never-lowered guarantee and its four layers are already documented and CI-pinned by the
Correction Initiative (`docs/adaptive-learning/curriculum-target-resolution.md`;
`scripts/check-adaptive-no-bypass.mjs`, wired as `pnpm adaptive:no-bypass` at
`.github/workflows/ci.yml:64`, script registered at `package.json:73`).

### a.3 BLOCKER (new finding, verified by execution): the ELA tutor cannot reach this graph today

The lesson-shell prepare route hands the planner `identity.subject`, which for Sage is the shell
registry string **"Reading & ELA"** (`packages/lesson-shell/src/registry.ts:64`;
`services/learning-svc/src/routes/lesson-shell.ts:563`). The skill sequencer matches graphs by
`canonicalSubjectKey` (`services/learning-svc/src/services/skill-sequencer.ts:49-53`), whose alias
table (`packages/scoring/src/delivery-level.ts:128-174`) contains `"ela"`, `"english"`, `"reading"`,
and `"english language arts"` — but **not** `"reading & ela"`. The slugify fallback
(`delivery-level.ts:182-187`) therefore yields `"reading-and-ela"`, while every ELA seed graph
declares `subject: "ela"` (`ccss-ela-1-8.ts:21`) which canonicalizes to `"reading"`.

Verified by running the built packages in this session:

```
canonicalSubjectKey('Reading & ELA')  → "reading-and-ela"
canonicalSubjectKey('ela')            → "reading"
SEED_GRAPHS matching "reading-and-ela" → 0 graphs
SEED_GRAPHS matching "reading"         → prek-ela-foundations, ccss-ela-k, ccss-ela-1-8, ccss-ela-9-12
```

Consequences for every Sage lesson today, flag state irrelevant:

1. `pickNextSkill` returns `null` immediately (`skill-sequencer.ts:74-75`), so the planner's
   `skill` and `curriculumTarget` are `null` (`adaptive-lesson-planner.ts:93-118`).
2. The persisted plan's `targetStandard` falls back to the `"authored"` placeholder — framework
   `"AIVO"`, standardCode `"authored"` (`adaptive-lesson-planner.ts:232-243`). No CCSS anchor, no
   prerequisite bridge, ever, for ELA.
3. The per-subject delivery band is also missed: `resolveGradeTargets` looks up
   `delivery_levels[canonicalSubjectKey(subject)]` (`grade-target.ts:62-79`), i.e.
   `delivery_levels["reading-and-ela"]`, while baseline writers key that map through
   `deliveryLevelsFromThetas` → `"reading"` (`delivery-level.ts:195-205`). ELA resolution
   survives only via the global `delivery_level` (`grade-target.ts:81-83`).

The math golden path never sees this because Nova's shell subject is `"Math"`
(`packages/lesson-shell/src/registry.ts:53`) → `"math"`, which matches the four math graphs
(verified by the same execution). The Correction Initiative audit did not catch it either — its
canonical executable scenario is the math golden path (nova, `ccss-math.*` asserted at
`services/learning-svc/tests/golden-path-adaptive.test.ts:163,206`; named as THE canonical
scenario at `docs/adaptive-learning/adaptive-learning-audit.md:22`). This is delta **D1** below
and the first decision to sign.

### a.4 What Sage actually serves today

Sage has exactly one authored template: `sage.words-and-their-meanings.v1`, skillCode
`ELA.3.R.7` (context clues), difficultyBand `on_grade`
(`packages/lesson-shell/src/templates/sage.ts:12-16`). It is real, production-quality design
copy — but it is a **Grade-3 vocabulary** lesson, not a Grade-4 informational-text lesson. There
is no lesson content for 4.RI.2: no authored template, and generation is keyed off the
skill walk that §a.3 shows is dead for ELA. (An *assessment* item for the standard does exist —
`id 'ela.4.ri.2.main-idea-detail'`, `skillId 'ccss-ela.4.RI.2'`, seeded at
`packages/item-bank/src/seed-ela.ts:195` — but that is a check item, not a leveled lesson template.) **The slice's lesson content does not exist yet**
(reconciliation backlog #11; reconciliation decision 6 asked exactly this question — this spec
answers it: keep the plan's ELA subject and fund D1+D2 rather than substituting math, because the
math substitute would leave the plan's stated slice unproven; sign-off may decide otherwise).

---

## (b) Learner personas

Both personas are **PROPOSED seed rows expressed entirely in EXISTS machinery** — every field
below is a column/shape the runtime already reads. The seeding pattern is the golden-path test's
`seedCanonicalLearner` (`services/learning-svc/tests/golden-path-adaptive.test.ts:116-145`),
transposed from math to reading. Decision to sign (§g D-P): whether demo personas may be seeded
directly or must be produced by a real onboarding + IRT baseline run
(`adaptive-learning-audit.md` §R01) — the DoD's "every state has real data" favors the latter for
the final demo; seeded rows are acceptable for rehearsal.

### Persona 1 — "Amara", Grade 4, reading access at Grade 2, no accommodations

| Field | Value | Machinery it feeds |
|---|---|---|
| `learners.gradeLevel` | `"4"` | `packages/db/src/schema/learners.ts:30`; grade target (`grade-target.ts:90-98` fallback) |
| `learners.curriculumAlignment` / `brain_states.curriculumAlignment` | `{ grade_band: "4", delivery_level: "2", delivery_levels: { reading: "2" } }` | `learners.ts:40`; resolution at `grade-target.ts:56-83`. **Note:** until D1 lands, the `reading` key is missed for Sage and the global `delivery_level: "2"` carries the placement (§a.3 item 3) |
| `learner_profiles.subjectThetas` | `{ reading: -0.6 }` | θ ∈ [−1.0, −0.3) → offset 2 → delivery band 2 for an enrolled-4 learner (`packages/scoring/src/delivery-level.ts:91-114`) |
| `learner_profiles.baselineCompletedAt` | set | baseline gate at `lesson-shell.ts:483-484` |
| `brain_states.functioningLevelProfile` | `{ level: "STANDARD" }` | `packages/db/src/schema/brain.ts:41`; choice-count ceiling 4 (`packages/pedagogy/src/adaptive/access-plan.ts:51-57`) |
| `brain_states.activeAccommodations` | `[]` | `brain.ts:44` |
| `brain_states.approvalStatus` | `"approved"` | brain gate at `lesson-shell.ts:469-471` |
| Subscription | active premium | entitlement gate at `lesson-shell.ts:379-399` |

Expected resolved plan (deterministic, from `resolveAccessLevel`,
`packages/pedagogy/src/adaptive/access-plan.ts:87-224`): `languageComplexity: "2"`,
`readingDemand: "2"`, targetGrade `"4"` — the two-axis promise — with a persisted explainability
row "reading demand capped at grade 2" (`access-plan.ts:110-120`).

### Persona 2 — "Dele", Grade 4, reading access at Grade 2, required accommodations

Same enrollment/placement rows as Amara, plus:

| Field | Value | Machinery it feeds |
|---|---|---|
| `brain_states.activeAccommodations` | `["read_aloud", "frequent_breaks", "reduced_choices"]` | token → RenderProfile flag map at `packages/lesson-shell/src/adaptation.ts:51-76` (`readAloudAuto`, `breakReminders`, `reducedChoices`); access-plan audio trigger at `access-plan.ts:128-146` |
| `brain_states.functioningLevelProfile` | `{ level: "SUPPORTED" }` | choiceCount ceiling 3, visualSupport `"high"` (`access-plan.ts:51-57,150-152`) |
| `learner_profiles.frustrationTolerance` | `"low"` | breakPolicy `"frequent"`, stepSize ≥ `"small"` (`access-plan.ts:165-180`) |

The required-accommodation never-auto-fade contract these tokens ride on is already typed
(`packages/pedagogy/src/adaptive/types.ts:80-89`) and documented
(`docs/adaptive-learning/scaffold-fade-model.md`). Dele exists to prove the DoD's "answer by
supported modalities" and that accommodations render (read-aloud auto, reduced choices via each
step's `reduced` index subset, `packages/lesson-shell/src/types.ts:92`).

---

## (c) End-to-end walk, mapped to existing code

Route: web only (mobile is a signed decision, §d D6). Backend: learning-svc through the web BFF
proxy, with the in-process PGlite fallback for self-contained topologies — same engine, never a
fixture (`apps/web/src/lib/api/lesson-shell.ts:60-68`).

| # | Step | Status | Evidence |
|---|---|---|---|
| 1 | **Tutor card → stage.** Learner taps Sage on the stages grid; `/learner/stage/sage` renders `LessonShellClient` — never a bare chat | EXISTS | `apps/web/src/components/learner/StagesClient.tsx`; `apps/web/src/app/learner/stage/[tutorId]/page.tsx:24-28` |
| 2 | **Entitlement + usage gate**, server-side in prepare: `resolveSessionAccess` per (learner, tutor, subject); denial → explicit `subscription_needed` / `weekly_limit_reached` states; Free-plan weekly pool reserved at :732-756 | EXISTS | `services/learning-svc/src/routes/lesson-shell.ts:377-399`; bypass envelope `AIVO_ALLOW_UNGATED_TUTORS` at :377 (audit R15 flagged it; needs a prod guard) |
| 3 | **Setup gates**, each an explicit shell state (never a chat fallback): learner row, brain approval, baseline completion, resolvable grade | EXISTS | `lesson-shell.ts:369-373` (learner), :459-471 (brain), :473-484 (baseline), :487-494 (curriculum); state screens at `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:108-119` |
| 4 | **Adaptive plan** — `planAdaptiveLesson` runs on every lesson-mode prepare (CI-pinned, no bypass): curriculum target × 13-field AccessPlan × mastery evidence × prerequisite bridge × scaffold rung; persisted to `adaptive_lesson_plans` + `adaptive_explainability_events` | PARTIAL — machinery EXISTS (`lesson-shell.ts:552-583`, :704-724; `adaptive-lesson-planner.ts:85-198`; `packages/db/src/schema/adaptive.ts:61-156`) but for Sage the target/bridge/skill are `null` until D1 (§a.3) | verified by execution, §a.3 |
| 5 | **Leveled content resolution** — when delivery ≠ target (or the authored skill is mastered), `resolveLeveledTemplate`: cache → ai-svc generate → triple gate (quality gates incl. Flesch-Kincaid vs delivery level and AccessPlan choiceCount, strict `lessonSchema`, retirable cache status) → serve; ANY failure serves the authored template and logs `fallback_lesson_used` | PARTIAL — pipeline EXISTS end-to-end (`lesson-shell.ts:585-634`; `services/learning-svc/src/services/lesson-script-generator.ts:111-192`; `services/ai-svc/src/ai_svc/services/quality_gate.py:370,432-463,550-572`) but `AIVO_FEATURE_GENERATED_LESSONS` is default-OFF in prod (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:42`; ON in staging, `infra/helm/aivo-service/values-staging.yaml:80`), and with D1 unfixed the generated cell would target the authored `ELA.3.R.7`, not `ccss-ela.4.RI.2` (`lesson-shell.ts:598`: `skillCode = nextSkill?.skillId ?? selection.context.skillCode`) | |
| 6 | **Compose + scaffold** — deterministic composer applies the persisted rung 0–3: challenge softening, simple prompts, guaranteed another-way; render flags stay metadata so a guardian flag change re-renders the same script | EXISTS | `packages/lesson-shell/src/compose.ts:50-99`; rung source `lesson-shell.ts:636-652` |
| 7 | **Six-stage run** — durable `LessonShellState` in `lesson_sessions.session_data`; server-side scoring with the hint ladder (full/½/¼ credit, wrong#1 retry, wrong#2 solve-together); idempotent by (stepId, clientEventId); step-out-of-order 409 | EXISTS | stages `packages/lesson-shell/src/types.ts:20`; machine `packages/lesson-shell/src/machine.ts:96-106`; scoring `packages/lesson-shell/src/score.ts:1-19`; route `lesson-shell.ts:769-890` |
| 8 | **Support events** — hint / break (pauses the clock) / read-aloud / another-way / voice-fallback / chat, all appended to `lesson_shell_events` with client idempotency | EXISTS | `lesson-shell.ts:893-960`; schema `packages/db/src/schema/lesson-shell.ts:19-38`; event vocabulary `types.ts:371-392` |
| 9 | **In-shell chat** bound to the live session: the drawer calls the web brain turn with an Observation derived from durable shell state (attempts, hint level, miss streak, time-on-step) — not fabricated telemetry | EXISTS (web path) | `apps/web/src/server/services/brain/turn.ts:55-86`; the older canned `observationFromSignal` remains the no-session fallback (`turn.ts:34-43`) |
| 10 | **CHECK → ADAPT/RETEACH** — on a failed check, insert a reteach step / branch back / switch representation | MISSING — the only mid-lesson adaptation is trimming remaining challenge steps after 2 solve-togethers (`lesson-shell.ts:230-238`); a failed `isCheck`/exit step still advances (wrong#2 → support → `advance: true`, `score.ts:11-13`) and the lesson completes. Post-hoc response exists only across sessions: scaffold restore-fast (`lesson-shell.ts:1223-1258`) | delta D3; contract DECISION D1 in `01-learning-contract.md` §(b) |
| 11 | **Pause / resume / abandon** — 7-day resumable window, pause-aware clock, resume offer UI, cross-device by construction (state is server-persisted) | EXISTS | `machine.ts:15,63-69`; `lesson-shell.ts:963-994`, resume path :402-457; UI `LessonShellClient.tsx:121-148` |
| 12 | **Evidence at completion** — usage reconcile; brain mastery fold; BKT observations incl. `supported` flag; scaffold fade/restore + parent/teacher/learner explainability rows; six-state `adaptive_mastery_evidence` per (session, skill) with bridge-never-credits-standard; plan closure with `scaffoldEnd` | EXISTS (`lesson-shell.ts:997-1332`; classifier `adaptive-lesson-planner.ts:276-331`) — PARTIAL for ELA: until D1, `standardCode` on evidence rows is the `"authored"` placeholder, and BKT persistence needs `AIVO_MASTERY_MODEL_ENABLED` (default OFF, `adaptive-learning-audit.md:27`) | |
| 13 | **Summary** — one-payload `SessionSummary` persisted per completed session; read APIs for adult dashboards; honest `completeError` state on write failure (no fake celebration) | EXISTS | `lesson-shell.ts:1342-1355,1396-1428`; `packages/db/src/schema/lesson-shell.ts:79-99`; `LessonShellClient.tsx:158-169` |
| 14 | **Adult explainability reads** — `GET .../adaptation-explainability`, `.../progress-to-grade-level` (per-subject with/without-support counts, gap bands, latest target standard), `.../access-plan` (resolved live); parent card mounted | EXISTS — landed after the audit (commit `5ca0a69` per `docs/adaptive-learning/gap-matrix.json:168`) | `services/learning-svc/src/routes/adaptive.ts:91-370`, wired `services/learning-svc/src/index.ts:67`; `apps/web/src/components/parent/AdaptationExplainabilityCard.tsx:106`, mounted `apps/web/src/app/parent/learners/[learnerId]/page.tsx:65` |
| 15 | **Educator replay** — step-by-step replay of a run from `lesson_shell_events` + plan + explainability | MISSING — the data is written (schema above) and grep confirms the only readers of `lesson_shell_events` are its own writer route and the schema (`services/learning-svc/src/routes/lesson-shell.ts`, `packages/db/src/schema/lesson-shell.ts`); no teacher UI renders `teacherFacingSummary` (audit R12: the initiative's only MISSING grade) | delta D4 |
| 16 | **Educator override** | MISSING for the lesson runtime — precedents exist: brain decision-trace flag/override backend with RBAC + audit (`apps/web/src/server/services/progress/service.ts:217-230`) and UI buttons (`apps/web/src/components/progress/StandardsProgress.tsx:255-261`) — but the buttons pass a hardcoded trace id `"d1"` and the export button surfaces a fabricated `export://` URL (`progress/service.ts:235`), so the backend pattern is real while the viewer wiring is demo-grade; plus the parent approval flow for delivery-level changes (`RecommendationApprovalsCard`, audit R11). Nothing overrides an adaptive plan, scaffold rung, or serves a script retirement from a UI (retirement is a raw DB status update by design, `lesson-script-generator.ts:17-18`) | delta D5 |

---

## (d) Delta list — what must be built for the slice

Ordered; each item names its reconciliation-backlog anchor
([00-plan-reconciliation.md](./00-plan-reconciliation.md) §e) where one exists. Effort classes as
defined there (S/M/L).

| # | Delta | Status today | Backlog anchor | Effort |
|---|---|---|---|---|
| **D1** | **Fix the ELA subject-key mismatch** so Sage reaches the reading graphs: add `"reading & ela"` (and defensively `"reading and ela"`) → `"reading"` to `SUBJECT_KEY_ALIASES` (`packages/scoring/src/delivery-level.ts:128-174`), or change Sage's shell `subject` — either way pin it with a test asserting `graphsForSubject(SAGE_SHELL.subject).length > 0`. Blocks D2, the bridge, the standards anchor, and per-subject ELA delivery bands | New finding, verified by execution (§a.3) | not in backlog — slice-discovered | S |
| **D2** | **Leveled per-objective content for `ccss-ela.4.RI.2`**: either (i) generated — turn `AIVO_FEATURE_GENERATED_LESSONS` ON for the slice tenant (default-OFF in prod, `feature-flags-configmap.yaml:42`; the per-tenant override machinery exists in `packages/feature-flags`) and let the existing triple-gated pipeline fill the (sage, ccss-ela.4.RI.2, g4, d2) cell, with human review via `generated_lesson_scripts.status`; or (ii) authored — hand-write the leveled `LessonTemplate` pair under `lessonSchema`. The plan's zero-mock rule is satisfiable either way; (i) exercises more of the target architecture, (ii) removes LLM variance from the demo. Also requires the walk to *reach* 4.RI.2: seed or play mastery evidence (`masteryAfter ≥ 70`, `lesson-shell.ts:539-544`) for the in-window predecessors, since the sequencer is lowest-band-first (`skill-sequencer.ts:84-98`) and 4.RI.2 is eligible only once `ccss-ela.2.RI.2` is mastered (`skill-sequencer.ts:105-112`) — which is the pedagogy the demo should show, not bypass | MISSING (content); pipeline EXISTS | #11 (this is its named first entry); reconciliation decision 4 (flag enablement) | M |
| **D3** | **Reteach branch for the failed exit check**: deterministic policy first (no LLM needed) — on a failed `isCheck` step, insert the step's `anotherWay` representation + one parallel check item, or branch back to the guided stage; log it as a new `reteach_started` event and an explainability row. Requires the stage-mapping decision (translation layer vs enum migration) already posed as DECISION D1 in `01-learning-contract.md` §(b) and reconciliation decision 3 | MISSING (`lesson-shell.ts:230-238` trims only) | #5 | M |
| **D4** | **Educator replay view** over existing persisted data: a per-session timeline reader joining `lesson_shell_events` (ordered per-step events, `lesson-shell.ts:842-859` writes), `adaptive_lesson_plans` (target/access/bridge/rung), and `adaptive_explainability_events.teacherFacingSummary`. The learner-scoped read APIs at `routes/adaptive.ts:91-127` are the pattern to extend (add a per-session events read); the UI is net-new (teacher surface = audit R12, MISSING) | Data EXISTS, reader MISSING | #12, #13 | M |
| **D5** | **Educator override**: minimum slice scope — (i) flag a session/decision for review (reuse the flag/override backend pattern, `progress/service.ts:217-230`, extended to `adaptive_explainability_events` rows), (ii) set/pin the scaffold rung for a skill (writes `brain_states.scaffoldLevels`, the field the planner already reads, `lesson-shell.ts:568`), (iii) retire a generated script from the UI (sets `generated_lesson_scripts.status`, already honored by `dbScriptStore.loadActive`, `lesson-script-generator.ts:199-214`). All three writes must be audited; note `lesson-shell.ts` currently emits no hash-chained audit events (audit R15) | Precedents EXIST, feature MISSING | #12 | M |
| **D6** | **Mobile: signed out of scope for the slice.** Mobile renders the beat runner, not the lesson shell (`apps/mobile/src/screens/TutorStage.tsx:12,25`), with a hardcoded learner fallback `"liam"` (`TutorStage.tsx:18`); no lesson-shell package usage or RN shell ports in `apps/mobile` — the only `lesson-shell` matches there are a monorepo bundler alias (`apps/mobile/babel.config.js:27`), a build-config comment (`apps/mobile/metro.config.js:18`), and a contract test (`apps/mobile/src/__tests__/contract.test.ts:193`) that in fact asserts the beat runner (`useBeatRunner`) runs instead. Porting is backlog #14 (L, M4) and cannot land inside the slice without displacing it. The DoD phrase "pause/resume across devices" is satisfiable web-to-web (two browsers/machines — state is server-persisted); the demo must not claim mobile | Decision to sign | #14; reconciliation decision 1 | — |
| **D7** | **Scratch work: signed decision needed.** The DoD says "use scratch work", but `STEP_KINDS` has no ink/draw kind (`packages/lesson-shell/src/types.ts:23-34`); the stroke-level scratch pad lives on a separate surface (digest, clients §gaps). Options: (i) scope out of the slice DoD explicitly, (ii) embed the existing scratch-pad component in the shell chrome as a non-scored tool (S), (iii) add an ink step kind (M, touches schema + scoring). Recommendation: (ii) for the slice | MISSING in shell | not itemized in backlog (nearest: #14 parity) | S–M |
| **D8** | **Executable ELA golden path**: clone `golden-path-adaptive.test.ts` for (sage, reading): assert generation requested with `grade_target="4"` / `delivery_level="2"`, skill ids start `ccss-ela.`, band ∈ [2..4], distinct-skill rotation, and — new for the slice — a 4.RI.2 session whose evidence rows carry `standardCode="4.RI.2"` with `mastered_independent` at rung ≤ 1. Wire it into the same DB-gated CI job; extend `check-adaptive-no-bypass.mjs` to pin the D1 alias | MISSING | #9-adjacent (eval gate); CI pattern EXISTS (`.github/workflows/ci.yml:64`, `package.json:55,73`) | S–M |
| **D9** | **Demo-path mock sweep**: the DoD forbids any reachable MOCK/placeholder path. Known reachable-from-adjacent-surfaces items to fix or fence off the demo route: fabricated trace export URL (`progress/service.ts:235`, button at `StandardsProgress.tsx:259`), decorative journey rail on learner home, engagement fallbacks (`purchaseShopItem`/`awardXp`) — full inventory in `00-plan-reconciliation.md` §(d). The slice demo script (§e) touches none of them; CI-check the claim where possible | PARTIAL (inventory exists) | #3 + §(d) inventory | S |

Explicitly **not** in the slice (already exists, reused as-is): planner + explainability + evidence
persistence, scoring/hint ladder, pause/resume, session summaries, parent explainability card,
entitlement gates, deterministic generation fallback.

---

## (e) Demo script

Preconditions: personas seeded (or onboarded, per D-P) in a staging-topology tenant with
`AIVO_FEATURE_GENERATED_LESSONS=true` (already true in staging, `values-staging.yaml:80`) and
`AIVO_MASTERY_MODEL_ENABLED=true`; D1–D5 landed; 4.RI.2 cell content reviewed `active` in
`generated_lesson_scripts` (or authored). "Assert" lines are observable state — UI plus SQL/log.

**Act 1 — entry at Grade-2 access (Amara, session N: the 4.RI.2 lesson)**

1. Sign in as Amara → `/learner` → Stages → tap **Sage**.
   *Assert (UI):* stage loads with Sage identity tokens; welcome card shows the lesson objective,
   "why", and the "Made for you" chips; no chat input as the primary surface.
   *Assert (DB):* new `lesson_sessions` row `IN_PROGRESS`; `adaptive_lesson_plans` row with
   `plannerVersion='adaptive-planner/1'`, `targetStandard->>'standardCode'='4.RI.2'`,
   `targetStandard->>'targetGrade'='4'`, `accessPlan->>'languageComplexity'='2'`;
   ≥ 1 `adaptive_explainability_events` row ("curriculum target… objective stays on grade");
   `lesson_shell_events` has `lesson_started`.
2. Read the welcome card aloud (read-aloud control), advance to the warm-up.
3. Answer the guided step **wrong once**.
   *Assert:* hint[0] auto-revealed, no advance (`score.ts` wrong#1 rule); event
   `response_submitted` + `answer_incorrect`.
4. Answer **wrong again**.
   *Assert:* solve-together: correct answer highlighted, another-way opens, ¼ credit, advance
   enabled; event `scaffold_applied`.
5. On a practice step, tap **I'm stuck**.
   *Assert:* `/event hint_requested` returns ladder support text; `hintLevel` climbs in state.
6. Tap **Take a break**, wait, end break.
   *Assert:* events `break_started`/`break_ended`; `activeMs` did not accrue during the break
   (pause-aware clock, `machine.ts:53-61`).
7. **Exit and save** mid-lesson; sign in on a second browser/machine; reopen Sage.
   *Assert:* resume offer names the lesson and step ("keep going / start fresh",
   `LessonShellClient.tsx:121-148`); keep going resumes at the same `stepIndex`; events
   `lesson_paused` then `lesson_resumed`. This is the DoD's cross-device resume (web↔web, D6).
8. **Failure drill:** with ai-svc stopped, a second learner (or fresh prepare after cache clear)
   still receives a complete lesson.
   *Assert:* authored template served; log line `fallback_lesson_used` (`lesson-shell.ts:624-632`);
   no blank chat, no error page.
9. **Fail the exit check** deliberately (D3 landed).
   *Assert:* reteach branch inserts the alternate representation + parallel check instead of
   completing; events show the reteach; the re-check passes; lesson completes.
10. Complete the lesson.
    *Assert (UI):* summary screen with stars/mastery/next-up; if the completion write is forced to
    fail, the honest `completeError` retry screen appears — never a fake celebration.
    *Assert (DB):* `lesson_session_summaries` row; `adaptive_mastery_evidence` rows for the
    session's skills with `standardCode='4.RI.2'` on target-skill rows and `standardCode IS NULL`
    on any bridge rows; `adaptive_lesson_plans.scaffoldEnd` set; `mastery_observations` rows
    (BKT flag ON) including `lesson_step_supported` for solve-together steps.

**Act 2 — accommodations render (Dele, same lesson)**

11. Sign in as Dele → Sage.
    *Assert:* read-aloud auto-plays; choice steps render the `reduced` subset (≤ 3 choices);
    break reminders appear; the *same* objective and steps as Amara's script at the same
    stage structure — presentation differs, objective does not (RenderProfile-only
    personalization, `types.ts:179-195`).

**Act 3 — the arc: support fades toward independent Grade-4 evidence (Amara, sessions N+1, N+2)**

12. Play two more strong sessions (≥ 80% unaided, no solve-together).
    *Assert:* after the second, `scaffold_adjusted` event + explainability rows "support faded
    (rung R → R−1)… The goal stays the same." (`lesson-shell.ts:1236-1258`); the next prepare
    composes fewer supports (rung-driven, `compose.ts:64-99`); a 4.RI.2 evidence row reaches
    `mastered_independent` (classifier: ≥ 80%, 0 supports, rung ≤ 1,
    `adaptive-lesson-planner.ts:286`).
13. Parent view: `/parent/learners/{amara}`.
    *Assert:* `AdaptationExplainabilityCard` lists the target-choice, reading-demand-cap, and fade
    decisions in parent language; progress endpoint shows reading `gapBands`, with/without-support
    counts, and `latestTargetStandard` 4.RI.2 (`routes/adaptive.ts:130-255`).

**Act 4 — educator replay + override (D4, D5)**

14. Sign in as the teacher; open the learner's session replay.
    *Assert:* step-by-step timeline (prompt, response, verdict, hints, breaks, scaffold events)
    rendered from `lesson_shell_events`; plan panel shows target standard, access plan, bridge,
    rung journey; every adaptation row shows its `teacherFacingSummary` and evidence sources.
15. Override: pin Amara's scaffold rung up one for `ccss-ela.4.RI.2`; flag one adaptation
    decision for review.
    *Assert:* `brain_states.scaffoldLevels` updated; next prepare composes the pinned rung; both
    actions produce audit events; the flagged decision is visible in the review queue.

---

## (f) Slice acceptance checklist

Derived clause-by-clause from the plan's definition-of-done paragraph (plan.md §"Definition of
done for the first vertical slice") and the M5 release gate ("No stubs; learner completes end to
end; decisions are evidence-linked"). "Mechanical check" = an assertion a script/CI can run;
where none is possible today the check names the artifact that must create it.

| # | DoD clause | Status pre-slice | Mechanical check |
|---|---|---|---|
| 1 | Launch from the tutor card | EXISTS | Playwright: `/learner` → Sage card (`apps/web/src/components/learner/StagesClient.tsx:135` links `/learner/stage/{tutorId}`) reaches a `welcome` step — extend the existing `e2e/tests/adaptive-tutor-lesson-shell.e2e.spec.ts` |
| 2 | Contextual lesson opening | EXISTS | `lessonSchema` welcome-first invariant (`types.ts:146-148`) + prepare response carries `selectionRationale`; unit-asserted by schema parse in CI |
| 3 | Move through explicit phases | EXISTS | SQL: `lesson_shell_events` for the session covers ≥ 5 of the 6 stages via step outcomes; client stage roadmap renders `LESSON_STAGE_ORDER` (`useLessonSession.ts:102`) |
| 4 | Answer by supported modalities | EXISTS (tap/type/voice + typed voice-fallback) | SQL: `response_submitted` payloads with `inputMode IN ('tap','type','voice')` (`types.ts:344`); one `voice_fallback_used` event exercised in e2e |
| 5 | Use scratch work | MISSING in shell | D7 decision; if scoped in: e2e asserts the scratch tool opens and its use is event-logged |
| 6 | Receive evidence-based scaffolds | EXISTS | SQL: `scaffold_applied` events + `adaptive_lesson_plans.scaffoldStart/scaffoldEnd` + fade/restore explainability rows join to the session |
| 7 | Recover from service failure | EXISTS (generation + completion) | CI: golden-path stubs 503 all non-essential fetches and still completes (`golden-path-adaptive.test.ts:90-93` pattern); log assertion `fallback_lesson_used`; e2e forces completion failure → `completeError` UI |
| 8 | Pause/resume across devices | EXISTS (server-persisted; web↔web per D6) | Integration: pause on client A, resume on client B via `resumeSessionId`; events `lesson_paused`/`lesson_resumed`; 7-day window unit-pinned (`machine.ts:63-69`) |
| 9 | Complete an exit check | EXISTS (steps); reteach-on-fail MISSING | SQL: session outcomes include an `isCheck` step; D3 adds: failed check ⇒ `reteach_started` event precedes completion |
| 10 | Replayable educator summary | PARTIAL (summary EXISTS: `lesson_session_summaries` unique row per session; replay MISSING) | SQL: exactly one summary row per completed session (unique index `lesson_session_summaries_session_uq`, `lesson-shell.ts` schema :95); D4 adds: replay endpoint returns the full ordered event timeline |
| 11 | Every click works; no MOCK/TODO/placeholder reachable | PARTIAL | D9 sweep against the reconciliation §(d) inventory; grep-gate the demo routes for the known fabricated-URL and fixture fallbacks; `pnpm lessonrun:audit` (R3–R5 require real session/telemetry/complete writes, `package.json:55`) |
| 12 | Every state has real data | PARTIAL (personas decision D-P) | Demo tenant contains zero rows written by `seed-pilots.ts` fixtures for the dead `lesson_runs` family (reconciliation backlog #3); baseline rows produced by a real run if D-P signs "onboarded" |
| 13 | Auditable, evidence-linked adaptation decisions (gate 5 exit criterion) | EXISTS at plan level; per-response envelope PROPOSED | SQL: every `adaptive_explainability_events` row for the demo sessions has non-empty `evidenceSources` and all three audience summaries; the full `lesson_run_id/objective_id/step_id/evidence_ids/policy_version` response envelope is Gate-2/3 work (`02-canonical-data-model.md` §10), not re-scoped here |
| 14 | Zero mock or placeholder lesson content | EXISTS-able | SQL: served template is either authored (id in `packages/lesson-shell/src/templates/`) or a `generated_lesson_scripts` row with `status='active'` and a passing `qualityLog`; templateId prefix recorded in `adaptationsApplied` (`lesson-shell.ts:713-714`) |
| 15 | Objective anchored to Grade 4 while access adapts (north-star) | EXISTS mechanically post-D1 | CI: D8 golden path asserts `grade_target="4"` + `delivery_level="2"` on the generation request and `standardCode='4.RI.2'` on target evidence; `pnpm adaptive:no-bypass` continues to pin the planner call |
| 16 | Support fades to Grade-4 **independent** evidence | EXISTS | SQL: an `adaptive_mastery_evidence` row for `ccss-ela.4.RI.2` with `outcome='mastered_independent'` and `supportLevel ≤ 1` exists for the demo learner by session N+2 |

---

## (g) Decisions this artifact surfaces for sign-off

1. **D1 fix shape** — alias `"reading & ela"` → `"reading"` in `@aivo/scoring` vs renaming Sage's
   shell subject. (Alias recommended: the shell string is learner-facing copy; beyond the shell
   registry itself (`packages/lesson-shell/src/registry.ts:64`), one other non-test surface
   re-declares it — `services/brain-svc/src/brain_svc/services/adaptation_profile.py:30` — plus
   three references in that service's tests, `services/brain-svc/tests/test_adaptation_profile.py:52,229,387`.)
2. **D2 content mode** — generated (flag ON per-tenant + human review of the cached script) vs
   authored for `ccss-ela.4.RI.2`. Interacts with reconciliation decision 4 (default-ON plan for
   `AIVO_FEATURE_GENERATED_LESSONS` / `AIVO_MASTERY_MODEL_ENABLED`).
3. **D3 stage mechanics** — reteach as translation-layer states over the persisted 6-stage enum
   (per reconciliation decision 3 / `01-learning-contract.md` DECISION D1); deterministic policy
   first, agent-proposed reteach later (backlog #8).
4. **D6 mobile** — sign the slice as web-only; mobile parity remains backlog #14 (M4), and the
   demo script must say so out loud.
5. **D7 scratch work** — scope out, embed the existing scratch pad as a non-scored tool, or add an
   ink step kind.
6. **D-P personas** — seeded rows vs real onboarding + IRT baseline runs for the demo learners.
7. **Replay/override scope (D4/D5)** — accept the minimum viable set defined here (timeline
   reader; rung pin + decision flag + script retire) as satisfying M5's "educator replay and
   override", deferring the full teacher surface (audit R12, backlog #13) to M5+.
