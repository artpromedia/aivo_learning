# Canonical ownership map — one IEP data plane, one writer

- Audited starting SHA: `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- Supersedes the split-ownership reconciliation of ADR 0010 §1 (which kept
  the web BFF as the canonical IEP persistence) by moving the canonical
  plane into `services/iep-svc`. ADR 0010's governance mechanics (lifecycle
  vocabulary, gates, idempotency discipline, typed patches, sagas) are
  PRESERVED — they move, they are not rebuilt.

## The rule

**There is one authoritative IEP data plane (`@aivo/db` `sped_*` tables) and
one canonical writer (`services/iep-svc`).** After cutover, no other service
holds or writes IEP truth. Anything else that looks IEP-shaped is a
projection, an evidence source, or a frozen legacy store awaiting
retirement.

## Service ownership

| Owner | Owns (authoritative) | Explicitly does NOT own |
| --- | --- | --- |
| **iep-svc** | IDEA event timeline; referrals; evaluation-workflow references; human-entered eligibility decisions; IEP plans; immutable versions; active version; PLAAFP; strengths/needs; goals + objectives; measurement plans; accommodations; modifications; supplementary aids; assistive technology; program modifications & personnel supports; service prescriptions; service delivery; assessment participation; alternate-assessment rationale; placement/LRE statements; transition plans; age-of-majority notices; behavior supports; ESY; transportation; meetings/participants/attendance/excusals; parent-participation attempts; notices; PWN; consents; signatures; progress reports; recommendations; decisions; amendments; compliance checks; tasks; record-delivery receipts; audit + version lineage; agent sessions/turns | assessments themselves; mastery state; family relationships; people/orgs; external sync; message delivery; model inference |
| assessment-svc | assessments + evaluation **evidence** | the IEP (its `/api/iep/drafts*` and `/api/iep/amendments*` writers 410 under the cutover flag) |
| brain-svc | governed learner state; may SUBMIT evidence/typed recommendations via iep-svc APIs | editing the IEP; progress sync writes |
| mastery-svc | mastery state + observations | goal progress (submits observations through explicit goal-skill links) |
| family-svc | family relationships + invitations | IEP truth (reads canonical APIs) |
| identity-svc | people, organizations, enrollment, affiliation | IEP compliance mirrors (`iep_records` frozen → retired) |
| integration-svc | external synchronization (roster, Ed-Fi, vendor imports **into iep-svc APIs**) | direct `sped_*` writes |
| comms-svc | communication delivery | notice content/truth |
| ai-svc | stateless model turns (`POST /api/ai/iep-agent/turn`), generation | IEP persistence, sessions, tools, credentials |
| apps/web, apps/mobile | clients + BFF projections | system-of-record ownership |

## The IEP Agent split

- `iep-svc` owns: agent **session**, permissions, closed tool vocabulary
  (execution under the requesting user's authority), state, citations,
  action validation, storage of turn records (reason codes + tool receipts +
  policy verdicts — no scratchpads).
- `ai-svc` owns: the stateless model turn only. It receives purpose-scoped
  extracts (`ModelTurnRequest`), returns a structured proposal
  (`ModelTurnResult`), holds no session state, and never touches storage.
- No client calls ai-svc directly; no model receives database credentials.

## iep-svc module map

```
services/iep-svc/src/
  index.ts                 Fastify boot, route registration, worker start
  lib/authz.ts             tenant/district/durable-school/relationship/provider-window scope
  lib/iep-actions.ts       versioned action enum + policy matrix, assertIepAction
  lib/implementation.ts    responsibility subjects, coverage rule, receipt statements
  lib/audit.ts             audit event append (@aivo/audit-client)
  lib/outbox.ts            transactional outbox writer + publisher worker
  lib/consumers.ts         durable consumers (sped_event_consumers dedupe)
  routes/plans.ts          plan head, lifecycle transitions, versions
  routes/sections.ts       PLAAFP, supports, services, placement, transition…
  routes/goals.ts          goals, objectives, measurement plans
  routes/observations.ts   observation ingestion (idempotent), corrections
  routes/progress.ts       snapshots, computation, progress reports
  routes/meetings.ts       meetings, participants, excusals, attempts
  routes/notices.ts        notices, typed PWN builder, delivery receipts
  routes/consents.ts       consent requests/decisions/revocations
  routes/signatures.ts     version-hash-bound signatures, invalidation
  routes/team.ts           team membership (case_manager only via case-manager.ts)
  routes/case-manager.ts   team.bootstrap_case_manager (school-scoped, effective-dated)
  routes/responsibilities.ts assign / acknowledge / reassign / supersede / blockers
  routes/teacher-projection.ts classroom-teacher implementation projection
  routes/recommendations.ts typed-patch proposals, decisions, apply saga
  routes/compliance.ts     packs, evaluation, findings, legal-review gate
  routes/timeline.ts       IDEA events, deadlines
  routes/agent.ts          agent sessions/turns (the ONLY model-facing path)
  routes/read-models.ts    district/school/case-manager/teacher/provider/
                           parent/student projections
  routes/migration.ts      runs, conflicts, receipts, dry-run/apply
  routes/exports.ts        JSON/state-form/PDF/CSV/transfer/parent packages
  domain/lifecycle.ts      LEGAL_TRANSITIONS (ADR 0010 vocabulary, ported)
  domain/versions.ts       immutable hash-addressed versions
  domain/progress/*.ts     measurement-grade engine (per-metric decision rules)
  domain/compliance/*.ts   pack resolver, timeline engine, PWN validation
  domain/agent/*.ts        session orchestration, tools, citation validation,
                           deterministic fallback, ai-svc client
  domain/apply-saga.ts     journaled compensating amendment apply
  workers/*.ts             outbox publisher, consumers, expiry sweeps
```

## Write-path law (CI-gated)

1. Only iep-svc constructs writes to `sped_*` tables
   (`scripts/check-iep-canonical-plane.mjs`, run as `pnpm iep:canonical`).
2. Legacy IEP write routes flip to typed `410` (naming the canonical
   replacement) under the per-tenant cutover flag — apps/web
   (`assertLegacyIepWritesAllowed`) AND assessment-svc
   (`registerLegacyIepWriteGate`, code `IEP_LEGACY_WRITER_RETIRED`); after
   the migration window they are removed. Every remaining legacy writer is
   pinned in `scripts/iep-legacy-writers.allowlist.json` (rule H of
   `check-iep-canonical-plane.mjs`); the list may only shrink.
3. Evidence producers (assessment/brain/mastery/family, tutors) submit via
   iep-svc ingestion APIs or the event spine with explicit goal-skill links;
   iep-svc's durable consumers are the only writers of observations.
4. The agent writes drafts, tasks, and recommendations only — verified by
   permission tests, not convention.

## Read models

Role-scoped projections are computed in iep-svc (`routes/read-models.ts`)
and served to BFFs; the web/mobile apps do not recompose child-level truth
from multiple services. District aggregates are identifier-free with cohort
suppression; drilldown is permission-gated and audited before render.
