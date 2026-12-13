# Red-team review: learner journeys

Branch reviewed: `release/completeness` at `32cfd1e7`, rechecked at `b46ee2a07` and `88f310241` (see 1.1 and 1.2). Date: 2026-11-28.
Team: UX/UI, database, AI/ML and infrastructure engineers, working as four investigators in parallel, one per journey.

This review checks eight things a learner should get from AIVO. Items 6 to 8 were added on 2026-11-28 after the first pass.

1. Lessons that teach at the learner's functional level, not their enrolled grade, and get harder as the learner masters work.
2. A discovery baseline that is tied to what parents and other caregivers report, so the learner is measured on the right things.
3. Assessments a child does not find boring or confusing.
4. Lessons that teach first, then guide practice, then let the learner practise alone.
5. A Homework Helper that takes a scanned, uploaded or typed problem and tutors the learner through it step by step without doing it for them.
6. The same journey in every subject the platform offers, not only math and ELA.
7. A Learning Studio that accepts and renders generated lessons.
8. A working area in every lesson, like a scrap pad, where the learner writes and solves with a stylus or finger, turns the work in, and the system reads it, judges it and uses it to adapt later lessons.

Section 6 turns the findings into seven workstreams. Each workstream is split into four tasks, one for each coding agent (Claude Code, Devin, Codex, Antigravity). Each agent works on its own `wip/` branch, and one lead agent merges them and is the only one that pushes to a branch that runs GitHub Actions.

## 1. Method and evidence

- Every finding was traced to executable code or deployment values at `32cfd1e7`. Documentation was not accepted as evidence of behaviour.
- Investigator reports, with every path and line, are in [`evidence/`](evidence/):
  - [A: lessons at the functional level](evidence/A-lesson-level.md)
  - [B: baseline and caregiver assessments](evidence/B-baseline-caregiver.md)
  - [C: assessment experience, and teach then practice](evidence/C-assessment-ux-teach-practice.md)
  - [D: Homework Helper](evidence/D-homework-helper.md)
  - [E: every subject, and the Learning Studio](evidence/E-subjects-studio.md)
  - [F: scrap pad, turn-in and feedback](evidence/F-scratchpad-turnin-feedback.md)
- I re-read the code behind every P0 and the main P1 findings before writing this summary: A-01, A-02, B-01, C-A1, C-A4, C-A5, C-B1, HW-01, HW-03 and HW-05, and for the second pass STU-01, SUB-01 and INK-01 to INK-04. All held.
- Screenshots in `evidence/`: `design-BaselineAssessment-1280.png` is the design handoff. `recon-baseline-item-1280.png` rebuilds the shipped item screen from its real classes and tokens. The item text in the rebuild is invented and web fonts were blocked.
- Nothing was run against staging or production. No unit tests were run; the checkout had no `node_modules`. One probe script exercised the Python answer-withholding validator (HW-04).

### 1.1 `main` compared with `release/completeness`

I checked whether `main` holds fixes that `release/completeness` lacks, because that would make some findings already solved elsewhere. It does not.

- `origin/main` was force-moved on the remote. It now points to `20433c25` (2026-11-25). Earlier it pointed to `d0942817` (2026-11-23).
- With full history fetched, both commits are ancestors of `release/completeness`. `git rev-list --count release/completeness..20433c25` and `release/completeness..d0942817` both return 0.
- A shallow clone makes `d0942817` look like it carries 120 extra commits, because the shallow boundary hides the shared history. That is an artifact of the clone, not missing work.
- While this review ran, `release/completeness` moved from `32cfd1e7` to `b46ee2a07`, with two commits:
  - `26a4406f8`, CI fixes;
  - `b46ee2a07`, "integrate Codex Wave 5 UI journeys". It adds parent placement-consent cards on web and mobile, localized homework-oversight review, district brain review and persona spec changes.
- None of the 74 changed files is a file behind a finding. The persona spec change does not add the A-11 assertions. Every finding still stands at `b46ee2a07`.
- Codex has used the name "Wave 5" for that integration. The plan in section 6 is therefore called the **LJ wave** (learner journeys), and its branches use `lj`.
- WS1's Codex task builds on the new `ParentPlacementConsent` components rather than starting over.

### 1.2 Recheck at `88f310241`

`release/completeness` moved again during the second pass, with three commits:

- `766d2cd80`, Devin Wave 5: verified reserve, Studio adult review, Spanish feedback and TTS;
- `22971b976`, Claude Code Wave 5 fixes;
- `88f310241`, CI fixes.

Six cited files changed. What that does to the findings:

- **STU-03 is partly fixed.** Studio reserve rows no longer carry hard-coded passing gates: authored rows say `not_reviewed` with `allPassed: false`, and generated rows pass the unified gate before they are stored. Hollow rows are still created under `authored_only`.
- **SUB-04 and INK-09 moved a little.** Studio compose steps can now be scored against expected words (`studio-utterance-match/1`). Adults can accept or send back Studio work that waits for review. Neither turns in pen strokes or reads handwriting.
- **Everything else stands**, including STU-01: `lesson-studio-reserve.ts:223, 256` and `lesson-studio-generation.ts:347` are unchanged in substance. A-01's file changed only in an export.

The test persona from the 2026-11-27 review is reused here, with math functioning at grade 5: enrolled grade 7, math at grade 5, ELA on grade, IEP with read-aloud and extended time, interested in soccer, Spanish-speaking parent. A second persona covers B-01: a grade-4 learner with a physical disability who reads on grade level and uses a device with a partner's help.

## 2. Verdict

| Requirement | Status at `32cfd1e7` | Core reason |
| --- | --- | --- |
| Lessons use the per-subject functional level | Partial | Serving still uses delivery-policy v1, which puts the persona's grade-5 math at **grade 7**. The corrected v2 band (grade 5) is served only after a parent approves a consent card. Nothing reminds the parent or escalates. |
| Grade-7 material brought down to grade-5 presentation | Not delivered | The WS2 leveling code from Wave 4 is computed and dropped. No route calls it. Learners get grade-5 skills in grade-5 language. Zero certified variants exist. Production generation is off. |
| Difficulty rises toward the enrolled grade | Partial | Skills and scaffolds climb on their own. Each grade-band step needs an adult. A re-baseline resets an approved band to v1. The climb can stall on a refused lesson. |
| Baseline tied to caregiver assessments | Weak, one link misfires | By design (ADR 0009 Rule A), adult reports only change presentation, never ability estimates. The one routing switch they control sends a motor-access learner to an unscored path. Many caregiver answers are stored and never read. Parent and baseline results are never compared. |
| Assessments are engaging and child-friendly | No | The shipped baseline is a plain text quiz with an engineering label on every item. Answer choices are never read aloud. There is no length cue. Two "can't access" taps end the run. The designed world, character and picture choices are not built. |
| Teach, then guided practice, then independent practice | Partial | Authored lessons teach first, but only tests enforce it. "Guided" steps look and score like independent ones. Homework puts a quiz in the learn stage. Four lesson hosts apply four different teach and feedback rules. |
| Homework Helper tutors step by step | No in production | Photos and scans cannot be read in production (no vision model is configured). The tutor uses owned models only, with no fallback. There is no step plan, only a hint ladder. A full worked solution unlocks after one attempt and three hints. Typed homework goes down a thinner path. |
| The same journey in every subject | No | The platform offers 16 subjects through 14 tutors. Authored, scorable lessons stop at grade 5 for 12 of 14 tutors; writing and life skills have none at any grade. The baseline measures 5 academic subjects; the other 9 fall back to the enrolled grade. Answer checkers exist for 6 subjects and run for none. |
| Learning Studio accepts generated lessons | No in production; partly in staging | Production cannot generate, yet Today now sends learners into the Studio, which refuses every fresh lesson and offers a Retry that never works. In staging, only bridge tenants get Studio lessons, they are written from a raw skill id, they are unscored, and no single validation runs before rendering when the unified host is off. |
| Scrap pad, turn in, feedback loop | No | The pad a learner sees in a lesson saves only on the device and is never graded. A server path for turning in pad work exists but no screen calls it. Production has no storage configured for it, and nothing in the platform can read handwriting. So nothing is judged and nothing reaches mastery. |

## 3. What a learner experiences today

