# Tutor / Lesson Subsystem Inventory

Repo: `/home/user/AIVO-LEARNING-ENTERPRISE-READY` (pnpm/turbo monorepo). All paths below are repo-relative unless noted.

---

## 1. Tutor identity — who owns what

Three layers, alignment enforced by tests:

| Layer | File | Exports | Owns |
|---|---|---|---|
| Canonical identity + billing | `packages/billing-entitlements/src/tutors.ts` | `TutorKey`, `TutorSku`, `TUTOR_CATALOG`, `TUTOR_KEY_TO_SKU`, `TUTOR_SKU_TO_KEY`, `ALL_TUTOR_KEYS`, `ALL_TUTOR_SKUS`, `isTutorKey` | slugs, SKUs, displayName, primaryDomain — "Do NOT maintain a second tutor list anywhere" |
| Brand/presentation | `packages/brand/src/tutors.ts` (re-exported from `@aivo/brand`) | `TUTORS`, `ALL_TIERS`, `getTutorsForTier`, `AgeTier` (`EARLY`/`MIDDLE`/`HIGH`) | icon emoji, color, avatar PNG `/images/tutors/<slug>.png` + `avatarReduced` SVG `/images/tutors/<slug>-reduced.svg`, tier availability; theme derivation in `packages/brand/src/tutor-themes.ts` (`tutorThemeCSSVars("nova")`) |
| Pedagogy + shell skin | `packages/lesson-shell/src/registry.ts` | see §2 | shell archetype, colors/tints, promises, allowed activity types, scoring mode, homework routing |

The 14 canonical `TutorKey`s (catalog order): `nova, sage, spark, chrono, pixel, echo, harmony, atlas, cadence, vigor, lingua, forge, compass, muse`.

SKUs (legacy add-ons, retained for Stripe/`tutor_subscriptions`): `ADDON_TUTOR_MATH` (nova), `ADDON_TUTOR_ELA` (sage), `ADDON_TUTOR_SCIENCE` (spark), `ADDON_TUTOR_HISTORY` (chrono), `ADDON_TUTOR_CODING` (pixel), `ADDON_TUTOR_SPEECH` (echo), `ADDON_TUTOR_SEL` (harmony), `ADDON_TUTOR_SOCIAL_STUDIES` (atlas), `ADDON_TUTOR_ARTS` (cadence), `ADDON_TUTOR_PE_HEALTH` (vigor), `ADDON_TUTOR_LANGUAGES` (lingua), `ADDON_TUTOR_STEM_DESIGN` (forge), `ADDON_TUTOR_LIFE_SKILLS` (compass), `ADDON_TUTOR_CREATIVE_WRITING` (muse).

---

## 2. `packages/lesson-shell` — the Adaptive Lesson Shell contract + engine

Package name `@aivo/lesson-shell`. Barrel `src/index.ts` re-exports everything plus explainer types from `@aivo/lesson-media` (`LessonExplainerDescriptor`, `EXPLAINER_EVENT_TYPES`, `EXPLAINER_SCHEMA_VERSION`).

### 2.1 `src/registry.ts` — the tutor shell registry

- `ShellArchetype` union: `math_workspace | reading_room | discovery_lab | time_machine | code_studio | voice_room | calm_corner | explorer_deck | music_studio | movement_mat | language_cafe | maker_bench | planning_desk | art_studio | homework_desk`.
- `TutorShellDefinition extends TutorShellIdentity` adds: `purpose`, `archetype`, `allowedActivityTypes: StepKind[]`, `defaultLessonStages: LessonStage[]`, `brainUse`, `scoringMode: "graded" | "gentle" | "unscored_reflective"`.
- `TUTOR_SHELLS: Record<TutorKey, TutorShellDefinition>` — full table:

| slug | name | emoji | subject | color / tint / border | shellName (archetype) | scoringMode | promise |
|---|---|---|---|---|---|---|---|
| nova | Nova | 🔢 | Math | `#7C3AED` / `#F5F3FF` / `#DDD6FE` | Math workspace (`math_workspace`) | graded | "We take math one small step at a time." |
| sage | Sage | 📚 | Reading & Writing | `#10B981` / `#ECFDF5` / `#A7F3D0` | Reading room (`reading_room`) | graded | "Every word you learn is yours to keep." |
| spark | Spark | 🔬 | Science | `#F59E0B` / `#FFFBEB` / `#FDE68A` | Discovery lab (`discovery_lab`) | graded | "Wonder first. Then we find out why." |
| chrono | Chrono | 🏛️ | Social Studies | `#6366F1` / `#EEF2FF` / `#C7D2FE` | Time machine (`time_machine`) | graded | "Stories from the past, told your way." |
| pixel | Pixel | 💻 | Coding | `#06B6D4` / `#ECFEFF` / `#A5F3FC` | Code studio (`code_studio`) | graded | "You give the orders. The computer listens." |
| echo | Echo | 🗣️ | Speech | `#EC4899` / `#FDF2F8` / `#FBCFE8` | Voice room (`voice_room`) | gentle | "Your voice, at your speed. No rush." |
| harmony | Harmony | 💜 | Feelings & SEL | `#8B5CF6` / `#F5F3FF` / `#DDD6FE` | Calm corner (`calm_corner`) | gentle, `meterLabel: "feeling"` | "All feelings are welcome here." |
| atlas | Atlas | 🌍 | Geography | `#14B8A6` / `#F0FDFA` / `#99F6E4` | Explorer deck (`explorer_deck`) | graded | "The whole world, one map at a time." |
| cadence | Cadence | 🎵 | Music | `#D946EF` / `#FDF4FF` / `#F5D0FE` | Music studio (`music_studio`) | graded | "If you can clap, you can make music." |
| vigor | Vigor | 🏃 | Physical Education | `#22C55E` / `#F0FDF4` / `#BBF7D0` | Movement mat (`movement_mat`) | gentle | "Strong body, happy brain. Let's move!" |
| lingua | Lingua | 🌐 | World Languages | `#0EA5E9` / `#F0F9FF` / `#BAE6FD` | Language café (`language_cafe`) | graded | "New words open new doors. ¡Vamos!" |
| forge | Forge | ⚙️ | Engineering | `#EF4444` / `#FEF2F2` / `#FECACA` | Maker bench (`maker_bench`) | gentle | "Build it. Test it. Make it better." |
| compass | Compass | 🧭 | Executive Function & Life Skills | `#F97316` / `#FFF7ED` / `#FED7AA` | Planning desk (`planning_desk`) | graded | "Big things are just small steps in a row." |
| muse | Muse | 🎨 | Art | `#A855F7` / `#FAF5FF` / `#E9D5FF` | Art studio (`art_studio`) | unscored_reflective | "There's no wrong way to make art." |

