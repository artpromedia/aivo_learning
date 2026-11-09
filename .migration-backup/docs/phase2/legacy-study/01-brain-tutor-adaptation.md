# AIVO-LMS (Legacy) — Agentic Brain / Tutor / Adaptation Layer

Technical port study. All paths under `/home/user/AIVO-LMS`. Two stacks coexist: **Python (FastAPI)** services `brain-svc`, `ai-svc`; **TypeScript (Fastify/Drizzle)** services `tutor-svc`, `subject-brain-svc`, `learning-svc`, `recommendation-svc`, `problem-session-svc`, plus TS packages.

Key architectural finding up front: the system is **two layers**. (1) A **profile/state layer** — `brain-svc` builds a per-learner "Brain Clone" from assessments, gated by parent approval; the "adaptation engine" (`recommendation-svc` + `pedagogy`) is **rule/threshold-based** with confidence scores and an approval workflow. (2) A genuinely **agentic tutor turn loop** in `tutor-svc/agent/orchestrator.ts` that is an **LLM-tool-using loop** (read/domain/write/memory tools, roundtrips, a degradation ladder, and a `tutor_decision_traces` audit table that already implements much of the requested decision-trace store).

---

## 1. Brain orchestrator / "main brain" (`brain-svc`, Python)

`brain-svc` is **not** the per-turn tutor brain. It owns the **Brain Clone** (the learner-state model), its versioned lifecycle, parent approval (the **teach gate**), regression detection, and LLM-backed *analysis/curriculum scaffolding*. App + router mounts: `services/brain-svc/src/brain_svc/main.py:74-83` (routers: `brain`, `snapshots`, `recommendations`, `analysis`, `curriculum`, `pacing`, `playground`).

### The "Brain Clone" / learner-state model
Built by `clone_brain(db, request)` — `services/brain-svc/src/brain_svc/services/clone_pipeline.py:434-595`. A brain state is a row in `brain_states` with these JSON fields (insert at `clone_pipeline.py:522-549`):
`mastery_levels`, `disability_signals`, `functioning_level_profile`, `iep_profile`, `sensory_profile`, `active_accommodations`, `curriculum_alignment`, `active_tutors`, `functional_curriculum`, `episodic_memory`, `visual_identity`, `approval_status`, `xai_explanation`, `version`.

**Inputs** (`BrainCloneRequest`, `models/schemas.py:28-36`): `learner_id`, `functioning_level`, `discovery_results` (the baseline "Discovery Adventure" — chapter scores/latencies), `parent_assessment_data` (communication mode, device interaction, diagnoses, attention span). The clone route preconditions a **completed parent assessment AND completed baseline** before allowing a clone (`routes/brain.py:200-215`).

**Core algorithms** (all in `clone_pipeline.py`):
- **Functioning-level derivation** `derive_functioning_level(...)` (`:68-104`): trusts an explicit non-STANDARD level; else maps parent-assessment signals to one of 5 levels (e.g. `comm == "pre_symbolic" or device == "partner_assisted"` → `PRE_SYMBOLIC`; `non_verbal`/`eye_gaze` → `NON_VERBAL`; `limited_verbal`/`switch_access` → `LOW_VERBAL`; `aac_device`/`guided` → `SUPPORTED`). Returns `(level, source)` for the XAI record. Same rules as `assessment-svc level-router.ts`.
- **Seed templates** `SEED_TEMPLATES` (`:17-48`): per functioning level, the **default mastery domains, accommodations, and active tutors**. E.g. `STANDARD` → tutors `["nova","sage","spark","chrono","pixel","echo","harmony"]`, no accommodations; `NON_VERBAL` → tutors `["echo","harmony","compass"]`, accommodations `["switch_scanning","aac_integration",...]`, `functional_curriculum.focus="functional_academic"`.
- **Mastery from baseline** `_compute_mastery_from_discovery(...)` (`:214-231`): `raw = correct/total`, scaled by `DIFFICULTY_MULTIPLIER {easy:0.8, medium:1.0, hard:1.2}` (`:106-110`), clamped to 1.0; mapped via `DOMAIN_TO_MASTERY`.
- **XAI / explainability** `_build_xai_explanation(...)` (`:248-340`): every decision (mastery, accommodation, tutor, signal) carries `reasoning` + `source`, plus an `rai_compliance` block (data_sources, bias_mitigations, human_oversight = "requires parent approval"). This is the system's transparency record.
- **Collaborator-insight folding** `_fold_collaborator_insights(...)` (`:167-212`): accepted teacher/therapist insights (from `brain_insights`, domain-tagged) raise matching accommodations (`INSIGHT_DOMAIN_ACCOMMODATION`, `:117-128`) and keep a coordinating tutor active (`INSIGHT_DOMAIN_TUTOR`, `:130-141`); a **therapist** insight pins the accommodation non-removable.

### Lifecycle, versioning, and the teach gate (the most reusable orchestration pattern here)
Routes in `routes/brain.py`: `POST /clone` (`:196`), `GET /{learner_id}` (`:297`), `/review` (`:406`), `POST /{id}/approve` (`:443`), `/amend` (`:697`), `/decline` (`:840`), `/history` (`:910`), `/rollback` (`:927`), `/context` (`:1010`), `/regression-check` (`:1079`), `/regression-insights` (`:1207`), `/engagement` (`:1274`), `/next-action` (`:1328`), `/sensory-css-vars` (`:1467`).

