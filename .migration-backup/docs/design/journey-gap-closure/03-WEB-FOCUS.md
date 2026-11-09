# 03 — Web Focus: ordinary save-and-exit vs strict in-app lesson lock

Board: 3g. Journey: `focus-mode-lesson-lock` (web debt). Anchors: `apps/web/src/lib/focus/guard.ts`, `components/learner/focus/{FocusStatusChip,FocusStateCard,GuardInterceptCard,EmergencyAssist}.tsx`, `server/services/focus/browserSessions.ts`, `app/api/learn/focus/browser-session/*`, `components/parent/focus/{FocusPolicyCard,FocusReleaseRail,FocusActiveSessionPanel}.tsx`.

## 1. Two modes, one vocabulary

| | Ordinary Focus (`save_and_exit`) | Strict lesson lock (`strict`) |
|---|---|---|
| What the parent set | Focus policy enabled; session type protected | + `browserLessonLock: "strict"` (new field, 07 §4) |
| Learner exit | Guard card intercepts; **Save and exit** settles `released · session_end` (existing terminal route) | Guard card has **no exit**; the lesson stays open until server-verified completion, a guardian release, or the bounded deadline |
| Who can end it | learner (exit), completion, deadline, guardian | completion (server), guardian (scoped route), deadline; never a client-supplied outcome |
| Terminal route | accepts `released` from the learner | rejects learner `released`/`completed` (07 §5) |
| Copy | "Let's finish or ask an adult before leaving this activity. If you need to stop, your work is saved." | "This lesson stays open in this tab until you finish it or a grown-up unlocks it. Your work saves as you go." |

Both modes: **scope is `tab`**. Copy never claims the browser blocks OS Home, other apps, or tab closure. A linked device's protection is described separately from the device session feed, attributed by device name.

## 2. State map — D1 names onto the shipped vocabulary

| D1 state | Shipped state / signal | Chip | Learner card (title · body) | Notes |
|---|---|---|---|---|
| inactive | no browser session (`latestBrowserFocusSession = null`) | none | no card; stage without lock affordances | EmergencyAssist still rendered |
| unavailable | start error `FOCUS_UNAVAILABLE` (kill/rollout) · `ENTITLEMENT_DENIED` · `POLICY_DISABLED` · `SESSION_REF_MISMATCH` | none for the learner | learner: plain stage. **Parent** Focus Center: "Focus didn't start for this lesson" + reason line | reasons: `reason.rollout` "Focus isn't available for your school yet." · `reason.entitlement` "Focus isn't included in {learner}'s plan for the browser." · `reason.policy` "Your Focus settings don't protect this kind of lesson." A linked Pad's entitlement never counts |
| active | `engaged` · scope `tab` | "Focus on · this tab only · {n} min left" | "Focus is on" · `scope.detail.tab` "Focus keeps this lesson in front in this tab. It can't stop the tab from closing or the browser from being left." | minutes only while running |
| paused | `break` | "On a break · {n} min left" | "Taking a break" · "Your lesson is waiting. Come back when you're ready." + Back to my lesson | breakAllowance |
| reconnecting / unknown | heartbeat (`reconcile`) failing, or focus read failed (`focus-status-chip-unknown`) | "Checking Focus…" | "We lost touch for a moment" · "Your lesson keeps going and your work is saved. We're reconnecting." | guard keeps its **last** decision until `localDeadline`; never extends; details sheet + emergency help available |
| guardian-release pending | `release_requested` | "Asked a grown-up" | "We let your grown-up know" · "Keep going while you wait. Focus stays on until they unlock it." | still LIVE; copy never says an adult ended it |
| released | `released` (save-and-exit / session_end) · `adult_release` | "Focus is off" | "Your grown-up unlocked this" · "Ended by your {role} at {time}. Your work is saved. You can leave when you're ready." | who/when only when the server dated them |
| expired | `offline_expiry` / outcome `expired` (`max_duration`) | "Focus time ended" | "Focus time ended" · "Your work is saved. You can leave when you're ready." | the bounded exit in strict mode |
| verified completion | outcome `completed` (settled server-side by lesson-shell completion) | "Lesson finished" | "Lesson finished — Focus is off" · "Nice work. Everything's saved." | rendered only from the server summary |
| (device-only) | `degraded`, `recovery_required`, `quarantine` | as shipped | as shipped | remote device states; a browser row never inherits them |

