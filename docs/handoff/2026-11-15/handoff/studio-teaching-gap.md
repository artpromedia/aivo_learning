# Teaching studios: how far the build is from "studios replace the lesson"

Repository artpromedia/AIVO-LEARNING-ENTERPRISE-READY, checkout /home/user/aivo-s16, branch burn/s16. Analysed at 1245a23d7. During the work the branch moved to b2e163dd5 (eight commits, all about web learner access, the tutor page and learner self-access tests; `git diff --name-only 1245a23d7 b2e163dd5` lists no lesson, studio, teaching or selection file). A second checker re-derived the numbers below from the code with its own scripts (`scratchpad/studio-gap/check/`); corrections are marked "Checked:". Your stated intent (2026-11-15): "studios are supposed to be used for teaching not just practice. the studios are supposed to replace the current lesson chat-based learning design."

## The answer in four lines

1. What is built puts a studio **inside** the existing lesson. It does not replace the lesson. Every authored or practice lesson the lesson shell serves in lesson mode outside kindergarten contains exactly one studio, as one step (step 3 or 4 of 7 to 12). The exceptions are homework mode without task text, the teaching program (flag off) and the text fallbacks listed in section 1. The other steps are the July 2026 lesson design: a tutor prompt card, a choice grid or other control, and a feedback card.
2. Nothing in a studio is scored. All mastery comes from the other steps.
3. Breadth is small. Authored lessons exist for 59 skills (65 if standard-code matches count) out of 4,691, in 28 of 56 tutor and grade-group cells. Above grade 5, only Nova and Lingua have an authored lesson. 75 of 182 tutor and grade cells serve no lesson at all.
4. So "replace the lesson with studios" is mostly still to build. That covers the lesson structure, scoring and coverage, and each needs decisions from you plus human review.

## 1. Why you did not see studios when you logged in

The repository cannot say which of the following happened. That needs your learner's grade, planning band and plan, the tutor you opened, staging's deployed commit, and the stored `teachingAttachment` outcome of your sessions. These are the paths in code on which a learner meets no studio, or does not recognise one:

- **The tutor page refused you (web PIN sign-in).** Until commit 92c067651 (2026-11-15 13:00 UTC), the tutor page `/learner/stages/<tutor>` called tutor-svc availability and got 403 for a learner signed in on the web with a PIN. Its commit message says the page "showed 'You don't have permission' and Start did nothing". The same gate refused that learner's own calls on twelve tutor-svc route files, kindergarten lessons included. Commits 9d70b3e98, 489fcda19, 82cee1e23 and 62ebdbf49 fix the same identity problem elsewhere. If you entered through the tutors hub on a build without these fixes, no lesson could start. Whether staging has them is not visible from the repository.
- **Kindergarten planning band.** If the learner's planning band is K, a plain launch renders the kindergarten stage instead of the lesson shell, even when the URL carries `?graphSkillId=` (`apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx:93-104`; `apps/web/src/components/learner/kindergarten/stageRouting.ts:20-28`; `services/tutor-svc/src/routes/kLessons.ts:475-491`). The kindergarten stage has no studio code.
- **No lesson for the grade.** 75 of 182 tutor and single-grade cells return `empty_curriculum / no_lesson_for_grade` (`services/learning-svc/src/routes/lesson-shell.ts:3447-3458`). This covers most tutors above grade 5 (table in section 2).
- **A pre-symbolic profile** replaces the whole shell (`apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:871-902`).
- **Homework mode without task text** serves `homework.guided-support.v2`, which has no teach step.
- **A resumed session** stored before segments existed, or one whose segment no longer validates, shows text paragraphs (`TeachPanel`).
- **The studio was there but did not read as a studio.** It appears as step 3 or 4, under the same prompt card as every other step. Its badge says "{tutor} is showing you". The word "studio" appears in only 9 learner strings. Three taps skip it: "Skip to my turn", "Skip practising together", "I'm ready to practise".
- **Staging runs a build from before 2026-11-09.** Studio code was first committed on 2026-11-09 and practice lessons on 2026-11-11.

