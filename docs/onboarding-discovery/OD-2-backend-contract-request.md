# OD-2 — Backend contract request (onboarding → discovery)

From: client lane (React web + React Native). To: backend lane.
Base: `origin/main` @ `347925ee848cea1ec4c08cb00bfc01d7e74eded9`.

The clients fail closed where a field below is absent — they do not infer it.
Each item names the reader that will consume it.

## 1. Parent roster carries setup stage

`GET /api/parent/learners` (and the family activity-feed roster) — add per
learner: `onboardingStage` (one of the projection's stage ids) and
`setupComplete: boolean`, so `/onboarding/setup` and native resume can route a
returning parent to the exact stage without reading every learner's
projection. Today the clients ask the parent to choose.

## 2. Invitation acceptance returns the authorized task

Invitation accept (family-svc collaboration and identity-svc invites) —
return, for the accepted grant: `learnerId`, `role`, `access:
"observe" | "contribute_required" | "contribute_optional"`, and when a
structured contribution is granted, `assessmentTaskId` plus
`taskState: "not_started" | "draft" | "submitted"`. Clients will render Start /
Resume / View submission only from these fields.

## 3. Adult assessment submission sync state

Assessment submit/readback — expose `syncState: "accepted" | "sync_pending" |
"canonically_accepted" | "counted"` and the submitting actor id, so the receipt
shows the current actor's own submission and never treats a submitted snapshot
as synchronized.

## 4. Discovery canonical state projection

One read per learner (e.g. `GET /api/baseline/:learnerId/state`) returning
`state: "waiting" | "startable" | "in_progress" | "paused" |
"ready_to_finalize" | "finalize_blocked" | "finalized" | "reviewed" |
"superseded"`, plus `sessionId`, `profileVersion` (when finalized), and
`blockedReason` (typed). The native runner currently derives these from
start/respond/finalize responses.

## 5. Profile review bound to the finalized session

Profile revisions — include `sourceSessionId` on each revision so profile
review can assert it is showing the revision the just-finalized session
produced (the native runner already hands back `{ sessionId, profileVersion }`).

## Backend answer

All five items are shipped on the integrated branch. The shapes, the owner of
each field and the client rule for each are in
[`docs/discovery-handoff/BD-2-backend-contract-ledger.md`](../discovery-handoff/BD-2-backend-contract-ledger.md),
section 6.

| Item | Where it is |
| --- | --- |
| §1 roster setup stage | `GET /api/parent/learners`: `onboardingStage`, `setupComplete` (present only when the canonical service answered) |
| §2 authorized task | `GET /api/assessments/:learnerId`: `task { access, assessmentTaskId, requirementId, taskState }`; the accept response names the grant (`learnerId`, `role`) |
| §3 sync state | same read and the submit response: `syncState`, `respondentId` |
| §4 discovery state | `GET /api/baseline/:learnerId/state[?sessionId=]` |
| §5 revision source | `sourceSessionId` on every profile revision |

The clients now read §1 (setup home), §2 and §3 (accept page and the
instrument's submitted panel) and the run contracts behind §4 (both runners);
see section 7 of the contract ledger. What no screen reads yet is listed there
and stays open in `docs/release/onboarding-discovery-certification.json`.
