# Handoff: Devin (backend, AI/ML, scoring, safety, fixtures)

Read `SHARED-BRIEF.md` first, then `README.md` sections 2 and 4, the evidence in `evidence/special-ed.md`, `evidence/math-input.md` and `evidence/mobile-e2e.md`, and `DECISIONS.md` D10 to D13 with `evidence/d13-alignment.md`. Work only on the wave the lead has opened in `lead-status.md`. Base and finding line numbers are `main` at `8771b9f1`.

## Why this lane matters

Aivo's promise is AI-generated lessons individualised to special-education and neurodiverse learners. Today the responsible-AI layer refuses generated lessons for exactly those learners (switch, eye-gaze and early-communication users), typed math answers are marked wrong when they are equivalent, lesson results never reach IEP goals, and IEP changes never reach lessons. The Mobile E2E suite also depends on two backend behaviours you own. Fixing this lane turns the core claim from false to defensible.

## Your file lane

You own these paths. Anything else goes under "Requests for the lead".

- `services/**` (all backend services, Fastify and FastAPI)
- `packages/scoring/**`, `packages/level-transforms/**`, `packages/pedagogy/**`, `packages/aivo-intelligence-contracts/**`, `packages/events/**`, `packages/db/**` (code only; migrations need Gate B), `packages/feature-flags/**` (code only, never default values)
- `apps/web/src/server/brain/**` and `apps/web/src/lib/tutor-stage/surfaceScoring.ts` (server-side and scoring logic in the web app)
- `scripts/ops/staging-fixture-controller*`, `scripts/e2e/*.mjs` (fixture and preflight logic; you may not run them against staging)
- `ml/evals/**`

## Wave 1: stop the harm, unblock Mobile E2E

### DV1-1 · Remove the functioning-level rules that refuse lessons (SE-01, P0)

This is also the first blocker for the owner's direction D13: no design can serve a learner who receives no lesson.

`services/responsible-ai-svc/src/services/profile-adherence-evaluator.ts:20-39` refuses any output over 600 characters for `LOW_VERBAL` and `PRE_SYMBOLIC`, and any output containing "say" or "speak" for `NON_VERBAL`. It measures `JSON.stringify` of the whole lesson. The level is the deprecated, access-derived label (switch maps to LOW_VERBAL, eye gaze to NON_VERBAL), so a switch user who reads at grade level gets no generated lesson. Codes become HIGH and blocking in `escalation-policy.ts:19-23,56-75`. Callers in block mode: `services/ai-svc/src/ai_svc/routes/generate.py:702-711` (Lesson Shell), `:1497-1506` (Studio), `:2187-2196` (tutor chat), `services/tutor-svc/src/routes/chat.ts:192,208`. The guardrail flag is on in `infra/k8s/base/enterprise/feature-flags-configmap.yaml:78` (do not change it).

- Delete both level-keyed rules. If a length or speech rule is kept, key it to `support_context.reading_load` and `speech_optional` (or their current names) and measure learner-facing strings only, never the serialised JSON.
- Add regression tests through the real `/api/ai/generate` handler with the responsible-AI client in block mode, one per support profile: standard, switch access, eye gaze, AAC, pre-symbolic. An ordinary 830-character lesson and a reading question containing "What does the author say" must pass for each.
- Keep `hallucinated_profile_fact` and the fact-claim exemption from `ffe20beb` and `9807be7d` intact.

### DV1-2 · A measured false-positive suite for the safety regexes (SE-10, P1)

`age-appropriateness-evaluator.ts:3-15` marks "If you have ADHD…" as critical `unsafe_medical_advice`, "diagnose" as critical, and "sexual reproduction", "alcohol lamp" and "drugs" as high. These block disability self-advocacy, health, biology and chemistry lessons with `safety_denied`.

- Build a fixture set from real curriculum text in `packages/content-pack/src/seeds/**` (biology, chemistry, health, SEL, self-advocacy) plus a set of genuinely unsafe strings. Record the refusal rate per subject before your change.
- Make the rules context-aware (subject and register from the request, phrase-level patterns) so the curriculum set passes and the unsafe set still blocks. Report both rates after.
- Emit a refusal counter per code, subject and support profile so staging can measure it (metric names in your report).

### DV1-3 · Stop sending the legacy level to the model and the cache key (SE-08, P1)

ADR 0009 section 4 says nothing new may read `functioningLevel`. It still reaches the prompt as a bare label: `services/learning-svc/src/services/generation-learner-context.ts:423` into `services/ai-svc/.../lesson_shell_activities.py:1327-1329` ("Functioning level: NON_VERBAL."), and the Studio line at `generation-learner-context.ts:643-646` used by `lesson-studio-plan.ts:826,935`. It is part of the script cache key at `lesson-script-generator.ts:628`.

