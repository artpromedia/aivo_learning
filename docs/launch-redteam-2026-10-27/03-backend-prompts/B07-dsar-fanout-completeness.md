# [B07] DSAR erasure and export: cover every service, unblock deletion for active learners

## Gaps closed
- G-008 DSAR fan-out omits comms, engagement, research, reports; reports success (P0)
- G-028 (code half) Erasure cannot complete for active learners: 244 tables `review_required`; probe exceeds timeout (P1)
- G-066 integration-svc governance erase misses declared classes (P2)

## Prerequisites
None. Coordinate with B02 (engagement) and B04 (comms) if run in parallel: touch only the new governance route files in those services.

## Context
data-governance-svc orchestrates GDPR/CCPA/COPPA erasure and export. `services/data-governance-svc/src/orchestrator/subscribers.ts:55-122` (`GOVERNANCE_OWNERS`) lists nine owner services; each implements `POST /__governance/erase` and `/__governance/export` returning signed receipts, and boot fails if an owner URL is missing. Four services that hold learner or guardian data are absent: comms-svc (messages, threads, in-app notifications, preferences, device tokens, `email_outbox` rows, contact submissions), engagement-svc (`selCheckins`, XP, streaks, badges, currency, quest state), research-svc (measurement participants, observations, export artifacts), reports-svc (runs and artifacts with `requestedBy`). `orchestrator/erasure.ts:184-196` then reports `allConfirmed`. The data catalog (`src/services/catalog-store.ts:28-136`) has no classes for them either.
Separately, the learner lifecycle inventory `packages/db/src/learner-lifecycle-inventory.ts` marks 244 of 524 learner-keyed tables `review_required`; learning-svc's guard (`services/learning-svc/src/services/learner-lifecycle-coverage.ts:38-50`) throws if any of them holds a row, and probes ~240 tables in one UNION under a 5 s statement timeout. Net effect: deletion for any learner who has used the product fails closed (correct, but the journey is broken).
integration-svc's erase handler (`services/integration-svc/src/routes/governance.ts:54-116`) touches only family settings and AAC tables while the manifest says it owns `sis_roster_links`, `scim_records`.

## Files to read first
1. `services/data-governance-svc/src/orchestrator/subscribers.ts`, `erasure.ts`, `export.ts`, `receipt.ts`
2. `packages/enterprise-core/src/governance-subscriber.ts` (subscriber helper)
3. One complete owner implementation: `services/billing-svc/src/routes/governance.ts`
4. `services/comms-svc/src/db` schema references (`grep -rn pgTable packages/db/src/schema/comms*.ts`)
5. `services/engagement-svc/src/db`, `services/research-svc/src`, `services/reports-svc/src`
6. `packages/db/src/learner-lifecycle-inventory.ts`
7. `services/learning-svc/src/services/learner-lifecycle-coverage.ts`
8. `services/integration-svc/src/routes/governance.ts`, `src/instructional/ingest.ts:544-583`

## Required changes
1. Implement the `__governance/erase` and `__governance/export` pair in comms-svc, engagement-svc, research-svc and reports-svc with `registerGovernanceSubscriber`. Erase semantics: delete guardian and learner rows where the subject is the data subject; for message threads with other participants, redact the subject's message bodies and name to `[deleted]` rather than deleting other people's messages; purge `email_outbox` rows addressed to the subject. Return receipts with per-class row counts.
2. Add the four services to `GOVERNANCE_OWNERS` with their data classes, and add the classes to the catalog so retention policies can reference them.
3. integration-svc: extend erase/export to `externalLearnerAssignments`, classroom-sync learner matches, and SIS external-id links; receipt counts reconcile against declared classes.
4. Lifecycle inventory: classify, with an owner and erase action, every `review_required` table that the core learner journeys write to. Determine that set empirically: run the golden journey against a scratch DB, then list `review_required` tables with rows for the journey's learner. Classify those first. Leave the rest `review_required` and list them in your report.
5. Coverage probe: split the UNION into batches of 25 tables per statement, each with its own timeout, so the guard returns a definite answer. Add learner_id indexes only via B14's index migration, not here.
6. Erasure orchestrator: if any owner returns a partial receipt or a probe returns `review_required`, the DSAR status becomes `blocked_review` with the table list visible to platform admins, never `allConfirmed`.

API contract changes: four new internal subscriber pairs (internal token only, not in the B01 allowlist). DSAR status enum gains `blocked_review` (check `apps/platform-admin` privacy-requests console renders unknown statuses; if not, report it as a frontend follow-up).

## Constraints
- Do not change receipt signing or verification.
- Do not delete audit rows; audit-svc anonymizes (existing behavior).
- Migrations (if any) additive and reversible with reviewed down files.
- No new dependencies.

## Tests to write
- Per new owner: `tests/governance-erase.test.ts` in comms-svc, engagement-svc, research-svc, reports-svc: seeded subject rows erased; other participants' messages intact but subject's bodies redacted; receipt counts match; export returns the subject's rows.
- `services/data-governance-svc/test/dsar-fanout-manifest.test.ts`: manifest contains all 13 owners; an owner returning partial → DSAR `blocked_review`, not `allConfirmed`.
- `services/learning-svc/tests/lifecycle-coverage-batched.test.ts`: 240-table probe completes within timeout on seeded data.
- End to end (with B19): deletion of the golden-journey learner completes.

## Verification commands
```
pnpm --filter @aivo/data-governance-svc test
pnpm --filter @aivo/comms-svc test
pnpm --filter @aivo/engagement-svc test
pnpm --filter @aivo/research-svc test
pnpm --filter @aivo/reports-svc test
pnpm --filter @aivo/integration-svc test
pnpm --filter @aivo/learning-svc test
pnpm e2e:golden-journey
```

## Definition of done
- All verification commands pass.
- A DSAR erasure of the golden-journey learner on a scratch stack ends `allConfirmed` with receipts from 13 owners, or `blocked_review` with an explicit table list; never a false `allConfirmed`.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B07`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. List every table still `review_required`.
