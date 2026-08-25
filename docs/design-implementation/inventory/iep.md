# IEP Subsystem Inventory — AIVO-LEARNING-ENTERPRISE-READY

Repo root: `/home/user/AIVO-LEARNING-ENTERPRISE-READY`. Date: 2026-08-25.

## 0. Architecture in one paragraph

There is one authoritative IEP data plane — the `@aivo/db` `sped_*` tables — with one canonical
writer, `services/iep-svc` (Fastify, port env `PORT`/`IEP_SVC_PORT`, default 3030). The contracts
package `packages/iep-contracts` (`@aivo/iep-contracts`, frozen at `IEP_CONTRACTS_VERSION = "1.0.0"`)
defines every wire shape, closed vocabulary, typed-patch union, and the governed IEP Agent turn
contract. `apps/web` still contains a full **legacy** Living IEP engine
(`apps/web/src/server/services/iep/*` writing web-local `iep_*` tables) that is being retired per
tenant via the `iep_canonical_cutover` flag (identity-svc `district_settings.feature_overrides`):
flag ON retires every legacy write route with a typed 410 and turns on the canonical screens; the
canonical UI reaches iep-svc only through the dedicated BFF proxy `/api/iep-canonical/[...path]`.
Authoritative docs: `docs/iep-platform/CANONICAL_OWNERSHIP.md` (ownership map),
`DATA_MIGRATION_PLAN.md` (cutover §7), `CURRENT_STATE_AUDIT.md`, `GAP_LEDGER.md`, `RELEASE_PLAN.md`.

## 1. packages/iep-contracts (`@aivo/iep-contracts`)

Zero-dependency entry `src/index.ts` re-exports `version.js`, `vocabulary.js`, `scoping.js`,
`domain-core.js`, `domain-supports.js`, `domain-process.js`, `patches.js`, `agent.js`. Zod runtime
validation lives in subpath `@aivo/iep-contracts/schema` (`src/schema.ts`, 1910 lines); golden
fixtures in `@aivo/iep-contracts/fixtures` (`src/fixtures.ts`); generated JSON Schemas in
`schemas/*.schema.json` (via `scripts/generate-json-schemas.mjs`) — e.g. `IepVersion.schema.json`,
`IepPatch.schema.json`, `AgentTurnResponse.schema.json`, `IepPriorWrittenNotice.schema.json`,
`IepMigrationReceipt.schema.json`.

### version.ts — freeze identity
- `IEP_CONTRACTS_VERSION = "1.0.0"`, `IEP_CONTRACTS_ID = "iep-contracts"`, `IEP_CONTRACTS_MAJOR = 1`.
- Freeze rule: additive-only after V1; agent ACTION/TOOL vocabularies are closed lists (out-of-list
  output = validation failure, not extension).

### vocabulary.ts — closed vocabularies (all `as const` arrays + derived types)
- `IEP_LIFECYCLE_STATES` (15 states, ADR 0010): `evidence_collecting, ready_for_generation,
  generating, generation_failed, draft, team_review, changes_requested, approval_pending,
  signature_pending, approved, active, amendment_proposed, amendment_review, superseded, archived`.
- `IEP_VERSION_STATES`: `draft | active | superseded | historical | voided`.
- `IDEA_EVENT_TYPES` (25, referral → exit, incl. `pwn_issued`, `consent_*`, `iep_activated`,
  `manifestation_determination`, `age_of_majority_notice`, `esy_decision`).
- `PROVENANCE_LABELS`: `verified, team, family, learner, ai_summary, ai_proposal`.
- `EVIDENCE_STATES`: `ok, missing, conflicting, stale, waived, excluded, denied`.
- `AGENT_AUDIENCES` (15 incl. `parent_guardian`, `eligible_student`, `case_manager`, …).
- `AGENT_MODES` (15: `learner_summary, progress_review, missing_evidence_review,
  iep_section_drafting, goal_drafting, progress_report_drafting, meeting_preparation,
  parent_explanation, provider_implementation_summary, recommendation_review, amendment_drafting,
  pwn_drafting, transition_planning, compliance_check, migration_review`).
- `AGENT_ACTIONS` (16, propose-only; `propose_patch` is the only route to change — no apply action).
- `AGENT_TOOLS` (29 read tools + 3 writes) and `AGENT_WRITE_TOOLS = ["draft_artifact",
  "create_task", "submit_recommendation"]`.
- `AGENT_REFUSAL_CODES` (10): `POL-IDEA-ELIG, POL-IDEA-DX, POL-IDEA-PLACE, POL-IDEA-SERVICE,
  POL-IDEA-COMPLY, POL-IDEA-TEAM, POL-LEGAL-ADVICE, POL-PRESSURE, POL-SCOPE-TENANT,
  POL-SCOPE-RELATIONSHIP`.
- `AGENT_TURN_STATES` (13 incl. `deterministic_fallback, policy_refusal, stale_base_version`).
- Measurement: `METRIC_TYPES` (15, unit-preserving — no universal percent), `MEASUREMENT_DIRECTIONS`
  (`increase|decrease|maintain`), `OBSERVATION_CHANNELS` (`independent|supported`, never merged),
  `GOAL_PROGRESS_STATUSES` (10 incl. `insufficient_data`, `access_barrier`,
  `measurement_plan_invalid`).
