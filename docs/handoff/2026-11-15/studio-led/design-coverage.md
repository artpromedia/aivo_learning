# Studio-led lessons for every lesson: coverage-first design

Checkout `/home/user/AIVO-LEARNING-ENTERPRISE-READY` at `91d1e9d7c`, read only. Paths below are relative to it. `git diff --stat 1245a23d7 HEAD` is empty for `packages/lesson-shell/src`, `packages/skill-graphs`, `packages/pedagogy/src`, `packages/scoring/src` and `skill-sequencer.ts`, so the gap report's selection numbers still hold. I re-ran them on this checkout with read-only scripts in `scratchpad/studio-led/` (`sim.mts`: `selectLesson` and `composeLesson` per skill; `kinds3.mts`: the tutor's studio generator per skill on a neutral host). Neither script runs the planner, the database or the post-compose guards.

## 1. The design in ten lines

1. Add one compiled lesson shape, `studio-lesson/v1`: welcome, the tutor's studio for the learner's own skill (it carries Learn, Try Together and Practice), one server-checked question, reflect.
2. Serve it whenever the objective names a skill that no authored lesson teaches and the tutor's generator attaches a studio for that skill. It goes before practice lessons and before the band pick, which today teaches a different skill.
3. The checked question comes from the tutor's own generator, as a new third task whose answer differs from every studio answer. It is sent as an ordinary `mcq` step, so the key stays on the server under the existing projection.
4. The item bank cannot be the main source: 18,609 of its 18,810 items are constructed responses with no machine key, and the importer will not load v3.
5. Chrono's 7 kinds accept several answers and have no single key. Chrono studio lessons are practice only (labelled "Not scored") until a Chrono check exists.
6. The planner's authored-only preference counts studio-servable skills, so plain launches on web and native reach those skills too, not only explicit `?graphSkillId=` links.
7. Kindergarten keeps its server-scored K packs. The studio for the pack's skill replaces the narration of the instruction phase in `KStageClient` and `KStageNative`. 324 of the 328 skills in the 16 K lesson packs get a studio.
8. Coverage becomes a committed ledger of 4,691 tutor-skill rows and 182 tutor-grade cells, recomputed by a unit test. It ratchets "studio teaches this skill and the check is server-held". The real prepare route samples it in the required coverage-matrix job.
9. Generated studios and checks reach staging behind per-tenant switches that default to off. Production serves a tutor's studio lessons only after a recorded review of that tutor's content.
10. Under this design the 4,691 skills split into 3,922 that get a studio for their own skill plus a server-checked question, 494 Chrono skills that get a practice-only studio lesson, and 275 that get no studio (248 have no topic-map row and 27 are refused). Today 193 skills are taught as the learner's own objective.

## 2. What the learner sees

### 2.1 Grade 4 Nova, skill `ccss-math.4.NBT.B.4` (multi-digit addition)

Today: the objective matches no authored lesson. With an exact-skill objective, `selectLesson` returns the unbound band pick `nova.comparing-fractions.v1`, a grade 3 lesson whose studio is `fraction_area` (sim.json; `select.ts:280-310`). The learner meets 11 steps with the studio at step 4, and the studio teaches fractions.

Designed, with `AIVO_FEATURE_STUDIO_LESSONS` on for the tenant:

| # | Stage | Web (`LessonShellClient`, `StepActivity`) | Native (`lessonShell.tsx`, `TutorStage.tsx`) |
|---|---|---|---|
| 1 | Get Ready | Welcome card, unchanged component | Same welcome step |
| 2 | Learn, Try Together, Practice | Nova's `place_value` studio, mounted by `StepActivity.tsx:216-247`: model beats, a guided task, the misconception claim, a reteach and a fresh task (`TeachingStudio.tsx:26`) | Native studio from the 14-tutor registry, mounted at `lessonShell.tsx:252-271` |
| 3 | Show What You Know | One `mcq` card with 3 choices from the check generator. The verdict comes from the server and shows in `FeedbackBanner` | Same step kind, already rendered natively |
| 4 | Reflect | Reflect card | Same |