- A clone starts `approval_status='pending_parent_review'` and **cannot teach** until approved. The **teach gate** is an explicit predicate: `can_teach(status)` / `assert_can_teach(status)` in `contracts/approval_contract.py:60-95`, where `TEACHING_APPROVAL_STATUSES=("approved","amended")`. Approve/amend call `assert_can_teach(...)` before POSTing `/api/learning/path/{learner}/{subject}/init` to `learning-svc` (`routes/brain.py:664-686`, `805-829`). This is a clean **human-in-the-loop gate between inference and instruction**.
- **Approval** requires `consent_given` AND `rai_acknowledged` (server-side defense-in-depth: `routes/brain.py:447-459`); folds `parent_modifications` field-by-field into mastery/accommodations/tutors (`:496-524`); writes a snapshot (`trigger='parent_approved'`) and a cross-stack `BrainProfileApprovalRecord`.
- **Versioned snapshots**: every mutation appends to `brain_state_snapshots` with a `trigger` (`initial_clone`, `parent_approved`, `parent_amended`, `parent_declined`, `rebaseline`); `/rollback` restores any snapshot and emits a `structural` change record. **Decline archives, never destroys** (`:853-861`) — keeps the baseline so the parent can rebuild.
- **Change capture**: `_emit_brain_change(...)` (`:130-194`) writes shared-shape rows to `brain_profile_changes` with a contract-derived `requiresAck` flag.

### Regression detection (a built-in causal-analysis loop)
`POST /{learner_id}/regression-check` (`routes/brain.py:1079-1184`): compares current `mastery_levels` to the latest snapshot; if `(prev - curr)/prev >= 0.15` for a domain, it correlates recent `parent_reported_events`, writes a `causal_analyses` row (`hypothesis`, `confidence` = 0.6 with factors else 0.3, `status='DETECTED'`), and fires regression-source signals to `recommendation-svc` (`_maybe_emit_regression_candidates`, `:46-86`). Parent-facing rewrite is mandatory and never shows the raw hypothesis (`_DOMAIN_PARENT_LABEL`, `:1191-1204`; `/regression-insights`, `:1207-1271`).

### How it "orchestrates" domain tutors
Loosely, via **data + HTTP**, not a planner: (a) `active_tutors` (the 14-tutor subset) is seeded per functioning level and folded from collaborator insights; (b) on approval it initializes a learning path per mastery subject in `learning-svc`; (c) `GET /{learner_id}/next-action` (`:1328-1415`) picks the **weakest-mastery domain** and maps `domain→tutor` (`domain_to_tutor`, `:1354-1369`) to recommend the next lesson; (d) `GET /{learner_id}/context` (`:1010-1076`) is the canonical learner-context read that `tutor-svc` fetches (`BRAIN_SVC_URL/api/brain/{id}`) to seed every tutor session. The brain also exposes per-level CSS variables (`FL_CSS_PROFILES`, `:1418-1464`) so the UI adapts font/hit-target/motion per functioning level.

### LLM use inside brain-svc
`services/llm_gateway.py` (Python) mirrors ai-svc: `generate_completion(system_prompt, user_prompt, temperature=0.7, max_tokens=2000, preferred_model=None)` over **LiteLLM** with `MODEL_PRIORITY = [anthropic/claude-opus-4-7, anthropic/claude-sonnet-4-6, anthropic/claude-haiku-4-5, gemini/gemini-3.0-pro, openai/gpt-5.5]` and failover (`llm_gateway.py:11-17, 30-85`). It is used for: **brain AI summaries** and **regression analysis** (`routes/analysis.py`, systems `BRAIN_ANALYST_SYSTEM` `:15-30` and `REGRESSION_ANALYST_SYSTEM` `:32-41`; learner name redacted via `_redact_for_llm`, `:44-50`), and **curriculum scaffolding** (`services/curriculum_engine.py`). Curriculum engine is notably guarded: `CURRICULUM_EXTRACTOR_SYSTEM` forbids inventing standard codes, and `_validate_standards(...)` **drops any LLM-emitted code not in the authoritative catalogue**, emitting NONE if the catalogue is unreachable (`curriculum_engine.py:18-25, 150-166`). Pacing is pure/deterministic (`services/pacing_engine.py` — calendar-aware scope→week expansion, no LLM).

---

## 2. Domain / subject tutors (the 14: nova/sage/spark/…)

Two complementary mechanisms: **`tutor-svc`** runs the live tutor (persona + agentic turn) and **`subject-brain-svc`** is the per-subject skill/misconception planner the tutor consults.

### The 14 tutors and where they're defined
`TUTOR_REGISTRY` maps a `TutorKey` → a `TutorDefinition` mode: `services/tutor-svc/src/modes/registry.ts` — `nova→mathTutor, sage→elaTutor, spark→scienceTutor, chrono→historyTutor, pixel→codingTutor, echo→speechTutor, harmony→selTutor, atlas→geographyTutor, cadence→musicTutor, vigor→peHealthTutor, lingua→worldLanguagesTutor, forge→stemEngineeringTutor, compass→lifeSkillsTutor, muse→creativeArtsTutor`.

