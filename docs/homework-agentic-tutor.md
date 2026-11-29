# Homework — Agentic Tutor Mode

Homework as a structured, guarded mode of the subject tutors — canonical reference. The intake-flow deep-dive lives in [homework-tutor-flow](./homework-tutor-flow.md).

> Date: 2026-07-05 · Branch: `claude/adaptive-agentic-lesson-runtime-76vtm9`
> Implementation: `apps/web/src/app/api/lesson-shell/homework/intake` · `packages/lesson-shell/src/registry.ts` (detection) · `services/homework-svc` (sessions, OCR, step engine) · `services/ai-svc/src/ai_svc/routes/homework.py` (AI helper)

## Homework is a mode, not a 15th tutor

`/learner/homework` intake detects the subject **deterministically** (chip → keyword → Compass fallback, `detectHomeworkTutor`) and opens the *subject tutor's* shell in homework mode: intake-first stage order, homework guardrail banner, gentle scoring. The same session/state machine, entitlement gates, usage metering, summaries, and dashboards apply — homework sessions are first-class lesson sessions with `mode: "homework"` and a `homeworkTie` in the summary.

## The guided structure (never "do it for them")

The step engine (`homework-step-engine.ts`) enforces UNDERSTAND → PLAN → SOLVE → CHECK:

1. What is the problem asking? (UNDERSTAND)
2. What do we know / what's the first step? (PLAN)
3. Try one step — the learner works, the tutor scaffolds (SOLVE)
4. Check your work / explain your answer (CHECK)

`isFinalAnswerGuardSatisfied` blocks any final answer until the learner has reached SOLVE — a policy check in code, not a prompt hope. The ai-svc Socratic system prompt additionally hard-codes "NEVER give direct answers", with functioning-level adaptations (STANDARD → PRE_SYMBOLIC) for how guidance is delivered.

## Input protection (always on)

Homework input is user-controlled text — typed by the learner or OCR'd off a worksheet — that lands inside the system prompt. Protection does not depend on flags or sibling services:

- **Injection guard** (`ai_svc/services/injection_guard.py`, in-process port of responsible-ai-svc's pattern set): a flagged learner message gets a deterministic, localized redirect back to the work — no LLM call, `model: "deterministic"`, `gated: true`. Flagged OCR'd problem lines are dropped from the prompt (logged per problem).
- **Unsupported uploads are never processed silently**: the OCR orchestrator only registers engines with credentials/opt-in and reports the active set; text-only mode is explicit.
- Rate limiting: 120 req/min per IP globally on homework-svc (mirrors tutor-svc).

## Output protection

Every homework reply runs the same 4-gate quality gate as lessons and chat (safety, PII, readability vs delivery level, accommodation compliance). Safety/PII failures **replace** the reply with the deterministic safe line (10 locales); soft failures serve with a moderation log. The responsible-AI evaluation (homework-integrity violations such as `final_answer_before_attempt`) runs on top; see [tutor-model-provider](./tutor-model-provider.md) §Output validation.

### Uploaded assignments on web and mobile

When `AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS` is enabled, tutor-svc waits up to five seconds for the evaluator's decision on a new homework chat reply or worked solution. If the evaluator times out, returns an error, or omits a boolean decision, the learner can retry. The chat endpoint returns HTTP 503 with `homework_chat_unavailable`, `policyOutcome: unavailable`, and a reviewed cue. It stores no assistant turn. The solution endpoint returns HTTP 503 with `solution_reveal_unavailable` and releases the pending reservation so the learner can try again. An explicit denial still follows the existing safety response.

Each unavailable decision increments `homework_safety_evaluator_unavailable_total` on tutor-svc. The first outage sends an on-call warning through the existing ops-alerts client. Each process limits repeat warnings to one per five minutes. Neither the metric nor the warning carries learner content.

On resume or replay, an older chat turn explicitly marked `policyOutcome: unavailable` displays a reviewed cue. The saved transcript remains available for audit.

## Which model answers, and what happens when none can

Recorded 2026-11-29 (owner decision D2, option A; finding E2E-02).

Homework Helper text, meaning the coaching chat and the adult-enabled worked solution, is answered by AIVO's own models first. When no owned model can serve the turn, ai-svc may use the Anthropic backup, and only when all of the following hold:

- the hosted window is open (in production, `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL` has not passed);
- the tenant is in `AIVO_TEST_BRIDGE_TENANTS` or `AIVO_ANTHROPIC_FALLBACK_TENANTS` and is not cut over;
- the learner has an active guardian `third_party_ai` consent;
- the request is plain text.

`services/ai-svc/src/ai_svc/services/homework_text.py` (`homework_text_completion`) is the only entry point that decides this. Photos, scans and handwriting never reach a hosted model. Homework adaptation stays on owned models through the strict `self_hosted_completion`.

When a turn cannot be answered, nothing is stored and no hint is spent. ai-svc answers 503 with a closed reason in `detail.error.details.homeworkHelp.reason`, and tutor-svc turns it into the `unavailable` block of its 503 `homework_chat_unavailable` body (`homework-help-availability/1` in `services/tutor-svc/src/lib/homework-contracts.ts`):

| Reason | What it means | `nextStep` |
| --- | --- | --- |
| `owned_model_unavailable` | No owned model served and no hosted backup is enabled | `keep_working` |
| `hosted_window_closed` | Production is outside the hosted window | `keep_working` |
| `tenant_not_listed` | The tenant is on neither hosted list | `keep_working` |
| `guardian_consent_required` | A grown-up has not allowed third-party AI for this learner | `ask_grown_up` |
| `backup_unavailable` | The backup was permitted and could not answer | `try_again` |
| `output_rejected` | A model answered and the reply was not servable | `try_again` |
| `ai_paused` | The global AI kill switch is engaged | `keep_working` |
| `internal_error` | An unexpected failure inside ai-svc | `try_again` |
| `tenant_budget_exhausted` | ai-svc answered 429: the tenant's AI budget is spent | `keep_working` |
| `safety_check_unavailable` | The reply could not be safety-checked and was held | `try_again` |
| `unknown` | ai-svc failed without a typed reason, or could not be reached | `try_again` |

`retryable` is true only for `try_again`. A client offers "Try again" only then. For `ask_grown_up` it says that a parent or guardian has to allow AI help in Privacy settings. For `keep_working` it says chat is off for now and keeps the step plan, the learner's own work and typed entry in use. The reviewed `cue` is shown in all three.

The same facts are available before a turn fails. `GET /api/tutors/homework/capabilities?learnerId=` carries `helperChat` (`state`, `reason`, `nextStep`, `servedBy`) beside the photo-reading fields, read from ai-svc `GET /api/ai/homework/capabilities?tenant_id=&learner_id=`, which checks configuration and the consent record and calls no model. `GET /api/tutors/homework/parent/:parentId` carries a `helper` block per child (`photoReading`, `photoReadingReason`, `helperChat`), so a parent sees what is switched off for the child and why.

Counters: ai-svc `aivo_homework_help_unavailable_total{surface,reason,hosted_text}` and `aivo_homework_help_served_total{surface,served_by}`; tutor-svc `homework_chat_unavailable_total{reason,next_step}`. None carries a tenant, a learner or content.

## Completion → dashboards

Completing a homework session produces the standard `SessionSummary` (minutes, hints, supports used, `homeworkTie`) consumed by the parent/teacher/caregiver/therapist surfaces, and updates usage metering like any tutor session.

## Not in this pass

Photo/OCR intake inside the NEW shell flow (detection v1 is chips/keywords; upload+OCR stays on the legacy assignment path) — tracked in [homework-tutor-flow](./homework-tutor-flow.md).

## Tests

`test_chat_safety_gate.py` (injection redirect, prompt-drop, output gate) · homework-svc suite (80: step engine, guard, OCR orchestration, sessions) · engine homework-detection tests · e2e `homework-tutor-shell.e2e.spec.ts`.

### Browser check for an evaluator outage

Run `npx playwright test --config homework-safety/playwright.config.ts` from `e2e/` against an isolated web and tutor-svc stack. Use a synthetic learner with an open, confirmed assignment that accepts typed questions.

| Setting | Test fixture |
| --- | --- |
| `E2E_BASE_URL` | Web origin for the isolated stack |
| `E2E_HOMEWORK_LEARNER_STORAGE_STATE` | Playwright storage state for the signed-in learner |
| `E2E_STAGING_LEARNER_ID`, `E2E_HOMEWORK_ASSIGNMENT_ID` | IDs of that learner and assignment |
| `E2E_HOMEWORK_EVALUATOR_UPSTREAM` | Real evaluator on a separate loopback HTTP port |
| `RESPONSIBLE_AI_SVC_URL` on the test tutor-svc | `http://127.0.0.1:14371`, in the runner's network namespace |
| `AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS` on the test tutor-svc | `true` |

The browser sends the same question through the assignment page twice. The fixture interrupts the selected learner's first evaluation and forwards the retry to the evaluator. The check verifies that the page preserves the question, offers a retry, and displays the checked reply after recovery.


## Family and teacher review of uploaded homework

A parent can open **Review homework** from the learner’s Homework tab on web or mobile. The review displays the assignment date, recognized question text, the original photo when available, the hints delivered in each session, and whether the learner viewed a solution. Parents can also see the time left on the current monthly allowance. Opening the review uses the adult’s existing session and does not start a tutoring session or charge time.

Each uploaded worksheet starts private. Its parent can choose **Share this worksheet and its hints with linked teachers** and withdraw sharing from the same review. A linked teacher can then open the worksheet from **Students → Work** on web or the student’s Homework tab on mobile. Tutor-svc checks both the live teacher relationship and the worksheet setting when serving the list, question, photo or session. The family’s plan balance remains visible only to the parent. Sharing changes and the corresponding audit receipt commit together.
