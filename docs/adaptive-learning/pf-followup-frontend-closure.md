# Platform Promise follow-up (19 Oct 2026): frontend closure matrix

Scope: the **frontend rows** of PF01–PF08 and Prompt F2 from
`AIVO_Platform_Promise_Followup_Redteam_Prompts_2026-10-19`. Backend (B2),
routing (R2) and integration/release (V2) rows belong to their owners and are
not claimed here. "Closed" below means the frontend consequence is implemented
and covered by a named automated test. It does not mean the end-to-end promise
is certified.

## 1. Closure matrix (frontend rows)

| Finding | Frontend consequence | Status | Where | Evidence |
|---|---|---|---|---|
| PF01 profile fingerprint omits nested facts | none: the frontend never computes or compares fingerprints | n/a (backend B2) | — | — |
| PF02 access needs lost/contradicted | render the server-approved render profile, response methods and supports every time it changes. Never infer reasoning or typing ability from speech categories | partial: the render profile flows from the server on prepare/resume. Layout changes no longer remount the lesson, so supports survive rotate/resize | `TutorStage`, `LearnerAppLayout` (#246) | `tutor-stage-resize.test.tsx` |
| PF02 (cont.) supports through replan | show revised supports when the server returns a new plan revision | open: blocked on the B2/R2 revision contract | consumer contract §1, §4 | — |
| PF03 objective/activity divergence | render only the server-selected objective/activity. Never fabricate alignment | already true (#245 bridge framing reads server fields only) | `GoalCard`, `TutorStage` bridge return | `p6-surfaces.test.tsx`, `lesson-shell-w2.test.tsx` |
| PF04 evidence on wrong segment | send the actual step/attempt identity. Never certify evidence locally | already true for attempt keys (C04: one key per attempt, per server session). Plan/item version pass-through is open, blocked on R2 | `useLessonSession`, `pendingAttemptStore` | `AttemptSyncStates*.test.tsx`, `pending-attempt-store.test.ts` |
| PF05 summaries overstate mastery | no mastery claim at session end. Keep supported vs independent, retention pending and unassessed separate | closed for the learner completion screen and adult summaries (#247). Transfer/verified retention render "not tracked" until the server sends them | `CompleteOverlay`, `CompleteCard`, `LessonShellSummaryCard`, `SessionReview*`, `SessionPanels` | `CompleteOverlay.honest.test.tsx`, `SessionReviewClient.test.tsx`, mobile `session-review.test.tsx` |
| PF06 close/outcome races | handle delayed writes, idempotency, stale conflicts and saved work honestly | already true: `attemptSync` states (saved / awaiting offline / retryable / key refused 409 / definitive refusal incl. stale cursor), offline banner and outbox, on web and native | `AttemptSyncStatus` (web), `AttemptSyncCard` (native), `lib/offline.ts` | `AttemptSyncStates.fix1–9`, `lesson-attempt-sync.test.ts` |
| PF07 mobile release #18 / alias | none (existing PR #244) | not frontend scope | — | — |
| PF08 phone/tablet design | explicit phone/tablet compositions, state preserved across layout changes, 48dp controls, keyboard-safe | closed at unit level (#246). Device rows open, see §4 | `theme.ts` size classes, `LearnerAppLayout`, `TutorStage`, `PhoneLessonFrame` | `tutor-stage-resize.test.tsx`, `App-shell.test.tsx`, `lesson-chrome.test.ts` |

## 2. Design: compositions by available window width

Breakpoints come from `sizeClassFor(width)` in `apps/mobile/src/theme.ts`. They
are based on window width, not device names, so split-screen and multiwindow
follow the same rules.

| Class | Width (dp) | App shell | Lesson stage | Support entry | Keyboard |
|---|---|---|---|---|---|
| compact | < 600 (320, 360, 390, 430) | header + tab bar outside lessons, full column in lessons | one column: prompt → activity → feedback → say bubble → AAC strip | docked FAB | `KeyboardAwareScrollView`, bottomOffset 24 |
| regular | 600–1023 (600, 768, 834) | nav rail when the shell is ≥ 820 and nav is shown | main (prompt/activity/feedback) + aside (Support pill + live rail incl. AAC) | pill in aside | same |
| expanded | ≥ 1024 (1024+) | nav rail | roadmap rail (when `stageUi === "side"`) + main + aside | pill in aside | same |

Invariants at every width: the same task, objective, response methods,
supports and evidence rules. Layout changes only change styles and which
keyed slots (`rail` / `main` / `aside`) are empty. They never change element
types, so a typed answer, a selection, a drawing or a cursor survives.
Changing width never submits an answer, restarts a check, reveals an answer
or replays audio (asserted in `tutor-stage-resize.test.tsx`).

The app-shell nav rail still switches at 820, but it does not remount the
lesson (`App-shell.test.tsx`).

## 3. States and access

| State | Web | Native | Notes |
|---|---|---|---|
| Offline, answer queued | `AttemptSyncStatus` "awaiting check" plus offline chip | `AttemptSyncCard` plus offline banner | the same key is resent on reconnect, and nothing is credited meanwhile |
| Sync conflict (409 key refused) | "Try again" with a fresh key. The copy never says the answer was lost | same | `isAttemptKeyRefusal` |
| Definitive refusal / stale cursor | unavailable state, with no "your work is safe" claim | same | |
| Mic denied / unsupported | `SpeakPanel` `UnavailableCard`: tap practice is the primary action, never marked wrong | no live recognition on native: type or "I said it" attest is always offered | `SpeakPanel.honest.test.tsx` |
| Account / learner switch | pending attempts are keyed by server session id. Durable stores are scoped to the account and purged on sign-out | `purgeLearnerDurableStores(accountId)`. Learner selection is scoped to the user | |
| Session complete | stars/minutes/hints, split only when scored, "check back later" | same | #247 |
| Resolver/prepare errors | learner-safe copy (#245) | same | |

## 4. Device / verification matrix

| Surface | Unit (Jest/Vitest) | Emulator / simulator | Physical device | Screen reader |
|---|---|---|---|---|
| Phone 320–430 portrait | run (#246) | not run yet | **not run (physical device required)** | **not run** |
| Phone landscape | run (width-only) | not run yet | **not run** | **not run** |
| Tablet 600–1024 portrait/landscape | run (#246) | not run yet | **not run** | **not run** |
| Split-screen resize | run (width sequence 390→700→1024→700→390) | not run yet | **not run** | — |
| VoiceOver / TalkBack | roles/labels asserted in unit tests | — | **not run** | **not run** |

No row in §4 may be marked passed without a recorded run on that surface.
