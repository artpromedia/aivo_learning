# AIVO district-to-classroom IEP journey red-team

**Audit date:** 2026-09-03  
**Repository:** `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`  
**Audited branch and commit:** `main` at [`f743e89873cb0541e1eae878b598283f56824d46`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/commit/f743e89873cb0541e1eae878b598283f56824d46)

## Executive verdict

**No—the district, school, SPED case-manager, classroom-teacher, and IEP implementation journeys are not complete end to end.**

The canonical `iep-svc` is a substantial and well-tested backend kernel. It covers plan/version lifecycle, goals, meetings, consent, signatures, activation, progress, recommendations, notices, exports, migration, scoped read models, and compliance evaluation. The real-infrastructure API suite is green on the audited commit.

The release is nevertheless a **NO-GO for district-replacement production use** and a **conditional GO for controlled internal/integration testing**. The main blockers are:

1. canonical IEP write authorization is too coarse and grants ordinary staff relationships—including classroom teachers—legal-authoring and activation actions;
2. the web app still mixes canonical and legacy IEP stores and writers;
3. the classroom implementation loop has no responsibility assignment/acknowledgment write path;
4. initial canonical authoring is missing several required sections and their normal CRUD APIs;
5. evaluation/eligibility and legacy IEP authoring remain in a second service with shadow, overbroad authorization;
6. browser E2E tests do not prove the cross-persona handoffs;
7. state/district legal approval, design-partner UAT, staging migration receipts, and live interoperability certification remain external release gates.

## Audit scope and confidence

This review traced the current code and tests across:

- district-admin and school-admin web routes;
- teacher and staff IEP routes;
- `services/iep-svc`, `services/assessment-svc`, `services/family-svc`, `services/admin-svc`, and identity/scope helpers;
- shared permissions, database tables, canonical contracts, migration/cutover code, and repository release documentation;
- current CI check results on the audited `main` commit.

This is a repository and CI audit, not a production-environment penetration test or legal certification. Passing code paths were credited only when the human persona can reach them through a real UI or a clearly owned API boundary. A backend endpoint by itself does not count as an E2E journey.

## Journey scorecard

| Journey | Status | What works | Release-blocking gaps |
| --- | --- | --- | --- |
| District admin | Partial / amber | School creation, school-admin/SPED-lead assignments, staff, SSO/SCIM, integrations, settings, imports, exports, and aggregate dashboards are substantially wired | District IEP surfaces still mix legacy/canonical reads; child drilldown and mutation authority need a single policy; no browser proof of setup-to-school handoff; legal/compliance pack approval remains external |
| School admin | Partial / amber | Scoped staff invitation, learner provision/import, learner directory, classroom roster read/update, reports, and SPED overview exist | Two competing SPED workspaces use different data models; one school queue endpoint trusts role without verifying campus assignment; no complete school-to-case-manager assignment-to-implementation E2E |
| SPED lead | Partial / amber-red | School oversight, queues/caseload, escalation, consent/review visibility, and canonical aggregate workspaces exist | `SPED_LEAD` is an oversight role but authoring routes/layouts are inconsistent; initial case-manager bootstrap is insecure; evaluation/eligibility has no complete staff UI |
| SPED teacher / case manager | Blocked / red | Canonical service supports most lifecycle operations; canonical present-level and goal editing UI exists | No explicit action-level case-manager authority; staff route gating does not model a teacher who is also case manager; required authoring sections are read-only/missing; create/import still use legacy writers |
| Classroom teacher | Blocked / red | Roster, general teacher workspace, invited role-assessment form, and legacy IEP flags exist | Roster/IEP data comes from legacy `family-svc`; no canonical implementation inbox, responsibility assignment, acknowledgment, quick evidence/probe flow, or escalation; backend simultaneously over-authorizes the teacher for legal plan writes |
| IEP lifecycle | Backend-rich, persona-incomplete / red | Canonical API covers plan → version → goals/sections → meeting → consent/signatures → activation → delivery/progress → amendment/notices/export | Referral/evaluation/eligibility handoff is not a complete human flow; several plan sections lack initial CRUD; implementation responsibilities cannot be assigned; web cutover is incomplete; no real multi-browser E2E proof |

## What is already strong

- The canonical service is isolated in [`services/iep-svc`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/tree/f743e89873cb0541e1eae878b598283f56824d46/services/iep-svc) and uses versioned `sped_*` records, auditing, outbox events, lifecycle transitions, and activation checks.
- The real-infrastructure API suite covers 23 serial scenarios, including cross-tenant denial, unassigned-provider denial, consent, signatures, activation, delivery, progress, recommendation/amendment, PWN, exports, and migration rollback in [`e2e/tests/iep-canonical.e2e.spec.ts`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/f743e89873cb0541e1eae878b598283f56824d46/e2e/tests/iep-canonical.e2e.spec.ts).
- District and school operational consoles contain many real reads and writes instead of demo placeholders.
- Canonical family projections deliberately exclude internal meeting fields, and district aggregates use small-cohort suppression.
- Consent/rights-transfer and some notice/team actions use narrower, relationship-aware gates.
- Release documentation correctly recognizes that legal approval, design-partner UAT, migration evidence, and live district interoperability cannot be certified by code alone.