| Tutor | Subject | Mode file (`tutor-svc/src/modes/`) | Content pack | ai-svc persona |
|---|---|---|---|---|
| Nova | math | mathTutor.ts | nova.pack.ts | ADDON_TUTOR_MATH |
| Sage | ela/writing | elaTutor.ts | sage.pack.ts | ADDON_TUTOR_ELA |
| Spark | science | scienceTutor.ts | spark.pack.ts | ADDON_TUTOR_SCIENCE |
| Chrono | history/social studies | historyTutor.ts | chrono.pack.ts | ADDON_TUTOR_HISTORY |
| Pixel | coding | codingTutor.ts | pixel.pack.ts | ADDON_TUTOR_CODING |
| Echo | speech & language | speechTutor.ts | echo.pack.ts | ADDON_TUTOR_SPEECH |
| Harmony | SEL | selTutor.ts | harmony.pack.ts | ADDON_TUTOR_SEL |
| Atlas | geography | geographyTutor.ts | atlas.pack.ts | ADDON_TUTOR_SOCIAL_STUDIES |
| Cadence | music | musicTutor.ts | cadence.pack.ts | ADDON_TUTOR_ARTS |
| Vigor | PE/health | peHealthTutor.ts | vigor.pack.ts | ADDON_TUTOR_PE_HEALTH |
| Lingua | world languages | worldLanguagesTutor.ts | lingua.pack.ts | ADDON_TUTOR_LANGUAGES |
| Forge | STEM/engineering | stemEngineeringTutor.ts | forge.pack.ts | ADDON_TUTOR_STEM_DESIGN |
| Compass | life skills/exec function | lifeSkillsTutor.ts | compass.pack.ts | ADDON_TUTOR_LIFE_SKILLS |
| Muse | creative arts/writing | creativeArtsTutor.ts | muse.pack.ts | ADDON_TUTOR_CREATIVE_WRITING |

### Tutor persona / definition model (`packages/tutor-sdk`)
The portable, JSON-serializable contract is `TutorDefinition` (`packages/tutor-sdk/src/types.ts:66-113`). A **mode** *is* a `TutorDefinition`; `defineTutor(def)` (`src/defineTutor.ts:14-16`) is a typed identity function. Fields: `id` (`name@semver`), `persona: TutorPersona` ({id, name, tagline, `voiceStyle: warm|calm|playful|neutral`, locale} — `:17-29`), `capabilities` (chat, agentic_guidance, voice_in/out, image_in/out, aac_input, switch_scan, eye_gaze, draw, manipulatives, code_run), `subjects`, `gradeBands`, `functioningLevels`, `skillGraphRefs`, `defaultContentPackRefs`, `coverageMatrix` (per grade: `authored|scaffold|missing`), `toolset: AgentToolId[]`, `actionPolicy: TutorActionPolicy`, `memoryPolicy`, `policy: TutorPolicyGates` (consent/age/session-length/PII). Validated by `validateTutorDefinition` (`src/validate.ts`) which, among other things, **forbids `say` at LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC** and requires `requiresConsent` when voice is used.

**Agent policy** (`packages/tutor-sdk/src/agent-policy.ts`): action vocabulary `AGENT_ACTION_KINDS = [advance, remediate, switch_modality, insert_scaffold, offer_break, end_early, present_surface, say]`; tool ids `AGENT_TOOL_IDS` (read belt + domain tools + write tools + `remember`); `standardActionPolicy()` (`:129-139`) → STANDARD/SUPPORTED get all 8, LOW_VERBAL drops `say`, NON_VERBAL/PRE_SYMBOLIC get surfaces+regulation only. `memoryPolicy` kinds = `strategy_preference|interest|trigger|win`.

### Content packs
Each `*.pack.ts` is a `ContentPack` — `{id, subject, gradeBand, skillGraphRefs, activities[]}` where each `Activity` has `{id, skillId, type (narration|tap|multiple_choice|match…), prompt, difficulty (intro|core|stretch), choices?}`. A mode references packs via `defaultContentPackRefs`. At session plan time the runtime pulls mastery-practice candidates from `pedagogy`, picks new-skill activities from the pack, transforms them to the learner's functioning level, and themes via `special-interest-engine`.

### subject-brain-svc — the per-subject planner
Stateless, read-only "what to teach next in this subject" service (port 3064). Contract in `services/subject-brain-svc/src/services/types.ts`:
- **Input** `SubjectContextRequest` (`:42-50`): `{learnerId, subject, topic?, gradeTarget?, deliveryLevel?, functioningLevel?, brainContext: BrainContextSnapshot}` (the snapshot carries accommodations, masteryLevels, sensory/language profile).
- **Output** `SubjectContextResponse` (`:70-81`): `{relevantSkills, prerequisiteSkills, masteryGaps: MasteryGap[], misconceptionRisks: MisconceptionRisk[], recommendedSurfaces, recommendedScaffolds, standards: StandardReference[], profileAdaptations}`.
- **Interface** `SubjectBrain` (`:152-161`): mandatory `context(req)`; optional Sprint-5 item loop `selectNextItem(state, graph)`, `score(response): ScoreResult`, `adapt(history): AdaptDirective`. `Item` carries 3PL params `difficulty(b)/discrimination(a)/guessing(c)` (`:93-105`); `ScoreResult` may return non-graded `band: emerging|developing|consistent|reflective` (`:135-141`); `AdaptDirective` returns a `difficultyModulation` multiplier + optional surface override (`:143-150`).
- **Algorithms**: `masteryGapFor` returns a gap if mastery `< 0.8`, severity `high<0.3 / medium<0.6 / low` (math-subject-brain.ts:12-18); misconceptions are a hardcoded pattern library with `intervention` text (`misconception-store.ts`); `buildProfileAdaptations(subject, brain, level)` (`profile-adaptations.ts:3-38`) emits per-level strings (NON_VERBAL → AAC surfaces; LOW_VERBAL/PRE_SYMBOLIC → reduced text + visual surfaces; ELA+low levels → chunk passages + annotation).
- **The 10 `brains/*/index.ts`** (executive-function, life-skills, stem-engineering, social-studies, speech, music, pe-health, coding, creative-arts, social-emotional) each implement `SubjectBrain` with a hardcoded item pool. Notable: ExecFunction treats latency/corrections as proxies (penalizes `<300ms` guesses and `>30s` load); SEL never produces pass/fail (qualitative bands), keeps difficulty at 1.0×.
- **Route**: `POST /api/subject-brain/context`. Endpoint **differs from brain-svc**: subject-brain is ephemeral planning per subject; brain-svc is the stateful unified profile.

