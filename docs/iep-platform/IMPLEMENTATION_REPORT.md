# Implementation report — AIVO IEP Agent & district IEP replacement platform

- **Audited starting SHA:** `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- **Branch:** `claude/aivo-iep-agent-district-replacement-umt8wz`
- **Final recommendation:** **HOLD** for district-replacement use;
  **CONDITIONAL GO** for internal integration (Stage 1 of RELEASE_PLAN.md).
  Rationale in §12.

## 1. Current-state matrix

`CURRENT_STATE_AUDIT.md` — verified store-by-store: three parallel IEP
systems (web Living IEP, headless assessment-svc/`@aivo/db` stack, brain-svc
jsonb mirror) plus the identity-svc compliance mirror and family-svc
composite reads. ADR claims checked against code; two documented claims are
false in code (brain-svc CronJob; "no new writers" on `iep_records`).

## 2. Canonical ownership map

`CANONICAL_OWNERSHIP.md` — one data plane (`@aivo/db` `sped_*`), one writer
(`services/iep-svc`), narrow roles for every other service, the agent split
(iep-svc sessions/tools/validation; ai-svc stateless turns), write-path law
wired to CI.

## 3. Migrations (schema)

`packages/db/drizzle/0217_canonical_sped_iep.sql` — 44 `sped_*` tables, 104
indexes/uniques, journaled with reviewed down migration. Verified on real
Postgres 16: migrate → schema-parity test → down (clean drop) → re-migrate →
parity again. Every row carries the tenant→district→school→learner scope
chain, audit fields, lineage, classification, retention, and migration
provenance. RLS follows the repo's opt-in rollout precedent (flagged
follow-up).

## 4. Legacy-store disposition

`DATA_MIGRATION_PLAN.md` — 10 legacy stores inventoried with dispositions;
no-data-loss invariants (signed artifacts as opaque blobs, legacy blended
percentages quarantined as low-quality legacy observations, unsigned imports
land historical); dry-run/conflict-queue/receipt/rollback pipeline;
dual-read comparator; per-tenant `iep_canonical_cutover` flag flips clients
and turns legacy write routes into typed `410`s atomically — **wired on
this branch**: 23 web-BFF write entry points, family-svc contribute, and
identity-svc's district IEP write are all guarded (flag default OFF,
resolved through the tenant flag machinery with an identity-svc internal
read; flag-on proven side-effect-free by tests). The migration-run
framework (runs, conflict queue, apply gate with district-admin signature,
receipts, rollback) is live in iep-svc; per-vendor source transforms
remain blocked on verified vendor specs/fixtures.

## 5. New services & packages

| Artifact | State |
| --- | --- |
| `@aivo/iep-contracts` | Complete. Frozen V1: 38 domain entities, 10 agent contracts, closed vocabularies, 23-kind typed patch union (placement/eligibility structurally absent), 5 issue-list validators, 42 golden fixtures, 14 JSON Schemas + drift gate. 120 tests green. |
| `@aivo/db` `sped_*` | Complete (§3). |
| `services/iep-svc` | Complete through wave 3: domain core, wave-1 core routes, wave-2 process/agent/read-model/migration routes, wave-3 integration follow-ups (lifecycle-transitions table, rights transfer, notice-bound minor chains, literal unlinked observations + human assignment, federal-pack seeding + runtime legal-approval gate, saga re-trigger on late chain completion, cross-service evidence reads for the agent tools, JSON/CSV/transfer/parent exports). 199/199 tests. |
| `ai-svc` iep-agent turn | `POST /api/ai/iep-agent/turn` with pydantic contract twins + parity tests against the generated JSON Schemas, injection-fenced evidence, repair-retry, no content persistence. Full suite 863 passed. |
| `integration-svc` Ed-Fi | Export-only Ed-Fi SEDM 6.1 early-access adapter: feature-gated (`edfiSedm61`, default off), pinned `edfi-sedm/6.1/adapter@1.0.0`, canonical-API reads only (CI-verified), passthrough envelope + mapping report for unmapped fields, read-back divergences as findings; IDEA-event and service-delivery export sources honestly report NOT_AVAILABLE_SOURCE until iep-svc exposes those read routes. |
| Evidence producers | `ASSESSMENT_CANONICAL_COMPLETED` / `MASTERY_UPDATED` payloads carry additive optional `goalLinks` (explicit goal id / skill refs) populated by assessment-svc and learning-svc when skill identity exists — never derived from names. |
| Cutover wiring | `iep_canonical_cutover` flag (packages/feature-flags) + typed 410s on every legacy IEP write surface. |
| `packages/events` | 30 `iep.*` outbox event names + envelope conventions. |

## 6. API & event changes

- New: iep-svc route families (wave 1: plans/lifecycle/versions/activation
  gate, goals/measurement plans, idempotent observations with correction
  lineage, progress snapshots/reports) — OpenAPI via the repo's
  schema-constant convention.
- New: `POST /api/ai/iep-agent/turn` (internal, token-authenticated).
- New events: `iep.*` family (plan/lifecycle/version/evidence/observation/
  progress/report/recommendation/amendment/meeting/notice/pwn/consent/
  signature/service/implementation/task/timeline/pack/migration/agent).
- Retirements at cutover (wired, flag default OFF): legacy IEP write
  routes across the apps/web BFF (23 entry points), family-svc contribute,
  and identity-svc `POST /api/district/iep` return typed `410`s naming
  their canonical replacements when `iep_canonical_cutover` is ON;
  brain-svc sync-write retirement follows at cutover.

## 7. IEP Agent architecture

`iep-svc` owns sessions, permissions, the closed 30-tool registry (typed,
receipted, executed under the requesting user's authority), citation
validation, action validation, storage (reason codes + receipts + policy
verdicts; **no scratchpad column exists**). `ai-svc` executes one stateless
model turn over purpose-scoped extracts fenced as untrusted data. Fifteen
modes, sixteen closed actions, ten refusal codes; every response binds
tenant/district/school/learner/audience/plan/base+active version/evidence
snapshot/Brain revision/curriculum/pack/prompt/model/deployment/hosting/
contracts/correlation. Deterministic fallback keeps read modes working
model-free and refuses drafting honestly. Evaluation corpus v1 (22
scenarios) drives the real orchestrator in CI.

## 8. Progress-engine design

Measurement plans are team-approved, versioned, metric-typed (15 metric
types, native units); observations link by exact plan id + version with
channel separation, support detail, access barriers, numerator/denominator,
idempotent source-event keys, and correction lineage; computation runs the
plan's decision rule (closed registry: consecutive_vs_aimline,
trend_vs_aimline, mastery_criterion, gas_scale) with precedence
plan-invalid → access-barrier → insufficient-data → maintenance → rule.
Universal 50/80 bands, substring matching, and mastery blending are pinned
as a CI-enforced legacy burn-down list that must never grow.

## 9. Compliance packs

Architecture in `COMPLIANCE_PACK_ARCHITECTURE.md`; shipped
`US/federal_baseline@1.0.0` as versioned data covering the Phase 5 federal
baseline areas + timeline rules + PWN requirements — **state `draft`**, and
the legal-review gate requires a typed human name (AI/service actors
rejected). **No state pack is implemented or approved yet** (external
dependency). Typed PWN builder blocks on empty required facts and requires
reviewer countersign; deterministic narrative derives only from typed
fields.

## 10. Roles, permissions, interoperability

- Role/permission mapping reuses `packages/security` (`SPED_LEAD`,
  `IepRead/IepWrite`, learner-permission catalogue) and the canonical
  `resolveLearnerAccess` resolver with audited support reasons; the handoff
  role matrix (`design_handoff_iep_agent/02`) maps onto existing roles —
  no new role vocabulary was invented.
- Interoperability plan (`INTEROPERABILITY_PLAN.md`): roster ≠ IEP sync;
  Ed-Fi SEDM 6.1 as a pinned, feature-gated, early-access adapter —
  **not yet implemented**; import/migration framework tables + receipts in
  schema, executor endpoints wave 2; exports specified (canonical JSON,
  state form, tagged PDF, CSV, transfer packet, parent package) —
  **not yet implemented**.

## 11. Web/mobile

Existing Living IEP UI is preserved (it remains the working product
pre-cutover, minus the fabricated Medicaid dollar KPI, now honest
minutes). Mobile consumes the web data layer verbatim via the `@/` alias
choke point, so client cutover is a single-layer repoint behind the tenant
flag. **Built on this branch (flag-gated)**: the IEP Agent workspace
(three-panel per the handoff spec: provenance pills, citation drawer,
refusal rendering with deciding body, deterministic-fallback and
stale-base banners, tool receipts), the canonical learner IEP overview
(mandatory version-banner chrome, worded progress, insufficient-data
panel), and the parent experience (plain-language projection, equal-weight
consent center, inline parent-mode agent) — 46 screen tests, full web
suite green. **Also built (flag-gated)**: goal builder + measurement-plan authoring
(client-mirrored validation, AI-suggested vs team-accepted), goal
progress (table-first, discrete SVG points, no interpolation, excluded
hatched with reasons, insufficient-data refuses trend), recommendation
review (typed-patch diffs with exact from-values, full outstanding
chain, stale-base rebase guidance), meeting center (role readiness,
excusal state machine, human-only decisions), PWN builder (per-field
blocking issues, deterministic narrative, countersign + issuance gate),
district SPED command center (identifier-free aggregates, null-renders-
reason, fail-closed drilldown), school SPED workspace (queue grid +
all-clear), case-manager center (next actions, no composite score), and
mobile canonical parity (living view, parent review + consent, parent
agent, honest offline). **Remaining screens: evidence map (read model
exists; screen not built), provider workspace, student transition,
compliance-pack admin UI, integration/migration center UI.**

## 12. Recommendation & rationale

**HOLD for district replacement.** The program's own definition of done
requires: at least one district-approved compliance pack, a
production-shaped migration with signed receipts, UAT, and a complete
legal-record lifecycle in a controlled pilot — none of which can be
satisfied inside a repository. Additionally, wave-2 service routes, Ed-Fi
adapter, exports, client screens, and real-infrastructure E2E for the 30
scenarios remain open engineering work.

**CONDITIONAL GO for Stage 1 (internal integration)** on this branch's
foundations: the canonical schema, frozen contracts, governed agent
pipeline, measurement-grade progress engine, compliance/timeline/PWN
engines, migration/rollback machinery design, CI gates, and evaluation
corpus are implemented and tested at the domain level, with the service
scaffold landing (final test log below).

## 13. Unresolved external dependencies

1. State/district-authorized legal review for every compliance pack
   (federal baseline ships `draft`).
2. Vendor migration specs or customer export fixtures per source system.
3. District Ed-Fi environment access for SEDM contract tests.
4. Medicaid payer/fee-schedule configuration per jurisdiction (billing
   subsystem stays disabled without it; the platform runs fully without
   billing).
5. District e-sign policy decisions (step-up auth level, external e-sign
   integration).
6. RLS rollout decision for `sped_*` tables (repo precedent is opt-in).

## 14. Verification log (final, this branch)

- `@aivo/iep-contracts`: typecheck clean · 120/120 tests · JSON-schema
  drift gate in sync (citation gate covers AI-authored material segments).
- `@aivo/db`: build clean · migration 0217 apply/down/re-apply round-trip
  on real Postgres 16 · schema-migration parity test passed twice.
- `services/iep-svc`: build clean · 175/175 tests (domain core, lifecycle,
  compliance evaluate, authz, the 22-scenario agent evaluation corpus,
  and 49 wave-2 route/domain tests) · 78 operationIds across 12 route
  modules — wave 2 adds meetings/excusals/participation with role
  readiness, typed PWN issuance (deterministic narrative + countersign +
  409-on-incomplete), guardian-only consents, version-hash-bound
  signatures with invalidation, recommendations with server-computed
  required chains and the 8-step compensating apply saga (typed patch
  applier for all 22 patch kinds), agent session routes wiring the
  governed orchestrator to ai-svc, role-scoped read models (caseload,
  teacher implementation projection, provider services, family overview,
  district aggregates with small-cohort suppression), and the
  migration-run framework (runs/conflicts/receipts, apply gate,
  rollback; migration 0218 + reviewed down file) · registered in
  ci/components.json.
- `services/ai-svc`: 863 passed / 9 pre-existing skips (full suite) ·
  ruff and mypy clean · contract parity tests pin the pydantic twins to
  the generated JSON Schemas.
- `pnpm iep:canonical`: 0 P0 · 8 pinned legacy burn-down findings.
- `node scripts/run-all-audits.mjs`: 43/43 release gates passed.
- **Real-infrastructure E2E** (`pnpm e2e:iep-canonical`): **23/23
  scenarios pass** against a scratch PostgreSQL 16 cluster and iep-svc as
  a spawned OS process (~17s): full lifecycle (plan → sections → goals →
  measurement plans → team → meeting readiness → guardian consent →
  guardian + staff signatures bound to the content hash → activation gate
  fail-then-pass → services + provider-cancelled make-up → idempotent
  observations → decision-rule progress → progress report release →
  typed-patch recommendation → apply saga → immutable amendment → PWN
  blocked-then-countersigned-then-issued → exports match canonical rows),
  plus cross-tenant denial, unassigned-provider denial, agent
  deterministic fallback with ai-svc down, dead-letter replay, and the
  migration down/up round-trip.
- **Defects found by the E2E suite and fixed on this branch**: D1 — the
  outbox correlation-id uuid typing rolled back every event-publishing
  transaction on real Postgres (migration 0220); guardian signature authz
  ordering (guardians were structurally unable to sign); missing wave-1
  write routes for team memberships, present levels, placements,
  assessment participation, special factors, draft service prescriptions,
  and service deliveries — all added with draft-only 409 discipline and
  content-hash re-stamping (the hash-integrity activation check was
  correct and was never weakened).
- IEP Agent scorecard: 22/22 scenarios, 0 hard failures, bound to git
  SHA + corpus hash + contracts/prompt/pack versions.
- Post-merge CI hardening: the canonical E2E suite runs only under its
  real-infrastructure harness (named blocking step in e2e.yml; excluded
  from the generic api project); oversight screens render resolved
  learner names (district aggregates proven name-free); all canonical
  web+mobile copy localized (~205 keys, 10 locales, zero i18n backlog);
  mobile canonical colors expressed as design tokens. Two CI failures
  were diagnosed as runner flakes with evidence (a mid-run runner
  shutdown; a fonts.gstatic.com fetch failure inside next/font), not
  code defects.
- Continuation round: IDEA-event routes + timeline read model; evidence-
  readiness/school-queue/caseload-action/recommendation-pipeline read
  models (honest nulls with reasons); overlay resolver with tighten-only
  enforcement + the unmistakably fictional US-ZZ example pack proving the
  conformance machinery; RLS enabled on 47 sped_* tables (house
  precedent: enforced under app_runtime, owner connections bypass — 
  verified against real Postgres); OpenAPI snapshot + generated client
  with a bidirectional drift gate (which caught a real duplicate-
  operationId bug); Ed-Fi adapter now sources all five SEDM surfaces from
  real canonical routes; the E2E suite performs zero SQL-seeded domain
  writes (23/23, ~17s); iep-svc 204 unit + 16 DB-gated tests (220/220
  with real Postgres); web suite 2,096 tests across 255 files; mobile
  561 pure + 96 component tests with all mobile parity gates green.

### Known follow-ups flagged during integration

1. `sped_lifecycle_transitions` table (transitions currently journal to
   the hash-chained audit ledger + outbox only).
2. Nullable observation FKs if literal unlinked-observation rows are
   wanted (today unlinked evidence creates a task, no row).
3. Seed `FEDERAL_BASELINE_PACK` into `sped_compliance_packs` so the
   activation gate can persist `sped_compliance_results` (it currently
   returns the live check report without persistence).
4. Canonical district UUID entity (plans stamp `districtId = tenantId`,
   matching the resolver's existing tenant-as-district equivalence).
5. Producers (assessment/mastery events) should add explicit goal/skill
   link fields; until then their events legitimately land as
   unlinked-evidence tasks.
6. docker-compose.e2e.yml wiring for iep-svc (curated stack needs
   migration-job/health/JWT wiring).
7. RLS rollout migration for `sped_*` (current authz uses explicit
   tenant-scoped WHERE clauses, matching 0212–0216 precedent).
8. Rights-transfer field on `sped_iep_plans` to unlock eligible-student
   consent authority (consents are guardian-only until then).
9. `linked_recommendation_id` on `sped_notices` so the minor-chain
   parent-notification step binds to a real notice rather than being
   satisfied on staff approval.
10. Event-driven saga re-trigger when a chain completes after decision
    time (today: inline at decision + manual resume endpoint).
11. Cross-service evidence reads for the agent tools that currently
    return honest empty receipts (brain profile, assessments, classroom
    evidence, team observations, parent input).
12. Per-vendor migration source adapters (framework machinery is in;
    transforms land per verified vendor spec/fixture).

## 15. Design-handoff implementation (2026-09) — verification addendum

Scope: `design_handoff_iep_journey/IMPLEMENTATION_PLAN.md` waves 1–5,
closing the red-team gaps P0-01…P1-14 (GAP_LEDGER §Red-team ledger).
Additive/reversible migration `0260_iep_journey_responsibilities`
(`packages/db/drizzle/0260_*.sql` + `down/0260_*.down.sql`): effective-dating
on `sped_team_memberships`, lifecycle columns on responsibilities, new
`sped_implementation_blockers`. Tenant flags default OFF; no dual writes; no
demo data; API payloads preserved (fields added, none removed).

Commits (this branch, in order): `92cde447` wave 1 security (S1–S5) ·
`ecc693e4` responsibilities loop + teacher projection (S12, S7) ·
`cfdce4c7` BFF permission semantics + real-infra E2E (S2, S16) ·
`2403fa17` web surfaces B/E/F, assessment-svc 410 gate, 308 redirects,
legacy-writer allowlist (S6, S8, S13–S15) · `7a5c7c38` docs · CI
reconciliation (this commit): S17 countersign realism + PWN countersign
route test, native `TeacherImplementation` twin for mobile parity, legacy
SPED URLs as permanent-redirect pages, durable cutover read in
assessment-svc, regenerated journey inventory.

Verification (real Postgres 16 scratch cluster for every iep-svc route
test):

- `services/iep-svc`: 29 files / 318 tests green (`pnpm exec vitest run`
  with `AIVO_TEST_DATABASE_URL`), incl. the persona×action policy table
  (`lib/iep-actions.test.ts`), provider window (`authz.test.ts`,
  `service-deliveries.test.ts`), case-manager bootstrap
  (`case-manager.test.ts`), implementation loop
  (`implementation-loop.test.ts`), wrong-campus queue denial.
- `apps/web`: `tsc --noEmit` clean · eslint clean on every changed file ·
  42 files / 311 tests green across `components/iep-canonical`,
  `components/staff-iep`, `lib/admin`, `server/core`, `app/teacher` ·
  `lint:admin-no-mock`, `lint:api-no-fabricated-success` green ·
  `node scripts/i18n-audit.mjs` PASS (0 missing / 0 empty / 0 EN-identical
  across 9 locales) · `pnpm i18n:check` 0 issues.
- `services/assessment-svc`: `tsc` clean · `iep-legacy-write-gate.test.ts`
  3/3.
- `node scripts/check-iep-canonical-plane.mjs`: 0 P0 (rule H active; 8
  pinned legacy burn-down findings unchanged).
- `e2e/iep-canonical`: `tsc` + typecheck guards clean; scenarios listed in
  RELEASE_PLAN §Design-handoff journey lane.
- Pre-existing, unrelated to this program: `lint:home-no-zero-default`
  fails on `apps/web/src/components/learner/LearnerHomeV2.tsx:80` on the
  base branch (commit `ca50a24d`); untouched here.

Not delivered (external gates, see RELEASE_PLAN §Standing risks): Surface C
referral → eligibility orchestration (P1-10, S13), the progress due-date
engine (P1-13, S11), placement/transition editors on the canonical authoring
page (P0-07 remainder, S9).

