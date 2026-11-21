# Effective IEP version, family release and Discovery access

Backend changes for the 2026-11-21 red-team handoff (review base `1915c731`). This note is the contract the web and mobile work builds on, and the evidence for the acceptance rows it touches.

## What changed

### One selector for the version in force

`packages/db/src/iep-effective-version.ts` exports `selectEffectiveIepVersion` (pure) and `loadEffectiveIepVersion` (tenant + learner scoped). These now use it:

- family overview: `GET /api/iep/family/:learnerId/overview`
- parent package: `GET /api/iep/learners/:learnerId/export/parent-package`
- staff evidence readiness: `GET /api/iep/learners/:learnerId/evidence-readiness`
- Discovery access context (canonical tenants, below)
- tutor `approved_individualized` goal binding (canonical tenants, below)

Rules:

| Situation | Result |
|---|---|
| Newer draft plan head while V1 is active | V1 is in force. The draft never displaces it. |
| V2 activated with `effective_start` in the future | V1 stays in force. V2 is returned as `scheduled`. |
| Initial plan activated with a future start | `scheduled_only`; nothing is in force yet. |
| Head whose `effective_end` has passed | `lapsed`, still returned so people can see it. Automated presentation does not use it. |
| Archived or superseded plan | Never governs. |
| Pointer set on a version still in `draft` (older activation paths) | Treated as a head, matching `readActiveCanonicalIepVoiceAuthority`. |
| Two heads at once | The most recently activated head wins; `concurrentHeads` reports the count for staff reconciliation. |

### Family notice release

`services/iep-svc/src/lib/family-release.ts` is an allowlist: `issued`, `delivered`, `viewed`, `acknowledged`, `delivery_failed`, and `issued_at` must be set. It is part of the `WHERE` clause, so drafts can neither appear nor push an issued notice out of the `LIMIT`. Staff notice lists are unchanged.

### Progress watermark

The overview, the parent package and the district goal-progress CSV all pick the snapshot with the freshest `data_fresh_as_of`, using `computed_at` only as a tie-break (`lib/goal-progress-view.ts`). Recomputing an old period no longer makes it current in the download or the CSV.

### Discovery access

- `mergeAccessTiers` merges reduced motion and reduced audio independently. An IEP requiring reduced motion no longer drops a parent's reduced audio. `fieldSources.reducedMotion` and `fieldSources.reducedAudio` name each declarer; `fieldSources.sensory` is kept for existing readers.
- Official accommodation text now yields sensory flags (`deriveSensoryFromOfficialAccommodations`). Before this, an IEP's reduced-motion accommodation never reached the run through the official tier.
- On a cut-over tenant (`iepCanonicalCutover` on), the official plane is the canonical version in force. Legacy `iep_profiles` rows are not unioned in. The session's persisted `accessContext.sources` records `officialPlane`, `iepSourceVersion` (plan, version, content hash, effective dates) and `iepScheduledVersionId`. A session started under V1 keeps V1 provenance.
- If the access sources cannot be read, the start route no longer runs with an empty context. It applies the learner's own last live-read context from the last 30 days (`availability.state: "last_authorized_snapshot"` with `expiresAt`). With none available it answers `503 access_context_unavailable` (`retryable: true`, `recovery.action: "retry"`) and creates nothing.

### Presenter input (optional AI presentation only)

- `blueprint.gradeBand` is the item's grade (`baseline.gradeBand`), not the learner's enrollment grade. Enrollment grade travels only as `learner.gradeBand`.
- `blueprint.standardCode` is the reviewed item's code; when it has none, an explicit `null`.
- `accessPlan.motionBudget: "none"` is sent when reduced motion is governed.
- `prohibitedTopics` comes from the learner's latest avoid signals, and avoided topics are removed from themes.
- Scoring, answer keys and the reviewed fallback are unchanged.

### Tutor goal binding

On a cut-over tenant, `resolveApprovedIepGoalObjective` binds only a goal of the version in force and records `iepSourceVersionId`, `iepSourceContentHash` and `continuesGoalId` (version-copy lineage). A goal from a superseded version, or a retired legacy `iep_goals` row, is refused. An unreadable tenant override refuses with a retryable `profile_temporarily_unavailable`. Legacy tenants behave as before.

## Payload additions for web and mobile

All additive; existing fields keep their meaning.