Even with all of these ruled out, what you would see is the earlier lesson design with one studio sequence in it. Measured against your sentence, that is the gap.

## 2. What is built

### 2.1 Authored lessons, by tutor and grade group

- 62 templates are registered: 59 authored tutor lessons, 1 teaching program (`nova.unit-fractions.v1`, flag off) and 2 homework frames.
- **All 59 authored lessons mount a studio on their teach step**, with or without an objective. Default 59, named-skill-only 0, never 0. No outcome changed under three other learner profiles (computed by composing every template with `composeLesson`, projecting with `projectLessonForClient` and checking the web mount condition, `apps/web/src/components/learner/lesson-shell/StepActivity.tsx:216`).
- How each studio is attached: 55 attach from the bound skill, 3 carry a hand-authored segment (all Nova) and 1 attaches from a template hint.
- Grade spread: 35 lessons are K-2 and 47 are grade 3 or below.

Authored lessons per grade group. The guard's groups are K-2, 3-5, 6-8 and 9-12 (`packages/scoring/src/delivery-level.ts:169-177`). Every number below is a lesson that mounts a studio. "Pn" means no authored lesson, with n practice-only lessons served instead. "-" means nothing is served.

| Tutor | Lessons | K-2 | 3-5 | 6-8 | 9-12 |
|---|---|---|---|---|---|
| atlas | 4 | 2 | 2 | P1 | - |
| cadence | 4 | 4 | P4 | P1 | - |
| chrono | 4 | 2 | 2 | - | - |
| compass | 4 | 2 | 2 | - | - |
| echo | 3 | 3 | - | P1 | - |
| forge | 4 | 2 | 2 | - | - |
| harmony | 4 | 3 | 1 | - | - |
| lingua | 4 | 4 | 2 | 2 | - |
| muse | 4 | 4 | P2 | - | - |
| nova | 8 | 2 | 3 | 2 | 1 |
| pixel | 4 | 3 | 1 | P2 | P1 |
| sage | 4 | 2 | 2 | - | - |
| spark | 4 | 3 | 1 | - | - |
| vigor | 4 | 3 | 1 | - | - |
| **all** | **59** | **39** | **19** | **4** | **1** |

Lingua's two K-8 lessons count in three groups. Cell totals:

- **Tutor by grade group (56 cells):** 28 serve authored lessons, 7 serve practice only, 21 serve nothing.
- **Tutor by single grade (182 cells):** 85 serve authored lessons, 22 serve practice only, 75 serve nothing. Checked: of the 85, 14 are grade K. A learner whose planning band is K gets the kindergarten stage there, not these lessons, so outside kindergarten it is 71 of 168 cells.

Rotation: only the last 3 completed lessons are excluded, so at most 4 distinct lessons cycle in any cell (simulated with `selectLesson`, 60 serves per cell; route rule at `lesson-shell.ts:2577-2580`).

Kinds reached: authored lessons reach 40 of the 168 tutor studio kinds (35 with no objective). The checklist's 22 / 18 split (`docs/teaching-studios/studio-kind-checklist.json`, `authored_prepare`) labels which test proved each kind, `prepare-route-tested` or `compose-tested`. It is not a "served" versus "skill-only" split: all 18 compose-tested kinds mount by default. Checked: the 5 kinds that need an objective are prepare-route-tested ones: `atlas_place_sort`, `chrono-civic-process`, echo `conversation_map`, `paint_layers`, `fair_test`.

### 2.2 How much of a lesson the studio is

- The 59 authored lessons have 504 steps, 7 to 12 per lesson (median 8).
- Exactly one step per lesson is a studio: step 3 in 38 lessons, step 4 in 21. That is 59 of 504 steps (11.7%).
- Inside the studio, six stages run in order: model, guided, misconception, reteach, fresh, done (`apps/web/src/components/learner/lesson-shell/teaching/TeachingStudio.tsx:26`). There are 2 to 6 model beats (median 3).
- On the full path the studio is 7 to 12 screens (median 8), against 6 to 11 other steps. That makes it 41% to 65% of the lesson's screens (median 53%). The schema holds no durations, so these are screen counts, not minutes.
- Mobile has the same structure: the native studio mounts on the teach step from a 14-tutor registry (`apps/mobile/src/components/lessonShell.tsx:249-275`).

