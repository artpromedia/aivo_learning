# Feature contracts — v1

**Contract version:** `product-success/v1` · **Status:** published (backend-owned; frontend may wire mutations against it) · **Owner of this file:** backend lead (Claude). One agent edits this file at a time; every change bumps the version line of the affected section, ships compatible fixtures, and adds a handoff note in [integration-handoff.md](integration-handoff.md).

Conventions shared by every workstream:

- **Envelopes.** Success bodies carry `source: { service, contract }` and, where state is read, `asOf`. Errors are `{ error: { code, message, retryable, fields? } }` (admin/learning) or the service's existing envelope where one is already pinned (`api_error` in Python services). Field-level problems are listed in `fields[]`.
- **Idempotency and versions.** Every create takes a caller key (`incidentKey`, `idempotencyKey`, `protocolKey`, `scopeKey`, …) and replays the original row with `replayed: true`. Every mutation of a stateful row takes `expectedVersion`; a mismatch is `409 STALE_VERSION`; an out-of-order move is `409 ILLEGAL_TRANSITION`. State machines are server-owned — UI visibility is never authorization.
- **Authorization** = role + relationship + tenant + school scope on every request and job. Service callers present `x-service-token` + `x-internal-service` (+ `x-aivo-audience` where the service verifies it). Tenant-scoped operators never learn that a foreign record exists (404, audited).
- **Evidence vocabulary.** Evidence classes `independent | supported | barrier | unassessed`; value statuses `actual | estimated | allocated | pending | unavailable`; coverage `complete | partial`; receipts `applied | skipped_already_applied | compensated | not_compensable | failed` (F2) and `recomputed | retracted | review_required | preserved_newer | skipped_unaffected | already_corrected | quarantined | superseded | failed` (F1).
- **Jobs** are leased (`lease_owner`, `lease_expires_at`), checkpointed, batched, retried (`attempts`/`max_attempts`), dead-lettered, and produce one receipt per record.

## Migration reservation

| Number | Tag | Workstream | Owner service | Down file |
|---|---|---|---|---|
| 0306 | `0306_f1_learning_correction_incidents` | F1 | learning-svc (+ mastery-svc ledgers) | reviewed, drops only new tables |
| 0307 | `0307_f2_learner_continuity` | F2 | family-svc | reviewed |
| 0308 | `0308_f3_content_sufficiency` | F3 | admin-svc | reviewed |
| 0309 | `0309_f4_outcome_measurement` | F4 | research-svc | reviewed |
| 0310 | `0310_f5_support_cases` | F5 | recommendation-svc | reviewed |
| 0311 | `0311_f6_service_cost` | F6 | billing-svc | reviewed |
| 0312 | `0312_f7_school_deployments` | F7 | admin-svc (+ billing-svc preview) | reviewed |
| 0313–0315 | reserved | shared fixes for this programme | — | — |

All seven are additive (new tables only, FKs only among themselves). Verified: `packages/db` schema↔migration parity test and `scripts/migrations/test-migration-reversibility.sh 7` (upgrade → rollback(7) → upgrade) pass on PostgreSQL 16.

---

## F1 — Learning-error correction and recall

**Canonical owners.** learning-svc owns the incident lifecycle, impact scan, quarantine, adjudication *requests*, jobs and receipts (`learning_correction_*`, `content_serving_quarantines`, `evidence_adjudications`). mastery-svc owns the adjudication *ledger* and the deterministic recompute of `learner_skill_mastery` (`mastery_observation_adjudications`, `learner_skill_mastery_recomputes`). brain-svc projections re-fold through mastery-svc's existing aggregate path. recommendation-svc supersedes its own findings / recommendations / notification tasks.

**Never written by F1:** `mastery_observations`, `mastery_observation_intake`, `lesson_sessions` evidence, `brain_states.active_accommodations`, approval records, teacher `grade_scores`.

### State machine (`learning_correction_incidents.status`)

```
identified → impact_previewed → quarantined → correcting → recomputing → reconciling → closed
     \__________________________\______________/      ↑          |            |
                 (cancelled from any non-terminal)    └─ correcting ←┘  (recomputing ←┘ on rerun)
```
Legal moves are pinned in `LEARNING_CORRECTION_TRANSITIONS` (`@aivo/db`). Correction cannot start without at least one impact preview; closure requires every job `completed` and either zero `review_required` receipts or an explicit `acknowledgeReviewRequired: true`.

### Routes (learning-svc)