**Lessons.** The persona finishes discovery. Math is stored at grade 7 because policy v1 reads θ = 0.55 as "no drop". The parent gets a consent card proposing grade 5. Until they open it, the child gets grade-7 math at grade-7 reading demand. After approval, the planner picks a grade-5 skill and teaches it with grade-5 material. That is remediation, not the grade-7 objective brought down to grade 5. The parent summary still says "AIVO kept the Grade 7 learning goal". As grade-5 skills are mastered, the walk reaches grade-6 and grade-7 skills. Any authored lesson that reads above grade 6.5 is then refused, and the queue that should prepare a leveled version has no consumer.

**Discovery and caregivers.** A parent who answers "With a partner's help" for device interaction gets the child tagged PRE_SYMBOLIC. Discovery then takes the observational path and records every subject as not measured, even for a child who reads on grade level. The SLP's focus-area answers never reach the Speech area. The baseline writes a fixed 15-minute attention value that overrides what the parent and teacher reported, and the profile does not mark it as a default.

**Assessment screens.** A kindergartner hears the question only after tapping a small grey "Read to me" button. The choices are never spoken and have no pictures. The screen shows "reviewed_bank · frozen item 4" above the question. There is no sense of how long it lasts; the run is 6 to 20 items and can reach 36. Tapping "Can't access this item" twice in a row ends the run without warning. On a phone, the answer button sits below the first screen.

**Lessons, teach to practice.** Production's authored lessons do open with teaching. The "we do" step uses the same tile component and scoring as the quiz. A full show-then-try-together-then-solo cycle appears only when a teaching segment is attached.

**Homework.** In production, a photo ends at "We couldn't read this photo." Typed homework goes to the lesson shell as a six-step template with no model-written coaching. On the photo path, when it works, each reply moves a hint rung, and asking "why?" spends a hint. After one attempt (a bare number counts) and three hints, the full solution can be shown, by default even when nothing checked it. The answer-withholding check misses prose answers and word problems with no stored key.

**Every subject and the Studio.** A grade-8 learner who opens science, reading or art in production finds no authored lesson for their grade group. They get an unscored practice lesson that writes no evidence, or "no lesson for your grade". Writing and life skills never get a Studio lesson because the Studio only ever picks a tutor's first subject. Meanwhile the nightly reserve job creates Studio assignments for Today's tasks, Today rewrites the tile to `/learner/studio/<id>`, and the Studio refuses with a retryable "preparing" error.

**Scrap pad.** The pad in the lesson support tray works with a finger or mouse on web and mobile, but its footer says "Saves on this device · never graded". Nothing the learner writes can be turned in. A fuller pad with templates and tracing guides exists only on a page nothing links to. If a screen did send the work, production would try to save it to a read-only disk, and the only recognizer counts strokes rather than reading them.

**What works and should be kept:** answer keys stay on the server, there are no red X's or timers, hints and reteaches are recorded for adults, Homework Helper confirms each recognised question before coaching, learners can move between questions, save and resume, and the end-of-lesson summary separates independent from supported work. Teaching studios are registered for all 14 tutors on web and mobile, and the server side of the scrap pad (sessions, signed receipts, a `scratchPad` field on lesson answers, an ink artifact type) is largely built.

## 4. Findings by journey

IDs match the evidence reports. P0 blocks the requirement, P1 degrades it, P2 is polish.

### 4.1 Functional-level lessons ([evidence A](evidence/A-lesson-level.md))

| ID | Sev | Finding | Key evidence |
| --- | --- | --- | --- |
| A-01 | P0 | Grade-7 math is served until a parent approves the v2 placement | `services/assessment-svc/src/services/curriculum-alignment.ts:270`, `baseline-finalizer.ts:923`, `packages/scoring/src/delivery-level.ts:241` |
| A-02 | P0 | "Bring grade 7 down" is on no live path: `lessonTarget` is unused, `selectAuthoredServePlan` and `runOfflineLevelingPipeline` have no callers, ai-svc never gets `target_objective` | `services/learning-svc/src/services/adaptive-lesson-planner.ts:1153`, `content-variant-gate.ts:268`, `routes/lesson-shell.ts:3746, 4253` |
| A-03 | P1 | Only prose readability is checked; nothing checks number size, step count or representations | `services/learning-svc/src/services/grounding-gates.ts:613` |
| A-04 | P1 | The climb to grade 6 and 7 can stop on `content_variant_unavailable`; the request queue has no consumer | `routes/lesson-shell.ts:4768-4820` |
| A-05 | P1 | A re-baseline overwrites a parent-approved band with v1 | `curriculum-alignment.ts:349` |
| A-06 | P1 | Every band step needs an adult; web mastery labels a grade-5 skill "on grade level"; mastery model off in production | `progression-candidates.ts:245`, `web-mastery-writer.ts:154` |
| A-07 | P1 | Learning Studio skips the grade-target resolver and governed overlay, falls back to enrolled grade silently | `lesson-studio-plan.ts:724-733` |
| A-11 | P1 | The release gate does not assert target grade or readability for the persona | `.github/workflows/adaptive-persona-release-gate.yml`, `e2e/tests/adaptive-persona.spec.ts` |
| A-08, A-09, A-10, A-12 | P2 | Parent copy overstates; two placement writes fail quietly; no RLS on `learner_adaptive_profiles`, `profile_recommendations_v2`, `content_variant_requests`; stale comments | see evidence |

Of the prior review's findings, these are now fixed: finalize aborts on `write_failed`, the ramp reads the governed overlay, the Studio and shell refuse generation without an IEP, goals survive a missing learner name, and generated readability is a hard gate.

### 4.2 Baseline and caregiver assessments ([evidence B](evidence/B-baseline-caregiver.md))

| ID | Sev | Finding | Key evidence |
| --- | --- | --- | --- |
| B-01 | P0 | A motor-access answer ("partner's help", "hand-under-hand") sets PRE_SYMBOLIC and switches academic measurement off | `services/assessment-svc/src/services/legacy-functioning-level.ts:47-58`, `routes/baseline-run.ts:1080-1085` |
| B-02 | P1 | The web SLP form never fills the Speech area; the bridge drops the fields the producer reads | `apps/web/src/server/services/assessment/sync.ts:186-201`, `services/speech-sel-producer.ts:172-177` |
| B-03 | P1 | Baseline neutral defaults (15-minute attention) override adult evidence and are not marked as defaults | `services/adaptive-profile-writer.ts:462`, `services/profile-synthesizer.ts:602-603` |
| B-04 | P1 | Caregiver concerns never change which subjects get more items or where a run starts | `services/adaptive-baseline-runner.ts:97-117` |
| B-05 | P1 | Many caregiver items are stored and read by nothing (switch timing, AAC layout, OT/PT/BCBA focus, family priorities) | `services/evidence-extractor.ts:99`, `baseline-access-context.ts:420-431` |
| B-06 | P1 | The only parent-versus-baseline comparison is always empty for new parents and mixes scales | `services/canonical-assessment.ts:393-399` |
| B-12 | P1 | No RLS on caregiver assessment, evidence ledger and profile tables; ledger query ignores its tenant argument | `services/evidence-ledger.ts:81-91` |
| B-13 | P1 | Any accepted caregiver can read diagnoses and professional notes in parent insights | `routes/parent-insights.ts:46-58, 104-139` |
| B-07 to B-11, B-14, B-15 | P2 | Synthesis not re-run at finalize; weights follow role labels; counselor input dropped; readiness gate satisfied by "unknown"; one θ across subjects in legacy mode; revoked contributors still count | see evidence |

### 4.3 Assessment experience ([evidence C, journey 1](evidence/C-assessment-ux-teach-practice.md))