### 2.3 What the rest of the lesson is

- **Step kinds across the 504 steps:** mcq 114, checkin 63, teach 63 (59 studio, 4 text), exit 61, welcome 59, guided 44, reflect 41, order 20, manipulate 16, speak 15, move 4, pads 2, ink 2 (`packages/lesson-shell/src/types.ts:90-112`).
- **Tap-a-choice steps:** 323 of 504 (64%) are tap-a-choice cards (mcq, checkin, exit, guided, reflect).
- **The six fixed stages:** "Get Ready, Learn, Try Together, Practice, Show What You Know, Reflect" (`types.ts:41`).
- **Presentation:**
  - Every non-manipulate step opens with `TutorPromptBubble`: the kicker "{stage} · with {tutor}", the prompt written as tutor speech, and a read-aloud button (`LessonShellClient.tsx:1125-1137`).
  - The server's feedback appears in `FeedbackBanner`.
  - "Ask {tutor}" opens `ChatDrawer`, a single question and reply with no history. A model is called only when model access is configured, capped at 160 tokens (`LessonShellClient.tsx:1458-1473`, `:1551-1567`; `apps/web/src/server/brain/orchestrator.ts:205-262`).
  - The always-on "Say or type" `TalkBar` is no longer mounted.
  - So the lesson is a scripted, server-graded sequence of prompt card, answer control and feedback card. It is not a model conversation.
- **Duplicated guided practice:** 44 of the 59 lessons run a shell `guided` step after the studio's own "Together" task. Checked: in 40 it is the very next step; in 4 (`spark.sink-or-float-lab.v1`, `chrono.moving-west.v1`, `harmony.how-are-you-feeling.v1`, `forge.bridge-test-lab.v1`) a text teach step or check-in comes first. 42 of these 44 guided steps are graded.
- **Where all evidence comes from:** the other steps.
  - 214 steps are actually server-graded: mcq 109, guided 42, exit 26, order 19, manipulate 16, pads 2. That is a mean of 3.6 per lesson.
  - 270 steps are of a scored kind (mcq, guided, exit, order, manipulate, speak). Checked: the difference of 58 is Muse's unscored shell (8), exits without a correct choice (35) and all 15 speak steps, which save participation with 0 credit when there is no scene response (`score.ts:298-321`).
  - Not in the 214: Vigor's 4 `move` steps. They give no correct or wrong verdict, but they do give half-weight mastery (`score.ts:362-382`). They are still outside the studio.
  - `isGradedStep` returns false for `teach` (`packages/lesson-shell/src/score.ts:246-254`). The studio's answer is `{acknowledged: true}` with 0 mastery (`StepActivity.tsx:245`).
- **What the studio's events do:** they are logged to `lesson_shell_events` and per-step counters. No route, summary or report reads them. A learner who skips the studio or misses every guided task gets the same later steps and the same credit.
- **Who checks the studio's tasks:** the browser. The guided and fresh answer index and the misconception `claimHolds` are sent to the client by design, and the key-leak test exempts them (`services/learning-svc/tests/lesson-shell-answer-keys.test.ts:229-240`).

### 2.4 The three ways a studio reaches a learner, and their state