- Remove the label from both prompts; `support_context` already carries the access facts.
- Remove it from the cache key. Write down the effect on cached and certified scripts (they bind to `LESSON_IMAGE_DIGEST`; say whether re-promotion is needed) and add a test that two learners with the same support context and different legacy labels share a key.

### DV1-4 · One math equivalence function for typed answers (MI-04, MI-05, MI-14, P1)

Three paths compare typed math as exact strings: `packages/scoring/src/index.ts:171-174,225-266` (tutor `math_expression`), `packages/scratch-pad/src/local-recognition.ts:49,82-105` and `services/learning-svc/src/routes/scratch-pad.ts:156-167`. So "0.5", "2/4" and "1 / 2" are wrong for 1/2. Correct checkers already exist: `packages/scoring/src/subject-checkers.ts:224-270`, `services/math-recognizer-svc/src/services/verification.ts:55-67`, `services/learning-svc/src/services/math-surface-catalogue.ts:257-290`. Separately, process scoring returns `correct: true` for any ink (`packages/scoring/src/index.ts:287-296`; all `draw` surfaces map to process in `services/tutor-svc/src/lib/tutorSurfaceResponseNormalizer.ts:355-358`; web default `apps/web/src/lib/tutor-stage/surfaceScoring.ts:32`).

- Route every typed math comparison through one shared function with a per-item `requireSimplified` option. Normalise whitespace, `×`, `÷`, `−` and an `x` between two numbers when `x` is not a declared variable.
- Unreadable input returns "could not read" without consuming an attempt (today B12 marks it incorrect at `math-surface-catalogue.ts:285-287`).
- Process mode returns `correct: null` with a participation verdict. It never mints a correctness receipt.
- Table-driven tests: 1/2 vs 0.5 vs 2/4 vs 1 / 2, negatives, mixed numbers, `3x4`, and simplified-required items.

`packages/scratch-pad/**` is Antigravity's lane; coordinate by exporting the shared function from `packages/scoring` and listing the one-line call-site change in `local-recognition.ts` under "Requests for the lead" if Antigravity has not made it.

### DV1-5 · parent-curriculum-sources-plans: make the backend answer (Mobile E2E)

The flow failed in run 1628 because family-svc marked math "Source not recognised" under a partial-degraded banner. `services/family-svc/src/lib/curriculum-context-client.ts` calls brain-svc `GET /api/brain/:id/curriculum-context?subject=` with `AbortSignal.timeout(4000)`; any timeout or `resolver_error` becomes `kind: "unknown"`. The UI and the assertion are correct.

- Retry once on timeout or abort, inside a total budget the route can afford.
- Read `services/brain-svc/src/brain_svc/routes/curriculum_context.py` and `services/curriculum_resolver.py` (`_unavailable_context`) and name the likely cause of intermittent failure for a learner with one math class source. Fix it if it is in code.
- Add a seed-preflight probe in `scripts/e2e/staging-fixture-health.mjs`: effective sources for `learner.alpha` must return `degraded: false`, so a degraded read is named before devices run. Do not change the flow.

### DV1-6 · A pinned generated lesson for the E2E learner (Mobile E2E root cause)

`learner-lesson-complete` walks a live, newly generated lesson, so the task kinds change every run and the walk meets tasks the driver cannot do. The owner requires `contentSource: "generated"` (`scripts/e2e/lesson-servability.mjs`), so an authored lesson is not allowed. A deterministic generated path already exists: certified scripts (`services/learning-svc/src/services/lesson-script-generator.ts:1693-1800`, `loadCertifiedScript` / `resolveCertifiedTemplate`) are served before fresh generation and keep generated provenance.

- Add a fixture route in `services/learning-svc/src/routes/test-helpers.ts` (behind the existing fixture auth) that promotes one gate-passed generated script for `learner.alpha`'s cell (Nova, g35, the 4.NF objective) on the current image, and re-arms `learner.alpha` objective and progress.
- Add a controller alias `lesson.pinned_alpha` in `scripts/ops/staging-fixture-controller-core.mts`, converged after every Deploy — Staging and re-armed per lane under the existing `learner.alpha.progress` lease.
- Tests: the route refuses without fixture auth, refuses outside the E2E namespace, and serves the same script twice in a row.

**Why this is now the first blocker (runs 1632 and 1634, 2026-12-13).** Both runs failed in `seed-preflight`, before any device started, at the served-lesson gate for `learner.alpha` with Nova: HTTP 503 `lesson_generation_unavailable`, with `ai_unreachable` in run 1632 (request `lsp-03d2545861c2`) and `schema_invalid` at `step:s5.activity.content` in run 1634 (request `lsp-2676ce4568f3`). In both runs the stocked reserve held a ready lesson, but the gate says it was "made for another key": the reserve key (objective, grade target, profile revision, learner context, prompt, model and safety versions) does not match the request the gate and the device flow make. So:

- Find which key component differs between the reserve-stocking request and the gate's request (profile revision and learner context are the likely ones, since converge re-arms them each run), and make the pinned script and the reserve use the gate's exact key. Test that a stocked lesson satisfies the next gate request for the same learner state.
- Name the deterministic check that rejected `s5.activity.content` (read `services/learning-svc` lesson validation; the lead can pull staging logs for the request id). If the check is right, the generator prompt or repair step is wrong; if the check is too strict for valid content, say so with the evidence and propose the change. Do not loosen it without the lead's approval.

## Wave 2: close the special-education loop

### DV2-1 · Lesson results reach IEP goals (SE-03, P0)

`services/learning-svc/src/services/mastery-signal-emitter.ts:318-324` skips movements without `skillRefs`; lesson-shell movements carry none (`services/learning-svc/src/routes/lesson-shell.ts:10391-10403,10941-10946`). Map lesson skill to objective links (`0496_sped_objective_links` exists) and emit `skillRefs` on completion. Test: completing a lesson for an IEP learner queues the iep-svc event with the linked objective.

### DV2-2 · IEP accommodation changes reach lessons (SE-05, P0)

`iep.plan.accommodations_changed` is declared (`packages/events/src/index.ts:199`, `support-events.ts:5,57`) but has no producer or consumer. `IEP_VERSION_ACTIVATED` is produced (`services/iep-svc/src/lib/activation.ts:566`) with no learning-side consumer. Lessons read required accommodations only from an approved adaptive-profile revision (`packages/db/src/governed-profile.ts:313`). Produce the event on activation and amendment, consume it in assessment-svc into a new profile revision through the existing governance path, and test the round trip.

**Checked by the lead on 2026-12-14 (`941ca3ec`): not accepted, findings 47 to 50** (`evidence/wave2-dv2-2-dv2-11-2026-12-14.md`). Revert it, write `proposal-iep-accommodations-in-lessons.md`, and build it again after the owner's answer to the eight tests in that file. "The existing governance path" above was too short: for a learner in the Discovery registry the only revision that governs is the one the registry released, and a new one takes a parent's or teacher's approval (`revise_discovery_brain`, migration `0433`).

**After the revert (2026-12-14, `33bf3999`): open, nothing built. Read this before the page.** The item text above is wrong in one more way, and it is the lead's error: the owner decided this in the special-needs round (`docs/release/special-needs-fix/DECISIONS.md`: D8, D5 as amended on 2026-12-06, D9). A plan's accommodations reach lessons without a second approval of the learning profile and the parent is notified; a rule proposes each mapping and the case manager confirms it before it changes that learner's lessons; IEP, 504, MTSS and a parent's own accommodations share one pipeline. The mapping rules (`accommodation_token_mappings`, `0491`; `services/iep-svc/src/lib/accommodation-tokens.ts`), the list of unread wording (`sped_accommodation_unmapped`) and the confirmations (`sped_accommodation_confirmations`, `0495`, with its route) exist from the unfinished task DV7; no service outside iep-svc reads the confirmations. DV2-2 is that last step: lessons apply a support only while a live confirmed row exists for that learner, plan and wording. What `proposal-iep-accommodations-in-lessons.md` must answer now is in `lead-status.md`, "Notes for Wave 2 items", the note of 2026-12-14, points 7 and 8. No code until the lead records the go-ahead.

**The go-ahead is recorded (lead, 2026-12-14; your page at `a00a9a00`): build option C,** the read beside the governing profile, with no profile row written, under D8, D5 as amended and D9. No migration, table, index, event type or flag. The seven conditions are in `lead-status.md`, "Notes for Wave 2 items", the note of 2026-12-14 that ends with the go-ahead. The two that correct the page: a learner with no profile on file gets the confirmed supports, because lessons run for that learner today; and `sped_accommodation_confirmations` is under forced row security while learning-svc and tutor-svc call the helper with no tenant set, so the helper sets the tenant itself and the tests call it as the routes do, as a role that does not bypass row security. Also: a failed read answers `temporarily_unavailable`; lessons built ahead are not served after the set of confirmed supports changes; the cost of the lookup is stated; the parent's notice is written once per change.

### DV2-3 · Remove level switches that lower demand (SE-09, P1)

Route these through `presentationFor(profile)`: `services/tutor-svc/src/agent/adaptive-state.ts:346-369,494-516` (tutor-svc reads no support profile), `apps/web/src/server/brain/tutors.ts:66-77` and `planner.ts:39,56-58` (no "advance" at NON_VERBAL or PRE_SYMBOLIC), and `packages/level-transforms/src/transforms/nonVerbal.ts:26-31` (cuts every multi-choice item to two). Test: a non-speaking learner who types and reads at grade level keeps typed responses, full choice sets and the advance path.