| Method & path | Authority | Request | Response |
|---|---|---|---|
| `POST /api/learning/corrections/incidents` | PLATFORM_ADMIN / `content:manage`; DISTRICT_ADMIN or SCHOOL_ADMIN for `tenantId` = own tenant; admin-svc service proxy | `{ incidentKey, kind: content_version\|generated_script\|rubric_version\|scorer_version, affectedRef, servingWindowStart, servingWindowEnd?, tenantId?, reason, authoritativeRefs?, adultExplanation? }` | `201 { incident }` / `200 { replayed: true, incident }` |
| `GET /api/learning/corrections/incidents` | same | — | `{ incidents[], asOf }` (tenant admins see only their tenant) |
| `GET …/incidents/:id` | same | — | `{ incident, impact, adjudications: { total, delivered }, jobs[] }` |
| `POST …/incidents/:id/impact-preview` | same | `{ expectedVersion, scanCap? }` | `200 { dryRun: true, incident, impact: { reportId, runNo, coverage, counts: { knownAffected, uncertainLineage, alreadyCorrected, unaffected, learners, tenants }, scope } }` |
| `GET …/incidents/:id/impact-records?classification=&limit=&offset=` | same | — | `{ reportId, coverage, total, records[] }` |
| `POST …/incidents/:id/quarantine` | same | `{ expectedVersion, reason?, replacementRef?, savedWorkPolicy?: keep_saved_work\|resubmit_against_replacement\|review_required }` | `{ incident, quarantines[] }` |
| `POST …/incidents/:id/adjudications` | same | `{ expectedVersion, authoritativeRefs?, adjudications: [{ learnerId, tenantId?, evidenceKind: mastery_observation\|intake_batch\|lesson_session_item, evidenceRef, adjudication: retract\|correct\|annotate\|uphold, original?, corrected?: { correct: bool\|null }, reason }] }` | `{ incident, recorded, duplicates }` |
| `POST …/incidents/:id/recompute` · `/reconcile` | same | `{ expectedVersion, batchSize?, runNow?=true }` | `202 { incident, job, pass? }` |
| `POST …/incidents/:id/close` | same | `{ expectedVersion, closureReason, acknowledgeReviewRequired?, liftQuarantine?=true }` | `{ incident, quarantinesLifted, reviewRequired }` |
| `POST …/incidents/:id/cancel` | same | `{ expectedVersion, reason? }` | `{ incident, quarantinesLifted }` |
| `GET …/incidents/:id/receipts?outcome=&limit=&offset=` | same | — | `{ total, receipts[] }` |
| `GET …/incidents/:id/explanation?learnerId=` | authorized adult (guardian/teacher/caregiver with an active relationship), service | — | `{ incidentId, learnerId, affected, status, summary, skills[{ outcome, before, after }], humanReviewPending, asOf }` — never names other learners |
| `GET /api/learning/corrections/jobs/:jobId` · `POST …/jobs/:jobId/run` | operator | `{ replayDeadLetter? }` | `{ job }` / `{ pass, job }` |
| `POST /api/learning/content/revalidate` | any authenticated learner surface | `{ contentVersions: string[] (≤200) }` | `{ asOf, results: [{ contentVersion, status: serving\|quarantined, incidentId?, savedWorkPolicy?, replacementRef?, note? }] }` |

Serve / resume / complete hooks: `POST /api/learning/sessions` answers `409 { error: content_quarantined, reasonCode: CONTENT_QUARANTINED, incidentId, replacementRef }` when the generated digest is quarantined; `GET /api/learning/sessions/:id` carries `contentStatus: { serving, quarantined, incidentId?, savedWorkPolicy?, replacementRef? }`; `POST /api/learning/sessions/:id/complete` against quarantined content completes as saved work with `observation.masteryDerived: false` and `observation.quarantined: { incidentId, savedWorkPolicy, replacementRef }` — no observation batch is forwarded to the owner.

### Owner routes

