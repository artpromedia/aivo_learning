# Child-profile adaptive teaching — frontend consumer contract (Prompt F → B/R)

Status: **proposal from the frontend owner**. The backend owner (Prompt B) owns the
canonical contract; field names below are what the web/native UI will read. If B
publishes different names, B's names win and the frontend maps them. Every field is
**optional on the wire**: absent ⇒ the UI renders today's behaviour, never a guess.

Base: main `04cd8e6f2`. UI inventory: `docs/adaptive-learning/child-profile-frontend-inventory.md`.

## 1. Help actions — `POST /api/learning/lesson-shell/:sessionId/event`

Today `another_way_requested` returns `support: null` when the step has no stored
alternate; `explain_again_requested` and `read_aloud_requested` only tick the clock.
The UI now shows an honest "nothing different ready" / "didn't go through" notice and
blocks duplicate taps. To show *changed teaching* the response needs:

```ts
supportOutcome?: {
  result: "changed" | "alternate_served" | "refused" | "unavailable" | "access_only";
  // "access_only": read-aloud / captions — access, not a hint, not a replan
  reasonCode?: string;          // operator/adult only; never rendered to the learner
  learnerMessage?: string;      // localized, learner-safe; rendered verbatim
  nextActions?: Array<"hint" | "ask_tutor" | "break" | "try_with_me" | "ready_to_try">;
}
revision?: {                     // present when result === "changed"
  planId: string; planVersion: number; segmentId: string;
  steps: LessonShellStep[];      // the actual new segment to render (same wire step shape)
  cursor: { stepIndex: number; stepId: string };
  returnTo?: { objectiveId: string; label: string }; // learner-safe target label
}
countsAs?: "access" | "teaching_support" | "none"; // evidence class of this action
```

New event types the UI is ready to send (reuse existing names if equivalent):
`break_it_down_requested`, `try_with_me_requested`, `ready_to_try`. The UI will only
expose a control whose event the server declares supported (see §4 `supportedActions`).

Conflict: a stale `planVersion` ⇒ HTTP 409 `{ error: "plan_version_conflict", current: { planVersion, cursor } }`;
the UI re-reads the session and renders the server's position — it never overwrites.

## 2. Answer — `POST /:sessionId/answer`

The UI now sends `clientMs` only when it measured the attempt. It will additionally send
when the step carries them: `stepVersion`, `planVersion`, `itemId`. Answer exposure:
the UI needs `exposure?: { revealed: boolean; via: "show_me" | "hint" | "narration" | null }`
per step on prepare/resume so a revealed item is not presented as a fresh independent check.

## 3. Resume — prepare `status: "resume"`

To restore the learner's actual position after break / device change, resume needs the
already-served support for the current step: `revealedHints: string[]`,
`anotherWayText: string | null`, `showMeText: string | null`, plus `exposure` (§2).
Today the UI resets these on resume (inventory §2).

## 4. Prepare additions

```ts
supportedActions?: Array<"another_way" | "break_it_down" | "show_me" | "try_with_me" | "ready_to_try">;
entryCheck?: { offered: boolean; sessionId: string | null; domain: string } // "Let's see where to start"
learnerState?: LearnerSafeState // §5, when status !== "ready"
```

## 5. Error / recoverable states the UI will render

Map to existing wire conventions (prepare `status` + `reason`, or HTTP error `{error}`).
The UI keys learner copy on these exact strings; unknown codes fall back to the generic
recoverable screen with work saved. Technical detail is never shown to the learner.

| code | learner copy intent | adult/operator |
|---|---|---|
| `profile_temporarily_unavailable` | "We're getting your lesson ready — try again in a moment." | show reason |
| `no_evidence_yet` | offer "Let's see where to start" | "No measured evidence in this subject yet" |
| `objective_ambiguous` | clarification chooser (`choices: {id,label}[]`) | — |
| `objective_unresolved` | "Let's pick something to work on" | reason |
| `prerequisite_content_missing` | recoverable, work saved | coverage task id |
| `access_mode_unavailable` | offer another response method | which mode |
| `capability_unsupported` | recoverable, no generic easier lesson | cell |
| `plan_conflict` | re-read silently, show saved position | — |
| `authority_revoked` | "Ask your grown-up to check this lesson" | which authority |
| `content_recalled` | "This activity was updated" + restart | version |
| `offline_pending` | already handled client-side | — |

Existing resolver errors the UI now maps explicitly (no backend change needed):
`assignment_not_found`, `assignment_withdrawn`, `assignment_changed`,
`objective_unconfirmed`, `not_in_cohort`, `holiday_item_not_found`,
`holiday_plan_not_active`, `lesson_generation_unavailable`, `content_quarantined`.

## 6. Adult read models (parent/teacher domain + session summary)

`SessionAdaptiveSummary.lastingVsDone.retentionChecks/transferChecks` is `{tracked:false}`
today and the UI says "not tracked". When B tracks them the UI expects
`{ tracked: true, state: "pending" | "demonstrated" | "not_demonstrated", dueAt, completedAt, evidenceIds }`.
Also wanted per session: `requestedGoal`, `reportedStart` (adult-reported, labelled reported),
`reteach: Array<{ at, trigger, from, to, reason }>` (what was retaught and why),
`unresolvedBarriers: Array<{ kind: "access" | "vocabulary" | "uncertain", note }>`.

## 7. Entry check

UI no longer hard-codes Cadence/music: it offers the check for whichever domain the
adaptive-domains read returns with `entryCheck.available === true`, using that
domain's `subjectKey`. Science (Spark) appears as soon as B registers a policy.