| Path | What it is | State |
|---|---|---|
| A. Segment on an authored lesson's teach step (teaching-segment/v1) | `composeLesson` attaches a hand-authored segment or generates one from the tutor's topic map for the bound skill (`packages/lesson-shell/src/compose.ts:138-141`; `teaching-generators.ts:1237-1241`) | No flag; always on. 59/59 lessons. Unscored. |
| B. studio-practice/v1 | 128 compiled 7-step lessons, one per kind no authored lesson reaches: welcome, checkin, **studio**, checkin, text card, checkin, exit on which every choice is accepted (`packages/lesson-shell/src/studio-practice.ts:124-193`) | `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS`, default on, and only in `authored_only` serving (`lesson-shell.ts:3144-3149`). Served when the objective names that exact skill and no authored lesson binds it, offered once if the tutor has authored lessons at that grade (`select.ts:224-260`); or as the rotation in the 7 empty-grade cells (`select.ts:398-457`). 116 of the 128 need an exact-skill objective. `practice_only`, no skill-graph evidence. |
| C. teaching-program/v1 | One program, `nova.unit-fractions.v1` (ccss-math.3.NF.A.1, grade 3): explain, worked model, 2 guided, transfer, say, server-scored independent check, reflect | `AIVO_FEATURE_TEACHING_PROGRAMS`, default off. **Mounts no studio**: its steps carry `teachingModel` and render in `TeachPanel`'s worked-model player (`StepActivity.tsx:213-216`). Contract is area-fraction only (`packages/lesson-shell/src/teaching/program.ts:57-62`). Turning it on changes only Nova learners targeting 3.NF.A.1. |

Also present: homework-program/v1, "Homework Teaching Studio", in homework mode only (`packages/lesson-shell/src/homework-program.ts:1-21`).

Staging: `AIVO_LESSON_SCRIPT_MODE: "authored_only"` (`infra/helm/aivo-service/values-staging.yaml:84`). learning-svc does not mount the enterprise-flags ConfigMap, so both flags take code defaults (practice on, programs off; `packages/feature-flags/src/enterprise-flags.ts:439-440`) unless a tenant override exists in the database or the `aivo-common-env` secret that staging loads with `envFrom` (`values-staging.yaml:29-33`) sets them. The secret's contents are not in the repository.

### 2.5 Content behind the studios

- **Renderers:** 168 tutor:kind renderers on web and native (`renderer_dispatch: registry-tested` for all 168).
- **Segment generation:** for 4,416 of 4,691 serving-graph skills (94%), the tutor's generator produces a renderable segment. It is deterministic, with no model call. 248 skills have no topic-map row and 27 are refused by the generator. Checked only in part. A second method attached each skill to the first tutor whose subject graphs hold it, hosted on that tutor's first authored lesson. It confirmed 4,691 skills in 113 serving graphs and the 27 refusals. It found 168 with no mapping, and 530 more blocked only because their practice answer collided with that host lesson's scored answers. So 94% is "a segment can be generated", not "attaches to any given lesson". The exact share depends on which tutor and host lesson a skill is paired with.
- **Lessons the selector can pick:** 59 to 65 skills authored (1.3% to 1.4%) plus 128 practice (2.7%). In `authored_only` serving, a learner whose objective is one of the other skills gets an "unbound" pick from the authored rotation. That lesson's studio teaches the lesson's skill, not the learner's (`select.ts:262-312`).
- **Review status:**
  - The 168 kinds are "owner-attested:2026-11-14". The checklist says this is "not journey evidence: no browser or device journey has been run for any studio kind" and is not a qualified-educator review. `journey_evidence` is empty.
  - Segment content (beats, captions, tasks, misconceptions) has no review record, and no content-review registry kind covers it (`services/learning-svc/src/services/content-review/registry.ts:31-54`).

### 2.6 Defects found on the way (independent of the intent)

1. **A practice lesson reports scored, independent work.** Its exit ticket marks every choice correct, and exits with a correct choice are graded (`score.ts:257`). So in 116 of 128 practice lessons the summary is `scored: true`, solo 1 of 1, 1 star. The parent card reads "Independent practice: 1 of 1 responses", earned on "What would help most next time?", and the skill line shows `SP.<kind>`. The 12 Muse lessons read "Not scored".
2. **The completion reconciler would likely propose a mastery fold for practice lessons.** `completionEvidenceCounts` gives `{graded:1, independent:1, practiceOnly:true}`, and `expectedOutboxKeys` expects `brain-cmd:mastery-fold:<session>:<subject>`, which the complete route never enqueues. `backfillSession` has no practice-only check (`services/learning-svc/src/services/completion-reconciler.ts:194-206`, `:502-513`). This was established by reading the code and running the pure functions; it was not run against a database.
3. **Scaffold evidence is not gated on practice-only** (`lesson-shell.ts:7143-7153`).

## 3. What the stated intent requires, against what is built