- mastery-svc `POST /api/mastery/observations/adjudicate` (service only): `{ incidentKey, learnerId, tenantId?, sourceService, adjudications: [{ eventId, adjudication: retract\|correct, correctedCorrect: bool\|null, reason, actorId, actorRole }] }` → `{ status: accepted, incidentKey, learnerId, recorded, duplicates, unknownEventIds[], skills: [{ skillId, outcome: recomputed\|review_required\|unchanged, before, after, observationsReplayed, retracted, corrected, eventIds?, reason? }], modelVersion }`; refusals `422` with `reasonCode ∈ INVALID_PAYLOAD | UNKNOWN_ADJUDICATION | DUPLICATE_ADJUDICATION | ADJUDICATION_LIMIT_EXCEEDED | CROSS_LEARNER_EVIDENCE | CROSS_TENANT_ID | UNKNOWN_EVIDENCE`. Replay from the cold-start prior through the same BKT step; retention companion replayed; brain projection re-folded. Unknown corrected truth ⇒ `review_required`, posterior preserved, `uncertainty = 1.0`.
- recommendation-svc `POST /api/recommendations/internal/evidence-corrections` (service `learning-svc` only): `{ incidentId, incidentKey, learnerId, tenantId?, eventIds[] }` → `{ findingsSuperseded, recommendationsWithdrawn, notificationTasksSuppressed, replayed }`. APPLIED recommendations are never unwound here.

### Events, audit, errors

Outbox `learning.evidence_corrected` (audience recommendation-svc, idempotency `evidence-corrected:<incidentKey>:<learnerId>`). Audit (`audit_events`, hash-chained): `CORRECTION_INCIDENT_OPENED`, `CORRECTION_IMPACT_PREVIEWED`, `CORRECTION_QUARANTINE_APPLIED`, `CORRECTION_ADJUDICATIONS_RECORDED`, `CORRECTION_JOB_REQUESTED`, `CORRECTION_QUARANTINE_LIFTED`, `CORRECTION_INCIDENT_CLOSED`, `CORRECTION_INCIDENT_CANCELLED`, `CORRECTION_EXECUTION_REFUSED`. Conflict codes: `STALE_VERSION`, `ILLEGAL_TRANSITION`, `INCIDENT_CLOSED`, `AUTHORITATIVE_REFS_REQUIRED`, `JOBS_INCOMPLETE`, `REVIEW_PENDING`.

### Permission matrix

| Actor | open / scan / quarantine / adjudicate / jobs / close | explanation | revalidate |
|---|---|---|---|
| PLATFORM_ADMIN, `content:manage` | ✔ platform-wide | ✔ | ✔ |
| DISTRICT_ADMIN / SCHOOL_ADMIN | ✔ own tenant only (`tenantId` required; foreign = 404) | ✔ with relationship | ✔ |
| admin-svc service proxy | ✔ | ✔ | ✔ |
| PARENT / CAREGIVER / TEACHER / THERAPIST | ✘ 403 (audited) | ✔ for learners they hold an active relationship with | ✔ |
| LEARNER | ✘ | ✘ | ✔ (own cache) |
| unauthenticated | 401 | 401 | 401 |

---

## F2 — Learner continuity

**Canonical owner.** family-svc (`learner_continuity_transitions`, `_decisions`, `_receipts`, `learner_record_links`, `learner_duplicate_candidates`). It writes `learner_access_grants` only through the existing grant helpers; `learners.school_id`/affiliation through identity-svc's internal affiliation path; payer changes through billing-svc's `applyProviderTransition`; reassessment through recommendation-svc's existing `rebaseline_request` candidate. Nothing in F2 copies a learner row, merges two rows, or changes `learners.parent_id` except the audited `account_manager_recovery` kind.

### State machine (`learner_continuity_transitions.status`)

```
drafted → previewed → awaiting_decisions → authorized → committing → committed → compensated
   \__________\_____________\________________/  (cancelled)            failed ⇄ committing
```
One in-flight transition per learner (`uq_lct_learner_inflight`); a second draft is `409 TRANSITION_IN_FLIGHT`. A decision must cite the `previewVersion` it was shown; a newer preview invalidates earlier decisions (`409 STALE_PREVIEW`).

### Kinds and required decisions

| Kind | Source authority | Destination authority | Effects on commit |
|---|---|---|---|
| `family_to_school_link` | `source_guardian` (primary guardian, JWT + step-up when configured) | `destination_admin` (school/district admin of `destinationTenantId`) | `learner_record_links` (scoped), `learner_access_grants` for named staff (`invitationSource: district`), affiliation update when the school is in the learner's tenant (else `externalSchool` only), reassessment routed if framework differs |
| `school_programme_exit` | `source_guardian` **or** `destination_admin` (either may end) | — | link `ended`, grants `REVOKED` (fan-out via existing relationship events), realtime reauthorized, history preserved |
| `school_change` | `source_guardian` | `destination_admin` | affiliation update (same tenant) or new link (other tenant) + old link ended; reassessment routed when curricula differ |
| `payer_change` | account owner (`source_guardian`) | `destination_admin` when a sponsor pays | `learner_plan_assignments` via billing-svc provider transition; **no** authority or history change |
| `duplicate_review` | `platform_reviewer` | `source_guardian` of each record when linking | `linked` (scoped link both ways) or `dismissed`; never a merge |
| `account_manager_recovery` | `platform_reviewer` + `second_guardian` when a co-parent seat exists | — | `learners.parent_id` moved to the verified adult; old manager's seat `REMOVED`; everything else untouched |