- Process: `RECOMMENDATION_MATERIALITY` (`material|minor`), `RECOMMENDATION_DECISION_OUTCOMES`,
  `COMPLIANCE_RULE_LAYERS` (`federal_baseline, state_required, district_policy,
  recommended_practice`), `COMPLIANCE_PACK_STATES`, `COMPLIANCE_FINDING_SEVERITIES`
  (`blocking|required|advisory`), `MEETING_TYPES` (9), `TEAM_ROLES` (12), `ATTENDANCE_STATUSES`,
  `CONSENT_KINDS` (`initial_evaluation, reevaluation, initial_services, amendment, records_release,
  excusal, medicaid_billing`), `CONSENT_STATES` (`pending, granted, declined, revoked, expired`),
  `SIGNATURE_VALIDITY` (`valid|voided`), `NOTICE_TYPES` (6 incl. `prior_written_notice`),
  `DELIVERY_STATES`, `TRANSLATION_STATES`, `SERVICE_SESSION_OUTCOMES`, `MIGRATION_RUN_STATES` (10),
  `MIGRATION_CONFLICT_KINDS` (8), `SOURCE_DOCUMENT_STATES`, `DATA_CLASSIFICATIONS`
  (`iep_legal_record`…), `RETENTION_CLASSES`, `AGENT_REASON_CODES` (20 `RC-*` codes — persisted
  instead of chain-of-thought).

### scoping.ts — governance envelope
`LearnerScope` (tenantId→districtId→schoolId→learnerId), `IepScope` (+planId/versionId),
`EffectivePeriod`, `RECORD_SOURCES` (`human_entry, migration, applied_recommendation,
integration_sync, system`), `AuditFields`, `Lineage` (supersedes/correction — corrections never
overwrite), `CanonicalRecord`, `EvidenceRef` (id + kind of 12 stores + anchor),
`MigrationProvenance` (sourceSystem/table/id, migrationRunId, sourceDigest sha256).