All 14 share `defaultLessonStages = SIX_STAGES` and `allowedActivityTypes = CORE_ACTIVITIES` (`welcome, checkin, teach, guided, mcq, speak, order, reflect, exit`).

- `HOMEWORK_SHELL` — **homework is a MODE, not a 15th tutor**: slug `"homework"`, name "Homework help", 🎒, subject "Any subject", color `#0D9488` / tint `#F0FDFA` / border `#99F6E4`, archetype `homework_desk`, `meterLabel: "homework"`, allowedActivityTypes `["intake","teach","guided","mcq","speak","order","reflect","exit"]` (intake-first, no welcome).
- Functions: `getTutorShell(slug)` (accepts `"homework"`), `listTutorShells()`.
- Homework routing (deterministic v1):
  - `HOMEWORK_SUBJECT_TO_TUTOR: Record<string, TutorKey>` — chips: `math→nova, reading/ela/writing→sage, science→spark, history/"social studies"→chrono, geography→atlas, coding→pixel, music→cadence, languages/spanish→lingua, art→muse, other→compass`.
  - `HOMEWORK_KEYWORDS` regex table (fraction/math…→nova, read/book…→sage, science/plant…→spark, history/war…→chrono, map/country…→atlas, code/python…→pixel, music/rhythm…→cadence, spanish/french…→lingua).
  - `detectHomeworkTutor({subject?, text?}) → { tutorSlug, detectedSubject, confidence: "chip"|"keyword"|"fallback" }`; unknown → **compass** fallback.

### 2.2 `src/types.ts` — the lesson script contract

