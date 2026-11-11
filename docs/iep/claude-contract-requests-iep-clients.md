# IEP client → backend contract requests (Claude-owned)

Raised by the Devin React / React Native lane (prompt 02). Each row names a
client surface that is **fail-closed today** because the canonical backend
contract it needs does not exist on `main`. The clients will bind to these
exact shapes; until then they render an explicit unavailable state and make
no write. Nothing here is implemented in the frontend lane.

| # | Client surface | Today | Contract requested |
|---|---|---|---|
| C1 | Therapist / provider IEP input (`/therapist/iep-input/[requestId]`, mobile web-handoff) | Fail-closed: the legacy `POST /api/family/iep/:id/contribute` sent `{}` and minted a goal with no provider content, so the client no longer calls it. | `POST /api/iep/learners/:learnerId/provider-contributions` `{ clientRequestId, taskRequestId, versionId, kind: "present_levels"\|"goal_input"\|"service_recommendation"\|"progress_note", body (1..8000), evidenceRefs?: string[] }` → `201 { contribution: { id, state: "draft"\|"submitted"\|"incorporated"\|"declined", version, createdAt } }`; `GET …/provider-contributions?taskRequestId=` for readback; `POST /api/iep/provider-contributions/:id/submit { expectedVersion, clientRequestId }`; `409 stale_version`; caller must hold an active provider assignment for the learner (`resolveIepLearnerAccess`). Completing the task request should be server-side on submit, not a second client call. |
| C2 | Family released progress reports (web `/family/[learnerId]/reports`, mobile ParentIep) | No canonical released-report history, download, or acknowledgement read exists. | `GET /api/iep/family/:learnerId/progress-reports` → `{ reports: [{ id, periodLabel, releasedAt, deliveryState, contentHash, acknowledgedAt\|null }] }`; `GET /api/iep/progress-reports/:id/download` (guardian-scoped, signed URL or PDF stream); `POST /api/iep/progress-reports/:id/acknowledge { clientRequestId }` → receipt `{ id, acknowledgedAt, contentHash }`. Corrections must supersede, not double-count (see red-team progress finding). |
| C3 | Canonical create / save / submit / import on mobile (`IepCreate`, import review) | Mobile still uses the legacy `createIepDraft`; the draft is now actor/tenant/role-scoped and purged on sign-out, but there is no canonical draft resource to save to. | `POST /api/iep/plans` + `POST /api/iep/plans/:id/versions` already exist; requested: `PATCH /api/iep/versions/:id/draft { expectedVersion, clientRequestId, sections }` with `409 stale_version`, and `POST /api/iep/imports` `{ clientRequestId, documentRef }` → `{ importId, state, reviewItems[] }` so imported-document review can bind to persisted rows instead of client parsing. |
| C4 | Family request attachments | Requests are text-only (B06 rejects attachments); the client offers none. | Optional `evidenceRefs: string[]` on create / reply referencing an uploaded artifact, with guardian-scoped read. |
| C5 | Unlinked observation follow-up | Teacher entry now shows "held for review" when `createObservation` returns `{ linked: false }`, but cannot show the review task. | Include `taskId` and a guardian-safe `reason` code in the unlinked response (already partially present) and a `GET /api/iep/observations/:sourceEventId` readback so the client can display the persisted id once linked. |

Model-serving (prompts 04/05) has no client dependency from this lane; no
client claims model connectivity.
