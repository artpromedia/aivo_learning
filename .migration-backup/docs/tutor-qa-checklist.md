# Adaptive Lesson Shell — Manual QA Checklist

Manual QA walkthrough mapping the design handoff's acceptance criteria (specs/05 §3) to concrete steps, with automated-coverage annotations.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Companions: [adaptive-tutor-lesson-shell](./adaptive-tutor-lesson-shell.md) (test commands) · [adaptive-lesson-api](./adaptive-lesson-api.md) (expected payloads) · [tutor-entitlement-usage](./tutor-entitlement-usage.md) (gate states)

**Automated coverage legend** — tests that already pin the behavior server-side:
`ENGINE` = `packages/lesson-shell/tests/{engine,score,machine,templates}.test.ts` (pure, `pnpm --filter @aivo/lesson-shell test`) ·
`SVC` = `services/learning-svc/tests/lesson-shell.test.ts` (DB-backed, needs `DATABASE_URL`) ·
`PY` = `services/brain-svc/tests/test_adaptation_profile.py`.
Wire-level e2e coverage lives in `e2e/tests/{adaptive-tutor-lesson-shell,learner-math-tutor,homework-tutor-shell,tutor-learning-brain-adaptation,tutor-entitlement-usage,tutor-progress-dashboard-update}.e2e.spec.ts` (18 black-box tests against the PGlite topology). Browser-level behavior (rendering, focus, motion, i18n display) is manual-only below; the wire behavior behind it is automated where marked E2E.

Setup: a learner with an **approved brain + completed baseline** on a **Premium** (unlimited) plan for the happy paths; a **Free**-plan learner for the gate states; a learner with **no brain** and one with brain `pending_parent_review`; a learner without a baseline. (The SVC suite seeds exactly these fixtures — `seedFamily` in `tests/lesson-shell.test.ts` is the reference recipe.)

## 1. Lesson starts (criteria 1–2: never a bare chat; six-stage roadmap)

| # | Step | Expect | Automated |
|---|---|---|---|
| 1.1 | As the Premium learner, open `/learner/stage/nova` | Loading (≤2s, mascot/skeleton — no bare spinner) → Welcome card with title "Comparing fractions", objective, "You already know…", "By the end…", why-it-matters. Never a chat input. Roadmap shows 6 stages, first current | wire: SVC "prepare composes a six-stage lesson…"; ENGINE templates audit (all 6 stages, monotonic). UI: manual |
| 1.2 | Open `/learner/stage/sage` | Same shell skeleton, Sage identity (📚 emerald, "Reading room"), Sage's reading lesson; sentence visual renders with hot-word highlight | wire: ENGINE (a template per tutor); UI: manual |
| 1.3 | Open `/learner/stage/not-a-tutor` | Hard failure state, not a fallback chat (server 404) | SVC "unknown tutor is a 404" |
| 1.4 | Check the "Made for you" rail + a "Why this?" chip | Learner-safe copy only; no levels/diagnoses anywhere | ENGINE + PY leak audits; SVC render-profile assertion. UI: manual |

## 2. Wrong-answer ladder (criterion 5)

On a scored Nova step (e.g. the warm-up mcq):

| # | Step | Expect | Automated |
|---|---|---|---|
| 2.1 | Answer wrong once | Amber (never red-X) feedback, soft language; hint 1 auto-reveals; **no advance** — retry stays on the step | SVC ladder test; ENGINE score.test.ts |
| 2.2 | Answer wrong again | "Let's solve it together" support state; correct answer highlighted; "another way" panel opens; Next enabled; ¼ mastery credit still moves the meter | SVC + ENGINE |
| 2.3 | Retry a submission (double-tap / offline replay) | No double stars, no double mastery (same clientEventId replays the verdict) | SVC replay test; ENGINE machine.test.ts idempotency |
| 2.4 | Tap "I'm stuck" repeatedly | hint → next hint → another way → encouragement ("Guessing is learning!"); each reveal increments the hints counter | ENGINE score.test.ts stuck ladder; wire: SVC event route. UI: manual |

## 3. Break & resume (criteria 6–7)

| # | Step | Expect | Automated |
|---|---|---|---|
| 3.1 | Mid-lesson, tap ☁️ Take a break | Break overlay (breathing, timer-free); session clock pauses; "I'm ready" returns to the **exact step** | clock: ENGINE machine.test.ts ("break pauses the active clock"); UI: manual |
| 3.2 | Exit mid-lesson (← saves), then re-open the tutor | "Welcome back — keep going?" resume offer with the saved lesson title; Keep going lands on the saved step with stars/mastery intact | SVC "pause → resume offer → resume lands on the saved step" |
| 3.3 | Choose Start fresh instead | Old attempt archived (ABANDONED), a new session starts at step 0 | SVC (startFresh assertion) |
| 3.4 | Resume window | Offer only appears within 7 days of start | ENGINE machine.test.ts resume-window; SVC |

## 4. System states (criterion 10)

