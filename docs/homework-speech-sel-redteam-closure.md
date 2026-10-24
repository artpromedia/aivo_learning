# Homework / Speech / SEL red-team audit — backend closure map

Audit: "AIVO Homework, Speech and SEL red-team audit" (2026-10-23), pinned at
revision `554a741b59969e5c4ea12a3dce8350a3282ed292`. Every finding was
reconfirmed against HEAD before the change. This document maps each finding to
its repair, the tests that pin it, and what remains open (including the
frontend work owned by the Devin workstream, Prompt 3 of the audit pack).

## Finding → change map

### HW-01 (P1) — Typed homework lost the learner's actual question. REPAIRED
- `packages/db` migration `0339_homework_intake_task_text.sql` (+ down):
  additive `homework_intakes.task_text` column; schema in
  `packages/db/src/schema/learning.ts`.
- `services/learning-svc/src/routes/lesson-shell.ts`:
  - intake persists the sanitized typed question in its own untrusted-content
    column (`taskText`) and echoes it in the response for the confirm surface;
  - confirm binds the stored question as `confirmedObjective.objectiveText`
    when the caller states none (an adult's stated objective still wins);
  - `homeworkObjectiveTextOf` now reads `objectiveText` first — before this,
    even a client-supplied objectiveText never reached the stage.
- Tests: `services/learning-svc/tests/hw01-homework-intake-task-text.test.ts`
  (real-Postgres intake→confirm flow + source contracts).
- Frontend (Devin): show the interpreted question (`taskText` in the intake
  response) on the confirm card; a subject-only confirmation is insufficient.

### HW-02 (P1) — Structured task supports excluded from homework mode. PART-REPAIRED
- `lesson-shell.ts`: the cross-subject task-understanding annotation now runs
  in homework mode too. Item-bank binding (`bindTaskSupportStep`) deliberately
  stays lesson-only: binding a random approved practice item would present an
  unrelated exercise as the learner's teacher-assigned question.
- Remaining: safe source-task binding of NOVA-WP / LANG-SENT / LANG-TENSE
  contracts to the learner's own uploaded/typed items needs a per-item task
  record derived from the HW-01 column plus OCR item segmentation — a larger
  design change tracked for the next iteration. Unified subject detection
  across the three detectors (ai-svc, lesson-shell, tutor-svc mapping) is also
  still open.

### HW-03 (P1) — Homework chat lost dialogue and problem context. REPAIRED
- `services/ai-svc/src/ai_svc/routes/homework.py`:
  - the provider call now carries a bounded, injection-screened window of the
    prior dialogue (12 messages / 6000 chars), not only the latest message;
  - the problem summary bound is now 1500 chars/problem within a 12000-char
    budget, and any cut is REPORTED to the model instead of silent (the
    pre-fix clipped at 10 problems × 200 chars, silently);
  - `homework_context.current_problem_number` marks the active item;
  - `homework_context.latest_analysis` (validated recognizer output) reaches
    the model as labelled advisory evidence instead of being dropped.
- `services/tutor-svc/src/routes/homework.ts`:
  - the message route accepts `currentProblemNumber` and resolves the problem
    text SERVER-side from the stored assignment;
  - math-recognizer and science-solver receive the actual problem text (the
    science solver previously received the subject label as its prompt);
  - analysis + current item are forwarded to ai-svc.
- Tests: `services/ai-svc/tests/test_homework_chat_context.py`,
  `services/tutor-svc/tests/homework-evidence-integrity.test.ts`.
- Remaining: a first-class per-item server state machine (understanding /
  representation / attempt / check) with idempotent attempt keys is designed
  in the audit's §B.2–B.3 and not yet built; message grounding no longer loses
  context, but attempt-level state still lives in the homework-svc step engine
  only.

### HW-04 (P1) — Self-reported completion became a mastery score. REPAIRED
- `services/tutor-svc/src/routes/homework.ts`: `writeMasteryUpdate` (which
  posted `masteryScore = round(ratio*100)` under `homework_<subject>` to the
  learning gradebook) is removed. Completion now records participation only
  (session row + audit event). XP remains a participation reward.
- Tests: `homework-evidence-integrity.test.ts` (no gradebook write path
  remains in the route).
- Remaining (operational): historical gradebook rows written with
  `sessionType: "homework"` under skills named `homework_<subject>` are
  unsupported evidence. Reconciliation query sketch (learning-svc gradebook
  store): select rows with `session_type = 'homework'` and skill like
  `homework_%`; mark them `evidence_grade = 'participation_self_report'` (or
  equivalent) in an additive migration rather than deleting them, and exclude
  them from mastery rollups. This needs the learning-svc gradebook owner and
  was not executed here.

### HW-05 (P1) — Adaptation validator accepted corrupted assignments. REPAIRED
- `services/ai-svc/src/ai_svc/vision/homework_adapter.py`:
  `_validate_adaptation_quality` now hard-fails (original problems are served)
  on: missing/duplicate/foreign items (one-to-one source coverage), a source
  quantity (number token) lost from the served text (the audit's "7 apples →
  9 apples" case), and any changed answer-choice set. The pre-fix silent
  truncation of choices to the functioning level's maximum is removed — it
  could drop the correct answer. Length/parent-guide checks stay soft.
- Tests: `services/ai-svc/tests/test_homework_adapter_fidelity.py` (includes
  the audit's exact counterexample).
- Known limit: unit words (km vs miles) with unchanged numbers are not yet
  validated; full unit parsing is follow-up work.

### HW-06 (P1) — Integrity denials were warn-only. REPAIRED
- `services/ai-svc/src/ai_svc/routes/homework.py`: responsible-AI evaluation
  runs with `policy_mode="enforce"`; a denial replaces the reply with the
  deterministic `safe_chat_fallback` before it is returned (`gated: true`).
- `services/tutor-svc/src/routes/homework.ts`: same enforcement at the
  tutor-svc layer (`policyMode: "enforce"`, denial → the exported
  `HOMEWORK_INTEGRITY_FALLBACK` replaces the reply before persist/serve).
- Tests: `test_homework_chat_context.py::test_responsible_ai_denial_is_enforced_not_warned`,
  `homework-evidence-integrity.test.ts`.
- Remaining: the advanced answer-leakage validator still skips when no
  expected answer exists; conservative assistance under unknown answer keys
  (audit §B.8) needs the per-item answer-key evidence from the HW-02/HW-03
  follow-up work.

### HW-07 (P1) — "Pronunciation/fluency" was an order-blind token heuristic. REPAIRED (within the heuristic's honest scope)
- `services/speech-eval-svc/src/routes/evaluate.ts`:
  - non-tokenizable target or transcript (non-Latin scripts, symbol-only
    text) → `state: "unsupported"`, NULL scores, a provenance reason — the
    pre-fix fabricated default of 70 is gone;
  - an empty usable transcript → `not-enough-evidence` (null scores), never
    an all-35 "read poorly" result;
  - fluency is now ordered-alignment (LCS) and insertion-aware: the audit's
    "sat cat the" case scores 35 fluency instead of 95; lost repetitions
    ("I want" for "I I I want") score 65 instead of 95;
  - every 200 response carries a top-level `scoringGrade: "degraded"` so
    `state=live, degraded=false` can never be read as assessment quality.
  - Per-word scores remain transcript-coverage evidence (a word produced
    anywhere still scores 95 on that word); the labels now say so.
- Tests: `services/speech-eval-svc/tests/evaluate-scoring-fidelity.test.ts`
  (all three audit counterexamples).
- NOT done, by design: no acoustic/phoneme scoring was added. Any pronunciation
  claim still requires a validated acoustic path (audit §F.6); this change
  makes the heuristic honest and gated, not clinically valid.

### HW-08 (P2) — SLP trial screen cannot capture audio. NOT CHANGED (deliberate)
- `AUDIO_CAPTURE_AVAILABLE=false` and the refusal to fabricate trials are the
  honest state the audit says to preserve. Wiring real capture →
  consent/turn/generation → evaluation is frontend+backend work scheduled with
  the Devin workstream; do not flip the constant without it.

### HW-09 (P1) — Speech Buddy dropped the governed support profile. REPAIRED
- `services/tutor-svc/src/routes/speechBuddy.ts`: start resolves the approved
  brain profile (`fetchBrainContextDetailed`) and maps it to the buddy's
  levels (`LOW_VERBAL`/`NON_VERBAL`/`PRE_SYMBOLIC` → INTENSIVE); unknown or
  unreadable context resolves to SUPPORTED with a provenance label — never
  silently STANDARD. Exported as `resolveSpeechBuddyFunctioningLevel`.
- `services/tutor-svc/src/lib/aiSvc.ts`: transport carries
  `functioningLevel` + `functioningLevelSource`.
- `services/ai-svc/src/ai_svc/routes/speech_buddy.py`: missing/unrecognized
  level → SUPPORTED (logged), echoed in the start response;
  `services/ai-svc/src/ai_svc/speech_buddy/planner.py`: unknown level falls
  back to the SUPPORTED directive.
- Tests: `services/tutor-svc/tests/speech-buddy-functioning-level.test.ts`,
  `services/ai-svc/tests/test_speech_buddy_functioning_default.py`.
- Remaining: explicit AAC/text modality preference and mid-session profile
  revalidation (audit §F.1–F.2) are not yet modelled in the buddy session.

### HW-10 (P1) — Unqualified Qwen pools. NOT CHANGED (release blocker stands)
- The registry records (`approvedDeploymentEnvironments=[]`, `not_activated`)
  and the serving-ceiling enforcement are preserved as-is. Qualification
  requires real serving evaluations through the existing release process
  (audit Prompt 2 §4) — no code change can supply that evidence, and none was
  faked here.

### HW-11 (P2) — Parent homework visibility. NOT CHANGED (needs contract work)
- The unified, permission-scoped homework summary across the two homework
  stores is a cross-service contract + frontend change (audit §E.5, Prompt 3
  §F). The HW-04 repair removes the false mastery signal that summary would
  have amplified; the summary itself is the next backend deliverable.

## Contract changes for integration and frontend (Devin)

- `POST /api/learning/lesson-shell/homework/intake` response adds `taskText`
  (string|null): the persisted typed question — display it for confirmation.
- `POST .../homework/intake/:id/confirm`: unchanged shape; a confirm without
  `objective.objectiveText` now binds the stored `taskText`.
- `POST /api/tutors/homework/session/:sessionId/message` accepts optional
  `currentProblemNumber` (number|string): the item the learner is working on.
  Responses may carry `integrityGated: true` with `model: "deterministic"`
  when a policy denial replaced the reply.
- `POST /api/tutors/homework/session/:sessionId/complete`: response unchanged,
  but no mastery score is produced anywhere — do not render one.
- `POST /speech-buddy/sessions` (tutor-svc) response now includes
  `functioningLevel` and `functioningLevelSource` from ai-svc.
- `POST /api/speech-eval/evaluate` responses add required `scoringGrade`
  ("degraded") and a new `state` value `"unsupported"` (null scores,
  `provenance.unsupportedReason`). Never present these scores as clinical
  pronunciation measurement; render transcript coverage as such.

## Test evidence (this change, run locally)

- ai-svc: `pytest tests` — 1412 passed, 15 skipped (pre-existing skips).
- tutor-svc: full suite with real Postgres — 1141/1141 pass.
- learning-svc: full suite with real Postgres — 804/804 pass (includes the
  new HW-01 integration tests and migration 0339 applied via `db:migrate`).
- speech-eval-svc: 41/41 pass (6 new fidelity tests).
- `pnpm --filter @aivo/db run db:check:down` — all 357 migrations reversible.
- `ruff check` clean on all changed Python files; `tsc` clean on all changed
  TypeScript packages.

No deployment, live model call, learner data or paid traffic was involved;
synthetic fixtures only.