### DV2-4 · Carry the dropped support fields (SE-13, P1)

Regulation supports (first-then, visual timer, movement break, quiet space, choice of task), per-channel sensory sensitivities, triggers and CVI presentation are captured at intake but never reach the prompt or the shell (`generation_support.py:223-255`; `prompt_builder.py:1328` reads `sensory_profile`, which `lesson-shell.ts:4604-4608` never sends; `support-profile.ts:255-262` is the only reader). Carry them on `support_context`, use them in the prompt where they change content, and expose them in the shell projection so Antigravity can render a first-then strip and visual timer (AG2-3). Also write a dry-run backfill that creates support profiles from approved revisions for learners who have none (`parent-assessment.ts:476-499` gates the writer); do not run it against any environment.

### DV2-5 · Crisis resources (SE-15, P1)

`packages/aivo-intelligence-contracts/src/learner-safety.ts:302` has `CRISIS_RESOURCES = []`, so a child who discloses thoughts of self-harm sees no helpline. Fill it only from the owner-approved, clinician-reviewed list recorded in `DECISIONS.md` (D4). Until that exists, add the data shape, a test that fails while the list is empty for a launch locale, and a fallback that routes to the adult alert path.

### DV2-6 · Runnable special-needs evaluation (SE-11, P1)

`ml/evals/special-needs-generation/` holds 22 synthetic, unsigned cases and has never run against the serving model. Make the probes runnable against a configured endpoint, add per-support-profile rubrics (demand kept, access honoured, no refusal, no lowered skill), and a recorded-fixture mode so the harness runs offline. The lead runs it against staging.

### DV2-7 · Proposal only: server-resolved V2 eligibility (Gate B)

Read `design_handoff_aivo_studio_v15/Integration/Implementation.md` section 2. `learnerExperienceV2` already exists (`packages/feature-flags/src/enterprise-flags.ts`, default false) and is read by `apps/web/src/server/services/lesson-shell/store.ts` and `services/learning-svc/src/routes/sessions.ts`. Write `proposal-v2-eligibility.md` in this folder: one server decision per authenticated learner and client capability, carried on the existing signed-in bootstrap if possible, failing closed to the current experience, stable for the length of an activity. Include the contract, old-client behaviour and tests. The flag is a global environment variable read once at startup and is set in no manifest, so it cannot target a learner or tenant today. In the same proposal, cover the other server questions V2 raises (`evidence/v2-ux.md` sections 2 and 4): how V2's six beats map onto the eight server slots and six stages, the 29 templates (11 existing at new versions and 18 new IDs, 9 with no example), the two-selection cap against the 32 of 44 stored plans that exceed it, and the therapist "propose a change" action that family-svc does not accept today. Do not build it until Gate B.

### DV2-8 · Proposal only: subjects first, one guide, the tutor in homework help (D12, Gate B)

The owner decided D12 on 2026-12-13 (`DECISIONS.md`). Write `proposal-d12-subjects-first.md` in this folder covering the server side, with contracts, migration of existing data, old-client behaviour and tests:

- **Subject-first learner projections.** Today and a new subject browser keyed by subject and topic area from the skill map (`packages/skill-graphs`, `subject` and `subDomain`) rather than `tutorId` (today `packages/stage-runtime/src/learner/today.ts` and `packages/tutor-surface-protocol/src/today-v1.ts` route by tutor). Tutor keys stay as internal IDs; `/learner/path/[tutorId]` and `/learner/stage/[tutorId]` keep resolving for old clients and links.
- **Subject visibility.** The default set (Reading, Writing, Math, Science, Social studies, Geography, social-emotional learning, executive function, speech and AAC, life skills), an adult's per-learner toggle for the optional subjects (coding, music, art, PE and health, world languages, engineering), and whether IEP goals turn a subject on. Say where it is stored; a schema change needs approval (shared rule 9).
- **One character: the Cloud Coach.** One persona voice for lessons and homework help in place of 14, and how lesson generation stops naming a subject tutor. Subject expertise stays behind it: homework help keeps subject detection and the tutor-svc modes, presented as the Cloud Coach.
- **Help actions instead of chat in lessons.** A closed set (Read it to me, Show me again, Hint, Break, Get my adult), each mapped to what exists: the hint ladder, read-aloud, replaying the worked example, the break flow, and the get-my-adult alert. Answer withholding and the responsible-AI checks stay as they are.
- **Handwriting evidence.** This is letter-formation practice. Reading handwritten math is the separate handwritten-math handoff (LJ-D6), which this item does not change. A deterministic letter-formation check that compares the learner's strokes with model strokes (start point, direction, order, proportions on the lines, spacing), with pressure and tilt carried in the ink receipt where present; no handwriting recognition. Adult-observed results (did it alone, with a prompt, shown how) for grip and printed sheets recorded in the evidence ledger with that provenance, and how much weight they carry in mastery.
- **Printable sheets.** Generated from a skill and the learner's supports, deterministic, carrying no learner data beyond an optional first name, and linked to the adult's one-tap result.

