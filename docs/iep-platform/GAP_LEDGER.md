# Gap ledger — defects and gaps against the replacement-grade platform

- Audited starting SHA: `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- Status legend: `FIXED(branch)` resolved on this branch ·
  `CANONICAL(new)` solved by the new canonical plane, legacy site retired at
  cutover · `BURNDOWN` pinned by `scripts/check-iep-canonical-plane.mjs`
  (P2 list that must never grow; retires at cutover) · `OPEN` unresolved.

## P0 — data-plane integrity

| # | Gap | Evidence | Status |
| --- | --- | --- | --- |
| G-01 | Three parallel IEP systems + two mirrors; no single canonical plane | CURRENT_STATE_AUDIT §headline | CANONICAL(new): `sped_*` plane + iep-svc sole writer; migration plan |
| G-02 | Core `@aivo/db` IEP tables have NO `tenant_id` (only `iep_evaluations`); admin rollup forced cross-tenant | packages/db/src/schema/learners.ts | CANONICAL(new): full scope chain on every `sped_*` row; legacy frozen at cutover |
| G-03 | identity-svc `POST /api/district/iep` writes the compliance mirror, bypassing the authoring lifecycle (contradicts ADR 0010 "no new writers") | identity-svc district routes | **WIRED**: 410 under `iep_canonical_cutover` naming the migration framework; retires at cutover |
| G-04 | brain-svc sync job scans ALL tenants in one transaction, no advisory lock, no real CronJob (docstring claims one) | services/brain-svc/src/brain_svc/jobs/iep_progress_sync.py | CANONICAL(new): job retired for durable observation ingestion |
| G-05 | Non-durable MASTERY_UPDATED subscriber writes goal progress in-process; downtime silently loses events | apps/web progressSync registration in bootstrap | CANONICAL(new): transactional outbox + durable consumers with dedupe/replay/dead-letter |

## P0 — measurement integrity

| # | Gap | Evidence | Status |
| --- | --- | --- | --- |
| G-06 | Bidirectional substring goal matching (`findGoalForSubject`); 'art' can hit 'Language Arts'; first match wins | apps/web progressSync.ts:75 | BURNDOWN; replaced by exact skill/goal-id linkage (`linkage.ts`, tested) |
| G-07 | Universal 50/80% status bands regardless of the goal's own criterion | progressSync.ts:35, service.ts statusForPct, drafter fallback cuts | BURNDOWN; replaced by per-plan decision rules (`compute.ts`, tested) |
| G-08 | Tutor mastery (`after*100`) written directly as legal goal progress, blended across sources with no human confirmation | progressSync onMasteryUpdated | BURNDOWN; canonical observations carry channel/support/instrument and only enter via team-approved measurement plans |
| G-09 | family-svc renders 0% on domain mismatch (`masteryMap[domain] || 0`) — zero substituted for missing | family-svc iep.ts | CANONICAL(new): family read model renders worded statuses, never 0; contribute write 410s under the cutover flag; legacy reads repoint at cutover |
| G-10 | Mastery-scale inconsistency (0..1 vs %) under-reports some family/therapist endpoints to ~0–1% | family-svc extractBrainMastery | CANONICAL(new); legacy read adapters normalize during window |
| G-11 | DAPE track membership from goal-text keyword regex ('ball', 'stand', 'rock'); default 'locomotor' | packages/scoring/src/dape.ts | BURNDOWN; explicit links at migration |
| G-12 | Progress-note delivery silently never fires for family-created goals (env author id + profile id absent) | brain-svc sync job | CANONICAL(new): release is an explicit human action with delivery receipts |

## P0 — money & claims

| # | Gap | Evidence | Status |
| --- | --- | --- | --- |
| G-13 | Hardcoded `$4.13/minute` Medicaid figure presented as a dollar KPI | apps/web service.ts:70 | **FIXED(branch)**: billable minutes; claim values only from configured fee schedules (billing subsystem, off by default); CI rule D holds the line |

## P1 — governance & workflow

| # | Gap | Evidence | Status |
| --- | --- | --- | --- |
| G-14 | `requestSignature` is a demo no-op (audits + events, no delivery/e-sign flow) | apps/web service.ts | **BUILT** canonically (version-hash-bound signatures + invalidation); legacy path 410s under the cutover flag |
| G-15 | Own-signature identification by name string in UI | LivingIEP.tsx | CANONICAL(new): authenticated signer identity (person id + authority basis) |
| G-16 | Therapist caseload scope ignores profile status — a service line on an archived profile grants indefinite read | apps/web scope.ts | CANONICAL(new): service assignment scoped to ACTIVE prescriptions with effective dates |
| G-17 | Demo seed writes a complete fixture IEP on first connect outside prod/staging; single-tenant `tenant-demo` default | apps/web db/seed.ts | OPEN (legacy stack, dev-only by construction); canonical plane has no fixture seed; flagged for cutover deletion |
| G-18 | Alert-queue rows link `href='#'`; a few soft no-ops in ops surfaces | IepLifecycleOps.tsx | OPEN (legacy UI); replaced by canonical read models at cutover |
| G-19 | No PWN typed-fact model; PWN was a URL on meetings | apps/web iep_meetings.pwnUrl | CANONICAL(new): typed PWN + blocking validators + countersign (built, tested) |
| G-20 | No meetings model beyond title/time/tag; no excusals, participation attempts, interpreter tracking | apps/web iep_meetings | CANONICAL(new): full meeting/participant/excusal/attempt model in `sped_*` |
| G-21 | No compliance packs; legal shape lived in code and prompts | repo-wide | CANONICAL(new): versioned packs, federal baseline shipped `draft`, legal gate |
| G-22 | No Ed-Fi adapter; no IEP import/export framework | integration-svc | **BUILT**: export-only Ed-Fi SEDM 6.1 adapter (feature-gated `edfiSedm61`, pinned edfi-sedm/6.1/adapter@1.0.0, passthrough + mapping report, canonical-API reads only); canonical JSON/CSV/transfer/parent exports + migration-run framework live in iep-svc; per-vendor import transforms remain blocked on vendor fixtures |
| G-23 | No agent surface (session/tools/citations/audiences) | ai-svc | Built on this branch: iep-svc orchestrator + ai-svc `/api/ai/iep-agent/turn` |
| G-24 | assessment-svc IEP stack headless; two "authoritative" stacks contradict | api-client unimported | CANONICAL(new): one writer; evaluation workflow becomes referenced evidence |
| G-25 | `resolveLearnerAccess` not uniformly adopted (shadow authorizers; console bypass) | ADR 0007, identity-svc | CANONICAL(new): iep-svc authz uses the canonical resolver + relationship bases exclusively |

## P2 — hygiene

| # | Gap | Status |
| --- | --- | --- |
| G-26 | ADR docstring drift (CronJob claim; "no new writers" claim) | Corrected in CURRENT_STATE_AUDIT; ADR update at cutover |
| G-27 | Legacy `iep_proposals`/`iep_proposal_votes` frozen rows | Migrate as historical decisions with provenance |
| G-28 | `packages/db/migrations/` legacy parallel set (ends 0055) invites wrong-journal mistakes | Documented (drizzle/ is live); flagged for README note in packages/db |

## Red-team ledger — district-to-classroom journey (2026-09-03)

Source: `AIVO_IEP_E2E_Red_Team_20260903.md` + the design handoff
`design_handoff_iep_journey/` (IMPLEMENTATION_PLAN.md waves 1–5). Status
legend as above; `CLOSED(branch)` = fixed on this branch with a negative test.

| # | Gap | Fix on this branch | Proof |
| --- | --- | --- | --- |
| P0-01 | Any staff relationship (incl. classroom teacher) could author, transition, activate | `services/iep-svc/src/lib/iep-actions.ts`: versioned action enum (`IEP_ACTION_POLICY_VERSION`), `assertIepAction` / `authorizeIepAction` on every legal mutation; classroom teachers hold `read`/`ack`/`observe`/`blocker.raise` only; stable denial `IEP_CAPABILITY_REQUIRED`, one message, no existence leak | `lib/iep-actions.test.ts` persona×action table; `e2e/tests/iep-canonical.e2e.spec.ts` classroomTeacher negatives | CLOSED(branch) |
| P0-02 | Web BFF re-granted the role baseline when a token carried a narrowed/empty permission bag | `apps/web/src/server/core/rbac.ts` `effectiveProductPermissions`: explicit `[]` grants nothing; named bag replaces the baseline; wildcard only restores it | `rbac-grant-aware.test.ts` (undefined / null / `[]` / narrowed / wildcard) | CLOSED(branch) |
| P0-03 | Provider access survived expired, future, draft-only or superseded prescriptions | `lib/authz.ts`: prescription ⨝ ACTIVE version, start ≤ today ≤ end → `activePrescriptionIds`; service records require it | `authz.test.ts`, `service-deliveries.test.ts` (draft / superseded / expired denied) | CLOSED(branch) |
| P0-04 | School queues trusted the role name over a campus assignment | `requireDurableSchoolScope` (DB-backed `school_admin_assignments`) on every school endpoint incl. aggregates; district reads need `x-support-reason` | `read-models-wave2.test.ts` wrong-campus 403; e2e S4 | CLOSED(branch) |
| P0-05 | Teacher roster/IEP reads composed from family-svc + legacy store | `routes/teacher-projection.ts` — canonical projection (`GET /api/iep/teachers/me/implementation[/:learnerId]`), active version only, dates from the plan; `/teacher/implementation` UI reads it | `implementation-loop.test.ts`; `TeacherImplementation.test.tsx` | CLOSED(branch) |
| P0-06 | Legacy create/import writers still reachable | `assertLegacyIepWritesAllowed` (web) + assessment-svc `registerLegacyIepWriteGate` → typed 410 naming the canonical route under `iep_canonical_cutover`; rule H in `check-iep-canonical-plane.mjs` pins every remaining legacy writer in `scripts/iep-legacy-writers.allowlist.json` | `iep-legacy-write-gate.test.ts`; `pnpm iep:canonical` | CLOSED(branch) — writers removed at cutover |
| P0-07 | Accommodations / services / placement / transition read-only in the canonical UI | version-scoped section authoring behind `section.author` (`version-sections.ts`, `service-prescriptions.ts`) | route tests | PARTIAL — editors for placement/transition remain on the legacy authoring page until S9 |
| P0-08 | No responsibility assignment, acknowledgment or evidence path | `routes/responsibilities.ts` (assign / ack / reassign / supersede / blockers), activation blocks on `JOURNEY-RESPONSIBILITIES-ASSIGNED`, delivery events, receipt-not-consent acknowledgment | `implementation-loop.test.ts`; `StaffActivationReadiness.test.tsx` blocked / review / receipt | CLOSED(branch) |
| P0-09 | assessment-svc second authoring stack wrote legal records with no cutover gate | assessment-svc write gate (above); assessment-svc keeps evaluation evidence only | `iep-legacy-write-gate.test.ts` | CLOSED(branch) for writes; route deletion at cutover |
| P1-10 | No referral → evaluation → eligibility journey in product | — | — | OPEN (Surface C, slice S13; blocked on the eligibility decision record contract) |
| P1-11 | Two competing school SPED workspaces | the legacy `/admin/school/sped/*` pages render nothing: each is a permanent (308) redirect page to `/admin/school/[schoolId]/sped?tab=` preserving campus and filters, so the nav registry and destination audits keep a real route behind their hrefs while exactly one workspace serves data; a native `TeacherImplementation` twin keeps mobile parity for the new teacher routes | `sped-redirect.test.ts`; `sped-workspace-seam.test.ts` | CLOSED(branch) |
| P1-12 | Case-manager identity unmodeled; no way to name the first case manager | `routes/case-manager.ts` (`team.bootstrap_case_manager`, school-scoped, effective-dated, supersedes, audited, outbox); Surface B assign dialog; no `SPED_TEACHER` role | `case-manager.test.ts`; `SchoolSpedWorkspaceCanonical.test.tsx` | CLOSED(branch) |
| P1-13 | No progress-report due-date engine; school queue returns "unavailable" | — (honest unavailable state kept) | queue tile renders `unavailableReason` | OPEN (slice S11; needs pack cadence) |
| P1-14 | No cross-persona browser proof | `e2e/iep-canonical` real-service Playwright lane: bootstrap by SPED lead, classroom-teacher negatives, provider window, wrong-campus | `e2e/tests/iep-canonical.e2e.spec.ts` | CLOSED(branch) for the covered journeys; CI wiring on real infra is an external gate |

## Enforcement

`pnpm iep:canonical` (scripts/check-iep-canonical-plane.mjs) blocks: new
`sped_*` writers outside iep-svc, new substring goal mapping, new
engagement-as-progress, fixed reimbursement math, universal percent bands,
chain-of-thought persistence, IEP training-data paths, and (rule H) any
write verb against a legacy IEP table outside
`scripts/iep-legacy-writers.allowlist.json`. The legacy burn-down
list is pinned in the script and must never grow; cutover empties it.
