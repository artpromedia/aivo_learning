# Homework Helper backend: Gate A design note (HW-1 to HW-6)

Base: `main` at `56b88a03` (2026-11-06). Branch: `claude/wizardly-einstein-3brs3b`.
Owner decisions HW-D1 to HW-D5 (2026-11-06) apply throughout.

This note is the Gate A design for all six backend prompts. **This PR
implements HW-1 and HW-3 in full, plus the parts of HW-2 and HW-4 that sit
on the same code.** The rest (section 4) is designed here and left for
follow-up PRs. No merge, deploy, flag, secret or console change is made. Gate B
comes before merge.

All tests use synthetic learners and synthetic images. Nothing here was run
against live services or a real model.

## 1. What this PR changes

### HW-1: make homework work at all

| Step | Done | Where |
|---|---|---|
| a. Model choice | Bake-off harness and candidate list; **the owner picks the model**. No registry entry until then. | `ml/evals/homework_ocr/` |
| b. Serving | No new service. The reading model is the reserved family member **`aivo-vision`** ("OCR/diagram understanding for worksheets", MODEL_FAMILY_PLAN.md), served through the existing **model-serving-svc gateway**: workload auth, kill switch, admission bounds, binding, scorecard and runtime egress check. That gateway already carries bounded inline images to private vLLM runtimes (ml/runtime adapter). The Helm overlay is disabled by default; the runbook is included. | `infra/helm/aivo-service/overlays/aivo-vision-ocr.disabled.yaml`, `docs/runbooks/homework-ocr-aivo-vision.md` |
| c. Wiring | ai-svc `/ocr` calls only `aivo-vision` via the gateway (`vision/aivo_ocr.py`). The hosted vision chain is gone from this path. Post-processing has **one home**: ai-svc `vision/ocr_postprocess.py` (a port of homework-svc `latex.ts` plus the splitter). homework-svc's copy goes with its orchestrator in HW-2. **Google Vision and AWS Textract engines deleted**; local Tesseract stays opt-in until the bake-off decides. | `services/ai-svc/src/ai_svc/vision/*`, `services/homework-svc/src/services/ocr/engines/` |
| d. Low confidence | Each problem has `confidence`, `confidence_source` (`runtime` from the OCR runtime's per-line scores, else a deterministic `heuristic`) and `needs_confirmation`, set when below `AIVO_OCR_CONFIRM_THRESHOLD` (default 0.75 until the bake-off). The upload response gives `needsConfirmationCount`. | `ocr_processor.py`, tutor-svc upload |
| e. No swallowed failure | Typed `OcrFailed`: `ocr_unavailable` / `ocr_unreadable` / `ocr_unsupported_file` / `ocr_refused`, each with a plain-language message. tutor-svc answers `homework_ocr_failed` with `ocr.{code,retryable,message}` and `actions: ["retry","type_instead"]`. No assignment is created on failure. | `routes/homework.py`, tutor-svc `homeworkOcrFailure` |
| f. Tests | Stubbed gateway with synthetic printed, handwritten, math, low-confidence and failure images. A test that the path never calls a non-Aivo endpoint. The human-run accuracy eval is `run_eval.py`. | `services/ai-svc/tests/test_homework_ocr_aivo.py` |
| g. Diagrams | Not in this PR (as specified). | n/a |
| 2. Missing profile | `fetchBrainContextDetailed` state is kept. Anything but `usable` is taught at **SUPPORTED** (never lowered below it; a more-supported approved level is kept). `profileState` is `approved` / `stale` / `unavailable`, sent to ai-svc (`profile_state`) and the client. | `tutor-svc lib/brain.ts`, ai-svc `_effective_functioning_level` |
| 3. Classroom Sync companion | Rows are written as `{id, number, original, prompt, subject?}`. tutor-svc and ai-svc readers also accept `prompt`. A test runs from companion creation to the web reader predicate. | `homework-svc routes/homework-sessions.ts` |
| 4. "Other" subject | Falls back to the neutral `HOMEWORK_GENERAL` persona, never Math. | tutor-svc, ai-svc `tutor_personas.py` |
| 5. Bridge-back | `surface="homework"` renders the class focus as background only ("never steer the student away from it"). Lessons keep their wording. | `prompt_builder.py` |

**Upload status compatibility.** Every OCR failure keeps tutor-svc's existing
**502**, because the shipped web and mobile clients map exactly that status to
the "couldn't read this photo" screen. 503 would read as "service missing" and
422 as nothing. The typed reason is in the body for HF-1. Tenant (400) and
budget (429) refusals keep their own status.

**Image-only PDFs** are refused as `ocr_unsupported_file`, so the client asks
for a photo or typing. They are never sent to a hosted model. Pasted text and
PDFs with a text layer need no model.

**Curriculum uploads** (`ai-svc routes/curriculum.py`) share `process_ocr`, so
their images also go only to `aivo-vision`. They were failing for the same
reason before.

### HW-3: a governed, minimised learner context (complete)

- **`HomeworkLearnerContext`** is built in tutor-svc per upload and per turn
  (`src/lib/homework-learner-context.ts`). It is the only learner data sent to
  ai-svc adapt and chat. The keys are an allowlist enforced fail-closed:
  - `learner_id` and `tenant_id`, for accounting only;
  - `profile_revision_id` and `profile_state`;
  - `functioning_level_profile.level`;
  - `access_settings` (presentation only, H-2): response method, communication
    mode, AAC, read-aloud, extended time, breaks, sensory;
  - `access_plan`, the governed per-subject plan from the instructional context;
  - `active_accommodations` (labels);
  - `sensory_profile` (scalar settings only);
  - `delivery_band` `{band, source: subject|aggregate|none}`;
  - `instruction_language`;
  - `interest_profile` (slugs, scores and blocked flags);
  - `curriculum_focus` (background only).

  It **never** includes parent notes, episodic memory, disability signals, the
  IEP profile or narrative, mastery, name, date of birth or diagnoses. A route
  test sends a brain row that holds all of these and fails if any other key,
  or any of those values, is sent.
- **ai-svc** reads the plan from the learner context, else from the
  instructional context (`homework_presentation.homework_access_plan`). It:
  - renders the plan into the chat prompt and passes it to the **quality gate**
    (which got `None` before);
  - renders the plan and the **instruction language** into the **adaptation
    prompt**, and the plan's `choiceCount` caps choices.
- **Step contract** (`services/homework_presentation.py`). The plan, or failing
  that the per-subject band and level, gives:
  - a step size (micro, small or standard), which sets the sentence and
    question limits;
  - for AAC, partner, switch, eye-gaze or touch responders, exactly the plan's
    `choiceCount` numbered choices.

  A reply that breaks the contract is **regenerated once** with a correction,
  and is still held to answer-withholding. `presentation.outcome` reports
  pass, rewrite or violated, never hidden.
- **Breaks on a cadence.** The cadence follows `breakPolicy`: frequent is 5
  minutes, standard 10, minimal on request only. tutor-svc marks `break_due`
  from the session start or the last break prompt (stored in
  `runtimeState.lastBreakPromptAt`). ai-svc then asks for one gentle break
  sentence, and the response carries `breakPrompt` for HF-2.
- **Hint ladder keyed to the plan** (`deriveRung` policy):
  - `hintPolicy: immediate` skips the re-read rung;
  - `examplesRequired ≥ 1` brings the parallel worked example straight after
    the first hint;
  - higher support (SUPPORTED and above) reaches the example after 2 hints
    instead of 3;
  - K-2 bands stay at the stricter default.

  The policy applies **only with an approved profile**: the SUPPORTED fallback
  is a presentation default, not an assessed need. No rung states the answer.
- **Profile change mid-assignment.** When the fingerprint or revision moved,
  tutor-svc **re-adapts** under the current profile and updates the
  assignment. The response carries `readapted` and the new `adaptedProblems`,
  so the screen and the chat use the same text. A failed re-adaptation keeps
  the original-text fallback and reports `adaptationStale: true`.
- **Behaviour tests** (`services/ai-svc/tests/test_homework_profile_behaviour.py`):
  - an AAC/partner plan gets exactly its choice count, and wrong counts are
    regenerated;
  - break-due turns produce a break prompt;
  - grade 2 and grade 7 get different step sizes, and the same reply is
    accepted at 7 but regenerated at 2;
  - an unavailable profile gets SUPPORTED;
  - "other" gets the neutral persona;
  - the class focus is background only.
- **Eval harness for humans**: section 4.3 (it needs the deployed models).

### Also in this PR, from HW-2 and HW-4

- HW-2 step 2, partly: the ai-svc hand-off that POSTed `profile: {}` to
  homework-svc without credentials after every adaptation is **deleted**.
- HW-2 step 3: homework-svc's `FunctioningLevel` now uses the platform enum
  (`STANDARD`, `SUPPORTED`, `LOW_VERBAL`, `NON_VERBAL`, `PRE_SYMBOLIC`).
  `DEVELOPING`, `GRADE_LEVEL` and `ADVANCED` are deleted; nothing read them.
- HW-4 step 1: replies use the learner's instruction language from
  `language_profiles` (preferred, then primary). The device locale is only the
  fallback.
- HW-4 step 5: worksheet redaction runs before storage and before any later
  model call. It removes labelled name, teacher, parent and school fields,
  emails, phone numbers and street addresses. Names inside a word problem are
  kept. The response carries counts only.

## 2. Deletions in this PR

- `services/homework-svc/src/services/ocr/engines/google-vision.ts` (HW-D1)
- `services/homework-svc/src/services/ocr/engines/textract.ts` (HW-D1). The
  shared production env carries AWS credentials for object storage, which was
  enough for this engine to register and send homework photos to AWS.
- Their tests in `engines.test.ts`. They are replaced by tests that hosted
  credentials register **no** engine.
- ai-svc `_self_regulation_hub_enabled` and `_forward_to_homework_svc` (HW-D5).
- homework-svc `DEVELOPING`, `GRADE_LEVEL` and `ADVANCED` functioning-level names.

`VISION_MODEL_PRIORITY` stays in `llm_gateway.py`, because the generic
capability report and the pricing registry test still read it. It is no
longer used by any OCR path, and the capability report now says OCR's hosted
egress is none.

## 3. Wire contracts (additions)

**ai-svc `POST /api/ai/homework/ocr`, 200.** It adds these fields:

- `problems[].confidence`, `confidence_source` and `needs_confirmation`;
- `engine_version`, `deployment_id`, `model_version`;
- `confirm_threshold`, `needs_confirmation_count`;
- `redactions`, as counts.

**Errors** are `503 {detail: {error: {code: "ocr_unavailable", retryable,
reason, message}}}` and `422` for `ocr_unreadable`, `ocr_unsupported_file` and
`ocr_refused`.

**ai-svc `/adapt` and `/chat` requests** add `profile_state` (both) and
`functioning_level` (adapt only). `brain_context` is now the HomeworkLearnerContext.

**ai-svc `/chat` response** adds:

- `presentation {step_size, step_size_source, choice_based, choice_count, enforced, outcome}`;
- `break_prompt`;
- `profile_state`.

**tutor-svc `POST /api/tutors/homework/upload`.**

- 200 adds these `assignment` fields: `needsConfirmationCount`,
  `confirmThreshold` and `profileState`.
- 200 also adds `learnerContext`, a presentation-only view.
- Failure is 502 `{code: "homework_ocr_failed", ocr: {...}, actions}`.

**tutor-svc `POST /api/tutors/homework/session/:id/message`, 200.** It adds:

- `profileState` and `learnerContext`;
- `breakPrompt {due, cadenceMinutes}`;
- `presentation`;
- `adaptationStale`, plus `readapted` and `adaptedProblems` when it re-adapted.

## 4. Designed here, implemented in follow-up PRs

### 4.1 HW-2: one homework path

1. Typed and voice homework call tutor-svc `/api/tutors/homework/upload` with
   `textInput`, then the same session screen. `HOMEWORK_TEMPLATE` stays as a
   **practice demo outside homework mode** (proposal), and
   `/learner/stage?mode=homework` stops selecting it. The web BFF route change
   is a Devin and Claude joint item (HF-1 step 4).
2. Classroom Sync intake keeps homework-svc's eligibility checks. It then
   calls tutor-svc to create the assignment, so the `/adapt` step runs and
   `objectiveIds` survive (HW-5 step 4). The focus and break signals
   (`focus-monitor.ts` thresholds) move into tutor-svc's message route as
   server-side observations. To delete: `homework-step-engine.ts`,
   `self-regulation-recommender.ts`, the `/:id/step` and `/:id/focus-check`
   routes, the OCR orchestrator, `latex.ts`, `subject-detect.ts` and
   `homework-ocr.ts` (after the companion splitter moves), plus their tests.
3. `HomeworkHelperClient.tsx` deletion is coordinated with Devin HF-4.
4. Path B's input-only answer-seeking regex is replaced by running
   answer-withholding on the reply (HW-4 step 3) when Path B goes away.

### 4.2 HW-4: language, safety and the answer policy

- **Step 2, localise the safety screen.** The patterns and the reply go into
  10 locales in `packages/aivo-intelligence-contracts/src/learner-safety.ts`.
  The English rules stay byte-identical. Non-English patterns are additive and
  need a native-speaker safety review before merge, so they are not drafted by
  a model in this PR.
- **Step 3.** `guardChildReply` already runs on every Path A reply. Path B is
  covered by 4.1 step 4.
- **Step 4, show-answer policy (HW-D2).** A new
  `homework_answer_policies (assignment_id, allow_show_answer, set_by, set_at, reason)`
  table, with migration 0385 and a reviewed down migration. A parent or
  teacher `PUT` sets it after an authorisation check, default off. It is never
  readable or writable with a learner token. It is enforced server-side: only
  when it is on may a `reveal` rung exist, and every change writes
  `TUTOR_HOMEWORK_ANSWER_POLICY_SET` to the audit log.

### 4.3 HW-3 eval harness (human-run)

A fixed set of synthetic problems is run across synthetic profiles (AAC,
partner, grade 2 and grade 7, unavailable, Spanish). It is scored on:

- reading level, using the existing readability gate;
- step size, using `check_step_contract`;
- staying in the instruction language;
- withholding, using answer-withholding/1.

It lives in `services/ai-svc/tests/agent_quality_eval/` style: it self-skips
without the models, and results are recorded only from real runs.

### 4.4 HW-5: link homework to the curriculum

1. Subject vocabulary goes to the 16 curriculum `SubjectId`s. The detector
   adds the ten missing subjects, and each routes to its persona (14 already
   exist in `tutor_personas.py`; history maps to social-studies).
2. Per-problem skill resolution reuses `resolveTopicToSkill` or curriculum-svc
   `/api/curriculum/lookup` against `SERVING_GRAPHS`, within the band ±1. It
   outputs `{graphSkillId, standardCode, confidence, resolution}`. Below the
   threshold the problem stays `unresolved` and help stays at subject level.
   Draft graphs are excluded.
3. Migration: `homework_problem_skills (assignment_id, problem_number,
   graph_skill_id, standard_code, resolution, confidence)`. It is additive, so
   old rows read as unresolved.
4. Assignments: in Classroom Sync, objectiveIds lead to skillRefs and then to
   graph skills on the assignment row. integration-svc fills `standardIds`
   from skillRefs and frameworkRefs.
5. Grounding: `homework_context.skill` carries the description, the evidence
   statements, the D-25 grounding passages and the lesson representation.
   Homework is added to the curriculum-grounding policy for `hint` tasks.
6. Position and prerequisites: the tutor is told whether the problem is
   below, at or above the band. At the scaffold rung it fetches
   `/skills/{id}/path` and steps back to the nearest prerequisite the learner
   hasn't shown.

### 4.5 HW-6: write-back and closing the loop

- **Ledger.** Each attempt sends `skillCode = graphSkillId`, the rung reached
  and the outcome. Enabling it is an operator flag, documented but not flipped.
- **Assisted mastery evidence (HW-D3).** The weight falls with each rung:
  reread 0.5, prompt 0.35, scaffold 0.2, review 0.5, and adult help counts
  half. Assisted evidence alone is **capped below the mastered threshold**,
  with tests for the weights and the cap.
- **Dormant mastery publisher.** The homework-svc publisher, which overwrote
  mastery with subject-level values, is deleted with HW-2, along with the web
  `homeworkEvents.ts` consumer.
- **Recommendations.** The struggle rule (proposal): three or more problems
  on one skill that reach scaffold within 14 days create an adult-approval
  recommendation in recommendation-svc. Once approved, it becomes a planner
  candidate for the skill or its prerequisite.
- **Adult read models.** Per session: skills practised (readable names), the
  support needed and any recommendation raised. They go through the BFF
  allowlist.

## 5. Operator steps (human; none done here)

1. Run the bake-off and have the owner pick the model and the threshold
   (`ml/evals/homework_ocr/README.md`).
2. Add the registry record, runtime, binding and config
   (`docs/runbooks/homework-ocr-aivo-vision.md`). Until then, photos get a
   typed `ocr_unavailable` and typing still works.

## 6. Checks run on this branch

- **ai-svc:** `pytest tests`: 2,187 passed, 15 skipped. `ruff check src tests`
  is clean, and `mypy` (pinned 2.3.0) reports no issues.
- **tutor-svc:** `tsc --noEmit` is clean. `tsx --test tests/*.test.ts`: 1,283
  tests, 0 failed. This needs `@aivo/audit-svc` built, as the e3 suite imports
  its dist.
- **homework-svc:** `tsc --noEmit` is clean, and `vitest run` gives 121 passed.
- **api-client:** `openapi/tutor-svc.json` and `src/tutor-svc.ts` were
  regenerated (one added 429 response). Unrelated drift in other snapshots is
  left untouched.
- **Not run:** live services, a real OCR model, and the browser or device flows.