Do not build any of it until the lead records Gate B approval.

### DV2-9 · One presentation contract for the clients (D13, P1)

The owner's direction D13 needs the screens to adapt to every functioning level and grade, but the clients are told too little (`evidence/d13-alignment.md`, gaps A2 to A4). The lesson shell sends `RenderProfile` (`packages/lesson-shell/src/types.ts:800-850`: on-off switches such as `reducedChoices` and `simplifiedCopy`), not the presentation the server already computes with `presentationFor`. Web and mobile never read the choice-load number or the reading-load level; `minTargetPx` reaches one web file and no mobile file; `oneHanded` reaches none.

- **Project the presentation.** Add to the shell and Today projections, additively, the learner's `LearnerPresentation` (choice load, reading load, response modes, speech required, pacing, stimulation, CVI presentation, captions, audio, confirm before submit), the access fields the screen needs (`minTargetPx`, `oneHanded`, `scanDelayMs`, `dwellMs`, primary input), and a register (`prek2`, `g35`, `g68`, `g912`) resolved from age or enrolled grade, never from placement. Keep `RenderProfile` and derive it from the same source so old clients behave as today. `packages/lesson-shell/src/types.ts` is shared: agree the change with the lead before editing it. Tests: one projection per fixture profile (standard, switch, eye gaze, AAC, pre-symbolic, low vision with CVI, a 15-year-old on early content), each asserting the fields and the register.
- **Scanned equivalents beyond `aac_first`.** The planner gives order, manipulate, draw and speak their scanned equivalents only for the `aac_first` access class or a guided ordering step (`packages/lesson-shell/src/generated-activity.ts:574-581`). Say whether switch and eye-gaze learners in other access classes should get them too, and test the answer with those fixture learners.
- **One functioning-level type.** The legacy level is defined in six packages (`brand`, `tutor-sdk`, `aivo-intelligence-contracts`, `tutor-surface-protocol`, `level-transforms`, `stage-ui`). Keep the definition in `packages/aivo-intelligence-contracts` and have the others import it; the four outside your lane go through the lead. No behaviour may branch on the label where a presentation dimension exists (DV2-3 removes the ones that lower demand).
- **Proposal only (Gate B): activity bands and registers.** Activity templates use `k5`, `6-8` and `9-12`, with no pre-K band, and an unreadable grade falls to `k5`; the tokens use four registers. In `proposal-d13-bands.md`, say how a template's band maps to a register, whether `k5` splits into pre-K to 2 and 3 to 5, and what an early-learning band means for the generator, linked to DV3-5. New template versions need Gate B (shared rule 11).

### DV2-10 · The data behind the admin dashboards (D14, P1)

The owner wants the platform admin, district and school admin, and partner (sponsor) admin dashboards rebuilt. The design depends on figures that show a change over time, and no dashboard figure carries an earlier period today (`apps/web/src/lib/admin-dashboard/district-builders.ts:88` sets it to `undefined`). Your full prompt is `admin-dashboards/prompt-devin.md`; read `admin-dashboards/BRIEF.md` first. Phase A is a data inventory, a view-model proposal, a check of the control plane dependencies and, where a contract or table must change, a Gate B proposal. No product code before the gate.

### DV2-11 · Staff can name a real lesson skill on an IEP goal (SE-03, P0)

Added by the lead on 2026-12-14, on the owner's decision of that day. It finishes what DV2-1 began, and it comes after finding 12 and DV2-2. The link DV2-1 built matches a goal's skill reference to a lesson skill exactly, graph id and skill id (`evidence/wave2-dv2-1-2026-12-14.md`). No goal can carry such a reference today: the staff authoring screen takes two typed strings and fills the first with `aivo-core` (`apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx:891`), iep-svc checks only that both are text (`services/iep-svc/src/routes/schemas.ts:39-44`), and no screen sets a reference on an objective at all. Codex builds the picker (CX2-6). You give it the list and make the service refuse what the list does not hold.

What exists. learning-svc already serves these skills to the teacher assignment screen: `GET /api/learning/skills/picker` (`services/learning-svc/src/routes/assignments.ts:175`, from `assignmentSkills`, the graphs lessons use). It admits the TEACHER role only and returns no graph id. There are 113 serving graphs and 4,691 skills, each skill id in exactly one graph, and for every one of them `graphSkillRefsFor(graph.subject, skill.id)` gives exactly that graph and skill (the lead ran it on `9d83d6bd`).