New client-side sub-states: `reconnecting` (derived: last reconcile failed, deadline ahead) and `completed` (new outcome to render). Add to `LEARNER_FOCUS_STATES`/`FocusStateCard` only as render vocabulary; the server stays the source of truth.

## 3. Guard card (board 3g)

`GuardInterceptCard` gains a `mode` prop (`"save_and_exit" | "strict"`) read from the session's policy snapshot:

- **Ordinary:** title `guard.title` "Leaving already?" · body `guard.body` (existing) · actions: **Keep going** (primary, also Escape/backdrop), **Ask an adult** (reveals `guard.askAdultHint`), **Save and exit** (text button, `focus-guard-save-exit`) → `POST …/terminal {outcome:"released"}` → `released` card → home link.
- **Strict:** title `guard.strictTitle` "Let's finish this activity" · body `guard.strictBody` · actions: **Keep going**, **Ask a grown-up to unlock** (`focus-guard-ask-unlock`) → `POST …/release-request` (07 §6) → status line `guard.unlockRequested` "We let your grown-up know. Keep going while you wait." and chip → `release_requested`. No exit control. Escape = Keep going.
- Both: dialog semantics, focus to heading then Keep going, ≥48px targets, polite live region for the hint; EmergencyAssist stays reachable behind the card.

Blocked targets (the 11 in-shell exits) still funnel to this one card. Tab closure and browser navigation outside the shell are **not** claimed as blocked; `beforeunload` may warn, nothing more.

## 4. Guardian help / release path

- Learner side: Ask a grown-up to unlock (strict) / Ask an adult (ordinary) + EmergencyAssist in every state, including when the focus read failed.
- Guardian side (web Focus Center, `FocusActiveSessionPanel` + `FocusReleaseRail`): browser sessions appear as their own rows — "{learner} · {lesson} · Browser · this tab only · {mode} · {n} min left · asked to unlock {t} ago" (`focus-browser-session-row`). **Unlock now** (`focus-release-browser`) → confirm dialog "Unlock {learner}'s lesson? {learner} can leave the lesson right away. Work is saved, and this is recorded as released by you." → `POST /api/parent/learners/[learnerId]/focus/browser-sessions/[id]/release` (07 §5) → row shows "Released by you · {time} · recorded". Learner chip → `adult_release` on the next reconcile (≤30 s) with who/when.
- Guardian in-app notification (07 §6) with `destination` → this row, so the notification journey and this one share the resolver.

## 5. Bounded safe recovery

| Situation | Behaviour |
|---|---|
| Deadline reached (`localDeadline` = maxSessionMinutes + 5 min) | lazy expiry on any read → `expired` card; the learner may leave |
| Lesson deleted / unavailable | reconcile settles `released · lesson_unavailable` (07 §7) → card "This lesson isn't available anymore. Your work is saved." + home link |
| Rollout/kill switch flipped mid-session | new starts blocked; reconcile and terminal keep working; the running session is unaffected (existing) |
| Outage / reconnect | reconnecting state; guard keeps the last decision until deadline; on reconnect the server view wins (may be `expired`, `adult_release`, `completed`) |
| Reload / duplicate tab | start replays by `operationId`; a second tab in the same browser context supersedes (existing); the older tab renders `released · session_end` honestly |
| Suspended tab wakes | deadline never stretched; wakes into whatever is true |
| Fixed deadline reached before completion (strict) | `expired`; completion still recorded by lesson-shell when it lands; the chip never says "finished" without the server summary |

## 6. Action table