| ID | Sev | Finding | Key evidence |
| --- | --- | --- | --- |
| C-A1 | P0 | Pre-readers cannot hear the answer choices; choices are text only; read-aloud is off until tapped | `apps/web/src/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner.tsx:475`, `apps/web/src/lib/api/baseline-new.ts:30`, `apps/mobile/src/screens/Baseline.tsx:779` |
| C-A2 | P1 | The richer Discovery player and the game-like design are not what learners see | `AdaptiveBaselineRunner.tsx:2222-2227`, `services/assessment-svc/src/routes/discovery-player.ts:55-60` |
| C-A3 | P1 | No length cue; 6 to 20 items, up to 36 | `packages/adaptive-baseline/src/index.ts:218-230` |
| C-A4 | P1 | Engineering provenance chip shown to children | `AdaptiveBaselineRunner.tsx:1958` |
| C-A5 | P1 | "Can't access" counts as a skip; two skips end the run with no warning | `AdaptiveBaselineRunner.tsx:2094`, `packages/adaptive-baseline/src/index.ts:637` |
| C-A6 | P1 | Voice, AAC, switch and helper modes change nothing on the item | `AdaptiveBaselineRunner.tsx:376, 779` |
| C-A7 to C-A10 | P1 | Mobile drifts from web; a dropped connection is a dead end; hard-coded English and ignored placement language; answer button below the fold on phones | see evidence |
| C-A11 to C-A15 | P2 | No age adaptation; theme only tints; raw colours; copy mismatch ("Not sure yet" vs "Skip"); design handoff overflows on phones and shows stars, which breaks the no-reward rule for discovery | see evidence |

### 4.4 Teach, then guided, then independent ([evidence C, journey 2](evidence/C-assessment-ux-teach-practice.md))

| ID | Sev | Finding | Key evidence |
| --- | --- | --- | --- |
| C-B1 | P1 | The lesson schema does not require a teach step; only template tests do | `packages/lesson-shell/src/types.ts:588-600`, `packages/lesson-shell/tests/templates.test.ts:36-50` |
| C-B2 | P1 | Guided steps look and score like independent ones | `apps/web/src/components/learner/lesson-shell/StepActivity.tsx:383-397`, `packages/lesson-shell/src/score.ts:236-240` |
| C-B3 | P1 | Homework puts a quiz question in the learn stage | `packages/lesson-shell/src/templates/homework.ts:44` |
| C-B4 | P1 | Four lesson hosts, four teach and feedback models; kindergarten never retries an item after a reteach; Studio has no teach phase | `services/tutor-svc/src/lib/k-lesson-steps.ts:476-512`, `services/learning-svc/src/services/generated-studio-v1/src/core/types.ts:36-62` |
| C-B5 to C-B7 | P2 | Teach card passes on one tap; adaptation inside a lesson only goes down; English-only summary lines | see evidence |

### 4.5 Homework Helper ([evidence D](evidence/D-homework-helper.md))

| ID | Sev | Finding | Key evidence |
| --- | --- | --- | --- |
| HW-01 | P0 | Photos and scans cannot be read in production; no `aivo-vision` in the served model list | `infra/helm/aivo-service/values-production-ai-svc.yaml:92`, `services/ai-svc/src/ai_svc/vision/aivo_ocr.py:232-242` |
| HW-02 | P0 if owned models are not serving | Homework chat is owned-model only, fails to a 503; web ignores the fallback cue; raw text stored as "adapted" | `services/ai-svc/src/ai_svc/routes/homework.py:1028-1050`, `services/tutor-svc/src/routes/homework.ts:1640, 1663-1666` |
| HW-03 | P1 | Full solution unlocks after one attempt and three hints, by default unverified, with no adult control | `services/tutor-svc/src/lib/homework-solution-reveal.ts:15-34, 393-412` |
| HW-04 | P1 | Answer-withholding misses prose answers and keyless word problems | `services/ai-svc/src/ai_svc/services/homework_coaching.py:73-92`, `packages/answer-withholding/src/index.ts:599-768` |
| HW-05 | P1 | No step plan for the learner's problem; every reply moves a hint rung, "why?" included; the UNDERSTAND/PLAN/SOLVE/CHECK engine runs only in the inert homework-svc | `services/tutor-svc/src/routes/homework.ts:518-529`, `services/homework-svc/src/services/homework-step-engine.ts:34` |
| HW-06 | P1 | Typed homework takes a thinner path than photo homework | `apps/web/.../HomeworkIntakeClient.tsx:867-891` |
| HW-07 | P1 | No read-aloud for hints or chat on web | `apps/web/.../HomeworkWorkspace.tsx:1615-1630` |
| HW-08 | P1 | Children's photos stored unredacted, base64 in Postgres, no tenant column, no RLS, no retention | `services/tutor-svc/src/routes/homework.ts:1647-1660`, `packages/db/src/schema/homework.ts:56-79` |
| HW-09 to HW-14 | P2 | HEIC and scanned PDFs refused; summary does not feed mastery; no verified "correct"; weak integrity signal for adults; time allowance ignores extended time; homework-svc docs mislead | see evidence |

### 4.6 Every subject, and the Learning Studio ([evidence E](evidence/E-subjects-studio.md))

The full 16-subject by 7-capability matrix is in evidence E, section 3.

| ID | Sev | Finding | Key evidence |
| --- | --- | --- | --- |
| STU-01 | P0 | In production, Today routes learners into a Studio that refuses every fresh lesson, with a Retry that never works (web and mobile) | `services/learning-svc/src/services/lesson-studio-reserve.ts:221, 254`, `services/learning-svc/src/services/lesson-studio-generation.ts:347`, `services/learning-svc/src/routes/lesson-studio.ts:337-351, 550-551`, `apps/web/src/lib/studio-slices/todayLaunch.ts:27` |
| SUB-01 | P0 | Authored, scorable lessons stop at grade 5 for 12 of 14 tutors; writing and life skills have none at any grade; grade 6 to 12 learners get unscored practice or `no_lesson_for_grade` | `packages/lesson-shell/src/templates/nova-band.ts:388, 509, 628`, `packages/lesson-shell/src/select.ts:458-472`, `services/learning-svc/src/routes/lesson-shell.ts:4384-4389` |
| SUB-02 | P1 | The baseline measures 5 academic subjects; 9 fall back to the enrolled grade; the placement probe cannot go above the highest authored lesson (grade 2 for music and art) | `services/assessment-svc/src/services/curriculum-alignment.ts:452-458`, `services/learning-svc/src/services/placement-probe.ts:82-88, 105` |
| SUB-03 | P1 | The empty-grade practice fallback writes no skill evidence, so adaptation stalls there | `studio-practice.ts:189` |
| SUB-04 | P1 | Subject answer checkers exist for 6 subjects and run for none; Today Studio assignments are created with `scoring: null` | `packages/scoring/src/subject-checkers.ts:14-45`, `services/learning-svc/src/services/lesson-studio-plan.ts:1083` |
| SUB-05 | P1 | The Studio uses only a tutor's first subject, misses multi-word subject keys, and reads Compass under the wrong key | `lesson-studio-plan.ts:729-731, 1005, 1029` |
| STU-02 | P1 | Studio lessons from Today are generated from a raw skill id, with no subject-accuracy check or second reviewer | `lesson-studio-plan.ts:1008-1010`, `lesson-studio-generation.ts:461`, `lesson-studio-review.ts:37-39` |
| STU-03 | P1 | The `authored_only` Studio reserve stores hollow lessons. Partly fixed at `88f310241`: the gates now say `not_reviewed` instead of passing, but the rows are still created | `lesson-studio-reserve.ts:162-199` |
| STU-04 | P1 | No single validation stands between a generated lesson and the screen when the unified host is off | `routes/lesson-studio.ts:623-669`, `apps/web/src/components/learner/studio/StudioSequenceClient.tsx:121-145` |
| STU-05 | P1 | The unified Studio host cannot render `manipulate`, `ink`, `move`, `pads` or teaching segments, and offline lessons use it | `apps/web/src/components/learner/studio/LearningStudioHost.tsx:754, 785-786` |
| SUB-06, STU-06 to STU-09 | P2 | No speech, listening, movement or performance tool in the Studio; raw error codes shown to children and the `readyTutors` offer unused; video and audio only in the unified host; staging Studio flag probably inert at build; Studio tables enable but do not force RLS | see evidence |

### 4.7 Scrap pad, turn-in and feedback ([evidence F](evidence/F-scratchpad-turnin-feedback.md))

