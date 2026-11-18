# Learner-experience release: curriculum and assessment record

Branch `claude/new-session-4i1kjm`. This file is the plain account of what this work changed, what was run and
what was not. Numbers are quoted from generated records; where a number here and a record disagree, the record
is right.

**Nothing here is a production GO, a content qualification or a review.** No learner journey was executed on a
browser, a simulator or a device. No qualified person has read the content added here.

## 1. Base

| Fact | Value |
|---|---|
| `main` when the branch was cut | `bd1552a71bc83934d80a9a634fea9d1c72311aad` |
| Audit commit | `bd1552a71bc83934d80a9a634fea9d1c72311aad` |
| Commits on `main` since the audit | 0 |

`main` is the audit commit, so there was nothing to reconcile. The audit counts were recomputed on the branch
before any change (`pnpm k12:depth:check`, `pnpm k12:work-order:check`) and froze into
`baseline-bd1552a7.json`.

## 2. Counts, each with its meaning

| Count | Audit baseline | This branch | What it measures |
|---|---|---|---|
| Pre-K–12 objective ids (denominator) | 4,428 | 4,428 | The universe; adult entries (24) counted separately |
| Reviewed planner loop complete | 683 | 683 | The tutor planner binds a reviewed-of-record loop at STANDARD |
| Partial loop | 133 | 133 | Some reviewed teaching exists; the loop is not complete |
| Mapping only | 3,612 | 3,612 | A skill is mapped; nothing teaches it |
| Structural coverage complete | 698 | 698 | Every layer of the layered coverage report passes |
| Executed learner journeys | 0 | 0 | A journey on a supported client |

No count moved. The two scored lessons added here are not in the authored rotation, so they do not enter the
planner count or structural coverage; they appear in the work order as `review_pending`. Scope version
`2026-11-18.1`: 0 objectives added, 0 removed.

## 3. What the work order now says

`work-order.md` and the 16 shards. Each of the 4,428 rows carries, beyond what it had: its course, each route's
inventory and whether the committed policy lets that route serve it, committed receipts listed as what they are,
the evidence a completion records, equivalent forms, one computed status, one access status and the work owed.

| Status | Objectives |
|---|---|
| Qualified scored teaching | 0 |
| Scored teaching, not yet qualified | 495 |
| Observed or rubric-based (the 206 Pre-K observation objectives) | 206 |
| Review pending | 3 |
| Policy-held | 0 |
| Unscored practice | 62 |
| Missing content | 3,662 |

The 495 are the 477 complete planner loops outside Pre-K plus 18 objectives that an authored lesson-shell
lesson teaches without a complete planner loop. The 206 Pre-K objectives are observation, not scored teaching. "Not yet
qualified" is the repository's own verdict: 0 of 18,810 v3 assessment items are accepted for import, no serving
coverage cell is `supported`, and no journey is recorded.

Access: 35 objectives have a bound loop and a declared level with none (inaccessible response method). 16 are in
reading and 8 in writing.

All 224 grade and subject cells are kept. 208 have objectives anchored at the exact grade. Of the 16 that do
not, 15 resolve to their band sequence and 1 records missing coverage:

| Cell | Resolution | Band standards covering the grade | Taught at exactly this grade |
|---|---|---|---|
| coding 1, 2 | band sequence (CSTA 1A) | 18 | 3, 3 |
| coding 4, 5 | band sequence (CSTA 1B) | 21 | 1, 2 |
| coding 7 | **missing coverage** (CSTA 2) | 23 | 0 |
| coding 8 | band sequence (CSTA 2) | 23 | 2 |
| coding 10, 12 | band sequence (CSTA 3A, 3B) | 30, 58 | 1, 1 |
| math 10 | band sequence (CCSS high school) | 192 | 8 |
| reading 10, 12 | band sequence (CCSS ELA 9–10, 11–12) | 56 | 3, 2 |
| science 10, 11, 12 | band sequence (NGSS high school) | 71 | 5, 5, 3 |
| writing 10, 12 | band sequence (CCSS ELA) | 73 | 2, 2 |

"Resolved" means the reviewed skill graph grades at least one of the band's standards at that grade. It does not
mean a learner enrolled there is taught the band: most of each band is placed at the anchor grade, and a
learner record carries a grade and never a course. No applicability decision is recorded for any cell, because
none has been made.

