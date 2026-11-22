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

## Follow-up, 2026-11-22

### Amendments with a later start date

- New additive patch `set_effective_start` (`{ from: { effectiveStart }, to: { effectiveStart } }`). ADR 0019 allows additive V1 changes; the frozen patch-kind count is now 24.
- An amendment version now inherits its base version's effective window. Before, it had none, so an amendment governed from activation and ran past the plan's annual end.
- The new start may not precede the base start, nor fall after the base end. Either refusal voids the saga and leaves V1 in force.
- The content hash still does not cover version dates; changing it would invalidate every stored signature. The date is bound to the approval through the recommendation's patch list.

### Staff and provider views

- **Teacher roster and detail** (`/api/iep/teachers/me/implementation[/:learnerId]`) now return:
  - `activeVersion`: the version in force.
  - `scheduledVersion` and `planStatus`.
  - Accommodations of the version in force, plus `scheduledAccommodations`.
  - Live duties on both versions, each with `versionId` and `appliesFromScheduledVersion`, so a changed duty can be acknowledged before it applies.
- **Learner implementation** (`/api/iep/learners/:learnerId/implementation`) is tenant-scoped, uses the shared selector, lists only live duties and adds `planStatus`, `version` and `scheduledVersion`.
- **Provider services** (`/api/iep/providers/me/services`) list only prescriptions of the version in force and of a scheduled replacement (flagged `appliesFromScheduledVersion`). Sessions and the makeup ledger are unchanged.
- **Learner-voice authority** (`readActiveCanonicalIepVoiceAuthority`, family-svc) reads the version in force instead of any `active` version.

Activation still supersedes V1's duties immediately. During the window, V1 has no live duties, and the carried-forward duties live on V2 with V2's start date.

### Events

- No service consumes the IEP version events; every reader pulls the version in force. There is no cache to invalidate.
- Activation events now carry `headChangedAt`, because a compensation can restore a lower version number.
- Undoing an amendment now emits `iep.version.activated` for the restored version (`causeCode: "amendment_compensated"`). Before, only the supersession was published.
- Outbox rows written in one transaction share `created_at`, so their publish order within that transaction is not guaranteed. A future consumer must order by `headChangedAt`, not arrival.

### Tutor

A held canonical goal binding is re-checked against the version in force on every turn (`reconcileHeldIepGoalBinding`):
- If V2 continues the goal (version-copy lineage), the binding is rebound to the successor with V2's provenance.
- If the amendment dropped the goal, the turn is refused (`iep_goal_removed_by_amendment`, 409).
- If nothing is in force, the turn is refused (`no_iep_version_in_force`).

Lineage is followed one step. Two amendments taking effect between turns refuse rather than guess.

### End-to-end journey

`services/iep-svc/src/routes/__tests__/amendment-journey.e2e.test.ts` runs on real Postgres. It drives the real activation gate, amendment saga and acknowledgement routes, and uses assessment-svc's and tutor-svc's own reader code.

1. V1 is activated. The teacher and provider acknowledge, and the tutor binds V1's goal.
2. An amendment adds reduced motion and starts in 7 days.
3. Before the date, nine readers agree on V1 in force with V2 scheduled: family overview, parent download, teacher roster, teacher detail, case-manager view, provider services, Discovery access and the tutor's canonical source. The teacher acknowledges the changed V2 duty early.
4. The answers are identical with events never drained, drained, replayed, and replayed in reverse.
5. Replaying the approval does not mint a second version.
6. With the clock moved past the date (fake `Date`, tokens re-minted), every reader moves to V2. Discovery applies reduced motion with V2 provenance, and the V1 run keeps V1 provenance. The tutor's held V1 goal rebinds to V2's copy, and V1's goal no longer binds a new lesson.
7. Revoking the teacher's grant removes the learner from the roster and returns 403 on the detail view.
8. Two amendments racing on one base leave exactly one plan head and no live duties on the loser.
9. Retroactive and past-end start dates are refused.

The journey fails against the original teacher projection.

### Curriculum objectives

- `scripts/curriculum/objective-delivery-validation.mjs` writes `docs/curriculum/k12-7/objective-delivery-validation.{generated.json,md}` and per-subject shards. CI runs it with `--check` in the curriculum gate job.
- It keeps inventoried, statically validated (generation off) and witnessed apart.
- Validating it found 32 objectives whose studio-practice lesson never bound as their targeted practice: the templates spell the skill `ccss-math.1.NBT.A.1`, the catalogue `ccss.math.1.nbt.a.1`. `graphSkillIdsMatchSkill` now applies the work order's own canonicalisation (`canonicalGraphSkillId`).
- See the generated markdown for totals.

### Model trial

Not run. The repo's own gates block a live bakeoff, and these were not bypassed:
- `bakeoff-preflight` reports 18 blockers for each of `omni-edu-9b` and `omni-edu-27b`: unpinned source revision, unreviewed weight licence, and unpinned BF16/FP8/GGUF artifact digests.
- There is no 27B acquisition record.
- The plan builder admits only `base_bakeoff` candidates, while the OmniEdu and Qwen controls are `post_trained_suitability`.
- The 15 band cases are unreviewed, and there is no private holdout bank.
- No signing or review keys are present.
- Paid compute needs a signed operator spend approval dispatched from `main`.

The synthetic `run_full_evaluation.py review-demo` runs and reports `HOLD`; it proves the blinding workflow, not any model.

### Still open

- **Ceiling and auth denials can still reach the hosted fallback** (see the 2026-11-21 note). Owner decision, 2026-11-22: keep this behaviour while the in-house models are updated and brought to serving. Revisit when an owned model holds a qualified serving cell.
- **Signed-in client journeys** on web, iOS and Android need devices and staging accounts. The validator reads their receipts with `--receipts-dir`.
- **External SIS/Ed-Fi exchange** needs a district test endpoint.
- **`grade-learner-coverage.generated.json`** is stale against its generator on the original code too. Its `--check` is not wired into CI.

## Rollback

All changes are code-only, with no migrations. Reverting the commit restores the earlier selectors. Effective plans, issued records and authorized access are unaffected either way.
