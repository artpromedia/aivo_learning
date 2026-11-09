# Pinned semantics — cohort outcomes (P7) and session-summary fields (P9)

Date: 2026-10-30 · Status: binding (reconciliation item F8 / correction 7).
These definitions are pinned by tests
(`services/engagement-svc/tests/p7-cohort-outcomes.test.ts`,
`packages/lesson-shell/tests/summary-projection.test.ts`). Changing any of
them is a contract change: update this document and the pinning tests in the
same commit, and version the wire contract if a consumer-visible number
changes meaning.

## `engagement-cohort-outcomes.v1` — abandonment

- **Population.** Lesson-SHELL runs only (`lesson_sessions.session_data`
  carries `lessonShell`); plain stage sessions are a different lifecycle and
  are excluded.
- **Authoritative timestamp.** `lesson_sessions.started_at`, and only it. It
  anchors both the `windowDays` cohort (`started_at >= now − windowDays`) and
  the classifiability cut.
- **Classifiable.** A run is classifiable once its 7-day resumable window has
  elapsed: `started_at < now − 7 days`. Younger runs are excluded from both
  numerator and denominator — they are not yet facts.
- **Abandoned.** A classifiable run whose CURRENT status at read time is not
  `COMPLETED`. Resumed runs are therefore never a separate category: a run
  resumed and completed — even when the completion landed after the 7-day
  window — reads `COMPLETED` and is counted as completed, not abandoned.
  Classification is by current status, never by completion timestamp.
- **No fabrication.** Zero classifiable runs → `{status:"not_measured"}`
  (never a 0%); an unreadable store → `{status:"not_measured"}` (never a
  guess). `interventions` stays `{status:"not_measured"}` until the
  B10.3–B10.5 intervention ledger exists.

## `SessionSummary` — `attempted` and `nextReview` (P9)

- **`attempted`** is the count of steps with a SETTLED server outcome this
  session (`state.outcomes.length`): a retried step counts once (its
  non-advancing wrong-#1 records no outcome), and the plan length is never a
  stand-in. Absent on legacy summaries — adult surfaces render "not reported
  yet", never 0.
- **`nextReview`** is typed but never populated: no real review scheduler
  exists, and a review date is never inferred from elapsed time or
  fabricated. Consumers render "not provided yet" while absent. Populating it
  requires an actual scheduler as its authority, not a heuristic.