### Routes (family-svc, all under `/api/family/continuity`)

| Method & path | Authority | Body | Response |
|---|---|---|---|
| `POST /transitions` | guardian of the learner, school/district admin (destination), platform reviewer | `{ idempotencyKey, kind, learnerId, destinationTenantId?, destinationSchoolId?, request }` | `201/200 { transition }` |
| `POST /transitions/:id/preview` | any party | `{ expectedVersion }` | `{ transition, preview: { willLink[], willTransfer[], staysPrivate[], requiresReview[], unavailable[], evidence: { compatible[], incompatible[], stale[] }, reassessmentRouted, irreversibleExternal[] }, previewVersion }` |
| `POST /transitions/:id/decisions` | the named party only | `{ expectedVersion, party, decision: approve\|reject, previewVersion, verification: { method, ref? }, note? }` | `{ transition, decisions[] }` (`authorized` once all required parties approved; `cancelled` on any reject) |
| `POST /transitions/:id/commit` | a party that approved, or platform reviewer | `{ expectedVersion }` | `202 { transition, receipts[] }` (resumable; re-POST continues) |
| `POST /transitions/:id/cancel` | requester / any required party, before `committing` | `{ expectedVersion, reason }` | `{ transition }` |
| `POST /transitions/:id/compensate` | platform reviewer or source guardian, after `committed` | `{ expectedVersion, reason }` | `{ transition, receipts[] }` with `not_compensable` for external disclosures |
| `GET /transitions/:id` · `GET /transitions?learnerId=` | parties | — | `{ transition, decisions[], receipts[] }` |
| `GET /inbox?status=&kind=&limit=` | destination-tenant admins; PLATFORM_ADMIN for the platform reviewer queue | — | `{ transitions: [{ transition, decisions[], receipts[], pendingDecision, requestedAt }] }` (default limit 50, maximum 100; tenant queue defaults to pending destination-admin decisions; platform queue contains account-manager recovery and duplicate-review decisions) |
| `GET /links?learnerId=` | guardian; linked tenant admin sees only its own links | — | `{ links[] }` |
| `POST /duplicates/discover` | platform reviewer | `{ learnerId, signals: { externalId?, guardianEmailHash?, dobHash?, nameHash? } }` | `{ outcome: none\|ambiguous\|candidate, candidateId? }` — `none` and `ambiguous` are indistinguishable to a non-reviewer; raw values are never echoed |
| `POST /duplicates/:id/resolve` | platform reviewer | `{ resolution: link\|dismiss\|escalate, reason, transitionId? }` | `{ candidate }` |

Link scopes (closed): `profile_basics, progress_summary, mastery_estimates, accommodations_active, assessment_history, iep_documents`; `conversations` is never linkable. Errors: `TRANSITION_IN_FLIGHT`, `STALE_PREVIEW`, `PARTY_NOT_REQUIRED`, `DECISION_ALREADY_RECORDED`, `VERIFICATION_REQUIRED`, `SCOPE_NOT_ALLOWED`, `CROSS_TENANT_DENIED`, `NOT_COMPENSABLE`. Audit: `CONTINUITY_TRANSITION_*` (drafted, previewed, decided, authorized, committed, cancelled, compensated, refused), `RECORD_LINK_CREATED/ENDED`, `DUPLICATE_CANDIDATE_*`, `ACCOUNT_MANAGER_RECOVERED`.

---

## F3 — Content sufficiency

**Canonical owner.** admin-svc content platform (platform namespace, capability `content.manage` for writes, `curriculum.read` / `content.manage` for reads). Inventory sources (read-only): item bank active items, assessment bank approved+frozen items, approved content packs, certified authored variants (`authored_variant_certifications`), active reviewed generated scripts, quarantine registry (F1) — each reported `available | unavailable | empty` with its own `asOf`/version.

### Routes (admin-svc, `/api/admin-svc/platform/content-sufficiency`)