| ID | Sev | Finding | Key evidence |
| --- | --- | --- | --- |
| INK-01 | P0 | The in-lesson pad is scratch only: saved on the device, "never graded", separate from the answer | `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx:5-8`, `apps/web/src/components/learner/stage/StageScratchpad.tsx:30`, `apps/mobile/src/screens/TutorStage.tsx:1552-1561` |
| INK-02 | P0 | The server turn-in path is never used: no web or mobile screen calls recognize or confirm, or sends a scratch pad receipt with an answer | `packages/lesson-shell/src/types.ts:1608`, `services/learning-svc/src/routes/lesson-shell.ts:6975`, `apps/web/src/lib/api/index.ts:6836, 6841` |
| INK-03 | P0 | Production has no storage for turned-in work: no `SCRATCH_PAD_S3_*` value anywhere in `infra/`, so the store falls back to local disk on a read-only filesystem | `services/learning-svc/src/lib/scratch-pad-storage.ts:19-26`, `infra/helm/aivo-service/values.yaml:57` |
| INK-04 | P0 | Nothing can read handwriting: the only recognizer is rule-based, and learning-svc reads `MATH_RECOGNIZER_URL` while the cluster sets `MATH_RECOGNIZER_SVC_URL` | `services/math-recognizer-svc/src/services/rule-based-recognizer.ts:166`, `services/learning-svc/src/services/scratch-pad-recognizer.ts:21-26`, `infra/k8s/web/base/svc-urls-configmap.yaml:41` |
| INK-05 | P1 | Every pad mode defaults to `assistive` or `none`; scoring needs `scored`, which nothing sets | `packages/scratch-pad/src/recognition.ts:84` |
| INK-06 | P1 | The lesson schema cannot say "this step takes drawn or handwritten work" | `packages/lesson-shell/src/constructed-response.ts:45` |
| INK-07 | P1 | The durable pad shows a stroke count as "Aivo's reading", has no correction box, and "Send it as it is" skips confirmation | `apps/web/.../ScratchPadSurface.tsx:251, 417`, `packages/scratch-pad/src/stroke-model.ts:179-195` |
| INK-08 | P1 (latent) | Process scoring marks any three scribbles "Correct" and mints a correct receipt, including on summative `draw` steps | `packages/scoring/src/index.ts:287-295` |
| INK-09 | P1 | Adult review reads the web app's own store, not learning-svc, and shows neither the step nor the verdict | `apps/web/src/components/shared/ScratchPadWorkReview.tsx:25-26` |
| INK-10 | P1 | Pad mastery writes carry no `supported` flag, so guided work could count as independent | `services/learning-svc/src/lib/scratch-pad-mastery.ts:35-46` |
| INK-11 | P1 | Mobile marks every point as touch (no stylus or palm distinction); the lesson web pad has no templates, pressure or pointer capture; no canvas zooms | `apps/mobile/src/components/ScratchPadCanvasNative.tsx:76` |
| INK-12 to INK-14 | P2 | No RLS and no file deletion for pad data; math-recognizer port and health path disagree between infra and CI; the best canvas is on an unlinked page | see evidence |

In production the mastery model is also off (A-06), so even a wired turn-in would move only the EWMA evidence path.

## 5. Product decisions (recorded 2026-11-28)

The product owner accepted all five recommendations on 2026-11-28. They are binding for the LJ wave. IDs use the `LJ-D` prefix so they are not confused with finding severities or with decisions D1 to D7 of the 2026-11-27 review, which all still stand.

| # | Question | Recorded answer | What it means for the work |
| --- | --- | --- | --- |
| LJ-D1 | What is served between discovery and the parent's placement consent (A-01)? D2 says a placement change needs consent. | Ask for consent **before** discovery, at onboarding: "If discovery finds a different working level, may AIVO start there? You can change it any time." | Learners whose parent says yes start at the v2 band as soon as discovery finishes. For the rest, serve v1 marked `provisional`, keep v2 as `pending_consent`, and remind the parent at 24 h and 72 h. D2 holds, because the parent consents before the change. |
| LJ-D2 | Should caregiver concerns change what the baseline measures (B-04)? | Yes, within Rule A. A caregiver concern may add items to a flagged subject and set the subject order. | Caregiver input never sets θ, priors or placement. It only changes the item budget and the order of subjects. |
| LJ-D3 | Worked-solution reveal in Homework Helper (HW-03) | Off by default. A parent or teacher can turn it on per learner. | When on, a reveal still requires a verified attempt and is logged for adults. |
| LJ-D4 | Photo intake while `aivo-vision` is not serving (HW-01) | Hide camera and upload until a vision model can serve. | The capability endpoint reports OCR availability, and the UI leads with typed entry and a short explanation. Children's photos are never routed to a hosted model. |
| LJ-D5 | Band step-ups that no adult answers (A-06) | Keep adult approval (D3) and add reminders. | Reminders and a weekly digest go to every approver D3 names. A step-up is never applied automatically. |

### 5.1 Decisions still open (second pass)

| # | Question | Recommendation | Why |
| --- | --- | --- | --- |
| LJ-D6 | How is turned-in handwriting read until an owned handwriting model is qualified (INK-04)? | The learner turns in the ink **and** states their answer through the step's normal input: typed, number pad, choice, or spoken for learners who cannot write. That learner-confirmed answer is what gets scored. The strokes are kept as evidence of working for adults and for process signals. Later, a qualified owned model proposes a reading for the learner to confirm. Children's handwriting is never sent to a hosted model (consistent with LJ-D4). | Turn-in and feedback can ship now, honestly, without waiting for a model, and nothing is scored from a guess. |
| LJ-D7 | What is the coverage floor for subjects above grade 5 while production is `authored_only` (SUB-01)? | Generated lessons stay the real path (D1). As a floor, author at least three scored lessons per subject for grades 6 to 8 and for 9 to 12, starting with math, reading, writing, science and social studies, then the other eleven. Author writing and life-skills lessons for K to 5. Where a subject still has nothing for the learner's grade, say so and offer a ready subject, never a retry loop. | Gives every learner something that counts while generation waits for its gates, without pretending coverage exists. |

LJ-D6 and LJ-D7 shape WS6 and WS7. Until they are recorded, agents build the parts that do not depend on them (STU-01, storage, schema, pad UI).

**LJ-D6 decided (2026-12-13).** The owner approved LJ-D6 as written above. It is recorded in `docs/agent-handoff/platform-redteam-2026-12-13/lead-status.md` and governs the handwritten-math workstream. LJ-D7 is still open.

## 6. LJ wave plan: seven workstreams, four agents, one lead

### 6.1 Lanes: who owns which paths

Ownership is by path, fixed for the whole wave, so the four branches of a workstream do not edit the same files. Lanes follow what each agent owned in Waves 1 to 4.

| Agent | Lane | Owns (may edit) |
| --- | --- | --- |
| **Devin** | Learning and assessment backend, database | `services/learning-svc`, `services/assessment-svc`, `services/recommendation-svc`, `services/mastery-svc`, `packages/scoring`, `packages/pedagogy`, `packages/adaptive-baseline`, `packages/lesson-studio`, `packages/db` (sole author of migrations), `packages/api-client` |
| **Claude Code** | AI services, tutoring, safety, infrastructure, release gates | `services/ai-svc`, `services/tutor-svc`, `services/responsible-ai-svc`, `services/homework-svc`, `services/math-recognizer-svc`, `packages/answer-withholding`, `packages/billing-entitlements`, `packages/stage-engine`, `infra/`, `.github/workflows/`, `e2e/`, `scripts/ci/` |
| **Codex** | Web and mobile UI | `apps/web` (including `apps/web/src/server` BFF and `apps/web/messages`), `apps/mobile`, `packages/learner-ui`, `packages/stage-ui`, `packages/design-tokens` |
| **Antigravity** | Content, instruments, lesson schema, evaluation data | `packages/lesson-shell`, `packages/scratch-pad`, `packages/content-pack`, `packages/item-bank`, `packages/prelearner`, `ml/evals`, `ml/datasets`, `docs/curriculum` |

Rules for the lanes:

1. **Stay in your lane.** If a task needs a change in another lane, write it as a request in your handoff note (6.3). Do not make the change yourself.
2. **Contracts first.** Where a task crosses lanes, the contract owner (usually Devin for API and DB, Antigravity for lesson and item schemas) pushes a small first commit with the types, and the others build against it. Each workstream names that commit as step 0.
3. **Migrations.** Only Devin writes migrations, numbered `0470` to `0499` for this wave. The lead resolves any numbering clash at merge time.
4. **Shared files** (`pnpm-lock.yaml`, `apps/web/messages/*.json`, registry JSON files) are merged by the lead. Agents add keys; they do not reorder or reformat the file.
5. **Do not flip production flags.** Prepare the values file change and the evidence; a named owner flips the flag (rule 1 of the 2026-11-27 review still applies).

