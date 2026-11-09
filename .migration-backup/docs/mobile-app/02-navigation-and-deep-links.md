# Navigation and deep links

## What it replaced

The shell held a single `screen: string` and a `switch` over it. That meant
there was no history at all:

- Android's hardware back closed the app from any depth, including mid-form.
  `BackHandler` appeared nowhere in the codebase.
- iOS had no back affordance, so a push notification that opened a learner
  three levels in was a one-way trip.
- A single global `detail` meant navigating away and back could render one
  learner's screen with another learner's id in scope.

## The model

`src/navigation/navState.ts` is a pure reducer — no React, no storage, no
navigation library — so it is unit-tested directly (16 tests).

- Every **top-level destination** (the role's four phone tabs plus everything
  in its More menu) owns its own stack. Leaving Messages for Progress and
  coming back returns to the thread you had open.
- `trail` is the order destinations were visited. It is the back path *between*
  them, so back from a More-menu screen returns to the tab it was launched
  from rather than dead-ending on Home.
- **Contextual screens** (learner detail, tutor stage, IEP editors) push onto
  the active destination's stack and pop off it.
- Each entry carries the `detail` and `stageTutor` it was opened for, so a pop
  restores that context rather than the last value assigned globally.

Re-tapping the active tab pops it to its root. Navigating to an identical
screen+context is a no-op rather than a duplicate entry, so double-taps and
re-delivered notifications do not deepen history.

## Authority

A stack entry is not authority. `pruneForRole` drops any destination or entry
the **current** role cannot reach, and it runs on:

- restoring a persisted route (validated before it renders),
- a role switch,
- any point the role's declared destination set changes.

The navigable sets come from `src/navigation/destinations.ts`, **derived** from
`@aivo/nav-registry` and the route-parity table. There is no third
hand-maintained list to drift.

Sign-in, sign-out and role switch **reset** the stack. Pushing "home" onto the
previous session's history would leave another user's — or another role's —
screens one back-press away.

## Persistence

The route is persisted per `userId` **and** `role`, so a multi-role account
never resumes into the other role's last screen. The stored value is versioned;
anything unrecognised is discarded rather than mis-restored, and what survives
still goes through `pruneForRole`.

## Unsaved work

`useUnsavedChanges(id, dirty, message)` registers a guard. A blocked back —
including Android hardware back — shows the guard's own message and pops only
on confirm. Without a confirm handler mounted it refuses rather than discarding
the edit. Billing's Pro subject picker uses it today.

## Deep links and push

One resolver for every source: cold-start URL, foregrounded URL events, and
notification taps all reach `parseDeepLink` → `resolveDeepRoute`.

`resolveDeepRoute` matches against the same `WEB_TO_MOBILE_ROUTE_PARITY` table
the parity audit checks, most-specific pattern first. It:

- **rejects** a link addressed to a different role than the one signed in
  (dropped, never mis-scoped),
- normalizes legacy dialects (`/dashboard/...`, singular `.../learner/<id>/...`)
  so years of stored links still land,
- resolves to a screen plus its `learnerId` / `tutorId`, which travel *with*
  the navigation so backing out of a deep link restores the previous learner.

A link that arrives while signed out is held and applied once the user
authenticates.

## Badges

`@aivo/nav-registry` declares a `badgeSource` per destination. The native
shells never rendered one; they do now, from real server counts:

| Source | Read | Status |
| --- | --- | --- |
| `messages.unread` | sum of `Conversation.unread` from `listConversations()` | live |
| `notifications.unread` | unread rows from `listNotifications()` | live |
| `iep.tasks` | `TaskCenter.unreadCount` from `listBrainTasks("active")` | live |
| `attention.count` | `getTeacherAttentionCount()` — family-svc applies the roster's own `flag` rule | live |
| `notes.due` | `getTherapistNotesDueCount()` — sessions held with an empty notes column | live |

Two rules, both from the registry's own comment that *a badge never renders
from a guess*:

1. A failed read shows **no badge**, never a fabricated `0` — "no badge" means
   "nothing to tell you", and a 0 would state that as fact.
2. Every count is the **server's** assertion. `attention.count` and `notes.due`
   were dark precisely because no endpoint returned them, and the only way to
   fill them would have been to derive an "attention" or "overdue" state on the
   phone. They now read family-svc endpoints that apply rules the service
   already owns — the roster's `flag`, and a session whose date has passed with
   an empty notes column — so the app still renders only what the service says.

Reads are role-scoped: a parent has no attention count and a teacher has no
brain-task inbox, so firing those calls anyway would be a guaranteed 403 on
every foreground.

Counts refresh on mount and on every foreground transition, and clear on
sign-out and role switch. The number goes in the control's **accessible name**
("Messages, 3 new") — the pip itself is hidden from assistive tech, because
announcing it twice is noise.

Tabs and the tablet rail highlight the active **destination**, not the raw
screen id, so a contextual screen keeps its parent tab selected.
