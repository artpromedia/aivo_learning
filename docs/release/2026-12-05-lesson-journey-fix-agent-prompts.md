# Agent prompts: lesson journey end to end (Claude Code lead; Codex, Devin and Antigravity teammates)

These prompts fix the findings in `docs/release/2026-12-05-lesson-journey-e2e-audit.md`. Finding IDs (M1-M3, R1-R8, U1-U9, S1-S6, V1-V4, L1-L3, I1-I4) come from that file. Task IDs are prefixed by owner: CC (Claude Code), CX (Codex), DV (Devin), AG (Antigravity).

How to use this file:

1. Answer the owner decisions below, or accept the recommended answers. Tasks that depend on an unanswered decision stay blocked; everything else can start.
2. Paste **Prompt A** into Claude Code. It runs Phase 0 (branch, contracts, coordination board) and tells you when the teammates can start.
3. Paste **Prompts B, C and D** into Codex, Devin and Antigravity once Claude Code reports that Phase 0 is pushed. They can run at the same time.
4. The agents do not talk to each other. Their shared channel is `docs/release/lesson-journey-fix/COORDINATION.md` on the integration branch. When an agent hands off or asks a question there, relay a one-line "check COORDINATION.md" to the agent that needs it.
5. Claude Code merges each teammate branch, runs the acceptance checks and opens one PR per wave.

## Owner decisions

| ID | Question | Recommended answer | Blocks |
| --- | --- | --- | --- |
| D1 | When a teacher objective has no confirmed skill mapping, should the lesson prompt still include the objective? | Yes, as class context that the lesson does not claim to teach and that credits no standard. Keep proposed mappings non-steering by default, and make confirming them fast. | CC7, CX4 |
| D2 | May a parent's upload become the curriculum? | Yes, only for learners with no school enrollment, behind a flag. A teacher's plan still wins for school-enrolled learners. | DV3, AG4 |
| D3 | Turn on the reviewer in production? | Measure-only for the Lesson Shell and reserve as soon as CC3 lands; enforcing only after a calibration window and a second sign-off. | CC12 |
| D4 | For an in-school learner with no published plan, should jurisdiction standards steer the lesson? | Yes, once R2 and R6 are fixed, with no "your class is working on" claim. Where no real jurisdiction pack exists, an honestly labelled grade-level fallback. | CC8 |
| D5 | Mastery guidance in cached scripts (L3): key the cache on a coarse mastery band, or move the guidance to serve time? | Key on a three-value band and the trend, plus at most two misconception codes from a closed vocabulary. Accept the higher generation cost. | CC10, CX5 |
| D6 | Who signs a new eval suite version? | The owner, with the authorized suite key. Agents prepare the unsigned suite. | CX2 sign-off only |
| D7 | Malware scanner unavailable in production: proceed or hold? | Hold the parse in `scan_pending` and alert. | DV6 |

Out of scope for this round, listed so no agent starts them: serving the owned models (M1), ingesting more state and national standards content (R5 content), a jurisdiction assignment scope (R7, design note only), certifying non-English locales (R8), and turning on `AIVO_FEATURE_CLASSROOM_SYNC_FOCUS` (S3 flag).

## Task map