### 6.2 Branches and who pushes

- Base for every branch: `release/completeness` at the commit that adds this document.
- Mini branch per agent per workstream: `wip/<agent>-lj-<ws>`, for example `wip/devin-lj-ws1`, `wip/codex-lj-ws3`, `wip/antigravity-lj-ws5`, `wip/claude-lj-ws2`.
- Pushing `wip/*` branches starts no GitHub Actions: every workflow with a push trigger filters on `main` or `release/*`. One exception to avoid: `mobile-build.yml` also runs on `claude/**` branches that touch `apps/mobile`, so no agent should use a `claude/` prefix for wave work.
- Agents do **not** open pull requests: a pull request into `release/*` starts the persona release gate.
- **Only the lead agent pushes to `release/completeness`.** That push is what runs CI.

### 6.3 Handoff note each agent leaves on its branch

Path: `docs/redteam-learner-journeys-2026-11-28/handoffs/<ws>-<agent>.md` (one file per agent per workstream, so notes never conflict). Contents:

- the commits, and the findings each one closes (IDs from section 4);
- the files touched, which must all be in the agent's lane;
- the commands run and their real output: typecheck, unit tests of the touched packages, any targeted integration test. Write "not run" where something was not run, and why;
- contract changes other lanes depend on;
- requests for other lanes;
- what is still open.

Do not claim a test passed that was not run, and do not record an educator approval, a live model run or an E2E receipt that did not happen.

### 6.4 Merge order inside each workstream

1. Contract commits (step 0) from Devin and Antigravity.
2. Devin's branch, then Antigravity's.
3. Claude Code's branch.
4. Codex's branch.
5. The lead runs the checks in 6.5, pushes `release/completeness` once for the workstream, and watches CI.

Workstreams can run in parallel. Recommended landing order: the STU-01 fix from WS6 on its own first (smallest change, and it stops learners hitting a dead end today), then WS1, WS5, WS6 and WS7 (all have P0s), then WS2, WS3 and WS4.

### 6.5 The lead agent's checklist (for whichever agent leads)

The lead is also one of the four agents and does its own lane tasks on its own `wip/` branch like the others.

1. Fetch each `wip/*-lj-<ws>` branch. Read its handoff note. Reject a branch that edits outside its lane, and send it back with the reason.
2. Merge each branch into a local `integrate/lj-<ws>` branch with `git merge --no-ff`, in the order in 6.4. Resolve conflicts only in shared files (6.1 rule 4). Any other conflict goes back to the two owning agents.
3. Run `pnpm install --frozen-lockfile`, `pnpm typecheck`, and the unit tests for every package and service the workstream touched. For Python services, run their pytest suites. Also run `node scripts/check-doc-hygiene.mjs`.
4. When green, fast-forward `release/completeness` to the integration branch and push it. That runs CI and `adaptive-persona-release-gate.yml`.
5. If CI fails, fix it in one `fix(ci): ...` commit (as in Waves 2 to 4). If the fix belongs in another lane, either send it back or make it and note it in that agent's handoff file.
6. Record the result in `docs/redteam-learner-journeys-2026-11-28/handoffs/<ws>-lead.md`: merged commits, CI run links, which findings are now closed, and which acceptance checks remain manual (staging-only).

Commit subjects follow `commitlint.config.cjs`, for example `feat(learning): integrate Devin LJ wave WS1 functional-level serving`.

### 6.6 Acceptance for the whole LJ wave

Run on staging with production flags, except where a decision in section 5 says otherwise:

- **Persona 1** (grade 7, math at grade 5): after discovery and onboarding consent, the first math lesson's contract has target grade 7, delivery level 5, a target skill from grade 7, measured readability at or below grade 6.5, and numbers within the grade-5 math-load band. The parent summary describes it truthfully.
- **Persona 1:** three mastered skills raise a step-up recommendation. While it is open, approvers get reminders and it appears in the weekly digest, and nothing applies on its own. One approval moves delivery to grade 6 with no other manual step. A re-baseline does not undo it.
- **Persona 2** (motor access, reads on grade): discovery runs scored items in partner mode and produces a measured reading level.
- A kindergartner can hear every answer choice without tapping a control. No engineering text appears on any learner screen.
- Every lesson host shows a teach step before the first independent scored step, and a guided step that differs from independent practice.
- A typed math word problem and a photo of a worksheet (where OCR serves) both produce a step plan. The learner attempts each step. The answer-leak corpus passes at 100% for keyed items and at least 95% for prose. The solution reveal stays off unless an adult turned it on.
- Under production flags, Today never sends a learner into a Studio lesson that cannot be served.
- For each of the 16 subjects and each band group (K-2, 3-5, 6-8, 9-12), a learner reaches a scored lesson at their level, or sees an honest "not ready yet" with a ready subject offered (LJ-D7).
- On the staging bridge, a generated Studio lesson in each subject validates against the one lesson contract, renders every step on web and mobile, and has an answer check on every scored step.
- A learner writes a worked solution with a stylus on a tablet and with a finger on a phone, turns it in, confirms their answer (LJ-D6) and sees feedback. A mastery evidence row is written and marked supported or independent, the next lesson plan reflects it, and an adult sees the work, the step and the verdict.

## 7. Workstream prompts

Each workstream has one goal and four tasks. Paste the shared preamble below at the top of every task prompt.

> **Shared preamble.** You are working on `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`. Start from `release/completeness` at the commit that adds `docs/redteam-learner-journeys-2026-11-28/README.md`. Read that README, sections 4 to 6, and the evidence file for your workstream before you write code. Work only in your lane (README 6.1). Commit to `wip/<agent>-lj-<ws>` and push only that branch. Do not open a pull request. Do not flip production flags. Do not touch `release/*`, `main` or any `claude/` branch. When done, write your handoff note (README 6.3) on the same branch. Prove behaviour with tests that run through a route or a real component, not only isolated functions; Wave 4's WS2 tests passed while no route called the code. Write "not run" for anything you did not run.

### WS1: teach at the functional level and climb toward the enrolled grade

Closes A-01 to A-12. Evidence: [A](evidence/A-lesson-level.md). Implements decisions LJ-D1 and LJ-D5.

**Step 0 (Devin, contract):** in `packages/api-client`, add the served lesson contract fields: `targetObjective` (skill id, grade), `bridgeSkills[]`, `deliveryLevel`, `placementStatus` (`measured | provisional | pending_consent | parent_approved`), and `levelNotice`.

**Devin, `wip/devin-lj-ws1`**

1. Implement decision LJ-D1. Add an onboarding pre-consent flag in assessment-svc. When it is set, finalize serves the v2 band. When it is not, finalize serves v1 marked `provisional`, writes v2 into governed `academicPlacements` with `pending_consent`, and enqueues reminders at 24 h and 72 h (A-01).
2. Keep any parent-approved band on re-baseline, and file the new measurement as a recommendation only (A-05).
3. Retire `projectOperationalBandShadowV2` from `subject-measurement.ts` so only one v2 formula exists.
4. In learning-svc, make `lessonTarget.targetObjective` the instruction contract's `targetSkill`, with the walked skill as a bridge. Key the certified-variant lookup on the target objective. Send `target_objective`, `bridge_skills` and a topic built from the objective to ai-svc (A-02).
5. Schedule `runOfflineLevelingPipeline` as a job that drains `content_variant_requests`. Until a variant exists, fall back to the nearest certified or in-band skill and record why, instead of refusing (A-04).
6. Add a deterministic math-load gate in `grounding-gates.ts` that reads Antigravity's band table, for authored and generated output alike (A-03).
7. Route Learning Studio through `resolveGradeTargets(alignmentWithGovernedPlacements(...))`, and label or refuse when `levelMeasured` is false (A-07).
8. Thread grade context through `web-mastery-writer.ts`, so that "on grade level" means the enrolled grade (A-06).
9. Emit "kept the Grade N goal" only when the target skill is at the enrolled grade (A-08).
10. Make `learner_not_found` and `grade_band_unresolvable` finalize failures, with a counter (A-09).
11. Write migrations adding RLS with `FORCE` on `learners`, `learner_adaptive_profiles`, `profile_recommendations_v2` and `content_variant_requests`. Use `withTenantContext` in their readers (A-10).
12. Implement decision LJ-D5 in recommendation-svc. When a step-up or step-down recommendation stays open, send reminders through the existing outbox to every approver D3 names, and add open recommendations to a weekly digest. Never apply a recommendation without an approval. Expose `remindersSent` and `nextReminderAt` on the recommendation (A-06).
13. Done when: a route-level test through lesson-shell prepare for Persona 1 asserts target grade 7, delivery 5, a grade-7 target skill, and readability and math load within band. A re-baseline test keeps an approved band. A recommendation test shows reminders sent and no automatic apply.