| Method & path | Body | Response |
|---|---|---|
| `POST /scopes` | `{ scopeKey, name, tenantId?, targetSkills[{ skillId, subject, gradeBand }], prerequisiteBand?, language, responseModes[], requiredAccommodations[], scenario: { learners, sessionsPerWeek, itemsPerSession: { teaching, practice, independent_check, delayed_transfer_probe }, maxExposuresPerItem, spacedRepetitionShare, note? } }` | `201/200 { scope }` |
| `PATCH /scopes/:id` | `{ expectedVersion, …fields }` | `{ scope }` (version bump; forecasts stay pinned to their scope version) |
| `POST /scopes/:id/forecasts` | `{ scopeVersion? }` | `201 { forecast: { id, runNo, coverage, inventorySources[], cells[], firstShortage, assumptions[], unknowns[], confidence, risks[], digest, engineVersion }, tasks: { opened, confirmed } }` |
| `GET /scopes/:id/forecasts/:forecastId` · `GET /scopes/:id/forecasts` | — | forecast / list |
| `GET /tasks?scopeId=&reviewState=` | — | `{ tasks[] }` |
| `POST /tasks/:id/review` | `{ reviewState: in_review\|approved\|rejected\|fulfilled\|routed_alternative\|unavailable, ownerId?, approvedSupply?, alternative?, note }` | `{ task }` |

Cell semantics: `eligible` counts only licensed + reviewed + compatible (language, response mode, accommodations) + serving-qualified + not quarantined/withdrawn/expired items for `(skillId, kind, language, responseMode)`; `demandN = learners × sessionsPerWeek × itemsPerSession[kind] × N/7`, corrected for `maxExposuresPerItem` and `spacedRepetitionShare`; `sufficientN = eligible × maxExposuresPerItem ≥ demandN`; `firstInsufficientDay` is the first day demand exceeds supply. Held-out probes consumed as practice are listed under `risks` (`held_out_leakage`). Generated-but-unreviewed content is reported under `excluded` with reason `unreviewed_generation`, never counted.

---

## F4 — Learning-outcome measurement

**Canonical owner.** research-svc (`measurement_*`). Reads learner evidence through the owners' ledgers (mastery-svc observations and memory probes, assessment-svc evidence) and writes only its own tables. The public-claims registry stays the authority on claims: every export carries `claimEligibility: { efficacyMetrics: { status: "withdrawn", requires: "external_report" } }` and nothing in F4 can change the registry.

### Routes (research-svc, `/api/research/measurement`)

| Method & path | Authority | Body | Response |
|---|---|---|---|
| `POST /protocols` | PLATFORM_ADMIN (platform-wide) or DISTRICT_ADMIN (own tenant) | `{ protocolKey, title, purpose: operational_pilot\|research_study, tenantId?, objectives[], population, measures[{ measureId, name, kind: outcome_probe\|delayed_check\|external_measure, assessmentVersion, instrumentRef }], assessmentVersions[], baselineWindow, followUpWindows[], exposureDefinition, missingDataRules, analysisPlan, governanceRefs, invitationDenominatorKnown }` | `201/200 { protocol }` |
| `POST /protocols/:id/activate` | same | `{ expectedVersion }` | `{ protocol }` (digest frozen; `research_study` refused without `governanceRefs.consentPurpose` + `ethicsApprovalRef` → `409 GOVERNANCE_REFS_REQUIRED`) |
| `POST /protocols/:id/amendments` | same | `{ expectedVersion, changes[{ path, after }], reason }` | `{ protocol, amendment }` (status `amended`, version +1) |
| `POST /protocols/:id/participants` | same | `{ participants: [{ learnerId, tenantId, stage, stageTimes?, cohortLabel?, exit?, exitReason? }] }` | `{ recorded, duplicates }` (pseudonym minted server-side) |
| `PATCH /protocols/:id/participants/:participantId` | same | `{ stage?, exit?, exitReason?, exposure? }` | `{ participant }` (stages only move forward; exits keep the stage reached) |
| `POST /protocols/:id/observations` | service (mastery-svc / assessment-svc) or protocol owner | `{ observations: [{ participantId, measureId, window, observationKey, evidenceClass, assessmentVersion?, value?, missingReason?, accommodations[], source, observedAt }] }` | `{ recorded, duplicates }` |
| `POST /protocols/:id/observations/:observationId/correct` | protocol owner | `{ value?, missingReason?, incidentKey, reason }` | `{ superseded, observation }` (lineage via `supersededById`) |
| `POST /protocols/:id/reviewers` | PLATFORM_ADMIN | `{ reviewerUserId, reviewerRole, independenceAttestation: { affiliation, conflictsDeclared[], attestedAt } }` | `{ assignment }` (a model identity or a tutoring service identity is `409 NOT_A_HUMAN_REVIEWER`) |
| `POST /protocols/:id/reviews` | the assigned reviewer only | `{ assignmentId, analysisDigest, verdict, findings[] }` | `{ review }` (HMAC-signed, attributed) |
| `POST /protocols/:id/exports` | protocol owner or assigned analyst | `{ minimumObservations?, k? }` | `201 { export: { exportVersion, denominators, results, completeness, correctionHistory, claimEligibility, provenance, digest } }` |
| `GET /protocols?status=&purpose=&tenantId=&limit=` | PLATFORM_ADMIN; tenant admins for own tenant; other roles with an active reviewer assignment | — | `{ protocols: [{ id, title, purpose, status, tenantId, participantCount, reviewerRole? }] }` (newest updated first, max 100; no participant-level data) |
| `GET /learners/:learnerId/participation` | guardian with a live primary-parent or accepted/active parent seat | — | `{ participants: [{ participantId, protocol: { id, title, purpose, status, consentPurpose }, stage, stageTimes, exit, exitReason, observationCounts[] }] }` (counts by window and evidence class only) |
| `POST /learners/:learnerId/participation/:participantId/withdraw` | same live guardian relationship | `{ expectedVersion?, reason? }` | `{ participant }` (`exit: withdrawn`; observations are retained; repeating withdrawal is idempotent; a different existing exit is `409 ILLEGAL_TRANSITION`) |
| `GET /protocols/:id` · `GET /protocols/:id/exports/:exportId` | parties | — | row(s) |