| # | Intent | Built today | Settled by your sentence? |
|---|---|---|---|
| 1 | The studio is the teaching | The studio is one step; the teaching around it (welcome card, check-in, warm-up mcq, shell guided step) is the older design | Yes: the studio must carry the teaching |
| 2 | Studios replace the current lesson design | Studios sit inside the six-stage shell; 445 of 504 authored steps are not studio | Partly: whether "replace" means the whole lesson is a studio, or the studio replaces the teaching and practice steps while the shell frame stays, is a decision (D1) |
| 3 | Not just practice | 128 of 168 kinds exist only as unscored practice lessons; even in authored lessons the studio is unscored | Yes for teaching use. Whether studios must also be scored is not settled (D3) |
| 4 | Coverage: where studios teach (your sentence names no grades or tutors) | 28 of 56 tutor and grade-group cells; nothing above grade 5 except Nova and Lingua; K band gets no studio | Not stated. If "the lesson" means every lesson, every served cell needs a studio lesson; scope and order are a decision (D7), K band is a decision (D6) |
| 5 | The chat-like presentation goes | Every non-studio step is a tutor prompt card with a choice control; an "Ask {tutor}" drawer stays | Your sentence names the "chat-based" design as what is replaced; whether prompt cards, feedback cards and the Ask drawer are kept inside or around a studio is a decision (D2) |
| 6 | (Not in your sentence; a consequence to decide) Studio teaching is for the learner's own objective | 94% of skills can generate a studio, but only 4% have a lesson to carry it; an unbound pick teaches a different skill | Not settled: serving generated, unreviewed studios as the teaching for a skill is a decision (D4, D5) |
| 7 | (Not in your sentence; a consequence to decide) One teaching system | Teaching programs (worked-model player, area fractions only) and studios are two systems | Not settled (D8) |

## 4. Staged plan

Each stage ships alone and is checked on staging.

| Stage | What | Size | Needs | What proves it |
|---|---|---|---|---|
| 0. Establish staging facts | Record staging's deployed commit, image digests and tenant flag overrides. Confirm the web-learner access fixes (92c067651 and the four after it) are deployed. Read `qualityGateResult.teachingAttachment` for recent staging sessions | small | nothing | A short note with the commit, flags, and the attachment outcome of your own sessions |
| 1. Make studios findable and reachable | A staging-only directory of all 168 tutor:kind studios for testers, each linking to `/learner/stage/<tutor>?graphSkillId=<skill>` (data already in the manifest and templates), behind the existing role gate for infrastructure diagnostics. Show the attachment outcome in the diagnostics panel. This is test tooling, not part of your stated intent. The stage page is a learner page, so testers also need staging learner accounts for each grade on a Premium plan, with an approved brain and a completed or deferred baseline | small | test learner accounts on staging | Each link opens a lesson whose teach step is that studio; diagnostics show `attached` |
| 2. Prove every kind in a browser and on a device | Parameterise `e2e/tests/ui/teaching-studio-journey.ui.spec.ts` over the 168 rows against staging, and extend `apps/mobile/.maestro/helpers/drive-teaching-studio.yaml` beyond Nova. Write run ids into the checklist's `journey_evidence` | medium | nothing to build; a person signs off visuals (section 6) | `journey_evidence` holds a staging run id for all 168 web rows, then native |
| 3. Stop misreporting practice lessons | Make practice-only summaries say "Not scored" (the string exists). Exclude practice-only sessions from the reconciler's mastery fold and from scaffold evidence. This enforces the contract the code already states for `practice_only` templates ("completions quarantine subject/skill mastery folds", `packages/lesson-shell/src/types.ts:1803-1807`), so it does not wait on D9 | small | nothing | Unit and integration tests on a walked practice lesson; the parent card on staging reads "No scored work was recorded" |
| 4. Studio-led authored lessons | Restructure the 59 authored lessons so the studio is the Learn and Try Together stages. Remove the 44 duplicate shell guided steps and the warm-up cards per D1 and D2. Keep a server-scored check after the studio. Checked: the 44 shell guided steps include 42 graded ones, and the 24 mcq steps before the studio include 22 graded ones. Removing both takes away 64 of the 214 graded steps, so the evidence each lesson gives changes. Until stage 5 the studio cannot replace that evidence | medium | D1, D2, D3 (how much graded work a lesson must keep); content review of the changed lessons | All 59 compose with the studio as the teaching stages; each lesson keeps at least the graded check count agreed under D2; staging journeys from stage 2 still pass |
| 5. Studio as a scored surface | Add a server-held independent stage inside the studio, with server verdicts, no key on the wire, attempt receipts, and ADR 0008 reteach in the server ledger. Needs a client wire schema for 14 tutors' models; studio code reads keys at 73 web and 64 native sites | large | D3, D9 | The key-leak test passes with the studio exemption removed; summaries show studio outcomes; reteach appears in the ADR 0008 ledger |
| 6. Coverage for every tutor and grade | Turn studio content into served lessons per skill: grades 6-12 for 12 tutors and 3-5 for Cadence, Echo and Muse. Each lesson needs a studio plus a reviewed scored check. The 18,810-item bank is `ai_drafted`, and its binding flag is off by default | large | D4, D5, D7, and whether to turn on the bank binding flag; subject review per tutor | The tutor and grade cell table in 2.1 has no "-" cells for the agreed scope; prepare integration tests per cell |
| 7. Kindergarten and pre-symbolic | Studio-led K lessons, or keep the K stage | medium to large | D6 | Depends on D6 |
| 8. One teaching system | Fold teaching-program phases into studios, or retire the program path | medium | D8 | One renderer path for teach steps |

