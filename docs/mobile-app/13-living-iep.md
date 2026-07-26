# Living IEP

## One vertical, four role variants

There is a single native Living IEP implementation, not four unrelated ones:

| File | Lines | Serves |
| --- | --- | --- |
| `IepLiving.tsx` | 985 | teacher, therapist — the full authoring/review vertical |
| `IepCreate.tsx` | 570 | teacher, therapist — draft creation |
| `IepImport.tsx` | 337 | teacher, therapist — ingestion + per-item decisions |
| `ParentIepReview.tsx` | 385 | parent — plain-language review, consent, own-row signature |
| `CaregiverIepAdvisory.tsx` | 126 | caregiver — advisory contribution only |

Parent and caregiver get variants because their authority genuinely differs,
not because the code was copied: a parent signs their own row and gives
consent; a caregiver contributes observations and acknowledges, and **no
approval or consent control exists on their surface at all**.

## Coverage

Present levels (PLAAFP), goals and objectives, accommodations, services,
progress monitoring and goal timelines, meetings, team, consent, signatures,
recommendations, amendments, version history, comments, change requests, audit
log, prior written notice, activation gating, goal bank, and export.

## Rules the surfaces enforce

- **An active signed IEP is never mutated directly.** Changes go through
  amendments, which the server gates.
- Field- and role-level permissions are enforced **server-side** on every
  `/api/iep/*` call; per-learner access is re-verified per request. The client
  mirrors policy, it never grants.
- Signature and consent authority come from the session. The client displays
  the actor and sends no `actorRole`.
- Recommendations are never auto-applied. Each decision returns an operation
  receipt.

## Reachability

`iep-review` is a learner-scoped **phone tab** for the parent. It used to
resolve the learner only from a drill-in `detail`, so tapping the tab always
landed on a roster picker — even for a parent with one child. It now opens the
active learner's IEP, and the roster picker remains only for the genuine
no-selection case (where choosing also records the selection app-wide).