### How a tutor turn is generated (agentic loop) — `tutor-svc/src/agent/orchestrator.ts`
This is the heart of the agentic layer. `AgentOrchestrator.runTurn(...)` (`:498-793`) takes ONE `LessonObservation` (`:64-84`: beatIndex/Kind, prompt, learnerResponse, isCorrect, attemptsOnBeat, hintsUsed, recentMissStreak, secondsOnBeat, skillId, frustrationEvent) and returns ONE `TurnDecision`. Steps:
1. Load `AgentSessionState` from `tutor_sessions.agent_state` (`:86-100`: seq, token `envelope`, `ladder` snapshot, negotiatedLevel, deliveryLevel, per-session `writes` caps, `consent.aiPersonalization`).
2. **Ladder gate** (`:562-571`): `AgentLadder.shouldConsult(beatClass)` — if rung retired the model for this beat class, go deterministic.
3. **Envelope gate** (`:573-582`): if `<200` tokens left, deterministic.
4. **Policy** (`:584-599`): `allowedActions = def.actionPolicy[negotiatedLevel]`; `offeredTools` = tutor `toolset` ∩ what this process can execute; memory offered only if policy+executor+consent align.
5. **Snapshot re-fetch** (`shouldRefetchSnapshot`, `:291-310`; used `:603-621`): on frustration, a ≥2 miss streak, or a beat running >2× processing speed, refresh brain context and pre-seed it as a `get_learner_snapshot` tool result (no roundtrip spent).
6. **Model loop with tool roundtrips** (`:694-754`, `MAX_TOOL_ROUNDTRIPS=3`): POST `AI_SVC_URL/api/ai/tutor-agent/turn` with `{persona_context, observation, allowed_actions, allowed_tools (schemas), tool_results, token_envelope, model_tier:"decision", functioning_level, delivery_level, locale}`. If the reply is `tool_request`, execute tools in-process and loop.
7. **Structural guard** (`:773-784`): build a `SessionMachine` mirror (`@aivo/stage-runtime`) and call `proposeTransition(action)` — rejects illegal moves (acting on a complete session, free-text `say` below floor, re-opening instruction during celebration).
8. **Persist a decision trace** every turn (`finish(...)`, `:535-560`) → `store.insertTrace(...)`.

Tools (`executeTool`, `:797-909`): read belt `get_learner_snapshot / get_skill_position / get_curriculum_context` (`READ_TOOLS`, `:231-235`); domain tools `read_math_work, evaluate_science_answer, score_pronunciation, break_down_task` routed to math-recognizer-svc / science-solver-svc / speech-eval-svc / in-process EF (`agent/tools.ts`); write tools `file_evidence, propose_recommendation` (`agent/write-tools.ts`) with per-session caps `WRITE_CAPS={evidence:5, proposals:1, memories:2}` (`:257`) enforced in the orchestrator so caps survive stateless turns; episodic `remember` tool (`agent/memory.ts`, consent+policy+cap gated, 180-day TTL). **Every tool failure resolves to `{error}` — a flaky instrument never kills a turn.**

**Persona context** (`buildPersonaContext`, `:447-468`) is compact, PII-free: name/subjects/tagline + functioning/delivery level + "choose ONE next move… prefer the least intrusive effective move." Per-tutor specializations appended deterministically: Vigor gets an explicit **DAPE** instruction when `brain.dape_profile.active` (`:635-641`; profile assembled by `lib/dape.ts` from IEP goals/services); Harmony gets the reviewed SEL phrase bank (`:643-645`). Memory top-k is injected as a block (`:649-670`).

Routes (`routes/agentSession.ts`): `POST /api/tutor/agent/session/open` (`:367`) negotiates functioning level (`negotiateFunctioningLevel`, `lib/learnerContext.ts`), records consent, fetches brain context, persists the session; `…/turn` (`:474`) → one decision; `…/close` (`:496`) composes an AI parent-summary from the decision-trace + evidence ledger (counts/kinds only, never raw responses). RAI is consulted before inference routes via `lib/rai-gateway.ts` (cached 60s, **fail-open**, emits `ai.call.blocked` on deny).