| # | Step | Expect | Automated |
|---|---|---|---|
| 4.1 | Learner with **no brain** opens any tutor | "I'm still learning about you!" missing-brain state (no lesson) | SVC (`missing_brain`) |
| 4.2 | Learner with brain **pending parent review** | Same state, reason `pending_parent_approval` | SVC |
| 4.3 | Learner **without baseline** opens a tutor in lesson mode | "First, a warm-up adventure!" baseline-required state | SVC (`baseline_required`) |
| 4.4 | **Free** learner deep-links to `/learner/stage/cadence` | Subscription-needed guard ("…isn't on your team yet"), no prices in learner UI; hub never listed Cadence in the first place | SVC (Free×Cadence → `subscription_needed`); hub filtering: manual |
| 4.5 | Free learner with the 60-min pool exhausted opens Nova | Weekly-limit state framed as a win, with the reset day | SVC ("exhausted Free weekly pool") |
| 4.6 | Free learner with pool remaining opens Nova | Lesson starts; minutes-left chip reflects `usage.remainingSeconds` | SVC (metered ready); chip UI: manual |

## 5. Homework mode (criterion 11)

| # | Step | Expect | Automated |
|---|---|---|---|
| 5.1 | Open `/learner/homework`, type "Circle the bigger fraction: 1/3 or 1/4" | Detection banner "Found it: Math · matches Nova's shelf" | SVC homework-intake test |
| 5.2 | Tap "Looks right" | Routes to `/learner/stage/nova?mode=homework`; homework-desk frame with Nova identity; **intake-first** script "Tonight's homework" | SVC (intake-first + `why` guardrail copy) |
| 5.3 | Play through | understanding → activation → your-turn (learner solves) → check-your-work → submit plan; the tutor never outputs a final answer the learner didn't produce | template shape: ENGINE; policy walkthrough: manual |
| 5.4 | Open the chat drawer in homework mode | Pinned guardrail banner ("I won't do it for you") | manual |

## 6. Completion → adult surfaces (criteria 11–12)

| # | Step | Expect | Automated |
|---|---|---|---|
| 6.1 | Finish a Nova lesson through the exit ticket | Complete overlay: stars, minutes, hints, mastery before→after, next-up, celebration framing; completion is written once (retry-safe) | SVC completion test (one summary row, idempotent) |
| 6.2 | Parent dashboard → learner sessions | `LessonShellSummaryCard` shows live data: time, hints, breaks, stars, mastery delta, confidence chips, noticed-flags, next step, homework tie | payload: SVC + ENGINE summary test; card rendering: manual |
| 6.3 | Teacher/staff learner progress page, caregiver view, therapist sessions page | The **same payload** renders on all four adult surfaces (`LessonShellSummariesSection` on `parent/views/SessionsView`, `(staff)/learners/[learnerId]/progress`, `caregiver/CaregiverViews`, `therapist/sessions`) | manual (per-surface render) |
| 6.4 | Inspect the card copy | No transcripts, no clinical labels; struggle visible to adults but framed kindly | leak audits (ENGINE/PY); manual read |

## 7. Accessibility & i18n (criteria 8–9, 13)

| # | Step | Expect | Automated |
|---|---|---|---|
| 7.1 | **i18n spot-check**: switch the app locale (e.g. `es`, `ar`) and run a lesson + a gate state | All shell chrome (roadmap labels, buttons, state screens) localizes via `learner.lesson.*` (incl. `states.*`) and `parent.lessonSummary.*` — present in all 10 `apps/web/messages/*.json`; RTL sane in `ar` | key coverage: repo i18n test suite; rendering: manual |
| 7.2 | **Keyboard-only pass**: run a full Nova lesson with Tab/Enter/Esc only | Every control is a real button/input with a visible focus ring; overlays trap focus; Esc on the break overlay resumes (never ends); order steps are tap-to-place (no drag) | manual |
| 7.3 | **Reduced-motion pass**: enable `prefers-reduced-motion` and repeat 1.1 | Zero animations (no pulse/pop/confetti/breathing motion); layout unaffected | manual |
| 7.4 | Screen-reader spot-check (VoiceOver/NVDA) | Prompt announced as the step heading; feedback via `role="status"`; mastery meter announces progressbar values | manual |
| 7.5 | Accommodation morphing: flip a supported profile (chunked teach, reduced choices, auto read-aloud, break nudge after 4 steps, simplified prompts) | Same script re-renders morphed; reduced choice subsets still contain the correct answer | flags: ENGINE adaptation tests + reduced-subset audit; visual morphing: manual |

## Sign-off notes

- Record the composed `templateId`/`composer` from the prepare payload when filing bugs — sessions are fully attributable ([lesson-selection-composition](./lesson-selection-composition.md)).
- Degraded-brain check (optional): stop brain-svc and prepare a lesson — it must still start via the deterministic fallback, with `lesson_shell.adaptation_degraded` in learning-svc logs ([learning-brain-tutor-adaptation](./learning-brain-tutor-adaptation.md)).