## 4. Which route serves what

The tutor planner's reviewed-packs ledger and the lesson shell select different material. The planner binds
content packs. The lesson shell serves lesson-shell lessons and never a pack.

| Entry | What it does, as traced and run |
|---|---|
| Ordinary Today launch (lesson shell, no objective named) | The planner walks to its own target, preferring a skill an authored-rotation lesson teaches. A new grade 1 Sage learner was served `sage.stage-handoff.v1`, unbound; a new grade 3 Nova learner was served `nova.comparing-fractions.v1` (receipts `normal-entry-*`) |
| Objective named by topic intake (`objectiveGraphSkillId`) | The objective is pinned. Its lesson is served if one binds it, else a studio practice lesson for the exact skill |
| Teacher-assigned objective | The assigned skill is the goal. With prerequisites unmet the planner selects a prerequisite on the path first; with them met it selects the skill |
| Teacher objective pins (`teacher_objective_pins`) | Written by `/adaptive/domains/:tutorSlug/objective-pin`; read by adult oversight only. Prepare never reads them |
| Plain kindergarten launch | Opens the kindergarten lesson engine in tutor-svc, not the lesson shell. The objective is chosen by rotation over the kindergarten-labelled packs |
| Pre-K adult observation | assessment-svc. No web or mobile screen records a Pre-K observation: `recordPrekObservation` exists in `apps/web/src/lib/api/k-observations.ts` and nothing calls it |

A correction the work order now makes: the objective-depth ledger matches a lesson-shell lesson to an objective
by the lesson's display code, so it lists only `nova.unit-fractions.v1` (gated off) for `ccss-math.3.NF.A.1` and
misses `nova.comparing-fractions.v1` and `nova.fractions-number-line.v1`, which bind the skill by graph id and
are what a grade 3 learner is served. The delivery layer reads the binding the runtime uses. The ledger's own
counts were not changed.

Two things a reader should not infer from the existing records. The lesson-shell coverage matrix classes a serve
as `S` when the lesson goal is target or bridge; it does not tell a scored lesson from a studio practice lesson,
so an `S` cell can be unscored practice. And an objective the planner can teach is not thereby taught by an
ordinary lesson-shell launch.

## 5. The shared learning decision, and where each part is enacted

| Step | Enacted by | State |
|---|---|---|
| Select an objective from eligible evidence | `planAdaptiveLesson`, `decideNextSkill` | Runs. Mastery needs two fresh mastery-level sessions |
| Teach, guide, collect an independent response | The lesson's steps | Runs in the two scored lessons; each phase is checked by the completeness gate |
| After a misconception, change the representation | `misconceptionReteach`, `planContinuation` | Runs: a different model, then a fresh supported item |
| Or teach a prerequisite | The planner's prerequisite path | Runs for selection. No authored lesson teaches most prerequisites, so the serve is usually unbound |
| Return to the target on a fresh equivalent task | Reserve recheck form | Runs in the two scored lessons |
| Schedule a later check | `NextCheck` in `adaptive-domain-view.ts` | **Planned, not scheduled.** A delayed form is authored for both lessons; nothing serves it |
| Offer a harder target after strong evidence | `decideNextSkill` | Runs: a mastered skill is not planned again |
| Tell help that supplies the answer from access tools | Exposure ledger, audio ledger, hint credit | Runs: shown answer, audio of the stimulus, hints and adult help are each recorded differently |
| Age sets voice; the objective sets the work | Register in the copy; the skill in `graphSkillIds` | Held by the gate for the two lessons |

## 6. The two scored lessons

Sage `ccss-ela.1.RF.4c` (grade 1) and Nova `ccss-math.3.NF.A.3a` (grade 3). Each is a worked model, a guided
item with a reteach in a different representation and a fresh supported item, scored practice, one independent
check on a fresh item, a transfer item, a reserve recheck and a reserve delayed form. The contract, the forms,
the exposure rules and the receipts are in `docs/learning-experience/scored-lesson-handoff.md`; the reviewer
copy is items 36 and 37 of `content-review-packet.md`.