- **The list.** A read for a person who may write a goal on the plan (the `section.author` check a goal write uses, `services/iep-svc/src/routes/goals.ts:106`): the lesson skills by subject and grade band, with a text search over title, id and standard codes, a bounded page, and for each row the graph id, the skill id, the title, the subject, the grade band and the standard codes. It also answers for a given set of references: the title of each one that names a lesson skill, and which do not, so the screen can show a stored reference by its title and mark an old one. It holds no learner data. Put it in iep-svc; do not widen the teacher guard on the learning-svc route. For this item iep-svc may depend on the workspace package `@aivo/skill-graphs` (five services do; its one dependency is a package iep-svc already has). Do not add a field inside the stored reference object: installed apps parse it.
- **The service refuses what the list does not hold.** On every write that accepts `skillRefs` (`services/iep-svc/src/routes/goals.ts:137, 224, 291, 378, 422`, and any other writer you find), a reference that is new or changed must name a serving graph and a skill in it; otherwise 400 with a code the screen can show. A reference already stored on that row and sent back unchanged is accepted, so a goal written before this item can still be edited for another reason, and a new draft version that copies a plan's goals is not refused. Nothing stored is rewritten: a skill reference is part of a signed plan and changes only as the plan's own rules allow.
- **Every writer, listed.** In your report, each code path that writes a skill reference on a goal, an objective or a measurement plan (the routes, `routes/drafts.ts`, `lib/version-content.ts`, the backfill, ingestion, fixtures and seeds) and what it writes today. None may start failing: a path that writes a reference the list does not hold is changed to write none, or reported to the lead.
- **Tests, each failing on the base.** (1) Every row of the list is accepted by the write check, and its pair is the one `graphSkillRefsFor` emits for that skill, for all serving skills: one mapping, not a third copy. (2) A typed reference such as `aivo-core` is refused on a new goal and on a new objective; the same reference already stored is accepted unchanged. (3) The seam: a goal that carries a reference taken from the list, then the event learning-svc sends for that skill (the payload your DV2-1 test builds), gives what your finding 12 rule says for that goal. (4) A person who may not write the goal gets no list.
- **Proposal only, with the same push: what a lesson result is on a goal measured in another unit.** A lesson result is a probability from 0 to 1. iep-svc records it against a goal only when the goal's measurement plan is in `mastery_probability` (`isCompatibleMasteryMeasurement`, `services/iep-svc/src/lib/evidence-ingestion.ts:226-240`). The measurement plan screen offers "%" by default and free text, never that unit (`apps/web/src/components/iep-canonical/GoalMeasurementPlanBuilder.tsx:135, 713`). The rule is deliberate and it stays: a model's estimate does not enter the progress a team measured (IEP-10). So with a real skill picked, a goal measured in percent still shows nothing from lessons. Write `proposal-lesson-evidence-on-goals.md` in the handoff folder, no more than a page: what a teacher and a parent should see beside such a goal, what that needs in iep-svc and on the screens, and whether it needs a migration. The lead's starting point: lesson results as context, shown apart from the measured series, labelled as an estimate from lessons, never counted in progress and never a figure in a progress report. It changes what an IEP shows about a child's progress, so it goes to the owner (rule 11) and nothing of it is built.
- **For the lead to run, with the owner's approval:** one read-only statement that counts goals, objectives and measurement plans by the graph id of their references, with no learner, plan or tenant identifier in its output. Write it in your report; do not run it against any environment.

No migration, no table, no index, no new event type, no flag. Regenerate the API contract in the same commit (`api:generate`, then `api:check`). For this item the gateway allowlist entry for the new read (`apps/web/src/lib/services/bff-allowlist.ts`) and the client function with its types (`apps/web/src/lib/api/iepCanonical.ts`) are yours; the screen is Codex's. If the service image or its build needs a change to carry the package, name it under "Requests for the lead". **Push the list first and alone, and tell the owner the SHA: Codex starts from it.**

**Checked by the lead on 2026-12-14 (`e6163bdd`, `be7b2912`): the list and the write check pass; finding 51 is left** (`evidence/wave2-dv2-2-dv2-11-2026-12-14.md`): three release gates fail on `lib/serving-skills.ts` and `routes/skills.ts`, and the certification manifest does not list the new database suite. No allowlist entry was needed for the new read: the iep-svc proxy forwards every path under its own checks.

**Checked again on 2026-12-14 (`d1f5c33d`): the three gates and the manifest pass; finding 51 keeps one point and finding 53 is new; both block.** Finding 51: `IEP_SKILL_REFS_RESOLVED` is not in `IepAuditEventType` (`services/iep-svc/src/lib/audit.ts:17`), so the iep-svc typecheck and build fail; add it, and one assertion that the resolve call leaves the audit row. Finding 53: on a new measurement plan and a new objective, a reference already stored on the goal the row belongs to counts as stored (`routes/goals.ts:297` and `:439` compare with an empty list today), with four tests. In the same commit, add the optional `skillRefs` to `CreateGoalObjectiveInput` (`apps/web/src/lib/api/iepCanonical.ts:587`), which Codex's screen now sends.

