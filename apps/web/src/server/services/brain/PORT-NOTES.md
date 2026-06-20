# PORT-NOTES — AIVO Brain console (S3) + IEP Lifecycle wiring (S2)

## S3 — AIVO Brain console
Builds `design_handoff_aivo_lms/designs/AivoBrain.dc.html` (Master Brain · Clone fleet · Improvement
pipeline) on real data. Admin-gated (`brain:read` / `brain:manage`).

- **Master**: stats from `TUTORS` (14 domains) + `brain_states` (active clones, this-week) +
  `standards` (skills mapped). The domain map shows per-tutor clone usage (real, tenant-scoped).
- **Fleet**: `brain_states` ⨝ `learners` ⨝ `tenants` → name / tenant / functioning-level / mastery%
  (computed from `mastery_levels`) / pending-rec count. Tenant-scoped.
- **Improvement pipeline**: new `brain_improvements` table (migration `0004`). The loop **NEVER
  auto-applies** — `decideImprovement` does approve / **amend** (stores the human-edited value) /
  deny. On approve|amend it applies to the clone: **version bump + append-only snapshot
  (`brain_state_snapshots`) + a unified `decision_traces` row** (the same trace the StandardsProgress
  tab reads), then audits + emits `decision.traced`. Deny applies nothing.

This is the platform-admin oversight view of the same approve/amend/deny gate the ParentApp
recommendations inbox uses — kept human-in-the-loop, never auto-applied, per the design's banner.

### Enrichment deferred (additive, from the audit)
The pipeline is ready to be fed by the legacy ML services rather than seed data:
`aivo-platform/services/{ml-recommendation-svc (bias/causal), rl-tutoring-svc}` — port behind the
`ai-svc`/`brain-svc` gateway (current model IDs only) so proposals carry fairness/causal evidence and
RL action suggestions. The console + decide gate are unchanged when that lands.

## S2 — IEP Lifecycle
`IEPLifecycle.dc.html` was already fully built and wired (`components/iep/LivingIEP.tsx` →
`getLivingIep` / `agreeProposal` / `listGoalBank` / `requestSignature` / `generatePwn` / `exportIep`,
covered by `__tests__/iep.test.ts` + `route.test.ts`). The gap closed here is the **entry point into
S1**: the teacher caseload (`/teacher/iep`) now links learners without an IEP to
`/learners/[id]/iep/ingestion`, so the import → review → draft → lifecycle loop is reachable in-product.

## Verification
`tsc` clean · `next lint` clean · full web suite **140 green** (8 new in `brain-admin.test.ts`:
master stats, fleet tenant-scope, pipeline stage counts, never-auto-applies, approve applies+bumps+
traces+audits, amend stores edited value, deny no-op, cross-tenant denial).

## Follow-ups
- Wire the ParentApp recommendations inbox to the same `decideBrainImprovement` loop (shared gate).
- Replace seeded `brain_improvements` with the brain engine's real proposals (subscribe to
  `brain.mastery.updated` / `probe.recorded`, mirroring the IEP dynamic-update engine).
- Regenerate drizzle snapshots (`meta/0003,0004_snapshot.json`) when `drizzle-kit` is available —
  runtime migration is unaffected (`_journal.json` + SQL drive it).