**Claude Code, `wip/claude-lj-ws1`**

1. In ai-svc `routes/generate.py`, accept and pass `target_objective` and `bridge_skills`, so that `validate_topic_matches_grade_target` runs on every generation. The system prompt must state the grade-7 objective and the grade-5 presentation rules (vocabulary, sentence length, number range, required representation) from Antigravity's band table.
2. Add the unified envelope gate to production values in **measure-only shadow** mode behind a new flag, default off, with a runbook line naming who may switch it on.
3. Extend `e2e/tests/adaptive-persona.spec.ts` with the Persona 1 assertions in 6.6. Update the persona to math at grade 5. Make the staging run of `adaptive-persona-release-gate.yml` a required check for `release/*` (A-11).
4. Seed Persona 1 in the staging persona seeder.
5. Fix the stale comments in A-12.
6. Done when: ai-svc unit tests cover the objective pass-through, the spec typechecks and collects, and the workflow change passes `actionlint`.

**Antigravity, `wip/antigravity-lj-ws1`**

1. Write a math-load band table for grades K to 8 as typed data in `packages/content-pack`. For each band, give: largest operand, allowed fractions and denominators, decimals, maximum steps per problem, and the required representation. Devin's gate and Claude Code's prompt read it.
2. Measure the Flesch-Kincaid grade of every authored grade-6 and grade-7 math template and record the results (this closes "could not verify" in evidence A).
3. Using the offline leveling pipeline's input format, write grade-5-presentation variants of the grade-7 math objectives that exceed grade 6.5. Store them as `pending_human_review` candidates. No approval may be recorded unless an educator gave it.
4. Done when: the table has unit tests, and the variant candidates validate against the content-pack schema.

**Codex, `wip/codex-lj-ws1`**

1. Add the onboarding pre-consent question (decision LJ-D1) to web and mobile onboarding, in English and Spanish.
2. Extend the placement-consent cards that `b46ee2a07` added (`apps/web/src/components/brain/ParentPlacementConsent.tsx`, mobile `LearnerDetail.tsx`). Say plainly what discovery found, what changes, and that it can be undone. Show reminders.
3. Show `levelNotice` and `placementStatus` to adults where a lesson runs on a provisional or unmeasured level.
4. Show the target objective and bridge framing to parents ("building block toward grade 7").
5. Implement decision LJ-D5 on the adult side. Show open step-up recommendations, their reminder state and the weekly digest to parents, teachers and designated caregivers, on web and mobile.
6. Done when: component tests cover each `placementStatus` and an open recommendation with reminders, and the strings are in `en.json` and `es.json`.

### WS2: tie discovery to what caregivers report

Closes B-01 to B-15. Evidence: [B](evidence/B-baseline-caregiver.md). Implements decision LJ-D2. Rule A (ADR 0009) stays: adult reports never set θ, priors or placement.

**Step 0 (Antigravity, contract):** in `packages/prelearner`, publish a construct crosswalk. For every caregiver item it records: instrument, item id, construct, the baseline domain or profile field it informs, its scale, and its consumer. Items with no consumer are marked `retire` or `wire`.

**Devin, `wip/devin-lj-ws2`**

1. Derive PRE_SYMBOLIC only from `communicationMode === "pre_symbolic"`. Device interaction alone selects partner or switch presentation on the scored run (B-01).
2. Mark baseline neutral defaults as defaults, and let adult evidence win over them in the synthesizer (B-03).
3. Implement decision LJ-D2. A caregiver concern on a subject raises that subject's item budget and its place in the order, through the runner's subject list (B-04).
4. Wire every crosswalk item marked `wire` (B-05).
5. Build a parent-versus-baseline comparison from the role instrument's fields on a shared scale. Show disagreements to adults; never feed them to θ (B-06).
6. Re-run synthesis at finalize (B-07). Weight evidence by how it was gathered, not by role label (B-08). Map counseling to SEL (B-09). Exclude revoked contributors (B-14).
7. Write RLS migrations for the caregiver assessment, evidence ledger, bundle snapshot and adaptive profile tables, and fix the ledger query's tenant argument (B-12).
8. Filter parent insights by role, so that caregivers who are not parents do not see diagnoses or professional notes (B-13).
9. Done when: route tests cover Persona 2 (a scored run with a measured reading level), a caregiver-concern run with a larger item budget for the flagged subject, and a caregiver denied diagnoses.

**Codex, `wip/codex-lj-ws2`**

1. Make `apps/web/src/server/services/assessment/sync.ts` send `areasOfFocus`, `challenges` and `communicationNotes` from the SLP form (B-02), and the same on mobile.
2. Add an adult view after discovery: "What you told us, and what we saw". It shows agreements and disagreements by area, with no scores shown to the child.
3. Ask for teacher or therapist input when the readiness gate is met only by "unknown" answers (B-10).
4. Retire the questions the crosswalk marks `retire` from the web and mobile instruments.
5. Done when: component and BFF tests pass, and the strings are in `en.json` and `es.json`.

**Antigravity, `wip/antigravity-lj-ws2`**

1. Write the crosswalk (step 0).
2. Fix the counseling mapping in `constructs.ts:745`.
3. Tag reading items in the bank as light or heavy reading.
4. Define the shared comparison scale (below, at, above the enrolled grade, plus "not sure") and its mapping from each instrument.
5. Done when: crosswalk tests fail on any caregiver item that has no consumer and no `retire` mark.

**Claude Code, `wip/claude-lj-ws2`**

1. Add E2E specs for Persona 2, for the SLP form reaching Speech, and for caregiver visibility.
2. Add both personas to the staging seeder.
3. Done when: the specs typecheck and collect, and the seeder has unit tests.

### WS3: make discovery a child would enjoy

Closes C-A1 to C-A15. Evidence: [C, journey 1](evidence/C-assessment-ux-teach-practice.md) and the screenshots in `evidence/`. No rewards for accuracy in discovery; encouragement is about effort only.

**Step 0 (Devin, contract):** extend `RenderChoice` with optional `audioRef`, `imageRef`, `iconKey` and `altText`. Add run-state fields: `sectionIndex`, `sectionCount`, `itemsRemainingEstimate` and `skipWarning`.

**Codex, `wip/codex-lj-ws3`** (main lane for this workstream)

1. Speak every choice. Give each tile a speaker button. Turn read-aloud on by default for K to 2. Use the `KLessonStep.tsx` pattern (C-A1).
2. Render choice pictures and icons when they are present.
3. Show a finite progress path per section, with a short effort-based moment at each section end (C-A3).
4. Put the tutor character in the scene using `packages/stage-ui`. Build three layouts by age band (K to 2, 3 to 5, 6 to 12) (C-A11).
5. Hide the provenance chip on learner and parent surfaces (C-A4).
6. Rename Skip to "Not sure yet". Send the access-barrier signal for "Can't access". Show the skip warning before a run would end (C-A5, C-A14).
7. Make Voice, AAC, switch and helper modes change the item. Do not request the microphone until voice capture exists (C-A6).
8. Bring mobile to parity with web, including skip and breaks (C-A7).
9. Give learners the keep-your-answer retry screen on a dropped connection (C-A8).
10. Move every hard-coded string into the message files, and show the measurement language when it differs from the UI language (C-A9).
11. On phones, fold the header into one menu and add a sticky answer bar (C-A10).
12. Replace raw palette classes with design tokens, and strengthen the selected state (C-A13).
13. Done when: component tests cover each mode, and axe checks pass at 390 px and 1280 px.

**Devin, `wip/devin-lj-ws3`**

