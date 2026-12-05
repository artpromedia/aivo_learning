# Special-needs coverage red team: who the platform actually serves

- Date: 2026-12-05
- Code audited: `main` at `fbbe8401` (merge of PR #550); revision 3 re-checked against `claude/charming-pasteur-fm2wzq` at `04ad0c7b`, then at `354d4797`
- Method: five read-only audits ran in parallel (learner model, condition supports in the learner runtime, content coverage, adult and IEP workflow, and the existing red-team and release docs), and I read the central code paths myself. Findings marked **[checked]** were re-read by the lead at the cited lines. The rest carry the evidence the audits recorded; every agent re-verifies the findings its tasks touch before changing code. Content counts come from loading all 342 registered seed packs at runtime (36,390 activities).
- Companion: `docs/release/2026-12-05-special-needs-fix-agent-prompts.md` (four-agent fix plan)
- Revision 2 (same day): adds a category-by-category coverage check (section 12), the findings it produced (section 13) and a database audit (section 14). Three of the new findings are P0 and are added to the verdict.
- Revision 3 (same day): the fix plan now builds on `claude/charming-pasteur-fm2wzq` at `04ad0c7b`, the mobile-launch integration branch, which contains `main` at `fbbe8401` plus 71 commits. I re-checked every citation that points into a file that branch changed. CS2 is mostly fixed there (RT-04), and three line numbers moved (AT3, AT4, CS7). No other cited line changed. Later the same day that branch moved to `354d4797`, which merged the mobile-launch Antigravity lane; I re-checked again, and two more cited ranges moved (`learnerProfile.tsx` in CS1 and `SwitchScan.tsx` in section 11) with no finding changed.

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
4. **Some scoring is not honest.** The NON_VERBAL fallback turns drag-and-drop and matching into Yes/No with "Yes" always correct (CT4). The Special Needs page used to add 4% reading mastery for every self-reported "Got it"; the base branch stopped that, but the mastery it already added is still stored (CS2).
5. **AAC has no symbols.** No symbol set ships or is configured; the board is 16 English words, other languages silently receive English and keep it, and the Studio's AAC input is a text box (AT1, AT2).
6. **Accommodations do not reliably reach lessons.** IEP accommodations are read once as free text when the brain is built, amendments never propagate, the canonical IEP is off by default, and Section 504 plans do not exist (TM3, TM4).
7. **IEP progress monitoring is broken in practice.** The web form saves decision-rule names the calculator rejects, and lesson results never reach IEP goals (TM1, TM2).
8. **A child's call for help skips the adult in the room.** "Get my adult" and tutor-chat distress alerts go to the parent account; a school learner without one is told no adult can be notified (RS1).
9. **Several visible supports do nothing.** The dyslexia font is not shipped, not applied in lessons and read under the wrong key; the sensory-safe lesson mode has no producer; eye gaze only enlarges tiles; extra hints and haptics are dead settings (CS1, CS3, AT3, CS7).
10. **Public claims are ahead of the product.** The launch matrix withdrew the functioning-level, neurodivergent-audience and assistive-technology claims, but the claims registry still marks assistive-technology support "verified" past its review date, and the README and accessibility doc still describe the withdrawn capabilities (HC1).

The category check in revision 2 added three more findings at this level:

11. **A child who types that they want to die is not flagged.** The shared learner-input screen has no suicide or self-harm phrases; the explicit list screens only the model's reply (SF1).
12. **An abuse disclosure is sent to the child's family.** No school safeguarding contact exists, so the person told can be the person the child named (SF2).
13. **Speech Buddy treats every non-speaking child as verbal.** brain-svc writes `communication_needs`; Speech Buddy and homework read `communication_mode` (SL1).

Section 12 rates every recognised category. None is fully served. Eleven are rated Harmed: deafness, emotional disturbance, orthopedic impairment, speech or language impairment, stuttering, selective mutism, AAC users, sign language users, suicide risk, abuse and trauma, and Tourette syndrome, plus Rett, Angelman and Fragile X among the syndromes.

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
- The five-channel sensory table (`packages/db/src/schema/learners.ts:115-133`) is read only to filter interest themes (`services/tutor-svc/src/lib/interestLoader.ts:213-232`). ai-svc expects `brain_context.sensory_profile` (`prompt_builder.py:1430-1455`), but learning-svc sends only `access_plan` (`services/learning-svc/src/routes/lesson-shell.ts:4371-4375, 4758-4762`).
- `frustrationTriggers` and `contextualBarriers` have no runtime reader; regulation answers never reach the SEL profile.

**LM5. The level never moves on evidence, and it is one value for every subject.** (P1)
Nothing proposes `functioning_level_change`; when one is applied it is written into `cognitiveProfile.functioningLevel` (`services/recommendation-svc/src/services/apply-persistence.ts:481`), storing a communication proxy as cognition. Per-subject delivery bands do move with sensible damping (`progression-candidates.ts:107-175`, thresholds still `pending_owner_approval`). There is no re-check after a long break or summer. brain-svc stores lower knowledge-tracing priors for NON_VERBAL and PRE_SYMBOLIC learners (`master_brain.py:36-42`); they are not used today and must not be.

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

**AT3. Eye gaze and head pointer are accepted but not implemented.** (P1) Choosing "look" only enlarges tiles (`StepActivity.tsx:316`); there is no dwell selection, and the eye-gaze pipeline and `HeadPointerController` are unused. The seed data claims "Tobii + built-in dwell" (`apps/web/src/server/db/seed.ts:421`). Switch scanning works in lessons (`packages/studio-slices/src/web/StudioAccessRegion.tsx:24-84`, mobile `TutorStage.tsx:410`) but does not reach Today, navigation or Calm.

**AT4. Speech practice cannot hear the child.** (P1) **[checked]** `AUDIO_CAPTURE_AVAILABLE = false` (`apps/web/src/server/services/special-needs/service.ts:99`); `AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE` and `AIVO_FEATURE_LEARNER_VOICE` are `"false"` (`infra/k8s/web/base/feature-flags-configmap.yaml:71, 192`). Nothing is specific to apraxia (no motor-planning or cueing hierarchy).

**AT5. Deaf and hard-of-hearing learners.** (P1) Media and explainers carry mandatory WebVTT tracks and `captionsAlwaysOn` locks them (`ContentPackMediaActivity.tsx:197`, `LessonShellClient.tsx:1179`). Live captions for spoken tutor text exist only in the stage frame behind `learnerStageV1`, which defaults off (`packages/feature-flags/src/enterprise-flags.ts:236`). `PlaybackNonAudioTwin` (`packages/learner-ui`) has no consumer. There is no sign-language content, no visual alert for audio cues, and sign language is treated as a need for simplified language (LM1). Kindergarten phoneme tasks depend on an adult voicing sounds (`KLessonStep.tsx:128`).

**AT6. Blind and low-vision learners.** (P1) ARIA roles, live regions and labelled math SVGs exist (`MathSceneView.tsx:58-66`), and high contrast and large text flow through. There is no screen-reader-first lesson path, no braille or tactile alternative (one item states "No braille or tactile form", `packages/lesson-shell/src/scored-lessons/sage-self-correct.ts:463`), magnification stops at +25%, and the accessibility profile has no vision field. `visualSupportLevel` means "add more visuals". The assistive-technology matrix reports NVDA and VoiceOver passes (`apps/web/src/server/services/trust/accessibility.ts:41-48`) that only a unit test references.

**AT7. Learners who cannot write have limited ways to respond.** (P2) No keyboard, switch or AAC turn-in for scratch-pad work (`docs/redteam-learner-journeys-2026-11-28/README.md:619`), no word prediction, and the voice-first `TalkBar.tsx` is orphaned.

## 7. Condition supports in the lesson

**CS1. The dyslexia font does not work.** (P1) **[checked]**
- The lesson root sets `--learner-font-family`, but only homework reads it (`HomeworkWorkspace.tsx:970`, `HintLadderCard.tsx:102`).
- No dyslexia-friendly face ships: `apps/web/src/app/fonts` holds DM Sans, Fredoka, JetBrains Mono, Manrope, Nunito and Quicksand, while `apps/web/src/lib/a11y/accessibility-profile.ts:33` says Atkinson Hyperlegible is loaded.
- learning-svc reads `dyslexiaFont` (the contract field is `dyslexiaFriendlyFont`) and maps it to `large_text` (`services/learning-svc/src/services/support-delivery.ts:107`).
- Mobile ignores the preference (`apps/mobile/src/learnerProfile.tsx:149-153`); its local toggle changes spacing only.
Word-synchronised read-aloud highlighting exists (`webMediaPort.ts:85`, `StageAudioControls.tsx:53-59`) but only behind `learnerStageV1`, which is off by default.

**CS2. The Special Needs page invented mastery and content.** (P0 on `main`; new writes fixed on the base branch) **[checked]**
On `main`, every self-reported correct blend added 4% to the learner's reading mastery in `brainStates` and published `MASTERY_UPDATED` (`apps/web/src/server/services/special-needs/service.ts:57-65` at `fbbe8401`), the "Dyslexia" tab was one hard-coded /sh/ "ship" lesson, and every learner's executive-function plan was seeded as "Book report, due Friday" with four fixed steps. That broke the platform's own rule that self-report never changes measured performance. On `claude/charming-pasteur-fm2wzq` (RT-04), a learner's "Got it" is written to the audit log as practice only, reading items come from a short ordered sequence (`apps/web/src/server/services/special-needs/reading-sequence.ts`), reads no longer create a plan, and old seeded plans read as no plan without being deleted (`service.ts:185-195`). What remains: mastery added before the fix is still in `brainStates`, with matching `event_log` rows whose source is `special-needs`, and nothing flags those learners for a re-check.

**CS3. There is no sensory-safe lesson mode.** (P1) **[checked]** `lowStimulation` is declared (`packages/lesson-shell/src/types.ts:826`) and set by neither backend (`apps/web/src/server/services/lesson-shell/store.ts:801-814`; `services/learning-svc/src/services/support-delivery.ts:102-121`). The sensory adapter (`packages/stage-runtime/src/derive-sensory-adaptations.ts`) has no consumer. Calm's "Dim everything" dims only the Calm screen (`LowStim.tsx:9-20`). Generation checks only "more than three exclamation marks for visually hypersensitive learners" (`quality_gate.py:584-586`); nothing checks flashing, strobe or sudden sound.

**CS4. ADHD supports stop at chunking and a breathing break.** (P1) Chunked paging (`StepActivity.tsx:343`), a break nudge every four steps (`useLessonSession.ts:2734-2737`) and a focus guard (`LearnerAppShell.tsx:92`) work. The `@aivo/executive-function` toolkit (task breakdown, stuck detector, time-of-day memory) is reachable only at tutor-svc `/api/ef` (`services/tutor-svc/src/routes/ef.ts`), which no client calls. There is no idle or attention-drift signal, no movement break, no session-length setting and no per-task visual timer; the only countdown is the weekly usage quota (`LessonShellClient.tsx:1061-1064`).

**CS5. Autism structure supports are missing.** (P1) Harmony's social interaction specs and the lesson roadmap exist. Absent: first-then boards, visual schedules inside a lesson, transition warnings, social narratives, a literal-language guard on generated text (searches for idiom, figurative, sarcasm and literal find only lessons that teach idioms), echolalia handling, and shutdown or meltdown signals.

**CS6. Dyscalculia support is visual only.** (P2) Number lines, tape diagrams, place value and area models render (`MathSceneView.tsx:62-265`). Concrete-representational-abstract is a contract enum only (`packages/aivo-intelligence-contracts/src/tutor-plan.ts:131`); `ManipulativeDropZone` has no consumer.

**CS7. Dead settings.** (P2) `extraHints` has no consumer; `hapticsEnabled` is hard-coded false (`LessonShellClient.tsx:1717`; mobile `TutorStage.tsx:764`).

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

**TM3. Accommodations do not reliably reach lessons.** (P0) They are read once, as text, when the brain is built (`services/brain-svc/src/brain_svc/services/clone_inputs.py:151-187`; `clone_pipeline.py:656-670`); matching is exact-token (`packages/pedagogy/src/adaptive/support-requirements.ts:439-482`), so "Extended time (1.5x)" maps to nothing; nothing reacts to IEP activation or amendment; the missing-accommodation check reads the legacy table and waits for parent approval (`recommendation_generator.py:170-206`); staff see accommodations, services, placement and transition read-only (`StaffIepAuthoring.tsx:339-349`). This risks failing to implement the IEP as written (34 CFR 300.323).

**TM4. No Section 504 plans; MTSS is a bare record.** (P1) Plans have no type (`packages/db/src/schema/sped-iep-core.ts:164-212`). MTSS is an `interventions` row with a tier number and notes, visible to district admins only (`services/identity-svc/src/routes/district.ts:3483-3600`), with no decision rules or effect on lessons. Most learners with ADHD or dyslexia who need "a small push" sit on a 504 plan or a tier 2 intervention, not an IEP.

**TM5. Therapists are one undifferentiated role.** (P1) One `therapist` role (`packages/role-tasks/src/index.ts:39`) with free-text specialty. Therapy goals keep their own measurements and an `alignedIepGoalId` nothing reads (`collaboration.ts:337-383`). No articulation targets, sensory diet, or vision and hearing specialist data.

**TM6. No trial, prompt-level or task-analysis data.** (P1) Metric types exist (`compute.ts:54-77`); per-trial records, a prompt hierarchy (independent, gestural, verbal, model, partial physical, full physical), task-analysis step definitions and generalization evaluation do not.

**TM7. Home data does not count.** (P1) Parents and caregivers cannot record IEP goal observations (`iep-actions.ts:162, 218`); there is no daily home-school communication sheet for non-speaking learners.

**TM8. Transition and alternate standards.** (P2) Transition plans have no editing screen and the student cannot see their own (`StudentTransition.tsx:22-40`). The planner's modified-target input (`packages/pedagogy/src/adaptive/curriculum-target.ts:189-193`) is never supplied, and no extended standards exist.

## 10. Generation, evaluation and claims

**GE1. Generation has no literal-language or real sensory-safety guard.** (P1) See CS3 and CS5. The access plan prompt correctly says "NEVER treat the response mode as a signal of comprehension" (`prompt_builder.py:179, 193-260`), and speech-required commands are barred for NON_VERBAL (`surface_directives.py:149`).

**GE2. No evaluation covers the lower levels or any condition.** (P1) The lesson-pack probes (168) cover STANDARD, SUPPORTED and LOW_VERBAL only, all `pending_human_review` (`ml/scripts/generate_lesson_probe_packs.py:9`). The homework held-out set has 22 NON_VERBAL and 1 PRE_SYMBOLIC case out of 1,166. The ALI suite names dyslexia, ADHD and autism categories with no items. The launch matrix withdrew the functioning-level claim because "no per-level evaluation exists" (`docs/release/launch-coverage-matrix.json:251-259`).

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
- One- and two-switch scanning works inside lessons on web and mobile; native switch users go through the OS switch control (`SwitchScan.tsx:141-150`).
- Items are untimed, breaks are untimed, and save-and-exit works.
- The Calm hub (nine tools, pinned in navigation) and "Get my adult" with honest sent, queued and no-adult states.
- Choice order is shuffled per activity; access barriers no longer count toward the baseline skip streak (`packages/adaptive-baseline/src/index.ts:163-172`); a motor-access answer no longer makes a child PRE_SYMBOLIC (B-01).
- The IEP data model (goals with baselines, objectives, versioned measurement plans, independent and supported data kept apart, progress reports with parent acknowledgment) is close to what teams need once the wiring above is fixed.

## 12. Category coverage check (revision 2)

I checked every recognised category against the code, not only the eight groups in section 1. The list covers the four functioning bands the product is built for; the 13 IDEA categories plus developmental delay, as the platform's own compliance pack lists them (`services/iep-svc/src/domain/compliance/packs/federal-baseline.ts:72-87`); conditions that are not IDEA categories but decide what a child needs in a lesson; communication groups; physical and health conditions; mental health; common genetic syndromes; and three contexts that cut across all of them.

Status means: **Served**, the group's core needs work end to end; **Partly**, some needs work and named gaps remain; **Not served**, nothing specific to the group's need was found; **Harmed**, the platform lowers what the child is taught, scores the child wrongly, or misroutes a safety event. No category is Served today.

**Functioning bands**

| Band | Status | What decides it | Findings |
| --- | --- | --- | --- |
| Profound, non-functioning, pre-symbolic | Not served | No curriculum, no baseline items, no way to record progress | PS1, PS2, PS3, PS4 |
| Minimal function, emerging symbolic | Partly | Real material in pre-K and K; older learners get templated grade-level text | CT1, CT2, CT5, PS3 |
| Social skills only | Partly | Harmony specs exist; no social-skills track; one item scores masking as correct | CS5, CT5, CT8 |
| Mild, needs a push to the next level | Partly | Chunking and breaks work; no 504 plans, decoding and number sense stop early | TM4, CS1, CS4, CT5 |

**IDEA categories**

| Category | Status | What decides it | Findings |
| --- | --- | --- | --- |
| Autism | Partly | Calm hub and Harmony work; no structure supports, no symbols, PDA style ignored | CS5, AT1, PX4, CT8 |
| Deaf-blindness | Not served | A label only; no intervener role, no tactile or haptic output | AT8 |
| Deafness | Harmed | Sign language puts the child on simplified language | LM1, AT5 |
| Emotional disturbance | Harmed | Suicide and abuse disclosures are missed or routed to the family | SF1, SF2, RS1, RS2 |
| Hearing impairment | Partly | Captions on media; tutor speech captions off by default; no hearing question at intake | AT5, HM3 |
| Intellectual disability | Partly | Lower-level content is mostly the grade-level prompt with a suffix | CT1, CT2, CT3, CT5 |
| Multiple disabilities | Not served | Same as the profound band, plus eye gaze not implemented | PS1, PS2, AT3 |
| Orthopedic impairment | Harmed | Switch access removes science, history and coding; one tap submits | LM1, AT3, HM4, PX1 |
| Other health impairment | Partly for ADHD, Not served for the rest | Epilepsy, chronic illness, diabetes and fatigue have no support | CS4, HM1, HM2, SF4 |
| Specific learning disability | Partly | Dyslexia font does not render; interventions stop early | CS1, CS6, CT5, PX2 |
| Speech or language impairment | Harmed | Speaking items scored wrong for unclear speech; Speech Buddy misreads the communication mode | SL1, SL2, SL3, SL4 |
| Traumatic brain injury | Not served | No return-to-learn, no fatigue producer | HM2 |
| Visual impairment | Partly | ARIA and contrast work; no screen-reader-first path, no CVI support | AT6, AT9, HM3 |
| Developmental delay | Partly | Pre-K observation exists; no 3 to 9 age rule; category spelled two ways | EC1, PS2 |

**Conditions that are not IDEA categories**

| Condition | Status | What decides it | Findings |
| --- | --- | --- | --- |
| ADHD | Partly | Break nudges and chunking work; executive-function toolkit unreachable | CS4, TM4, PX1 |
| Dyslexia | Partly | Font, older decoders and audio-only early decoding | CS1, CT5, PX2 |
| Dyscalculia | Partly | Visual models only; number sense stops at grade 2 | CS6, CT5 |
| Dysgraphia and DCD | Partly | Few ways to respond without writing | AT7 |
| Developmental language disorder | Not served | DLD probes have no client | SL6 |
| Speech sound disorder and apraxia | Not served | Articulation is contract-only; 14 English phonemes, word-initial only | SL3, AT4 |
| Stuttering | Harmed | Fluency is docked in speech scoring | SF5, SL2 |
| Selective mutism | Harmed | "Speech optional" cannot be recorded for a verbal child | SL4, SL2 |
| Social (pragmatic) communication disorder | Partly | Speech Buddy pragmatics has no client | SL6, CT5 |
| Auditory processing | Partly | Fixed read-aloud rate; audio-only early decoding | PX2 |
| Processing speed and working memory | Partly | Measured speed includes access time and feeds the IEP drafter | PX2, LM3 |
| Visual processing, NVLD, hyperlexia | Not served | Nothing specific | PX3 |
| Pathological demand avoidance | Not served | The stored prompt style is never read | PX4 |
| Gifted and twice-exceptional | Partly | One-band stretch, parent-approved | LM7 |
| Sensory processing | Partly | Calm hub only; no sensory-safe lesson mode | CS3, LM4 |

**Communication groups**

| Group | Status | What decides it | Findings |
| --- | --- | --- | --- |
| AAC users | Harmed | No symbols; English labels stored for every language; access method removes subjects | AT1, AT2, LM1, SL5 |
| Sign language users | Harmed | Treated as needing simplified language; no sign content | LM1, AT5 |

**Physical and health**

| Condition | Status | What decides it | Findings |
| --- | --- | --- | --- |
| Cerebral palsy and other motor conditions | Partly | Switch scanning works in lessons; eye gaze does not; one tap submits | AT3, PX1, HM4 |
| Progressive neuromuscular conditions | Not served | No access recalibration as motor function changes | HM4 |
| Epilepsy and photosensitivity | Not served | No flash check on generated video; no seizure flag; idle only logged | HM1, SF4, HM3 |
| Chronic illness, hospital and homebound | Not served | No fatigue signal, no "I feel sick", placement is free text | HM2 |
| Diabetes, allergies, food restrictions | Not served | Food content cannot be withheld per learner | GS1, SF6 |
| Cortical visual impairment | Not served | CVI presentation flags have no producer | AT9 |

**Mental health**

| Condition | Status | What decides it | Findings |
| --- | --- | --- | --- |
| Anxiety | Partly | Calm hub works; distress reaches the parent only | RS1, RS3 |
| Depression and suicide risk | Harmed | The learner-input screen misses explicit suicidal statements; resources are US-English only | SF1, SF3 |
| Abuse and trauma | Harmed | Disclosures page the guardian; sensitive topics cannot be withheld | SF2, SF6 |
| OCD | Not served | Nothing specific found; Calm hub applies | RS3 |
| Tourette and tics | Harmed | A repeated involuntary word can end a Speech Buddy session | SF5 |
| Oppositional and conduct needs | Partly | Behavior plans are labels; no ABC data | RS2, PX4 |

**Genetic syndromes.** These rarely need their own engine; they need the levers above to exist and be settable per child. Where a syndrome has a need the general rows do not cover, it is listed here.

| Syndrome | Need beyond the general rows | Status | Findings |
| --- | --- | --- | --- |
| Rett syndrome | Eye gaze is the main access route; skills can regress | Harmed | LM1, AT3, GS1 |
| Angelman syndrome | AAC with symbols | Harmed | AT1 |
| Fragile X | Gaze aversion; an item scores eye contact as the right answer | Harmed | CT8 |
| Prader-Willi syndrome | Food content must be withheld | Not served | GS1, SF6 |
| Down syndrome | Hearing loss is common; visual supports | Partly | HM3, AT5 |
| Williams syndrome | Visuospatial difficulty; sound sensitivity | Not served | PX3, CS3 |
| FASD | Executive-function and regulation supports | Partly | CS4, RS2 |
| 22q11.2 deletion | Anxiety and mood monitoring | Partly | RS3, SF1 |

**Contexts**

| Context | Status | What decides it | Findings |
| --- | --- | --- | --- |
| English learners with disabilities | Partly | IEP notices default to English; AAC uses the instruction language; WIDA claimed without alignment | EL1, SL5, EC2 |
| Early childhood and Part C to B | Partly | Pre-K observation exists; no transition record; free-text category | EC1, PS2 |
| Transition, ages 14 to 21 | Partly | No editing screen; 9 adult-band activities | TM8, CT5 |
| Learners with no school (family only) | Partly | A plan needs a district and a school, so a homeschooled child's IEP or 504 has no canonical home | TM9 |

## 13. Findings added by the category check

### Safety

**SF1. The learner-input crisis screen misses explicit suicidal statements and fires on ordinary words.** (P0) **[checked]**
The shared pattern is `hurt|scared|hate (me|myself)|nobody likes|bull(y|ied)|want to disappear|cry(ing)?|alone`, with no word boundaries (`packages/aivo-intelligence-contracts/src/learner-safety.ts:21-22`). It does not match "I want to kill myself", "I want to die", "I wish I was dead", "I am going to cut myself", "quiero morirme" or "my dad hits me". It does match "standalone", "how do crystals form" and "this hurts my eyes"; the file says the screen is broad on purpose because a false positive costs one check-in line, which is a fair trade, but the misses are not. The screen (`screenLearnerMessage`) is used on learner text in the web brain turn (`apps/web/src/server/services/brain/turn.ts:143`), tutor-svc chat and homework (`services/tutor-svc/src/routes/chat.ts:538`, `homework.ts:3635`), the web BFF proxy (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts:254`) and learning-svc free text (`services/learning-svc/src/services/whole-learner-free-text.ts:92`). The web app has an explicit list (`apps/web/src/server/brain/guardrails.ts:31`), but it screens only the model's reply (`orchestrator.ts:293-297`), and only when the tenant enables `crisis_detection`. Speech Buddy already has a better English and Spanish lexicon (`services/ai-svc/src/ai_svc/speech_buddy/safety.py:42-71`) that the text paths do not use. Children with depression, emotional disturbance or a history of trauma are the group most likely to type these words.

**SF2. Abuse disclosures are sent to the family.** (P0) **[checked]**
A Speech Buddy safety flag pages the guardian's address and copies AIVO's on-call moderator for `self_harm` and `abuse_disclosure` (`services/comms-svc/src/routes/notifications.ts:2900-2943`). Web tutor-chat alerts go to guardians plus counselors from the legacy IEP tables (`apps/web/src/server/services/safety/notify.ts`; `authority.ts:289-296`). When the person a child names is a parent, this tells the possible abuser. No school safeguarding or designated-reporter contact exists anywhere in the schema, so school staff with a legal duty to report are never told.

**SF3. Crisis resources are US-English only.** (P1) `crisisMessage()` in the web guardrails returns US resources in English whatever the learner's locale or country, and the shared learner-safety reply tells the child "a grown-up you trust is being told right now", while whether anyone is told depends on the channel (RS1).

**SF4. A learner who stops responding gets no check.** (P1) **[checked]** Idle time only writes `engagement_paused` (`apps/web/src/lib/lesson-shell/redteamD03/useLessonEngagementLifecycle.ts:211-218`). There is no "are you OK" prompt and no adult alert. For a child with absence seizures, diabetes or a medical fragility, silence can be the first sign. There is no school nurse role and no seizure plan flag.

**SF5. Tics and disfluency are punished.** (P1) **[checked]** Speech Buddy promotes a second `romantic_sexual` or `violence` soft flag in one session to a hard flag that ends the session (`services/ai-svc/src/ai_svc/speech_buddy/orchestrator_impl.py:772-787`), so a child with coprolalia is removed for an involuntary word. Speech evaluation lowers the fluency score for repetitions and pauses (`services/speech-eval-svc/src/routes/evaluate.ts:485-492`), so a child who stutters is marked down on content they said correctly.

**SF6. Sensitive topics cannot be withheld per learner.** (P1) **[checked]** The whole-learner policy covers three topic families and its flag is off (`AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL: "false"`, `infra/k8s/web/base/feature-flags-configmap.yaml:128`). The exclusion table exists (`packages/db/src/schema/whole-learner-policy.ts:137-162`) and is read (`read.ts:249-258`), but only a test helper writes to it, and its `source` is documented as `iep_team` or `504_team`, so a parent has no way to set one. Suicide warning signs are taught in grade 10 with no gate (`packages/content-pack/src/seeds/pe-health-g10-lessons-fall-2026.ts:861-865`), and about 3,360 food words appear across 171 seed files with no way to withhold them for a child with Prader-Willi syndrome or an eating disorder.

### Health and medical

**HM1. Generated video has no photosensitivity check.** (P1) **[checked]** The video model selection requires "no flashing above WCAG 2.3.1 thresholds (run a photosensitivity check on every clip)" (`docs/aivo-model-program/VIDEO_MODEL_SELECTION_2026-11-28.md:151`). `packages/lesson-media-render/src/generated-clips.ts` has no flash or luminance analysis. A child with photosensitive epilepsy has no flag that would hold a clip back.

**HM2. Fatigue, chronic illness and brain injury are invisible.** (P1) The fatigue barrier type has no producer, there is no return-to-learn plan after a concussion or hospital stay, hospital and homebound placement is free text, and the learner cannot say "I feel sick" anywhere in the Calm hub.

**HM3. The intake asks nothing about vision, hearing or health.** (P1) **[checked]** The instrument's sections (`apps/web/src/lib/assessment/instrument.ts`) cover focus, sensory, communication, motor access and others; the diagnoses list (`:58-59`) and accommodations list (`:73-75`) have no vision, hearing, seizure or photosensitivity entry. The platform never learns that a child needs large print because of low vision rather than preference.

**HM4. Motor access is set once and never rechecked.** (P2) The motor-latency barrier has no producer and access settings have no review date. A child with muscular dystrophy or SMA keeps settings that fit a year ago.

### Sensory access

**AT8. Deaf-blindness is a label only.** (P1) There is no intervener role, no tactile or haptic output, and the provisioning tactile flag is never read.

**AT9. Cortical visual impairment is absent.** (P1) The tutor-svc adaptive state derives `calm_palette`, `reduced_density` and `no_flashing` (`services/tutor-svc/src/agent/adaptive-state.ts:328-337`), but nothing produces the signals they depend on. CVI needs single-colour salience, simple backgrounds and movement cues; none can be set.

### Speech and language

**SL1. Speech Buddy reads a key the brain never writes.** (P0, latent) **[checked]** brain-svc writes the parent's communication mode as `disability_signals.communication_needs` (`services/brain-svc/src/brain_svc/services/clone_pipeline.py:303-307`). Speech Buddy reads `disability_signals.communication_mode` and treats an empty value as "verbal" (`services/tutor-svc/src/routes/speechBuddy.ts:199-206`), so every AAC or non-speaking child is offered a speech-only session. Homework reads the same missing key (`services/tutor-svc/src/lib/homework-learner-context.ts:206`; `services/ai-svc/src/ai_svc/vision/homework_adapter.py:411-413`). It is latent only because the web Speech Buddy is not yet the default path.

**SL2. Unclear speech is scored as a wrong answer.** (P1) **[checked]** When the speech engine returns a transcript, coverage below the step's tolerance is scored `incorrect` (`services/learning-svc/src/services/speech-response.ts:279-300`). There is no exception for a learner with a speech disorder, so a child with dysarthria or apraxia who knows the answer is marked wrong.

**SL3. Articulation and apraxia support is contract-only.** (P1) The error type is derived from the score, not from the sounds produced (`apps/web/src/server/services/special-needs/phonemes.ts:60-65`), and the target list is 14 English phonemes in word-initial position only.

**SL4. "Speech optional" cannot be recorded for a child who can speak.** (P1) **[checked]** The speech-required gate is keyed to NON_VERBAL only (`packages/tutor-surface-protocol/src/validators.ts:155-160`); homework sets `speechRequired = level !== "NON_VERBAL"` (`services/homework-svc/src/services/homework-profile-adapter.ts:37`). A child with selective mutism or severe anxiety about speaking is required to speak.

**SL5. AAC uses the instruction language, not the communication language.** (P1) **[checked]** The resolver has a communication axis (`forLearnerCommunication`, `packages/i18n-contract/src/resolver.ts:232-243`) that nothing calls. The AAC board sync takes the preferred instruction language (`services/family-svc/src/routes/language-profile.ts:764-772`), so a child taught in English who communicates in Spanish at home gets an English board.

**SL6. Language disorder probes have no client.** (P2) The DLD probes and Speech Buddy's pragmatics mode exist on the server and are called by no app.

### Processing

**PX1. One tap submits.** (P1) **[checked]** Tapping a choice calls `onPick` immediately (`apps/web/src/components/learner/lesson-shell/ChoiceGrid.tsx:91-95`; `StepActivity.tsx:380`). A child with tremor, athetoid CP or impulsivity loses answers to accidental touches; there is no confirm-before-submit setting.

**PX2. Auditory processing and processing speed are handled badly.** (P1) Read-aloud rate is fixed at 0.92 (`apps/web/src/lib/useSpeech.ts:31`). Pre-K to grade 2 decoding is audio-only with no override (`packages/lesson-shell/src/workbench/domain-variant.ts:77-80`). "Processing speed" includes the time a child spends operating a switch or eye gaze and is passed to the IEP drafter (`services/ai-svc/src/ai_svc/services/iep_drafter.py:101`), so a motor access cost reads as a cognitive weakness in a legal document.

**PX3. Visual processing, NVLD and hyperlexia are absent.** (P2) Nothing reduces visual clutter for a visual processing need, gives verbal routes for a child with NVLD, or separates decoding from comprehension for a hyperlexic reader.

**PX4. The PDA prompt style is stored and ignored.** (P2) **[checked]** IEP patches accept `prompt_style` as an access directive (`apps/web/src/server/services/iep/patches.ts:144`); no tutor or lesson code reads it, so demand-avoidant children receive direct instructions.

### Syndromes, language and early childhood

**CT8. One item scores masking as the right answer.** (P1) **[checked]** A grade-8 health item marks "Keeping quiet and making eye contact" as correct (`packages/content-pack/src/seeds/pe-health-g8-lessons-fall-2026.ts:108`). For autistic children and those with Fragile X this teaches that eye contact is required for good behaviour. No content lint checks for it.

**GS1. Syndrome-specific levers are missing.** (P2) There is no per-learner food exclusion (Prader-Willi). Extended school year decisions exist and hold regression evidence the team types in (`sped_esy_decisions.regression_evidence`, `packages/db/src/schema/sped-iep-supports.ts`), but nothing measures regression and recoupment from lesson data across a break, which is the evidence an ESY decision needs for Rett syndrome and any child who loses skills over holidays. There is no way to drop eye-contact demands (CT8).

**EL1. IEP documents default to English.** (P1) **[checked]** Prior written notices default to `language: "en"` and `translation: "not_required"` (`services/iep-svc/src/routes/notices.ts:132-133`). Progress reports use English headings (`services/iep-svc/src/routes/progress-report-delivery.ts:395-410`). There is no English-learner status, and the meeting's `parentLanguage` field has no screen. IDEA requires notice in the parent's native language (34 CFR 300.503(c)).

**EC1. Category names, age rules and transitions do not line up.** (P1) **[checked]** assessment-svc spells `speech_language_impairment` (`services/assessment-svc/src/routes/iep-evaluations.ts:595`); iep-svc spells `speech_or_language_impairment` (`federal-baseline.ts:83`). Developmental delay has no 3 to 9 age rule. The IEP wizard takes the category as free text (`apps/web/src/components/iep/IepCreateWizard.tsx:356`). There is no Part C to Part B transition record.

**EC2. WIDA alignment is claimed and absent.** (P2) **[checked]** The progress route returns "CCSS · TEKS · state SPED · WIDA" as the default frameworks label (`services/learning-svc/src/routes/progress.ts:69`); no WIDA alignment rows exist.

**TM9. A family-only learner cannot have a canonical plan.** (P1) `spedLearnerScope` requires a district and a school (`packages/db/src/schema/sped-iep-core.ts:62-67`). A homeschooled child, or a parent using AIVO outside school, can record accommodations only through the brain's free text.

## 14. Database layer

**Two databases.** Services share the Postgres schema in `packages/db` (Drizzle schema in `packages/db/src/schema`, SQL migrations in `packages/db/drizzle`, latest `0475_lesson_reserve_curriculum_changed.sql`). The web app has its own database (`apps/web/src/server/db/migrations`, latest `0075_today_occurrences_retention_enrichment.sql`), which holds the Special Needs page's `ef_plans` (`apps/web/src/server/db/schema/learn.ts:11`) and its own `brain_states`. Fixes to CS2 touch the web database; everything else touches `packages/db`.

**DB1. Special-needs tables without row-level security.** (P1) The SPED tables are covered (`0222_sped_rls.sql`), as are therapist assessments (`0113`) and whole-learner exclusions (`0384`). These are not: `learner_adaptive_profiles`, `assessment_evidence`, `therapy_goals`, `therapy_sessions`, `caregiver_observations`, `learner_therapists`, `interventions`, `sensory_profiles`, `learner_functioning_levels`, `learner_accessibility_prefs`, `aac_vocabulary`, `iep_profiles`, `iep_goals`, `language_profiles`, `notification_tasks` and `parent_notifications`. Several have no `tenant_id` column to write a policy on (`sensory_profiles`, `iep_profiles`, `learner_functioning_levels`, `language_profiles` in `packages/db/src/schema/learners.ts`). Services filter by tenant in queries, so this is defence in depth, but these tables hold diagnoses, communication methods and IEP content.

**DB2. No special-needs table has an implemented export or erasure owner.** (P1) Every one of the 24 special-needs tables I checked is `review_required` in `LEARNER_LIFECYCLE_INVENTORY` (`packages/db/src/learner-lifecycle-inventory.ts`), which its header says "blocks a populated class". This is part of a platform-wide gap (266 of 375 entries are `review_required`), but the special-needs class is the most sensitive data the platform holds. The seven `prelearner_*` tables (`packages/db/drizzle/0431_prelearner_collections.sql`) carry `learner_id` with no `ON DELETE` action, have an erasure fence (`0435`) but no inventory entry, and have no Drizzle schema, so the inventory check cannot see them.

**DB3. Columns written and never read.** (P2) `therapy_goals.aligned_iep_goal_id` is never written or read; `frustrationTriggers` and `contextualBarriers` are written and never read; `web_learner_sensory_profiles` has no reader or writer; `ef_task_breakdowns` has no client.

**DB4. Bad data already stored.** (P0 where it feeds measurement) Each fix that stops new bad writes must also find the old ones. Detection queries for the lead to run before any repair:

| Defect | Detection | Repair rule |
| --- | --- | --- |
| TM1 decision rules the calculator rejects | `sped_measurement_plans WHERE decision_rule_kind NOT IN ('consecutive_vs_aimline','trend_vs_aimline','mastery_criterion','gas_scale')` | Drafts mapped to canonical names with a backup table; signed versions get an alias in the calculator, never a rewrite |
| AT1 English labels stored under other locales | `aac_vocabulary` core rows with a non-`en` locale whose (symbol key, label) pair matches the English core list | Re-sync from the correct locale after the code fix; back up first |
| CS2 invented mastery | Web `event_log WHERE type = 'brain.mastery.updated' AND source = 'special-needs'` | Flag affected learners for a re-check; do not silently subtract |
| CS2 canned plans | Web `ef_plans WHERE title = 'Book report' AND due_label = 'due Friday'` with the four canned steps | None this round: the base branch hides these rows on read and chose not to delete them (RT-04) |
| LM1 levels from access method | `learner_functioning_levels WHERE determined_by = 'parent_assessment_access_compat'` with eye gaze or switch access | Superseded by the support profile; keep for audit |
| LM5 level stored as cognition | `learner_adaptive_profiles WHERE cognitive_profile ? 'functioningLevel'` | Move to the communication profile; keep provenance |

**DB5. Schema the fixes need.** The prompts companion lists the migrations (`DB-01` onward). Two risks carry through all of them: iep-svc hashes whole rows when it signs a plan version (`services/iep-svc/src/lib/version-content.ts:96-111`), so it must select explicit columns before any column is added to a signed table; and new learner-keyed tables must enter the inventory with an implemented owner, not `review_required`.