| Route | New field | Meaning |
|---|---|---|
| Family overview | `planStatus` | `in_force` \| `lapsed` \| `scheduled_only` \| `none_in_force` \| `no_plan` |
| Family overview | `scheduledVersion` | `{ id, versionNumber, effectiveStart, effectiveEnd }` or `null`. Show it as upcoming, never as current. |
| Parent package | `planStatus`, `scheduledVersion` | Same as the overview |
| Parent package | `activeVersion.contentHash` | For matching the downloaded copy against the school version |
| Parent package | `goals[].snapshotAsOf`, `latestObservationAt`, `snapshotStale` | Same progress fields as the overview |
| Baseline start | `503 access_context_unavailable` | Show a recoverable "try again" state. Never show it as an incorrect answer or a finished run. |
| Baseline start | `accessContext.availability` | `current` \| `known_empty` \| `last_authorized_snapshot` (with `expiresAt`) \| `unavailable` |

## Test evidence

Run in a cloud session on 2026-11-21 against a local Postgres 16 with all `packages/db` migrations applied.

| Suite | Result |
|---|---|
| `packages/db` `iep-effective-version.test.ts` (new) | 11/11 pass |
| `iep-svc` `family-visibility.test.ts` (new, real Postgres) | 5/5 pass. 3 of the 5 fail on the original routes: draft plan head, scheduled V2, notices behind 12 newer drafts. |
| `iep-svc` full suite (real Postgres) | 78 files, 609 tests pass |
| `assessment-svc` new tests: `baseline-access-merge-independence`, `canonical-iep-access-governs` (real Postgres), `baseline-presenter-governed-input` | 10/10 pass |
| `assessment-svc` full suite (real Postgres) | 908 pass, 44 fail, 1 skipped. The same 44 fail on the original source. They need the reviewed v2 bank imported, which the CI DB-certification leg provides. |
| `tutor-svc` `canonical-iep-goal-binding.test.ts` (new) | 5/5 pass |
| `tutor-svc` full suite | 1755 pass, 2 fail (`e3-homework-problem-session-complete`, `ix04-lms-homework-event`). Both also fail on the original source. |

## Acceptance rows

| Row | State after this change |
|---|---|
| IEP-01 | Service-level pass: overview and parent package select the same V1 with a newer draft head, and the export carries V1 goals and supports. Signed-in download and the school-side hash comparison are still to run. |
| IEP-02 | Service-level pass for overview and parent package with more than ten newer drafts. No family notice detail, search or notification route exists in iep-svc today; any client or BFF list built later must use `familyReleasedNoticeWhere`. |
| IEP-03 | Watermark rule unified across overview, export and CSV. Delivery receipts and the final UI are still to run. |
| IEP-07 | Two-tenant isolation covered for the two family routes. District aggregates unchanged. |
| IEP-09 | Family half, Discovery access half and tutor goal binding covered at service level. Event replay, missed and out-of-order delivery, and the learner's next on-screen lesson are still to run end to end. |
| DISC-02 | The reduced motion + reduced audio merge is fixed, and the outage state is distinct from "no supports". Observed client behavior is still to run. |
| DISC-03 | Item grade, standard and the governed access fields are now sent to the presenter, and the key stays out of the payload. The paired-theme equivalence study is still to run. |

## Not in this change

- **Ceiling and auth denials can still reach the hosted fallback.** In `services/ai-svc/src/ai_svc/services/llm_gateway.py#generate_completion`, an owned attempt that fell back because of the signed serving ceiling (`reason: serving_ceiling_refused`) or a 401/403 from the plane is recorded as `self_hosted_fell_back` or `dual_model_unavailable`. Both outcomes are allowed to reach the priced hosted fallback for eligible low-impact tasks. Privacy denials (`input_transfer_blocked`, `third_party_ai_permission_missing`), high-impact and IEP tasks, and unclassified calls already stay owned. Blocking ceiling and auth denials too is a policy decision: no model cell is qualified yet, so it could take hosted-served features offline. It is left for the owner.
- The 4,428-objective lesson validation (handoff D) and open-weight model qualification (handoff E) need the curriculum ledger and GPU serving. Neither is attempted here.
- Teacher projection and the learner-implementation read still pick the plan by active pointer. Teachers see V2 duties from activation so they can acknowledge before V2's start date. Whether staff should also see V1 as in force during that window is open.
- A tutor session that already holds a goal binding keeps it until a new `iepGoalId` is requested. Re-resolving held bindings when the version changes is open.
- `ACCESS_SNAPSHOT_MAX_AGE_MS` (30 days) is a default for the access-policy owner to confirm.

## Rollback

All changes are code-only, with no migrations. Reverting the commit restores the earlier selectors. Effective plans, issued records and authorized access are unaffected either way.