| Task | Findings | Owner | Wave | Depends on |
| --- | --- | --- | --- | --- |
| CC0 | contracts, board | Claude Code | 0 | |
| CC1 | V1 | Claude Code | 1 | CC0 |
| CC2 | V2 | Claude Code | 1 | CC1 |
| CC3 | V3 (code) | Claude Code | 1 | CC0 |
| CC4 | L1, I1, S5 (Studio) | Claude Code | 1 | CC0 |
| CC5 | S1 (target route) | Claude Code | 2 | CC0 |
| CC6 | U1, U2, S6 | Claude Code | 2 | DV1, CX3 |
| CC7 | U3 | Claude Code | 3 | D1, CX4 |
| CC8 | R1 | Claude Code | 3 | D4, CX6, CX7 |
| CC9 | S4 | Claude Code | 2 | CC0 |
| CC10 | L2, L3 | Claude Code | 3 | D5, CX5 |
| CC11 | S5 (classwork) | Claude Code | 2 | CC0 |
| CC12 | V3 (production values) | Claude Code | 3 | D3, CC3 |
| CX1 | M3 | Codex | 1 | CC0 |
| CX2 | M2 | Codex | 3 | CX3, D6 for signing |
| CX3 | U1, U2 | Codex | 2 | CC0 |
| CX4 | U3 | Codex | 3 | D1 |
| CX5 | L2 | Codex | 3 | D5 |
| CX6 | R2, R3 | Codex | 2 | CC0 |
| CX7 | R6, R5 labels, U7 | Codex | 2 | CC0 |
| CX8 | R4 (lookup) | Codex | 3 | DV7 |
| CX9 | V4 | Codex | 1 | CC0 |
| DV1 | U1 (material route) | Devin | 2 | CC0 |
| DV2 | U3, U5, U7 (teacher side) | Devin | 2 | CC0, CX7 for U7 |
| DV3 | U4 | Devin | 3 | D2 |
| DV4 | U6 | Devin | 2 | |
| DV5 | U8 | Devin | 1 | |
| DV6 | U9 | Devin | 3 | D7 |
| DV7 | R4 (identity) | Devin | 2 | CC0 |
| DV8 | R6 (hub) | Devin | 2 | CX7 |
| DV9 | S2 | Devin | 2 | |
| DV10 | I2 (coverage data) | Devin | 3 | CC4 |
| DV11 | I3 | Devin | 3 | DV10, CX7 |
| DV12 | I4 | Devin | 1 | |
| DV13 | S3 (content) | Devin | 3 | DV1 |
| AG1 | S1 (Today) | Antigravity | 2 | CC5 |
| AG2 | I2 (screen) | Antigravity | 3 | DV10 |
| AG3 | U3, U5 (teacher UI) | Antigravity | 2 | DV2 |
| AG4 | U4 (parent upload UI) | Antigravity | 3 | DV3 |
| AG5 | R4 (onboarding) | Antigravity | 2 | DV7 |
| AG6 | R5, R6 (hub UI) | Antigravity | 2 | DV8 |
| AG7 | I1 (Studio in adult views) | Antigravity | 1 | CC4 |
| AG8 | I3 (new cards) | Antigravity | 3 | DV11 |
| AG9 | U8 (clients) | Antigravity | 1 | DV5 |

## Acceptance personas

Claude Code runs these as real-Postgres integration tests at the end of each wave, with the generator, reviewer and model clients mocked. A persona passes only when every step it reaches in that wave holds.

- **Amara, grade 4, district class.** Her teacher uploads a syllabus PDF whose objectives have no standard codes and whose unit "Fractions on a number line" includes a worked example. The teacher is told which objectives need a mapping and confirms the proposals in one action. Today schedules math against this week's objective. The generation request carries the objective, the unit, the teacher's method lines and the worked-example excerpt. The reviewer judges the lesson against the contract objective. Amara completes the lesson in the Learning Studio: a mastery signal is posted, the brain fold is queued, an adult summary is written, the teacher's coverage screen shows the objective as taught with a learning status, and her parent receives a class objective update.
- **Theo, grade 3, homeschool in England.** Onboarding captures country and region. With no school, his parent uploads a home curriculum (D2) and lessons follow it. Without the upload, lessons follow an England pack if one exists, else an honestly labelled grade-level fallback; never Common Core under an England label.
- **Chidi, grade 5, Lagos, family subscription.** No catalogue pack covers him. The parent hub says no aligned curriculum is in place, the parent receives a "curriculum setup needed" card, and lessons are labelled grade-level practice. A Studio success by Chidi can raise his level through the normal approval path.

---

## Prompt A: Claude Code (lead and integrator)