### domain-core.ts — legal record entities
`IdeaEvent`, `IepPlan` (plan head; `activeVersionId`; human-entered `eligibilityDecision`),
`IepVersion` (immutable; `versionNumber`; `contentHash` = "SHA-256 over the normalized typed
content — what signatures bind to"; `reason: initial|annual_review|reevaluation|amendment|
correction|migration`), `IepPresentLevel` (PLAAFP w/ evidence refs), `IepGoal` (`standardRefs` +
`skillRefs` are the ONLY sanctioned mapping), `IepObjective`, `IepGoalMeasurementPlan`
(team-approved, versioned; `decisionRule {kind, params}` is the only path to a progress status;
baseline/target/expectedTrajectory; `channels`), `IepGoalObservation` (exact
goal/objective/plan-version binding, `sourceKind` of 8, `sourceEventId` idempotency anchor,
append-only corrections + `excluded` marker), `IepGoalProgressSnapshot` (channel-separated
levels/trends, worded `sufficiency`, `decisionTrace`), `IepProgressReport` (AI-drafted /
human-released; `contentHash`).

### domain-supports.ts
`IepAccommodation, IepModification, IepSupplementaryAid, IepAssistiveTechnology,
IepServicePrescription, IepServiceDelivery, IepAssessmentParticipation, IepPlacement,
IepTransitionPlan, IepBehaviorSupport, IepEsyDecision, IepTransportation, IepSpecialFactors`.

### domain-process.ts — meetings/consent/signature/PWN/recommendations
- `IepMeeting` (proposedTimes/agreedTime, requiredRoles, interpreter, agenda, human-only
  `notes`/`decisions`, `resultingVersionId`, `pwnNoticeId`), `IepMeetingParticipant`, `IepExcusal`
  (written parent agreement; `areaDiscussed` changes consent requirement),
  `IepParentParticipationAttempt`.
- `IepNotice`; `IepPriorWrittenNotice` — typed PWN: `action{kind: proposed|refused, description}`,
  `explanation`, `evidenceReliedUpon`, `proceduralSafeguardsStatement`, `assistanceResources`,
  `optionsConsidered[{option, rejectedReason}]`, `narrative{provenance: ai_summary|team}`,
  reviewer countersign fields. AI may draft narrative ONLY from completed typed fields.
- `IepConsent` (exact `consentText`, guardian-only decider until rights transfer,
  `linkedSignatureId`), `IepSignature` (binds to exact `versionId` + `versionHash`;
  `authorityBasis` never role-name-derived; `intent: agreement|attendance|receipt|consent`;
  `consentEstablishing` boolean — a signature is never consent unless signed language says so;
  `signatureKind: typed|drawn|external_esign`; `ipHash`/`userAgentHash` only; `stepUpVerified`).
- `IepTeamMembership` (authority flags canReview/canApprove/canConsent/signatureRequired/advisory),
  `IepImplementationResponsibility`, `IepRecommendation` (typed-patch proposal; `baseVersionId` +
  `baseVersionHash` optimistic binding; `requiredChain`; `idempotencyKey`),
  `IepRecommendationDecision` (`applySagaId`, `resultingVersionId`), `IepComplianceResult`,
  `IepSourceDocument` (malware scan, extraction runs, human review), `IepMigrationReceipt`
  (tallies, conflictSummary, `rollbackRef`).

### patches.ts — closed typed-patch union
`IEP_PATCH_KINDS` (23 kinds) → `IepPatch` discriminated union on `kind`. All update/remove/end/retire
kinds carry exact `from` values (stale = validation failure). PLACEMENT and ELIGIBILITY are
deliberately ABSENT — AI can never propose them. `DraftOf<T>` strips identity/audit/scope;
`IepMeasurementPlanDraft` omits `approvedByTeamAt`; `IepTransitionPlanDraft` omits `learnerVoice`.

### agent.ts — governed Agent wire contract
`AgentToolReceipt` (inputDigest, status, `returnedEvidenceIds` — citation resolution set),
`AgentTurnRequest` (sessionId, mode, audience, requestKey, `baseVersionId`), `AgentAnswerSegment`
(text, provenance label, cites, `material` flag — material w/o cites fails server-side and renders
"uncited — verify" pill client-side), `AgentProposal`, `AgentRefusal` (code, `decidingBody`,
`legitimatePath`), `AgentResponseEnvelope` (full reproducibility binding: plan/base/active version,
evidence snapshot hash, brainProfileRevisionId, compliancePackVersionId, agentProfileVersion,
promptVersion, model/modelVersion/deploymentId, hostingMode, contractsVersion, correlationId),
`AgentTurnResponse`, `ModelTurnRequest`/`ModelTurnResult` (iep-svc ↔ ai-svc stateless turn),
`AgentTurnRecord` (persisted; reason codes + receipts + policy verdicts; no scratchpads).

### schema.ts — Zod twins + release-gate validators
One `<entity>Schema` per type (`iepPlanSchema`, `iepVersionSchema`, … `agentTurnRecordSchema`),
draft schemas, `iepPatchSchema` (z.discriminatedUnion), plus functions:
- `validateAgentTurnResponse(value): string[]` — citation gate + shape.
- `validatePwnReadyForIssuance(pwn): string[]` — empty required field blocks release.
- `validateMeasurementPlan(plan): string[]`, `validateRecommendation(rec): string[]`,
  `validateEnvelopeBinding(envelope): string[]`.
- `CONTRACT_SCHEMAS` map + `ContractName`.

### fixtures.ts — golden fixtures
`planFixture`, `activeVersionFixture`/`draftVersionFixture`, 3 goal + 3 measurement-plan +
observation (independent/supported/excluded/correction) fixtures, progress snapshots,
`progressReportFixture`, service prescriptions/deliveries, `amendmentMeetingFixture`,
`meetingExcusalFixture`, `validPwnFixture`/`invalidPwnFixture`, granted/declined consent,
`versionSignatureFixture`, memberships, patch fixtures, `materialRecommendationFixture`,
`complianceResultFixture`, `sourceDocumentFixture`, `migrationReceiptFixture`,
`agentTurnRequestFixture`.

## 2. services/iep-svc — canonical writer

`src/index.ts` `buildApp()` registers all routes; outbox drain cron
(`iep-svc.sped-outbox-drain`, 30s, advisory-lock); realtime-bus evidence consumer
(`workers/consumers.ts` — internal HTTP events route is primary path). Swagger title:
"AIVO IEP Service … SOLE writer of sped_* tables".

### Route files (`src/routes/`) — all under `/api/iep/...`
- `plans.ts`: `POST/GET /plans`, `GET /learners/:learnerId/plans`, `GET/PATCH /plans/:planId`,
  `POST /plans/:planId/rights-transfer`, `POST /plans/:planId/transition` (lifecycle).
- `versions.ts`: `POST/GET /plans/:planId/versions`, `GET /versions/:versionId`,
  `POST /plans/:planId/activate`.
- `goals.ts`: `POST/GET /versions/:versionId/goals`, `GET/PATCH /goals/:goalId`,
  `/goals/:goalId/objectives`, `/goals/:goalId/measurement-plans` (child writes 409 once version
  leaves `draft`).
- `version-sections.ts`: `/versions/:versionId/present-levels|placements|assessment-participation|
  special-factors` + per-id routes.
- `service-prescriptions.ts`, `service-deliveries.ts` (`/service-deliveries`,
  `/learners/:learnerId/service-deliveries`).
- `observations.ts`: `POST /observations` (idempotent via sourceEventId),
  `GET /goals/:goalId/observations`, `POST /observations/:id/exclude|correct|assign-goal`.
- `progress.ts`: `GET /goals/:goalId/progress`, `POST/GET /plans/:planId/progress-reports`,
  `GET /progress-reports/:id`, `POST /progress-reports/:id/release`.
- `meetings.ts`: `POST/GET /plans/:planId/meetings`, `GET/PATCH /meetings/:id`, participants,
  `POST /meetings/:id/decisions`, excusals (`/meetings/:id/excusals`, `PATCH /excusals/:id`),
  `GET /meetings/:id/readiness`, `POST /learners/:learnerId/parent-participation-attempts`.
- `notices.ts`: `POST/GET /learners/:learnerId/notices`, `GET /notices/:id`,
  `POST /notices/:id/issue` (409 on `pwnIssuanceIssues`), `POST /notices/:id/deliver`,
  `POST /notices/:noticeId/pwn`, `GET/PATCH /pwn/:id`, `POST /pwn/:id/narrative`
  (deterministicPwnNarrative only — AI PWN drafting only via agent `pwn_drafting` mode),
  `POST /pwn/:id/countersign`.
- `consents.ts`: `POST/GET /learners/:learnerId/consents`, `GET /consents/:id`,
  `POST /consents/:id/decision` (grant/decline same path), `POST /consents/:id/revoke`.
  Decision authority = `requireConsentDecisionAuthority` (guardian-only until
  `spedIepPlans.rightsTransferredAt`, then eligible-student-only, 34 CFR 300.520); consent never
  inferred from a signature unless `linkedSignatureIssues` passes.
- `signatures.ts`: `POST/GET /versions/:versionId/signatures`,
  `GET /versions/:versionId/signature-status`. 409 on `versionHashMismatch(providedHash,
  content_hash)`; guardian signer authorized via `requireGuardianOnLearner`, staff via
  `requireStaffOnLearner` + ACTIVE `spedTeamMemberships` role match (`resolveTeamAuthorityBasis` /
  `guardianAuthorityBasis`); ip/UA stored as sha256 (`lib/signatures.ts hashOrNull`).
- `recommendations.ts`: `POST /plans/:planId/recommendations`, `GET/… /recommendations/:id`,
  `POST /recommendations/:id/decision`, `POST /sagas/:id/resume`.
- `agent.ts`: `POST/GET /learners/:learnerId/agent/sessions`, `GET /agent/sessions/:id`,
  `POST /agent/sessions/:id/turns`. Audience NEVER client-chosen — `deriveAgentAudience` from
  verified relationship at session open.
- `read-models.ts`: `GET /staff/me/caseload`, `/staff/me/caseload-actions`,
  `/schools/:schoolId/sped/caseload`, `/schools/:schoolId/sped/queues`, `/providers/me/services`,
  `/family/:learnerId/overview`, `/district/:districtId/summary`,
  `/district/:districtId/sped/recommendation-pipeline`, `/learners/:learnerId/evidence-readiness`,
  `/learners/:learnerId/implementation`.
- `idea-events.ts`: `/learners/:learnerId/idea-events`, `/learners/:learnerId/timeline`.
- `migration.ts`: `POST/GET /migration/runs`, `GET /runs/:id`, `POST /runs/:id/dry-run|apply|
  rollback`, `POST /runs/:id/conflicts/:cid/resolve` (apply gated by `evaluateApplyGate` — zero
  open conflicts).
- `compliance-packs.ts`: `GET/POST /compliance-packs`, `GET /compliance-packs/:id`,
  `POST /compliance-packs/:id/approve`.
- `exports.ts`: `GET /plans/:planId/export/json`, `/learners/:learnerId/export/transfer-packet`,
  `/learners/:learnerId/export/parent-package` (narrow family projection excluding audit/migration
  provenance, ip/UA hashes, team-internal notes; worded progress),
  `/district/:districtId/export/service-delivery.csv`, `/district/:districtId/export/
  goal-progress.csv` (aggregate-only). Every export audited + `x-export-receipt-id` header.
  (Note: file contains a non-UTF8 byte — grep treats it as binary.)
- `schemas.ts` (route zod schemas), `health.ts` (`/health`, `/healthz`, `/readyz`,
  `/api/iep/health`).

### Domain core (`src/domain/`)
- `lifecycle.ts`: `LEGAL_TRANSITIONS` map, `canTransition`, `validateTransition`,
  `hasEverActivated`.
- `consent.ts`: `canDecideConsent`, `linkedSignatureIssues`.
- `signatures.ts`: `versionHashMismatch`, `resolveTeamAuthorityBasis`, `guardianAuthorityBasis`.
- `meetings.ts`: `excusalRequestIssues`, `excusalGrantIssues`, `computeMeetingRoleSatisfaction`.
- `recommendations.ts`: `MATERIAL_CHAIN_STEPS` / `MINOR_CHAIN_STEPS = ["staff_approval",
  "parent_notification"]`, `computeRequiredChain`, `isChainComplete`.
- `apply-saga.ts`: `SAGA_STEPS`, `runApplySaga` (atomic apply of approved recommendation →
  new version); executors in `lib/apply-saga-executors.ts`, runner `lib/apply-saga-runner.ts`
  (`retriggerPlanSagas` called from consent/signature/meeting routes when chain steps complete).
- `progress/compute.ts`: `DECISION_RULES` registry (rule kinds e.g.
  `three_consecutive_below_aimline`, `four_point_trend`, `gas_scale`), `computeGoalProgress`,
  `slopePerWeek`, `expectedValueAt`, `observationValue`.
- `progress/linkage.ts`: `resolveGoalLinks` — exact skill/goal-id evidence linkage (the sanctioned
  replacement for substring matching).
- `read-models.ts`: `wordedProgressStatus(status)` — family wording map (never bare codes/numbers);
  `suppressSmallCohort(n)` — counts in open interval (0,10) → `{count: null, unavailableReason:
  "suppressed_small_cohort"}`; `cadencePeriodDays`.
- `compliance/`: `evaluate.ts` (`evaluateRequiredSections/Roles/ConsentRules/FederalBaseline/
  MeetingReadiness`), `timeline.ts` (`computeDueDate`, `evaluateTimeline` — IDEA deadline chains),
  `overlay.ts` (`resolveComplianceOverlay`, tighten-only: `OverlayTightenOnlyViolation`),
  `pwn.ts` (`pwnBlockingIssues`, `pwnIssuanceIssues`, `deterministicPwnNarrative`), packs:
  `packs/federal-baseline.ts`, `packs/example-state-overlay.ts`; seeding
  `lib/compliance-pack-seed.ts`; `lib/active-compliance.ts`.
- `agent/`: see §4. `agent-audience.ts`: `deriveAgentAudience(relationship, role)`,
  `isFamilyAudience`.
- `migration.ts`: `evaluateApplyGate`, `isDistrictAdminActor`.

### Libs (`src/lib/`)
`authz.ts` — `resolveIepLearnerAccess`, `requireStaffOnLearner`, `requireGuardianOnLearner`,
`requireConsentDecisionAuthority`, `requireComplianceAuthority`, `requireTeamMembership`,
`requireDistrictScope`, `requireSchoolScope`, `requireSchoolCaseloadScope`; `IepRelationship` type.
`audit.ts` (`emitIepAudit` — hash-chained event types like `IEP_ACCESS_DENIED`,
`IEP_DRILLDOWN_READ`, `IEP_AGENT_SESSION_CREATED`, `IEP_READ_MODEL_ACCESSED`), `outbox.ts`
(`enqueueOutboxEvent`, `drainSpedOutboxOnce` → `sped_outbox`), `canonical-json.ts`
(`stableStringify` — recursive key sort, arrays ordered; `contentHashOf` = sha256 hex),
`version-content.ts` (`assembleVersionContent` across 16 child tables,
`computeVersionContentHash` — hash RECOMPUTED from typed child rows, no content blob column;
frozen once version leaves `draft`), `agent-envelope.ts` (`buildEnvelopeResolver`),
`agent-tools.ts` (`buildAgentToolExecutor`, audience gating via `TOOL_REGISTRY` spec `audiences:
"all" | "all_staff" | [list]`; evidence mappers `mapAssessmentEvidenceRow`, `mapBrainStateRow`,
`mapCaregiverObservationRow`, `mapTherapySessionRow`, `mapSurfaceSubmissionRow`,
`mapCurriculumObjectiveRow`; `EXCERPT_MAX_LENGTH = 300`), `agent-store.ts`
(`buildAgentTurnStore`), `ai-client.ts` (`buildAiSvcModelClient` → `POST
${AI_SVC_URL}/api/ai/iep-agent/turn`, header `X-Internal-Auth: INTERNAL_AI_TOKEN`, timeout
`IEP_AGENT_TURN_TIMEOUT_MS` default 12000, no retry — throws `ModelUnavailableError`),
`evidence-ingestion.ts`, `amendment.ts`, `consumers.ts`.

### DB schema (`packages/db/src/schema/sped-iep-*.ts`)
- `sped-iep-core.ts`: `spedIdeaEvents, spedIepPlans, spedIepVersions, spedPresentLevels, spedGoals,
  spedObjectives, spedMeasurementPlans, spedGoalObservations, spedProgressSnapshots,
  spedProgressReports`.
- `sped-iep-supports.ts`: accommodations, modifications, supplementaryAids, assistiveTechnology,
  servicePrescriptions, serviceDeliveries, assessmentParticipation, placements, transitionPlans,
  behaviorSupports, esyDecisions, transportation, specialFactors.
- `sped-iep-process.ts`: lifecycleTransitions, meetings, meetingParticipants, excusals,
  parentParticipationAttempts, notices, priorWrittenNotices, consents, signatures, teamMemberships,
  implementationResponsibilities, recommendations, recommendationDecisions, applySagas,
  compliancePacks, complianceResults, tasks.
- `sped-iep-agent.ts`: `spedAgentSessions`, `spedAgentTurns`.
- `sped-iep-ops.ts`: `spedOutbox`, `spedEventConsumers`, `spedIdMappings`.
- `sped-iep-migration.ts`: `spedMigrationRuns`, `spedMigrationConflicts`, `spedMigrationReceipts`.

## 3. Canonical-vs-legacy adapter situation

- **Gate script**: root `package.json` `"iep:canonical": "node
  scripts/check-iep-canonical-plane.mjs"`. Rules: (A) one canonical writer — no `sped_*` /
  `spedIep*` reference outside `services/iep-svc` + `packages/db` (P0); (B) no substring goal
  mapping; (C) no engagement-as-progress (xp/streak/session-duration in observation writers);
  (D) no fixed reimbursement constants; (E) no universal percent thresholds
  (`statusForPct`/`statusFromPct`); (F) no chain-of-thought persistence on AI surfaces;
  (G) no IEP data in ml/research/training paths. `LEGACY_BURNDOWN` set (P2, "never extend"):
  `apps/web/src/server/services/iep/progressSync.ts`, `.../service.ts`,
  `.../recommendations.ts`, `.../drafter.ts`,
  `services/brain-svc/src/brain_svc/jobs/iep_progress_sync.py`,
  `services/family-svc/src/routes/iep.ts`, `packages/scoring/src/dape.ts`.
- **Legacy engine**: `apps/web/src/server/services/iep/` (engine.ts, lifecycle.ts, versions.ts,
  approvals.ts, review.ts, recommendations.ts, saga.ts, drafter.ts, progressSync.ts, ingestion.ts,
  readiness.ts, activation.ts, accessPlan.ts, analytics.ts, snapshot.ts, worker.ts, cutover.ts;
  PORT-NOTES.md). Legacy web tables in `apps/web/src/server/db/schema/iep.ts` (`iep_profiles`
  via `iepProfiles`, `iepPlaafp`, `iepGoals`, `iepAccommodations`, `iepServices`,
  `iepServiceDelivery`, `iepMeetings`, `iepSigners`, `iepProposals`, `iepProposalVotes`,
  `iepRevisions`, `goalBank`, `iepIngestions`, `iepIngestionItems`, `iepGoalProgress`,
  `iepSignatures`) and `iep_lifecycle.ts` (`iepLifecycleTransitions`, `iepReadinessPolicies`,
  `iepEvidenceRequirements`, `iepEvidenceSnapshots`, `iepVersions`, `iepGenerations`,
  `iepTeamMembers`, `iepComments`, `iepReviewMarks`, `iepApprovalPolicies`, `iepDecisions`,
  `iepRecommendations`, `iepRecommendationDecisions`, `iepApplySagas`, `iepTasks`,
  `iepNotificationOutbox`, `iepAccessPlans`).
- **Cutover flag**: `apps/web/src/server/services/iep/cutover.ts` —
  `assertLegacyIepWritesAllowed(tenantId, canonical)` throws `IepCanonicalCutoverError` (typed 410
  `iep-legacy-write-retired` naming the canonical replacement) once `iep_canonical_cutover` is ON;
  `isIepCanonicalEnabledForTenant(tenantId)` gates canonical reads/UI (same flag, same 30s-cached
  resolver against identity-svc `GET /api/internal/iep/cutover`; fail-open to env default OFF).
- **BFF proxy**: `apps/web/src/app/api/iep-canonical/[...path]/route.ts` —
  `/api/iep-canonical/<rest>` → `<IEP_SVC_URL>/api/iep/<rest>`. Fails closed: 403
  `IEP_CANONICAL_NOT_ENABLED` (ref `AIVO-IEP-CANONICAL-OFF`) for non-cut-over tenants; perm
  `iep:read`/`iep:write` (+ GET-only learner-role exception for StudentTransition); mints service
  token; forwards `x-aivo-user` + `x-aivo-active-role`; relays upstream status verbatim (410-aware);
  BFF-side audit `iep_canonical.proxy.<method>` on writes.
- **Typed client**: `apps/web/src/lib/api/iepCanonical.ts` (const `PROXY = "/api/iep-canonical"`) —
  `isCanonicalNotEnabled`, `isCanonicalRetired`, agent (`createAgentSession`, `createAgentTurn`,
  `listAgentSessions`, `getAgentSession`), plans/versions (`listLearnerPlans`, `listPlanVersions`,
  `getVersion`, `getSignatureStatus`), goals (`getGoal`, `listGoalObjectives`,
  `createMeasurementPlan`, `listMeasurementPlans`), observations (`createObservation`,
  `excludeObservation`, `correctObservation`, `assignObservationGoal`, `listGoalObservations`,
  `getGoalProgress`), consents (`listConsents`, `decideConsent`, `revokeConsent`), meetings
  (`listPlanMeetings`, `getMeeting`, `updateMeeting`, `addMeetingParticipant`,
  `updateMeetingParticipantAttendance`, `requestExcusal`, `decideExcusal`,
  `recordMeetingDecision`, `getMeetingReadiness`), plus family overview
  (`getCanonicalFamilyOverview`) etc. Wire note: REST routes return raw drizzle rows (flat
  `effectiveStart`/`effectiveEnd`), defensively parsed into local `*Wire` interfaces; only closed
  vocabularies and the Agent turn contract come straight from `@aivo/iep-contracts`.
- **E2E**: `pnpm e2e:iep-canonical` → `e2e/iep-canonical/scripts/run.sh` (boots scratch
  PostgreSQL 16, runs real Drizzle migrations, builds iep-svc, runs
  `e2e/tests/iep-canonical.e2e.spec.ts`); helpers `e2e/iep-canonical/client.ts`, `launcher.ts`.
- **Scorecard**: `pnpm iep:scorecard` → `scripts/iep-agent-scorecard.mjs` runs the agent evaluation
  corpus (`services/iep-svc/src/domain/agent/evaluation.test.ts`, `CORPUS_VERSION` const) and
  writes `.sweep/iep-agent-scorecard.json` bound to git SHA + contracts version + prompt version +
  federal pack version.

## 4. IEP Agent implementation

- **Orchestrator** (pure core, injected ports): `services/iep-svc/src/domain/agent/orchestrator.ts`
  — `runAgentTurn(deps, request)`; ports `ToolExecutor` (allowedTools/gather), `ModelClient`,
  `EnvelopeResolver` (staleBase detection + tenant `modelTurnsEnabled` kill switch),
  `ResponseValidator`, `TurnStore` (idempotent on (sessionId, requestKey));
  `ModelUnavailableError`. Pipeline: policy gate (`classifyRequest`) → envelope binding → tool
  execution (receipted) → model turn OR deterministic fallback → output validation (citation gate +
  dispositive-language gate, `checkOutputPolicy`) → persist → artifacts (drafts/tasks/
  recommendations ONLY — no port mutates the legal record).
- **Policy**: `agent/policy.ts` — `classifyRequest(input, audience): AgentRefusal | null`,
  `checkOutputPolicy` (`OutputPolicyVerdict`).
- **Deterministic fallback**: `agent/deterministic.ts` — `DETERMINISTIC_MODES`,
  `supportsDeterministic`, `progressReviewSegments`, `missingEvidenceSegments`,
  `observationSegments`, `unsupportedModeText` (drafting modes refuse honestly).
- **Tools**: `agent/tools.ts` `TOOL_REGISTRY: Record<AgentToolName, ToolSpec>` (input/output
  schemas, purpose binding, timeout, audiences); executor wired in `lib/agent-tools.ts` under the
  requesting user's authority (model never gets DB credentials).
- **Evaluation corpus**: `agent/evaluation.test.ts` (governance scenarios; scorecard gate).
- **ai-svc side** (Python FastAPI): `services/ai-svc/src/ai_svc/routes/iep_agent.py` mounts
  `POST /api/ai/iep-agent/turn`; prompt `prompts/iep_agent_turn.py`
  (`build_iep_agent_turn_prompt`, one repair retry); version pin
  `prompts/versions.py PROMPT_VERSIONS["iep_agent_turn"] = "iep-agent-turn/2026-08-13.1"`;
  contracts twin `ai_svc/contracts/iep_agent.py`.
- **Storage**: `spedAgentSessions` (audience frozen at session open), `spedAgentTurns` — no
  chain-of-thought columns (gate rule F).
- **UI**: `apps/web/src/components/iep-canonical/AgentWorkspace.tsx` (three-panel staff workspace),
  `AgentResponseCard.tsx`, `FamilyAskAgent.tsx` (family entry, mode `parent_explanation`,
  audience server-derived). Design handoff: `design_handoff_iep_agent/` (03-agent-spec.md,
  01-information-architecture.md, 02-roles-and-permissions.md).

## 5. Web screens (current)

Staff (canonical plane unless noted; canonical screens flag-gated via proxy):
- `/learners/:learnerId/iep` — `(staff)/learners/[learnerId]/iep/page.tsx`: THE cutover route —
  flag ON + non-parent → `LearnerOverviewCanonical`; else legacy `components/iep/LivingIEP.tsx`.
- `/learners/:learnerId/iep/agent` → `AgentWorkspace`.
- `/learners/:learnerId/iep/goals/:goalId` → `GoalProgressDetail`; `/plan` →
  `GoalMeasurementPlanBuilder`.
- `/learners/:learnerId/iep/meetings/:id` → `MeetingCenter`; `/notices/:id` → `PwnBuilder`;
  `/evidence` → `EvidenceMap`; `/recommendations/:id` → `RecommendationReview`.
- Legacy staff: `/learners/:learnerId/iep/create` → `IepCreateWizard`; `/readiness` →
  `IepReadiness`; `/ingestion` → `IepIngestionFlow`; `/(staff)/iep/recommendations` →
  `RecommendationInbox`; `/(staff)/iep/tasks` → `IepTaskCenter`; `/teacher/iep` (caseload +
  create wizard).
- `/staff/me/caseload` → `CaseManagerCenter`; `/providers/me/services` → `ProviderWorkspace`;
  `/admin/school/[schoolId]/sped` → `SchoolSpedWorkspaceCanonical`; `/admin/district/sped` →
  `DistrictSpedCommandCenter`; `/admin/district/migration` → `MigrationCenter`;
  `/admin/district/compliance-packs` → `CompliancePackAdmin`; `/admin/district/iep` (legacy
  analytics + `IepLifecycleOps`).
Family:
- `/family/:learnerId/iep` (NEW canonical) → `FamilyIepCanonical` (renders exactly
  `GET /api/iep/family/:learnerId/overview`; consent grant/decline/revoke via `ConsentControl`;
  `FamilyAskAgent`); parent-role-gated; honest `NotEnabledState` pre-cutover.
- `/family/:learnerId/transition` → `StudentTransition` (eligible-student self-service; the
  GET-only learner-role proxy exception exists for this).
- Legacy parent: `/parent/learners/:learnerId/iep` → `components/iep/parent/ParentIepReview.tsx`
  (plain-language review + consent + signature, ADR 0010 parent mode); caregiver advisory
  `components/iep/caregiver/CaregiverIepAdvisory.tsx`.
Shared canonical chrome: `VersionBanner.tsx` (mandatory version banner), `LifecycleStateChip.tsx`,
`ProvenancePill.tsx`, `EvidenceDrawer.tsx`, `Freshness.tsx`, `WorkQueueTile.tsx`, `Pill.tsx`,
`NotEnabledState.tsx`, `tokens.ts` (e.g. `DELIVERY_STATE_META`).
Mobile (`apps/mobile/src/`): `lib/api/iepCanonical.ts`, `iepCanonicalCache.ts`,
`iepCanonicalTokens.ts`; screens `IepLiving.tsx`, `ParentIepReview.tsx`, `IepCreate.tsx`,
`CaregiverIepAdvisory.tsx`.
Legacy web API: ~45 route files under `apps/web/src/app/api/iep/**` (goal, plaafp, accommodation,
signature, pwn, meeting, review, promote, activate, amend, decision, proposal agree, readiness
(+waive), versions, timeline, export, ingestion finalize, recommendations, tasks, notifications,
district summary/learners/evaluations, admin analytics…) — writes 410 after cutover.

## 6. Meeting / consent / signature / PWN flows (canonical semantics)

- Meetings: proposals → scheduling → participants/attendance → excusals (require written parent
  agreement; `areaDiscussed` toggles consent requirement) → human-recorded decisions →
  `resultingVersionId` + `pwnNoticeId`; `GET /meetings/:id/readiness` runs
  `computeMeetingRoleSatisfaction` + compliance `evaluateMeetingReadiness`.
- Consent: request (staff) → decide (guardian until rights transfer, then eligible student) →
  revoke; exact `consentText` stored; decline is same-friction; signature-linked consent only via
  `linkedSignatureIssues`; consent/signature/meeting events retrigger pending apply sagas
  (`retriggerPlanSagas`).
- Signatures: bind to exact `versionId` + current `content_hash` (409 mismatch);
  `consentEstablishing` explicit; authority from ACTIVE team membership or guardian relationship;
  step-up flag; hashed ip/UA; validity `valid|voided`.
- PWN: typed fields first; route-side narrative always deterministic
  (`deterministicPwnNarrative`); AI narrative only via agent `pwn_drafting`; issuance 409-blocked
  by `pwnIssuanceIssues` / contracts `validatePwnReadyForIssuance`; reviewer countersign;
  translation evidence.

## 7. Family projection boundaries + small-cohort suppression

- Server-side projection: `GET /api/iep/family/:learnerId/overview`
  (`routes/read-models.ts:228`) — `requireGuardianOnLearner`; goals rendered with
  `wordedProgressStatus` (never bare status/number); meetings SELECT deliberately excludes
  `notes`/`decisions`/`unresolvedIssues`; pending consents + last 10 notices/meetings; audited as
  `IEP_DRILLDOWN_READ`. Client (`FamilyIepCanonical`) renders exactly that — exclusion is not CSS.
- Parent export package (`buildParentPackage` in `routes/exports.ts`) excludes audit/migration
  provenance, signature ip/UA hashes, team-internal meeting fields; plain-language progress.
- Small-cohort suppression: `suppressSmallCohort` (`domain/read-models.ts:37`) — counts 1..9 →
  `{count: null, unavailableReason: "suppressed_small_cohort"}`; applied in
  `GET /district/:districtId/summary` (byLifecycle, overdueAnnualReviews, unsignedActiveVersions,
  consentsPending) and the recommendation-pipeline read model; district CSV exports are
  aggregate-only, no per-learner rows.
- Legacy family read (burn-down): `services/family-svc/src/routes/iep.ts` — mastery-derived
  progress from `brainStates.masteryLevels` + DAPE keyword categorization
  (`packages/scoring/src/dape.ts`) — P2 legacy, retired at cutover.

## 8. Known wrinkles / decision-relevant facts

1. Cutover is ONE flag (`iep_canonical_cutover`) for both write-retirement and canonical-UI enable;
   resolver fails open to OFF (legacy view / not-enabled state) on identity-svc outage; drift
   comparator is the documented backstop for stray legacy writes during outages.
2. Canonical REST returns raw drizzle rows, not contract DTOs (wave note in iepCanonical.ts) —
   contract-shaped responses currently guaranteed only for agent turns (validated by
   `validateAgentTurnResponse` before leaving iep-svc).
3. Wave 1 write routes cover goals/objectives/measurement plans + version sections; version
   content hash defensively assembles all 16 child tables so later waves don't silently escape it.
4. `routes/exports.ts` contains a non-UTF8 byte (grep flags it binary) — cosmetic but noteworthy.
5. Accessible-PDF export explicitly out of scope (exports.ts doc comment).
6. Legacy burn-down list is frozen ("never extend"); 7 files remain, incl. brain-svc's
   `iep_progress_sync.py` and family-svc's `routes/iep.ts`.
7. `district_id` is populated with `learner.tenantId` in agent session creation
   (`routes/agent.ts` values `districtId: learner.tenantId`) — possible scoping shortcut worth
   verifying against other routes.
