# Web learner identity matrix (lane W2)

Worktree /home/user/aivo-s16, branch burn/s16. Written 2026-11-15.

Web learner identity under test: `{sub: learners.id, role: "LEARNER", tenantId, no learnerId claim}`
(apps/web signInLearner -> setSession(learners.id) -> BFF mints sub = session.userId).
Identity-issued learner token: `{sub: users.id, role: "LEARNER", tenantId, learnerId: learners.id}`.

How the call list was built: a transitive import closure of every non-test file under
apps/web/src/app/learner (700 files), then every lib/api export those files import
(named imports and `api.X` uses of `import * as api`) that issues a `viaService*` call
or an `/api/bff/<svc>` fetch. Learner pages make no other upstream call with the learner's
bearer: their server-side reads (consent, device profiles, PIN) go to the web database
directly (`@/server/db/client`), not through a service.

Shared change (other agent, commits 70713bdd3 + 92c067651): `resolveLearnerAccess` gained an
OPT-IN `learnerSession` input. Only tutor-svc `loadAuthorizedLearner` opts in. So
"fixed by the shared change" applies to tutor-svc routes gated only by loadAuthorizedLearner.
Every other caller of resolveLearnerAccess still does not see a web learner as self unless
it has its own bridge.

Legend: ACCEPTED (before this lane) / FIXED-SHARED (shared change alone fixes it) /
FIXED-W2 (fixed in this lane, commit named) / BY-DESIGN (refused for both identities by a
stated rule) / CANNOT-TELL.

## tutor-svc