Stages 0 to 3 need no decision from you and no human content review, and can start now. Stage 0 needs someone with staging access. Stage 1 needs staging test learners. Stage 2 needs a person to sign off visuals and assistive technology. None of stages 0 to 3 moves the product toward your sentence. They make the gap visible and stop practice lessons from being misreported. Stages 4 to 8 close the gap, and each one waits on decisions.

## 5. Owner decisions

1. **D1. What "replace" means.**
   - Options: (a) the whole lesson is a studio, with the shell reduced to entry and exit; (b) the studio carries Learn, Try Together and Practice, and the shell keeps welcome, a scored check and reflect; (c) as today.
   - Recommended: (b), because the integrity rules (server-held keys, server verdicts) stay as they are until stage 5. It does change how much graded evidence each lesson gives (see stage 4).
2. **D2. The other steps' presentation.**
   - Options: keep the prompt cards and choice grids, restyle them as studio screens, or remove them. Separately, keep or remove the "Ask {tutor}" drawer.
   - Recommended: remove the shell guided step and the warm-up mcq where a studio exists, keep the scored check as a plain card, and keep the drawer as secondary help.
3. **D3. Are studios scored?**
   - Options: unscored (today); a server-scored independent stage inside the studio; studios scored throughout.
   - Recommended: a server-scored independent stage only. Guided work stays guided under the current rules.
4. **D4. Practice lessons as the default pick.**
   - Options: offered once (today); the default for their skill until an authored lesson exists; off.
   - Recommended: the default on staging for a named cohort, still labelled practice, once stage 3 ships.
5. **D5. Unreviewed generated studio content as teaching.**
   - Options: serve as now; staging only; only after review per tutor.
   - Recommended: staging and opted-in cohorts only; production after the reviews in section 6.
6. **D6. Kindergarten band.**
   - Options: keep the K stage; add studios to it; replace it with studio lessons.
   - Recommended: keep it until stages 4 and 6 have shipped for grades 1-5.
7. **D7. Coverage order.**
   - Options: by plan (Nova and Sage are on the Free plan), by grade gap, or by tutor.
   - Recommended: Nova and Sage grades 3-8 first, then the empty 6-8 cells.
8. **D8. Teaching programs.**
   - Options: merge into studios, keep as a separate path, or retire.
   - Recommended: merge their phase order (explain, model, guided, reteach, fresh independent check) into the studio stages, and keep the flag off meanwhile.
