# Brain Clone — State Machine

The Brain Clone is a **durable, server-authoritative** process. Its status is the single source of
truth for what the parent sees — the UI never advances on a timer as proof of backend work.

Canonical states (also `CLONE_STATUSES` in `apps/web/src/lib/brain-clone/types.ts`):

```
awaiting_required_inputs      parent assessment / baseline / consent not yet complete
ready_to_build                required evidence complete; no build started
queued                        build accepted, waiting for a worker
collecting_evidence           gathering authorized inputs
validating_evidence           checking authorization, expiry, validity
resolving_conflicts           recording disagreements; choosing the safer option
identifying_strengths         strengths-first pass
estimating_starting_points    qualitative academic starting points
selecting_supports            accessibility / communication / sensory / pacing supports
configuring_tutors            applying the one profile across the 14 tutors
generating_profile            assembling the durable revision
review_required               revision built; awaiting parent review/approval
approved                      parent approved → teach-ready
amended                       parent corrected + approved → teach-ready
failed                        retryable failure
superseded                    newer evidence created a newer revision
```

## Transition diagram

```
awaiting_required_inputs ──(required evidence + consent)──▶ ready_to_build
ready_to_build ──(build requested)──▶ queued
queued ──▶ collecting_evidence ──▶ validating_evidence ──▶ resolving_conflicts
       ──▶ identifying_strengths ──▶ estimating_starting_points ──▶ selecting_supports
       ──▶ configuring_tutors ──▶ generating_profile ──▶ review_required

review_required ──(approve)──▶ approved
review_required ──(correct + approve)──▶ amended
review_required ──(delay)──▶ review_required        (parent may wait)

any in-flight state ──(error)──▶ failed ──(retry)──▶ queued
approved | amended ──(new authorized evidence)──▶ superseded
superseded ──(new build)──▶ queued ──▶ … ──▶ review_required   (a NEW revision; old one preserved)
```

Teach gate: **only `approved` and `amended` may configure lessons/tutors** (`TEACH_READY_STATUSES`).
A `superseded` revision keeps teaching with the *previously approved* revision until the new one is
approved — late evidence never silently mutates an approved profile (prompt §11).

## Per-state persistence (prompt §4)

Every state entry persists, in `brain_clone_job_events` (migration `0134`):

| Field | Column |
|---|---|
| timestamp | `created_at` |
| source / worker | `source` |
| status explanation | `explanation` |
| optional failure reason | `failure_reason` |
| associated profile revision | `profile_revision` |
| audit event | emitted to `audit-svc` (existing `audit.py` pattern) |

The job row (`brain_clone_jobs`) carries `jobId, learnerId, tenantId, profileRevision, status,
assessmentVersions, sourceSnapshotHash, startedAt, completedAt, failedAt, failureCode, retryCount,
generatorVersion, policyVersion, createdBy`.

## Mapping the *current* backend onto the machine

`brain-svc` today builds synchronously and stores a single `brain_states.approval_status`
(`pending_parent_review | approved | amended | declined`). The web readiness service
(`apps/web/src/server/services/brain/readiness.ts`) maps that truthfully onto the machine:

| `approval_status` | CloneStatus | profile revision exists? |
|---|---|---|
| (no row) | `awaiting_required_inputs` / `ready_to_build` | no |
| `pending_parent_review` | `review_required` | yes |
| `approved` | `approved` | yes |
| `amended` | `amended` | yes |
| `declined` | `review_required` | yes |

Because the build is synchronous, by the time the parent loads the page the profile almost always
already exists → the experience runs in **explanatory replay** mode (see
`docs/brain-clone-experience.md` §"Live vs replay"). The in-flight states exist for the durable
async pipeline (below) and are honored by the UI the moment the backend emits them.

## Pre-build readiness

`evaluateReadiness()` (`lib/brain-clone/readiness.ts`) is the one authoritative policy:

```
required = parent_assessment_submitted ∧ learner_baseline_complete ∧ consent_present
optional = teacher | caregiver | therapist | iep_document | support_plan   (never block by default)
district/learner policy may promote a specific optional contribution to required
excluded evidence (unauthorized | expired | invalid) is shown but never counted
```

## Async pipeline (follow-up; schema is in place)

To move from synchronous to durable async without changing the parent contract:

1. `POST /brain-clone` inserts a `brain_clone_jobs` row (`queued`) and returns `jobId`.
2. A worker advances the job through the in-flight states, writing a `brain_clone_job_events` row per
   transition and an audit event; on completion it writes the revision and sets `review_required`.
3. `GET /brain-clone/events` streams the events (SSE); `GET /brain-clone/jobs/:jobId` returns status.
4. The existing `BrainCloneWatch` already advances **only** on backend status — no change to the UI's
   truthfulness contract is needed; it stops being "mostly replay" and starts showing live stages.

This sequencing is intentionally additive: the synchronous path keeps working until the worker lands.
