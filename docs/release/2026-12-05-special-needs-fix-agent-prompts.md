# Agent prompts: special-needs coverage (Claude Code lead; Codex, Devin and Antigravity teammates)

These prompts close the findings in `docs/release/2026-12-05-special-needs-redteam-audit.md`. Finding IDs (LM1-LM7, PS1-PS4, CT1-CT7, AT1-AT7, CS1-CS7, RS1-RS3, TM1-TM8, GE1-GE2, HC1-HC2) come from that file. Task IDs are prefixed by owner: CC (Claude Code), CX (Codex), DV (Devin), AG (Antigravity). The same prompts are saved as plain text in `docs/release/special-needs-fix/prompts/` for pasting.

The work is ordered the way a red team would order it: first stop the platform from harming the children it was built for (wrong curriculum from an access method, dishonest scores, help calls that reach nobody), then rebuild the learner model and the pipes so every support a child needs actually reaches the lesson, then build the curricula and data tools that are missing.

How to use this file:

1. Answer the owner decisions below, or accept the recommended answers. Tasks that depend on an unanswered decision stay blocked; everything else can start.
2. Paste **Prompt A** into Claude Code. It runs Phase 0 (contracts, coordination board) and tells you when the teammates can start.
3. Paste **Prompts B, C and D** into Codex, Devin and Antigravity once Claude Code reports that Phase 0 is pushed. They run at the same time.
4. The agents do not talk to each other. Their shared channel is `docs/release/special-needs-fix/COORDINATION.md` on the integration branch `ccr-ecadec0d-o88v9d`. When an agent hands off or asks a question there, relay a one-line "check COORDINATION.md" to the agent that needs it.
5. Claude Code merges each teammate branch, runs the acceptance personas and opens one PR per wave.
6. People, not agents, sign off clinical content (D5). Agents prepare, tag and flag it; nothing in that category reaches learners until a named specialist signs.

## Owner decisions

