# Special-needs coverage red team: who the platform actually serves

- Date: 2026-12-05
- Code audited: `main` at `fbbe8401` (merge of PR #550)
- Method: five read-only audits ran in parallel (learner model, condition supports in the learner runtime, content coverage, adult and IEP workflow, and the existing red-team and release docs), and I read the central code paths myself. Findings marked **[checked]** were re-read by the lead at the cited lines. The rest carry the evidence the audits recorded; every agent re-verifies the findings its tasks touch before changing code. Content counts come from loading all 342 registered seed packs at runtime (36,390 activities).
- Companion: `docs/release/2026-12-05-special-needs-fix-agent-prompts.md` (four-agent fix plan)

## 1. What the product has to do

AIVO exists for children with special needs. That population is not one learner with a difficulty slider. It runs from children who do not yet communicate intentionally, through children who do not speak but think at or near grade level, to children who speak fluently and need social skills, to children who need a small, well-aimed push to reach the next level. The platform has to tell these children apart, teach each of them something real, measure what they learned honestly, and give the adults around them (parents, teachers, therapists, IEP teams) data they can act on and are legally required to keep.

I tested the platform against eight groups:

| Group | Example learners | Verdict |
| --- | --- | --- |
| A. Profound and multiple disabilities, pre-symbolic | Cerebral palsy with intellectual disability, single switch, no intentional symbol use | Not served. No curriculum, no baseline, no way to show progress |
| B. Non-speaking, cognitively able | Autistic AAC user or eye-gaze user who reads and does math near grade level | Harmed. Access method removes academic subjects and caps every question at two choices |
| C. Minimal function, emerging symbolic | Moderate intellectual disability, picture symbols, early literacy | Partly served in pre-K and K. Older learners get grade-level text with a prefix, or preschool material |
| D. Social communication | Fluent autistic speaker at grade level who needs social skills | Partly served through Harmony; no social-skills track, no literal-language guard, no sensory-safe lesson mode |
| E. Attention and executive function | ADHD, one grade behind | Partly served. Chunking and break nudges work; the executive-function toolkit is unreachable and 504 plans do not exist |
| F. Specific learning disability | Dyslexia, dyscalculia, dysgraphia | Partly served. The dyslexia font does not render, phonics intervention stops at grade 5, number sense stops at grade 2 |
| G. Sensory disability | Deaf signer, blind screen-reader user | Mostly not served. A signing Deaf child is classed as needing simplified language |
| H. Emotional and behavioral | Anxiety, dysregulation, a behavior plan | Best covered on the learner side (Calm hub); distress alerts skip the teacher and behavior data does not exist |

## 2. Verdict

The platform has real strengths: a governed evidence ledger that keeps adult reports from overwriting measured performance, a nine-tool Calm hub, one- and two-switch scanning in the lesson shell, untimed items, mandatory captions on media, a deny-by-default care-team permission model, and an IEP data model that is close to what a special-education team needs. The problems are in the places that decide what a child is taught and how the child's progress is counted. Ten findings matter most:

1. **How a child touches the screen decides what the child is taught.** Choosing eye gaze makes a child NON_VERBAL, whose learning brain has no math or reading domains and only three tutors. Switch access removes science, history and coding. Sign language puts a Deaf child on "simplified language". ADR 0009 deprecated this exact conflation and said nothing new may read the level; the brain builder and at least six other runtime paths still do (LM1, LM2).
2. **Pre-symbolic learners receive no instruction and can never progress.** The baseline serves no items and places them at their enrolled grade as "not measured". The web lesson is one emoji tile per tutor. No early-learning curriculum, alternate-standards frame or observational progress model exists outside pre-K (PS1, PS2).
3. **About 92% of the lower-level content is the grade-level prompt with a sentence added.** A pre-symbolic grade-10 learner is asked to compute monthly interest at 24% APR "with age-respectful ... on the desk", choosing among the standard full-sentence answers. The variant format cannot change the choices, and the publish floor accepts the copy (CT1, CT2, CT3).
4. **Some scoring is not honest.** The NON_VERBAL fallback turns drag-and-drop and matching into Yes/No with "Yes" always correct. The Special Needs page adds 4% reading mastery for every self-reported "Got it" and publishes a mastery event (CT4, CS2).
5. **AAC has no symbols.** No symbol set ships or is configured; the board is 16 English words, other languages silently receive English and keep it, and the Studio's AAC input is a text box (AT1, AT2).
6. **Accommodations do not reliably reach lessons.** IEP accommodations are read once as free text when the brain is built, amendments never propagate, the canonical IEP is off by default, and Section 504 plans do not exist (TM3, TM4).
7. **IEP progress monitoring is broken in practice.** The web form saves decision-rule names the calculator rejects, and lesson results never reach IEP goals (TM1, TM2).
8. **A child's call for help skips the adult in the room.** "Get my adult" and tutor-chat distress alerts go to the parent account; a school learner without one is told no adult can be notified (RS1).
9. **Several visible supports do nothing.** The dyslexia font is not shipped, not applied in lessons and read under the wrong key; the sensory-safe lesson mode has no producer; eye gaze only enlarges tiles; extra hints and haptics are dead settings (CS1, CS3, AT3, CS7).
10. **Public claims are ahead of the product.** The launch matrix withdrew the functioning-level, neurodivergent-audience and assistive-technology claims, but the claims registry still marks assistive-technology support "verified" past its review date, and the README and accessibility doc still describe the withdrawn capabilities (HC1).

Severity: **P0** harms the learner, corrupts the data that adapts their learning, or breaks a legal duty to them. **P1** is a missing or broken support a group needs. **P2** is depth or polish.

## 3. The learner model

**LM1. The access method sets the curriculum.** (P0) **[checked]**
`deriveLegacyAccessCompatLevel` maps `eye_gaze` to NON_VERBAL and `switch_access` to LOW_VERBAL (`services/assessment-svc/src/services/legacy-functioning-level.ts:66-90`); brain-svc copies the table (`services/brain-svc/src/brain_svc/services/clone_pipeline.py:118-133`) and additionally maps `sign_language` and `aac_device` to SUPPORTED. The clone pipeline then builds the brain from a per-level template (`clone_pipeline.py:711-712`, applied at `:795`):

| Level | Mastery domains | Active tutors | Accommodations added |
| --- | --- | --- | --- |
| SUPPORTED (sign language, AAC device) | math, ela, science, history | nova, sage, spark, echo, harmony | extended_time, text_to_speech, simplified_language |
| LOW_VERBAL (switch access) | math, ela, science | nova, sage, echo, harmony | picture_supports, reduced_text |
| NON_VERBAL (eye gaze) | communication, daily_living, social | echo, harmony, compass | switch_scanning, aac_integration |
| PRE_SYMBOLIC | cause_effect, sensory_engagement, social_awareness | echo, harmony | sensory_stimulation |

(`clone_pipeline.py:30-57`.) `active_tutors` decides which tutors show as unlocked (`services/family-svc/src/routes/family-calendar-tutors.ts:180-190`) and the primary tutor (`apps/web/src/server/services/brain/derive-profile.ts:125`). The level's own `reasoning` string says "presentation mode only, not an ability estimate", and ADR 0009 §4 (`docs/adr/0009-assessment-evidence-ledger-and-profile-synthesis.md:54`) says nothing new may read it. The outcome for a non-speaking child also depends on which chip the parent taps: "aac_device" gives SUPPORTED, "non_verbal" gives NON_VERBAL.

**LM2. The deprecated level still lowers cognitive demand in at least seven live paths.** (P0)
- Web brain turn route: at NON_VERBAL and PRE_SYMBOLIC "advance" is not an allowed action (`apps/web/src/server/brain/tutors.ts:74-76`) **[checked]**, so the planner's "mastered, advance to the next skill" decision (`apps/web/src/server/brain/planner.ts:56-58`) can never fire.
- tutor-svc response methods: LOW_VERBAL and NON_VERBAL lose typing, NON_VERBAL loses drawing, and AAC symbols are withheld from STANDARD learners (`services/tutor-svc/src/agent/adaptive-state.ts:353-369`) **[checked]**. A non-speaking child who reads and types cannot answer by typing.
- brain-svc adaptation profile forces simplified copy, fewer choices and slow pacing from LOW_VERBAL down (`adaptation_profile.py:45-46, 319-345`).
- learning-svc stage plans give LOW_VERBAL and below three 200-character teach beats and no gradable recall checks (`stageplan-builder.ts:65, 285-293, 317`).
- The access plan caps choices at two and forces micro steps for any non-STANDARD level (`packages/pedagogy/src/adaptive/access-plan.ts:55-61, 222-226`).
- ai-svc caps NON_VERBAL baseline stems at 60 characters with two options (`scaffold_enforcer.py:74-80`, applied at `generate.py:2478`).
- The lesson shell treats LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC identically (`packages/lesson-shell/src/adaptation.ts:50, 211-217`).

**LM3. Whole dimensions of disability are missing from the model.** (P1)
The multi-axis replacement exists in types (`packages/pedagogy/src/adaptive/types.ts:30-47, 95-145, 241-328`) but has no vision, hearing, motor or regulation axis. Cognitive fields (working memory, task initiation, flexibility) have no producer and default to "none" (`services/assessment-svc/src/services/profile-synthesizer.ts:589-605`). The intake lists ten conditions (`apps/web/src/lib/assessment/instrument.ts:58-59`) and omits deaf or hard of hearing, blind or low vision, deaf-blindness, orthopedic impairment, other health impairments beyond ADHD (epilepsy and photosensitivity among them), traumatic brain injury, emotional disturbance, multiple disabilities, developmental delay and gifted or twice-exceptional. Keeping diagnoses as context rather than adaptation drivers is right; the gap is that no axis carries the functional need either.

**LM4. Information adults give is collected and then dropped.** (P1)
- AAC system and grid size, scan and dwell timing, partner-assisted protocol, and the SLP, OT, PT and BCBA intake answers all have `consumer: null` (`packages/prelearner/src/crosswalk.ts:159-198, 459-463`) and are not extracted into the evidence ledger (`evidence-extractor.ts:69-92`).
- An IEP's communication system is reduced to one `aacAvailable` boolean (`profile-synthesizer.ts:297-305, 352-363`).
- The five-channel sensory table (`packages/db/src/schema/learners.ts:115-133`) is read only to filter interest themes (`services/tutor-svc/.../interestLoader.ts:213-232`). ai-svc expects `brain_context.sensory_profile` (`prompt_builder.py:1430-1455`), but learning-svc sends only `access_plan` (`services/learning-svc/src/routes/lesson-shell.ts:4371-4375, 4758-4762`).
- `frustrationTriggers` and `contextualBarriers` have no runtime reader; regulation answers never reach the SEL profile.

**LM5. The level never moves on evidence, and it is one value for every subject.** (P1)
Nothing proposes `functioning_level_change`; when one is applied it is written into `cognitiveProfile.functioningLevel` (`services/recommendation-svc/.../apply-persistence.ts:481`), storing a communication proxy as cognition. Per-subject delivery bands do move with sensible damping (`progression-candidates.ts:107-175`, thresholds still `pending_owner_approval`). There is no re-check after a long break or summer. brain-svc stores lower knowledge-tracing priors for NON_VERBAL and PRE_SYMBOLIC learners (`master_brain.py:36-42`); they are not used today and must not be.

**LM6. Adult reports of attention lose to a fixed baseline value.** (P2) The baseline writes a fixed 15-minute attention value that overrides what parents and teachers report (`adaptive-profile-writer.ts:462`; `profile-synthesizer.ts:602-603`).

**LM7. Twice-exceptional learners hit a ceiling.** (P2) Served content is clamped to the enrolled grade (`packages/lesson-shell/src/adaptation.ts:156-165`); stretch is one band, parent-approved (`progression-candidates.ts:87-96`). Accommodations are independent of band, which is correct.

## 4. Profound and pre-symbolic learners

**PS1. The lesson is a repeating tile.** (P0)
The web lesson shell replaces the whole lesson with one emoji tile per tutor that speaks a fixed word (`apps/web/src/components/learner/lesson-shell/PreSymbolicLesson.tsx:31-46`, `LessonShellClient.tsx:1022-1031`). On the tutor-svc path the transform collapses every activity to a single "▶" tap (`packages/level-transforms/src/transforms/preSymbolic.ts:16-35`) **[checked]**, but authored variants override it, so the learner usually sees the enrolled-grade prompt with a prefix (CT1). In ai-svc, PRE_SYMBOLIC switches the tutor into "parent coaching" mode (`services/ai-svc/src/ai_svc/prompts/tutor_personas.py:294-300`) **[checked]**, so the child is never taught directly.

**PS2. There is nothing to learn toward and no way to show learning.** (P0)
The baseline serves zero items, marks every subject `not_measured` and places the learner at the enrolled grade (`services/assessment-svc/src/services/curriculum-alignment.ts:581-621`; `baseline-item-presenter.ts:215-228`). No skill graph exists for cause and effect, contingency awareness, joint attention, choice-making or early communication outside pre-K; no alternate achievement standards are modelled; observational evidence is pre-K only (`prek-observational.ts`). Mastery cannot accumulate, so these learners can never be promoted, and their IEP goals get no data.

**PS3. Real early-level material is preschool material.** (P1) About 2,930 hand-authored PRE_SYMBOLIC variants exist, 1,670 of them pre-K. Good examples exist (`speech-prek-protocols` "switch-makes-it-go"; `life-skills-6-plus:159,191,223` with real washer, timer and help-card routines), but most of the usable material is framed for young children ("real Pip the Penguin puppet", `sel-k-lessons:573`). A 15-year-old at an early level gets either grade-10 text or preschool content.

**PS4. The teaching methods these learners need are absent.** (P1) "Errorless" appears nowhere in content or code. Prompt hierarchy exists as a recorded field and tutor prompt text (`compass.pedagogy.ts:33`), not as a fading engine; there is no massed or distributed trial scheduling.

## 5. Content

Coverage at a glance (activities claiming each level; 342 packs):

| Subject | Activities | LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC |
| --- | --- | --- | --- | --- |
| math | 4,082 | 4,044 | 4,049 | 3,924 |
| ela | 3,695 | 3,660 | 3,641 | 3,559 |
| social_studies | 3,982 | 3,947 | 3,954 | 3,882 |
| writing | 2,748 | 2,727 | 2,722 | 2,648 |
| life_skills | 2,442 | 2,418 | 2,422 | 2,409 |
| speech | 2,121 | 2,090 | 2,075 | 2,046 |
| science | 2,096 | 2,061 | 2,066 | 2,042 |
| sel | 1,808 | 1,785 | 1,781 | 1,760 |
| executive_function | 1,603 | 1,584 | 1,580 | 1,576 |
| other eight subjects | 11,813 | 11,532 | 11,544 | 11,402 |
| **Total** | **36,390** | **35,888** | **35,834** | **35,248** |

The claims look complete. The content behind them is not.

**CT1. About 92% of lower-level variants are templates.** (P0) **[checked]**
The pack generators build each variant as the STANDARD prompt plus a fixed suffix (`scripts/curriculum/k12-9-wave4-lesson-packs.mjs:382-405`; waves 1 to 3 match). The PRE_SYMBOLIC suffix is "with age-respectful ${materials} on the desk, ... Independent reach, placement, gaze, or switch choice counts as the response." In the 194 lesson packs (31,520 activities), 31,514 NON_VERBAL and PRE_SYMBOLIC prompts contain the STANDARD prompt word for word, and there are only 13 distinct NON_VERBAL suffixes. Example: `packages/content-pack/src/seeds/life-skills-g10-lessons-fall-2026.ts:630-645`, the 24% APR interest problem.

**CT2. A variant cannot change what the learner chooses from.** (P0) **[checked]**
`LevelVariant` holds prompt, response mode, supports and an evidence claim; it has no choices, assets, activity type or scoring mode (`packages/content-pack/src/types.ts:145-166`). tutor-runtime spreads the original activity and swaps only the prompt (`packages/tutor-runtime/src/index.ts:242-266`). Of 26,179 PRE_SYMBOLIC activities with choices, 78 offer two or fewer; in the lesson packs, choices average six or more words.

**CT3. The publish floor checks that a variant exists, not that it is different.** (P1)
`validate-floor.ts:524-563` requires a prompt, a non-speech response mode and supports. It does not compare against STANDARD, measure reading load, or count choices. ELA grades 1 to 9 and writing grades 1 to 8 claim PRE_SYMBOLIC on every activity, including scored decoding and writing items, while four hand-authored packs honestly leave the same skills unclaimed (`ela-1-foundations:447-449`, `ela-2-foundations:329-331`, `writing-1:281-283`, `writing-2:276-278`).

**CT4. The fallback transforms score wrongly.** (P1) **[checked]**
When an activity declares no functioning levels it serves every level (`packages/tutor-runtime/src/index.ts:190-193`) and falls to the transforms. NON_VERBAL recasts drag-and-drop, match and voice items as Yes/No with "Yes" marked correct regardless of content (`packages/level-transforms/src/transforms/nonVerbal.ts:17-26`), and a test pins it (`packages/level-transforms/src/__tests__/level-transforms.test.ts:105`). tutor-svc then scores "yes" as the exact correct answer (`services/tutor-svc/src/lib/tutorSurfaceResponseNormalizer.ts:326-341`). A learner who always taps Yes scores 100%. LOW_VERBAL truncates choice labels to 17 characters plus an ellipsis (`lowVerbal.ts:66`), which can make distractors unreadable or identical. Choice order is shuffled deterministically per activity, which removes position bias.

**CT5. Whole tracks are missing.** (P1)
- AAC communication curriculum: about 100 activities, all pre-K to grade 2.
- Structured literacy: about 500 reading-foundations activities, K to 5 only; nothing for an older struggling decoder. "dyslex" appears in one grade-5 self-advocacy item.
- Number sense: about 234 activities, pre-K to 2; "dyscalc" has no hits.
- Social skills: not a subject; pieces sit in SEL and speech pragmatics, and Harmony has interaction specs (`packages/lesson-shell/src/teaching/domains/harmony-interaction-specs.ts`).
- Ages 18 to 21: the ADULT band has 9 activities. Grades 9 to 12 life skills are broad (job sampling, IEP co-leading, benefits awareness) but written at STANDARD demand with templated lower levels.

**CT6. Several special-needs subjects cannot be checked or reached.** (P2) Speech, SEL, executive function and life skills have no answer checker; the lesson shell's Compass templates cover executive function at grades 4 and 5 only (`packages/lesson-shell/src/templates/compass.ts:28-34`), and the earlier learner-journey red team's SUB-01 (no authored life-skills lessons on that path) is still open.

**CT7. No named specialist has reviewed the special-needs content.** (P2) Review provenance is an owner attestation with no individual reviewer (`life-skills-g10-lessons-fall-2026.ts:13-15`, `ela-1-foundations-fall-2026.ts:2340`).

## 6. Access, communication and assistive technology

**AT1. AAC boards have no symbols, and other languages get English permanently.** (P0) **[checked]**
No symbol images ship in the repo, no symbol set is licensed or referenced, and `AAC_SYMBOL_BASE_URL` is unset in every env file and Helm value; family-svc falls back to `/aac-symbols`, which does not exist (`services/family-svc/src/lib/aac-board.ts:21-23`). The Studio uses emoji (`packages/aac-bridge/src/vocabulary/studioSymbols.ts`). The core board is 16 English words (`packages/aac-bridge/src/vocabulary/coreWords.ts:39-56`) with no "hurt", "bathroom", "sick", "scared" or "too loud". Every locale falls back to English (`coreWords.ts:63-70`), and `ensureCoreVocabulary` stores those English labels under the learner's locale with `onConflictDoNothing` (`aac-board.ts:30-52`), so a later Spanish set could never replace them. The colour key also departs from the usual Fitzgerald convention (verbs light blue, descriptors green).

**AT2. AAC and switch input do nothing in the baseline, and the Studio's AAC is a text box.** (P0) Recorded as C-A6 in `docs/redteam-learner-journeys-2026-11-28/README.md:139` and still true: switch input is sent as `keyboard` (`AdaptiveBaselineRunner.tsx:609-611`). The Studio labels a textarea "Words or AAC" (`packages/studio-slices/src/core/servedPresentation.ts:48`). Partner-assisted scanning, OBF import and export, and the Tobii, PRC-Saltillo and AssistiveWare adapters in `packages/aac-bridge` are imported by no app. Acceptance step S13, "AAC and switch learner", is not done (`docs/qa/acceptance-ledger.md:54`).

**AT3. Eye gaze and head pointer are accepted but not implemented.** (P1) Choosing "look" only enlarges tiles (`StepActivity.tsx:316`); there is no dwell selection, and the eye-gaze pipeline and `HeadPointerController` are unused. The seed data claims "Tobii + built-in dwell" (`apps/web/src/server/db/seed.ts:421`). Switch scanning works in lessons (`packages/studio-slices/src/web/StudioAccessRegion.tsx:24-84`, mobile `TutorStage.tsx:409`) but does not reach Today, navigation or Calm.

**AT4. Speech practice cannot hear the child.** (P1) **[checked]** `AUDIO_CAPTURE_AVAILABLE = false` (`apps/web/src/server/services/special-needs/service.ts:92`); `AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE` and `AIVO_FEATURE_LEARNER_VOICE` are `"false"` (`infra/k8s/web/base/feature-flags-configmap.yaml:71, 192`). Nothing is specific to apraxia (no motor-planning or cueing hierarchy).

**AT5. Deaf and hard-of-hearing learners.** (P1) Media and explainers carry mandatory WebVTT tracks and `captionsAlwaysOn` locks them (`ContentPackMediaActivity.tsx:197`, `LessonShellClient.tsx:1179`). Live captions for spoken tutor text exist only in the stage frame behind `learnerStageV1`, which defaults off (`packages/feature-flags/src/enterprise-flags.ts:236`). `PlaybackNonAudioTwin` (`packages/learner-ui`) has no consumer. There is no sign-language content, no visual alert for audio cues, and sign language is treated as a need for simplified language (LM1). Kindergarten phoneme tasks depend on an adult voicing sounds (`KLessonStep.tsx:128`).

**AT6. Blind and low-vision learners.** (P1) ARIA roles, live regions and labelled math SVGs exist (`MathSceneView.tsx:58-66`), and high contrast and large text flow through. There is no screen-reader-first lesson path, no braille or tactile alternative (one item states "No braille or tactile form", `packages/lesson-shell/src/scored-lessons/sage-self-correct.ts:463`), magnification stops at +25%, and the accessibility profile has no vision field. `visualSupportLevel` means "add more visuals". The assistive-technology matrix reports NVDA and VoiceOver passes (`apps/web/src/server/services/trust/accessibility.ts:41-48`) that only a unit test references.

**AT7. Learners who cannot write have limited ways to respond.** (P2) No keyboard, switch or AAC turn-in for scratch-pad work (`docs/redteam-learner-journeys-2026-11-28/README.md:619`), no word prediction, and the voice-first `TalkBar.tsx` is orphaned.

## 7. Condition supports in the lesson

**CS1. The dyslexia font does not work.** (P1) **[checked]**
- The lesson root sets `--learner-font-family`, but only homework reads it (`HomeworkWorkspace.tsx:970`, `HintLadderCard.tsx:102`).
- No dyslexia-friendly face ships: `apps/web/src/app/fonts` holds DM Sans, Fredoka, JetBrains Mono, Manrope, Nunito and Quicksand, while `apps/web/src/lib/a11y/accessibility-profile.ts:33` says Atkinson Hyperlegible is loaded.
- learning-svc reads `dyslexiaFont` (the contract field is `dyslexiaFriendlyFont`) and maps it to `large_text` (`services/learning-svc/src/services/support-delivery.ts:107`).
- Mobile ignores the preference (`apps/mobile/src/learnerProfile.tsx:127-133`); its local toggle changes spacing only.
Word-synchronised read-aloud highlighting exists (`webMediaPort.ts:85`, `StageAudioControls.tsx:53-59`) but only behind `learnerStageV1`, which is off by default.

**CS2. The Special Needs page invents mastery and content.** (P0) **[checked]**
Every self-reported correct blend adds 4% to the learner's reading mastery in `brainStates` and publishes `MASTERY_UPDATED` (`apps/web/src/server/services/special-needs/service.ts:57-65`). The "Dyslexia" tab is one hard-coded /sh/ "ship" lesson (`:50-54`), and every learner's executive-function plan is seeded as "Book report, due Friday" with four fixed steps (`:172-185`). This violates the platform's own rule that self-report never changes measured performance.

**CS3. There is no sensory-safe lesson mode.** (P1) **[checked]** `lowStimulation` is declared (`packages/lesson-shell/src/types.ts:826`) and set by neither backend (`apps/web/src/server/services/lesson-shell/store.ts:801-814`; `services/learning-svc/src/services/support-delivery.ts:102-121`). The sensory adapter (`packages/stage-runtime/src/derive-sensory-adaptations.ts`) has no consumer. Calm's "Dim everything" dims only the Calm screen (`LowStim.tsx:9-20`). Generation checks only "more than three exclamation marks for visually hypersensitive learners" (`quality_gate.py:584-586`); nothing checks flashing, strobe or sudden sound.

**CS4. ADHD supports stop at chunking and a breathing break.** (P1) Chunked paging (`StepActivity.tsx:343`), a break nudge every four steps (`useLessonSession.ts:2734-2737`) and a focus guard (`LearnerAppShell.tsx:92`) work. The `@aivo/executive-function` toolkit (task breakdown, stuck detector, time-of-day memory) is reachable only at tutor-svc `/api/ef` (`services/tutor-svc/src/routes/ef.ts`), which no client calls. There is no idle or attention-drift signal, no movement break, no session-length setting and no per-task visual timer; the only countdown is the weekly usage quota (`LessonShellClient.tsx:1061-1064`).

**CS5. Autism structure supports are missing.** (P1) Harmony's social interaction specs and the lesson roadmap exist. Absent: first-then boards, visual schedules inside a lesson, transition warnings, social narratives, a literal-language guard on generated text (searches for idiom, figurative, sarcasm and literal find only lessons that teach idioms), echolalia handling, and shutdown or meltdown signals.

**CS6. Dyscalculia support is visual only.** (P2) Number lines, tape diagrams, place value and area models render (`MathSceneView.tsx:62-265`). Concrete-representational-abstract is a contract enum only (`packages/aivo-intelligence-contracts/src/tutor-plan.ts:131`); `ManipulativeDropZone` has no consumer.

**CS7. Dead settings.** (P2) `extraHints` has no consumer; `hapticsEnabled` is hard-coded false (`LessonShellClient.tsx:1717`; mobile `TutorStage.tsx:743`).

## 8. Regulation, behavior and safety

**RS1. A call for help goes only to a parent account.** (P0) **[checked]**
The learner adult-notify route inserts a `parentNotifications` row for `learners.parentId` and returns 409 `no_adult_to_notify` when there is none (`services/family-svc/src/routes/learner-notify.ts:91-120`). The teacher in the room and the IEP case manager are never told, and a school-enrolled learner without a parent account is told nobody can be reached. Tutor-chat distress alerts go to guardians plus counselors looked up in the legacy IEP tables (`apps/web/src/server/services/safety/authority.ts:289-296`). The Calm board's "quiet", "a break" and "I feel bad" buttons send nothing (`AacNeedBoard.tsx`).

**RS2. Behavior support exists only as labels.** (P1) A behavior plan is a type label, free-text strategies and a `crisisPlanReference` string (`packages/iep-contracts/src/domain-supports.ts:160-167`), with no editing screen. There is no ABC recording, functional behavior assessment workflow, reinforcement schedule, incident record, or any statement that AIVO never recommends restraint or seclusion.

**RS3. Distress is detected late or not at all.** (P1) Frustration is inferred only from a miss streak in the tutor-svc agent and only when `TUTOR_SVC_URL` is configured (`apps/web/src/server/services/lesson-shell/agentic.ts:39-45`). No idle, rapid-guess or "too hard" or "too loud" signal reaches an adult, and Calm use is analytics only.

## 9. IEP, Section 504, MTSS and the care team

The canonical IEP system is enabled per district by a flag that defaults off (`packages/feature-flags/src/enterprise-flags.ts:112-121`; `AIVO_FEATURE_IEP_CANONICAL_CUTOVER: "false"`, `infra/k8s/web/base/feature-flags-configmap.yaml:181`) **[checked]**. Districts that have not switched keep free-text goals with an integer progress field (`packages/db/src/schema/learners.ts:238-252`).

**TM1. Progress never computes for plans built in the web form.** (P0) **[checked]**
The form offers `three_consecutive_below_aimline`, `three_consecutive_above_aimline`, `four_point_trend`, `gas_scale` and `custom` (`apps/web/src/components/iep-canonical/GoalMeasurementPlanBuilder.tsx:67-73`). The calculator knows `consecutive_vs_aimline`, `trend_vs_aimline`, `mastery_criterion` and `gas_scale` (`services/iep-svc/src/domain/progress/compute.ts:179-257`) and returns `measurement_plan_invalid` for anything else. The server only checks the name is not blank (`packages/iep-contracts/src/schema.ts:1856`). Only GAS plans work.

**TM2. Lessons never feed IEP goals.** (P0) learning-svc posts evidence to iep-svc only when it carries skill links (`mastery-signal-emitter.ts:311-312`), and lesson results never carry them (`services/learning-svc/src/routes/lesson-shell.ts:10040-10052`). Goal creation sends only statement, domain, baseline and target (`apps/web/src/components/staff-iep/decide/canonicalWire.ts:326-331`), and there is no screen to create objectives. Progress reports (34 CFR 300.320(a)(3)) rest on a few manual numbers.

**TM3. Accommodations do not reliably reach lessons.** (P0) They are read once, as text, when the brain is built (`services/brain-svc/.../clone_inputs.py:151-187`; `clone_pipeline.py:656-670`); matching is exact-token (`packages/pedagogy/src/adaptive/support-requirements.ts:439-482`), so "Extended time (1.5x)" maps to nothing; nothing reacts to IEP activation or amendment; the missing-accommodation check reads the legacy table and waits for parent approval (`recommendation_generator.py:170-206`); staff see accommodations, services, placement and transition read-only (`StaffIepAuthoring.tsx:339-349`). This risks failing to implement the IEP as written (34 CFR 300.323).

**TM4. No Section 504 plans; MTSS is a bare record.** (P1) Plans have no type (`packages/db/src/schema/sped-iep-core.ts:164-212`). MTSS is an `interventions` row with a tier number and notes, visible to district admins only (`services/identity-svc/src/routes/district.ts:3483-3600`), with no decision rules or effect on lessons. Most learners with ADHD or dyslexia who need "a small push" sit on a 504 plan or a tier 2 intervention, not an IEP.

**TM5. Therapists are one undifferentiated role.** (P1) One `therapist` role (`packages/role-tasks/src/index.ts:39`) with free-text specialty. Therapy goals keep their own measurements and an `alignedIepGoalId` nothing reads (`collaboration.ts:337-383`). No articulation targets, sensory diet, or vision and hearing specialist data.

**TM6. No trial, prompt-level or task-analysis data.** (P1) Metric types exist (`compute.ts:54-77`); per-trial records, a prompt hierarchy (independent, gestural, verbal, model, partial physical, full physical), task-analysis step definitions and generalization evaluation do not.

**TM7. Home data does not count.** (P1) Parents and caregivers cannot record IEP goal observations (`iep-actions.ts:162, 218`); there is no daily home-school communication sheet for non-speaking learners.

**TM8. Transition and alternate standards.** (P2) Transition plans have no editing screen and the student cannot see their own (`StudentTransition.tsx:22-40`). The planner's modified-target input (`services/learning-svc/.../curriculum-target.ts:189-193`) is never supplied, and no extended standards exist.

## 10. Generation, evaluation and claims

**GE1. Generation has no literal-language or real sensory-safety guard.** (P1) See CS3 and CS5. The access plan prompt correctly says "NEVER treat the response mode as a signal of comprehension" (`prompt_builder.py:179, 193-260`), and speech-required commands are barred for NON_VERBAL (`surface_directives.py:149`).

**GE2. No evaluation covers the lower levels or any condition.** (P1) The lesson-pack probes (168) cover STANDARD, SUPPORTED and LOW_VERBAL only, all `pending_human_review` (`ml/evals/.../generate_lesson_probe_packs.py:9`). The homework held-out set has 22 NON_VERBAL and 1 PRE_SYMBOLIC case out of 1,166. The ALI suite names dyslexia, ADHD and autism categories with no items. The launch matrix withdrew the functioning-level claim because "no per-level evaluation exists" (`docs/release/launch-coverage-matrix.json:251-259`).

**HC1. Public claims are ahead of the product.** (P1) **[checked]**
- `docs/release/launch-coverage-matrix.json` withdraws `functioning-levels` (:251), `assistive-technology-tested-combos` (:271) and `audience-neurodivergent`.
- `packages/public-claims-registry/src/records.json` still marks `accessibility-at-support` "verified" from internal testing on 2026-08-15, with `nextReviewAt` 2026-11-15 already passed.
- `README.md:16, 25, 42, 74` describe neurodiverse-first, sensory-aware lessons, five functioning-level profiles with communication supports, and handwriting recognition, AAC and speech.
- `docs/phase3/A11Y.md:22-29` marks switch, eye gaze, partner-assisted scanning and all three screen readers as passing, and `:11` names PCS as the symbol set for its most supported tier; no PCS licence or symbol asset exists in the repo (AT1).

**HC2. The evidence that would prove these journeys is skipped or missing.** (P1) Key integration tests skip without a database (`pre-symbolic-observational-baseline.test.ts:51`; `lj-ws2-persona2-partner-scored-run.test.ts:57, 123, 148`). The non-speaking AAC journey L4 has never run (`docs/backend-redteam-2026-10-29/D06.md:101`). No audit before this one covered deaf, blind or social-skills learners.

## 11. Checked and found sound

- The evidence ledger keeps adult reports from altering directly measured placements (`profile-synthesizer.ts:248`), and contradictions are kept as ranges.
- Diagnoses are filtered out of goal text before it reaches the generator (`iep-goal-summary.ts:146`); the IEP assistant refuses eligibility, diagnosis and placement decisions (`policy.ts:36-78`).
- Care-team access is deny-by-default and tied to an active service assignment (`authz.ts:1-35`); teachers see a minimal projection (`teacher-projection.ts:8-23`).
- The target grade is never lowered by delivery level (`curriculum-target.ts:9-13`), and the UI register follows age.
- One- and two-switch scanning works inside lessons on web and mobile; native switch users go through the OS switch control (`SwitchScan.tsx:127-136`).
- Items are untimed, breaks are untimed, and save-and-exit works.
- The Calm hub (nine tools, pinned in navigation) and "Get my adult" with honest sent, queued and no-adult states.
- Choice order is shuffled per activity; access barriers no longer count toward the baseline skip streak (`packages/adaptive-baseline/src/index.ts:163-172`); a motor-access answer no longer makes a child PRE_SYMBOLIC (B-01).
- The IEP data model (goals with baselines, objectives, versioned measurement plans, independent and supported data kept apart, progress reports with parent acknowledgment) is close to what teams need once the wiring above is fixed.
