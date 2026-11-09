# Implementation plan — IEP journey (security-first slices)

Repo: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` · start from current `main`; audit basis `f743e89873cb0541e1eae878b598283f56824d46` — revalidate every cited condition before editing. Rules: additive/reversible migrations, tenant-scoped flags default OFF, no dual writes, no stubs/TODO handlers/demo data, preserve existing API payloads where safe. Full constraints + phase detail: `source_audit/AIVO_IEP_E2E_Red_Team_2026-09-03.md` ("Copy/paste prompt for Claude Code").

## Action enum (Phase 0 contract)
`aggregate.read · child.support_read · plan.create · version.create · section.author · team.bootstrap_case_manager · team.manage · meeting.coordinate · eligibility.record_decision · consent.request · consent.decide · signature.sign · notice.issue · version.activate · implementation.read · responsibility.assign · responsibility.acknowledge · observation.create · observation.correct · service.record · progress.release · migration.manage · compliance_pack.approve · export.family · export.admin`

One server entry point: `assertIepAction(db, claims, action, resourceContext)` — stable denial codes, no learner-existence leak; every decision stamped with tenant/school/plan/version/authority basis (+ supportReason where applicable).

## Authority (minimum safe policy)
- DISTRICT_ADMIN: own-district aggregate/config/migration/export; child read only via reason + expiry + audit; no legal child mutation by role.
- SCHOOL_ADMIN: durable assigned-school ops + first case-manager assignment; read-only child oversight per policy; no plan mutation by role.
- SPED_LEAD: durable assigned-school oversight/reassignment/escalation; no plan mutation unless separately named on the plan.
- case_manager (TEACHER/THERAPIST + active `sped_team_memberships` on the exact plan/tenant): author, coordinate, activate subject to lifecycle + readiness.
- Classroom teacher (active roster): read active implementation projection (class context only), acknowledge own responsibilities, submit assigned observations/comments, escalate. Cannot create/transition/approve/sign/activate.
- Provider: current active prescription on the active version, inside effective dates; minimum service context; record own delivery/evidence only.
- Guardian/eligible learner: family-safe reads + legally applicable consent/signature/participation.
- Platform support: no implicit child access; audited, time-bound, read-only.

## Waves & slices (each = 1–2 reviewable PRs; exit test listed)
**Wave 1 — Security**
- S1 Action policy: enum + `assertIepAction`; replace `requireStaffOnLearner` mutation gates route-by-route (P0-01). Exit: table-driven role×action tests; classroom teacher denied all legal writes.
- S2 BFF permissions: `apps/web/src/server/core/rbac.ts` → shared `effectivePermissions` exactly; `[]` = nothing (P0-02). Exit: undefined/null/[]/narrowed/unknown-permission regression suite.
- S3 Provider window: prescription joined to active plan/version + effective dates + non-revoked (P0-03). Exit: former/future/expired/superseded provider denied; UI revoked state.
- S4 School scope: one DB-backed durable resolver on every school endpoint incl. `/api/iep/schools/:id/sped/queues` (P0-04). Exit: same-tenant wrong-campus denied (aggregates + rows).
- S5 `team.bootstrap_case_manager`: school-scoped admin/lead action; transactional, effective-dated, audited, outbox (P1-12). Exit: teacher self-assign denied. UI: assign dialog in Surface B.

**Wave 2 — One canonical writer**
- S6 Canonical create/import clients + cutover 410s; retire `IepCreateWizard` + web-local `/api/iep/create`; CI route/writer ownership allowlist (P0-06). Exit: cutover tenant → every legacy writer 410 + canonical hint; duplicate create idempotent with read-back.
- S7 Canonical teacher roster/implementation projection in iep-svc (classroom-membership based); repoint `/teacher/iep` + `/staff/teacher`; remove goal-derived `hasIep`/inferred review dates (P0-05). Exit: canonical-only plan visible; dates parity vs plan.
- S8 De-scope assessment-svc: evaluations stay (if chosen owner) emitting immutable refs/events; IEP plan/draft/parent-share ownership removed; shared scope resolver adopted (P0-09). Exit: ownership test proves iep-svc sole legal-plan writer.

**Wave 3 — Complete the legal record**
- S9 Version-scoped CRUD for accommodations, modifications, supplementary aids, AT, services, placement/LRE, assessment participation, special factors, behavior, transition, ESY, transportation, team, notices — capability + lifecycle + ETag + audit + outbox + active-version immutability; finish `StaffIepAuthoring` (Surface D2); requiredness from active compliance pack incl. N/A-with-reason (P0-07). Exit: complete first version authored via UI only.
- S10 Referral→eligibility orchestration (Surface C): intake, evaluation plan, evidence ledger, readiness, human decision record (authority/participants/date/signatures), idempotent create-plan-from-decision (P1-10). Exit: C journey end-to-end without direct API; decision immutable.
- S11 Meeting→activation in UI (Surface E): coverage/attempts/excusals, PWN, consent, dual signatures, GateChecklist from server readiness with deep-linked blockers; activation pins version+hash+snapshot+dates, creates delivery tasks, idempotent event (P0-01). Exit: activation impossible until server gate passes.

**Wave 4 — Implementation loop**
- S12 Responsibilities schema + assign/ack/reassign/supersede APIs; activation validates every implementer covered — no silent role-based auto-assign (P0-08). Exit: unassigned measure blocks activation; ack idempotent with receipt.
- S13 Teacher UI (Surface F): priority inbox, class-context learner view, one-tap acknowledge (receipt-not-consent copy), observation quick entry with draft/offline retry + append-only corrections, blocker escalation. Exit: F journey desktop+mobile; no draft/legal sections reachable.
- S14 Progress due engine: pack-driven projection, district timezone/calendar, idempotent scheduler, escalation owner, explainable calculation (P1-13). Exit: Surface B queue populates; unconfigured tenant shows honest state.

**Wave 5 — Consolidate & prove**
- S15 Route consolidation: canonical school workspace absorbs legacy subroutes; 308 redirects preserve state; capability-rendered nav; delete duplicate fetching after telemetry drains (P1-11/12).
- S16 Real-service Playwright: 7 authenticated persona contexts; positive journey (a–g) + negative journey (teacher cannot author/sign/activate/self-assign; role-alone admins cannot edit; reason-less drilldown denied without existence leak; wrong-campus denied; former provider/removed teacher lose access; guardian sees no internal notes; `[]` grants nothing; cross-tenant guesses generic-denied; retries idempotent; cutover 410s) + a11y (keyboard, focus restoration, error summary, announcements, non-color status, zoom/reflow, reduced motion) + audit/outbox assertions (P1-14). Exit: green in CI on fresh seeded env.

## Gap → design traceability
| Gap | Design | Server dependency |
|---|---|---|
| P0-01 | D2 ann.1, E2 ann.6–8; capability nav everywhere | `assertIepAction` (NEW) |
| P0-02 | all consoles | shared `effectivePermissions` (EXT) |
| P0-03 | provider home revoked state | prescription→version join (EXT) |
| P0-04 | B ann.5 campus switcher | durable school resolver (EXT) |
| P0-05 | F1/F2 (ann.1,4) | teacher projection (NEW) |
| P0-06 | D create/import + 410 microcopy | canonical wire client (EXT) |
| P0-07 | D2 ann.2–4 section editors | version-scoped CRUD (NEW) |
| P0-08 | E2 ann.7, F2 ann.5–8, D1 ann.4–5 | responsibilities API (NEW) |
| P0-09 | C ann.10–12 evidence refs | evaluation ref events (EXT) |
| P1-10 | Surface C | orchestration routes (NEW) |
| P1-11 | B ann.6 + redirects | 308s (EXT) |
| P1-12 | D1 ann.1, B ann.8–9 | resolved capabilities (EXT) |
| P1-13 | B ann.7, D1 ann.3, F chips | due engine (NEW) |
| P1-14 | — | Playwright suites (NEW tests) |

## Definition of done (abridged — full list in source audit)
All unit/integration/contract/migration/RLS/Playwright tests green locally + CI; least privilege proven per persona; ownership tests prove one legal-plan writer; fresh seeded env runs both journeys without DB edits; audit/outbox reconstructs actor/authority/revisions/keys with no narrative in telemetry; flags default off until reconciliation passes; rollback disables UI/jobs without deleting canonical records; docs + release evidence updated. Do NOT mark district replacement GA — external gates remain: state/district legal approval, design-partner UAT, WCAG 2.2 AA with AT evidence, staging migration receipts, live SIS/Ed-Fi/SSO/SCIM/e-sign verification, production pilot.