The summary reads "Checked: 1 of 1" with "Not counted toward mastery yet" until Nova's check content is reviewed (section 5, D9). The "Ask Nova" drawer stays available as secondary help (`LessonShellClient.tsx:1552`), which is the D2 default. Entry differs by platform. Web reaches the skill by a plain launch, once the planner targets it, or by `/learner/stage/nova?graphSkillId=ccss-math.4.NBT.B.4` (`page.tsx:62-90`). Native has no `graphSkillId` entry (`TutorStage.tsx:1535-1545`; commit `bff85a779` says so), so it reaches the skill only through the planner. That is an existing gap, not a new one.

If the planner targets `ccss-math.4.MD.C.5` instead, Nova's authored grade 4 angle lesson still wins (`select.ts:188-221`). How it looks is the authored-lesson restructure (increment A1), which waits on D1 and D2.

### 2.2 Grade 8 Spark, skill `ngss.MS-PS3-1.g8` (kinetic energy); Spark has no authored lesson above grade 5

Today the learner gets `empty_curriculum / no_lesson_for_grade` (`lesson-shell.ts:3446-3458`). `docs/release/coverage-matrix.json` records spark grades 7 and 8 as `E`.

Designed: the same four steps as 2.1, with Spark's `energy_bar` studio at step 2 and a checked question at step 3. The Spark tutor page lists grade 8 as ready, because readiness reads the same rule (section 3.4).

For Chrono at grade 8, for example `c3.8.D2.His.5` with the `chrono-source-inquiry` studio, step 3 is left out. The lesson is `practice_only` and its summary reads "Not scored". The string exists: `apps/web/messages/en.json:6679`, "◌ Not scored".

### 2.3 Kindergarten Nova, K lesson pack `math-k-lessons-fall-2026`, skill `ccss-math.K.CC.B.5`

Today a plain launch by a K-band learner opens the K stage. Web asks `KStageSwitch` (`page.tsx:95-118`; `KStageSwitch.tsx:24-39`). Native asks the same eligibility route in `TutorStage` (`TutorStage.tsx:1535-1580`). tutor-svc serves eight activities per skill (`math-k-lessons-fall-2026.ts:10-15`): instruction (narration), guided, independent, match, formative check, reteach, transfer, summative. Every non-narration step is keyed and scored on the server (`k-lesson-steps.ts:312-330`). No studio code exists in `apps/web/src/components/learner/kindergarten/` or in `apps/mobile/src/components/kindergarten/`.

Designed, with `AIVO_FEATURE_K_STUDIO_TEACHING` on:

| # | Phase | Web (`KStageClient`, `KLessonStep`) | Native (`KStageNative`, `KLessonStepNative`) |
|---|---|---|---|
| 1 | instruction | Nova's `count_compare` studio for `ccss-math.K.CC.B.5` in place of the narration card (`KLessonStep.tsx:265`). Every caption is read aloud. Done sends the same narration answer as today, which always scores correct and counts nowhere (`k-lesson-steps.ts:315-316`) | Native registry studio, same call |
| 2-8 | guided ... summative | Unchanged. Still server-scored, with rubric review for the summative | Unchanged |

Learners at the `PRE_SYMBOLIC` and `NON_VERBAL` levels keep the narration step. This is a gated exception until a speech-language pathologist and a special-education specialist review studio presentation for them (section 5).

## 3. Code changes, by package and file

### 3.1 The selection path today (facts the design rests on)