Both are disabled by default and review pending. A finding made while authoring: the studio practice lesson for
`ccss-ela.1.RF.4c` mounts the `phrase_reader` studio in `phrasing` mode (grouping words into phrases), which is
not the skill's construct (noticing a word that breaks the meaning and fixing it). The topic-map row is marked
`basis: subdomain-rule`, `qualification: unreviewed`. It is recorded here for the reading owner; the row was not
changed.

## 7. Band exemplars

Each row states what exists, what was executed in this work, and what the acceptance demonstration still lacks.
Nothing in this table was authored here except the two test cases named.

| Band | Anchor | Exists | Executed here | Still lacks |
|---|---|---|---|---|
| Pre-K | Sage `aivo.reading.prek.find-named-pictures`; Nova `aivo.math.prek.subitize-to-three` | Reviewed-of-record play packs (`ela-prek-fall-2026`, `math-prek-fall-2026`, `sealed_code_review`): model one named picture, a guided "Where is the duck?", independent naming, a reteach and a kitchen-book transfer. The child indicates with a finger, eyes or a pointer | A new case in `prek-observation-evidence.test.ts` on the exact skill: a declined opportunity stays `not_measured` and other play is offered; one partner-assisted response is `emerging` and produces no delivery level and no numeric placement; independent, prompted, partner-assisted and not-observed keep four separate counts by observer; one skill, however independent, is not the subject demonstrated. 12 of 12 passed | A screen that records the observation. The pack says each word is said once; whether repeating a spoken word counts as a prompt is a question for the early-childhood reviewer |
| K–2 | Grade 1 Sage `ccss-ela.1.RF.4c` | The scored lesson (section 6) | Route suite, 10 of 10 | Review; audio scope from the client; a device run |
| K–2 | Plain kindergarten with Nova `ccss-math.K.CC.A.1` | `math-k-lessons-fall-2026` (`owner_attested`) | A new case in `k12-7-k-lessons-objective.test.ts`: a launch naming no objective plans counting to 100, teaches before it asks, puts no key on the wire, and moves to another skill next time. 9 of 9 passed | A device run |
| 3–5 | Grade 3 Nova `ccss-math.3.NF.A.3a` | The scored lesson (section 6) | Route suite, 10 of 10 | Review; switch and AAC on the number line; a device run |
| 3–5 | Grade 5 Spark `ngss.5-PS1-4` | A studio practice lesson only (`spark.studio-practice.reaction_ledger.v1`, unscored). The planner audit refuses it: `no_usable_content` | Planner audit `band-exemplars-spark.json` | Everything scored: no reviewed loop, no lesson with a check, no evidence rubric. Written grammar is already outside the science scoring policy |
| 6–8 | A Grade 7 Spark goal with a Grade 5 prerequisite | The reviewed graph has no direct Grade 7 to Grade 5 edge. It has four two-step paths (below). The existing bridge suite passes 3 of 3 and states that no reviewed lesson teaches any grade 6–8 science skill | The paths were computed from the graph; the existing suite was run | A subject reviewer's choice of goal and validation of the relation; the warm-up, the bridge check and the return lesson. None was authored |
| 6–8 | Grade 8 Nova `ccss-math.8.G.A.5` | A studio practice lesson only (`proof_steps`, unscored) | None | A scored lesson |
| 9–12 | Nova `ccss-math.HSF.LE.A.1`; Sage `ccss-ela.RL.9-10.1`, `ccss-writing.9.W.1`; Spark `ngss.HS-PS2-1` | Reviewed-of-record planner loops, seven phases each. The ledger records `sealed_code_review`; the packs' own release notes say "AI-authored candidate for curriculum-owner review" | Planner audits `band-exemplars-{nova,sage,spark}.json`: each is planned on target | See the table below. No course exists to deliver "per course": a learner has a grade only |

### Grade 7 science: the four paths a reviewer can choose from

