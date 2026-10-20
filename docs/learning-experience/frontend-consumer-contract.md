# Complete Learning Experience (E1–E5) — frontend consumer contract v1

Status: **proposal from the frontend owner (Devin)**. Claude Code (backend/routing owner)
owns the canonical schemas, migrations, service routes and authorization. Where the
backend publishes different names, the backend wins and the frontend maps them in the
single client module per experience (`apps/web/src/lib/api/learning-experience/*.ts`).
Contract version: `lx.v1`. Every response carries `contractVersion: "lx.v1"`; the UI
treats an unknown major version as `unavailable`.

Base: `devin/1792460956-next-stage-frontend` (PR #251, stacked on #250 → main).

## 0. Rules every endpoint follows

- **Authority is server-derived.** The UI never sends `parentId`, `teacherId` or `classId`
  as authority. IDs in paths/bodies are *selectors*; the server re-authorizes them against
  the current session's tenant/relationships and answers `403 { error: "forbidden" }`.
- **Fail closed, no fixtures.** `404`, `501`, network failure or
  `{ error: "feature_disabled" }` ⇒ the UI renders the experience's *unavailable* state
  with a recovery action. The UI never substitutes sample data.
- **Writes are idempotent.** Every mutating call sends header `Idempotency-Key: <uuid v4>`
  generated once per user intent and reused on retry. Replays return the original result.
- **Optimistic concurrency.** Versioned records carry `version: number`; writes send
  `baseVersion`; a stale write returns `409 { error: "version_conflict", current }`.
- **Learner-safe copy.** `reasonCode` is for adults/operators only; learner surfaces render
  `learnerMessage` (server-localized) or the UI's own generic copy keyed by `state`.
- **Freshness.** Live reads carry `asOf` (ISO) and, where relevant, per-item `observedAt`.

### Capability read (feature flags within the current system)

`GET /api/bff/learning/api/learning/experience-capabilities?learnerId=<id>` (learnerId
optional for adult/teacher callers)

```ts
type LxCapabilityState = "enabled" | "disabled" | "unsupported" | "pending_consent";
interface LxCapabilities {
  contractVersion: "lx.v1";
  coLearning: { state: LxCapabilityState; reasonCode?: string };
  projects: { state: LxCapabilityState; reasonCode?: string };
  classroom: { state: LxCapabilityState; reasonCode?: string };
  offlinePackages: { state: LxCapabilityState; platforms: Array<"ios" | "android" | "web">; reasonCode?: string };
  learnerVoice: { state: LxCapabilityState; reasonCode?: string };
}
```
Entry points render only for `enabled`. A failed read hides entry points; direct
navigation to a route shows the unavailable state.

## E1 — Co-learning ("Help me help my child") — owner: tutor-svc

Replaces the trust-the-body `POST /api/tutor/session/:sessionId/co-learn` (it accepts a
caller-supplied `parentId`; see delta ledger E1-1).

| Method & path (via `/api/bff/tutor`) | Body | Response |
|---|---|---|
| `POST /api/tutor/co-learning/invitations` (learner device or adult) | `{ sessionId }` | `{ invitationId, code /*6 chars*/, expiresAt, sessionId }` |
| `POST /api/tutor/co-learning/join` (adult) | `{ code }` or `{ invitationId }` | `CoLearningSession` |
| `GET /api/tutor/co-learning/:coLearningId` | — | `CoLearningSession` |
| `GET /api/tutor/co-learning/:coLearningId/coach` (adult only) | — | `CoachView` |
| `POST /api/tutor/co-learning/:coLearningId/observations` | `{ kind, helpGiven[], note? , answerExposed: boolean \| "unsure" }` | `{ observationId, countsAs: "observation" }` |
| `POST /api/tutor/co-learning/:coLearningId/handback` | `{ baseVersion }` | `CoLearningSession` |
| `POST /api/tutor/co-learning/:coLearningId/leave` (adult) | `{ reason: "wrong_learner" \| "done" }` | `204`; unbinds the adult without ending the learner's lesson |
| `POST /api/tutor/co-learning/:coLearningId/end` | `{ baseVersion }` | `Debrief` |
| `GET /api/tutor/co-learning/:coLearningId/debrief` | — | `Debrief` |
| `GET /api/tutor/session/:sessionId/co-learning` (learner) | — | `LearnerCoLearningStatus` |
| `POST /api/tutor/co-learning/help-requests` (learner) | `{ sessionId }` | `{ requestId, state: "sent" \| "no_adult_available", fallback: "supported_route" }` |

```ts
type CoLearningState = "invited" | "active" | "handed_back" | "adult_disconnected" | "ended" | "expired" | "revoked";
interface CoLearningSession {
  contractVersion: "lx.v1"; coLearningId: string; sessionId: string; state: CoLearningState; version: number;
  learner: { learnerId: string; displayName: string };      // the ONLY child this join is bound to
  adultRole: "parent" | "caregiver" | "teacher" | "therapist";
  objective: { objectiveId: string; label: string; subject: string };
  device: "paired" | "shared";                               // shared ⇒ adult handoff screen required
  joinedAt: string | null; expiresAt: string | null;
}
interface CoachView {
  contractVersion: "lx.v1"; asOf: string; version: number;
  goalExplanation: string; currentStep: { stepId: string; label: string; phase: string };
  cue: { text: string; answerBearing: boolean } | null;      // answerBearing ⇒ never mirrored to learner UI
  listenFor: string[];
  options: Array<"wait" | "ask_question" | "demonstrate_example" | "offer_hint" | "take_break" | "hand_back" | "request_support">;
  lessonState: "in_step" | "on_break" | "independent_check" | "complete";
}
interface Debrief {
  contractVersion: "lx.v1"; demonstrated: string[]; neededSupport: string[];
  offscreenFollowUp: { text: string; materials: string[]; optional: true } | null;
  nextCheck: { label: string; dueAt: string | null } | null;
  exposure: "none" | "answer_exposed" | "unconfirmed";      // ≠ "none" ⇒ fresh item used for independent check
}
interface LearnerCoLearningStatus { active: boolean; adultRole?: CoLearningSession["adultRole"]; state?: CoLearningState }
```
Errors: `410 { error: "invitation_expired" }`, `403 { error: "not_linked" | "wrong_learner" | "wrong_tenant" }`,
`409 { error: "already_joined" }`. Reconnect = `GET /:coLearningId`; the server must never
re-bind to another child. Observation `kind`: `"tried_independently" | "needed_prompt" | "needed_demo" | "did_not_try" | "other"`;
`helpGiven`: subset of `options`.

## E2 — Projects & portfolio — owner: learning-svc (orchestrator); media via existing private media

| Method & path (via `/api/bff/learning`) | Notes |
|---|---|
| `GET /api/learning/projects?learnerId=` | `{ projects: ProjectSummary[] }` |
| `POST /api/learning/projects` | `{ learnerId, templateId, objectiveIds[], question }` → `Project` |
| `GET /api/learning/projects/:projectId` | `Project` |
| `GET /api/learning/projects/templates?learnerId=` | `{ templates: ProjectTemplate[] }` (reviewed only) |
| `GET /api/learning/projects/capabilities?learnerId=` | `{ cells: Array<{ subject, responseMode, state: "supported" \| "unsupported", reason? }> }` |
| `POST /api/learning/projects/:projectId/artifacts/:artifactId/revisions` | `{ baseRevisionId, content: ArtifactContent, clientEditId }` → `ArtifactRevision`; stale base ⇒ `409 { error: "revision_conflict", theirs: ArtifactRevision, yours: { revisionId } }` (both preserved server-side) |
| `POST /api/learning/projects/:projectId/artifacts/:artifactId/resolve` | `{ keepRevisionId, discardRevisionId? , mergedContent? }` |
| `POST /api/learning/projects/:projectId/uploads` | multipart via existing private media; `{ uploadId, state: "pending_upload" \| "processing" \| "ready" \| "rejected", reason? }`, resumable by `uploadId` |
| `POST /api/learning/projects/:projectId/feedback-requests` | `{ revisionId, tutorId? }` → `{ requestId, state }`; failure never touches the artifact |
| `POST /api/learning/projects/:projectId/suggestions/:suggestionId/decision` | `{ decision: "accept" \| "reject" }` |
| `POST /api/learning/projects/:projectId/milestones/:milestoneId/complete` | `{ baseVersion }` |
| `POST /api/learning/projects/:projectId/reflection` | `{ text?, mode, skipped: boolean }` |
| `POST /api/learning/projects/:projectId/complete` | `{ baseVersion }` → `Project` (`state: "completed"`); completion never sets evidence to linked |
| `GET /api/learning/portfolio?learnerId=` | `{ entries: PortfolioEntry[] }` |
| `POST /api/learning/portfolio/entries` | `{ projectId, revisionId, reflection? }` |
| `POST /api/learning/portfolio/entries/:entryId/shares` | `{ audience: Array<{ kind: "guardian" \| "teacher" \| "care_team"; relationshipId }>, revisionId }` → `PortfolioShare` |
| `DELETE /api/learning/portfolio/shares/:shareId` | revoke |
| `GET /api/learning/portfolio/entries/:entryId/revision` | `ArtifactRevision` pinned to the entry (owner) or to the caller's active share (adult); revoked share ⇒ `403` |
| `GET /api/learning/portfolio/shared-with-me` (adults) | entries shared to the caller, pinned to the shared revision |

```ts
interface ArtifactRevision {
  revisionId: string; parentRevisionId: string | null; createdAt: string; deviceLabel?: string;
  content: ArtifactContent;
  contributions: Array<{ by: "learner" | "adult" | "ai_suggestion_accepted"; actorLabel: string; span?: [number, number] }>;
}
type ArtifactContent = { kind: "text"; text: string } | { kind: "drawing"; mediaId: string } | { kind: "audio"; mediaId: string; transcript?: string } | { kind: "photo"; mediaId: string; altText: string };
interface Feedback { feedbackId: string; revisionId: string; source: "tutor" | "teacher" | "adult"; text: string; createdAt: string }
// UI rule: feedback whose revisionId ≠ artifact.currentRevisionId renders as "about an earlier version".
interface Project {
  contractVersion: "lx.v1"; projectId: string; learnerId: string; version: number;
  question: string; objectives: Array<{ objectiveId: string; label: string; subject: string }>;
  state: "draft" | "active" | "completed" | "archived";
  milestones: Array<{ milestoneId: string; label: string; state: "todo" | "done"; dueAt: string | null }>;
  artifacts: Array<{ artifactId: string; title: string; currentRevisionId: string; revisions: ArtifactRevision[]; conflict: null | { theirs: string; yours: string } }>;
  feedback: Feedback[]; suggestions: Array<{ suggestionId: string; revisionId: string; source: "tutor"; text: string; state: "open" | "accepted" | "rejected" }>;
  workload: { plannerItemId: string | null };              // one planner item; UI never adds a Today row itself
  evidence: { state: "not_evaluated" | "pending_review" | "linked"; criteria: string[] };   // never "mastered" from completion
}
interface PortfolioEntry { entryId: string; projectId: string; revisionId: string; title: string; reflection?: string; visibility: "private" | "shared"; shares: PortfolioShare[] }
interface PortfolioShare { shareId: string; revisionId: string; audience: Array<{ kind: string; label: string }>; state: "active" | "revoked"; createdAt: string; downloadedCopies?: number }
```
Local drafts: the client keeps unsaved text in account-scoped storage keyed
`lx:draft:<accountId>:<projectId>:<artifactId>` until a revision write succeeds.

## E3 — Teacher prepare / teach / review — owners: roster (identity/family-svc), learning-svc (classroom session)

| Method & path | Notes |
|---|---|
| `GET /api/bff/family/api/family/teacher/classes` | `{ classes: Array<{ classId, name, role: "lead" \| "co_teacher", learnerCount }> }` (multi-class read; authority server-side) |
| `GET /api/bff/learning/api/learning/classes/:classId/prepare?objectiveId=` | `{ objective, learners: Array<{ learnerId, displayName, accessNeeds: string[] /*labels safe for teacher*/, evidence: "none" \| "emerging" \| "secure", prerequisiteGap: boolean }>, previews: Array<{ experienceId, label }>, assignments: Array<{ assignmentId, version, state }> }` |
| `GET /api/bff/learning/api/learning/classes/:classId/objectives` | `{ objectives: Array<{ objectiveId, label, subject }> }` (current assigned/planned objectives for the class) |
| `GET /api/bff/learning/api/learning/classes/:classId/groups?objectiveId=` | `{ groups: Array<{ groupId, name, version, learnerIds[] }> }` |
| `POST /api/bff/learning/api/learning/classes/:classId/groups` | `{ objectiveId, name, learnerIds[] }` → `{ groupId, version }`; `PATCH`/`DELETE /groups/:groupId` |
| `POST /api/bff/learning/api/learning/classroom/sessions` | `{ classId, objectiveId, assignmentIds[] }` → `ClassroomSession` |
| `GET /api/bff/learning/api/learning/classroom/sessions/:sessionId/live` | `ClassroomLive` (poll ≤ 5 s; SSE optional later) |
| `POST /api/bff/learning/api/learning/classroom/sessions/:sessionId/commands` | `{ type: "pause_all" \| "resume_all" \| "start_group" \| "end_group" \| "pause_learner" \| "resume_learner" \| "end_session", targets?: { groupId?, learnerIds? }, expectedSeq }` → `{ commandId, seq, expiresAt, applied: string[], skipped: Array<{ learnerId, reason: "personal_break" \| "access_issue" \| "not_joined" }> }`; stale ⇒ `409 { error: "stale_command" }` |
| `GET /api/bff/learning/api/learning/classroom/sessions/:sessionId/review` | `{ nextTeaching: Array<{ text, evidenceRefs }>, misconceptions: Array<{ label, learnerCount, evidenceRefs }>, checkIns: Array<{ learnerId, displayName, reason }>, workToReview: Array<{ learnerId, projectId?, revisionId?, assignmentId? }> }` |
| `GET /api/bff/learning/api/learning/classroom/my-session` (learner) | `{ active: boolean, sessionId?, state?: "joined" \| "paused_by_teacher" \| "group" \| "ended", assignmentId? }` |

```ts
interface ClassroomLive {
  contractVersion: "lx.v1"; sessionId: string; classId: string; seq: number; state: "active" | "paused" | "ended"; asOf: string;
  learners: Array<{
    learnerId: string; displayName: string;
    attendance: "joined" | "not_joined" | "absent" | "left";
    connection: "online" | "stale" | "offline";             // never rendered as confusion
    personalBreak: boolean; accessIssue: boolean;
    helpRequest: { requestedAt: string } | null;
    evidenceSignal: { kind: "progressing" | "insufficient_evidence" | "misconception"; observedAt: string } | null;
    groupId: string | null;
  }>;
}
```
The UI discards a live payload whose `sessionId` ≠ the selected session or whose `seq` is
older than the last applied one; switching class clears all live state.

## E4 — Downloadable lessons — owners: content distribution (content-svc) + learning-svc reconciliation

| Method & path | Notes |
|---|---|
| `GET /api/bff/content/api/content/offline/catalog?learnerId=` | `{ packages: Array<{ packageId, version, title, objectives, sizeBytes, accessModes, languages, supports: OfflineSupport }> }` |
| `POST /api/bff/content/api/content/offline/packages/:packageId/authorize` | `{ learnerId, version, platform }` → `OfflineManifest` (or `403 { error: "not_eligible" }`) |
| `POST /api/bff/learning/api/learning/offline/reconcile` | `{ learnerId, packageId, packageVersion, deviceId, ops: OfflineOp[] }` → `{ results: Array<{ opId, outcome: "accepted" \| "duplicate" \| "pending_validation" \| "conflict" \| "rejected_ineligible", reason? }> }` |

```ts
interface OfflineManifest {
  contractVersion: "lx.v1"; packageId: string; version: string; learnerId: string;
  assets: Array<{ assetId: string; url: string; sha256: string; bytes: number; required: boolean; kind: "lesson" | "audio" | "image" | "captions" | "alt_text" }>;
  policy: { validUntil: string; maxOfflineHours: number; serverIssuedAt: string };   // clock rollback: now < serverIssuedAt ⇒ invalid
  supports: OfflineSupport;
}
interface OfflineSupport { localPractice: boolean; artifactEditing: boolean; speech: "unsupported" | "on_device"; generation: "unsupported" }
interface OfflineOp {
  opId: string; createdAt: string;
  kind: "attempt" | "artifact_revision" | "reflection";
  payload:
    | { kind: "attempt"; lessonId: string; itemId: string; response: unknown; startedAt: string; durationMs: number }
    | { kind: "artifact_revision"; projectId: string; artifactId: string; baseRevisionId: string; content: ArtifactContent; clientEditId: string }
    | { kind: "reflection"; workRef: { kind: string; id: string }; tried?: string; helped?: string; nextTry?: string; helpWanted?: string; mode: string; skipped: boolean };
}
```
Package `Ready` only when every `required` asset is stored and its sha256 verified.
Offline attempts are always shown as "waiting to check"; the client never shows a score.
Web: capability `offlinePackages.platforms` without `"web"` ⇒ web shows the honest
"downloads work in the AIVO app on phones and tablets" state.

## E5 — My learning, my voice — owner: family-svc (learner profile/choice owner)

| Method & path (via `/api/bff/family`) | Notes |
|---|---|
| `GET /api/family/learner/goals?learnerId=` | `{ goals: LearnerGoal[] }` |
| `POST /api/family/learner/goals` | `{ learnerId, text?, mode: "text" \| "speech" \| "picture" \| "choice" \| "aac", choiceId?, objectiveId?, projectId? }` → `LearnerGoal` |
| `PATCH /api/family/learner/goals/:goalId` | `{ baseVersion, text?, state?: "active" \| "paused" \| "done" }` |
| `POST /api/family/learner/reflections` | `{ learnerId, workRef: { kind, id }, tried?, helped?, nextTry?, helpWanted?, mode, skipped, assistedBy?: "adult" }` |
| `GET /api/family/learner/support-card?learnerId=` | `SupportCard` |
| `PUT /api/family/learner/support-card` | `{ learnerId, baseVersion, strengths[], preferences[], helpfulSupport[], requests[] }` |
| `GET /api/family/learner/support-card/audiences?learnerId=` | `{ audiences: Array<{ relationshipId, kind, label, policyRequiredAdult: boolean }> }` |
| `POST /api/family/learner/support-card/shares` | `{ learnerId, relationshipIds[], cardVersion }` → `SupportShare`; conflict with required support ⇒ `409 { error: "policy_conflict", learnerMessage, reviewTaskId }` |
| `DELETE /api/family/learner/support-card/shares/:shareId` | revoke |
| `GET /api/family/adult/support-requests` | requests shared to the caller |
| `POST /api/family/adult/support-requests/:shareId/acknowledge` | `{ note? }` |

```ts
interface LearnerGoal { goalId: string; version: number; text: string; mode: string; state: "active" | "paused" | "done"; objective?: { objectiveId: string; label: string }; projectId?: string; nextStep: string | null; workloadFit: "fits" | "over_budget" | "unknown" }
interface SupportCard { version: number; strengths: string[]; preferences: string[]; helpfulSupport: string[]; requests: string[]; shares: SupportShare[] }
interface SupportShare { shareId: string; cardVersion: number; audience: Array<{ relationshipId: string; label: string }>; state: "sent" | "acknowledged" | "routed_for_review" | "revoked"; acknowledgedAt: string | null; reviewTaskId: string | null }
```
The card never contains diagnoses, restricted notes, inferred emotions or grade-equivalent
labels; the UI offers free-text/picker fields only and shows a preview before sharing.
Skipping a reflection is a first-class action (`skipped: true`) with no credit impact.

## Open items for the backend owner (blocking full integration)

1. **Offline lesson payload schema** — the format of a `kind: "lesson"` asset, so the native app can play a downloaded lesson. Until published, Ready packages show "opens when lesson playback ships" and no offline ops are enqueued.
2. **OfflineOp payload** — the shapes above are the frontend proposal; confirm or replace.
3. **Co-learning `leave`, project `complete`, portfolio pinned `revision`, class `objectives` and `groups` reads** were added during frontend build; confirm.
4. **Replace `POST /api/tutor/session/:sessionId/co-learn`** (trusts body `parentId`) with the invitation/join flow.