- **Six-stage roadmap**: `LESSON_STAGES = ["ready","learn","guided","practice","show","reflect"]`, type `LessonStage`.
- `STEP_KINDS` (16): `welcome, checkin, teach, guided, mcq, speak, order, reflect, exit, intake` + Learner Stage kinds `manipulate` (SceneSpec drag/tap), `ink` (handwriting canvas), `move` (learner-paced movement counter), `pads` (rhythm echo).
- Zod schemas: `choiceSchema`, `orderItemSchema`, `visualSchema` (discriminated union `bars | sentence | scene`), `stepSchema`, `lessonSchema` (superRefine: must open with `welcome`/`intake`, must include a `reflect`-stage step and ≥1 scored step; mcq/guided need a correct choice; order needs items+answer unless scene-backed).
- `Step` notable fields: `hints: string[]` (max 3; wrong #1 auto-reveals `hints[0]`), `anotherWay`, `brainWhy`, `difficultyTier: "support"|"core"|"challenge"`, `simplePrompt`, `chunks`, `reduced` (choice-index subset), `scene` (SceneSpec v1 from `@aivo/content-pack/scene-spec`), `micSeed`, `moves`, `tones`, `subjects` (homework intake chips), `readAloud`, `presentation` (switch_modality morph — never authored, never persisted), `masteryDelta` (0–25), `noHintPenalty`, `isCheck`.
- `isScoredKind(kind)`: `mcq, guided, order, speak, exit, manipulate` (move/pads/ink accepted-not-graded).
- `renderProfileSchema` / `RenderProfile` — the ONLY personalization surface the client gets: booleans `readAloudAuto, chunking, reducedChoices, largeText, visualsFirst, simplifiedCopy, breakReminders, confidenceGoal, voiceSupport, extraWaitTime, reducedMotion, highContrast, switchScan` + optional `lowStimulation` (explicit learner/guardian preference only; absent = not requested) + `supports: string[]` + `brainLine`.
- `DIFFICULTY_BANDS = ["below_grade","approaching_grade","on_grade","above_grade"]`; `TutorAdaptationProfile` (server-side; never sent verbatim to learner).
- Durable session state: `LessonShellState` (version 1, `mode: "lesson"|"homework"`, `stepIndex`, `phase` (`SHELL_PHASES = idle|right|wrong|support`), `attempts`, `hintLevel`, `hintsUsed`, `stars`, `masteryStart/masteryEst`, `breaks`, `paused/pausedAt`, `activeMs/clockAt`, `confidenceStart/End`, `outcomes: StepOutcome[]`, `applied` idempotency ledger stepId→clientEventId, `reteach` ledger).
- API contracts: `PREPARE_STATUSES = ["ready","resume","baseline_required","missing_brain","empty_curriculum","subscription_needed","weekly_limit_reached","tutor_unavailable","learner_inactive"]`; `TutorShellIdentity` (slug/name/emoji/subject/color/tint/border/promise/shell + optional `meterLabel: "mastery"|"feeling"|"homework"` and `shellName`); `PrepareLessonResponse` (lesson, stepIndex, renderProfile, tutor, shellState, usage, resume, stateContext, honest-provenance `contentSource`/`generationMode`/`fallbackReason` (ADR 0014), optional `explainer` (ADR 0017), optional `agentic { available, reason?, sessionRoute?, profileVersion? }` — sessionRoute is tutor-svc agent base path: `POST {route}/open`, `{route}/:id/turn`, `{route}/:id/close`).
- `ANSWER_RESULTS = ["correct","incorrect","support","accepted"]`; `answerRequestSchema` (stepId, response, hintsUsed, clientMs, inputMode `tap|type|voice`, `clientEventId` idempotency key); `AnswerResponse` (result, feedback, revealHint, revealAnotherWay, masteryDelta, starsDelta, masteryEst, stars, advance, nextStepIndex, `replacementSteps: Step[] | null` adaptive continuation, completed, usage).
- `SHELL_EVENT_TYPES` (26): `lesson_started, stage_started, response_submitted, hint_requested, read_aloud_requested, explain_again_requested, another_way_requested, break_started, break_ended, voice_fallback_used, chat_message, answer_correct, answer_incorrect, scaffold_applied, difficulty_adjusted, lesson_completed, lesson_abandoned, lesson_paused, lesson_resumed` + stage stream `stage_drag_start, stage_drop, stage_tap_count, stage_ink_strokes, stage_answer_submit, stage_idle, stage_help_request`.
- `sessionSummarySchema` / `SessionSummary` — one payload, audiences `SUMMARY_AUDIENCES = ["family","teacher","therapist","district"]` (server-side trim via `projectSummaryForAudience` in summary.ts). Includes explainer outcome, `scaffoldsUsed` (keys e.g. `hint`, `solve_together`, `retaught_another_way`), `independent {solo, supported}`, `servedTier: "full"|"checkpoint"|"deterministic"`, `templateId`, `profileVersion`.
- `SelectedLessonContext`, `LessonTemplate { id, tutorSlug, version, skillCode, difficultyBand, lesson }`.

### 2.3 Engine modules (all pure)

- `src/machine.ts` — durable state machine: `RESUME_WINDOW_DAYS = 7`, `initShellState`, `tickClock` (idle gap clamped to 5 min), `isResumable` (7-day window anchored to pausedAt ?? clockAt ?? startedAt), `applyAnswer` (idempotent via `applied` ledger; wrong#1 stays on step, hintLevel≥1; mastery scaled by `masteryScale` so full lesson ≈ +15), `recordHint`, `startBreak`/`endBreak` (paused time never counted, break count-only — durations never reach adults), `pauseForExit` (persist paused → resume offer for 7 days), `resumeShell`, `activeMinutes`.
- `src/score.ts` — **scoring + hint ladder** (server-side):
  - Right first try → full `masteryDelta` + 1 star; right after any hint/miss → ½ credit (`noHintPenalty` forgives exactly one hint); **wrong #1** → reveal `hints[0]`, retry, no advance; **wrong #2** → `support` "solve together": ¼ credit, `anotherWay` opens, advance.
  - Gentle tutors (echo/vigor/harmony/forge speak+move) → always `accepted`, ½ mastery, 1 star, never a wrong state. `unscored_reflective` (muse) accepts everything.
  - Exports: `RawAnswer` (choiceIndex/order/transcript/text/acknowledged/count/saidAloud/sceneResponse), `ScoreInput`, `ScoreOutcome`, `isGradedStep`, `scoreAnswer`, `nextStuckSupport` ("I'm stuck" ladder: `hint → another_way → show_me → encourage`; kinds exactly `"hint"|"another_way"|"show_me"|"encourage"`), constants `ENCOURAGE`, `TRY_AGAIN`, `WITH_SUPPORT`, deterministic `pick()` seeded by stepId. Scene-backed answers checked via `evaluateSceneAnswer` from `@aivo/content-pack/scene-answer`.
- `src/select.ts` — deterministic selector `SELECTOR_MODEL = {name:"lesson-selector", version:"1"}`; `selectLesson` (homework mode → `HOMEWORK_TEMPLATE`; else band match, no immediate repeats, registration-order tiebreak).
- `src/compose.ts` — deterministic composer `COMPOSER_MODEL = {name:"lesson-composer", version:"1"}`; `composeLesson(ComposeInput)` — difficulty-band shaping of `challenge` steps, scaffold rung `scaffold.level` 0–3 (0 = challenge as authored … 3 = another-way guaranteed on hinted steps), preserves morph metadata (reduced/simplePrompt/chunks stay on step; "same script, two renderings"), `brainWhy` fallback; also exports `isChallengeStep`.
- `src/reteach.ts` — deterministic CHECK → ADAPT/RETEACH branch: trigger = an `isCheck` step resolved `support`; diagnosis vocabulary `CHECK_FAILURE_TYPES = ["hint_dependent","concept_gap","modality_mismatch"]`; composes reteach steps only from authored content, re-checks same objective, max one branch per skill per session, ledger in `LessonShellState.reteach`; `settleRecheck` invoked from `applyAnswer`. Delivered via the `replacementSteps` continuation.
- `src/adaptation.ts` — `deriveAdaptationProfile` (deterministic fallback to brain-svc `adaptation-profile-v1`; PGlite topology's only pathway). `ACCOMMODATION_FLAGS` maps brain tokens (`read_aloud`, `chunking`, `reduced_choices`, `large_text`, …) → RenderProfile flags. HARD RULE: no diagnoses/IEP language/percentiles in output; leak audit in `tests/engine.test.ts`. Also exports `subjectFamilyKey`.
- `src/agent-status.ts` — `AGENT_STATUS_ACTION_KINDS = ["advance","remediate","switch_modality","insert_scaffold","offer_break","end_early","present_surface","say"]` (lockstep with `@aivo/tutor-sdk` `AGENT_ACTION_KINDS` and ai-svc `ACTION_KINDS` in `agent/actions.py`); `AGENT_ACTION_STATUS_KEYS` → i18n keys under `learner.lesson.agent.*` (`statusAdvance` "Preparing the next step", `statusRemediate` "Finding another way to explain it", `statusSwitchModality`, `statusInsertScaffold`, `breakOfferTitle` "Want a quick break?", `statusEndEarly`, `statusPresentSurface`; `say` → null, rendered verbatim in coach bubble).
- `src/agent-structural.ts` — `applySwitchModality` (pure; GAP TAP-12): `STEP_MODALITIES = ["visual","auditory","kinesthetic","reading"]`; honest candidates only from authored assets (`visuals_first`, `auto_read_aloud`, `simplified_text` — no kinesthetic ever); refusals `no_step | unknown_modality | already_presented | no_variant`; `PRESENTABLE_KINDS` excludes stage-rendered kinds.
- `src/scene-steps.ts` — `sceneToStep(scene, opts)` adapter: scene primitive → step kind (`manipulate→manipulate`, `order→order`, `pads→pads`, `code→order` rendered by CodeGrid, `move→move`, `speak→speak`, `checkin→checkin`); `FEELINGS_CHOICES` (Sunny/Breezy/Stormy/Foggy weather chips).
- `src/answer-key.ts` — `correctSceneResponse(scene)` + canonical correct-answer builder (compile-time `never` guards; e2e keeps its own copy in `e2e/utils/steps.ts`).
- `src/summary.ts` — `buildSessionSummary`, `projectSummaryForAudience`; derives flags ("Used N hints", "Took N breaks and came back", reteach evidence lines) and Spec-4 scaffold counts / independent-vs-supported from real state only.

### 2.4 Templates — `src/templates/`

`index.ts` exports `getTemplatesForTutor(tutorSlug)`, `getAllTemplates()`, `getTemplateById(id)`, `HOMEWORK_TEMPLATE` (= `HOMEWORK_TEMPLATES[0]`). Per-tutor files export `NOVA_TEMPLATES`, `SAGE_TEMPLATES`, `SPARK_TEMPLATES`, `CHRONO_TEMPLATES`, `PIXEL_TEMPLATES`, `ECHO_TEMPLATES`, `HARMONY_TEMPLATES`, `ATLAS_TEMPLATES`, `CADENCE_TEMPLATES`, `VIGOR_TEMPLATES`, `LINGUA_TEMPLATES`, `FORGE_TEMPLATES`, `COMPASS_TEMPLATES`, `MUSE_TEMPLATES`, `HOMEWORK_TEMPLATES`, plus cross-tutor `HANDOFF_TEMPLATES` (`handoff.ts`, Learner Stage handoff lesson per tutor) and `ALL_TUTORS_TEMPLATES` (`all-tutors.ts`, six-stage entry lesson per tutor). Each tutor's shelf = own templates + handoff + all-tutors entry. Validated against `lessonSchema` in tests (`tests/templates.test.ts`, `tests/all-tutors-acceptance.test.ts`, `tests/golden-lesson-eval.test.ts`).

---

## 3. `packages/tutor-surface-protocol` (`@aivo/tutor-surface-protocol`)

Surface-command spec for LLM-tutor-driven interactive surfaces.

- `src/types.ts`: `TutorSurfaceCommandType` (12): `open_scratchpad, show_geometry, show_graph, show_number_line, show_manipulative, show_reading_annotation, show_science_diagram, collect_answer, collect_drawing, highlight_object, update_label, save_snapshot`. `LearnerFunctioningLevel` = `NON_VERBAL | LOW_VERBAL | PRE_SYMBOLIC | DEVELOPING | GRADE_LEVEL | ADVANCED`. `SurfaceAccessibilitySpec` (altText required, reduceMotionSafe, keyboardAlternative). `LearnerSurfaceSpec`, `TutorSurfaceCommand` (id, commandType, surfaceId, reason, expectedLearnerAction, profileAdaptationRationale, surface, commandPayload), `SurfaceProtocolProfile`, `ValidationIssue`, `ValidationResult`.
- `src/validators.ts`: `validateTutorSurfaceCommand`, `validateTutorSurfaceCommands`. `SUPPORTED_SURFACE_TYPES` (renderer vocabulary, 11): `scratchpad, geometry_workspace, graph, number_line, drag_manipulative, reading_annotation, science_diagram, choice_grid, math_expression, voice_response, multi_step_workspace`. Rejects raw HTML/SVG/script anywhere in free text (`unsafe_markup`); `collect_answer` requires speech availability for NON_VERBAL etc.
- Builders: `buildGeometryCommand` (geometry-command.ts), `buildScratchpadCommand` (scratchpad-command.ts), `buildGraphCommand` + `buildNumberLineCommand` (graph-command.ts), `buildReadingAnnotationCommand` + `buildSaveSnapshotCommand` (annotation-command.ts).
- Runtime: `normalizeTutorSurfaceResponse` (runtime-normalizer.ts — repairs raw model output, drops hard errors: `invalid_command, missing_command_id, missing_surface_id, missing_reason, unsupported_command_type, unsafe_markup, speech_required_for_non_verbal, long_text_for_low_verbal, duplicate_command_id`); `validateTutorSurfaceResponse` (runtime-validator.ts — fail-closed whole-response guard, cross-command `unresolved_surface_reference`).
- Web renderer: `apps/web/src/components/learner/TutorSurfaceRenderer.tsx` switches on `beat.renderMode`: `choice_grid, math_expression, voice_response, number_line, scratchpad, free_text` (fallback test in `TutorSurfaceRenderer.fallback.test.tsx`). Also reused by the lesson shell via `DomainSurfaceSlot.tsx` for agent `present_surface`.

---

## 4. `packages/tutor-runtime` (`@aivo/tutor-runtime`)

- `src/index.ts` — pure/synchronous planner: `LearnerContext`, `PlanSessionOptions`, `SessionPlan`, `TutorPolicyError`, `checkPolicy(def, preconditions)` (consent + min-age gates), `planSession(...)` (TutorDefinition + LearnerContext + ContentPack → ordered adapted `Activity[]`; uses `@aivo/pedagogy` retrieve/scaffold/schedule, `@aivo/level-transforms` `transformActivity`, `@aivo/special-interest-engine` theming, grade-band coverage refusal unless `allowScaffold`), `applyOutcome(...)`.
- `src/agent-ladder.ts` — **agent degradation ladder** (Wave E S8/S9): `AgentRung = "full" | "checkpoint" | "deterministic"` (sticky drops); `LadderConfig` and `DEFAULT_LADDER_CONFIG = { latencyWindow: 8, p95BudgetMs: 1500, maxConsecutiveFailures: 2 }`; drop triggers `latency_budget | consecutive_failures | envelope_exhausted`; class `AgentLadder` (`shouldConsult(beatKind)`, `recordTurn`, snapshot/restore via `LadderSnapshot` round-tripped through `tutor_sessions.agent_state`); helpers `nextRungDown`, `p95`.

---

## 5. `packages/tutor-capability-packs` (`@aivo/tutor-capability-packs`)

Adapter (closes C2C-001/B1) projecting the product domain catalogue (`@aivo/content-pack` `DOMAIN_EXPERIENCE_CAPABILITIES`) into frozen `TutorCapabilityPack`s from `@aivo/aivo-intelligence-contracts` (read-only).

- `src/build-packs.ts`: `PACK_VERSION = "1.0.0"`, `buildTutorCapabilityPacks`, `buildPackForTutor`, `CONTRACT_READINESS_BY_PRODUCT_STATE` (13 product states → `ready|pending-review|degraded|unavailable`; e.g. `MODEL_SHADOW_READY→degraded`, `DETERMINISTIC_PRODUCTION_READY→ready`), `mapProductReadiness` (original state survives as reasonCode `product:<STATE>`), `mapProductResponseModes` (exact-name only; drops product-only `mouse`, `screen-reader`, `partner-assisted`), `mapProductGradeBand` (`K-2→k-2` etc.).
- Emits ONLY product-evidenced kinds: `lesson-delivery`, `homework-support`, `explainer` (never assessment-probe/baseline-assessment/rubric-feedback/goal-tracking — core-plane).
- `src/validate.ts`: `validatePackCatalogue`.

---

## 6. Stage packages (Learner Stage)

### `packages/stage-engine` (`@aivo/stage-engine`) — headless stage foundation
`src/index.ts` exports:
- motion: `resolveMotionFlags`, `MotionBudget`, `StageMotionFlags` (`motion.ts`);
- sound: `StageAudio` WebAudio synth, every cue optional (`sound.ts`);
- ink (ADR-003): `InkStroke`, `InkAssessor`, `StubInkAssessor`, `InkAssessment` (`ink.ts`);
- geometry: `STAGE_WIDTH`, `STAGE_HEIGHT`, `fitStageScale`, `homePosition`, `nearestZone`, `zoneCenter` (`geometry.ts`);
- theme packs: `STAGE_THEME_KEYS`, `STAGE_THEME_PACKS` (keys `space | ocean | dinosaurs`), `getThemePack`, `themeCopy` (`theme-packs.ts`);
- agent boundary: `SceneAuthorPipeline`, `acceptAuthoredScene` (`agent-boundary.ts`); directives: `applyDirective`, `checkLearnerFacingText` (`directives.ts`);
- events: `IDLE_THRESHOLD_MS`, `IdleTracker`, `LEARNER_EVENT_TYPES`, `LearnerEvent` (`events.ts`);
- scene engine (`scene-engine.ts`): `initScene`, `placeItem`, `tapZone`, `padInput`, `checkAnswer`, `selectItem`, `returnHome`, `switchTheme`, `setPaused`, `setCoach`, phases via `toInstruction/toWorking/toDone`, copy `greetLine/nudgeLine/strategyLine/winLine/promptLine`, and **stage hint ladder** `helpRung(state, rung 0|1|2)`: rung 0 = nudge (`nudgeLine`), rung 1 = strategy + `scaffoldOn`, rung 2 = show-me (`ShowMePlan` with computed moves + closing line "We counted N together…").

SceneSpec v1 itself lives in `@aivo/content-pack` (`scene-spec`, `scene-answer` — `evaluateSceneAnswer`, `expandedSources`, `expandedZones`; answer kinds include `none, choice, count, placement, echo, goal, range, values`).

### `packages/stage-runtime` (`@aivo/stage-runtime`) — session machine + React hooks
- `SessionMachine.ts`: `SessionMachine` class — pure TS beat-sequence machine; serialisable (`getState()`/`restore()` snapshots → MMKV mobile offline outbox or postgres resume); mastery `+0.05` correct / `-0.02` incorrect, `XP_PER_CORRECT=10`, `COIN_PER_CORRECT=1`; agent transition guard `proposeTransition` → `AgentTransitionDecision` with the same closed 8-action vocabulary; `NO_SAY_FUNCTIONING_LEVELS = {LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC}` (free-text `say` floor). Types `TutorSession`, `SessionSnapshot`, `AnswerRecord`.
- Hooks: `useSessionFlow`, `useSensoryAdapter`, `useTTS`, `useSpeechInput`, `matchVoiceAnswer`/`normalizeAnswer` (voiceMatch.ts), `deriveSensoryAdaptations`/`deriveRegulationBreak`/`sensoryCSSVars`/`toStageSensoryProfile`/`toStageFunctioningLevel` (derive-sensory-adaptations.ts).

### `packages/stage-ui` (`@aivo/stage-ui`) — presentational components (web + `.native.tsx` RN twins)
`StageLayout`, `StageContent`, `BeatPreview`, `ResponseZone`, `ProgressPath`, `CelebrationOverlay`, `TutorCharacter`, `StageBreakCloud`, `StagePlayfulButton`/`StagePlayfulCard` (PlayfulPrimitives). Shared types in `src/types.ts`: `Beat`, `ChoiceOption`, `SessionPhase`, `TutorState`, `FunctioningLevel`, `SensoryLevel`, `SensoryProfile`, `SensoryAdaptations`, `SessionState`, `InteractionType`.

---

## 7. `packages/scratch-pad` (`@aivo/scratch-pad`)

Headless scratch-pad domain package (registries, stroke model, recognition, autosave). Key exports (`src/index.ts`):
- Mode registry (`mode-registry.ts`): `SCRATCH_PAD_MODES` with 19 mode ids: `free_draw, number_writing, letter_writing, word_writing, sentence_writing, paragraph_writing, essay_planning, math_scratch, math_grid, geometry, graphing, science_diagram, labeling, timeline, map_annotation, music_notation, coding_pseudocode, life_skills_sequence, reflection_journal`; `ALL_SCRATCH_PAD_MODES`, `SUBJECT_TUTORS`, `getModeDefinition`, `modesForTutor`, `modesForSubject`, `modeAvailableForAgeTier`, `validateModeRegistry` (every tutor must have ≥3 modes). Tutors never hardcode modes — they look them up here.
- Template registry: `SCRATCH_PAD_TEMPLATES`, `getTemplateDefinition`, `validateTemplateRegistry`.
- Stroke model: `MAX_POINTS_PER_STROKE`, `MAX_STROKES_PER_PAGE`, `validateStroke(s)`, `simplifyPoints`, `computeStrokeStats`, `describeSnapshot`.
- Canvas: `canvasReducer`, `initialCanvasState`, `MAX_UNDO_DEPTH`, `canUndo`/`canRedo`.
- Adaptation: `resolveAdaptation`, `resolveTaskTimeLimit`, `DEFAULT_AUTOSAVE_INTERVAL_MS`.
- Recognition: `CONFIDENCE_THRESHOLDS`, `classifyConfidence`, `decideRecognitionOutcome`, `buildRecognitionResult`, `canRecordIncorrect`; local model `recognizeSnapshotLocal`, `LOCAL_RECOGNITION_MODEL_VERSION`.
- Handwriting: `HANDWRITING_GLYPH_SETS`, `NUMBER_GLYPHS`, `glyphSetForLocale`, `nextGuideLevel`, `buildPracticeStep`, `buildHandwritingEvidence`, `deriveEducationalInsights`.
- Autosave: `AUTOSAVE_SCHEMA_VERSION`, `MAX_AUTOSAVE_BYTES`, `buildAutosavePayload`, `autosaveIdempotencyKey`, `applyAutosavePayload`.
- Analytics: `SCRATCH_PAD_ANALYTICS_EVENTS`, `sanitizeAnalyticsPayload`; preview `renderPreviewSvg`; coverage `TUTOR_COVERAGE_MATRIX`, `useCasesForTutor`; `gradeBandToAgeTier`.
- Web mount: `apps/web/src/components/learner/scratch-pad/` — `ScratchPadSurface.tsx`, `ScratchPadCanvas.tsx`, `ScratchPadPractice.tsx`; API routes `apps/web/src/app/api/learn/scratch-pad/learners/[learnerId]/...`; service twin `services/learning-svc/src/routes/scratch-pad.ts`.

---

## 8. `packages/tutor-sdk` (`@aivo/tutor-sdk`) — agent policy layer

- `src/agent-policy.ts`: `AGENT_ACTION_KINDS` (the closed 8-action vocabulary, lockstep with ai-svc `agent/actions.py` `ACTION_KINDS` and lesson-shell `AGENT_STATUS_ACTION_KINDS`); `AGENT_TOOL_IDS`: core read belt `get_learner_snapshot, get_skill_position, get_curriculum_context` + domain tools `read_math_work` (math-recognizer-svc), `score_pronunciation` (speech-eval-svc), `evaluate_science_answer` (science-solver-svc), `break_down_task` (tutor-svc EF), `analyze_writing` (sage), `inspect_historical_source` (chrono), `run_code` (pixel), `select_regulation_activity` (harmony), `lookup_geography_fact` (atlas), `analyze_rhythm_pattern` (cadence), `adapt_movement_activity` (vigor), `get_language_activity` (lingua), `run_engineering_calc` (forge), `critique_artwork_composition` (muse). Action policy narrows per functioning level; `say` excluded at LOW_VERBAL and below.
- Also: `defineTutor.ts`, `validate.ts` (`assertValidTutorDefinition`), `coverage.ts` (`getCoverageStatus`), `types.ts` (`TutorDefinition`, `TutorFunctioningLevel`).

---

## 9. apps/web — how a lesson run renders

### Routes (Next.js App Router)
- **`/learner/stage/[tutorId]`** — `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx` → renders `LessonShellClient` (`@/components/learner/lesson-shell/LessonShellClient`). `?mode=homework` opens the same tutor's shell in homework mode. Gates real mic capture: `resolveEnterpriseFlags(...).stageRealSpeechCapture` AND `hasSpeechCaptureConsent` (ADR-003 §1 / AIVO-P1-14).
- **`/learner/stages`** — `stages/page.tsx` → `StagesClient` (tutor shelf; each card `Link href={/learner/stage/${tutor.id}}`; also links `/learner/homework`).
- **`/learner`** — `LearnerHomeV2.tsx` (cards to `/learner/stages`, `/learner/homework`, `/learner/quizzes`, `/learner/rewards`, `/learner/calm`).
- **`/learner/homework`** — `homework/page.tsx` → `HomeworkIntakeClient` (chips `math|reading|science|other` via `SUBJECT_CHIPS`, free text, or photo/PDF upload → tutor-svc OCR `api.uploadHomework`; detection result → `router.push(/learner/stage/${tutorSlug}?mode=homework)`; upload lane → `/learner/homework/${assignment.id}`).
- **`/learner/homework/[assignmentId]`** — `HomeworkSessionClient` (assignment working surface, uploaded-homework lane).
- Legacy/adjacent: `/learner/surfaces` (`LearnerSurfaces` + `TutorSurfaceRenderer`), `/learner/classwork`, `/learner/baseline`, `/learner/calm`, `/learner/special-needs`.

### In-process API routes (PGlite topology) — `apps/web/src/app/api/lesson-shell/`
`tutors/route.ts`, `prepare/route.ts`, `homework/intake/route.ts`, `[sessionId]/route.ts` (GET), `[sessionId]/answer`, `[sessionId]/event`, `[sessionId]/pause`, `[sessionId]/abandon`, `[sessionId]/complete`, `[sessionId]/summary`, `[sessionId]/explainer` (+ `/explainer/events`), `summaries/[learnerId]`, `ledger/[learnerId]`.
Backed by `apps/web/src/server/services/lesson-shell/store.ts` (web-local runtime; table `web_lesson_shell_sessions`, `session_data` payload `ShellSessionData { lesson, state, renderProfile, adaptation, templateId, lessonVersion, composer, selectionRationale, explainer? }`; exports `saveShell`, `shellOf`, `isTutorKey`, `logShellEvent`), plus `agentic.ts` (`resolveAgenticForPrepare`), `explainer.ts`, `adultLedger.ts`.

### Service twin — `services/learning-svc/src/routes/lesson-shell.ts`
Same engine, endpoints: `GET /api/learning/lesson-shell/tutors`, `POST .../homework/intake`, `POST .../prepare`, `POST .../:sessionId/answer`, `POST .../:sessionId/event`, `POST .../:sessionId/pause` (operationId `pauseLessonShellSession`, "Save a resumable partial session (7-day window)"), `POST .../:sessionId/abandon`, `GET/POST .../:sessionId/explainer(/events)`, `POST .../:sessionId/complete`, `GET .../:sessionId`, `GET .../:sessionId/summary`, `GET .../summaries/:learnerId`.

### Transport — `apps/web/src/lib/api/lesson-shell.ts`
`dual()` pattern: try BFF `/api/bff/learning/api/learning/lesson-shell/*` first; on `SETUP_CODES` (`SERVICE_UNCONFIGURED, SERVICE_UNREACHABLE, SVC_502, SVC_503`) fall back to local `/api/lesson-shell/*` — same engine, never a fixture. Exports: `listLessonShellTutors`, `prepareLessonShell`, `answerLessonShellStep`, `sendLessonShellEvent`, `sendLessonShellEventDurable`, `flushLessonShellEventOutbox`, `pendingLessonShellEventCount`, `pauseLessonShellSession`, `completeLessonShellSession`, `lessonShellHomeworkIntake`, explainer + agent-session calls (`openAgentSession`, `sendAgentObservation`, `closeAgentSession`).

**Offline outbox**: localStorage key `"aivo.lesson-shell.event-outbox.v1"` (`SHELL_OUTBOX_KEY`); failed/offline event POSTs queue as `QueuedShellOp` (capped `SHELL_OUTBOX_MAX`), flushed by `flushLessonShellEventOutbox()` — wired in `useLessonSession` on `window` `online` events + a 30s interval; offline is NOT a gate (banner only; lesson keeps playing).

### Client state machine — `apps/web/src/lib/lesson-shell/useLessonSession.ts`
`LessonShellStatus = loading | systemState | resumeOffer | inStep | saving | complete | completeError | error`; `StepPhase = idle | right | wrong | support | accepted`; `ExplainerViewState = hidden | offer | playing | completed | settled`. View exposes tutor identity, lesson, stepIndex, `stageIndex` (0–5 roadmap), revealedHints, anotherWayText, encouragement, showMeText, stars, masteryStart/Est, usage (weekly free-plan pool), `resume` offer, `online`, agentic state (`agentSay`, `agentStatus`, `agentBreakOffer`, `agentEndEarlyOffer`, `agentSurface`), `contentProvenance`. Resume: prepare returns `status:"resume"` → `resumeOffer`; `start({resumeSessionId | startFresh})`; exit → `pauseLessonShellSession(sessionId)` (7-day resumable). Companion `useStageSound.ts`.

### Shell components — `apps/web/src/components/learner/lesson-shell/`
`LessonShellClient.tsx` (root; "One shell, 14 tutor skins"; AAC via `@aivo/aac-bridge` `AACScanRoot`, focus guard, sound cues), `identity.ts` (`tutorOrFallback`, `highContrastIdentity` — HC = tint→#FFFFFF, border→#0F172A, color→#4C1D95; `FOCUS_RING`, `stepPromptText`, `stepReadAloudText`, `stepVisualsFirst`), `LessonHeader`, `LessonRoadmap` (six-stage roadmap chips, labels from i18n `stages.<stage>`), `MasteryMeter` (label from `meterLabel`), `WelcomeCard`, `MadeForYouCard` (renderProfile supports + brainLine), `TutorPromptBubble`, `StepVisualView`, `StepActivity.tsx` (kind dispatch → `TeachPanel`, `ChoiceGrid` (mcq/guided/exit), `CodeGrid` (scene primitive `code`), `RhythmPads` (pads), `OrderList` (order), `StageScene` (manipulate), `MovePanel` (move), `SpeakPanel` (speak; honest attestation fallback), `InkPanel` (ink), `IntakePanel` (homework intake), `BandActivity`), `HintPanel` (revealed hints 💡 amber, another-way 🔄 cyan, encouragement 💜 violet), `SupportToolbar` (buttons: stuck → another way → read aloud → break → ask tutor; 56px targets), `FeedbackBanner`, `BreakOverlay`, `BreakOfferDialog`, `EndEarlyDialog`, `CompleteOverlay`, `ChatDrawer`, `TalkBar`, `CoachDock`, `AgentStatusLine` (+`AgentSayBubble`), `DomainSurfaceSlot` (agent `present_surface` via TutorSurfaceRenderer), `WhyLessonChip`, `WhyThisChip` (brainWhy), `LessonStateScreen` (PREPARE_STATUSES system states), `explainer/ExplainerCard`.
Stage renderers: `apps/web/src/components/learner/stage/` — `StageScene.tsx`, `CodeGrid.tsx`, `RhythmPads.tsx`, `InkPanel.tsx`, `InkLayer.tsx`, `worlds.tsx`, `band/`.

### Hint-ladder implementations (all locations)
1. **Server scoring ladder** — `packages/lesson-shell/src/score.ts` `scoreAnswer` (wrong#1 auto-reveal `hints[0]`, wrong#2 solve-together + `anotherWay`, credit 1 → ½ → ¼) and `nextStuckSupport` ("I'm stuck": hint → another_way → show_me → encourage; `noHintPenalty` on show steps).
2. **Durable state** — `machine.ts` `recordHint`, `hintLevel`/`hintsUsed`; event type `hint_requested`.
3. **Client render** — `HintPanel.tsx` + `SupportToolbar.tsx` via `useLessonSession` (`revealedHints`, `anotherWayText`, `showMeText`, `encouragement`).
4. **Stage scene ladder** — `packages/stage-engine/src/scene-engine.ts` `helpRung(state, 0|1|2)`: nudge → strategy(scaffoldOn) → show-me `ShowMePlan`.
5. **Reteach branch** — `reteach.ts` diagnoses `hint_dependent` when the ladder carried the learner through a check.

### Homework mode routing (end-to-end)
`/learner/homework` → `HomeworkIntakeClient` → `POST /api/lesson-shell/homework/intake` (local route: `detectHomeworkTutor` from the registry, logs `chat_message` event `{kind:"homework_intake"}` on the zero-UUID session, returns `{tutorSlug, detectedSubject, confidence, banner}`) → `router.push(/learner/stage/<tutorSlug>?mode=homework)` → `LessonShellClient mode="homework"` → prepare selects `HOMEWORK_TEMPLATE` (intake-first, `HOMEWORK_SHELL` frame, subject tutor's guardrails/scaffolds). Photo/PDF lane: `api.uploadHomework` (tutor-svc OCR) → `/learner/homework/[assignmentId]` → `HomeworkSessionClient`. Server twin: `POST /api/learning/lesson-shell/homework/intake`.

---

## 10. Cross-cutting invariants worth preserving

- Client never invents pedagogy: shell is a renderer for server-composed scripts; only `RenderProfile` booleans reach the learner.
- Idempotency everywhere: `clientEventId` on answers/events; `applied` ledger replays stored verdicts.
- Homework ≠ tutor #15; chip > keyword > compass-fallback detection is deterministic and tiny.
- Six-stage roadmap (`ready→learn→guided→practice→show→reflect`) is fixed vocabulary in `LESSON_STAGES`; the stage-engine "beats" machine (stage-runtime `SessionMachine`) is a separate, older stage flow still used by `TutorStageClient`/surfaces.
- Agent vocabulary is CLOSED and triple-pinned: `tutor-sdk agent-policy.ts` ↔ ai-svc `agent/actions.py` ↔ `lesson-shell agent-status.ts` ↔ `stage-runtime SessionMachine` (tests assert lockstep).
- Degradation: agent ladder full→checkpoint→deterministic (sticky); transport dual-path BFF→local; scoring/reteach fully deterministic without any model.
- Resume window 7 days (`RESUME_WINDOW_DAYS`), pause-aware clock with 5-min idle clamp; break durations never surface to adults.
- Offline: localStorage outbox `aivo.lesson-shell.event-outbox.v1`, flush on `online` + 30s tick; lesson play is never gated on connectivity.