1. Serve the new choice media fields from assessment-svc.
2. Count access-barrier skips separately from skips, and never toward `SKIP_STREAK_STOP`.
3. Return the section and remaining-item fields, and the skip warning, before the stop rule fires.
4. Done when: route tests cover access-barrier skips and the warning.

**Antigravity, `wip/antigravity-lj-ws3`**

1. For every K to 2 item in the serving bank, add choice audio scripts, an icon or picture reference, and alt text.
2. Record the Spanish translation status per item.
3. Fix the design handoff: remove the stars, which break the no-reward rule, and fix the 390 px overflow (C-A15).
4. Specify server-scored number-line and ordering item types for the item bank, as a schema proposal. Do not enable the Discovery Studio player flag.
5. Done when: item-bank validation passes, with no K to 2 item missing choice audio.

**Claude Code, `wip/claude-lj-ws3`**

1. Write Playwright and Maestro journeys:
   - a kindergartner hears every choice;
   - no learner screen contains `reviewed_bank`, `frozen item` or another provenance string;
   - two access barriers do not end the run;
   - a dropped connection keeps the chosen answer;
   - the answer button is visible without scrolling at 390 px.
2. Done when: the specs typecheck and collect.

### WS4: teach, then guide, then let them practise

Closes C-B1 to C-B7. Evidence: [C, journey 2](evidence/C-assessment-ux-teach-practice.md).

**Step 0 (Antigravity, contract):** in `packages/lesson-shell/src/types.ts`, the lesson schema requires at least one teach-stage step before the first independent scored step. `guided` gets its own semantics: a faded worked example with blanks and an "I'll start, you finish" pattern.

**Antigravity, `wip/antigravity-lj-ws4`**

1. Write the schema rule (step 0), and update every template to pass it.
2. Fix the homework template so that nothing scored comes before teaching (C-B3).
3. Score `guided` separately from independent work in `score.ts`, so that summaries and mastery can tell supported from independent work (C-B2).
4. Translate the English-only summary lines (C-B7).
5. Done when: the schema test rejects a lesson with no teach step, and all templates pass.

**Devin, `wip/devin-lj-ws4`**

1. Add upward adaptation inside a lesson in learning-svc. After a run of unaided correct answers, offer a challenge step or skip remaining practice. Fade scaffolds within a session, not only between sessions (C-B6).
2. Make the teach step require a quick check-for-understanding before practice unlocks, enforced on the server (C-B5).
3. Move Learning Studio onto the same lesson envelope and gates as the shell, so it gets a teach phase and the full hint ladder (C-B4).
4. Done when: route tests show teach before practice on both the shell and Studio paths, plus upward adaptation.

**Claude Code, `wip/claude-lj-ws4`**

1. In `services/tutor-svc/src/lib/k-lesson-steps.ts`, return the kindergartner to the item after a reteach, with one more try (C-B4).
2. Add an E2E check that every lesson host shows teach, then guided, then independent.
3. Done when: tutor-svc tests cover the retry.

**Codex, `wip/codex-lj-ws4`**

1. Build a distinct guided-step UI: a worked example with blanks, the tutor's turn, then the learner's turn.
2. Add a check-for-understanding on the teach panel.
3. Turn on the unified lesson host behind its existing flag on web and mobile, so every lesson type uses one host, but only once WS6 has made it render every step kind and teaching segment (STU-05). Leave production flag values unchanged.
4. Done when: component tests cover guided steps and the teach check.

### WS5: a Homework Helper that tutors and does not do the work

Closes HW-01 to HW-14. Evidence: [D](evidence/D-homework-helper.md). Implements decisions LJ-D3 and LJ-D4.

**Step 0 (Claude Code, contract):**

- Homework capability response: `ocr: available | unavailable`, `typedEntry`, `revealPolicy`.
- Step plan shape: `steps[]`, each with `phase` (understand, plan, solve, check), `learnerPrompt`, and `status`.
- Helper reply metadata: `rung`, `consumesHint`, and `cue` on 503.

**Claude Code, `wip/claude-lj-ws5`** (main lane for this workstream)

1. Report OCR availability from the capability endpoint. Keep `aivo-vision` out of production values until it is qualified, and add the overlay and runbook for turning it on (HW-01, decision LJ-D4).
2. Stop storing raw worksheet text as "adapted" when adaptation fails, and return the reviewed `cue` (HW-02).
3. Move the UNDERSTAND, PLAN, SOLVE, CHECK step engine from homework-svc into tutor-svc. Build a step plan per confirmed problem. The learner attempts each step, and "why?" and "show me another way" do not consume hints (HW-05).
4. Send typed homework through tutor-svc's `textInput` path, so it gets the same tutor (HW-06).
5. Implement decision LJ-D3: solution reveal off by default, adult-controlled, and requiring a verified attempt (HW-03).
6. Extend answer withholding. Compute the expected answer with the solver for keyless word problems and block replies that contain it. Add a semantic-overlap check for prose answers. Make responsible-ai-svc run an independent check, not the same `checkReply` (HW-04).
7. Count homework time against the allowance with extended-time accommodations applied (HW-13).
8. Correct the homework-svc docs (HW-14).
9. Make homework ink use the WS7 turn-in contract, so homework working is turned in, confirmed and judged the same way as lesson working.
10. Done when: route tests show a step plan for a typed word problem, a blocked prose leak, a blocked keyless numeric leak, and a reveal refused under the default policy.

**Devin, `wip/devin-lj-ws5`**

1. Write migrations that move homework images out of Postgres to tenant-scoped object storage references, using the same object storage Claude Code configures in WS7. Add `tenant_id`, RLS with `FORCE`, and a retention job using the tenant's retention setting (HW-08).
2. Feed the homework summary into mastery evidence through mastery-svc, tagged as supported work (HW-10).
3. Done when: migration reversibility passes (`pnpm db:verify:reversibility`), and route tests cover retention and tenant isolation.

**Codex, `wip/codex-lj-ws5`**

1. Hide camera and upload when `ocr` is `unavailable`, and lead with typed entry and a short explanation.
2. Show the step plan, and let the learner pick the step to work on.
3. Add read-aloud for hints and chat (HW-07).
4. Handle the 503 `cue`.
5. Convert HEIC on the device before upload, and give a clear message for scanned PDFs (HW-09).
6. Show a verified result only when the solver checked it (HW-11).
7. Add the adult reveal-policy setting and an integrity view for parents and teachers (HW-12, decision LJ-D3).
8. Do all of this on web and mobile.
9. Done when: component tests cover OCR-unavailable, the step plan, read-aloud and the reveal setting, and the strings are in `en.json` and `es.json`.

**Antigravity, `wip/antigravity-lj-ws5`**

1. Build the answer-leak red-team corpus in `ml/evals`. Cover keyed and keyless math, word problems, prose (main idea, explanations), pleading and role-play, uploaded answer keys, and Spanish. Label each case `leak` or `ok`.
2. Write step-plan exemplars per subject (math, reading, writing, science) for the grades the bank covers.
3. Extend the synthetic OCR fixtures with handwriting, multi-problem pages, HEIC and rotated photos.
4. Done when: the corpus has a scorer that Claude Code's tests can run, and every case is synthetic (no real learner work).

### WS6: every subject, and a Studio that takes generated lessons

Closes STU-01 to STU-09 and SUB-01 to SUB-06. Evidence: [E](evidence/E-subjects-studio.md). Implements decision LJ-D7 once recorded. STU-01 does not depend on any decision; land it first, on its own.

**Step 0 (Antigravity, contract):** in `packages/lesson-shell`, publish one renderable lesson contract that authored shell lessons and generated Studio lessons both validate against. It lists every step and activity kind each host must render, and makes `subjectCheck` (or an explicit `unscored` reason) required on every scored step. Devin maps `generated-studio-v1` output onto it.

**Devin, `wip/devin-lj-ws6`**