- Prepare validates `objectiveGraphSkillId` against the tutor's graphs (`lesson-shell.ts:2051-2063`). The planner otherwise picks the target, and in `authored_only` it prefers skills an authored lesson binds (`adaptive-lesson-planner.ts:492-498`; `skill-sequencer.ts:135-160`).
- `selectLesson` order: target match, then bridge match, never grade-gated (`select.ts:188-221`). Then a practice lesson for the exact skill, only if the grade has an authored lesson (`select.ts:235-260`). Then the grade guard, which returns null when nothing is in band (`:266-267`). Then the unbound band pick (`:280-310`).
- The route, in order: practice switch (`lesson-shell.ts:3148-3149`); selection (`:3191`); the certified/generated empty-cell path, which needs a generated-eligible inventory and does not serve in `authored_only` (`:3296-3410`); empty-grade practice (`:3416-3444`); the refusal (`:3446-3458`); composition (`:3836`).
- Simulated on this checkout (`sim.json`, 4,691 tutor-skill rows, learner at the skill's grade, validated target):

| Path | Skills |
|---|---|
| Authored lesson binds the skill | 65 |
| Practice lesson for the exact skill | 128 (116 in-band, 12 empty-grade) |
| Unbound pick: band 2,329, empty-grade practice rotation 376 | 2,705 |
| Nothing served | 1,793 (grade 6: 324, 7: 189, 8: 190, 9: 381, 10: 189, 11: 263, 12: 189, grades 3-5: 68) |

### 3.2 Which studio kinds can teach which skills

The tutor's generator attaches a segment for the bound skill (`teaching-generators.ts:1172-1197`, `:1243-1329`). I ran it per skill on each tutor's first studio-practice frame (`kinds-all.json`). The host matters. On the first authored Nova and Sage lessons, every skill came back as `fraction_area` or `word_meaning`, because the authored teach step biases the generator. So `studio-lesson/v1` must use a neutral frame, as studio-practice does.

| Tutor | Skills | Own skill today | Other-skill pick | None | Studio attaches | Kinds reached | No topic map | Refused |
|---|---|---|---|---|---|---|---|---|
| atlas | 274 | 11 | 187 | 76 | 256 | 11 | 18 | 0 |
| cadence | 261 | 16 | 185 | 60 | 249 | 15 | 12 | 0 |
| chrono | 515 | 8 | 239 | 268 | 502 | 7 | 13 | 0 |
| compass | 531 | 8 | 243 | 280 | 504 | 6 | 27 | 0 |
| echo | 282 | 10 | 149 | 123 | 261 | 10 | 21 | 0 |
| forge | 133 | 8 | 61 | 64 | 123 | 4 | 9 | 1 |
| harmony | 224 | 17 | 95 | 112 | 209 | 12 | 15 | 0 |
| lingua | 235 | 13 | 148 | 74 | 228 | 10 | 7 | 0 |
| muse | 257 | 15 | 112 | 130 | 245 | 14 | 12 | 0 |
| nova | 516 | 36 | 480 | 0 | 458 | 31 | 58 | 0 |
| pixel | 145 | 15 | 130 | 0 | 116 | 14 | 12 | 17 |
| sage | 817 | 12 | 460 | 345 | 795 | 10 | 22 | 0 |
| spark | 265 | 15 | 103 | 147 | 243 | 14 | 13 | 9 |
| vigor | 236 | 9 | 113 | 114 | 227 | 8 | 9 | 0 |
| **all** | **4,691** | **193** | **2,705** | **1,793** | **4,416** | **166** | **248** | **27** |

- 166 of the 168 checklist kinds are reached by some skill. `nova:finance_ledger` and `nova:logic_graph` exist only as pinned authored models.
- Of the 1,793 unserved skills, 1,787 get a studio. Of the 2,705 other-skill picks, 2,436 do.
- The weakest band is K: 394 of 605 graph skills (K plus PRE_K) attach.
- Check shape per kind, from `scratchpad/studio-gap/task-shapes.out.json`, which I did not re-run (the source is unchanged): 160 kinds use one correct choice index (2 or 3 choices); the 7 Chrono kinds accept several responses; `fraction_area` uses a computed parts pick.
- So 3,922 skills can get a single-key check, 494 Chrono skills cannot, and 275 have no studio.

### 3.3 `packages/lesson-shell`

- `src/teaching/domains/types.ts:31-42`: add an optional `checkTask(ctx, avoid): { prompt; choices: string[]; correctIndex } | null` to `TeachingDomainModule`. Each tutor implements it from its own generator in its `domains/<tutor>.ts`. It returns null when no answer outside `avoid` exists. Chrono returns null, and `fraction_area` returns null.
- New `src/studio-lesson.ts`, modelled on `compileWith` (`studio-practice.ts:124-196`), with:
  - `compileStudioLessonTemplate({tutor, skill, gradeBand})`. Steps: `sl-ready` welcome; `sl-studio` teach (stage `learn`, `objectiveRole: "target"`, chunks as the text fallback); `sl-check` mcq (stage `show`, `purpose: "independent_check"`, choices with `correct`, `masteryDelta` > 0), present only when `checkTask` answers; `sl-reflect` reflect.
  - `evidenceRole: "graph"` with a check, and `"practice_only"` without one.
  - `skillCode` set to the skill's standard code and `graphSkillIds: [skill.id]`, so `templateBindsSkill` holds.
  - `studioLessonFor(tutor, skill)`. It compiles, then runs `attachTeachingSegmentsWithOutcome` as a dry run, with the check's answer in the avoid set through `scoredAnswerTokens`. It returns null unless the outcome is `attached` with `modelSource: "bound"` and `modelSkillId === skill.id`. No studio for the learner's own skill means no studio lesson.
- `src/select.ts`: add `SelectInput.studioLessons?: boolean`, default off. Add a branch after objective matching (`:198-222`) and before practice (`:235`): for a validated target, then each bridge, return `studioLessonFor`, with `objectiveBinding` target or bridge and `boundSkillId` set. Not grade-gated, consistent with the objective rule at `:63-66`. Repeats: recent completions of the same template id still re-serve it. Whether the generators can vary content on demand was not determined (section 6).
- `src/types.ts`: add `studioLesson?: { version: "studio-lesson/v1"; checkSource: "generated" | null }` on `LessonTemplate`, beside `studioPractice`.
- `src/summary.ts` and `score.ts`: no change to grading. `sl-check` is an mcq and graded by `isGradedStep` (`score.ts:242-254`). The summary gets a `checkReview: "pending" | "reviewed"` field that the route sets (3.4).
- Export through `src/index.ts`. `answer-key.ts` needs no change: mcq keys are already stripped by `projectStepForClient` (`answer-key.ts:350`).

### 3.4 `services/learning-svc`

- `src/routes/lesson-shell.ts`:
  - Resolve `studioLessonsOn` next to `studioPracticeOn` (`:3148-3149`), in `authored_only` only, through a new `studioLessonsEnabledForTenant` that copies `lesson-explainer.ts:181-191`.
  - Pass it into `selectLesson` (`:3191`).
  - Treat a studio lesson like practice in the task-support binding exclusion (`:4212`). Its check is its evidence.
  - Exempt studio lessons from reading-demand withholding (`:3985-4046`), as practice lessons already are.
  - If the final answer-isolation re-check (`:4334-4378`) withholds the studio, drop the studio lesson and re-run selection with `studioLessons: false`, recording `qualityGateResult.studioLesson = {withdrawn: reason}`. A studio lesson must never serve as a lone question.
  - Record `teachingAttachment.modelSkillId` (already stored) and a new `studioLesson.checkSource`.
- `src/services/adaptive-lesson-planner.ts:492-498` and `skill-sequencer.ts:135-160`: `authoredLessonPreference(tutor, {studioLessons})` returns 0 for a skill `studioLessonFor` can serve. Plain launches then reach these skills on both platforms.
- `src/services/lesson-readiness.ts:230-306`: a new inventory value `studio` when the grade has at least one studio-servable skill, so the tutor list and prepare agree. Today the hub would keep showing "no lesson for your grade" for grades 6-12.
- `src/services/completion-reconciler.ts:194-206`, `:502-513`, and scaffold evidence (`lesson-shell.ts:7143-7153`): the practice-only quarantine from the gap report's stage 3 must land first (increment C1). The studio-lesson fold rule is D9.
- Production gate: `studioLessonsServable(tutor)` is true in production only when the content-review registry holds an approved `studio_lesson_content` item for that tutor (3.6). Staging and dev ignore it.
- `evals/coverage-matrix.ts`: add per-cell `studioTeachesTarget` (the served teach step's `modelSkillId` equals the bound target and a server-held check is present), plus a total `studioTeachesTargetCount`. `--check` fails when the total drops. The ladder codes are unchanged.

### 3.5 `packages/feature-flags/src/enterprise-flags.ts`

- `studioLessons: "AIVO_FEATURE_STUDIO_LESSONS"`, default `false`, per tenant, beside `:158` and `:438-440`.
- `kStudioTeaching: "AIVO_FEATURE_K_STUDIO_TEACHING"`, default `false`.
- Add both to the flag tests next to the existing default pin (`enterprise-flags.test.ts`).

### 3.6 `services/learning-svc` content review and `packages/db`

- `src/services/content-review/registry.ts:31-54`: three new kinds.
  - `studio_lesson_content`: per tutor, the topic-map rows (skill to kind), a digest of the generated segment, and the check for every ledger skill.
  - `studio_lesson_frame`: the four-step frame copy.
  - `k_studio_presentation`: one item.
  - Reviewer groups follow the gap report section 6: Echo needs a speech-language pathologist, Vigor PE and safety, and so on.
- Migration `packages/db/drizzle/0413_studio_lesson_review_kinds.sql`, with its down file, re-states `learning_content_reviews_content_kind_check` as `0393_studio_practice_review_kinds.sql` does, with the three kinds added.
- `src/__tests__/shadowed-constraint-reassert-migration.db.test.ts` and `learning-migration-compatibility.integration.test.ts` reference that constraint. I did not read them. They must be read and extended, not relaxed.

### 3.7 `services/tutor-svc` (kindergarten)

- `package.json`: add `@aivo/lesson-shell` (today only `@aivo/content-pack`, `:18`).
- New `src/lib/k-studio.ts`. It maps the K step's skill (`plan.objective.skillIds`) to `studioLessonFor(tutorKey, skill)` on the neutral frame and returns only the `teaching` segment.
- `src/lib/k-lesson-steps.ts:195-224`: when the flag is on for the tenant and the level is not `PRE_SYMBOLIC` or `NON_VERBAL`, mark the first `instruction` narration step of each skill with `studio: true`. The marker carries no segment and no key.
- New route `GET /api/tutor/k-lessons/:sessionId/steps/:stepId/studio`, behind the same `openLesson` authorization (`kLessons.ts:674-695`), returning the segment.
  - The steps response stays key-free. So `KEY_RE` in `tests/k-lessons-route.test.ts:41` and the "steps carry no key" case at `:221` stay as they are.
  - The new route carries studio practice answers under the same contract the lesson shell states (`services/learning-svc/tests/lesson-shell-answer-keys.test.ts:229-240`).
  - A new test pins that the route returns only `teaching` and that no K scored activity's key appears in it.

### 3.8 `apps/web` and `apps/mobile`

- Lesson shell: no new step kind. The studio mounts through the existing `StepActivity.tsx:216-247` and `lessonShell.tsx:252-271`.
- New learner strings in `apps/web/messages/*.json` (10 locales), which native reads too (`apps/mobile/src/i18n.tsx:3`, `:53`): the check kicker ("Show what you learned"), "Not counted toward mastery yet", and the K studio's done label. Every learner string goes through the i18n contract scripts (`package.json:85-94`).
- Kindergarten web: `KStageClient.tsx` and `KLessonStep.tsx` mount the tutor's studio from `lesson-shell/teaching/domains/registry.ts` when `step.studio`. Done posts the narration answer the step already sends. A new `readAllCaptions` prop makes the studio speak each caption, because K requires that nothing needs reading (`k12-6-k-lesson-pack.test.ts` header). The existing studios' speak buttons are optional (s16-map-1 section 6).
- Kindergarten native: the same in `KStageNative.tsx` and `KLessonStepNative.tsx`, from `apps/mobile/src/components/teaching/domains/registry.ts`.
- Parity: every change above has a native counterpart, so `pnpm mobile:parity:strict` (`package.json:83`) needs no exception.
- The native `graphSkillId` entry stays absent. It is not learner-facing in this design. If the owner wants it, it is a separate parity item.

### 3.9 The coverage ledger and its gate

- New `packages/lesson-shell/scripts/studio-coverage.mts`. It writes `docs/teaching-studios/studio-coverage-ledger.json`. Rows are keyed `tutor|skillId`, with: `grade`, `today` (authored, practice, band_pick, empty_practice, none), `designed` (authored, studio_lesson, studio_lesson_practice, none), `kind`, `modelSkillId`, `check` (authored_graded, generated, none), `review` (from the registry), and `kPack` (pack id if a K lesson pack declares the skill).
- `cells` holds 182 tutor-grade rows with counts. `totals` holds the headline numbers.
- New test `packages/lesson-shell/tests/studio-coverage-ledger.test.ts`, sharded by tutor because the full recomputation took a few minutes here. It asserts:
  - the committed file equals the recomputation;
  - for every `studio_lesson` row, the composed lesson's teach step has `modelSkillId === skillId` and `modelSource: "bound"`;
  - `projectLessonForClient` leaves no `correct` on `sl-check`;
  - the check answer is not among `teachingSegmentAnswerTokens` (`teaching-generators.ts:861`);
  - the floor `studioTeachesSkill >= committed` and no cell lost its last served skill.
- The route sample is `coverage-matrix --check` (`ci.yml:1461-1530`, a required need of verify since commit `bf75deb0b`). It covers 196 cells. A later step can add one `objectiveGraphSkillId` prepare per ledger cell.
- `scripts/release/lesson-coverage-report.mjs` reads the ledger as a second `measuredSource`, so `docs/release/lesson-coverage-register.json` (`servingSupported: 0` today) shows the studio counts. Its authority text stays "Static source inventory".

### 3.10 Tests whose pinned behaviour changes

| Test | Change and why |
|---|---|
| `packages/lesson-shell` select tests for practice and band pick | Unchanged with `studioLessons` off. New cases with it on. |
| `services/learning-svc/tests/studio-practice-prepare.integration.test.ts:180-243` | Unchanged: the new flag defaults off. A sibling test with the flag on asserts that a studio lesson wins for non-Chrono rows. |
| `docs/release/coverage-matrix.json` baseline | Re-recorded only when the flag default changes. Improvements pass `--check` by design (`coverage-matrix.ts:22-28`). |
| `tests/k-lessons-route.test.ts` | Unchanged. The studio comes from a new route with its own test. |
| `lesson-shell-answer-keys.test.ts:229-240` | Unchanged. The studio exemption already covers `teaching.model`. A new case asserts `sl-check` carries no key. |

## 4. Increments in ship order

Every increment ships alone. Each learner-visible one sits behind a switch that defaults to off.

| Id | What | Switch | Size | Fails on old code | Staging proof |
|---|---|---|---|---|---|
| C0 | Ledger script, committed ledger, record-only test (3.9), no floor yet | none (no learner change) | medium | Ledger test: file missing or recomputation differs | CI artifact; numbers equal section 3.2 |
| C1 | Practice-only honesty: "Not scored" summary, reconciler and scaffold quarantine (gap report stage 3) | none (a fix) | small | Walked practice lesson: summary `scored:false`; `expectedOutboxKeys` has no mastery-fold key | Parent card on a practice lesson reads "No scored work was recorded" |
| C2 | `checkTask` per tutor plus `studio-lesson/v1` compiler, unserved. Lands per tutor (C2-nova, C2-sage, ...); 13 tutors, Chrono excluded | none (not reachable) | large in total; medium per tutor | Compiler tests per tutor: every ledger skill compiles, key stripped, check answer not among studio tokens, `modelSkillId` equals skill | Ledger `designed` column fills tutor by tutor |
| C3 | Selection branch, route wiring, withdrawal on isolation, readiness `studio` inventory, planner preference | `AIVO_FEATURE_STUDIO_LESSONS` (tenant, default off) | medium | Prepare integration, flag on: grade 8 Spark serves ready, studio `energy_bar`, `modelSkillId=ngss.MS-PS3-1.g8`, `sl-check` keyless; old code answers `no_lesson_for_grade`. Flag off: identical to today | Staging tenant on; grade 8 Spark learner opens the tutor; diagnostics show `teachingAttachment.modelSkillId` equal to target; tutor list shows grade 8 ready |
| C4 | Learner strings (10 locales), check kicker, "Not counted yet" summary line, web and native together; Maestro flow driving `sl-studio` then `sl-check` | same flag | small | i18n audits fail on missing keys; web and native summary tests for `checkReview: pending` | Same learner on web and on a device: four steps, server verdict on step 3 |
| C5 | Turn the ledger floor and `studioTeachesTargetCount` into gates | none | small | Planted regression (one tutor's `checkTask` returns null) fails the ledger test and `coverage-matrix --check` | Required `verify` red on the planted branch |
| C6 | Review kinds, migration 0413, production gate per tutor | production gate reads registry; flag still off | medium | DB test: constraint accepts new kinds; route test: production config with no approved review serves today's path | Staging unaffected; prod-config test env shows the gate |
| K1 | K studio: tutor-svc marker plus studio route, web `KStageClient`, native `KStageNative`, read-all-captions, PRE_SYMBOLIC/NON_VERBAL exception | `AIVO_FEATURE_K_STUDIO_TEACHING` (tenant, default off) | medium to large | New route test (segment for the step's skill, no K key); web and native K tests: studio mounts on `instruction`, done posts the narration answer, scored steps unchanged | K learner on staging: Nova K lesson opens with `count_compare` studio, then the same eight-phase flow; K receipt shows the same outcomes as before |
| A1 | Authored lessons restructured so the studio carries Learn, Together and Practice (gap report stage 4) | per-template version bump behind `AIVO_FEATURE_STUDIO_LESSONS` | medium | Compose tests on 59 templates: one studio, no shell guided step after it, graded-check count at the agreed floor | Journey lane from s16 design passes on restructured lessons |
| X1 | Chrono single-key check (new task shape) | same flag | medium | Chrono ledger rows move from `studio_lesson_practice` to `studio_lesson` | Grade 8 Chrono lesson shows a checked step |
| X2 | Fold studio-lesson checks into mastery for reviewed tutors (D9) | per tutor via C6 review state | small | Completion test: reviewed tutor enqueues `brain-cmd:mastery-fold`, unreviewed does not | Parent card shows the skill line moving only for reviewed tutors |

What can reach staging now without any human review: C0, C1, C2, C3 and C4 (with the flag on for a staging tenant), C5, C6, and K1 (with the flag on for a staging tenant). Production for any tutor waits for that tutor's `studio_lesson_content` review (C6 gate). Production K1 waits for `k_studio_presentation`. A1 waits for D1, D2 and a content review of the changed lessons. X2 waits for D9.

## 5. What each increment needs from the owner or a human reviewer

Defaults I chose, which the owner still has to confirm:

- **D2 presentation.** Studio lessons have no shell guided step and no warm-up mcq. The check is a plain card under the existing prompt bubble. The "Ask {tutor}" drawer stays as secondary help. Owner choice: restyle the check as a studio screen, or remove the drawer.
- **D3 and D9 scoring.** Following the lead's default, one server-checked question after the studio is the scored evidence. Its verdict shows in the summary. It folds into mastery only for tutors whose check content is reviewed (X2). Owner choice: fold before review, or never fold generated checks.
- **D4 and D5 generated content.** Staging tenants and opted-in cohorts may see generated studios and checks. Production may not, per tutor, until a review is recorded, and C6 enforces that in code. Owner choice: allow production cohorts before review.
- **D8 teaching programs.** `AIVO_FEATURE_TEACHING_PROGRAMS` stays off. Studio lessons do not use the program path. Owner choice: merge or retire it (gap report stage 8).
- **Planner order.** With the flag on, studio-servable skills rank equal to authored ones (3.4). That changes which skill a plain launch targets. Owner choice: equal rank, or authored first.
- **Bank items.** The 201 selected-response items in bank v3 (179 skills) are not used. v3 is `pending_review` to the importer, and "production and staging serve only `approved` bank versions" (`docs/curriculum/k12-3/README.md:48-51`). v1 and v2 (333 items) are Discovery placement items, and using them in lessons would expose placement items. Owner choice: import and approve v3 selected-response items for Chrono's 66 bank-covered skills.

Per increment:

| Id | Owner | Human reviewer |
|---|---|---|
| C0, C1, C5 | nothing | nothing |
| C2 | nothing to ship unserved | Subject specialist per tutor, before production, for the topic-map rows (example of what to check: on a neutral host `ccss-math.K.CC.A.1` maps to `pattern`, while the authored lesson uses `count_bond`), the segment content and the check. Tutor-specific reviewers as the gap report lists (`docs/teaching-first/vigor.md:251-258`, `echo.md:99,115`, `cadence.md:119`, `chrono.md:181-184`, `compass.md:124`). Harmony and Vigor also need the health and SEL sign-off before `AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL` |
| C3, C4 | Confirm D2, D3 and planner order before any non-staging tenant is switched on | Translator review of the new strings in 9 non-English locales; visual and assistive-technology sign-off of the check card |
| C6 | Who may record `studio_lesson_content` approvals | Recording is human-only (`content-reviews.ts:8-10`) |
| K1 | That kindergarten gets the studio in the instruction phase only (the K pack's scored phases stay); the PRE_SYMBOLIC/NON_VERBAL exception | Early-childhood educator, special-education specialist and speech-language pathologist sign-off of studio presentation for non-readers; translator review |
| A1 | D1 and D2, and the graded-check floor per authored lesson | Content review of the 59 changed lessons |
| X1 | Whether Chrono may serve multi-answer studios with a separate single-key check | Chrono subject review |
| X2 | D9 | None beyond C2's per-tutor review |

## 6. Risks and what I could not determine

Risks:

- **One question is weak evidence.** With 3 choices (or 2 in 22 kinds), a guess is right a third or half of the time. Folding that into mastery before D9 would overstate learning, which is why X2 is separate and gated by review.
- **Generated content.** The generated content is unreviewed and was never journey-tested (`studio-kind-checklist.json`, `journey_evidence` empty). The topic map can bind a skill to a plausible but wrong kind, as with `pattern` for K.CC.A.1. The C6 production gate is the control.
- **Host sensitivity.** The Nova and Sage generators produce one kind for every skill on an authored host. The `studioLessonFor` dry run, and the ledger test's `modelSkillId === skillId` assertion, are what keep that from shipping silently.
- **Repetition.** If the generator is deterministic per skill, a learner who repeats a skill sees the same studio and the same check.
- **Kindergarten audio.** The studios were built for readers. In K, captions must be spoken, and the existing speak controls are optional. K1's `readAllCaptions` is new behaviour on 14 renderers per platform.
- **Planner change.** Changing the planner preference changes every plain launch in `authored_only` tenants that have the flag on. The coverage matrix re-measures this, but per-learner sequences will differ.
- **Run time.** The ledger recomputation took minutes on this machine, so CI time for C0 is unknown until measured.

Could not determine:

- Whether each tutor's generator can produce a third, different task on request. `checkTask` is a design, and some tutors may need new generator code.
- How the K planner picks between the hand-authored K packs and the 16 lesson packs, so how many K lessons C3 and K1 actually touch.
- How PreK learners are routed. The 227 PRE_K graph skills were folded into K here.
- Whether studio captions can be localized at all. Studio content is English today, and the gap report records captions as English only.
- What staging runs today: commit, flags, tenant overrides. Nothing above has been opened on staging.
- Whether the real route agrees with the pure-function ledger for every row. The planner, bridges, conformance enforcement in "supported" cells and the reading-demand guard were not simulated. C5's route sample is the check.
- The contents of the two database tests named in 3.6, and of `lesson-coverage-report.mjs`'s input schema.
- The real 3,922 figure. It assumes every non-Chrono kind except `fraction_area` yields a single-key check, from a per-kind sample, not per skill.