| Action | Route | Auth | Persistence | Error state | Acceptance |
|---|---|---|---|---|---|
| Start | `POST /api/learn/focus/browser-session` | `learn:participate` + learner access; entitlement (learner's own), policy enabled + type protected, rollout | `browser_focus_sessions` row; audit `focus_browser_session_start` | `FOCUS_UNAVAILABLE` / `ENTITLEMENT_DENIED` / `POLICY_DISABLED` / `SESSION_REF_MISMATCH` → parent-facing reason; learner plain stage | each refusal separately; idempotent replay by `operationId` |
| Heartbeat | `POST …/[id]/reconcile` | same | `lastSeenAt`; lazy expiry | reconnecting state | deadline never extends |
| Save and exit (ordinary) | `POST …/[id]/terminal {released}` | same | settled `released · session_end`; audit settle | retry; card stays live until server confirms | first outcome wins; replay reads it back |
| Complete (both modes) | lesson-shell `POST /api/lesson-shell/[sessionId]/complete` → server settles `completed` | learner participation | settled `completed`; audit | not settled if completion refused | client never sends `completed` |
| Ask to unlock (strict) | `POST …/[id]/release-request` (new) | learner participation | `release_requested` + guardian notification | inline failure "We couldn't reach your grown-up. Try again or use emergency help." | exactly one request per session per N minutes |
| Guardian release | `POST /api/parent/learners/[learnerId]/focus/browser-sessions/[id]/release` (new) | guardian of learner, role ∈ `policy.releaseRoles`, tenant match | settled `released`, `releasedBy`, audit `focus_browser_session_release` | 403 for non-guardians; bad credential counted | learner sees `adult_release` with who/when; exactly-once |
| Learner "release" in strict mode | `POST …/terminal {released}` | — | **refused** (409/403) | no UI path exists; test only | refused and audited |

## 7. Copy keys (en, `learner.focus.*`)

`guard.title` "Leaving already?" (rename of the existing heading is optional) · `guard.saveExit` "Save and exit" · `guard.strictTitle` "Let's finish this activity" · `guard.strictBody` "This lesson stays open in this tab until you finish it or a grown-up unlocks it. Your work saves as you go." · `guard.askUnlock` "Ask a grown-up to unlock" · `guard.unlockRequested` "We let your grown-up know. Keep going while you wait." · `guard.unlockFailed` "We couldn't reach your grown-up. Try again, or use emergency help." · `state.reconnecting` "Checking Focus…" · `card.reconnecting.title` "We lost touch for a moment" · `card.reconnecting.body` "Your lesson keeps going and your work is saved. We're reconnecting." · `state.completed` "Lesson finished" · `card.completed.title` "Lesson finished — Focus is off" · `card.completed.body` "Nice work. Everything's saved." · `card.lessonUnavailable.body` "This lesson isn't available anymore. Your work is saved." · `scope.detail.tab` "Focus keeps this lesson in front in this tab. It can't stop the tab from closing or the browser from being left."
Parent (`parent.focus.*`): `browser.unavailableTitle` "Focus didn't start for this lesson" · `reason.rollout` · `reason.entitlement` · `reason.policy` (§2) · `release.title` "Unlock {learner}'s lesson?" · `release.body` "{learner} can leave the lesson right away. Work is saved, and this is recorded as released by you." · `release.confirm` "Unlock now" · `release.cancel` "Keep Focus on" · `release.done` "Released by you · {time} · recorded" · `policy.browserLock.label` "In-app lesson lock in the browser" · `policy.browserLock.saveExit` "Ordinary — save and exit any time" · `policy.browserLock.strict` "Strict — finish, or a grown-up unlocks".

## 8. Acceptance tests (C3)

Real fixtures: rollout available, learner's own browser entitlement, enabled policy protecting the type, real lesson/session ref. Drive: policy setup → learner lesson → active guard → blocked in-shell exit (strict) → verified completion or guardian release; check persisted state and audit rows, not the badge.
Separately: rollout disabled · no entitlement · policy missing/disabled · wrong type · wrong learner/tenant · idempotent starts · false completion · direct learner release (strict) · bad guardian credentials · reload · duplicate tab · remote-device attribution · outage/reconnect · fixed deadline · suspension · deleted lesson · exactly-once completion/release. Update the manifest's browser route descriptions to `browser-session` start / `[id]/reconcile` / `[id]/terminal` (+ the new release routes). Browser protection stays tab/in-app in every assertion.