| Grade 7 goal | Grade 6 step | Grade 5 prerequisite | Content for the goal |
|---|---|---|---|
| `aivo.science.7.justify-trials-and-controls` | `aivo.science.6.refine-to-measurable` | `aivo.science.5.name-the-variables` | Partial loop in `science-6-8-fall-2026` |
| `aivo.science.7.find-patterns-and-error` | `aivo.science.6.compute-from-data` | `aivo.science.5.average-repeated-trials` | Partial loop |
| `aivo.science.7.argue-with-counterargument` | `aivo.science.6.sort-evidence-from-opinion` | `aivo.science.5.claim-evidence-reasoning` | Partial loop |
| `aivo.science.7.test-model-limits` | `aivo.science.6.model-system-parts` | `aivo.science.5.model-unseen-process` | Mapping only |

The first path meets the Grade 5 anchor: `ngss.5-PS1-4` itself requires `aivo.science.5.name-the-variables`. The
two NGSS grade 7 nodes do not reach grade 5 (`ngss.MS-PS2-2.g7` requires a grade 4 skill; `ngss.MS-LS2-4.g7` has
no prerequisite). Every prerequisite on all four paths is missing content. The relation is two edges long, so
"a Grade 5 prerequisite of a Grade 7 goal" is a reviewer's decision about whether to bridge two steps at once.

### High school: what each transfer form elicits

| Skill | Transfer and summative forms | Against the acceptance demonstration |
|---|---|---|
| `ccss-math.HSF.LE.A.1` | Transfer: a light simulation that grows by 20% of its current level. Summative: two logs of four equally spaced values | The learner selects the rule or the repeated operation. A justification is not elicited or scored. The summative is a table; the transfer is a narrative |
| `ccss-ela.RL.9-10.1` | Transfer: a stage-dialogue excerpt, "which pair best supports the inference" | Selecting textual evidence is elicited. Explaining the inference is not |
| `ccss-writing.9.W.1` | A 120–160 word written position, scored by rubric, in its own pack | The argument is scored separately, as required |
| `ngss.HS-PS2-1` | Transfer: a cart at constant mass under a doubled force. Summative: a prediction against a measurement interval | Force, mass and acceleration data are used. What the comparison controls is stated in the stem and not asked of the learner |

## 8. Advanced tracks

| Skill | Graph | Course label in the repository | Content |
|---|---|---|---|
| `aivo.math.11.derivative-as-limit` | `k12w2-math-9-12`, status `reviewed`; its header says "Provenance: ai_drafted. Reviewer: null" | "Calculus". No "AP Calculus" label appears anywhere | No pack, no lesson. Mapping only |
| `aivo.math.12.two-sample-inference` | same | "AP Statistics" (sub-domain `ap-statistics`, the course inventory and the graph header) | No pack, no lesson. Mapping only |

Boundaries. Prerequisites: `derivative-as-limit` requires `aivo.math.11.estimate-limits` and
`ccss-math.HSF.IF.B.6`; `two-sample-inference` requires `aivo.math.12.construct-confidence-intervals` and
`aivo.math.12.run-significance-tests`. The course inventory marks both `aivo_scope_units_pending_review`. A
learner cannot be assigned to either course: no course field exists. An objective description does not
establish coverage of a course, and nothing here supports an AP designation for either.

Two transfer forms were drafted so a reviewer has something concrete. They are drafts in this file only: not
registered, not served, not reviewed. The numbers were checked by computation.

**Calculus, a new table.** A tank's water height `h` in cm at time `t` in minutes:

| t | 1.5 | 1.9 | 1.99 | 2 | 2.01 | 2.1 | 2.5 |
|---|---|---|---|---|---|---|---|
| h | 5.375 | 8.059 | 8.900599 | 9 | 9.100601 | 10.061 | 15.625 |

Task: estimate how fast the height is rising at `t = 2`, and say why the table supports the estimate. Key: about
10 cm per minute (accept 9.9 to 10.1). Average rates on shrinking intervals: 13.25 on [2, 2.5], 10.61 on
[2, 2.1], 10.0601 on [2, 2.01] from the right; 9.41 on [1.9, 2], 9.9401 on [1.99, 2] from the left. Rubric, four
points: computes average rates over at least two shrinking intervals; uses both sides; states that they approach
one value; gives the unit and what it means. Errors to answer: taking the widest interval (13.25); reporting the
height (9); dividing the height by the time (4.5).