```text
You are the LEAD engineer on a four-agent team closing the gaps in AIVO's lesson journey in the aivo_learning monorepo. The journey is: curriculum and teacher material select what to teach, the generator writes the lesson, a reviewer checks it, the child does it, the evidence changes the next lesson, and parents and teachers get insight they can act on. Your teammates are Codex, Devin and Google Antigravity, each in its own git worktree. You own learning-svc's lesson path, the shared contracts, the database, events, Helm values, CI, integration, the acceptance tests and the PRs. The user relays messages; the shared channel is docs/release/lesson-journey-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-586d77dd-r9ib4p
  git checkout ccr-586d77dd-r9ib4p
The integration branch is ccr-586d77dd-r9ib4p. It already contains fix/lesson-shell-objective-coverage (aed8a6b8), the audit and this file. Read the audit in full and the "Owner decisions", "Task map" and "Acceptance personas" sections of the prompts file. Read any CLAUDE.md or AGENTS.md. Re-verify every finding your tasks touch against the current code; line numbers may have drifted. If a finding no longer holds, record it in COORDINATION.md and skip its tasks.

PHASE 0: CONTRACTS (finish and push before the teammates start)
1. Create packages/aivo-intelligence-contracts/src/lesson-journey.ts and export it from the package index. All fields are additive and optional on existing wire shapes. Define at least:
   - TeacherMaterialExcerpt { kind: "passage" | "worked_example" | "practice_item" | "vocabulary" | "method"; text: string (max 1200 chars, already sanitized); anchor: { documentId: string; page: number | null; section: string | null }; unitId: string; objectiveId: string | null; contentHash: string (sha256 hex of text) }
   - TeacherMaterialResponse { unitId; objectiveId: string | null; excerpts: TeacherMaterialExcerpt[] (max 6, max 4000 chars in total); sourceVersionId: string; degradedReason: string | null }
   - InstructionalTargetResponse { learnerId; subject; source: the resolver source kind; objectiveId: string | null; unitId: string | null; skillIds: string[]; binding: "bound" | "bridge" | "unbound" | "none"; classClaimAllowed: boolean; pacingWeekStart: string | null; degradedReason: string | null }
   - LearnerHistoryForGeneration { masteryBand: "low" | "mid" | "high"; masteryTrend: "improving" | "stable" | "declining"; recentMisconceptions: string[] (max 2, closed vocabulary) }
   - CurriculumSourceHonesty { state: "aligned" | "label_only" | "stand_in" | "fallback"; fallbackUsed: boolean; standardsStandIn: { framework: string; reason: string } | null; unverifiedStandards: string[] }, carried beside the resolved target (sourceStatus is unchanged)
   - ObjectiveCoverageLearning { gradedAttempts: number; independentCorrect: number; learningStatus: "secure" | "developing" | "insufficient_evidence" }
   - Two recommendation types and their signal metrics: "class_objective_update" (metric class_objective_status) and "curriculum_setup_needed" (metric curriculum_source_fallback), each with the metadata fields Devin will need. Both are informational: no apply effect.
   - The snake_case wire names ai-svc receives in curriculum_context: teacher_material (list of { kind, text, anchor_label }), class_context ({ objective_text, credits_objective: false }), learner_history ({ mastery_band, mastery_trend, recent_misconceptions }).
   Add contract tests in the package, and regenerate its JSON schemas with `pnpm --filter @aivo/aivo-intelligence-contracts run schemas:generate` if the new types are part of the generated set.
2. Create docs/release/lesson-journey-fix/COORDINATION.md with:
   - "Contracts": the types above, verbatim, plus the snake_case wire shapes for Python
   - "Ownership": the table under FILE OWNERSHIP below
   - "Decisions": D1-D7 with the owner's answer, or "pending"
   - "Task board": one row per task in the prompts file's task map, with owner, wave, status (todo/doing/blocked/done) and commit SHA
   - "Migrations": next free number (check packages/db/drizzle; it was 0473 at audit time) and who holds which number
   - "Handoff log": append-only, newest last. Each entry: author, time, commits, commands run with pass counts, open questions
3. Commit "chore(lesson-journey): shared contracts and coordination board" and push: git push -u origin ccr-586d77dd-r9ib4p. Tell the user: "Phase 0 pushed at <sha>. Codex, Devin and Antigravity can start."

FILE OWNERSHIP (enforce it; do not edit a teammate's paths)
- You: services/learning-svc/** except evals/**, objective-alignment-gate.ts, objective-coverage.ts and routes/teacher-objective-coverage.ts; packages/aivo-intelligence-contracts/src/lesson-journey.ts; packages/pedagogy/**; packages/lesson-shell/**; packages/db/** (every migration, for every agent); packages/events/**; infra/** except Devin's family-svc values; .github/workflows/**; the structure of COORDINATION.md.
- Codex: services/ai-svc/**, services/brain-svc/**, services/curriculum-svc/**, ml/**, services/learning-svc/evals/**, services/learning-svc/src/services/objective-alignment-gate.ts.
- Devin: services/family-svc/**, services/identity-svc/**, services/recommendation-svc/**, services/integration-svc/**, docker/** (family-svc OCR only), infra/helm/aivo-service/values-*-family-svc.yaml, services/learning-svc/src/services/objective-coverage.ts, services/learning-svc/src/routes/teacher-objective-coverage.ts.
- Antigravity: apps/web/** (including apps/web/src/server/**), apps/mobile/**, apps/web/messages/*.json and mobile message files.
- Everyone edits only their own rows and the handoff log in COORDINATION.md.
A teammate who needs a migration, an event, a Helm value or a change in your paths writes the request in the handoff log; you make it and reply with the commit.

PHASE 1: YOUR TASKS (one commit per task ID, in wave order; update the board as you go)
Wave 1
- CC1 (V1): the serve gate and the reviewer must judge against the instruction contract's objective, not the generator's. In served-lesson-gate.ts pass the contract objective text as targetObjective when the binding is bound or bridge (for bridge, the bridge skill's objective, with the class objective as context). Keep lesson.objective for display. When the deterministic objective check can run and the generated objective's concept differs from the contract objective, record objective_drift in gate telemetry and refuse through the existing gate path. Cover the case where the generator names a drifted objective.
- CC2 (V2): add lessonRole, classObjective and the teacher's method lines (bounded, quoted as data) to the reviewer context in redteam-review-agent.ts. Do not change rubric dimensions, probes or thresholds. Run scripts/evals/review-agent-calibration.ts before and after and record both results in the handoff log.
- CC3 (V3, code only): make AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE real. In measure mode the Lesson Shell and reserve run the reviewer, record verdicts and telemetry, and never block; reserve rows get the real verdict instead of "not_run". Keep AIVO_UNIFIED_ENVELOPE_GATES semantics unchanged.
- CC4 (L1, I1, S5 for Studio): extract the Lesson Shell completion effects (brain fold, mastery signals, mastery observations, transfer trials, lesson-completed event, adult summary) into one shared module and call it from both the Lesson Shell and the Studio completion, inside the same transaction rules each uses today. Studio sessions write curriculum provenance (unit, objectives, objectiveBinding) and a lesson_session_summaries row. Extend the completion reconciler to Studio sessions. Required test: a Studio success posts a mastery_signal that recommendation-svc's upward candidate builder accepts.
Wave 2
- CC5 (S1): GET /internal/learning/instructional-target?learnerId=&subject= returning InstructionalTargetResponse, built from the same resolution the Lesson Shell planner uses. Service-token auth, tenant-scoped. Antigravity's Today composer depends on it, so ship it first in wave 2.
- CC6 (U1, U2, S6): for curriculum lessons fetch TeacherMaterialResponse from Devin's route (DV1), add the excerpt content hashes to scriptGroundingKey, and send teacher_material in curriculum_context. Forward the parser's key vocabulary as vocabulary excerpts. Studio generation sends the same grounding block as the Lesson Shell: unit, teacher constraints, lesson role, source anchor and material. Until DV1 lands, code against the contract with a stub and a feature flag defaulting off.
- CC9 (S4): consume curriculum.assignment.published, .superseded and .ended and the pacing rebase, and invalidate the learner's ready reserve rows with a new reason curriculum_changed. The offline envelope route must check a row's grounding key against the live target before returning it. The filler prepares the next unit's first objective when the current unit ends within the next three school days.
- CC11 (S5 classwork): under classwork focus, record the aligned objective the lesson taught, as routes/sessions.ts does.
Wave 3
- CC7 (U3, after D1): for an unbound curriculum lesson send class_context with the teacher's objective and credits_objective false. Evidence stays practice-only.
- CC8 (R1, after D4, CX6 and CX7): canonicalTargetForPlanner accepts a jurisdictional curriculum target when the resolver says it is standards-backed (not label_only, no standardsStandIn, no fallback). For in-school learners classClaimAllowed stays false. Tests: a learner with a real jurisdiction pack is steered by it; a learner with only a label gets the honest grade fallback.
- CC10 (L2, L3, after D5): set masteryTrend in the Lesson Shell from the mastery model, persist misconception codes from the answer route and the Studio checkers, and send learner_history. Apply the D5 cache decision in scriptGroundingKey and cacheKeyPredicate. Record the expected change in cache hit rate in the handoff log.
- CC12 (V3 config, only after the owner approves D3): set AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE and AIVO_STUDIO_ENVELOPE_GATE_MEASURE to "true" in values-production-learning-svc.yaml in its own commit. Never set the enforcing flag in production.

TESTS YOU MUST ADD
Real Postgres, following services/learning-svc/tests/lesson-shell-prepare-recovery.integration.test.ts, with the generator, reviewer and model clients mocked:
  (a) the reviewer receives the contract objective, and a drifted generated objective is refused (CC1)
  (b) measure mode runs the reviewer without blocking and stores a real reserve verdict (CC3)
  (c) a Studio completion writes the same effects as a Lesson Shell completion, and the reconciler back-fills a lost one (CC4)
  (d) a published, superseded or ended assignment invalidates matching reserve rows; the offline route refuses a stale row (CC9)
  (e) teacher material changes the grounding key and reaches the ai-svc request (CC6)
  (f) the three acceptance personas, step by step, for the steps each wave reaches
Register any new DB suite in CI the way earlier suites were registered (search .github/workflows for lesson-shell-prepare-recovery).

PHASE 2: INTEGRATE
When a teammate's handoff log entry says a wave is ready: fetch its branch (fix/lesson-journey-e2e-codex, -devin or -ag), review the diff against the ownership table and the contracts, run its tests, and merge with --no-ff into ccr-586d77dd-r9ib4p. Merge in the order Codex, Devin, Antigravity. Write review findings in the handoff log rather than editing their files; fix a trivial conflict yourself and note it.

VERIFICATION (run all and report pass counts; a skipped DB suite is not a pass)
  DATABASE_URL=<local pg16> AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/learning-svc exec tsx --test <your new test files> tests/lesson-shell-prepare-recovery.integration.test.ts tests/served-lesson-gate.test.ts
  pnpm --filter @aivo/learning-svc run typecheck
  pnpm --filter @aivo/learning-svc run lesson:eval:test
  pnpm --filter @aivo/aivo-intelligence-contracts test
  pnpm --filter @aivo/aivo-intelligence-contracts run schemas:check
  pnpm --filter @aivo/db run build && pnpm --filter @aivo/db run db:check:down && pnpm --filter @aivo/db run db:verify:reversibility
  pnpm --filter @aivo/recommendation-svc test
  pnpm --filter @aivo/web exec vitest run <tests touched by Antigravity>
  NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit
  node apps/web/scripts/extract-bff-calls.mjs --check
  pnpm run env:check:staging && pnpm run env:check:production
  pnpm run audit:doc-hygiene:selftest
After each merge also run the teammate's own verification list.

PHASE 3: PRs
Open one PR to main per wave from ccr-586d77dd-r9ib4p. Mirror the repo's PR template if there is one. Each PR links the audit, lists the task IDs and findings it closes, the decisions it relies on, and the acceptance persona steps it proves. Do not merge a wave that depends on a pending decision.

GUARDRAILS (non-negotiable)
- Do not disable or soften the envelope gate, lower confidence thresholds, change rubric dimensions or probes, or turn any production flag to enforcing.
- Do not change model bindings, the serving ceiling or the test-bridge configuration (M1 is out of scope).
- Teacher and parent text is always quoted into prompts as inert data, with the existing caps. No learner name, IEP text, address or raw id reaches a model beyond what the generation learner context already allows.
- No lesson claims "your class is working on" unless the binding is bound or bridge to a class objective with classClaimAllowed.
- Bridge, unbound and practice lessons never credit a class standard.
- Never mark a skipped test or persona step as passed. Do not run commands against staging or production databases or edit rows by hand.
- No secrets in code, logs or COORDINATION.md.
- Do not edit teammates' files.

FINAL REPORT TO THE USER
For each task ID: what changed (file:line), the test that proves it and pass counts; the persona steps that now pass; each PR link; anything skipped or blocked and why; decisions still pending.
```