Denominators: `{ eligible, invited: number\|"unknown", consented, enrolled, activated, assessed, retained, withdrawn, excluded, lostToFollowUp }`. Results are grouped by `measure × window × evidenceClass` with `n`, suppressed (`"suppressed"`) below `k = 10`; `insufficientExposure` and `attrition` are reported next to every result. No effect sizes, percentages of improvement or equivalence claims are computed.

---

## F5 — Human case resolution

**Canonical owner.** recommendation-svc (`learning_support_cases`, `_events`, `_actions`, `support_reviewer_availability`). Signals come from the existing monitor findings and from F1/F2 events; notifications fan out through the existing `notification_tasks` (dedupe key `case:<caseId>:<kind>:<userId>`).

### State machine

```
open → assigned → acknowledged → in_progress → awaiting_outcome → resolved → closed
  ↘ escalated ⇄ reviewer_unavailable ↗           (reopened: closed → open, reopen_count+1)
```
Pinned in `SUPPORT_CASE_TRANSITIONS`. Closure requires `closureCriteria` satisfied: an action receipt exists when `requiresAppliedAction`, an outcome check is recorded when `requiresOutcomeCheck`, and `closureReason ∈ acceptedReasons` (`resolved_with_evidence | no_longer_applicable | duplicate_of | safeguarding_handoff | learner_left`). Acknowledging, delivering a notification, or assigning never resolves.

### Routes (recommendation-svc, `/api/support-cases`)