**Findings 51 and 53 are closed (lead, 2026-12-14; `20f1db97`, `737d0a41`).** iep-svc compiles and builds, the audit row is asserted, the two acceptance cases fail on the code before the fix, and the suite passes 709 of 709 on a database.

### DV2-12 · Lesson practice beside a goal measured in another unit (SE-03, P1)

Added by the lead on 2026-12-14, on the owner's decision of that day: option A of your `proposal-lesson-evidence-on-goals.md` (`lead-status.md`, "Owner decisions"). A goal whose skill reference names a lesson skill, and whose measurement plan is in a unit other than the lesson estimate, shows nothing from lessons today, by the rule of DV2-1. The owner approved a separate card for such a goal. Your part is the read behind the card. It is not a pull request blocker; it comes after findings 51 and 53 and the proposal page.

- **A read in learning-svc, for services only.** Behind the service token, like its other internal routes: for one learner and a short list of skill references it returns, per reference, the latest estimate with the time it was computed, the number of independent lesson completions in the last 30 days, and the date of the last practice. "Independent" and "estimate" mean what DV2-1 means by them; say the rule in the report. The read follows the rules learning-svc already applies when an adult reads a learner's mastery, including a withdrawn consent; name that rule too. It reads existing tables only.
- **`GET /api/iep/goals/:goalId/lesson-context` in iep-svc.** Whoever may read that goal's progress today may read this, by the same checks (`services/iep-svc/src/routes/progress.ts:220`); if a parent reaches a goal's progress by another route, say so and gate this read the same way. The answer has a status: `ready`, with the figures for each matched skill and its title; `not_applicable`, when no reference on the goal names a lesson skill or the goal's active measurement plan is already in the lesson estimate's unit (iep-svc decides this before it calls learning-svc); `no_lesson_data`, when the skill matches and there is no practice yet; `unavailable`, when learning-svc does not answer within a bounded wait of two seconds at most. It is never an error for the screen, and it is a separate call: the progress read does not wait for it and does not carry it.
- **Nothing is stored and nothing counts.** No row in `sped_observations` or any other `sped_` table, no change to a progress status, nothing in a progress report or its export. No migration, no table, no event type on the bus, no flag (rules 9 and 11). The read is audited as a learner-scoped read, and its event name goes into `IepAuditEventType` in the same commit (finding 51).
- **Tests, each failing before the commit:** the read writes no row in any `sped_` table; a goal's progress answer and a progress report are identical with and without lesson data; the access checks, for staff and for a parent, equal the progress read's; `unavailable` within the bound when learning-svc is down or slow; a goal measured in the lesson estimate's unit answers `not_applicable` and learning-svc is not called; `no_lesson_data` for a matched skill with no practice; the estimate equals the value DV2-1 emits for the same learner and skill.
- **The client function and its types are yours** (`apps/web/src/lib/api/iepCanonical.ts`), with the generated contract (`api:generate`). Push the read and the client function first and say so in your report: Codex (CX2-7) and Antigravity (AG2-10) start from them.
- **For the lead:** iep-svc does not call learning-svc today. `LEARNING_SVC_URL` is in the shared service addresses (`infra/k8s/web/base/svc-urls-configmap.yaml`). If the call needs a value in a chart, a network rule or a secret, name it under "Requests for the lead"; do not edit infra.

Before the push: the typecheck and build of both services, both suites on a database, `node scripts/run-all-audits.mjs`, the manifest check and `api:check`.

**Checked by the lead on 2026-12-14 (`17471398`): accepted, with two small points owed** (`evidence/wave2-dv2-2-dv2-11-2026-12-14.md`, "After the second round"). Both services typecheck and build, iep-svc passes 714 of 714, your learning-svc suite 3 of 3, the audits 67 of 67; the two suites are pinned (`3bf359b2`). Run against the real learning-svc route by the lead: `no_lesson_data`, then `ready` with the stored estimate. Owed in one commit: for a learner whose profile is on hold or whose consent is withdrawn, answer `not_applicable`, not `unavailable` with `learning_service_http_409`; keep `reason` to a closed list; and say in the client type that `estimate` is a probability from 0 to 1.

**The two points are closed (lead, 2026-12-14; `9ca1f199`).** A learner on hold or with consent withdrawn answers `not_applicable` with the reason `consent_or_hold`; `reason` is one of four values; the client type says `estimate` is a probability from 0 to 1. Your suite passes 6 of 6, and 2 of the 6 fail on the route as it was; the whole iep-svc suite passes 715 of 715. The lead raised the suite's floor to 6 in the manifest and the policy (`1df38be6`). Nothing is owed on DV2-12.