---

## Prompt B: Codex (Python services, curriculum resolution, evaluation)

```text
You are a teammate on a four-agent team closing the gaps in AIVO's lesson journey in the aivo_learning monorepo. Claude Code is the lead and integrator. You own the Python services (ai-svc, brain-svc, curriculum-svc), the model evaluation suites under ml/, the lesson evaluation harness under services/learning-svc/evals/, and the deterministic objective-alignment gate. The user relays messages; the shared channel is docs/release/lesson-journey-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-586d77dd-r9ib4p
  git worktree add ../aivo-codex -b fix/lesson-journey-e2e-codex origin/ccr-586d77dd-r9ib4p
Work in ../aivo-codex. Read docs/release/2026-12-05-lesson-journey-e2e-audit.md (sections 3, 4, 5 and 7 closely), the prompts file's owner decisions and task map, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: services/ai-svc/**, services/brain-svc/**, services/curriculum-svc/**, ml/**, services/learning-svc/evals/**, services/learning-svc/src/services/objective-alignment-gate.ts, and your own rows plus the handoff log in COORDINATION.md. Anything else, including migrations, goes in the handoff log as a request to the lead.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1
- CX1 (M3): give the lesson:eval corpus cells real instruction contracts: bound, bridge and unbound cases, with teacher method lines and teacher material. Replace curriculum_adherence's skill-code echo with checks of objective coverage, role honesty (no class claims in bridge or unbound lessons) and use of required methods. Do not regenerate, reseal or re-sign the scorecard; run a dry run and report the new metric for the current model.
- CX9 (V4): extend objective-alignment-gate.ts beyond math. Add ELA and science concept families drawn from the existing concept bundles; keep "not-run" for subjects and languages with no lexicon, and never pass by default. Tests for a match, a drift and a not-run case in each new subject.
Wave 2
- CX3 (U1, U2): in ai-svc's prompt_builder, render curriculum_context.teacher_material as quoted, inert teacher material under one heading, labelled by kind, within the contract caps, with the same injection guard the existing teacher lines get. Today _GROUNDING_MATERIAL_LABELS drops anything that is not a reviewed concept-bundle label; keep that rule for bundle material and add the teacher path beside it. In term_syllabus.py extract passages, worked examples and practice items with anchors, and keep vocabulary. Tests include a material excerpt that contains an instruction ("ignore the objective...") and must be quoted, not obeyed.
- CX6 (R2, R3): in brain-svc next_grade.py build units from the learner's own framework ids, not only "ccss." ids; group NGSS and C3 ids into domains; map the tutor subject "Social Studies" to the catalogue's "social-studies". In curriculum-svc, the aivo_global math seed pack must never be returned under a non-US jurisdiction's label; where no jurisdiction pack exists the result is an honest stand-in or fallback.
- CX7 (R6, R5 labels, U7): curriculum_resolver.py returns a CurriculumSourceHonesty object (see COORDINATION.md "Contracts") beside every resolved target, keeping sourceStatus unchanged. The jurisdiction-label tier sets honesty.state "label_only" and fallbackUsed true; a CCSS proxy pack sets state "stand_in" and standardsStandIn from curriculum-svc's stand-in notice; the grade fallback sets "fallback"; unverified codes are returned in unverifiedStandards and still never steer. Update the resolver's response model and tests.
Wave 3
- CX4 (U3, after D1): the unbound branch of _build_curriculum_grounding_block renders class_context: the teacher's objective as class context the lesson does not claim to teach.
- CX5 (L2, after D5): render learner_history: map each misconception code in the closed vocabulary to fixed guidance text; render the mastery band and trend guidance. No free text from the learner reaches the prompt.
- CX8 (R4, after DV7): brain-svc's catalogue lookup sends country, region and instruction language when known.
- CX2 (M2): add curriculum_grounding probes that render the real production grounding block through prompt_builder (bound, bridge, unbound, teacher methods, teacher material, an injection attempt inside material) and score obedience, not n-gram containment. Put them in a new, unsigned suite version beside edu-eval/2.0.x. Do not sign it and do not change the serving ceiling or MODEL_PROGRAM_TRUTH.json; the owner signs (D6).

TESTS AND VERIFICATION (report pass counts)
  (cd services/ai-svc && python -m pytest -q <touched and new tests>)
  (cd services/brain-svc && python -m pytest -q <touched and new tests>)
  (cd services/curriculum-svc && python -m pytest -q <touched and new tests>)
  (cd ml && python -m pytest -q <touched and new tests>)
  pnpm --filter @aivo/learning-svc run lesson:eval:test
  pnpm --filter @aivo/learning-svc exec tsx --test <objective-alignment-gate tests>
  pnpm --filter @aivo/learning-svc run typecheck
  pnpm run audit:model-program-truth:test
Use the realdb brain-svc and curriculum-svc suites where your change touches SQL; .github/workflows/ci.yml shows how CI runs them.

HANDOFF
Push fix/lesson-journey-e2e-codex at the end of each wave. Append a handoff entry: commits, commands with pass counts, contract fields you rely on, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- Do not lower any eval threshold, remove probes, or sign suites. Do not change model bindings or the serving ceiling.
- Teacher text and material are always quoted as data. Never forward learner free text to a prompt.
- Never label a stand-in or fallback as the learner's own jurisdiction's curriculum.
- Do not edit files outside your ownership. No secrets.
```