| Method & path | Authority | Body | Response |
|---|---|---|---|
| `POST /signals` | service (learning-svc, recommendation-svc monitor, family-svc) | `{ tenantId, learnerId, schoolId?, category, subjectKey?, skillId?, evidence: { findingIds[], observationIds[], recommendationIds[] }, urgency?, safeguardingRef? }` | `201 { case, created: true }` or `200 { case, merged: true }` (one open case per `(learnerId, dedupKey)`; repeated signals bump `signalCount`, never a sibling) |
| `GET /?tenantId=&status=&ownerUserId=` | tenant/school admins, SPED lead, case owner | — | `{ cases[] }` (projection by relationship; no child narrative) |
| `GET /learners/:learnerId` | callers with a live relationship to that learner; learners are refused | — | `{ cases[] }` (all statuses, newest first, max 50; an empty list is returned only after relationship authority passes; each case uses its relationship-scoped projection) |
| `GET /:id` | owner, relationship holders, admins | — | `{ case, events[], actions[] }` |
| `POST /:id/assign` | tenant/school admin, SPED lead, service escalation | `{ expectedVersion, ownerUserId, ownerRole, reviewDeadlineAt?, escalationRoute? }` | `{ case }` (the assignee must already hold an active relationship or admin scope with the learner → else `409 ASSIGNEE_HAS_NO_ACCESS`; assignment grants nothing) |
| `POST /:id/acknowledge` | owner | `{ expectedVersion, nextAction, nextActionDueAt }` | `{ case }` |
| `POST /:id/actions` | owner (or a relationship holder recording an applied intervention) | `{ expectedVersion, kind, receipt, appliedAt, outcomeCheckDueAt }` | `{ case, action }` (`receipt` must reference a real recommendation receipt / session / request → else `400 RECEIPT_REQUIRED`) |
| `POST /:id/actions/:actionId/outcome` | owner | `{ expectedVersion, observedAt, evidenceIds[], verdict }` | `{ case, action }` |
| `POST /:id/handoff` | owner or admin | `{ expectedVersion, toUserId, toRole, reason }` | `{ case }` |
| `POST /:id/resolve` · `POST /:id/close` · `POST /:id/reopen` | owner / admin | `{ expectedVersion, reason, evidenceIds? }` | `{ case }` (`409 CLOSURE_CRITERIA_UNMET` with the unmet criteria) |
| `PUT /reviewers/:userId/availability` | the user or admin | `{ status, from?, until?, backupUserId? }` | `{ availability }` |
| `POST /internal/sweep` | service | `{ now? }` | `{ escalated, reviewerUnavailable, outcomeChecksDue }` — overdue unacknowledged cases step up `escalationRoute`; no qualified reviewer ⇒ `reviewer_unavailable` + `safePolicyApplied` recorded (existing safe instructional policy: authored_only serving + `safe_unknown` presentation); never invents a reviewer |

Audit: every transition is an append-only `learning_support_case_events` row plus `SUPPORT_CASE_*` audit events.

---

## F6 — Full service cost

**Canonical owner.** billing-svc (`service_cost_*`, `service_revenue_components`, `provider_billing_records`). Reads ai-svc `ai_routing_receipts` / `ai_tenant_budget_ledger` (SQL), `learning_usage_sessions`, `lesson_sessions` (counts), invoices/coupons/refunds (own tables).

### Routes (billing-svc, `/api/billing/admin/service-cost`, capability `billing.read` for reads, `billing.manage` for writes; FINANCE and PLATFORM_ADMIN only — SUPPORT/SALES never)

| Method & path | Body | Response |
|---|---|---|
| `POST /allocation-policies` | `{ policyKey, version, rule, categories[], effectiveFrom, effectiveUntil? }` | `{ policy }` |
| `POST /provider-records` | `{ provider, period, currency, totalMinor, lines[], exportDigest }` | `201/200 { record }` (digest-addressed) |
| `POST /periods` | `{ period: YYYY-MM, subjectKind: tenant\|cohort\|platform, subjectKey, currency?, allocationPolicyId?, denominators?: { activeLearner: { definition, version } , completedValidSession: {…} } }` | `201/200 { period }` |
| `POST /periods/:id/collect` | `{ expectedVersion }` | `{ period, components[] }` — pulls usage components from ledgers; missing sources ⇒ `unavailable`, in-progress ⇒ `pending` |
| `POST /periods/:id/components` | `{ expectedVersion, components: [{ category, componentKey, source, valueStatus, valueMinor?, currency, fxProvenance?, quantity?, provenance, allocationPolicyVersion? }] }` | `{ recorded, replaced }` (manual onboarding / support / content-review records) |
| `POST /periods/:id/revenue` | `{ expectedVersion }` | `{ period, revenue[] }` — joins invoices, discounts, refunds, credits for the period/subject with currency + FX provenance |
| `POST /periods/:id/reconcile` | `{ expectedVersion, toleranceBps? }` | `{ reconciliation: { runNo, status: matched\|variance\|incomplete, lines[] } }` |
| `GET /periods/:id/read-model` | — | `{ totals: { byCategory: [{ category, valueMinor, valueStatus }], costMinor, revenueMinor, contributionMarginMinor\|null, completeness: { actual, estimated, allocated, pending, unavailable } }, perActiveLearner: { definition, denominator\|null, valueMinor\|null, status }, perCompletedValidSession: {…}, tail: { p95Minor, topDrivers[] }, asOf, source }` — any `pending`/`unavailable` component makes margin `null` with the reason |
| `POST /periods/:id/close` | `{ expectedVersion }` | `{ period }` (`409 PERIOD_INCOMPLETE` while any component is pending/unavailable or reconciliation is not `matched`) |
| `GET /alerts?period=` | — | `{ alerts[] }` derived from existing budget ledgers (`ai_tenant_budget_ledger.warned/blocked_count`); controls route through existing budget/routing policies — this surface never removes access support or substitutes a model |

