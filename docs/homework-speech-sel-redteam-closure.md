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

---

# Round 2 — Value-delivery red-team (2026-10-24) closure map

Audit: "AIVO main + Claude branch: red-team review and value-delivery plan"
(2026-10-24), baselines main `2830e8fe`, branch `a8a0020d`. Prompt A items
closed here; Prompt B is the Devin workstream. Every reproduced counterexample
from the audit's local execution record is now a regression test.

## Closed in this round

### C0.1 — Combined candidate
Main (`2830e8fe`, the vocabulary-twin test-import fix) is merged into the
branch; the candidate carries both main's fix and all branch repairs.

### G02 — The task no longer shrinks or mismatches (REPRODUCED → repaired)
- ONE bound (`HOMEWORK_TASK_TEXT_MAX = 4000`) governs intake persistence,
  confirmation and stage resolution in learning-svc. The audited chain
  (persist 732 → confirm 400 → stage 300, essential condition lost) is gone;
  the 732-char case is a real-Postgres regression test.
- ai-svc homework chat renders the CURRENT item FIRST with its own 4000-char
  budget; a long worksheet can no longer exhaust the summary before question
  20, and any per-item cut is reported in place (`…[TRUNCATED …]`), never
  silent. Tests: question 20 of 20, >1500-char current item, >4000-char cut.
- ONE shape adapter on each side (`normalizeHomeworkProblem` in tutor-svc,
  `_problem_entry_fields` in ai-svc) resolves adapted rows
  (`problem_number/adapted/original`), raw OCR rows (`number/problem_text`)
  and bare-string fallbacks to the same item identity — the audited
  "raw OCR number=7 not found" case is a regression test on both sides.
- NOT yet done (open, by design): stable server-minted item IDs with
  versioned task revisions and segmentation/fetch for over-budget content —
  the full C1 runtime remains the next backend iteration.

### G03 — Domain-aware adaptation fidelity (REPRODUCED → repaired)
`_validate_adaptation_quality` now also enforces, for math/science:
- SIGNED quantities: "x = -3" → "x = 3" fails; "negative 3" spelled out passes.
- number+unit pairs: "5 km" → "5 miles" fails; "5 kilometres" passes.
- operation classes: "Subtract 3 from 7" → "Add 3 and 7" fails; "take 3 away
  from 7" passes. ELA subjects are exempt from the operation-class check
  (legitimate rewrites drop these words).
All three audited counterexamples are regression tests. These remain
deterministic structural checks; semantic equivalence beyond them still needs
qualified review (documented limit).

### G06 — Required policy availability (REPRODUCED → repaired)
Both ai-svc and tutor-svc now expose explicit outcomes
(`policy_outcome`: pass | deny | unavailable | not_applicable):
- deny → the reply is replaced (unchanged from HW-06).
- unavailable (flag ON, evaluator failed/timed out) → NOT an implicit pass:
  the versioned local validator `homework-local-leakage/1` enforces the
  known answer-handing patterns; the audited "The answer is 42" outage case
  is now gated and is a regression test.
- not_applicable (flag off) → reported, never laundered as a pass.
The outcome and enforcement source ride in the API response and the stored
transcript metadata (frontend contract below).

### G07 — Speech tool transport + score-quality metadata (REPRODUCED → repaired)
- `score_pronunciation` no longer accepts model-supplied audio. The turn
  route (`/api/tutor/agent/session/:id/turn`) validates an optional
  `voiceCapture { audioBase64, mimeType, sessionId, turnId, captureGeneration }`
  from the AUTHENTICATED request and threads it (plus the learner's verified
  Bearer authorization) through the orchestrator to the tool, which forwards
  the capture identifiers and `x-aivo-learner-authorization` the live ASR
  contract requires.
- The tool output now preserves `state`, `scoring_grade`, `scoring_method`,
  `unsupported_reason` and carries an explicit not-clinical note whenever the
  grade is degraded — `degraded=false` can no longer masquerade as quality.

### G08 — Communication mode + mid-session revalidation (partial → extended)
- The governed `communication_mode` (verbal / low_verbal / aac / nonverbal /
  mixed) now travels tutor-svc → ai-svc → session → planner, with explicit
  AAC/low-verbal directives (choices to pick, extra response time, never a
  speech demand). Unknown modes serve "mixed", never a speech-only demand.
- Mid-session profile revalidation: tutor-svc re-resolves the governed level
  on EVERY turn (HTTP and WS) and sends `expectedFunctioningLevel`; ai-svc
  ends the session safely with `profile_changed` (409) on mismatch instead
  of continuing on stale supports. WS clients receive
  `session_ended { reason: "profile_changed" }`.
- Still open: full access-plan fields (prompt length, processing time,
  sensory/pacing) and consent-revision revalidation beyond the level.

