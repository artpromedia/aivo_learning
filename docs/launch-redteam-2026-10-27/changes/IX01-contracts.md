# IX01 — the frozen contracts the frontends build against

**This is the single handoff for FX01–FX05.** Every payload below exists on
this branch, is pinned by a contract test in its owning service, has a typed
fixture in `@aivo/ui-state-contracts` (`packages/ui-state-contracts/src/
payloads.ts`) for the `NEXT_PUBLIC_AIVO_CONTRACT_STUBS=1` stubs, and — where
the web calls it through the BFF — has an allowlist entry in
`apps/web/src/lib/services/bff-allowlist.ts`. Import the fixtures; do not
hand-copy shapes. Closed enums are exported as consts beside each fixture.

Where this doc and the IX01 prompt text disagree, THIS DOC (and the fixtures)
follow the code's reality; each deviation is marked **[deviation]**.

Contract tests (the freeze): `services/assessment-svc/test/
ix01-contract-placements.test.ts`, `services/learning-svc/tests/
ix01-contract-lesson-shell.test.ts`, `services/engagement-svc/tests/
ix01-contract-levels.test.ts`. A backend change that moves a shape breaks one
of these, never the web silently.

---

## 1. Placements — "Here is where you start" (FX01) — real since BX02

`GET /api/baseline/:learnerId/placements` (assessment-svc; BFF: GET
`assessment /api/baseline/:param/placements`).
**[deviation]** The prompt wrote `/api/assessment/baseline/:id/placements`;
the real route lives under the service's own `/api/baseline` prefix.

```ts
// FIXTURE_BASELINE_PLACEMENTS — BaselinePlacementsPayload
{
  learnerId: string,
  gradeBand: string | null,
  baselineCompletedAt: string | null,   // ISO; null = never finished
  placements: Array<{
    subjectKey: string,                 // canonical ("math", "social-studies", …)
    tutorSlug: string | null,
    status: "placed" | "insufficient_items" | "not_measured" | "observation",
    deliveryBand: string | null,        // ALWAYS null for social/speech
    confidence: number | null,          // 0..1, only when status === "placed"
    itemsSeen: number,
  }>,
}
```
`BASELINE_PLACEMENT_STATUSES` is the closed status set. Render rules:
`placed` = measured band; `insufficient_items`/`not_measured` = served at the
enrolled grade AND the copy must say so; `observation` (SEL) = evidence
exists, never a band. 14 academic rows + `social` + `speech`.

## 2. Lesson-shell prepare (FX01/FX04) — real since BX01/BX02/BX03

The READY response's goal card and probe label
(`FIXTURE_PREPARE_LESSON_GOAL`, `FIXTURE_PREPARE_PLACEMENT_PROBE`):

```ts
lessonGoal: {
  goal: string,
  kind: "objective" | "practice" | "probe",       // LESSON_GOAL_KINDS
  warmUp: string | null,                          // ALWAYS non-null on a bridge serve
  role: "target" | "bridge" | "unbound" | "open_topic" | null,  // SERVED_ROLES
  supports: Array<"read_aloud" | "visuals" | "small_steps">,
  bridgeKind: string | null,
  plannedSessions: { low: number, high: number } | null,
}
placementProbe?: {                                 // present iff kind === "probe"
  subjectKey: string,
  reason: "insufficient_items" | "not_measured",   // closed set
  tutorSlug: string,
}
```
**[deviation]** The prompt asked for a typed `placement_probe` STATE; BX02
shipped the probe as a labelled READY serve (`lessonGoal.kind: "probe"` +
`placementProbe`) — the learner still gets a lesson, honestly labelled
("Let's find your level"), never a refusal. `servedRole` for adult surfaces
rides `quality_gate_result`, not the learner payload.

Typed NON-ready replies (fixtures + `PREPARE_TYPED_REPLY_STATUS` map
code→HTTP): 422 `unknown_graph_skill` (+graphSkillId, subject), 403
`open_topic_disabled` (retryable:false), 429 `open_topic_daily_cap`
(retryable:true, cap), 503 `open_topic_unavailable` (retryable:true, reason),
503 `lesson_generation_unavailable` (retryable:true, state:"preparing",
reason). Every one carries `error === code`.

New prepare REQUEST fields (BX03): `objectiveGraphSkillId?: string` (from
intake; server re-validates) and `openTopic?: { subjectText: string }`
(kill-switched server-side; expect the 403 until the open-topic scorecard is
sealed).

## 3. Complete response rewards (FX02) — real since BX04

`POST /api/learning/lesson-shell/:sessionId/complete` →
`FIXTURE_LESSON_COMPLETE_REWARDS` (`LessonCompleteRewardsEnvelope`):