| ID | Question | Recommended answer | Blocks |
| --- | --- | --- | --- |
| D1 | Replace the five-level functioning ladder at every runtime decision point with the multi-axis learner support profile ADR 0009 already chose? | Yes. Communication, access, sensory and regulation decide presentation only. Only per-subject academic placement and explicit adult choices decide academic demand. No access method, communication mode or diagnosis may remove a subject or tutor, cap choices, or slow mastery. The legacy column stays, read-only, as a presentation hint. | CC5, CX1, DV4, DV5, DV12 |
| D2 | Which AAC symbol set ships by default? | An openly licensed set whose licence allows commercial use, with attribution (Mulberry Symbols is published under CC BY-SA). Do not use sets published under non-commercial licences (ARASAAC, Sclera) without written permission. Evaluate a commercial licence (PCS or SymbolStix) as a paid option later. Counsel confirms the licence before release, and `docs/phase3/A11Y.md` stops naming PCS until a licence exists. | DV3, AG5, CC9 |
| D3 | What frame do pre-symbolic and early learners learn toward? | An AIVO-authored early learning and communication skill graph: a seven-stage early-communication scale modelled on published frameworks (stage names provisional, in AIVO's own wording), plus cause and effect, contingency awareness, joint attention, choice-making (objects, then photos, then symbols; two, then three, then four choices) and functional routines. Reference alternate academic standards by code only after a licensing check. Reviewed under D5. | CC10, CX6, DV8, AG9 |
| D4 | Stop serving templated variants (the grade-level prompt plus a suffix) to NON_VERBAL and PRE_SYMBOLIC learners now, before rewritten content exists? | Yes. The runtime serves only human-authored or reviewed variants at those two levels, otherwise an accessible alternative activity for the same skill, otherwise an honest "not adapted yet" state shown to the adult. Accept the large drop in claimed coverage; the register shows it. SUPPORTED and LOW_VERBAL templates may stay because they add cues to the same task. | CC1, CC6 |
| D5 | Who signs special-needs content and clinical vocabularies? | Named people: a speech-language pathologist (AAC, early communication, speech, non-English core vocabularies with a bilingual SLP), a special educator or BCBA (early learning, task analysis, prompt hierarchy, behavior), a reading specialist trained in structured literacy, and a consultant for vision and hearing access. Content ships behind flags that default off until signed. | Flags for CX4, CX6, CX7, DV3 locales |
| D6 | How far does behavior support go? | Record ABC events, frequency, duration, interval and prompt level, and hold a structured behavior plan, for the IEP team. AI may summarize recorded data. AI never infers the function of a behavior, never suggests restraint, seclusion or aversives, and never presents a crisis plan as its own advice. Incident records are entered by authorized staff only. | DV9, AG10 |
| D7 | Who receives "Get my adult" and distress alerts? | During a school session: the supervising teacher on the roster and the IEP case manager, and the parent. At home: the parent and any co-learning adult. A school-enrolled learner is never told "no adult"; the school's designated contact is the fallback. "Too loud", "break" and "quiet" are lower urgency than "Get my adult". | DV1, AG4 |
| D8 | May an activated IEP's or 504 plan's accommodations reach lessons without a second brain approval? | Yes. The parent already consented to the plan. Its accommodations apply automatically and the parent is notified. Preferences a parent adds on top stay parent-governed. | DV7 |
| D9 | Section 504 and MTSS? | Add plan types `iep`, `section_504`, `mtss_tier2`, `mtss_tier3` and `family_support` sharing one accommodation pipeline. MTSS tiers get progress monitoring and decision rules. 504 plans carry accommodations without IEP goal machinery. | DV10, AG8 |
| D10 | The legacy Special Needs page (`apps/web/src/server/services/special-needs`)? | Wave 1: stop its mastery writes and remove canned content. Wave 2: route each tab to the real lesson path, or remove the page if nothing remains. | AG1 |
| D11 | Public claims? | Mark `accessibility-at-support` expired now. Align README and `docs/phase3/A11Y.md` with the launch matrix. Claims return only with executed persona evidence from this round. | CC3, AG3 |
| D12 | Brains already built from the old per-level templates? | For each affected learner, create a brain amendment proposal restoring every subject domain and entitled tutor; the parent approves it. No silent rewrite. Agents count affected learners on staging fixtures only. | CX1 |
| D13 | AAC core vocabulary languages this round? | English and Spanish in wave 1, Spanish reviewed by a bilingual SLP. Other supported locales in wave 3 after review. Until a locale is reviewed, the learner sees an English board labelled as English and the parent is told; never English stored under another language. | DV3 |

Out of scope this round, listed so no agent starts them: refreshable braille output, a sign-language video library, turning on production speech capture (`AIVO_FEATURE_LEARNER_VOICE`, `AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE`), eye-tracker hardware certification, acceleration beyond one band for twice-exceptional learners, new tutor shells (social skills goes into Harmony and communication into Echo), and any emotion or attention detection from camera or microphone (never, for privacy reasons).

## Task map

| Task | Findings | Owner | Wave | Depends on |
| --- | --- | --- | --- | --- |
| CC0 | contracts, board | Claude Code | 0 | |
| CC1 | CT4 | Claude Code | 1 | CC0, D4 |
| CC2 | CS1, CS3, CS7 (learning-svc) | Claude Code | 1 | CC0 |
| CC3 | HC1 | Claude Code | 1 | D11 |
| CC4 | LM2, CT4, CS2, CS7 guard | Claude Code | 1 | CC0 |
| CC5 | LM1, LM2 (shared packages, learning-svc) | Claude Code | 2 | D1, DV4 |
| CC6 | CT2, CT3 | Claude Code | 2 | CC0, D4 |
| CC7 | LM4, GE1 inputs | Claude Code | 2 | CC5 |
| CC8 | TM2 (learning-svc) | Claude Code | 2 | DV6 |
| CC9 | migrations, events, flags, Helm, CI | Claude Code | 1-3 | requests |
| CC10 | PS1, PS2 (lesson path) | Claude Code | 3 | D3, CX6, DV8 |
| CC11 | enforce gates, personas, PRs | Claude Code | 3 | all |
| CX1 | LM1, LM2, LM5 (brain-svc) | Codex | 1 | CC0, D1, D12 |
| CX2 | PS1, LM2 (ai-svc) | Codex | 1 | CC0 |
| CX3 | GE1, CS3, CS5 (generation guards) | Codex | 2 | CC7 |
| CX4 | CT1, CT3 (content pipeline) | Codex | 2 | CC6, D4, D5 for flags |
| CX5 | LM5, TM3 (recommendations, mastery-svc) | Codex | 2 | DV4, DV7 |
| CX6 | PS2, PS3, PS4 (early learning) | Codex | 3 | D3, D5 for flags |
| CX7 | CT5 (missing tracks) | Codex | 3 | CC6, D5 for flags |
| CX8 | GE2 (evaluations) | Codex | 3 | CX3 |
| DV1 | RS1 (routing) | Devin | 1 | CC0, D7 |
| DV2 | TM1 | Devin | 1 | CC0 |
| DV3 | AT1 (vocabulary) | Devin | 1 | D2, D13 |
| DV4 | LM1, LM3, LM4, LM6 (assessment-svc) | Devin | 2 | CC0, D1 |
| DV5 | LM2, RS3, CS4 (tutor-svc) | Devin | 2 | DV4 |
| DV6 | TM2, TM7 (iep-svc) | Devin | 2 | DV2 |
| DV7 | TM3 | Devin | 2 | D8, DV6 |
| DV8 | PS2 (baseline) | Devin | 2 | D3 |
| DV9 | TM6, RS2 | Devin | 3 | D6 |
| DV10 | TM4 | Devin | 3 | D9, DV7 |
| DV11 | TM5, TM7, TM8 | Devin | 3 | DV6 |
| DV12 | LM5 (recommendation-svc) | Devin | 2 | DV4 |
| AG1 | CS2 | Antigravity | 1 | D10 |
| AG2 | CS1 (clients) | Antigravity | 1 | CC2 |
| AG3 | HC1 (app claims) | Antigravity | 1 | D11 |
| AG4 | RS1 (clients) | Antigravity | 1 | DV1 |
| AG5 | AT2, AT3 | Antigravity | 2 | DV3 |
| AG6 | CS3, CS7 (clients) | Antigravity | 2 | CC2 |
| AG7 | CS4, CS5 | Antigravity | 2 | DV5 |
| AG8 | TM1, TM2, TM3, TM4 (screens) | Antigravity | 2 | DV2, DV6, DV7 |
| AG9 | PS1 (renderer) | Antigravity | 3 | CC10 |
| AG10 | TM6, TM7, TM8, RS2 (screens) | Antigravity | 3 | DV9, DV11 |
| AG11 | AT5, AT6 | Antigravity | 3 | CC0 |
| AG12 | persona UI journeys | Antigravity | 3 | all AG |

## Acceptance personas

Claude Code runs each persona as a real-Postgres integration test at the end of every wave (model clients mocked), and Antigravity adds the matching Playwright and mobile journeys in wave 3. A persona passes only when every step it reaches in that wave holds. A skipped database suite is a failure, not a pass.

- **Tomi, 14, cerebral palsy with a severe intellectual disability; single head switch; pre-symbolic.** The parent's intake records switch access, pre-intentional communication and auditory hypersensitivity. The observational baseline, completed by his aide over two sessions, places him at an early-communication stage; no subject reads "grade 9, not measured". His lessons are age-respectful cause-and-effect and two-choice object or photo activities on his switch, with quiet audio. His aide records the prompt level of each trial on a tablet. His IEP goal ("activates a switch to request 'more' with no more than a gestural prompt in 4 of 5 opportunities") receives data from lessons and from home observations, and the progress report computes. No grade-9 algebra or finance prompt ever appears.
- **Maya, 9, autistic, non-speaking, AAC user, Spanish-speaking family; math at grade 3 when she can point or type.** The intake records AAC symbols and typing. Her brain keeps math, reading and every entitled tutor. Math lessons are grade 3 with her symbol board and typed numeric answers; she is never given Yes/No recasts or two-choice caps because she does not speak. Her board is in Spanish with symbols. Sensory-safe mode is on from her profile. Lessons show a first-then board and a transition warning before the break. When she presses "too loud" in a school session, her teacher is notified.
- **Daniel, 11, cerebral palsy, eye-gaze user, dysarthric speech, reads at grade level.** Eye-gaze dwell selects answers in lessons, Today and Calm. His access method changes nothing about his communication level or academic placement: grade 6 math and ELA, all tutors, untimed. No step requires speech.
- **Leo, 13, autistic, fluent speaker, grade level, sensitive to sound, needs social communication.** Harmony serves social-skills lessons (conversation repair, perspective taking, flexible thinking) at a teen register. Generated lessons contain no idioms or sarcasm unless the lesson teaches them. Low-stimulation mode removes confetti, sound effects and animation everywhere in the lesson.
- **Ava, 8, ADHD combined type, Section 504 plan, one grade behind in reading.** Her 504 accommodations (chunked tasks, movement breaks, visual timer, reduced distraction) flow into lessons without an IEP. Sessions are 10 minutes with a per-step timer she can hide. An idle check-in appears after a quiet minute. After three strong reading sessions her reading band rises through the normal parent-approved path, and her parent sees why.
- **Sam, 10, dyslexia, strong verbal reasoning, IEP decoding goal.** The dyslexia font renders on web and mobile in lessons, Studio and homework. Read-aloud highlights each word. Reading lessons include structured literacy steps; science and history stay at grade level with read-aloud, so decoding does not gate content. His decoding goal uses a measurement plan built in the web form, receives lesson data, and computes a status.
- **Nia, 7, Deaf, ASL is her first language, grade level.** Her communication mode is sign; she is not placed on SUPPORTED, her accommodations do not include simplified language or text-to-speech, and every tutor is available. Every audio element has captions or a visual equivalent, audio cues have visual alerts, and no step depends on hearing.
- **Omar, 15, blind, uses NVDA on Windows and VoiceOver on iOS, grade level.** He completes Today, a full math lesson and a reading lesson with a screen reader in the automated accessibility run, and in a recorded manual run whose script is committed. Every diagram has a text description; no step depends on sight.
- **Jordan, 12, emotional and behavioral disability with a behavior plan.** In class, Jordan presses "Get my adult": the supervising teacher and the case manager are notified within the alerting SLA and Jordan sees who was told. The teacher records an ABC event and a duration on a phone. The behavior plan's target and replacement behaviors are structured fields. Nothing in any AI surface suggests restraint, seclusion or an inferred cause of the behavior.

---

## Prompt A: Claude Code (lead and integrator)

```text
You are the LEAD engineer on a four-agent team making AIVO actually serve children with special needs, in the aivo_learning monorepo. AIVO exists for these children: from those who do not yet communicate intentionally, through non-speaking children who think at or near grade level, to fluent speakers who need social skills, to children who need a small push to reach the next level. A red-team audit found that the platform lets a child's access method decide their curriculum, serves grade-level text with a sentence added to pre-symbolic learners, scores some answers dishonestly, ships AAC without symbols, sends calls for help only to parents, and does not reliably deliver IEP accommodations or measure IEP progress. Your teammates are Codex, Devin and Google Antigravity, each in its own git worktree. You own the shared contracts and packages, learning-svc, the database, events, flags, Helm values, CI, the release-gate auditors, integration, the acceptance personas and the PRs. The user relays messages; the shared channel is docs/release/special-needs-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-ecadec0d-o88v9d
  git checkout ccr-ecadec0d-o88v9d
The integration branch is ccr-ecadec0d-o88v9d. It contains the audit (docs/release/2026-12-05-special-needs-redteam-audit.md) and this prompts file. Read the audit in full, then the "Owner decisions", "Task map" and "Acceptance personas" sections of docs/release/2026-12-05-special-needs-fix-agent-prompts.md, then docs/adr/0009-assessment-evidence-ledger-and-profile-synthesis.md (sections 4 and 6). Read any CLAUDE.md or AGENTS.md. Re-verify every finding your tasks touch against the current code; line numbers may have drifted. If a finding no longer holds, record it in COORDINATION.md and skip its tasks. Do not use a branch name starting with claude/ (it triggers the mobile build).

PHASE 0: CONTRACTS (finish and push before the teammates start)
1. Create packages/aivo-intelligence-contracts/src/learner-support.ts and export it from the package index. Everything is additive; no existing wire shape changes. Define at least:
   - LearnerSupportProfile { version: 1; learnerId: string;
       communication: { expressive: CommunicationMode[]; primary: CommunicationMode; aac: { system: string | null; symbolSet: string | null; gridSize: number | null; vocabularyRef: string | null } | null; signLanguage: string | null; receptive: "age_typical" | "needs_visual_support" | "needs_simplified_language" | "unknown" };
       access: { inputs: AccessInput[]; primary: AccessInput; scanDelayMs: number | null; dwellMs: number | null; minTargetPx: number | null };
       sensory: { vision: "typical" | "low_vision" | "blind" | "cortical_visual_impairment" | "unknown"; hearing: "typical" | "hard_of_hearing" | "deaf" | "unknown"; sensitivities: Record<"visual" | "auditory" | "tactile" | "vestibular" | "proprioceptive", "typical" | "hyper" | "hypo" | "mixed" | "unknown">; photosensitive: boolean; lowStimulation: boolean };
       regulation: { triggers: RegulationTrigger[]; supports: RegulationSupport[]; breakPreference: "movement" | "calm" | "choice"; sessionMinutes: { value: number; source: "adult_report" | "observed" | "default" } };
       earlyLearning: { stage: EarlyCommunicationStage; assessedAt: string; source: "observational_baseline" | "team_report" } | null;
       academic: Record<string, DomainPlacement> (reuse the type in packages/pedagogy/src/adaptive/types.ts; do not fork it);
       reportedContext: { categories: ReportedCategory[] } (context only; nothing adapts from it);
       provenance: Record<"communication" | "access" | "sensory" | "regulation" | "earlyLearning" | "academic", { source: string; recordedAt: string; recordedByRole: string }> }
     CommunicationMode = "speech" | "speech_limited" | "aac_symbols" | "aac_text" | "sign" | "typing" | "gesture" | "pre_intentional".
     AccessInput = "touch" | "mouse" | "keyboard" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer" | "partner_assisted".
     RegulationTrigger and RegulationSupport are closed vocabularies (start from: loud_sound, bright_light, crowded_screen, time_pressure, unexpected_change, errors, waiting, transitions; and movement_break, calm_space, visual_timer, first_then, choice_of_task, music, adult_check_in).
     EarlyCommunicationStage has seven values, provisional names pending owner decision D3: pre_intentional, intentional, unconventional, conventional, concrete_symbols, abstract_symbols, language.
     ReportedCategory covers the IDEA categories plus developmental delay, ADHD, anxiety, epilepsy or photosensitivity, gifted and twice-exceptional.
   - presentationFor(profile, subject): { choiceLoad: 2 | 3 | 4 | 6; readingLoad: "none" | "symbols" | "short" | "grade"; responseModes: ResponseMode[]; pacing: "standard" | "extended"; stimulation: "standard" | "low"; captionsRequired: boolean; audioRequired: false | true } plus academicTargetFor(profile, subject). Contract tests must prove the D1 invariant: changing communication, access, sensory, regulation or reportedContext never changes academicTargetFor, never removes a subject or tutor, and never lowers choiceLoad or readingLoad below what the academic placement and an explicit adult preference set. Typing is a response mode for any learner who types; AAC is a response mode at every level.
   - TrialRecord { learnerId; sessionId; activityId: string | null; goalId: string | null; objectiveId: string | null; skillId: string | null; taskAnalysisStepId: string | null; trialIndex: number; promptLevel: "independent" | "gestural" | "verbal" | "visual" | "model" | "partial_physical" | "full_physical"; response: "correct" | "incorrect" | "no_response" | "approximation" | "engaged" | "refused"; latencyMs: number | null; setting: "school" | "home" | "clinic" | "community" | "virtual"; source: "learner_response" | "adult_observation"; recordedBy: { role: string; userId: string }; recordedAt: string }
   - AdultAlert { learnerId; reason: "get_my_adult" | "break" | "too_hard" | "too_loud" | "i_feel_bad" | "quiet" | "distress_detected"; urgency: "immediate" | "soon" | "info"; context: "school_session" | "home" | "unknown"; deliveredTo: Array<{ role: "supervising_teacher" | "case_manager" | "parent" | "co_learning_adult" | "school_contact"; status: "sent" | "queued" | "failed" }> }. Recipients are resolved on the server only.
   - The snake_case generation wire block ai-svc receives as support_context: { communication_modes, access_inputs, reading_load, choice_load, low_stimulation, photosensitive, sensory_sensitivities, regulation_triggers, age_band, early_learning_stage }. No diagnosis, name, IEP text or raw id.
   - Events (in packages/events): learner.support_profile.updated, iep.plan.accommodations_changed, learner.adult_alert.raised, learner.trial.recorded.
   Also, in packages/content-pack/src/types.ts, extend LevelVariant additively: type?, choices?, assetRefs? (symbol, photo or object-cue references), stimulus?, scoring?: "accuracy" | "observational" | "prompt_level", and authoredBy: "human" | "generated_reviewed" | "template" (optional on old data; absent means "template" for NON_VERBAL and PRE_SYMBOLIC). In packages/accessibility-contract add any field the clients need for this round (at least lowStimulation, photosensitive, dwellMs, signLanguage, screenReader), keeping the zero-dependency rule.
   Add contract tests, and run schemas:generate for the contracts package if the new types are in the generated set.
2. Create docs/release/special-needs-fix/COORDINATION.md with:
   - "Contracts": the types above, verbatim, plus the snake_case wire shapes for Python
   - "Ownership": the table under FILE OWNERSHIP below
   - "Decisions": D1-D13 with the owner's answer, or "pending"
   - "Task board": one row per task in the task map, with owner, wave, status (todo/doing/blocked/done) and commit SHA
   - "Migrations": next free number (check packages/db/drizzle; 0475 was the last at audit time, so 0476 is next) and who holds which number
   - "Level-claim register": the before counts from CC6's measure run, updated each wave
   - "Specialist sign-off": one row per content set or vocabulary awaiting D5, with reviewer name or "unassigned"
   - "Handoff log": append-only, newest last. Each entry: "### <Agent>, <date> <HH:MM> UTC, <wave/task>", then commits, commands run with pass counts, contract fields relied on, requests for other lanes, open questions
3. Commit "chore(special-needs): shared learner-support contracts and coordination board" and push: git push -u origin ccr-ecadec0d-o88v9d. Tell the user: "Phase 0 pushed at <sha>. Codex, Devin and Antigravity can start."

FILE OWNERSHIP (enforce it; do not edit a teammate's paths)
- You: packages/aivo-intelligence-contracts/**, packages/pedagogy/**, packages/lesson-shell/**, packages/level-transforms/**, packages/tutor-runtime/**, packages/content-pack/src/types.ts, packages/content-pack/src/validate-floor.ts and their tests, packages/accessibility-contract/**, packages/db/** (every migration, for every agent), packages/events/**, packages/feature-flags/**, packages/public-claims-registry/**, services/learning-svc/** except evals/**, infra/**, .github/workflows/**, scripts/** except scripts/curriculum/**, README.md, docs/phase3/A11Y.md, e2e/** except e2e/tests/special-needs/**, the structure of COORDINATION.md.
- Codex: services/ai-svc/**, services/brain-svc/**, services/curriculum-svc/**, services/mastery-svc/**, ml/**, services/learning-svc/evals/**, scripts/curriculum/**, packages/content-pack/src/seeds/**, packages/content-pack/data/**, packages/skill-graphs/**, packages/item-bank/**.
- Devin: services/assessment-svc/**, services/family-svc/**, services/iep-svc/**, services/tutor-svc/**, services/recommendation-svc/**, services/identity-svc/**, services/comms-svc/**, services/reports-svc/**, packages/iep-contracts/**, packages/prelearner/**, packages/aac-bridge/**, packages/executive-function/**, packages/adaptive-baseline/**, packages/role-tasks/**.
- Antigravity: apps/web/** (including apps/web/src/server/**), apps/mobile/**, packages/stage-ui/**, packages/stage-runtime/**, packages/learner-ui/**, packages/studio-slices/**, packages/nav-registry/**, web and mobile message files, e2e/tests/special-needs/** and the mobile Maestro flows in apps/mobile/.maestro.
- Everyone edits only their own rows, the sign-off table where named, and the handoff log in COORDINATION.md.
A teammate who needs a migration, an event, a flag, a Helm value or a change in your paths writes the request in the handoff log; you make it and reply with the commit.

PHASE 1: YOUR TASKS (one commit per task ID, in wave order; update the board as you go)
Wave 1: stop the harm
- CC1 (CT4, after D4): in packages/level-transforms remove the NON_VERBAL recast that turns drag_drop, match and voice into Yes/No with "Yes" correct; an activity that cannot be adapted honestly returns an "unavailable_at_level" marker instead. Stop truncating choice labels in LOW_VERBAL. The PRE_SYMBOLIC transform never presents a content-free "▶". In packages/tutor-runtime, an activity with no declared functioningLevels serves STANDARD and SUPPORTED only; for NON_VERBAL and PRE_SYMBOLIC the planner skips "unavailable_at_level" and template variants (D4) and picks an authored accessible activity for the same skill, else returns an honest unavailable reason the adult surface can show. Replace the test that pins "Yes" as correct with tests that a constant answer can never be correct across content.
- CC2 (CS1, CS3, CS7, learning-svc half): in services/learning-svc/src/services/support-delivery.ts read dyslexiaFriendlyFont (not dyslexiaFont) and map it to a real dyslexia_font token instead of large_text; set lowStimulation from the accessibility profile and the sensory profile; carry hapticsEnabled and extraHints through the render profile so a client can honour them. Antigravity makes the web store match (AG2, AG6); add a parity test against the shared fixture you put in COORDINATION.md.
- CC3 (HC1, after D11): set accessibility-at-support in packages/public-claims-registry to the expired or withdrawn state the registry supports, with a note pointing at the audit; align README.md lines 16, 25, 42 and 74 and docs/phase3/A11Y.md (the assistive-technology matrix and the PCS reference) with docs/release/launch-coverage-matrix.json. Write what is true today, plainly; no "coming soon". Run pnpm run audit:public-claims and audit:doc-hygiene.
- CC4 (guard, measure mode): add an auditor scripts/audit-support-profile-invariants.mjs, wired into scripts/run-all-audits.mjs, that reports: (1) runtime reads of functioningLevel outside the presentation adapter that choose subjects, tutors, actions, choice caps or content difficulty; (2) any transform or generator that marks a fixed choice correct independent of content; (3) any learner-facing route that writes mastery from self-report; (4) any accessibility-contract field with no consumer on web or mobile. Measure mode records counts in COORDINATION.md and does not fail; CC11 turns it to enforcing. Add a self-test like the other auditors.
Wave 2: rebuild the model and the pipes
- CC5 (LM1, LM2, after D1 and DV4): implement presentationFor and academicTargetFor in packages/pedagogy and route packages/pedagogy/src/adaptive/access-plan.ts, packages/lesson-shell/src/adaptation.ts and services/learning-svc stageplan-builder.ts through them. LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC stop being treated as one bucket; gradable recall checks return for learners whose academic placement supports them, whatever their communication mode. Keep the legacy column readable for old rows only.
- CC6 (CT2, CT3, after D4): tutor-runtime applies LevelVariant v2 (type, choices, assets, scoring) instead of spreading the STANDARD activity. Extend validate-floor.ts with checks in measure mode: a NON_VERBAL or PRE_SYMBOLIC variant may not contain the STANDARD prompt (normalised), must meet the level's reading load and choice count and label length, must declare authoredBy, and template variants never count toward a level claim; PRE_SYMBOLIC claims on decoding, encoding and writing skills need observational scoring and an evidenceClaim. Write docs/release/special-needs-fix/level-claim-register.json with per-pack before counts and record the totals in COORDINATION.md. Codex rewrites content against this; you switch the floor to enforcing in CC11.
- CC7 (LM4, GE1 inputs, after CC5): learning-svc sends support_context (the Phase 0 wire shape) to ai-svc on the Lesson Shell, Studio and reserve paths, built from the profile, beside the existing access_plan. Cover it in the generation request tests and in the grounding cache key so a change in low_stimulation or reading_load does not serve a stale script.
- CC8 (TM2, after DV6): lesson and Studio results carry skill links, the IEP goal and objective links DV6 exposes, and TrialRecord fields (prompt level, setting, source). Fix mastery-signal-emitter so evidence with goal links reaches iep-svc. Observational and prompt-level evidence is labelled as such and never counted as accuracy.
- CC9 (all waves): make every migration, event, flag and Helm value teammates request. Flags for new learner-facing content default off in staging and production. Set the AAC symbol base URL per D2 through the existing secret or config mechanism (no value invented in git). Register each new DB suite in CI the way earlier suites were registered (search .github/workflows for lesson-shell-prepare-recovery).
Wave 3: build what is missing, then enforce
- CC10 (PS1, PS2, after D3, CX6 and DV8): an early-learning lesson path in learning-svc. When the profile's earlyLearning stage is set, plan from Codex's early learning graph and its authored activities, never from enrolled-grade content. Persist TrialRecords, compute progress from observational and prompt-level evidence against the IEP plan's criterion, and post it to iep-svc through CC8. Progress can move a learner to the next stage through the normal parent-approved proposal path.
- CC11: switch the CC4 auditor and the CC6 floor checks to enforcing once their counts are zero or honestly unclaimed. If they cannot reach zero this round, leave them in measure mode, say so in the PR, and do not add an allowlist (the gate has none). Run every acceptance persona; open the wave PRs.

TESTS YOU MUST ADD
Real Postgres, following services/learning-svc/tests/lesson-shell-prepare-recovery.integration.test.ts, model clients mocked:
  (a) a learner whose only change is eye_gaze or switch access gets the same subjects, tutors, academic target and choice load as before the change (CC5)
  (b) a NON_VERBAL learner is never served a template variant or a Yes/No recast; an unadaptable activity yields an honest unavailable reason (CC1, CC6)
  (c) support_context reaches the ai-svc request and changes the cache key (CC7)
  (d) a lesson with goal links produces an iep-svc observation, and an observational trial never counts as accuracy (CC8)
  (e) an early-learning learner's lesson comes from the early learning graph and their trials move IEP progress (CC10)
  (f) every acceptance persona, step by step, for the steps each wave reaches
None of these may be skipped for lack of a database in CI. If a suite skips, it has failed.

PHASE 2: INTEGRATE
When a teammate's handoff entry says a wave is ready: fetch its branch (fix/special-needs-codex, fix/special-needs-devin or fix/special-needs-ag), review the diff against the ownership table, the contracts and the guardrails, run its tests, and merge with --no-ff into ccr-ecadec0d-o88v9d, in the order Codex, Devin, Antigravity. Write review findings in the handoff log rather than editing their files; fix a trivial conflict yourself and note it.

VERIFICATION (run all and report pass counts; a skipped DB suite is not a pass)
  pnpm --filter @aivo/aivo-intelligence-contracts test && pnpm --filter @aivo/aivo-intelligence-contracts run schemas:check
  pnpm --filter @aivo/accessibility-contract test
  pnpm --filter @aivo/pedagogy test && pnpm --filter @aivo/lesson-shell test
  pnpm --filter @aivo/level-transforms test && pnpm --filter @aivo/tutor-runtime test && pnpm --filter @aivo/content-pack test
  DATABASE_URL=<local pg16> AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/learning-svc exec tsx --test <your new test files> tests/lesson-shell-prepare-recovery.integration.test.ts
  pnpm --filter @aivo/learning-svc run typecheck
  pnpm --filter @aivo/db run build && pnpm --filter @aivo/db run db:check:down && pnpm --filter @aivo/db run db:verify:reversibility
  pnpm run audit:public-claims && pnpm run audit:doc-hygiene:selftest && pnpm run learner:safety && pnpm run adaptive:no-bypass && pnpm run feature-flag:audit
  node scripts/audit-support-profile-invariants.mjs --self-test
  pnpm run env:check:staging && pnpm run env:check:production
  pnpm release:gate (at the end of each wave; report the auditor count and any finding)
After each merge also run the teammate's own verification list.

PHASE 3: PRs
Open one PR to main per wave from ccr-ecadec0d-o88v9d. Mirror the repo's PR template if there is one. Each PR links the audit, lists the task IDs and findings it closes, the decisions it relies on, the persona steps it proves, the level-claim register delta, and every content set still waiting for specialist sign-off. Do not merge a wave that depends on a pending decision.

GUARDRAILS (non-negotiable)
- Access method, communication mode, sensory need and diagnosis never lower academic content, remove a subject or tutor, cap choices, or slow mastery priors.
- No scoring in which a constant answer is correct. No mastery from self-report. Observational and prompt-level evidence is labelled and never shown as accuracy.
- NON_VERBAL and PRE_SYMBOLIC learners are never served the grade-level prompt with a prefix. If no accessible version exists, the adult is told so honestly.
- Learners aged 8 and over never get preschool characters or framing unless their family chooses it.
- No diagnosis, disability label, grade band or IEP text reaches a learner screen, another family, or a model prompt beyond what support_context allows.
- No AI surface infers the function of a behavior, suggests restraint, seclusion or aversives, diagnoses, or decides eligibility or placement. No emotion or attention detection from camera or microphone.
- Learning brains change only through parent-governed proposals; IEP- and 504-mandated accommodations follow D8.
- Content for these learners stays behind flags until a named specialist signs (D5). Never write or imply that a specialist reviewed something they did not.
- Do not flip production flags, lower gates or thresholds, add allowlists, or mark skipped tests as passed. Do not touch staging or production data or edit rows by hand. No secrets in code, logs or COORDINATION.md. Do not edit teammates' files.

FINAL REPORT TO THE USER
For each task ID: what changed (file:line), the test that proves it and its pass counts; the persona steps that now pass; the level-claim register before and after; content and vocabularies awaiting specialist sign-off; each PR link; anything skipped or blocked and why; decisions still pending.
```

---

## Prompt B: Codex (Python services, content pipeline, early-learning curriculum, evaluation)

```text
You are a teammate on a four-agent team making AIVO actually serve children with special needs, in the aivo_learning monorepo. Claude Code is the lead and integrator. You own the learning brain (brain-svc), lesson and baseline generation (ai-svc), curriculum-svc, mastery-svc, the content-pack seeds and the scripts that generate them, the skill graphs, the item bank, and the evaluation suites under ml/ and services/learning-svc/evals/. The user relays messages; the shared channel is docs/release/special-needs-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-ecadec0d-o88v9d
  git worktree add ../aivo-codex -b fix/special-needs-codex origin/ccr-ecadec0d-o88v9d
Work in ../aivo-codex. Read docs/release/2026-12-05-special-needs-redteam-audit.md (sections 2, 3, 4, 5 and 10 closely), the prompts file's owner decisions, task map and acceptance personas, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: services/ai-svc/**, services/brain-svc/**, services/curriculum-svc/**, services/mastery-svc/**, ml/**, services/learning-svc/evals/**, scripts/curriculum/**, packages/content-pack/src/seeds/**, packages/content-pack/data/**, packages/skill-graphs/**, packages/item-bank/**, and your own rows plus the handoff log in COORDINATION.md. packages/content-pack/src/types.ts and validate-floor.ts belong to the lead. Anything else, including migrations, goes in the handoff log as a request to the lead.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1: stop the harm
- CX1 (LM1, LM2, LM5, after D1 and D12): in services/brain-svc/src/brain_svc/services/clone_pipeline.py stop building brains from per-level templates that remove subjects and tutors. Every learner gets every subject domain and every tutor their plan entitles. Eye gaze, switch access, sign language, AAC and partner-assisted access produce accommodations and profile axes only; sign language must never add simplified_language or text_to_speech. Keep _level_from_parent_signals only to populate the legacy column, and keep it identical to the TypeScript table Devin changes (tests/test_clone_pipeline.py). In adaptation_profile.py stop deriving simplified copy, fewer choices and slow pacing from the level; read presentation from the support profile. Delete the level-based knowledge-tracing priors in master_brain.py. For D12, write a job that, for each brain built from the NON_VERBAL, LOW_VERBAL, PRE_SYMBOLIC or SUPPORTED template, creates a brain amendment proposal restoring the missing domains and tutors for the parent to approve; run it against staging fixtures only and report the count.
- CX2 (PS1, LM2): in services/ai-svc/src/ai_svc/prompts/tutor_personas.py, PRE_SYMBOLIC no longer turns the tutor into parent coaching only: generate learner-facing early-learning activities plus a short adult facilitation guide. NON_VERBAL uses partner-assisted mode only when the access profile says partner_assisted. In scaffold_enforcer.py take stem length and option count from the access plan's reading and choice load, not from the communication level. Tests for a non-speaking learner with grade-level reading (normal stems, AAC or typed responses) and a pre-symbolic learner (learner-facing activity plus adult guide).
Wave 2: rebuild the pipes and the content pipeline
- CX3 (GE1, CS3, CS5, after CC7): consume support_context in prompt_builder.py. Add to quality_gate.py: a literal-language check (idioms, sarcasm, figurative phrases and rhetorical questions fail unless the lesson objective teaches them); a sensory-safety check for every low_stimulation or photosensitive learner (no flashing, strobe or rapid-flicker descriptions, no sudden-sound cues, celebration capped); an age-register check so a learner 8 or older at an early level gets age-respectful framing. Tests with failing and passing examples for each, including an injection attempt inside teacher material.
- CX4 (CT1, CT3, after CC6 and D4): rewrite the generators in scripts/curriculum/ (k12-9-wave4-lesson-packs.mjs buildCues and the wave 1-3 equivalents) to emit LevelVariant v2. NON_VERBAL variants get their own short choices (at most four, short labels), symbol or photo asset references, and no copied STANDARD prompt. PRE_SYMBOLIC variants are early-learning substitutes for the same skill (object or photo choice, cause and effect, participation with observational scoring), or the level is left unclaimed with a reason. Mark anything you do not rewrite authoredBy "template". Reconcile ELA grades 1-9 and writing grades 1-8, which claim PRE_SYMBOLIC on decoding and writing, with the four hand-authored packs that honestly leave those skills unclaimed. Work in this order: math, ELA, life skills, SEL, speech, then the rest. Regenerate, run pnpm --filter @aivo/content-pack test, and update the level-claim register with after counts per pack. Add each rewritten set to the "Specialist sign-off" table (D5); its learner flag stays off.
- CX5 (LM5, TM3, after DV4 and DV7): in brain-svc recommendation_generator.py propose support-profile changes per axis and per subject instead of a single functioning_level_change; propose a short re-check after an absence of more than 21 school days or a summer break; read IEP and 504 accommodations from the canonical plan tables, not the legacy table. In mastery-svc accept observational and prompt-level evidence as its own evidence kind that never updates accuracy-based mastery directly.
Wave 3: build what is missing
- CX6 (PS2, PS3, PS4, after D3): add the early learning and communication graph to packages/skill-graphs and author its activity sets in content-pack seeds for three age registers (3-7, 8-13, 14-21), age-respectful at each. Cover cause and effect with switches, contingency awareness, joint attention, choice-making that moves from objects to photos to symbols and from two to four choices, functional communication requests (more, stop, help, break, all done, hurt, bathroom), and daily routines. Every sequence states its errorless teaching method and its prompt-fading plan, and scores with TrialRecord prompt levels. No preschool characters in the 8-13 and 14-21 sets.
- CX7 (CT5): author the missing tracks to the publish floor, each behind a flag: structured literacy intervention for grades 3-12 (phonemic awareness, decoding, encoding and fluency, taught explicitly and cumulatively, age-respectful); number-sense intervention for grades 3-12 (subitizing, magnitude, number lines, concrete then representational then abstract); an AAC communication curriculum for grades 3-12 (core vocabulary, aided language modelling, commenting, asking, repairing); a social-skills domain under Harmony (conversation, perspective taking, flexible thinking, self-advocacy); and an 18-21 transition band (work, community, money, health, self-determination). Add each set to the sign-off table.
- CX8 (GE2, after CX3): add evaluation probes per functioning level and per condition: NON_VERBAL and PRE_SYMBOLIC generation, AAC-compatible responses, literal language, sensory safety, age register for an older early learner, dyslexia read-aloud structure, ADHD chunking. Put them in a new unsigned suite version beside the existing ones. Raise the homework held-out set's NON_VERBAL and PRE_SYMBOLIC cases to at least 100 each and give the ALI suite items for the categories it names. Do not sign suites, change thresholds, change model bindings or the serving ceiling; the owner signs.

TESTS AND VERIFICATION (report pass counts)
  (cd services/brain-svc && python -m pytest -q <touched and new tests>)
  (cd services/ai-svc && python -m pytest -q <touched and new tests>)
  (cd services/curriculum-svc && python -m pytest -q <touched and new tests>)
  (cd services/mastery-svc && python -m pytest -q <touched and new tests>)
  (cd ml && python -m pytest -q <touched and new tests>)
  pnpm --filter @aivo/content-pack test && pnpm --filter @aivo/skill-graphs test && pnpm --filter @aivo/item-bank test
  pnpm --filter @aivo/learning-svc run lesson:eval:test
  pnpm run audit:model-program-truth:test
Use the realdb brain-svc suites where your change touches SQL; .github/workflows/ci.yml shows how CI runs them.

HANDOFF
Push fix/special-needs-codex at the end of each wave. Append a handoff entry: commits, commands with pass counts, the level-claim register delta, contract fields you rely on, sign-off rows you added, migrations you need from the lead, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- No access method, communication mode, sensory need or diagnosis may remove a subject or tutor, simplify academic content, or lower a mastery prior.
- Never copy the STANDARD prompt into a NON_VERBAL or PRE_SYMBOLIC variant; if you cannot write a real one, leave the level unclaimed with a reason.
- Learners 8 and over never get preschool framing. Content for these learners stays flagged off until a named specialist signs; never claim a review that did not happen.
- No diagnosis or learner free text reaches a prompt. Teacher material is always quoted as data.
- Do not lower eval thresholds, remove probes or sign suites. Do not edit files outside your ownership. No secrets. Do not touch staging or production data.
```

---

## Prompt C: Devin (assessment, IEP, family, tutor and recommendation services)

```text
You are a teammate on a four-agent team making AIVO actually serve children with special needs, in the aivo_learning monorepo. Claude Code is the lead and integrator. You own the services that take in what adults know about a child (assessment-svc intake and baseline), the IEP and 504 system (iep-svc), family and care-team services (family-svc, including AAC boards and adult alerts), the tutor service, recommendations, identity, comms and reports. The user relays messages; the shared channel is docs/release/special-needs-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-ecadec0d-o88v9d
  git worktree add ../aivo-devin -b fix/special-needs-devin origin/ccr-ecadec0d-o88v9d
Work in ../aivo-devin. Read docs/release/2026-12-05-special-needs-redteam-audit.md (sections 2, 3, 6, 8 and 9 closely), the prompts file's owner decisions, task map and acceptance personas, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: services/assessment-svc/**, services/family-svc/**, services/iep-svc/**, services/tutor-svc/**, services/recommendation-svc/**, services/identity-svc/**, services/comms-svc/**, services/reports-svc/**, packages/iep-contracts/**, packages/prelearner/**, packages/aac-bridge/**, packages/executive-function/**, packages/adaptive-baseline/**, packages/role-tasks/**, and your own rows plus the handoff log in COORDINATION.md. Migrations, events, flags and any other path: request them from the lead in the handoff log.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1: stop the harm
- DV1 (RS1, after D7): route the learner adult-notify path (services/family-svc/src/routes/learner-notify.ts) and tutor-chat distress alerts by the AdultAlert contract. In a school session, notify the supervising teacher on the roster and the canonical IEP case manager, and the parent; at home, the parent and any co-learning adult. A school-enrolled learner never gets no_adult_to_notify; fall back to the school's designated contact. Accept the reasons break, too_hard, too_loud, i_feel_bad and quiet at lower urgency than get_my_adult. Read counselors and case managers from the canonical IEP tables, not the legacy ones (apps/web's safety authority will call your route; tell Antigravity the response shape). Return deliveredTo so the learner can see who was told. Send teacher notifications through comms-svc's existing paths and publish learner.adult_alert.raised.
- DV2 (TM1): define one closed decision-rule vocabulary in packages/iep-contracts that matches services/iep-svc/src/domain/progress/compute.ts (consecutive_vs_aimline, trend_vs_aimline, mastery_criterion, gas_scale) and make the schema reject any other name. Write a migration request to the lead that maps stored legacy names (three_consecutive_below_aimline and three_consecutive_above_aimline to consecutive_vs_aimline with the right direction, four_point_trend to trend_vs_aimline, custom to a plan the team must complete) and test the mapping. Antigravity updates the form (AG8).
- DV3 (AT1, after D2 and D13): in packages/aac-bridge and services/family-svc/src/lib/aac-board.ts stop storing English labels under another locale; a locale without a reviewed set returns the English board labelled as English and tells the parent. Add Spanish core vocabulary (labels marked pending bilingual SLP review in the sign-off table) and a repair job, requested as a migration from the lead, for rows already stored in the wrong language. Add fixed safety words to every board (hurt, bathroom, sick, scared, break, too loud, all done) and an optional larger core grid. Use one colour convention and document it. Resolve symbol URLs from the configured set (D2); never point at a path that does not exist. Serve the learner's own vocabulary to lessons through a route Antigravity can call.
Wave 2: rebuild the model and the pipes
- DV4 (LM1, LM3, LM4, LM6, after D1): in services/assessment-svc produce a LearnerSupportProfile (contract in COORDINATION.md) from the intake, baseline and care-team evidence, and publish learner.support_profile.updated. Eye gaze, switch, head pointer and partner-assisted answers set access only; non-verbal, AAC, sign and typing answers set communication only; neither sets academic placement. Change legacy-functioning-level.ts so the legacy column is a presentation hint only, matching Codex's Python copy. Wire the crosswalk items that have consumer null in packages/prelearner/src/crosswalk.ts (AAC system, grid size, scan and dwell, partner protocol, SLP, OT, PT and BCBA answers) into the evidence ledger and the profile; keep the IEP communication system as a full object, not a boolean; fix the sensory item stored under the wrong key. Expand the intake's reported categories to the IDEA categories plus developmental delay, anxiety, epilepsy or photosensitivity and gifted or twice-exceptional, as context only. Adult-reported and observed session length beat the fixed 15-minute baseline value (adaptive-profile-writer.ts, profile-synthesizer.ts).
- DV5 (LM2, RS3, CS4, after DV4): in services/tutor-svc derive response methods from the profile (services/tutor-svc/src/agent/adaptive-state.ts): typing for any learner who types, AAC at every level including STANDARD, speech never required. Remove negotiateFunctioningLevel's downgrade to a more-supported level when a tutor lacks the learner's level; return an honest unavailable reason instead. Add regulation signals beyond the miss streak: idle without input, rapid guessing, and the learner's own too_hard or too_loud press, each producing an adaptive action (break offer, easier entry point, quieter presentation) and, where D7 says, an AdultAlert. Expose the executive-function routes (task breakdown, stuck detector) through a contract the web BFF can call and tell Antigravity the shape.
- DV6 (TM2, TM7, after DV2): in iep-svc let a goal and an objective link to skills and standards, add a route to create objectives, accept lesson evidence carrying goal links and TrialRecord fields from learning-svc (the lead's CC8), let parents and caregivers record goal observations tagged with setting "home", with the team choosing whether home data counts toward the status, and evaluate generalization across settings. Tell the lead the evidence payload you accept.
- DV7 (TM3, after D8 and DV6): build one accommodation pipeline. Map canonical IEP and 504 accommodations to typed support tokens through a maintained mapping table (not exact text; "Extended time (1.5x)" must map), recompute on plan activation and amendment, publish iep.plan.accommodations_changed, and deliver them to the learner's profile without a separate brain approval (D8), notifying the parent. Accommodations with no mapping are listed to the case manager, never dropped silently.
- DV8 (PS2, after D3): an observational early-learning baseline in assessment-svc for any age: a short instrument the aide, teacher or parent completes over one to three sessions, producing the profile's earlyLearning stage and initial TrialRecords. A pre-symbolic learner is never placed at the enrolled grade as "not measured". Its integration tests must run with a database in CI; remove the skip-without-database pattern from pre-symbolic-observational-baseline.test.ts and the persona 2 partner-scored tests, and ask the lead to register the suites.
- DV12 (LM5, after DV4): in services/recommendation-svc the functioning_level_change apply path stops writing cognitiveProfile.functioningLevel (apply-persistence.ts) and applies per-axis support-profile proposals instead, per subject where the axis is academic.
Wave 3: build what is missing
- DV9 (TM6, RS2, after D6): data collection in iep-svc: TrialRecord storage with prompt level; task-analysis definitions with step-level data; ABC events; frequency, duration and interval sessions; a structured behavior plan (target behaviors, replacement behaviors, antecedent strategies, reinforcement, crisis plan reference owned by the team); and incident records entered by authorized staff only. Add the D6 rules to the IEP assistant's policy so no AI surface suggests restraint, seclusion or aversives or infers behavior function.
- DV10 (TM4, after D9 and DV7): plan types iep, section_504, mtss_tier2, mtss_tier3 and family_support sharing the DV7 pipeline. MTSS tiers get progress monitoring and decision rules; school staff, not only district admins, can create and read them under existing RBAC. Pass rbac:audit and audit-trail:audit.
- DV11 (TM5, TM7, TM8): typed therapist disciplines on provider assignments (speech-language pathologist, occupational therapist, physical therapist, behavior analyst, school psychologist, teacher of the visually impaired, teacher of the deaf and hard of hearing, counselor) with discipline data templates; therapy goals that point at an IEP goal through alignedIepGoalId feed that goal; a daily home-school communication sheet for non-speaking learners; a learner-facing, age-appropriate read of the learner's own transition plan; and a self-determination check-in for learners 14 and over.

TESTS AND VERIFICATION (report pass counts)
  pnpm --filter @aivo/assessment-svc test
  pnpm --filter @aivo/iep-svc test
  pnpm --filter @aivo/family-svc test
  pnpm --filter @aivo/tutor-svc test
  pnpm --filter @aivo/recommendation-svc test
  pnpm --filter @aivo/identity-svc test
  pnpm --filter @aivo/iep-contracts test && pnpm --filter @aivo/iep-contracts run schemas:check
  pnpm --filter @aivo/prelearner test && pnpm --filter @aivo/aac-bridge test && pnpm --filter @aivo/adaptive-baseline test
  pnpm run rbac:audit && pnpm run learner:safety
Use real-Postgres tests where the change touches SQL, following each service's existing integration tests. A suite that skips for lack of a database has not passed.

HANDOFF
Push fix/special-needs-devin at the end of each wave. Append a handoff entry: commits, commands with pass counts, contract fields used, routes and response shapes Antigravity needs, migrations or events you need from the lead, sign-off rows you added, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- Access, communication, sensory and diagnosis answers never set academic placement or remove subjects or tutors.
- A child's call for help always reaches an adult who can act now; never answer "no adult" for an enrolled learner.
- No AI surface infers behavior function, suggests restraint, seclusion or aversives, diagnoses, or decides eligibility or placement.
- Diagnoses and disability categories stay context; they never reach a learner screen, another family or a model prompt.
- Non-English vocabularies stay flagged off until the bilingual SLP signs. Do not edit files outside your ownership. No secrets. Do not touch staging or production data.
```

---

## Prompt D: Antigravity (web and mobile)

```text
You are a teammate on a four-agent team making AIVO actually serve children with special needs, in the aivo_learning monorepo. Claude Code is the lead and integrator. You own everything a child or adult sees and touches: the web app (including its server-side services under apps/web/src/server), the mobile app, and the stage, learner-ui and studio packages. The user relays messages; the shared channel is docs/release/special-needs-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-ecadec0d-o88v9d
  git worktree add ../aivo-ag -b fix/special-needs-ag origin/ccr-ecadec0d-o88v9d
Work in ../aivo-ag. Read docs/release/2026-12-05-special-needs-redteam-audit.md (sections 2, 4, 6, 7, 8 and 9 closely), the prompts file's owner decisions, task map and acceptance personas, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: apps/web/** (including apps/web/src/server/**), apps/mobile/**, packages/stage-ui/**, packages/stage-runtime/**, packages/learner-ui/**, packages/studio-slices/**, packages/nav-registry/**, the web and mobile message files, e2e/tests/special-needs/**, and your own rows plus the handoff log in COORDINATION.md. Backend changes: request them from the owner named in the ownership table, through the handoff log.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1: stop the harm
- AG1 (CS2, after D10): in apps/web/src/server/services/special-needs/service.ts remove the +4% reading mastery write and the MASTERY_UPDATED publish on a self-reported "Got it", the hard-coded /sh/ "ship" lesson and the seeded "Book report, due Friday" plan. Ask the lead for a migration that removes ef_plans rows created from that default. In wave 2, route each tab to the real lesson path or remove the page (D10).
- AG2 (CS1, after CC2): make the dyslexia font real. Ship the face the code names (Atkinson Hyperlegible, SIL Open Font Licence; include the licence file) in apps/web/src/app/fonts and resolve the dyslexia sentinel to it. Apply var(--learner-font-family), letter spacing and line height in every learner content surface: lesson shell steps, stage, Studio, homework and Calm. Make the web store (apps/web/src/server/services/lesson-shell/store.ts) read dyslexiaFriendlyFont and match learning-svc's tokens. On mobile, read the shared contract preference instead of the local toggle and load the face. Visual tests on web and mobile.
- AG3 (HC1, after D11): remove the "Tobii + built-in dwell" claim from apps/web/src/server/db/seed.ts and the unbacked NVDA and VoiceOver "pass" statuses from apps/web/src/server/services/trust/accessibility.ts; show what is true, with dates, or nothing. Run pnpm run check:no-coming-soon.
- AG4 (RS1, after DV1): "Get my adult" shows the learner who was told (from deliveredTo) in plain words. The Calm board's "quiet", "a break" and "I feel bad" buttons send their AdultAlert reasons. Add "too hard" and "too loud" to the lesson's support tray, sending through the same route. Update apps/web/src/server/services/safety/authority.ts to use Devin's routing. Mobile parity.
Wave 2: make every support reach the child
- AG5 (AT2, AT3, after DV3): in AdaptiveBaselineRunner.tsx send switch input as switch, not keyboard, and use the learner's AAC board for AAC responses. Replace the Studio's "Words or AAC" textarea (packages/studio-slices/src/core/servedPresentation.ts) with the learner's symbol board from Devin's route, with a keyboard fallback for learners who type. Implement eye-gaze dwell selection and head-pointer input through the existing aac-bridge controllers with dwell time from the profile, in lessons, Today, navigation and Calm; extend one- and two-switch scanning to Today, navigation and Calm. Mobile parity through the OS switch and pointer services.
- AG6 (CS3, CS7, after CC2): a low-stimulation lesson mode end to end: when the render profile says lowStimulation, remove confetti, animation, sound effects and dense backgrounds everywhere in the lesson, Studio and Today, not only in Calm. Wire packages/stage-runtime/src/derive-sensory-adaptations.ts to a real consumer. Calm's "Dim everything" dims the whole app until undone. Honour hapticsEnabled (no hard-coded false) and extraHints, or remove a setting you cannot honour from both settings screens. Photosensitive learners never see flashing or rapid motion.
- AG7 (CS4, CS5, after DV5): attention and structure supports in lessons, web and mobile: a per-step visual timer the learner can hide; a session-length setting the adult sets; movement breaks beside the breathing break; a gentle check-in after idle time; a client for Devin's executive-function routes (task breakdown and stuck help); a first-then board; an in-lesson visual schedule; a transition warning before a change of activity or a break; and a renderer for Harmony's social narratives. Every one respects reduced motion and low stimulation.
- AG8 (TM1, TM2, TM3, TM4 screens, after DV2, DV6 and DV7): GoalMeasurementPlanBuilder.tsx offers exactly the iep-contracts decision-rule vocabulary; goal creation can link skills and standards; staff can create objectives; staff can edit accommodations, services, placement and transition where the routes exist; plan type (IEP, 504, MTSS tier) is selectable where D9 allows; an unmapped accommodation is shown to the case manager.
Wave 3: build what is missing
- AG9 (PS1, after CC10): replace PreSymbolicLesson.tsx's repeating emoji tile with an early-learning lesson renderer: cause-and-effect with a switch, choice-making with photos or objects at two to four choices, large single targets, quiet presentation, and an adult panel for recording each trial's prompt level and response, usable one-handed on a tablet. Age-respectful visuals for learners 8 and over.
- AG10 (TM6, TM7, TM8, RS2 screens, after DV9 and DV11): data collection screens usable at a table or in a hallway on a phone: trial and prompt level, task-analysis steps, ABC event, frequency and duration with a timer; the daily home-school communication sheet; home observation entry for parents and caregivers; the learner's own transition plan view; therapist discipline templates.
- AG11 (AT5, AT6): live captions for the tutor's spoken text in the lesson shell (not only in the flag-gated stage frame); wire PlaybackNonAudioTwin so every audio-only element has a visual twin; visual alerts for audio cues; no step that depends on hearing. A screen-reader-first lesson journey: every step, choice and diagram announced, focus order correct, live regions for feedback, magnification to 200% with reflow. Run axe on every lesson step type and commit a manual NVDA and VoiceOver test script with dated results.
- AG12: Playwright journeys under e2e/tests/special-needs/ and Maestro flows in apps/mobile/.maestro for the nine acceptance personas, in the e2e suite's existing style, plus axe results and screenshots at 375 px.

TESTS AND VERIFICATION (report pass counts)
  pnpm --filter @aivo/web exec vitest run <touched and new tests>
  NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit
  pnpm --filter aivo-mobile test && pnpm --filter aivo-mobile run typecheck
  pnpm --filter @aivo/stage-runtime test && pnpm --filter @aivo/learner-ui test
  node apps/web/scripts/extract-bff-calls.mjs --check
  pnpm run check:mobile-web-parity && pnpm run mobile:parity:strict
  pnpm run check:no-coming-soon && pnpm run no-not-wired-exports && pnpm run journeys:inventory
  pnpm run i18n:all (or the i18n checks that cover the message files you changed)

HANDOFF
Push fix/special-needs-ag at the end of each wave. Append a handoff entry: commits, commands with pass counts, backend fields you depend on, screenshots and axe results for changed learner screens, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- Render server-provided descriptors verbatim; never infer a level, a diagnosis or a cause on the client.
- No diagnosis, disability label or grade band reaches a learner screen. No other child's data on any adult screen.
- Every learner control works by touch, keyboard, switch, eye-gaze dwell and screen reader. Nothing is timed against the learner. Reduced motion and low stimulation are honoured everywhere.
- A setting shown to a learner or adult must do what it says, or be removed.
- No "coming soon" placeholders, and no claim of assistive-technology support without dated evidence.
- Do not edit files outside your ownership. No secrets.
```