### G01 (restore certification hold) — empty-table baseline (repaired in source)
`infra/backup/verify-restore.sh` accepts a required table that restores
EMPTY only when the trusted BACKUP-TIME baseline (`RESTORE_TABLE_BASELINE`,
"table:count;…", provisioned through the same reviewed drill ConfigMap as
the sentinels) records 0 for it — the correct outcome for a source database
whose `iep_profiles` genuinely holds 0 rows. A ZERO baseline must carry a
not-after evidence window (`table:0:<RFC3339Z>`, e.g.
`iep_profiles:0:2026-11-21T00:00:00Z`): empty is accepted only while the
DRILLED BACKUP's own timestamp falls inside the window, so a stale "0" fails
closed once backups outlive its evidence instead of silently excusing an
incorrectly empty restore after the source gains rows. A non-zero baseline
still fails an empty restore (the baseline can accept legitimate emptiness,
never excuse lost data); sentinel/integrity/signature/freshness checks are
unchanged. The promotion gate (`verify-restore-receipt.mjs`) RECOMPUTES the
window itself from the receipt (`baselineNotAfter` vs
`backup.timestampStop`) rather than trusting `emptyAccepted`, and rejects
forged or stale acceptances. Covered by the real-Postgres drill suite
(empty table without baseline still fails; windowed baseline 0 passes;
expired window fails; zero baseline without a window refused; non-zero
baseline with a window refused; baseline 3 fails; malformed refused) and
the gate's rejection table.
OPERATOR steps remaining (cannot be done from this repo):
1. Collect backup-time evidence for the count, BRACKETING a backup: read
   `SELECT count(*) FROM iep_profiles;` on the production primary, let (or
   trigger) a backup complete, read the count again — two equal counts
   spanning the backup's start→stop window establish the backup-time count
   without assuming no intervening writes. Record both query timestamps and
   the backup label + stop timestamp (`pgbackrest info`).
2. Set `RESTORE_TABLE_BASELINE` in the `backup-dr-drill-config` ConfigMap to
   `iep_profiles:<count>:<not-after>` when the count is 0, picking a
   not-after that bounds how long that evidence is trusted (e.g. 2–4 weeks
   out); a non-zero count needs no entry unless drift tracking is wanted.
3. Apply the release-rendered CronJob so the installed drill runs the
   certified image carrying this script
   (`scripts/deploy/render-backup-dr-cronjob.mjs --apply`).
4. Rerun the drill to publish a genuine signed receipt; the promotion gate
   clears only on that verified receipt, never on its mere presence.
ONGOING: before each not-after expiry, either refresh the zero baseline from
fresh bracketed evidence or remove it (once the table is legitimately
non-empty the strict rule applies again by itself). An expired window makes
the next drill fail honestly — that failure is the refresh reminder.

## Mobile evidence hold (G01) — status, no repository change
Run #970 attempt 2 is green but partial; cancelled newer runs are never
laundered by the committed evidence policy. Resolution is either ONE complete
exact-release run for the candidate SHA or a reviewed change to the
evidence-selection policy — an operator decision, not made unilaterally here.

## Explicit HOLDs this round does not close (owners per audit §5)
- G04/G05: per-item teaching/evidence runtime, source-task binding, content
  review supply (needs curriculum reviewers; the coverage matrix stays honest).
- G09: Qwen pool qualification (needs real serving evaluations).
- G10: unified parent summary + measurement wiring (cross-service contract
  work, next backend deliverable).
- G11: commercial RT-08/09/10 (owned program).
- G12: operated learner-week evidence (operational, after staging deploy).

## New/changed contracts for Devin (round 2)
- `POST /api/tutors/homework/session/:id/message` response adds
  `policyOutcome` ("pass"|"deny"|"unavailable"|"not_applicable") and optional
  `policyEnforcedBy`; render per D3 (a failed/blocked check is never success,
  and `unavailable` with a served reply is honest state, not an error).
- Lesson-shell intake/confirm now carry the FULL task text (up to 4000
  chars): the confirm card and workspace must render the stored question
  without re-truncating (D1).
- Agent turn route accepts optional `voiceCapture` (audioBase64, mimeType,
  sessionId, turnId, captureGeneration) on the authenticated request — the
  ONLY path a recording may take to score_pronunciation (D4.1/D4.2).
- Speech Buddy start/get responses add `communicationMode`; turn errors can
  be `409 profile_changed` (HTTP) or `session_ended {reason:"profile_changed"}`
  (WS): restart the session, preserving the learner's place (D4.6).
- Speech tool results now carry `state`, `scoring_grade`, `scoring_method`,
  `unsupported_reason`: never display degraded coverage as pronunciation
  accuracy (D4.3).