9. **D9. May studio or practice work count as mastery evidence?**
   - The code already answers no. Studio answers are "unscored by contract" (`services/learning-svc/tests/lesson-shell-answer-keys.test.ts:229-240`), and `practice_only` templates emit no graph-skill evidence (`types.ts:1803-1807`). No owner decision document records this. The question is whether to change it.
   - Recommended: no, until stage 5 provides server verdicts.

## 6. Human reviews an engineer cannot supply

1. Qualified-educator review of the 16 studio-practice copy items (`docs/learning-experience/content-review-packet.md`, items 20-35), by the groups `registry.ts:305,322,342` require: a certified teacher or curriculum specialist, plus a special-education specialist or speech-language pathologist for the frame. Recording a review is human-only (`services/learning-svc/src/routes/content-reviews.ts:8-10`).
2. Your review of the two pinned Nova practice lessons (`finance_ledger`, `logic_graph`; `pending_owner_review`).
3. Subject review of studio segment content and topic-map bindings per tutor. No registry kind exists for it yet. The tutor documents name what each needs:
   - Vigor: PE, health and safety (`docs/teaching-first/vigor.md:251-258`).
   - Echo: a speech-language pathologist (`echo.md:99,115`).
   - Cadence: musical and cultural accuracy (`cadence.md:119`).
   - Chrono: sources and interpretation (`chrono.md:181-184`).
   - Compass: safety and multilingual content (`compass.md:124`).
4. Content review of the 59 authored lessons as restructured in stage 4.
5. Subject-specialist review of any bank items bound as studio checks (the bank is `ai_drafted`, owner-attested, "not an independent subject-specialist review", `docs/curriculum/k12-3/README.md:5-33`).
6. Visual and assistive-technology sign-off of the stage 2 journeys.
7. Health and SEL content sign-off before `AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL` (Harmony, Vigor).
8. Translator review of non-English learner strings. Studio captions are English only today.

## 7. How to see specific studios on staging today

**URL form:** `/learner/stage/<tutor>?graphSkillId=<skill id>`. Opening the stage URL directly skips the tutor page (`/learner/stages/<tutor>`) and its availability check. The id is validated against the tutor's own graphs (`lesson-shell.ts:2052-2062`) and becomes the lesson's target (`services/learning-svc/src/services/adaptive-lesson-planner.ts:458-475`).

**What the learner needs for every example:**

- A learner with an approved learning brain, or prepare answers `missing_brain`.
- Enrolled grade, target grade and delivery level as listed, so the planning band is not K.
- A plan that unlocks the tutor (`packages/billing-entitlements/src/access.ts:240-275`, `subjects.ts`):
  - Nova and Sage: Free, within the weekly quota, Pro or Premium.
  - Harmony and Echo: Premium only.
  - All other tutors: Premium, or Pro with that subject selected.
- Staging still in `authored_only`, with no tenant override turning practice lessons off.
- Checked: a completed baseline, or a grade the bank cannot measure yet. Otherwise prepare answers `baseline_required` (`services/learning-svc/src/routes/lesson-shell.ts:1896-1931`).
- Checked: no unfinished lesson-mode session with that tutor from the last 7 days. Otherwise prepare answers `resume` and the shell offers to resume the earlier lesson first (`lesson-shell.ts:2149-2164`, `:2318-2320`; `apps/web/src/lib/lesson-shell/useLessonSession.ts:1953-1956`). Starting fresh from that offer still sends the `graphSkillId`.
- The stage page reads `graphSkillId` (`apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx:33-38, 85`) and passes it to prepare as `objectiveGraphSkillId` (`LessonShellClient.tsx:232`, `useLessonSession.ts:1910`). The K switch still runs first. If its eligibility read fails, the page falls back to the lesson shell (`KStageSwitch.tsx`).

I checked each example below with the selector and composer (`/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/a6aa892f-9f0c-57f8-af30-9ca407e49406/scratchpad/studio-gap/examples.ts`). Every skill id is in the tutor's serving graph (`graph-check.mjs`). The route integration test `services/learning-svc/tests/studio-practice-prepare.integration.test.ts:180-243` asserts the same for all 128 practice links. I did not run it, and I did not open these links on staging. Checked: a second script re-ran all ten links through `selectLesson` three times in a row, with no prerequisite bridges and again with the bridges `walkPrerequisites` gives a learner with no evidence. Every first serve matched the table. No bridge bound an authored lesson that could take the practice lesson's place. Repeat opens are noted in the table.