## Verified gap ledger

### P0-01 — “Any staff” can perform legal-authoring and activation mutations

**Evidence:** [`services/iep-svc/src/lib/authz.ts`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/f743e89873cb0541e1eae878b598283f56824d46/services/iep-svc/src/lib/authz.ts) defines `requireStaffOnLearner` to accept teacher, therapist, case manager, team member, provider, SPED lead, school admin, district admin, or platform support. That same broad predicate gates plan creation/transition, version creation/activation, goal and objective writes, section writes, meeting changes, team-membership creation, service-prescription creation, progress-report release, and several other mutations.

**Impact:** A rostered classroom teacher can gain case-manager-like authoring powers. A therapist/provider can reach mutations unrelated to their assigned service. Administrators with a support-read reason can be treated as plan authors. This defeats least privilege and makes the human journey legally unsafe even though the API test passes.

**Required fix:** Introduce an explicit IEP action policy. Reads and writes must be distinct. Legal plan authoring requires an active `case_manager` relationship or an action-specific, named team capability. Oversight roles do not receive child-level legal mutation rights by role alone. Bootstrap case-manager assignment must be a separate school-scoped administrative action.

### P0-02 — Web BFF permission semantics resurrect explicitly removed permissions

**Evidence:** [`packages/security/src/permissions.ts`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/f743e89873cb0541e1eae878b598283f56824d46/packages/security/src/permissions.ts) treats an explicit permissions bag as authoritative, including `[]` meaning no permissions. [`apps/web/src/server/core/rbac.ts`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/f743e89873cb0541e1eae878b598283f56824d46/apps/web/src/server/core/rbac.ts) checks explicit grants and then always falls back to role defaults.

**Impact:** A delegated or narrowed district/school/SPED/teacher token can regain role-baseline permissions inside the web BFF.

**Required fix:** Make every web permission decision call the shared `hasEffectivePermission`/`effectivePermissions` semantics. Add regression tests for `undefined`, `null`, `[]`, narrowed bags, unknown permissions, and privilege non-escalation.

### P0-03 — Provider access can survive an expired or inactive service assignment

**Evidence:** `resolveIepLearnerAccess` grants `service_provider` when any matching `sped_service_prescriptions.provider_id` row exists. It does not require the prescription's plan/version to be active or its effective window to include the current time.

**Impact:** A former provider can retain child-level IEP access after the plan, version, or assignment is no longer active.

**Required fix:** Join the prescription to the authoritative plan/version and enforce active state, non-revocation, and effective dates. Test previous provider, future assignment, expired assignment, superseded version, cross-tenant IDs, and current assignment.

### P0-04 — School SPED queue scope is role-only, not campus-assignment-bound

**Evidence:** [`services/iep-svc/src/routes/read-models.ts`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/f743e89873cb0541e1eae878b598283f56824d46/services/iep-svc/src/routes/read-models.ts) uses `requireSchoolScope` for `/api/iep/schools/:schoolId/sped/queues`. That helper accepts `SCHOOL_ADMIN`/`SPED_LEAD` by role without validating a durable assignment to the requested school. The identified caseload route correctly uses the stronger `requireSchoolCaseloadScope`.

**Impact:** A school-scoped actor can enumerate sensitive SPED queue counts for another campus in the same tenant by changing the URL.

**Required fix:** Use one database-backed school-scope resolver for all school endpoints, even aggregate queues. Add same-tenant wrong-campus negative tests.

### P0-05 — Classroom-teacher IEP roster and reports still read the legacy store

**Evidence:** [`apps/web/src/components/staff-iep/TeacherHome.tsx`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/f743e89873cb0541e1eae878b598283f56824d46/apps/web/src/components/staff-iep/TeacherHome.tsx) and [`apps/web/src/app/teacher/iep/page.tsx`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/f743e89873cb0541e1eae878b598283f56824d46/apps/web/src/app/teacher/iep/page.tsx) call `api.listStudentsForTeacher()`. That reaches `family-svc`, whose teacher composite derives `hasIep`, goals, and review dates from legacy `iepGoals` rather than canonical `sped_*` plans/versions. Review dates are inferred from a goal update timestamp instead of the canonical plan due date.

**Impact:** A canonical-only IEP can disappear from the teacher's workload; goals, progress, flags, and dates can disagree with the active legal version.

**Required fix:** Create a canonical teacher roster/implementation projection in `iep-svc`, preserve classroom membership as the access basis, and replace all teacher IEP reads with it. Legacy reads may exist only behind a migration diagnostic—not as the default product path.

### P0-06 — Create and import flows still write to a legacy rail that cutover rejects

**Evidence:** The learner and teacher “create IEP” entry points render `IepCreateWizard`, which calls the web-local `/api/iep/create` legacy service. The reviewed ingestion flow can finalize through a legacy draft path. Canonical web client code has list/read support but lacks plan/version creation and canonical reviewed-import finalization.