### The "5 functioning levels"
Canonical 5: `STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC` (`packages/tutor-sdk/src/types.ts:47-52`; `packages/level-transforms` order; `tutor-svc/src/lib/learnerContext.ts` `FUNCTIONING_LEVELS`). They drive: (a) the **action vocabulary** (agent-policy floor); (b) **content transforms** — `transformActivity(activity, target)` composes downhill STANDARD→…→PRE_SYMBOLIC, each transform a pure `Activity→Activity` (`packages/level-transforms/src/index.ts:28-47`); (c) **UI CSS vars** (`FL_CSS_PROFILES`, brain.py); (d) **seed templates** (tutors/accommodations); (e) **scaffold enforcement** in ai-svc (char caps, emoji requirements). Note one inconsistency: `subject-brain-svc/src/services/types.ts:24-30` uses a *different* 6-value enum (`NON_VERBAL, LOW_VERBAL, PRE_SYMBOLIC, DEVELOPING, GRADE_LEVEL, ADVANCED`) — a normalization seam to fix when porting.

---

## 3. Adaptation engine (`recommendation-svc` + `pedagogy` + `learning-svc`)

This is the **signal→rule→decision→action→outcome** machine. It is **rule/threshold-based with confidence scores and a parent-approval workflow** — not LLM-driven. It is exactly what a decision-trace store should wrap.

### Signals (the inputs)
`EvidenceSource` (`recommendation-svc/src/services/types.ts:15-25`): `baseline, lesson, homework, problem_session, teacher_observation, parent_observation, caregiver_observation, therapist_observation, regression_check, tutor_session`. A `LearnerSignal` = `{source, metric, value, summary, occurredAt, weight(0..1), metadata}`. Observation signals get **role-weighted confidence** (`observation-signal-transformer.ts`): therapist 0.9 > teacher 0.8 > parent 0.7 > caregiver 0.6; free-text concerns map to metrics (`*_reports_focus_drop / _sensory_overload / _regulation_difficulty / _frustration / _academic_struggle / _engagement_drop`). Producers: `learning-svc/services/mastery-signal-emitter.ts` emits `MasteryMovement {skillId, subjectId, before, after, levelBefore, levelAfter}`; `problem-session-svc/services/recommendation-signal-emitter.ts` emits `scratchpad_success_rate`, `homework_frustration_count`, `homework_high_eraser`, `hint_request_count`; `brain-svc` emits `regression_check` signals.

### Rules → decisions (the engine)
`recommendation-svc/src/services/recommendation-generator.ts` matches signals to candidate types with explicit thresholds. Representative rules:
- `preferred_surface_change` when `scratchpad_success_rate ≥ 0.7` or `no_scratchpad_success_rate ≤ 0.4`.
- `geometry_workspace` when `geometry_with_diagram_success_lift ≥ 0.2`.
- `self_regulation_support_add` when `homework_frustration_count ≥ 2` or `homework_high_eraser ≥ 2` (or observation `_reports_focus_drop/_regulation_difficulty`).
- `delivery_level_change` (down) when `long_text_abandon_rate ≥ 0.4`; `mastery_adjustment` when a baseline signal `|value| ≥ 0.7`.
- `tutor_strategy_change` on `_reports_engagement_drop/_academic_struggle`; `sensory_setting_change` on `_reports_sensory_overload`.
- **Upward progression** (`progression-candidates.ts`): raise delivery level when `≥3` distinct on-grade skills (`UPWARD_MIN_SKILLS=3`) each `≥0.65` (`UPWARD_MIN_SCORE`) with `≥0.6` confidence and current delivery < enrolled grade.
- **Re-baseline** triggers: last baseline `>90` days, OR `≥5` distinct skills changed level, OR `≥10` mastery signals with avg movement `<0.05` (stall).

**Confidence** is formulaic: `confidence = min(0.95, 0.5 + 0.1 * matchedSignals)` (recommendation-generator.ts). **Evidence sufficiency** rule (`recommendation-policy.ts:64-76`): fire iff one high-confidence baseline (`|value|≥0.7`) OR `≥2` independent signals.

Full action vocabulary `ProfileRecommendationType`: `accommodation_add/remove, functioning_level_change, delivery_level_change, mastery_adjustment, preferred_surface_change, tutor_strategy_change, self_regulation_support_add, sensory_setting_change, language_support_change, rebaseline_request, teacher_review_request`. Each carries `RecommendationSafety {requiresParentApproval, affectsIEP, affectsInstructionalAccess, reversible}` (types.ts:44-49).

### Outcome / lifecycle
`RecommendationStatus = PENDING → APPROVED|AMENDED|DECLINED → APPLIED|FAILED` (types.ts:51-57). Only APPROVED/AMENDED apply. Approval roles via `approval-policy.ts` (parents always; teacher/caregiver delegable by tenant policy; IEP-affecting = parent-only). The DB already stores the **before/after outcome**: `profile_recommendations_v2` (`packages/db/src/schema/recommendations-v2.ts:13-43`) has `type, currentValue, proposedValue, amendedValue, confidence, evidenceJson, affectsIep, affectsInstructionalAccess, reversible, status, declineReason, appliedAt`, and `profile_recommendation_snapshots` (`:45-59`) stores `beforeJson/afterJson` per application.

### `pedagogy` strategies (pure rule heuristics, no LLM)
`packages/pedagogy/src/strategies/`:
- **scaffolding.ts** `scaffold({recent, current}): {level, rationale}` — `0 wrong→none, 1→hint, 2→model, 3+→simplify`; **fades one step on a correct answer** (`:30-63`).
- **spacedRepetition.ts** — SM-2 variant: quality grade 0-5 (`correct+fast(≤4000ms)→5`, `correct+hint→3`, `wrong-first→1`); `ease = max(1.3, ease + 0.1-(5-q)(0.08+(5-q)0.02))`; intervals 1d/6d/round(prev×ease); mastery delta `+0.05/-0.02`.
- **retrieval.ts** — forgetting curve `strength = mastery × 0.5^(ageDays/14)`; select lowest-strength top-3 above `minMastery 0.5`.
- **errorCorrection.ts** — classify `guess|near_miss|category_error|process_error` (near-miss = bigram Jaccard ≥0.5) → `reteach|reinforce|differentiate`.