| Call (web lib) | Route | Gate | Web learner | Notes |
|---|---|---|---|---|
| listTutorsForLearner | GET /api/tutors/entitlements/:learnerId | store.ts resolveLearnerForEntitlements (lookup by learners.id or userId; tenant equality only) | ACCEPTED | Wider than needed: any same-tenant caller reads any learner's entitlements (pre-existing, not changed). |
| effective-availability (tutor page + hub) | GET /api/tutors/:tutor/availability?learnerId= | loadAuthorizedLearner | FIXED-SHARED | The reported defect (403 no_active_relationship). |
| k-lessons getKLessonEligibility / openKLesson / steps / answer / skip / complete / receipt | /api/tutor/k-lessons/* | loadAuthorizedLearner (resolveKBand, session loaders) | FIXED-SHARED | See kindergarten answer below. try-at-home ack writes `byUserId = sub` (attribution, no FK). |
| agent session open/turn/close/plan, sessions/:id/actions, evidence, memories | /api/tutor/agent/* | loadAuthorizedLearner (agentSession.ts, learningPlan.ts) | FIXED-SHARED | learningPlan replan stores `actorId = sub` (attribution only; never compared). |
| surfaceScoring submit, surface-submissions, scoring-receipts | /api/tutor/surface-submit, surface-submissions/:op, scoring-receipts/:id | loadAuthorizedLearner (surfaceSubmit.ts, tutorSurface.ts, receiptConfirmation.ts) | FIXED-SHARED | receipt confirmation writes `confirmedBy = sub` varchar (adult-attributed path; never compared). |
| chat / tutor session / recommendation candidates / EF | /api/tutor/session/*, chat, ef, recommendation candidates | loadAuthorizedLearner | FIXED-SHARED | EF rate limit buckets by `sub`: the two identities of one learner get separate buckets (cosmetic). |
| listHomework, uploadHomework, recognition, artifact, homework session start/state/message/complete, correction | /api/tutors/homework/* | homework.ts verifyLearnerOwnership / authorizeHomeworkLearnerRead (`sub === learnerId` or learnerId claim) | ACCEPTED | Already bridged. capturedBy / createdBy = sub (uuid, no FK, attribution only). Hardening gap: the `sub === learnerId` shortcut has no role or tenant check (see H1). |

## learning-svc

| Call | Route | Gate | Web learner | Notes |
|---|---|---|---|---|
| lesson-shell prepare/answer/event/explainer/pause/complete/summary/task-draft/representations, tutors | /api/learning/lesson-shell/* | lib/tenant.ts checkLearnerAccess (own LEARNER bridge: claim or sub === learnerId, tenant-bound) | ACCEPTED | |
| getLessonStageSession, sessions, mission, entry-check, adaptive/*, progress-to-grade-level, holiday-today, offline catalog, explanations | /api/learning/learners/:id/*, /sessions/:id | requireLearnerAccess(+Typed) -> checkLearnerAccess | ACCEPTED | entry-check writes createdByUserId = sub (uuid, no FK). |
| learner surfaces (math task, capture, answer) | /api/learning/surfaces/* | requireLearnerAccess(Typed) | ACCEPTED | |
| scratch-pad sessions/autosave/submit | /api/learning/scratch-pad/* | lib/scratch-pad-access.ts (sub === learners.userId OR learners.id) | ACCEPTED | Hardening gap: the learners.id match has no role check (H1). |
| projects / portfolio / milestones / artifacts / suggestions / co-learning (learner side) | /api/learning/learners/:id/projects..., /projects/:id, /artifacts/:id, co-learning/sessions/:id/* | lib/learning-experience.ts requireLearnerRelationshipAccess (own LEARNER bridge) | ACCEPTED | createdByUserId = caller.sub (attribution, no FK; never compared on these routes). |
| classroom live: learner/classroom-sessions, join, me, heartbeat, ack, break, access-issue, help-requests | /api/learning/learner/classroom-sessions, /classroom-sessions/:id/{join,me,...} | resolveSelfLearner (matched learners.userId = sub unless a claim was present) | FIXED-W2 9d70b3e98 | Was 404 learner_not_found. Not touched by the shared change (no resolveLearnerAccess). Proven by tests/web-learner-self-classroom-live.integration.test.ts. |
| topic intake | POST /api/learning/lesson-shell/intake | checkLearnerAccess | ACCEPTED | |

## engagement-svc

| Call | Route | Gate | Web learner | Notes |
|---|---|---|---|---|
| getLearnerLevels (hub, path map, complete overlay) | GET /api/engagement/learners/:id/levels | lib/learner-access.ts requireLearnerAccess -> resolveLearnerAccess (no opt-in) | FIXED-W2 82cee1e23 | Was the uniform 404. Shared change does NOT fix it (opt-in not passed). Local bridge, LEARNER + tenant; isSelf now true for both identities (self reads stay unaudited). Levels then forwards the bearer to learning-svc progress (accepted). |

## billing-svc

| Call | Route | Gate | Web learner | Notes |
|---|---|---|---|---|
| getLearnerUsage (hub weekly meter) | GET /api/billing/learners/:id/usage | learner-billing.ts scopeLearner (`sub === learners.userId`) | FIXED-W2 489fcda19 | Was 403. Same gate: /plan, /entitlements, /subjects (read). |
| requestParentUpgrade (tutor page, homework capture) | POST /api/billing/learners/:id/upgrade-requests | scopeLearner | FIXED-W2 489fcda19 | requested_by_user_id references users.id: a learner scope now writes learners.userId (same value for both identities) there and as the audit actor, so the web identity cannot hit an FK violation. Learner still cannot PUT /subjects. |
| (not reached by learner app) | /api/billing/... focus-addons | focus-addons.ts same `sub === learner.userId` pattern | not reached | Latent: only parent pages call Focus routes. |

## assessment-svc

| Call | Route | Gate | Web learner | Notes |
|---|---|---|---|---|
| learner-preferences (settings) | GET /api/assessments/accessibility-preferences/:id, POST .../accessibility-preferences | accessibility-preferences.ts authorizeLearnerAccess (`role LEARNER && sub === learners.userId`) | FIXED-W2 019134da1 | Was 403. Proven by test/accessibility-preferences-web-learner-db.test.ts. |
| getBaselineAccessModes (K stage) | GET /api/assessment/baseline/access-modes | lib/learner-access.ts canAccessLearner (LEARNER: sub === userId or learners.id) | ACCEPTED | |
| adaptive baseline start/respond/finalize/pause/placements, requirements, state | /api/baseline/:id/*, /api/assessments/baseline/:id/requirements | baseline-run-authority (LEARNER: sub === userId or learners.id), profile-read-authorization | ACCEPTED | |
| getBaselineReadiness (DiscoveryReadyCard) | GET /api/assessments/baseline/:id/readiness | readiness-read-access.ts: `role LEARNER -> null` | BY-DESIGN | Adult readiness projection; refused for both identities. The card shows nothing to a learner either way. |
| recordKObservation (K stage, PRE_SYMBOLIC step) | POST /api/assessment/k/observations | prek-observations.ts: LEARNER -> 403 adult_observer_required | BY-DESIGN | Refused for both identities; see decision D1. |

## family-svc

| Call | Route | Gate | Web learner | Notes |
|---|---|---|---|---|
| getLearner (presentation) | GET /api/family/learners/:id/detail | read-policy authorizeLearnerRead (self: sub === learnerId or learnerId claim) | ACCEPTED | |
| getLearnerRewards, listLessonRuns | /api/family/learners/:id/rewards, /lesson-runs | read-policy | ACCEPTED | |
| listQuizzesForLearner, notify, capture-policy, interests, learner voice | /api/family/learner/quizzes, /notify, /learner/capture-policy, /learner/interests, /learner/voice/* | auth.ts resolveLearnerRowId (claim, then sub as learners.id, then sub as users.id; tenant-bound) | ACCEPTED | Voice rows record contributorUserId = sub (learners.id for web, users.id for identity tokens). Reads are keyed by learnerId, so both identities see the same rows; the attribution value differs (D2). Interests rate limit buckets by sub. |
| recognition, accommodation change requests | /api/family/learners/:id/recognition..., /accommodation-change-request(s) | own LEARNER bridge (routes/recognition.ts, accommodation-requests.ts) | ACCEPTED | |

## homework-svc

| Call | Route | Gate | Web learner | Notes |
|---|---|---|---|---|
| startCompanionSession (classwork) | POST /api/homework-sessions | lib/learner-access.ts (same tenant and sub === userId or learners.id) | ACCEPTED | Hardening: no role check on the learners.id match (H1). |

## Not on the learner path but the same pattern (latent)

- learning-svc routes/cross-domain.ts revoke: `scope.relationship === "self" && row.actorUserId !== scope.caller.sub` -> a decision a learner recorded with one identity cannot be revoked with the other (D2). Only the parent panel calls it today.
- billing-svc focus-addons.ts: `sub === learner.userId` learner scope (parent pages only).

## Hardening gaps (not exploitable as found; not changed)

H1. Several gates accept `sub === learners.id` for ANY role: packages/db learner-policy/read-policy.ts
authorizeLearnerRead (line ~632), tutor-svc homework.ts verifyLearnerOwnership (line 632), learning-svc
scratch-pad-access.ts relationshipFor, homework-svc learner-access.ts (line 137). A non-learner token
carries sub = users.id, so this needs a users.id/learners.id UUID collision; still, the rule is "never accept a learner id
from a non-learner role". Recommended: require role LEARNER (and the learner's tenant) on that branch in each.
read-policy.ts is shared with family-svc and needs its owner; the other three are small.

## Decisions returned (not implemented)

D1. K facilitator observation in a learner session: the PRE_SYMBOLIC K step saves an adult observation from the
learner's own session, which assessment-svc refuses for any LEARNER token. Options: (a) keep the refusal and have
the K client show a "a grown-up records this" state instead of a failed save (recommended default: the observation
is adult evidence by contract); (b) an adult step-up on the device before the observation; (c) accept a learner
session with a facilitator attestation field (weakens the adult-evidence rule).

D2. Actor columns written from `sub`: for one learner they now receive learners.id (web) or users.id (identity
tokens): voice contributorUserId, learning createdByUserId, entry-check createdByUserId, homework capturedBy/createdBy,
tutor confirmedBy/actorId, audit_events.user_id. None is a foreign key and none is compared on a learner path today,
except cross-domain revoke (latent). Options: (a) normalise a learner actor to learners.userId at write and compare
against both ids (recommended default, what billing now does for its users.id FK column); (b) normalise to learners.id;
(c) leave as is and document that a learner's actor id is either. Needs the data/contract owner, since audit readers
and exports key on these values.

## Kindergarten: does a PIN-signed-in K learner reach the K runtime in a deployed environment?

No, not before the shared change. Evidence:
1. app/learner/(app)/stage/[tutorId]/page.tsx renders `<KStageSwitch learnerId={user.id} ...>` for a plain lesson
   launch; `user.id` is the web session userId = learners.id (signInLearner).
2. KStageSwitch calls getKLessonEligibility -> GET /api/bff/tutor/api/tutor/k-lessons/eligibility (allow-listed in
   bff-allowlist.ts) and renders the K stage only on `status === "success" && eligible === true`; any refusal
   renders the lesson shell (`fallback`).
3. tutor-svc kLessons.ts eligibility -> resolveKBand -> loadAuthorizedLearner -> resolveLearnerAccess, which on
   the pre-change code sees self only as learners.userId === sub. The web bearer's sub is learners.id -> 403
   no_active_relationship (reproduced by the release lead on the availability route through the same loader).
   So every web PIN learner got the lesson shell, K band or not. No feature flag gates the K switch; the route
   is registered unconditionally (index.ts:112).
After 92c067651 (loader opts in) the eligibility read is authorised; the K stage then still needs
entitlement (checkLearnerSessionAccess), a usable brain (`profileState === "usable"`) and planning band K.
Inside the K stage, getBaselineAccessModes is accepted for the web identity, and the PRE_SYMBOLIC
facilitator observation is refused by design for any learner token (D1).