```ts
rewards?: {                 // ABSENT when the sync echo missed — NEVER null.
  xpAwarded: number,        // server-computed; the outbox still lands the award
  totalXp: number,
  level: number,
  xpForNext: number,
  levelUp: { from: number, to: number } | null,
  newBadges: string[],
  streak: { current: number, tier: string },
  questsAdvanced: Array<{ questId: string, score: number, completed: boolean }>,
}
```
**[deviation]** Richer than the prompt's sketch (`totalXp`, `xpForNext`,
`questsAdvanced` exist; `levelUp` carries no tutorSlug). When `rewards` is
absent, render a neutral "XP on its way" state — the award is durable
(transactional outbox), only the echo raced.
**Breaking call sites to DELETE (the backend refuses them with 400
`client_xp_not_allowed`):** `apps/web/src/lib/api/index.ts` `awardXp`
(~line 1061) and the completion-screen award call in
`apps/mobile/src/screens/Complete.tsx` (~lines 50-67). `xpAmount` is gone
from the public award schema; only `sel_checkin`, `break_activity`,
`daily_login` remain client-postable, each requiring an `evidenceRef` and
subject to daily caps (429 `daily_event_cap`).

## 4. Levels (FX02/FX01) — real since BX04 (+BX01 fields)

`GET /api/engagement/learners/:learnerId/levels` (BFF: GET `engagement
/api/engagement/learners/:param/levels`) → `FIXTURE_ENGAGEMENT_LEVELS`:

```ts
{ learnerId: string,
  levels: Array<{
    tutorSlug: string, subjectKey: string,
    deliveryBand: string | null, gradeBand: string | null,
    skillsMastered: number, skillsToGrade: number, caughtUp: boolean,
  }> }
```

## 5. Tutors readiness (FX04 hub) — real since IX01 (BX03/BX05 semantics)

`GET /api/learning/lesson-shell/tutors` — unchanged `{ tutors, homework }`.
With `?learnerId=` (authed, learner-access checked) additionally:

```ts
{ learnerId: string,
  readiness: Record<tutorSlug, {
    readiness: "ready" | "practice_only" | "preparing" | "none",  // TUTOR_READINESS_STATES
    nextLessonTitle: string | null,
    deliveryBand: string | null,
  }> }
```
(`FIXTURE_LESSON_SHELL_TUTORS`, `FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER`.)
A projection for the hub — prepare remains the authority and may still answer
its own typed states.

## 6. Topic intake (FX04) — real since BX03

`POST /api/learning/lesson-shell/intake` `{ learnerId, text? , photoRef? }`
(BFF entry added) → the `IntakePayload` union
(`FIXTURE_INTAKE_RESOLVED` / `FIXTURE_INTAKE_UNRESOLVED` /
`FIXTURE_INTAKE_OPEN_TOPIC`, `INTAKE_STATES`):

```ts
| { state: "resolved", tutorSlug, graphSkillId, gradeTarget,   // skill's own band, non-null
    confidence: "high" | "medium", skillTitle, standardCode: string | null }
| { state: "unresolved", reason, tutorSlug?, openTopicAvailable: boolean }
| { state: "open_topic",
    openTopic: { subjectText, tutorSlug, gradeTarget, deliveryLevel },
    prepareTutorSlug: string }
```
**[deviation]** The prompt sketched `{state:"unresolved", suggestions:
tutorSlug[]}` — reality carries the detector's single `tutorSlug` plus
`openTopicAvailable`; with the open-topic switch on, unresolved text routes
to the `open_topic` state instead of a dead end. On `resolved`, call prepare
with `objectiveGraphSkillId`; on `open_topic`, call prepare with
`tutorSlug: prepareTutorSlug` + `openTopic`.

---

## Mechanics

- **Stub fixtures**: `import { FIXTURE_* } from "@aivo/ui-state-contracts"`
  (source: `packages/ui-state-contracts/src/payloads.ts`). The package also
  carries the journey-surface state unions the E2E ids use.
- **BFF allowlist**: three new entries (placements, levels, intake) in
  `apps/web/src/lib/services/bff-allowlist.ts`; tutors/prepare/complete were
  already listed. `node apps/web/scripts/extract-bff-calls.mjs --check` is
  green on both targets. platform-admin's allowlist is deliberately
  untouched (learner/parent payloads; the admin proxy stays minimal).
  **[deviation]** The prompt named `scripts/ci/extract-bff-allowlist.mjs`;
  the real extractor is `apps/web/scripts/extract-bff-calls.mjs`.
- **api-client**: `packages/api-client` generates types for
  iep-svc/identity-svc/family-svc ONLY — assessment/learning/engagement were
  never in it, and widening it is its own workstream. **[deviation]** The
  frozen source of truth for these six payloads is the fixtures + contract
  tests above, not api-client regeneration.
- **Which BX makes each real**: placements+probe = BX02 (merged); goal
  card/servedRole = BX01 (merged); rewards+levels = BX04 (merged, hardened
  by review-fixes-2026-10-25); intake/open-topic/readiness = BX03 + IX01
  (merged). Nothing here waits on an unmerged backend — the stubs are for
  Devin's early-merge flow, not for missing payloads.