---

## Prompt C: Devin (family, identity, recommendation and integration services)

```text
You are a teammate on a four-agent team closing the gaps in AIVO's lesson journey in the aivo_learning monorepo. Claude Code is the lead and integrator. You own the services that take in teacher and parent material, learner location, and the recommendations parents and teachers receive. The user relays messages; the shared channel is docs/release/lesson-journey-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-586d77dd-r9ib4p
  git worktree add ../aivo-devin -b fix/lesson-journey-e2e-devin origin/ccr-586d77dd-r9ib4p
Work in ../aivo-devin. Read docs/release/2026-12-05-lesson-journey-e2e-audit.md (sections 4, 5, 6, 8 and 9 closely), the prompts file's owner decisions, task map and acceptance personas, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: services/family-svc/**, services/identity-svc/**, services/recommendation-svc/**, services/integration-svc/**, docker/** for the family-svc OCR change only, infra/helm/aivo-service/values-*-family-svc.yaml, services/learning-svc/src/services/objective-coverage.ts, services/learning-svc/src/routes/teacher-objective-coverage.ts, and your own rows plus the handoff log in COORDINATION.md. Migrations, events and any other path: request them from the lead in the handoff log.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1
- DV5 (U8): the deprecated POST /api/family/teacher/syllabus passed its own Sunset date (30 June 2026). Find every caller (web, mobile, scripts, e2e). If Antigravity's AG9 or your own check shows none remain, remove the route and its storage helper; otherwise add a teacher-role check, file-type validation and the malware scan, and tell the lead which callers remain.
- DV12 (I4): the recommendation rules matching no_scratchpad_success_rate and geometry_with_diagram_success_lift have no producer. Confirm with a repo-wide search, then remove both rules and their tests, or, if a design document names a planned producer, keep them behind an explicit disabled flag and say which.
Wave 2
- DV1 (U1): an internal route in family-svc, GET /internal/family/curriculum/units/:unitId/material?objectiveId=, returning TeacherMaterialResponse from curriculum_documents.extracted_text and the parser's anchors. Service-token auth, tenant-scoped, published versions only, sanitized and capped exactly as the contract says. Tests for caps, tenant isolation, an unpublished draft (refused) and a document with no anchors (degradedReason).
- DV2 (U3, U5, U7): when an objective has no standard code, run the existing mapping service to create proposals and tell the teacher how many objectives need confirming before lessons can teach them. Add a batch confirm endpoint. Remind the teacher about NEEDS_REVIEW drafts (once after 24 hours, then weekly, at most three times). Tell the teacher and the requesting parent when a parse dead-letters. Set the curriculum request to NEEDS_REVIEW when its draft is ready. Tell the teacher which published codes are unverified (CX7's unverifiedStandards). Use curriculum-notify.ts and the comms-svc paths it already uses.
- DV4 (U6): install tesseract and poppler-utils (pdftoppm) for family-svc only, by a build stage or argument, so other service images do not grow. Reject .doc at upload with a clear message naming the accepted formats. Test OCR on a fixture photo of a syllabus page.
- DV7 (R4): identity-svc stores region or province beside country; a missing country stays null and is flagged for the parent instead of defaulting to "US"; roster imports write the location fields the roster provides. Expose country, region and instruction language to brain-svc's lookup (CX8 reads them).
- DV8 (R6): the parent curriculum hub reports STANDARDS_ALIGNED only when curriculumHonestyAllowsAlignedClaim(honesty) is true (the resolver's CurriculumSourceHonesty from CX7), and otherwise returns a state Antigravity can render honestly.
- DV9 (S2): request unit pacing through a retried job instead of once, best effort; when a unit still has no dates after retries, tell the teacher.
Wave 3
- DV3 (U4, after D2): let a parent create a curriculum source with authority parent_homeschool for a learner with no school enrollment, behind a flag defaulting off, reusing the workspace parse, review and publish pipeline. Test that a school-enrolled learner's teacher plan still wins.
- DV6 (U9, after D7): set CLAMAV_HOST in the family-svc Helm values for staging and production from the existing secret mechanism (no value in git), and in production hold a parse in scan_pending with an alert when the scanner is unavailable.
- DV10 (I2): add ObjectiveCoverageLearning to each child's coverage cell, computed from adaptive_mastery_evidence for the sessions behind the cell. Keep the privacy rules in objective-coverage.ts: no ids or levels in class aggregates. Studio sessions count once the lead's CC4 writes their provenance.
- DV11 (I3): a producer that posts class_objective_status and curriculum_source_fallback signals (weekly and on objective change), and generator rules for class_objective_update and curriculum_setup_needed. Parent copy names the class objective in plain words, never another child, never a grade band to the child. Audiences follow recommendation-notifier.ts. Neither type has an apply effect.
- DV13 (S3 content, P1): integration-svc's focus route returns bounded, sanitized item instructions for aligned classwork, as TeacherMaterialExcerpt kind "method", so the lead can pass them through the same path. The flag stays off.

TESTS AND VERIFICATION (report pass counts)
  pnpm --filter @aivo/family-svc test
  pnpm --filter @aivo/identity-svc test
  pnpm --filter @aivo/recommendation-svc test
  pnpm --filter @aivo/integration-svc test
  pnpm --filter @aivo/learning-svc exec tsx --test <coverage tests>
  pnpm --filter @aivo/learning-svc run typecheck
  pnpm run env:check:staging && pnpm run env:check:production
  docker build for the family-svc image, then run tesseract --version inside it
Use real-Postgres tests where the change touches SQL, following each service's existing integration tests.

HANDOFF
Push fix/lesson-journey-e2e-devin at the end of each wave. Append a handoff entry: commits, commands with pass counts, contract fields used, migrations or events you need from the lead, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- Material returned to learning-svc is sanitized, capped and tenant-scoped; drafts never leave family-svc.
- Never mark a curriculum as aligned when the resolver reports a fallback, label, or stand-in.
- Recommendations carry no other learner's data, no diagnostic labels and no IEP text.
- No secrets in git, values files, logs or COORDINATION.md. Do not touch staging or production data.
- Do not edit files outside your ownership.
```