**Statistics, independent samples.** Two independent random samples of seedlings: lamp A, n = 40, mean 24.6 cm,
s = 3.2; lamp B, n = 36, mean 22.9 cm, s = 3.6. Task: give a 95% interval for the difference in mean height and
say what it does and does not show. Key: difference 1.7; standard error 0.785; interval about (0.1, 3.3) with the
conservative 35 degrees of freedom. The interval excludes 0, so the data are evidence of a difference in the
population means. It is not evidence that the lamp caused it unless seedlings were assigned to lamps at random.
Rubric, four points: correct standard error for two independent samples; a correct interval; an interpretation
in context; the limit on what can be concluded. Errors to answer: pooling as if paired; reading the interval as
the range of individual heights; claiming cause.

## 9. Subjects

The same completeness rule applies to every subject: a goal bound to a skill, a model, a guided response, an
independent or observed response, a reply to the likely error, another explanation, a fresh form and a later
form. What counts as evidence differs. The scoring mode and expression policy below are the repository's own
(tutor shell registry; `task-support/coverage-matrix.md`); the appropriate evidence is stated from them.

| Subject | Tutor | Scoring mode | Evidence that fits the subject | Scored, not qualified | Unscored practice | Missing | Access gaps |
|---|---|---|---|---|---|---|---|
| math | Nova | graded | Keyed and tool responses; reasoning by rubric | 65 | 21 | 445 | 0 |
| reading | Sage | graded | Keyed responses on unseen text; audio of the text changes the evidence | 69 | 0 | 312 | 16 |
| writing | Sage | graded | A portfolio rubric on the learner's own text; grammar only when it is the target | 38 | 0 | 363 | 8 |
| science | Spark | graded | A claim supported by observations, by rubric; written grammar is never scored | 27 | 6 | 211 | 2 |
| social-studies | Chrono | graded | Corroborating two sources, by rubric; chronology by key | 83 | 1 | 386 | 0 |
| geography | Atlas | graded | Reading a map with an accessible legend, by key; comparison by rubric | 23 | 7 | 204 | 0 |
| coding | Pixel | graded | A program against test cases (deterministic) plus an explanation by rubric | 24 | 2 | 94 | 2 |
| engineering | Forge | gentle | A design-constraint rubric; a build accepted, not marked wrong | 12 | 2 | 93 | 3 |
| world-languages | Lingua | graded | The named language target in its locale; expression is the target | 13 | 4 | 185 | 0 |
| speech | Echo | gentle | Speaking practice is participation. A verified assessment of the exact construct needs a qualified scorer; an access alternative is not a speech score | 20 | 1 | 208 | 0 |
| social | Harmony | gentle | Private reflection, credited as participation. Feelings are never ranked | 16 | 4 | 175 | 4 |
| music | Cadence | graded | Creative practice; a reviewed domain rubric where a skill is observable | 23 | 7 | 192 | 0 |
| art | Muse | unscored reflective | Creative practice and a portfolio; never a graded check | 14 | 6 | 203 | 0 |
| physical-education | Vigor | gentle | A planning or movement option, learner-paced. Device or adult observations stay within the approved limits | 21 | 1 | 177 | 0 |
| executive-function | Compass | graded | A sequencing choice or a planning strategy the learner makes | 25 | 0 | 157 | 0 |
| life | Compass | graded | The same, on daily-living routines; an adult observation where the routine is offscreen | 22 | 0 | 257 | 0 |

The Pre-K rows of every subject (206 in all) are adult observation and are not in the scored column. The 3
review-pending objectives are in math (2) and reading (1). No objective is policy-held, and no subject has a
qualified cell.

What is not built for any subject except reading and math: a lesson-shell lesson with a real check written for a
skill, a reply per misconception, a reserve form, and a delayed form. The missing-content objectives are
listed row by row in the shards with the kind of work each owes.

## 10. Reviews of record, as they stand

| Content | Review of record | Changed here |
|---|---|---|
| 126 studio practice wrappers | `owner-attested:2026-11-14`, wrapper copy only | No |
| 2 Nova pinned-studio wrappers | Pending; reviewed by no one | No |
| Content packs | As the ledger records: `sealed_code_review`, `owner_approved`, `owner_attested` | No |
| 2 scored lessons | None. `draft_pending_review` | Added |
| v3 assessment items | 0 of 18,810 accepted | No |