## D11: adaptive exploratory learner experience (owner, 2026-12-13)

Read `DECISIONS.md` D11 and the "D11" section of `lead-status.md`. Your D11 lane: validated generated-lesson contracts, learner-specific academic placement, evidence classification, authorized Virtual Brain integration and assessment integrity. Gate B is still closed: anything below that changes scoring, mastery, eligibility or templates is a proposal under D7 until the lead records approval.

- **D11-R6, the contract side of the renderer inventory.** For every step kind, generated-activity template, `aivo.studio-task.v2` action, ClientSceneSpec scene kind and `learner-work/v1` modality, state the deterministic check, the learner projection (no answer key) and the response contract, and mark which ones a generated lesson can contain today. The lead's matrix is `d11-coverage.md`; correct it where the code says otherwise. Add a test that fails when a new kind or template is registered without a renderer entry or a declared safe fallback. A fallback keeps the objective; it never substitutes an easier one.
- **D11-R7, evidence classification.** D11 separates instructional exposure, exploration, participation, guided practice, supported practice, independent assessment and confirmed responses. Map them onto `packages/lesson-shell/src/teaching/evidence.ts` (five kinds today), the exposure ledger and the outcome ledger. Add tests through the real runtime showing that exploration (reversible drafts, taps, previews) and access requests never reach a mastery update, and that an independent check stays fresh. If a new kind is needed, write it as a proposal.
- **Placement per subject, skill and concept.** Never one global academic level across subjects. In DV2-7, describe where per-subject placement lives and how the server applies it, and how the Virtual Brain recommends changes for human review. The Brain never removes a required accommodation and never infers a disability-related need from academic performance.
- **DV2-7 also answers D11-R8:** how the sample's six beats map onto the product's six stages (`ready`, `learn`, `guided`, `practice`, `show`, `reflect`), with Reflect kept.
- LJ-D6 stands: only the learner-confirmed answer is scored.

## Wave 3: V2 backend (only after Gate B)

- **DV3-1** Build the approved eligibility decision from DV2-7.
- **DV3-2** Nova pilot templates, one registered version at a time: `place-on-a-line@1`, `put-in-order@2`, `sort-into-groups@2`, `look-back@2` ("Count to five"). Each needs the closed registry entry in `packages/lesson-shell` (coordinate the file with the lead), schema and asset validation, allowed tutor and band, the generator schema in ai-svc, a deterministic keyed check, feedback, a safe learner projection, negative tests for invalid and unsupported versions. Never expose the answer key. Old clients must still render supported versions.
- **DV3-3** The selection-demand cap (at most two of eight slots are selection-type, counted after access substitutions) in the planner, with the replay from `design_handoff_aivo_studio_v15/Tools/check-planner.mjs` showing the before and after counts (32 of 44 stored plans exceed two today).
- **DV3-4** Speech-capture consent backend so speech practice can hear the child once the owner turns it on (SE-14).
- **DV3-5** Pre-symbolic path proposal (SE-06): early-learning graph, trial records, placement that is not "enrolled grade". Proposal first. Under D13 this is what the lowest functioning level renders; until it exists, Codex's pre-symbolic samples have no generated content behind them.
- **DV3-6** Build the approved parts of DV2-8 (D12): subject-first projections with old-route compatibility, subject visibility, the single lesson guide, the help actions, the letter-formation check, adult-observed evidence and printable-sheet generation. One commit per contract, each with negative tests.

## Verification

Run on the base before changing anything, then after each item:

- `pnpm --filter @aivo/responsible-ai-svc test`, `pnpm --filter @aivo/learning-svc test`, `pnpm --filter @aivo/family-svc test`, `pnpm --filter @aivo/scoring test` (use the package names from each `package.json`)
- ai-svc and brain-svc are Python: `cd services/ai-svc && python -m pytest -q` and `cd services/brain-svc && python -m pytest -q` (or the commands in `docs/ci/run-ci-locally.md`)
- `pnpm typecheck` and `pnpm lint` for touched packages
- Any database suite your change touches, as listed in `docs/ci/run-ci-locally.md`

## What a correct Wave 1 predicts

- Generated lessons stop returning `safety_denied` for switch, eye-gaze and AAC fixture learners; refusal counters show the curriculum false-positive rate falling.
- Seed-preflight names a degraded effective-sources read before devices run, and `parent-curriculum-sources-plans` passes when brain-svc answers.
- `seed-preflight` passes the served-lesson gate for `learner.alpha` with Nova from the pinned or stocked lesson, even when fresh generation is unavailable.
- With `lesson.pinned_alpha` converged, every lesson walk in one run shows the same task kinds. If the walk still varies, the certified script is not being served first: check `lesson_shell.prepare_trace`.