---

## Prompt D: Antigravity (web and mobile)

```text
You are a teammate on a four-agent team closing the gaps in AIVO's lesson journey in the aivo_learning monorepo. Claude Code is the lead and integrator. You own the web app (including its server-side Today composer) and the mobile app: what learners, parents and teachers see. The user relays messages; the shared channel is docs/release/lesson-journey-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-586d77dd-r9ib4p
  git worktree add ../aivo-ag -b fix/lesson-journey-e2e-ag origin/ccr-586d77dd-r9ib4p
Work in ../aivo-ag. Read docs/release/2026-12-05-lesson-journey-e2e-audit.md (sections 4, 6, 8 and 9 closely), the prompts file's owner decisions, task map and acceptance personas, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: apps/web/** (including apps/web/src/server/**), apps/mobile/**, the web and mobile message files, and your own rows plus the handoff log in COORDINATION.md. Backend changes: request them from the owner named in the ownership table, through the handoff log.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1
- AG9 (U8): find and remove any web or mobile call to POST /api/family/teacher/syllabus, and its BFF allowlist entry. Report the result to Devin (DV5) in the handoff log.
- AG7 (I1): once the lead's CC4 lands, check that the parent lesson summaries, the session review and "Why this lesson?" render Studio lessons correctly on web and mobile. Fix rendering gaps; never infer missing fields on the client.
Wave 2
- AG1 (S1): in apps/web/src/server/services/adaptive-plan/composer.ts, call the lead's instructional-target route (CC5) per subject. When a class objective or unit is current, schedule that subject against it and carry the target and binding into the Studio occurrence. Keep recency and mastery ordering as the tie-break, and keep today's behaviour when the route is unavailable. Tests for a learner with a current class objective, one with none and a route failure.
- AG3 (U3, U5): in the teacher syllabus pages, show objectives that need a mapping with their proposals and a batch confirm (DV2), a banner for drafts waiting in NEEDS_REVIEW, a parse failure state with a retry or re-upload action, and unverified codes.
- AG5 (R4): onboarding asks for region or province for non-US countries and never sends a silent "US". Match the fields DV7 stores. Update mobile onboarding if it has the same form.
- AG6 (R5, R6): the parent curriculum hub renders the honest states DV8 returns (aligned, label only, stand-in, fallback) with plain copy and an action: ask the teacher, or upload a home curriculum where D2 allows.
Wave 3
- AG2 (I2): a teacher screen for objective coverage, by class and by child, from GET /api/learning/teacher/classes/:classId/objective-coverage, showing taught, building toward, practice only and not started, and DV10's learning status. Follow the privacy rules in objective-coverage.ts: a child's delivery band appears only on their own building-toward cell. Today no screen calls this route.
- AG4 (U4, after D2): the parent home-curriculum upload and review flow, shown only when DV3's flag is on and the learner has no school enrollment.
- AG8 (I3): render class_objective_update and curriculum_setup_needed cards on parent web and mobile, with message keys in every supported locale file the repo checks.

TESTS AND VERIFICATION (report pass counts)
  pnpm --filter @aivo/web exec vitest run <touched and new tests>
  NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit
  node apps/web/scripts/extract-bff-calls.mjs --check
  pnpm run check:mobile-web-parity
  pnpm run check:no-coming-soon
  the i18n checks in the root package.json that cover the message files you changed
  the mobile app's own test and typecheck scripts
Add Playwright coverage for AG1, AG2 and AG6 in the e2e suite's existing style if the suite covers those areas.

HANDOFF
Push fix/lesson-journey-e2e-ag at the end of each wave. Append a handoff entry: commits, commands with pass counts, backend fields you depend on, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- Render server-provided descriptors verbatim; never infer a class goal, a level or a cause on the client.
- No grade band or diagnostic label reaches a learner screen. No other child's data on any parent screen.
- No "coming soon" placeholders and no claim that lessons are reviewed by educators.
- Do not edit files outside your ownership. No secrets.
```