### Mastery model (`packages/scoring` + `learning-svc`)
`MasteryLevel` buckets: `not_started<0.15, emerging<0.4, approaching<0.65, on_grade_level<0.9, stretching` (`packages/scoring/src/mastery.ts:14-28`). Update: `target = accuracy − min(0.15, 0.04*hints + 0.05*scaffolds)` (abandoned → decay toward `min(before,0.5)`); `moveMasteryScore = before + (target-before)*0.25` (EWMA, 25%/response) (`mastery.ts:44-58`). `learning-svc/web-mastery-writer.ts` tracks per-skill confidence (init 0.6, `+0.05`/update).

### Adaptive baseline (IRT) — `packages/adaptive-baseline/src/index.ts`
2-PL: `P(correct|θ,item) = 1/(1+exp(-a(θ-b)))`; θ update `θ += K·a·(correct-p)` with `K=0.4`; Fisher info accumulator; **stop** when `n≥6 && SE≤0.35` or `n≥20`. Item selection has a **frustration ceiling** (2 wrong→cap θ+0.5; 3+→θ+0.25). Outputs a `LearningProfile {modalityFit, processingSpeedMs, frustrationRate, attentionRunLength, thetaPlacement, frustrationTolerance(low≥0.4/moderate≥0.15/high)}` plus per-subject θ (≥4 items).

### Decision-trace mapping (what the new store should capture)
The legacy code already gives you both halves: the **tutor-turn trace** (`tutor_decision_traces`) and the **profile-recommendation outcome** (`profile_recommendations_v2` + snapshots). A unified trace `{signal, profile, rule(+confidence), action, outcome}` maps to:
- **signal** ← `LearnerSignal {source, metric, value, weight, metadata}`.
- **profile** ← brain `functioning_level_profile`, `mastery_levels`, `active_accommodations`, delivery level.
- **rule(+confidence)** ← the matched candidate type + threshold + `confidence = 0.5+0.1·matched` (or, for tutor turns, the `decision` string + `rung`).
- **action** ← `ProfileRecommendationType` proposedValue (or the `AgentWireAction` in `tutor_decision_traces.action`).
- **outcome** ← `status`/`appliedAt` + `profile_recommendation_snapshots.before/afterJson` (or the SessionMachine `effect`/accept-reject in the trace).

---

## 4. AI/LLM integration (`ai-svc`, Python)

### Provider / SDK
**LiteLLM** as a unified gateway (`services/ai-svc/src/ai_svc/services/llm_gateway.py:4 import litellm`). Model chain `MODEL_PRIORITY = [anthropic/claude-opus-4-7, anthropic/claude-sonnet-4-6, anthropic/claude-haiku-4-5, gemini/gemini-3.0-pro, openai/gpt-5.5]` (`:11-17`) — **Anthropic Claude is the primary/default**, with Gemini/OpenAI failover. Main call: `async generate_completion(system_prompt, user_prompt, temperature=0.7, max_tokens=2000, preferred_model=None, model_chain=None, tenant_id=None, response_format=None) -> dict` (`:130-223`), returning `{content, model, prompt/completion/total_tokens, cost_cents, cache_hit, cache_read_tokens}`. Specifics: **Anthropic prompt caching** (`cache_control: ephemeral` on system, `:46-84`); **temperature suppressed for opus** (`MODELS_WITHOUT_TEMPERATURE`, `:24-26`); `response_format` passthrough for JSON mode; loop-over-chain failover (`:160-223`). `generate_chat_completion(...)` (`:226-305`) supports multi-turn/streaming. Each call emits a one-line JSON cost log (`_log_completion`, `:105-127`) and per-tenant **budget cap** check before every call (`budget_caps.py`: default $80/day, warn $40, raises `BudgetExceeded`).

### Prompt construction
`services/prompt_builder.py` `build_tutor_system_prompt(...)` (`:153-313`) layers: persona base from `TUTOR_PERSONAS[sku]` → functioning level + interaction mode → mastery → accommodations → sensory profile → IEP goals → curriculum alignment/focus → DAPE motor goals → subject strategy → scaffolding instructions (by attempt count + mastery trend) → language profile (bilingual for Lingua) → surface-tool protocol → **language directive pinned LAST** for adherence. `prompts/tutor_personas.py` holds the 14 `ADDON_TUTOR_*` personas + `FUNCTIONING_LEVEL_ADAPTATIONS` (`:265-301`) per level.