Denominators are declared text + version on the period row (`activeLearner.definition` default: "distinct learners with ≥ 1 completed lesson session in the period"; `completedValidSession.definition` default: "lesson sessions completed with server-verified evidence"), computed by billing-svc from `lesson_sessions`, never from client events.

---

## F7 — School implementation and renewal

**Canonical owners.** admin-svc platform namespace (`school_deployments`, `_milestones`, `_tasks`, `_reviews`); billing-svc for the entitlement preview and every entitlement write (existing provision / seat-limit / subscription routes, idempotent on `Idempotency-Key`).

### Routes (admin-svc, `/api/admin-svc/platform/deployments`, capability `tenants.read` / `tenants.manage`)

| Method & path | Body | Response |
|---|---|---|
| `POST /` | `{ tenantId, schoolId?, enterpriseContractId?, subscriptionId?, schoolContact: { name, email, role }, aivoOwnerUserId, aivoOwnerRole, launchScope, objectives[], milestonePlan, reviewSchedule[] }` | `201 { deployment, milestones[] }` (one active per tenant/school) |
| `GET /` · `GET /:id` | — | `{ deployments[] }` / `{ deployment, milestones[], tasks[], reviews[], signals }` — signals are counts only |
| `PATCH /:id` | `{ expectedVersion, …fields }` | `{ deployment }` |
| `POST /:id/refresh-signals` | `{ expectedVersion }` | `{ deployment, milestones[], tasks: { opened, closed } }` — product-observed milestones from telemetry (roster rows, invitations accepted, first `teacher_lesson_assignments` row, first completed `lesson_sessions` row, device enrollments where available); deduplicated tasks for blockers |
| `POST /:id/milestones/:key/attest` | `{ expectedVersion, evidenceRefs[], note }` | `{ milestone }` (attestation stored separately from observation) |
| `POST /:id/milestones/:key/block` · `/unblock` | `{ expectedVersion, blocker }` | `{ milestone }` |
| `POST /:id/tasks` · `PATCH /:id/tasks/:taskId` | `{ kind, title, ownerUserId?, dueAt?, evidence }` / `{ status, evidence, note }` | `{ task }` (manual tasks carry actor + timestamp) |
| `POST /:id/reviews/preview` | `{ outcome, proposedEntitlement: { seatLimit?, extendDays?, planId? } }` | `{ entitlementPreview }` — proxied to billing-svc `POST /api/billing/admin/tenants/:tenantId/entitlement-preview` → `{ before, after, learnersAffected (count), accessLossAt?, retentionRule, destructive: bool, digest }` |
| `POST /:id/reviews` | `{ expectedVersion, kind, outcome: expand\|revise\|extend\|pause\|end, reasons[], evidence, entitlementPreviewDigest, execute?: bool }` | `201 { review, deployment }` — when `execute` and the outcome changes entitlement, admin-svc calls the existing billing write with `Idempotency-Key = review:<reviewId>` and stores the receipt; a destructive transition without a matching preview digest is `409 PREVIEW_REQUIRED` |

Learning findings (F4 protocol ids / export digests) and open cases (F5 counts by category) appear in `review.evidence` as aggregates; sales/finance operators never receive child records through this surface.

---

## Acceptance case IDs

Executable cases are named `F<n>-<letter><k>`; the executed list with run ids and commands lives in [verification-report.md](verification-report.md).

| Workstream | success | refusal | partial failure | retry/restart | stale/concurrent | revoked permission |
|---|---|---|---|---|---|---|
| F1 | F1-A1/A2/A6, F1-B1 | F1-A5, F1-B2 | F1-A4, F1-B5 | F1-A3, F1-B4 | F1-B3 | F1-B2 (foreign tenant), F1-B6 (no relationship) |
| F2 | F2-B1 | F2-B2 | F2-B4 | F2-B5 | F2-B6 | F2-B3 |
| F3 | F3-B1 | F3-B2 | F3-B3 | F3-B4 | F3-B5 | F3-B2 |
| F4 | F4-B1 | F4-B2 | F4-B3 | F4-B4 | F4-B5 | F4-B2 |
| F5 | F5-B1 | F5-B2 | F5-B4 | F5-B5 | F5-B6 | F5-B3 |
| F6 | F6-B1 | F6-B2 | F6-B3 | F6-B4 | F6-B5 | F6-B2 |
| F7 | F7-B1 | F7-B2 | F7-B3 | F7-B4 | F7-B5 | F7-B2 |
