# Tutor Entitlement & Usage in the Lesson Shell

How `prepare` enforces plan / tutor / weekly-minute gates server-side, and how the shell's answer/complete lifecycle rides the existing usage ledger.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Code: `services/learning-svc/src/routes/lesson-shell.ts` · `packages/entitlement-runtime/src/{session-access,usage-ledger}.ts` · policy: `packages/billing-entitlements/src/{plans,access,usage}.ts`
> Metering mechanics are documented once in [tutor-usage-metering.md](./tutor-usage-metering.md) — this doc covers only how the lesson shell plugs into them. Plan/tutor policy background: [free-package-tutor-entitlement.md](./free-package-tutor-entitlement.md), [subscription-package-catalog.md](./subscription-package-catalog.md).

## Server-side gating at prepare

`POST /api/learning/lesson-shell/prepare` runs the entitlement decision **before** composing anything, via `resolveSessionAccess` (entitlement-runtime) → `resolveLearnerTutorAccess` (the single shared policy function). Inputs: the learner's effective plan (`loadLearnerPlan`: assignment → tenant subscription → Free floor), subscription status, Pro subject selections, this week's usage snapshot, and any enterprise contract. The decision covers plan × subject × tutor × weekly quota in one call — the same policy every other session entry point uses, so web/mobile/tutor-svc/learning-svc can never disagree.

- **Free plan** = Sage + Nova only (the tutors backing the core subjects), one pooled **3600-second (60-minute) weekly allowance** across both (`FREE_WEEKLY_SECONDS`, derived from `PLAN_CATALOG.free.weeklyInstructionMinutes`).
- Denials map to explicit prepare statuses (below); allowed-but-metered sessions carry a `usage` snapshot.
- Bypasses: callers with role `service`, or `AIVO_ALLOW_UNGATED_TUTORS=true` (dev/test only). The subject used for the decision is the tutor's primary subject (`getSubjectsForTutor(tutorSlug)[0]`).
- The in-process mirror enforces the same policy against web-local stores (`apps/web/src/server/services/lesson-shell/store.ts`: `learner_plan_assignments` + the unlocked-tutors policy; weekly usage summed from `web_lesson_shell_sessions` per usage week).

## Metering lifecycle for shell sessions

| Phase | Call | Behavior |
|---|---|---|
| **Reserve at prepare** | `reserve(...)` (entitlement-runtime) | Opened only when `access.usageLimited` (Free). 15-minute reservation (`15 * 60`s), transactional against the weekly pool so concurrent devices cannot collectively exceed it; linked to the lesson session via `lessonSessionId`. Reservation failure is logged (`lesson_shell.reserve_failed`) and the session continues unmetered *this once* — metering never blocks a learner mid-gate. |
| **Heartbeat on answer** | `heartbeatUsageForLessonSession` | Every answer POST heartbeats the linked usage session: elapsed time since the last beat is computed **server-side** and clamped to 300s (`MAX_HEARTBEAT_SECONDS`) — matching the shell clock's own 5-minute clamp ([tutor-session-state-machine](./tutor-session-state-machine.md)). Ownership-checked (`expectedLearnerId`). No-op on unlimited plans. The answer response's `usage: {remainingSeconds, exhausted}` lets the client render gentle countdowns. Heartbeat failures never block the answer. |
| **Reconcile at complete** | `completeUsageForLessonSession` | Commits the final tail using the shell's pause-aware `activeMs` (min 60s), capped by the reservation per ledger policy, and releases the unused hold. Failure is logged (`lesson_shell.usage_complete_failed`) — the 60s sweeper catches up. |
| **Abandoned devices** | `sweepExpiredUsage` (existing learning-svc interval) | Reservations expire after the 2-hour TTL; a closed laptop cannot pin pool time. |

## Prepare statuses and learner-facing states

`resolveSessionAccess` denials and the rest of the gate chain surface as **explicit statuses** — never a bare error, never a chat fallback. The client (`useLessonSession`) renders them as system-state screens (handoff `specs/04`, i18n `learner.lesson.states.*`):

| Status | Trigger | Learner-facing state |
|---|---|---|
| `subscription_needed` | denial other than quota (tutor outside the plan, lapsed enterprise contract, …) | "…isn't on your team yet" — Ask a grown-up / Back to my tutors. No prices in learner UI; `stateContext` carries `reason`, `planId`, `recommendedPlanId`, `upgradeAction` for adult surfaces |
| `weekly_limit_reached` | `denialReason: "quota_exhausted"` | Celebration framing ("You did ALL your math this week!"); `stateContext.resetsAt` (next Monday) drives the reset-day copy |
| `ready` + `usage` | allowed, usage-limited | Lesson starts; `usage: {usageLimited: true, remainingSeconds, weeklyLimitSeconds, resetsAt}` feeds the minutes-left chip; `exhausted: true` on a later answer ends gracefully |
| `learner_inactive` | learner row missing | calm inactive state |
| `missing_brain` / `baseline_required` / `empty_curriculum` / `tutor_unavailable` / `resume` | non-entitlement gates | see [adaptive-lesson-api](./adaptive-lesson-api.md) and [learning-brain-tutor-adaptation](./learning-brain-tutor-adaptation.md) |

A lapsed Pro/Premium subscription resolves as the **Free floor** (`downgraded_to_free`), so a downgraded learner keeps Sage + Nova with the 60-minute pool rather than losing access entirely; only lapsed Enterprise hard-denies (policy in `access.ts`).

## Deep-link guard behavior

Hub filtering is the primary mechanism — the learner home renders **only entitled tutors** (specs/04 state 05: no locked cards in learner UI). The prepare gate is the backstop for everything the hub can't prevent: stale deep links, a removed tutor, shared devices, or a hand-typed `/learner/stage/cadence`. Because entitlement is resolved server-side on every prepare, a direct route to an un-entitled tutor always lands on the `subscription_needed` state screen — verified by the DB-backed test "prepare fires explicit setup states server-side" (Free plan × Cadence → `subscription_needed`; Free × Nova → `ready` + metered). An unknown slug is a hard `404`, not a fallback.

## Tests

`services/learning-svc/tests/lesson-shell.test.ts` — Free×Cadence denial, Free×Nova metered ready, exhausted-pool `weekly_limit_reached` (burns the real 3600s ledger via reserve → complete), `resetsAt` surfaced. Ledger mechanics: `services/learning-svc/tests/usage-ledger.test.ts` (see [tutor-usage-metering.md](./tutor-usage-metering.md) §Tests).