### The agent turn endpoint and loop (ai-svc side)
`agent/loop.py` `run_turn(req: AgentTurnRequest) -> TurnResult` is an **LLM-tool-using loop** (not a fixed pipeline): input carries `persona_context`, `observation`, `allowed_actions`, `allowed_tools (ToolSchema[])`, `token_envelope`, `model_tier`; output `TurnResult {kind: action|tool_request|fallback, action, tool_calls, fallback_reason}`. The model must reply with exactly one JSON object (`{"action":{...},"rationale":...}` or `{"tool_calls":[...]}`). Safeguards: token-envelope check, `MAX_TOOL_ROUNDTRIPS=3`, quality gate on learner-visible text, one validation-retry then fallback. **Model tiering** (`agent/tiering.py`): `decision→[haiku, gemini-pro]`, `teach→[sonnet, haiku, gemini-pro]`, `plan→[opus, sonnet]`; `TIER_MAX_TOKENS {decision:500, teach:1200, plan:2500}`. Actions defined in `agent/actions.py` mirror the SDK vocabulary (advance/remediate/switch_modality/insert_scaffold/offer_break/end_early/present_surface/say).

### Guardrails in the generation path
- **quality_gate.py** `run_quality_gate(...)` (`:127-214`): four gates — **safety** (10 regex categories: violence/self-harm/sexual/hate/bullying/etc.), **PII** (SSN/phone/email/CC/IP/address, masked before storage), **readability** (grade-calibrated avg words/sentence + word length, pass `≥0.5`), **compliance** (low-verbal levels: ≤2000 chars/≤3 long sentences; sensory caps on exclamation marks). Output `{passed, score, gates[]}`.
- **scaffold_enforcer.py** rejects/rewrites output violating the level: `RULES` per level cap stem/option length and option count and require emoji (e.g. NON_VERBAL: max_stem 60, max_options 2, emoji required); **PRE_SYMBOLIC short-circuits the LLM** entirely and returns a curated observation checklist.
- **moderation_client.py**: circuit breaker — ≥5 high-severity flags (conf ≥0.9) in 10 min disables a model 30 min, alerts admin via comms-svc.
- **responsible_ai_client.py**: flag-gated, POSTs to responsible-ai-svc in **WARN (non-blocking)** mode, 2s timeout, never fails generation.

### IEP drafter (`services/iep_drafter.py` + `routes/generate.py`)
Pydantic output schema (`iep_drafter.py:42-76`): `IepDraftGoal {domain, goalText(10-600), baseline, targetCriteria, measurableCriteria, evidence[]}`, `IepDraftAccommodation {type, description, frequency, rationale, priority(1-5)}`, `IepDraftService {serviceType(SPED/SLP/OT/PT/COUNSELING/ABA/BEHAVIOUR_SUPPORT), minutesPerWeek(≤600), frequency, location, rationale}`, wrapped in `IepDraftPayload {summary, goals(3-24), accommodations(1-12), services(0-8), risks[]}`. `build_iep_draft_prompt(...)` (`:132-251`) consumes parent_assessment + learning_profile (theta/processing/frustration) + domain_scores + iep_context; the **system prompt enforces decision-support only**: never invent diagnoses, tag every recommendation with rationale, SMART + measurable criteria mandatory (e.g. "4 of 5 trials across 3 sessions"), cap service minutes 300/week/type, risk-flag thin evidence. `validate_iep_draft(...)` (`:257-293`) does Pydantic + whitelist checks. Routes: `POST /parse-iep` (parse an existing IEP doc → goals/accommodations/disability_categories/recommended_functioning_level), `POST /draft-goal` (single SMART goal), `POST /iep/draft` (full draft from baseline; `response_format={"type":"json_object"}`, one repair retry, WARN-mode RAI, `AI_MOCK` short-circuit for smoke tests).

### Content generators
`baseline_generator.py` builds adaptive-baseline prompts (IEP + caregiver + teacher blocks). `advanced_content_generators/{math,ela,science,world_language}_generator.py` are **deterministic StagePlan scaffolds (no LLM)** that select surface types by topic (geometry→geometry_workspace, fractions→number_line, reading→reading_annotation) and apply profile adaptations.

---

## 5. Reusable patterns to PORT + agentic assessment

### Port these data structures / contracts (high value, low risk)
- **`TutorDefinition` + `defineTutor` + `validateTutorDefinition`** (`packages/tutor-sdk`) — a clean, JSON-serializable, signable persona/capability/policy contract with a per-functioning-level action policy. This is the single best artifact to carry over verbatim.
- **`tutor-surface-protocol`** — the typed command set a tutor emits to render on a learner surface (`open_scratchpad, show_geometry/graph/number_line/manipulative, show_reading_annotation/science_diagram, collect_answer/drawing, highlight_object, update_label, save_snapshot`) with accessibility specs. Decouples "what to show" from rendering.
- **The Brain Clone state shape + XAI record + approval/teach-gate** (`clone_pipeline.py`, `approval_contract.py`) — `assert_can_teach` as the explicit gate between AI inference and instruction is a strong safety pattern; the per-decision `reasoning + source` XAI record is reusable for transparency/compliance.
- **`pedagogy` pure strategies** and **`packages/scoring` mastery model** — deterministic, unit-testable; portable as-is.
- **`adaptive-baseline` IRT** (2-PL + SE stop + frustration ceiling) and **subject-brain `SubjectBrain` interface** (context + optional 3PL item loop + qualitative bands) — clean ability-estimation + per-subject planning.
- **The two trace/outcome tables** — `tutor_decision_traces` (per agent turn) and `profile_recommendations_v2 + snapshots` (per profile change with before/after). Together they already are a decision-trace store; unify them into one schema for the new repo.