| # | Tutor | URL | Learner | Plan | You get |
|---|---|---|---|---|---|
| 1 | Nova | `/learner/stage/nova?graphSkillId=ccss-math.3.NF.A.1` | grade 3 | Free, Pro or Premium | Authored, scored lesson `nova.comparing-fractions.v1`; studio `fraction_area` at step 4 of 11. Once that lesson is completed, the next open serves `nova.fractions-number-line.v1` (studio `number_line`, step 4 of 9) |
| 2 | Spark | `/learner/stage/spark?graphSkillId=ngss.3-LS1-1` | grade 3 | Premium, or Pro with Science selected | Authored, scored lesson `spark.what-plants-need.v1`; studio `life_process` at step 4 of 11 |
| 3 | Chrono | `/learner/stage/chrono?graphSkillId=c3.3.D2.His.1` | grade 3 | Premium, or Pro with Social Studies selected | Authored, scored lesson `chrono.life-long-ago-vs-today.v1`; studio `chrono-source-inquiry` at step 4 of 10 |
| 4 | Atlas | `/learner/stage/atlas?graphSkillId=aivo.geography.3.compare-two-biomes` | grade 3 | Premium, or Pro with Geography selected | Practice lesson `atlas.studio-practice.atlas_climate_chart.v1`; studio `atlas_climate_chart` at step 3 of 7. Offered once: Atlas has authored grade-3 lessons, so a second open serves those |
| 5 | Cadence | `/learner/stage/cadence?graphSkillId=aivo.music.3.one-or-two-sounds` | grade 3 | Premium, or Pro with Music selected | Practice lesson `cadence.studio-practice.chord_stack.v1`; studio `chord_stack`, step 3 of 7. Cadence has no grade 3-5 authored lesson, so this repeats |
| 6 | Harmony | `/learner/stage/harmony?graphSkillId=aivo.sel.2.specific-compliment` | grade 2 | Premium | Practice lesson `harmony.studio-practice.conversation_repair.v1`; studio `conversation_repair`, step 3 of 7. Offered once: Harmony has authored grade-2 lessons |

More practice links checked the same way, all for a grade 3 learner:

- `/learner/stage/forge?graphSkillId=aivo.engineering.3.build-paperclip-switch` opens `forge_circuit`.
- `/learner/stage/lingua?graphSkillId=aivo.world-languages.3.compare-plural-politeness` opens `lingua_form_builder`.
- `/learner/stage/muse?graphSkillId=aivo.art.3.frame-with-viewfinder` opens `frame_sequence`.
- `/learner/stage/nova?graphSkillId=ccss-math.3.MD.C.5` opens `area_model`.
- Forge, Lingua and Nova have authored lessons at grade 3, so each of these practice links is offered once. Once it is completed, the next open serves an authored lesson. The Muse link repeats.

**Finding other kinds:** every kind's skill id is in `packages/lesson-shell/src/templates/studio-practice-manifest.ts:60` onward, with the grade to use. A kind whose skill is K or PRE_K cannot be reached this way on the web, because a K-band learner gets the kindergarten stage.

**In the lesson:** the studio is the step whose badge reads "{tutor} is showing you". Do not use "Skip to my turn" if you want to see the whole studio.

## What I could not determine

- Which build, flags and tenant overrides staging runs, and what your sessions were served.
- Whether your learner hit the tutor-page refusal, the K band or an empty cell.
- How often a real learner's planner objective selects a practice lesson. In `authored_only` the planner prefers skills that have an authored lesson (`adaptive-lesson-planner.ts`, owner decision 2026-11-06).
- How often a studio is removed after composition: by reading-demand withholding (`lesson-shell.ts:3985-4046`), the answer-isolation re-check (`:4334`) or certified-variant substitution (`:3663-3784`).
- Whether lessons generated in LLM modes mount studios.
- Time spent in studios: no timing data exists.
