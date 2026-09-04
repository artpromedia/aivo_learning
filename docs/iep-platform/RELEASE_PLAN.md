# Release plan — district IEP replacement platform

- Audited starting SHA: `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- Branch: `claude/aivo-iep-agent-district-replacement-umt8wz`

## Release philosophy

The platform never claims legal compliance because a screen or schema
exists. Every stage below gates on **reviewed policy packs + conformance
evidence + receipts**, and the final `GO` recommendation for district
replacement requires a controlled pilot (below). Deterministic fallbacks are
release requirements, not degradations: every stage must remain usable with
the model disabled.

## Stages

### Stage 0 — Foundations (this branch)

- `@aivo/iep-contracts` frozen V1 (vocabulary, domain, agent, patches,
  validators, fixtures, JSON schemas, drift gate).
- `@aivo/db` `sped_*` canonical schema + reversible migration.
- `services/iep-svc` scaffold: authz (relationship/purpose scoped), audit,
  outbox/consumers, lifecycle port (ADR 0010 vocabulary), versions, goals +
  measurement plans, observations (idempotent), progress engine, meetings,
  notices/PWN, consents, signatures, team, recommendations + apply saga,
  compliance packs + timeline, agent sessions + tools + deterministic
  fallback, migration framework, read models, exports.
- ai-svc `POST /api/ai/iep-agent/turn` stateless turn.
- `iep.*` events; CI gates (canonical writer, no substring goal mapping, no
  engagement-as-progress, no fixed Medicaid rate, PWN completeness).
- Exit: typecheck + unit/integration tests green; CI gates wired; docs +
  runbooks complete.

### Stage 1 — Internal integration

- Real-infrastructure E2E (Postgres, Redis, NATS/JetStream, object storage,
  live service processes) covering the 30 lifecycle scenarios
  (docs/iep-platform/RELEASE_PLAN.md#e2e-scenarios).
- Web/mobile clients repointed to iep-svc behind `iep_canonical_cutover`
  (default OFF); dual-read comparator running on seeded tenants.
- Agent evaluation corpus v1 executed; scorecards bound to git SHA, image
  digests, model/prompt/tool/contract/pack versions, corpus + evidence
  hashes. Hard-failure classes at zero.
- Exit: E2E green; scorecard hard failures 0; drift comparator clean on
  seeded tenants; release gates report zero unresolved P0–P3.

### Stage 2 — Design-partner district (non-production shadow)

- One district's production-shaped export migrated in dry-run + apply into a
  staging tenant; reconciliation report + signed receipt.
- District-authorized reviewer walks the compliance pack for their state;
  pack reaches `approved` with named human legal review.
- UAT: case managers, SPED lead, providers, parents (test accounts) complete
  the full lifecycle including plain-language review, consent, signatures,
  PWN, progress reports.
- Exit: pack approved; migration receipts signed; UAT sign-off; accessibility
  audit (WCAG 2.2 AA) passed on the released surfaces.

### Stage 3 — Controlled pilot (production, one district)

- Cutover flag ON for the pilot district; legacy write routes 410 for that
  tenant; drift watch continuous.
- Full legal-record lifecycle completed in production at least once end to
  end (referral → evaluation refs → eligibility entered by team → draft →
  review → consent → signatures → activation → services → observations →
  progress reports → recommendation → amendment → PWN → delivery).
- Incident/rollback drills executed once each during the pilot window.
- Exit: pilot district signs acceptance; zero unresolved P0–P2; rollback
  proven against production-shaped data.

### Stage 4 — General availability as district replacement

- Only after Stage 3 exit. Per-district onboarding = state pack review +
  migration receipts + UAT, every time. `GO` is per-district, not global.

## Cutover & rollback (per tenant)

- Cutover: `iep_canonical_cutover` flag flips reads+writes to iep-svc and
  410s legacy writes atomically per tenant. Preconditions: migration receipt
  signed, conflicts zero, dual-read clean windows ≥ 3, pack approved.
- Rollback: flag off; canonical plane restored from the pre-apply anchor if
  data rollback is required; legacy stores were never mutated (read-only
  sources), so legacy service resumes immediately; rollback receipt recorded.
- Runbooks: `docs/iep-platform/runbooks/` (migration, state-pack rollout,
  incident response, legal-rule change, model failure, source-document
  recovery, Ed-Fi upgrade, rollback).

## E2E scenarios (Phase 12 §Real-infrastructure)

The 30 scenarios from the program charter, unabridged: district sync;
referral → IDEA event; parent notice; consent recording; evaluation
evidence; team-entered eligibility; evidence readiness; immutable snapshot;
agent evidence-cited draft; team review + change requests; parent
plain-language review; version-bound consent + signatures; gate-complete
activation; teacher/provider implementation responsibilities; service
logging; exact goal-observation linkage; progress report generation +
review; agent review recommendation after lack of expected progress; team
approve/modify/defer/reject; amendment → new immutable version; PWN
completion + issuance; parent copy delivery; dashboard updates; Ed-Fi/export
parity with canonical record; transfer/migration history preservation;
cross-tenant denial; unassigned-provider denial; model-failure safe
fallback; dead-letter replay recovery; release rollback without corruption.

### Design-handoff journey lane (2026-09, `e2e/iep-canonical`)

Standalone Playwright lane against a real scratch Postgres and a spawned
iep-svc (no mocks, SQL seeding for identity only, JWTs minted per persona).
Covers, with positive AND negative journeys: SPED lead bootstraps the first
case manager (S1) · classroom teacher denied every legal write with the
stable code (S1 negatives) · draft → sections → activation gate blocked on
unassigned responsibilities → assign → activate → receipt (S2/S10/S12) ·
teacher projection shows the active version only, acknowledgment yields a
receipt (S7/S12) · provider outside the prescription window denied (S3) ·
same-tenant wrong-campus queue read denied, aggregates included (S4) ·
legacy writer 410 under the cutover flag (S8) · BFF empty-bag token grants
nothing (S2). Run: `pnpm --filter e2e-iep-canonical test` with
`AIVO_TEST_DATABASE_URL` set (see `e2e/iep-canonical/README`).

## Blocking CI (wired at Stage 0–1)

one canonical writer · no legacy IEP writes · schema parity · migration
reversibility · tenant/school isolation · relationship scoping · durable
progress events · no substring goal mapping · no engagement-as-progress ·
PWN completeness · meeting-role validation · timeline calculation ·
state-pack versioning · signature binding · document integrity · Ed-Fi
mapping · no IEP training-data leak · no fixed Medicaid rate · OpenAPI
coverage · mobile/web parity · accessibility.

## Standing risks & dependencies

- State compliance packs require district/state-authorized legal review —
  external dependency; the shipped federal baseline stays `draft` until a
  named human approves it.
- Ed-Fi SEDM is early access upstream; adapter is feature-gated and pinned.
- Vendor migration adapters require verified specs or customer fixtures.
- Design-handoff remaining external gates (2026-09): (a) the eligibility
  decision record contract between assessment-svc and iep-svc (blocks
  Surface C / slice S13); (b) a district-approved compliance pack with a
  reporting cadence (blocks the progress due-date engine, slice S11 — the
  queue keeps its honest "needs configuration" state until then); (c) real-
  infrastructure CI wiring for the `e2e/iep-canonical` lane; (d) tenant
  flag flips (`iep_canonical_cutover`) stay OFF by default and district
  replacement is never marked GA by this program.
- Medicaid billing is a separate optional subsystem; no claim values without
  jurisdiction fee schedules; no Medicaid-compliance claim without
  jurisdiction-specific review.