### Port these orchestration patterns
- **The agentic tutor loop** (`tutor-svc/agent/orchestrator.ts`): least-intrusive-action policy, **read/domain/write/memory tool tiers**, 3-roundtrip cap, **per-session write/memory caps persisted in session state**, **structural guard (SessionMachine.proposeTransition)** as a hard post-LLM check, tool failures→`{error}`, and a **decision trace on every turn**. This is production-grade agent scaffolding.
- **The degradation ladder** (`packages/tutor-runtime/agent-ladder.ts`): `full → checkpoint → deterministic`, dropping on p95 latency >1500ms / ≥2 failures / token exhaustion. "Agentic is never load-bearing" — excellent reliability pattern.
- **Model tiering + budget caps + provider failover** (`ai-svc tiering.py`, `budget_caps.py`, `llm_gateway.py`) and the **layered guardrail stack** (quality_gate → scaffold_enforcer → moderation circuit-breaker → WARN-mode RAI).
- **Signal→rule→confidence→approval pipeline** (`recommendation-svc`) with role-weighted evidence and reversibility/IEP-impact flags.

### How "agentic" is it, really?
- **Profile/adaptation layer (brain-svc, recommendation-svc, pedagogy): rule-based, not agentic.** Threshold matching, IRT, EWMA, SM-2, fixed-formula confidence, human approval. LLM use here is narrow and **tightly guarded** (curriculum codes validated against a catalogue; analysis is summary-only). This is the right design for a compliance-sensitive K-12 profile.
- **Tutor turn layer (tutor-svc + ai-svc): genuinely LLM-tool-using, but bounded and reactive — not planning.** The model picks ONE next action per observation from a fixed vocabulary, can call read/domain/write tools across up to 3 roundtrips, and is overruled by a deterministic state machine and a degradation ladder. There is **no multi-step planner, no goal decomposition, no self-reflection/critique loop, no lookahead**; tier `plan` exists but is used for one-shot drafting (IEP), not in-session planning.

### Where to strengthen it into a stronger agentic orchestrator
1. **Add a planning tier in-session**: today each turn is myopic (one action from one observation). A lightweight planner could maintain a session goal (e.g. "get this skill from `approaching`→`on_grade`") and sequence beats/scaffolds toward it, with the existing ladder as the safety net.
2. **Close the learning loop on traces**: `tutor_decision_traces` records `{action, decision, rung, rationale}` but nothing consumes it to improve policy. Feed accepted/rejected/fallback outcomes back into action selection (or offline policy tuning).
3. **Unify the two decision stores** (`tutor_decision_traces` + `profile_recommendations_v2`) under one `{signal, profile, rule(+confidence), action, outcome}` schema so per-turn micro-decisions and per-profile macro-decisions are queryable together — directly enabling the requested decision-trace store.
4. **Make subject-brain a first-class agent tool**: it is currently a side fetch; expose `get_subject_context`/`select_next_item` as agent tools so the model can actively pull skill/misconception planning mid-turn rather than relying on pre-seeded context.
5. **Normalize functioning-level enums** (5 canonical vs subject-brain's 6) and the dual TS/Python persona definitions (SDK `TutorDefinition` vs ai-svc `tutor_personas.py`) — today they're kept in sync by parity tests; a shared source-of-truth or codegen would reduce drift risk.
6. **Promote confidence beyond a count heuristic** (`0.5+0.1·n`) to evidence-quality-weighted (the role weights already exist; use them in the confidence, not just the sufficiency check).

---

### Key file index
- Brain orchestrator/state: `services/brain-svc/src/brain_svc/services/clone_pipeline.py`, `routes/brain.py`, `contracts/approval_contract.py`, `services/curriculum_engine.py`, `services/llm_gateway.py`, `routes/analysis.py`, `models/schemas.py`.
- Tutor agent loop: `services/tutor-svc/src/agent/orchestrator.ts`, `agent/tools.ts`, `agent/write-tools.ts`, `agent/memory.ts`, `routes/agentSession.ts`, `lib/dape.ts`, `lib/rai-gateway.ts`, `modes/registry.ts`, `content-packs/*.pack.ts`.
- Tutor contracts: `packages/tutor-sdk/src/{types,defineTutor,agent-policy,validate}.ts`, `packages/tutor-runtime/src/agent-ladder.ts`, `packages/tutor-surface-protocol/src/{types,index}.ts`, `packages/level-transforms/src/index.ts`.
- Subject brains: `services/subject-brain-svc/src/services/{types,math-subject-brain,misconception-store,profile-adaptations}.ts`, `src/brains/*/index.ts`, `src/routes/subject-context.ts`.
- Adaptation: `services/recommendation-svc/src/services/{recommendation-generator,recommendation-policy,progression-candidates,observation-signal-transformer,types}.ts`, `packages/pedagogy/src/strategies/*`, `packages/scoring/src/mastery.ts`, `packages/adaptive-baseline/src/index.ts`, `services/learning-svc/src/services/mastery-signal-emitter.ts`, `services/problem-session-svc/src/services/recommendation-signal-emitter.ts`.
- AI/LLM: `services/ai-svc/src/ai_svc/services/{llm_gateway,prompt_builder,quality_gate,scaffold_enforcer,moderation_client,responsible_ai_client,budget_caps,iep_drafter}.py`, `agent/{loop,actions,tiering,prompts}.py`, `prompts/tutor_personas.py`, `routes/generate.py`.
- Stores: `packages/db/src/schema/learning.ts` (`tutor_decision_traces`, `tutor_session_evidence`, `tutor_memories`), `packages/db/src/schema/recommendations-v2.ts`.