No reviewer identity, decision or signature was created. The reviewers in the route suite are test fixtures in a
disposable database, named synthetic in every row, and are deleted when the suite ends.

On 2026-11-18 the owner reported that the subject reviewer and the access specialist approved both scored
lessons. I could not confirm it: no record is committed, main is unchanged, and the one review table I can read
is a local database with no rows. I did not enter the decisions, because the review route accepts them only from
a signed-in person and the repository's rule is that an AI system never records a human review. The table above
therefore still reads `draft_pending_review`. The decisions are recorded with `pnpm review:sign` and reach the
work order through `scored-lesson-review-record.json` (handoff, section 3.4). With that record in place the
three rows move to `policy_held`, not to a qualified status: I checked this by planting a record, regenerating,
and removing it again.

## 11. Gates G1–G9

The brief names gates G1 to G9 and three by subject: recognition (G3), instructional coverage (G4) and review
(G5). The repository does not define them, so they are not cited by number anywhere in the code. By subject:
instructional coverage is the status table in section 3; review is section 10 and the two pending items;
recognition was not touched (`learner_completion_recognition`, migration 0416, belongs to the backend owner).
A practice-only completion of a scored lesson records no skill evidence; whether it should grant recognition is
that owner's call.

## 12. Run, not run, outstanding

Run on one local machine, Node 22, PostgreSQL 16 migrated from the repository journal, synthetic rows only.

| Suite | Result |
|---|---|
| `scripts/curriculum/__tests__/k12-7-delivery.test.mjs` | 26 passed |
| `scripts/review/__tests__/sign-scored-lesson-review.test.mjs` | 25 passed (console-login follow-up re-run on Windows / Node 24; validation limitations in the scored-lesson handoff, section 4) |
| `scripts/curriculum/__tests__/k12-7-tooling.test.mjs` | 11 passed |
| `services/learning-svc` full suite, real PostgreSQL (includes the 10 scored-lesson cases) | 1,410 passed, 0 failed, 0 skipped |
| `services/learning-svc` scored-lesson file alone, after the signing command and its corrections, token renewal and confirmations were added (12 cases) | 12 passed, 0 failed, 0 skipped; the full suite was not re-run after them |
| `services/assessment-svc` `prek-observation-evidence.test.ts` | 12 passed |
| `services/tutor-svc` `k12-7-k-lessons-objective.test.ts` | 9 passed |
| `packages/lesson-shell` full suite (247 files, includes the 35 scored-lesson cases) | 21,422 passed, 0 failed |
| `packages/feature-flags` | 143 passed |
| `apps/web` typecheck | pass |
| `apps/web` lesson shell, stage and server tests (395 files) | 5,072 passed, 0 failed; 6 database-only files (22 cases) skipped for want of a database URL in that run |
| `apps/mobile` typecheck; `FractionLineNative.test.tsx` | pass; 8 passed |
| Freshness checks: depth, coverage, band sequence, work order, fixtures, course inventory, runtime policy, scope matrix, packet, manifest, flag parity, down migrations | pass |

Not run: the full suites of `assessment-svc` and `tutor-svc` (one file each ran, named above); the web tests
outside the lesson shell, stage and server directories; the rest of the mobile jest suite; Playwright; any browser,
simulator or device; any assistive technology; text-to-speech; `helm`-based checks; `release:adaptive-gates`;
GitHub Actions. The runtime receipts under `fixtures/k12-7` were not regenerated, so the two new exemplar cases
have no committed receipt.

The sealed evidence packet in `docs/release/k12-7-evidence` does not describe this branch. Its `verify` command
already reported two files that differ at the audit commit (`k12-7-runtime-flags.json` and
`adaptive-runtime-policy.json`), and reports a third here (`work-order.json`). I did not seal a new packet:
`HANDOFF.md` makes that a separate commit after the receipts and the gate list are regenerated on a clean tree.

Outstanding human decisions: four review records for the two lessons (reported approved, not yet on record); the Grade 7 science goal and relation;
the high-school course map (open item A7); whether a repeated spoken word is a prompt in Pre-K; the planner
preference and the delayed check (runtime owner); the recording screen for Pre-K (frontend owner).