1. STU-01, first and on its own commit. Fill the Studio reserve and create Studio assignments only when the Studio can serve the tenant. Make `today-source` attach the Studio target only when prepare would serve it; otherwise Today keeps the lesson-shell target. Mark `authored_only_no_studio_equivalent` as not retryable.
2. Stop creating hollow reserve rows under `authored_only`, building on the `not_reviewed` receipts `766d2cd80` added. Invalidate any that exist when the serving mode changes (STU-03).
3. Build the Studio objective from the skill graph's title and description, not the raw id. Add a subject-accuracy check and register the second reviewer slot from decision D6 (STU-02).
4. Run the envelope gate on every Studio serve, measure-only in production behind a new flag that stays off, enforced in staging (STU-04).
5. Use every subject of a tutor, normalise subject keys, and read Compass under the key the probe writes (SUB-05).
6. Create Studio assignments with scoring, and honour `subjectCheck` in `score.ts` callers (SUB-04).
7. Let practice lessons write evidence marked `practice`, so adaptation can move in empty grades (SUB-03).
8. Base the placement probe's ceiling on the skill graph, not on the highest authored lesson (SUB-02).
9. Write migrations forcing RLS on the four `lesson_studio_*` tables (STU-09).
10. Done when: a route test under `authored_only` shows Today returns a lesson-shell target and the Studio is never reached; a staging-mode test shows a generated lesson for each of the 16 subjects passes the one contract with scoring attached.

**Antigravity, `wip/antigravity-lj-ws6`**

1. Write the contract (step 0).
2. Author the LJ-D7 floor once it is recorded: scored lessons for grades 6 to 8 and 9 to 12 per subject, starting with math, reading, writing, science and social studies, and writing and life-skills lessons for K to 5. Store them as `pending_human_review`; record no approval an educator did not give.
3. Set `subjectCheck` on every scored step of every template. Define checker kinds for the eight subjects that have none; where a deterministic check is impossible, define a rubric and mark the step for model review rather than inventing a key.
4. Write field-test item candidates for the subjects the baseline does not measure (geography, coding, world languages, engineering, executive function, music, art, PE, life skills), marked as uncalibrated.
5. Specify Studio tool kinds for speech, listening, movement and performance in the contract (SUB-06).
6. Done when: the contract test rejects a scored step with no check, and every template passes.

**Codex, `wip/codex-lj-ws6`**

1. Respect the serving state on Today, on web and mobile, so a tile never opens a lesson that cannot be served.
2. Replace raw error codes on the Studio refusal panel with child-friendly copy, and offer the `readyTutors` list (STU-06).
3. Make the unified host render `manipulate`, `ink`, `move`, `pads`, `speak` and teaching segments, plus video and audio, on web and mobile (STU-05, STU-07).
4. Show only subjects with something ready at the learner's grade first, and show the rest as "coming soon" without a dead end.
5. Done when: component tests render every kind in the contract in the unified host, and a Today test shows no Studio link without a servable target.

**Claude Code, `wip/claude-lj-ws6`**

1. Give ai-svc generation a per-subject activity catalog, including speech, listening, movement and performance activities, instead of one generic list.
2. Pass `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` as a build argument for the staging web image (STU-08).
3. Add an E2E check: under production flags, opening every Today tile reaches a lesson or an honest "not ready yet", never a retry loop.
4. Add a subject matrix journey (sample in PR runs, full nightly): for each subject and band group, a learner reaches a scored lesson or the "not ready yet" state.
5. Done when: ai-svc tests cover the catalogs per subject, and the specs typecheck and collect.

### WS7: a scrap pad that counts (write, turn in, get feedback, learn from it)

Closes INK-01 to INK-14. Evidence: [F](evidence/F-scratchpad-turnin-feedback.md). Implements decision LJ-D6 once recorded. Storage, schema and pad UI do not depend on it.

**Step 0 (Antigravity, contract):**

- In `packages/lesson-shell`, give every step a `workMode`: `none`, `scratch` (side pad, never read), `show_work` (pad work is turned in with the answer) or `answer_by_ink` (the pad work is the answer). This closes INK-06.
- Define the turn-in payload: a strokes reference, the learner-confirmed answer (LJ-D6), the optional recognition and its confidence, and a `supported` flag.
- In `packages/scratch-pad`, add a `scored` policy for steps whose `workMode` is `show_work` or `answer_by_ink` (INK-05).

**Antigravity, `wip/antigravity-lj-ws7`**

1. Write the contract (step 0).
2. Mark steps across all subjects that should take written work: math working, science diagrams, map labelling, written responses in reading and writing, tracing for K to 2, and art. Give each its expected answer form.
3. Build a synthetic handwriting and math-ink evaluation set in `ml/evals`: digits, expressions, fractions, short words, labelled diagrams, child-like strokes, and Spanish. Write the labels. This set is what a future owned recognizer must pass.
4. Done when: the schema test covers each `workMode`, and the evaluation set has a scorer.

**Devin, `wip/devin-lj-ws7`**

1. Judge a turn-in in learning-svc. Score the learner-confirmed answer with the subject checker. Store the strokes as working evidence. Return feedback the learner can act on.
2. Write mastery evidence with the `supported` flag (INK-10), tag misconceptions, and feed scaffold fading. The planner must read this for the next lesson, through the EWMA path that runs in production.
3. Fail with a typed error and a boot-time check when storage is not configured, instead of writing to disk (INK-03, service side).
4. Read `MATH_RECOGNIZER_SVC_URL`, the name the cluster sets (INK-04, service side).
5. Fix process scoring so that stroke count alone is never "correct" (INK-08).
6. Serve adult review from learning-svc, with the image, the step and the verdict (INK-09).
7. Write migrations for RLS with `FORCE` on the pad tables, a lifecycle classification, and a job that deletes stored files at the tenant's retention (INK-12).
8. Done when: a route test turns in pad work on a `show_work` step, gets a verdict and feedback, writes one mastery evidence row marked supported or independent, and changes the next plan. A storage-unset test returns the typed error.

**Claude Code, `wip/claude-lj-ws7`**

1. Configure object storage for learning-svc (`SCRATCH_PAD_S3_*`) and the tutor-svc artifact store in staging and production values, with credentials referenced from secrets, never written in values (INK-03).
2. Fix the math-recognizer port and health path mismatch between `infra/` and `ci/components.json` (INK-13).
3. Add a provider slot for a qualified owned handwriting model behind a flag that stays off, with a runbook naming who may turn it on. Never route children's handwriting to a hosted model (LJ-D6).
4. Make the stage ink assessor in `packages/stage-engine` report "not assessed" honestly instead of a confidence of 0.
5. Add E2E journeys: write with a pen pointer on web and with touch on mobile (Maestro), turn in, confirm, see feedback, and confirm an adult sees the work.
6. Done when: `pnpm ci:helm-validate` passes, and the specs typecheck and collect.

**Codex, `wip/codex-lj-ws7`** (main lane for this workstream)

1. Mount the durable pad (`ScratchPadSurface`) as the answer area for `show_work` and `answer_by_ink` steps in every host: lesson shell, kindergarten stage and Studio. Keep the side pad for `scratch` steps.
2. Add a clear "Turn in" action. Add the LJ-D6 answer field (typed, number pad, choice or spoken) beside the ink, with a correction box. Remove the stroke-count "reading" (INK-07).
3. Support stylus and finger properly on web and mobile:
   - pen pointer type and pressure;
   - palm rejection (ignore touch while a pen is active);
   - eraser, undo and zoom;
   - grid, lined, number-line and graph templates (INK-11).
4. Move the best canvas from `/learner/surfaces` into the lesson (INK-14).
5. Show the judged feedback after turn-in, and the adult review view with the step and verdict (INK-09).
6. Give learners who cannot write a way to turn in by keyboard, switch or AAC.
7. Done when: component tests cover each `workMode`, pen versus touch input, and turn-in through feedback, and the strings are in `en.json` and `es.json`.

## 8. Not verified

- Whether owned models (`aivo-tutor`, `aivo-reasoner`) serve in production. HW-02's severity depends on this.
- Which baseline bank production has frozen. If it is not `baseline-core@v2.x`, no v2 band or consent card exists and v1 is final.
- Values injected through Vault or set in the live cluster outside the repository.
- The Flesch-Kincaid grade of authored grade-6 and grade-7 math templates (WS1, Antigravity task 2 measures it).
- Live behaviour on staging and on mobile devices, including real stylus and palm behaviour.
- Whether the `aivo-common-env` secret injects scratch pad storage or the recognizer URL at runtime (INK-03, INK-04).
- Live production data: whether reserve-planner Studio assignments already exist (STU-01).
- Whether Next.js inlines the staging Studio flag at build time (STU-08).