**Impact:** When `iep_canonical_cutover` is enabled, the visible create path can return 410. Before cutover, users can create data outside the canonical legal record.

**Required fix:** Route new plan, version, and reviewed-import creation to `iep-svc`; make the operation idempotent and audited; verify read-back; then fail closed on every legacy writer when cutover is on.

### P0-07 — Initial canonical authoring is incomplete

**Evidence:** [`apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/f743e89873cb0541e1eae878b598283f56824d46/apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx) edits present levels and goals but renders accommodations, services, placement, and transition as read-only. The service has normal write routes for only part of the assembled version content. Initial CRUD is missing for accommodations, modifications, supplementary aids, assistive technology, transition plans, behavior supports, ESY decisions, transportation, and implementation responsibilities.

**Impact:** A case manager cannot author a complete first canonical version through supported UI/API paths. Amendment internals are not an acceptable substitute for first-authoring CRUD.

**Required fix:** Add typed, version-scoped CRUD with optimistic concurrency, audit/outbox, immutable-active-version protection, and complete authoring UI for every required/conditional section. Compliance-pack rules—not hardcoded federal assumptions—determine required sections.

### P0-08 — No implementation-responsibility assignment or acknowledgment writer

**Evidence:** The implementation read model reads `spedImplementationResponsibilities`, but no route creates or updates those records. The real-infrastructure E2E test explicitly accepts an empty responsibilities list. No web client consumes the canonical learner implementation endpoint.

**Impact:** Activation does not operationalize the IEP into accountable classroom/provider work. The classroom teacher cannot acknowledge duties, see class-context accommodations, log the requested measure, or report an implementation blocker.

**Required fix:** Add responsibility assignment, activation validation, version-aware projection, teacher acknowledgment, reassignment, inability-to-implement escalation, and audit history. Acknowledgment confirms receipt—not legal consent or a promise of compliance.

### P0-09 — A second live IEP authoring stack remains in `assessment-svc`

**Evidence:** `assessment-svc` still registers IEP evaluation, authoring, collaboration, update, and parent-share routes. Cutover guards retire only a subset of old ingestion routes. Evaluation/authoring authorization uses local `canRead`/`canWrite` logic that grants tenant-wide access to roles such as district admin and therapist and derives school scope from shadow fields instead of the shared access resolver.

**Impact:** There are two writers for IEP-shaped records and two authorization models. A therapist/district actor can receive overly broad child-level access. Data can diverge after canonical cutover.

**Required fix:** Keep educational evaluations in their owning bounded context if desired, but remove IEP plan/draft ownership from `assessment-svc`. Re-authorize evaluation APIs through shared learner/school scope, emit immutable evaluation/evidence references, consume those references in `iep-svc`, migrate required records, and 410 all retired IEP writers.

### P1-10 — Referral → evaluation → eligibility is not a complete staff journey

**Evidence:** Evaluation backend routes and a district read table exist, and invited adults have a role-assessment form. There is no complete school/SPED staff UI for referral intake, evaluation plan/evidence status, required participants, eligibility team decision, and canonical handoff into a new plan.

**Impact:** The legal lifecycle begins outside the usable E2E path. Staff must rely on direct APIs or a second legacy authoring rail.

**Required fix:** Add the orchestration UI and immutable handoff event/reference without making AIVO the legal decision-maker. Human team decisions, signers, dates, evidence, and state-pack requirements must remain explicit.

### P1-11 — Two school SPED workspaces compete

**Evidence:** `/admin/school/sped` uses `SchoolSpedWorkspace` and a legacy/admin overview, while `/admin/school/[schoolId]/sped` uses `SchoolSpedWorkspaceCanonical`. The source comments state that they read different data models. Subroutes for reviews, caseload, and interventions remain on the older workspace.

**Impact:** Counts, due dates, terminology, links, and available actions can differ for the same school and actor.

**Required fix:** Make the session-resolved canonical route the single destination; redirect legacy URLs while preserving `schoolId`, filters, and deep links. Do not duplicate data fetching.

### P1-12 — SPED case-manager identity is not modeled consistently in navigation

**Evidence:** The global role vocabulary includes `TEACHER` and `SPED_LEAD`, not `SPED_TEACHER`; `case_manager` is a plan relationship. Staff layouts allow teacher/therapist but exclude `SPED_LEAD`, while admin layouts admit `SPED_LEAD` for oversight.

**Impact:** A teacher who is a case manager and a SPED lead who is only an overseer do not receive cleanly differentiated workspaces/capabilities. Teams are tempted to add another global role or relax route guards.

**Required fix:** Keep `SPED_LEAD` as school oversight. Model a SPED teacher/case manager as a `TEACHER` (or other valid staff identity) with an active plan-specific `case_manager` relationship. Render navigation from resolved capabilities, not a new broad role.

### P1-13 — Progress/report due scheduling is incomplete

**Evidence:** The canonical school queue returns an explicit unavailable reason for `progress-reports-due`; the service has a cadence policy but no per-plan due-date engine.

**Impact:** School staff cannot reliably identify due progress reports or notify responsible staff.

**Required fix:** Add a compliance-pack-driven due-date projection, timezone/calendar policy, idempotent scheduler, escalation rules, and explainable calculation/audit fields.

### P1-14 — CI does not prove the cross-persona journey

**Evidence:** The 23-scenario canonical suite intentionally covers `iep-svc + real Postgres`, not the web app, live district sync, dashboards, or cross-platform parity. Existing district UI certification covers selected dashboard/invite/export behavior, teacher parity tests do not cover canonical IEP implementation, and school UI tests do not execute the full lifecycle.

**Impact:** Backend success can conceal broken links, 410s, role-routing mistakes, stale legacy reads, missing handoffs, and incorrect UI state.

**Required fix:** Add seeded, real-service Playwright journeys with separate browser contexts for district admin, school admin, SPED lead, case-manager teacher, classroom teacher, provider, and guardian. Assert UI, API, database/audit/outbox effects, and denial cases.

## Target authorization matrix

This is the minimum safe policy to implement. “No” means the role itself grants no authority; a separately verified, plan-specific relationship can still add a narrowly named capability.

| Action | District admin | School admin | SPED lead | Case-manager teacher | Classroom teacher | Provider | Guardian / eligible learner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| District/school aggregate oversight | Own district | Assigned school | Assigned school | Own caseload | No | Own services only | No |
| Child drilldown | Support reason + audit; read only | Assigned school + reason/policy; read only | Assigned school + policy; read only | Assigned plans | Active roster, implementation projection only | Active assignment, minimum necessary | Own child/self family projection |
| Assign first case manager | District policy only; preferably no | Yes, assigned school | Yes, assigned school | No self-escalation | No | No | No |
| Create plan/version and author sections | No by admin role | No by admin role | No by oversight role | Yes | No | Only named contribution fields | No; submit input/comment only |
| Schedule/record team meeting | Oversight only | Oversight only | Coordinate if explicitly allowed by district policy | Yes | Participate/comment | Participate for assigned service | Participate/acknowledge/decide where legally applicable |
| Decide eligibility / approve plan | No system inference; named human authority only | Named team authority only | Named team authority only | Named team authority only | Only if explicitly named with capability | Only if explicitly named with capability | Required human participation/signature as policy requires |
| Activate legal version | No by admin role | No by admin role | No by oversight role | Yes only after readiness + required human approvals | No | No | No |
| Read implementation duties | Aggregate only | Aggregate/escalation only | Aggregate/escalation only | Yes | Yes, own roster/class context | Yes, own service context | Family-safe view |
| Acknowledge responsibility | No | No | No | Own assignments | Own assignments | Own assignments | Not staff responsibility |
| Record evidence / service | No | No | Oversight only | Assigned measures | Assigned measures | Assigned services/measures | Submit family input through separate provenance path |
| Release progress report/PWN | No by admin role | No by admin role | Only named capability | Yes/named capability | No | No | Receive/acknowledge only |

## Recommended implementation order

1. **Security first:** action-level policy, BFF permission semantics, current-provider enforcement, durable school scope, and negative tests.
2. **One writer:** canonical create/version/import clients; retire legacy web/assessment IEP writers behind cutover; migrate/compare/read-back.
3. **Complete the legal record:** all missing version-section CRUD, evaluation/eligibility evidence handoff, case-manager assignment, authoring UI, readiness gates.
4. **Complete implementation:** responsibility assignment/acknowledgment, classroom/provider projections, observation/probe flow, blocker escalation, progress due engine, notifications.
5. **Prove the handoffs:** real-service Playwright personas, accessibility, concurrency/idempotency, audit/outbox verification, staging migration rehearsal, then design-partner UAT.

Each wave should be independently deployable behind tenant-scoped flags, with additive/reversible migrations and no dual writes.

---

# Copy/paste prompt for Claude Design

```text
You are the principal product designer and service-design lead for AIVO, an education platform. Redesign only the district-to-classroom IEP workflow necessary to close the verified gaps below. Preserve AIVO's existing visual system, navigation grammar, component library, responsive breakpoints, and tone. Do not create a new brand or a parallel application.

PRODUCT BOUNDARY
- AIVO supports implementation of a legally approved IEP; it does not replace the IEP team, determine eligibility, provide legal advice, or certify compliance.
- Every legal decision, approval, signature, consent, excusal, and activation remains an explicit human action with actor, authority basis, timestamp, version, and audit receipt.
- Never show fabricated metrics, placeholder learners, fake deadlines, or implied legal completeness. Use honest unavailable/needs-configuration states.

PERSONAS AND AUTHORITY
1. District admin: own-district configuration, schools, delegated admins, integrations, migration, compliance-pack status, suppressed aggregates, exports, and audited read-only support drilldown. No child-level legal authoring by role alone.
2. School admin: assigned-school staff/roster operations, first case-manager assignment, aggregate oversight, escalations, and audited read-only drilldown. No plan authoring by role alone.
3. SPED lead: assigned-school oversight, queues, workload, reassignment, timeline/evidence risks, and escalation. This is not automatically a case-manager author role.
4. SPED teacher/case manager: represent this as a staff/teacher identity with an active plan-specific case_manager capability. This persona authors the plan, coordinates the team, resolves readiness blockers, and activates only after all gates pass.
5. Classroom teacher: active-roster access to the minimum approved implementation projection; acknowledges assigned responsibilities, sees accommodations in class context, records assigned observations/probes, comments, and reports inability to implement. This persona cannot author, transition, approve, sign, or activate the legal plan unless separately granted an explicit named team capability.
6. Provider and guardian are supporting handoff personas. Include only the touchpoints required to prove consent/signature/service/progress continuity.

DESIGN THE FOLLOWING CONNECTED SURFACES
A. District IEP command center
- tenant/district readiness: canonical cutover, migration reconciliation, approved compliance pack/state, integration health, UAT/release gates;
- suppressed aggregate cards and school comparison;
- support drilldown reason capture, receipt, expiry, and read-only banner;
- no learner names before authorized drilldown.

B. Canonical school SPED workspace
- one route/data model for overview, deadlines, missing consents/signatures, evidence gaps, progress reports due, meetings, transfers, caseload, and recommendation pipeline;
- campus switcher only for durable assignments;
- first case-manager assignment/reassignment flow with confirmation, workload context, effective date, and audit receipt;
- escalation inbox and owner/SLA state.

C. Referral, evaluation, and eligibility handoff
- referral intake; evaluation plan and invited contributors; evidence/source status; missing-participant/missing-evidence states; meeting readiness;
- a human eligibility team decision with authority, rationale, date, participants, signatures, and immutable evaluation-reference receipt;
- a clear 'Create canonical IEP plan from approved eligibility record' handoff. Do not copy mutable evaluation data into multiple stores.

D. Case-manager workspace and complete authoring
- caseload home with next deadline, open tasks, evidence gaps, progress-report status, and implementation acknowledgments;
- complete version authoring for present levels, goals/objectives/measurement plans, accommodations, modifications, supplementary aids, assistive technology, services, placement/LRE, assessment participation, special factors, behavior supports, transition, ESY, transportation, team, notices, and implementation responsibilities;
- section requirements driven by the active compliance pack, with 'not applicable' requiring reason/authority where permitted;
- autosave plus explicit saved state, optimistic-conflict recovery, version history, source/evidence rail, plain-language quality checks, and no opaque AI score;
- AI suggestions must be draft-only, source-cited, reviewable, rejectable, and never auto-activate.

E. Meeting/readiness/activation
- meeting roster, required-role coverage, participation attempts, excusal, agenda, decisions, unresolved issues, PWN, consent, dual signatures, and readiness checklist;
- blockers link directly to the owning section/action;
- activation review shows exact version/hash, effective dates, implementation assignments, distribution plan, and human confirmation;
- activation is unavailable until the server-authoritative gate passes. Do not rely on a disabled client button alone.

F. Classroom teacher implementation workspace
- a priority inbox of new/changed responsibilities, due acknowledgments, requested observations, overdue evidence, upcoming meetings, comments, and implementation blockers;
- learner implementation view limited to the active version and class context: accommodation instruction cards, goal/measures assigned to this teacher, frequency/cadence, examples, effective dates, and contact/case manager;
- one-tap 'Acknowledge received' with clear copy that it confirms receipt, not consent or guaranteed compliance;
- fast observation/probe entry with date/time, setting, measure, value/unit, notes/source, save-draft/offline/retry state, correction history, and success receipt;
- 'I cannot implement this' escalation with reason, urgency, affected class/context, temporary mitigation, case-manager notification, and audit receipt;
- no access to draft/internal/legal sections not required for classroom implementation.

G. Shared system states
- loading, empty, no assignment, denied, support-reason required, configuration missing, dependency unavailable, stale data, optimistic conflict, offline, partial save, validation error, legal gate blocked, success receipt, revoked access, superseded version, and migration mismatch;
- WCAG 2.2 AA keyboard order, focus management, semantic headings/tables/forms, non-color status, error summary, screen-reader announcements, reduced motion, 200% zoom, and mobile/tablet/desktop layouts.

DELIVERABLES
1. Current-state service blueprint showing every persona handoff and the legacy/canonical breakpoints.
2. Target-state information architecture and route map. There must be exactly one canonical school SPED route and one canonical IEP authoring path.
3. Role/capability matrix matching the authority rules above.
4. End-to-end flow diagrams for:
   - district setup -> school admin assignment -> roster -> case-manager assignment;
   - referral -> evaluation -> human eligibility decision -> canonical plan;
   - author -> meeting -> consent/signatures -> activation;
   - activation -> responsibility delivery -> teacher acknowledgment -> evidence -> progress report -> review/amendment;
   - access revocation/superseded version.
5. Annotated wireframes for every surface A-F at desktop and mobile widths.
6. Component/state inventory with reuse vs new-component decisions.
7. Exact microcopy for warnings, receipts, acknowledgments, unavailable states, support drilldown, AI boundaries, and activation confirmation.
8. Analytics/audit event map that avoids storing sensitive narrative in telemetry.
9. A design QA checklist and a traceability table mapping every verified gap P0-01 through P1-14 to a screen, component, server dependency, and acceptance state.

Do not hide unresolved backend dependencies. Label each control as existing API, API extension, or new API. Do not propose a control that cannot be authorized server-side. End with the smallest coherent implementation slices in security-first order.
```

---

# Copy/paste prompt for Claude Code

```text
You are the principal engineer responsible for closing the district-to-classroom IEP E2E gaps in the private repository artpromedia/AIVO-LEARNING-ENTERPRISE-READY.

STARTING POINT
- Begin from the current main branch. The audit was performed at f743e89873cb0541e1eae878b598283f56824d46; first inspect the current diff and revalidate every cited condition instead of blindly applying line-number assumptions.
- Read all repository instructions/ADRs, docs/iep-platform, canonical ownership, security/privacy, compliance architecture, migration/cutover, and existing test conventions before editing.
- Preserve existing API payloads and routes where safe. Use additive, reversible migrations and tenant-scoped feature flags. Do not make unrelated formatting/refactor changes.
- No stubs, TODO-only handlers, demo data, fake metrics, silently swallowed failures, skipped tests, or dual writes.
- AIVO supports a human IEP team and implementation process. It must not claim to decide eligibility, create/replace the legal IEP autonomously, or certify legal compliance.

OBJECTIVE
Produce a sequence of reviewable PR-sized commits that makes district admin, assigned school admin, SPED lead, plan-specific case-manager teacher, and classroom teacher journeys work end to end on the single canonical IEP plane, with least privilege and real browser tests.

PHASE 0 — WRITE THE CONTRACT BEFORE FEATURE CODE
1. Add a versioned IEP action enum and one server-side policy entry point, for example assertIepAction(db, claims, action, resourceContext). Do not use role strings scattered in routes.
2. Encode these authority rules:
   - DISTRICT_ADMIN: own-district aggregate/config/migration/export. Child read requires supportReason, expiry, and audit. No legal child mutation by role alone.
   - SCHOOL_ADMIN: durable assigned-school operations and first case-manager assignment; aggregate/read-only child oversight per policy. No legal plan mutation by role alone.
   - SPED_LEAD: durable assigned-school oversight/reassignment/escalation. No legal plan mutation unless the person also has an active plan-specific named capability.
   - case_manager: active sped_team_memberships relationship on the exact plan and tenant; may author/coordinate/activate subject to lifecycle and readiness.
   - classroom teacher: active accepted roster/class relationship; may read only the active implementation projection, acknowledge own responsibilities, submit assigned observations/comments, and escalate inability to implement. Cannot create/transition/approve/sign/activate a plan.
   - provider: only current active prescriptions on the active version, inside effective dates; may read minimum service context and record own delivery/evidence. No unrelated authoring.
   - guardian/eligible learner: family-safe reads plus legally applicable consent/signature/participation paths.
   - platform support: no implicit global child access; audited, time-bound reason and read-only scope unless a separate break-glass policy explicitly exists.
3. Separate actions at least into aggregate.read, child.support_read, plan.create, version.create, section.author, team.bootstrap_case_manager, team.manage, meeting.coordinate, eligibility.record_decision, consent.request, consent.decide, signature.sign, notice.issue, version.activate, implementation.read, responsibility.assign, responsibility.acknowledge, observation.create, observation.correct, service.record, progress.release, migration.manage, compliance_pack.approve, export.family, and export.admin.
4. Return stable denial codes without revealing learner existence. Stamp every decision/audit with tenant, school, plan/version, authority basis, action, and support reason where applicable.
5. Replace broad requireStaffOnLearner mutation gates route by route. Retain broad staff only for genuinely safe reads, and prefer audience-specific projections.

PHASE 1 — CLOSE VERIFIED SECURITY GAPS
1. Fix apps/web/src/server/core/rbac.ts to use packages/security effectivePermissions semantics exactly:
   - undefined/null permissions -> role baseline;
   - [] -> no permissions;
   - explicit non-empty bag -> exact effective set, no fallback union.
2. Fix provider relationship resolution by joining prescription -> exact plan/version and checking tenant, learner, provider, active plan/version, non-revoked state if represented, and effective start/end.
3. Replace requireSchoolScope on every school endpoint with the canonical durable school-access resolver. Same-tenant wrong-campus must be denied for both aggregates and identified rows. District drilldown requires a reason where data sensitivity requires it.
4. Rework team bootstrap: an assigned SCHOOL_ADMIN or SPED_LEAD can assign the first case manager for a learner at that exact school through team.bootstrap_case_manager. A classroom teacher cannot self-assign or grant capabilities. Reassignment is transactional, versioned/effective-dated, audited, and emits an outbox event.
5. Audit every iep-svc mutation, assessment-svc evaluation/IEP route, and web BFF route for tenant ID, school ID, learner ID, object ID, role/capability, and supportReason trust boundaries.
6. Add table-driven unit/integration tests for every role x action, plus wrong tenant, wrong campus, wrong learner, guessed object ID, no reason, expired reason, explicit empty permission bag, stale provider assignment, inactive membership, superseded version, and self-escalation.

PHASE 2 — ESTABLISH ONE CANONICAL WRITER
1. Inventory and classify every IEP-shaped writer in apps/web, assessment-svc, family-svc, identity-svc, brain-svc, and iep-svc. Commit the ownership map as a tested machine-readable allowlist so CI fails if a new unauthorized writer appears.
2. Keep evaluation instruments/evidence in assessment-svc only if that is the chosen bounded-context owner. It may emit immutable, tenant-scoped evaluation/evidence references and completion events; it must not own IEP plans, versions, drafts, signatures, amendments, or parent-share legal records.
3. Add canonical typed web client methods for plan creation, version creation, reviewed-import finalization, all authoring sections, team, readiness, activation, implementation, and progress.
4. Replace IepCreateWizard and reviewed ingestion finalization with idempotent iep-svc operations. Use a client request/idempotency key, transaction/outbox, audit, and read-back receipt.
5. Migrate required legacy records using dry-run -> conflict resolution -> apply -> reconciliation -> rollback receipts. Never dual-write. Dual-read is allowed only in an explicit migration comparison tool inaccessible to ordinary users.
6. When a tenant's iep_canonical_cutover is enabled, every retired legacy IEP writer must return 410 with a stable code and canonical route hint. When disabled, keep behavior only as needed for migration tenants and instrument every use.
7. Repoint family/teacher/district/school product reads to canonical audience-specific projections. Remove inferred review dates and legacy-goal-derived hasIep.
8. Add a CI ownership test that enumerates registered routes and database write imports. The allowlist must prove iep-svc is the only legal-plan writer.

PHASE 3 — COMPLETE EVALUATION, AUTHORING, AND ACTIVATION
1. Build the staff referral/evaluation/eligibility orchestration:
   - referral, evaluation plan, invited contributors, evidence/source ledger, participant/readiness state;
   - human eligibility decision with actor authority, participants, decision date, rationale/reference, signatures as required by the active compliance pack;
   - immutable evaluation reference/event consumed by iep-svc;
   - idempotent 'create plan from eligible decision' with no mutable data duplication.
2. Add version-scoped CRUD for accommodations, modifications, supplementary aids, assistive technology, transition plans, behavior supports, ESY decisions, transportation, and any other content assembled into canonical version snapshots but not normally writable.
3. Every authoring mutation must enforce case-manager/named capability, tenant/plan/version scope, editable lifecycle state, optimistic concurrency (ETag/revision), validation, audit, outbox, and active-version immutability.
4. Finish StaffIepAuthoring so every required/conditional section is editable. Requiredness comes from the active approved compliance pack. Preserve autosave but show saving/saved/error/conflict status and never lose unsaved text.
5. AI assistance is draft-only and source-cited. Store provenance/model/prompt-policy/version; require explicit human accept/reject; never auto-transition or activate; support deterministic fallback with no invented content.
6. Make meeting, consent, signatures, PWN, and activation reachable from the case-manager UI. The server remains authoritative for readiness. Return structured blockers with deep links to the owning section/action.
7. Activation must atomically pin version/content hash/evidence snapshot/effective dates, validate required human decisions, create implementation delivery tasks, and emit an idempotent activation event.

PHASE 4 — IMPLEMENTATION LOOP
1. Add APIs and schema for implementation responsibilities:
   - plan/version/subject kind/subject id/summary;
   - person, role/context/classroom, effective window, assignedBy, assignedAt;
   - state (pending_ack, acknowledged, reassigned, superseded, blocked), acknowledgedAt, supersededAt;
   - revision/idempotency and audit/outbox metadata.
2. Validate before activation that every accommodation/service/assigned measure requiring an implementer has one valid responsibility. Do not silently auto-assign based solely on role.
3. Add idempotent responsibility acknowledgment. Copy must state that acknowledgment confirms receipt and understanding, not consent or guaranteed compliance.
4. Build a canonical classroom-teacher roster projection based on active classroom membership. For each learner return only active-version implementation data in that teacher's context: assigned responsibilities, applicable accommodations, assigned goals/measures, cadence, upcoming meeting summary, comment/action counts, case-manager contact, and freshness. Do not expose drafts, legal deliberation, unrelated services, or internal meeting notes.
5. Build teacher UI for priority inbox, responsibility read/acknowledge, fast observation/probe capture, draft/offline retry, correction trail, comment response, and inability-to-implement escalation.
6. Enforce observation assignments and measurement-plan version on the server. Corrections are append-only; exclusions require narrower authority and a reason.
7. Add a compliance-pack-driven progress-report due-date engine with district timezone/calendar policy, explainable calculations, deterministic recompute, idempotent scheduled jobs, escalation owner, and notification/outbox events.
8. Superseding/ending a version or relationship must immediately remove stale projection access and close/supersede pending responsibilities without erasing history.

PHASE 5 — CONSOLIDATE ROUTES AND PROVE E2E
1. Make the session-resolved canonical school SPED workspace the single implementation. Redirect /admin/school/sped and its legacy subroutes to the canonical route while preserving school/filter/deep-link state. Delete duplicate product data fetching after telemetry confirms no usage.
2. Render staff navigation from server-resolved capabilities. Do not add a broad SPED_TEACHER global role. A case-manager teacher is a valid staff identity plus an active plan-specific case_manager relationship; SPED_LEAD remains oversight.
3. Add Playwright tests with real services/Postgres and separate authenticated browser contexts. Do not mock the business APIs. Seed only through supported setup/test fixtures and assert database/audit/outbox receipts.
4. Required positive journey:
   a. district admin creates school, assigns school admin/SPED lead, configures approved test compliance pack, and verifies integration/readiness;
   b. school admin accepts assignment, provisions/imports learner, creates/updates roster, and assigns first case manager;
   c. invited classroom teacher submits the role assessment with autosave/read-back and canonical sync receipt;
   d. case manager completes referral/evaluation/eligibility handoff, creates plan/version, authors all required sections, assigns responsibilities, coordinates meeting, records required human consent/signatures/PWN, resolves blockers, and activates;
   e. classroom teacher sees only the active implementation projection, acknowledges duties, records an assigned observation, corrects it append-only, and raises/resolves an implementation blocker;
   f. provider records an assigned service; case manager generates/releases a progress report; school/district aggregates update; guardian receives only the family-safe view;
   g. amendment creates a new version, reissues changed responsibilities, supersedes stale access, and preserves audit/version history.
5. Required negative journey:
   - classroom teacher cannot create/transition/sign/activate or self-assign case manager;
   - SPED lead/school/district admin cannot edit a legal plan by role alone;
   - district/platform drilldown without a reason is denied and leaks no existence;
   - school actor cannot change schoolId to another campus;
   - former provider and removed teacher immediately lose access;
   - guardian cannot see internal meeting notes;
   - explicit [] permissions grant nothing;
   - guessed cross-tenant learner/plan/version/evaluation IDs produce generic denial;
   - duplicate/retried create, activation, acknowledgment, observation, import, and scheduled-job requests are idempotent;
   - canonical cutover makes all legacy writers return the documented 410.
6. Add accessibility assertions for keyboard-only flow, focus restoration, labels/error summary, announcements, non-color status, zoom/reflow, and reduced motion. Include concurrency/conflict, dependency unavailable, revoked access, superseded version, and migration mismatch states.

DEFINITION OF DONE
- All new/changed unit, integration, contract, migration, RLS, and Playwright tests pass locally and in CI.
- Existing API/web/mobile contracts remain compatible or are versioned with explicit consumers migrated.
- Security tests prove least privilege for every persona and object boundary.
- Route/database ownership tests prove one canonical legal-plan writer.
- A fresh seeded environment can execute the positive and negative journeys without direct DB edits after setup.
- Audit/outbox receipts can reconstruct actor, authority basis, source, previous/new revision, timestamp, tenant/school/learner/plan/version, and correlation/idempotency keys without placing sensitive narrative in ordinary telemetry.
- Feature flags default off until migration reconciliation and tenant readiness pass. Rollback disables the new UI/jobs without deleting canonical records.
- Update CURRENT_STATE_AUDIT, GAP_LEDGER, CANONICAL_OWNERSHIP, SECURITY_AND_PRIVACY_MODEL, API/OpenAPI contracts, runbooks, migration/rollback docs, and release evidence with command outputs and links.
- Do not mark district replacement GA. Produce a remaining external-gates list for state/district legal approval, design-partner UAT, accessibility sign-off, staging migration receipts, live Ed-Fi/SIS/e-sign verification, and a production pilot lifecycle.

OUTPUT FORMAT AFTER IMPLEMENTATION
1. concise architecture/change summary;
2. commits/files grouped by phase;
3. migrations and rollback procedure;
4. action-policy matrix and negative-test evidence;
5. E2E journey results with artifacts;
6. unresolved risks/external gates;
7. exact commands run and pass/fail counts.
```

## Release gates after code completion

Even when all implementation work above is green, production district replacement should remain blocked until there is evidence for:

- named state/district legal approval of the active compliance pack and e-sign/consent policy;
- design-partner UAT by district admin, school admin, SPED lead, case managers, classroom teachers, providers, and guardians;
- WCAG 2.2 AA accessibility review with assistive-technology evidence;
- staging migration rehearsal using authorized, representative legacy fixtures with reconciliation and rollback receipts;
- live district SIS/Ed-Fi/SSO/SCIM/e-sign integrations as applicable;
- a controlled production pilot that completes the full lifecycle and validates notifications, deadlines, access revocation, progress reporting, amendment, export/transfer, and incident runbooks.

## Bottom line

The codebase has moved well beyond a prototype: the canonical service is real, broad, audited, and tested. The red-team failure is at the seams—authority, cutover, human role routing, full authoring, implementation accountability, and cross-persona proof. Fix the P0 security and single-writer issues first; then complete authoring and the classroom implementation loop; only after that should a full persona E2E suite and design-partner pilot be treated as release evidence.
