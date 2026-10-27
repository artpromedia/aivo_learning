# [B20] Retention enforcement executor (dry-run first)

## Gaps closed
- G-027 (code half) No automated retention enforcement (P1; launch with dry-run, enforce after D-06)

## Prerequisites
- B07 (data classes for comms, engagement, research, reports exist in the catalog).
- Human decision D-06 (retention periods per data class and contract). Build with periods read from `retention_policies`; ship in dry-run.

## Context
data-governance-svc stores retention policies (`services/data-governance-svc/src/routes/retention/index.ts:30-62`), offers a preview where the caller mails in sample records (`:68-85`), and a per-learner decision endpoint (`routes/retention.ts`). Nothing deletes on schedule. The only scheduled deletions in the repo are comms digest cleanup (30 d, `services/comms-svc/src/lib/digest-cleanup.ts:9`) and export-artifact purge on erasure. The erasure fan-out (`orchestrator/erasure.ts`, owner subscribers with receipts) is the right execution path: retention should reuse it per subject rather than run direct SQL across services.

## Files to read first
1. `services/data-governance-svc/src/routes/retention/index.ts`, `routes/retention.ts`
2. `services/data-governance-svc/src/services/catalog-store.ts`
3. `services/data-governance-svc/src/orchestrator/erasure.ts`, `subscribers.ts`
4. `services/data-governance-svc/src/routes/legal-holds*` (holds must block)
5. `packages/db/src/schema` for `retention_policies`, `legal_holds`, `dsar_requests`
6. `docs/privacy/*`, `apps/web` legal pages that state retention periods (`grep -rn "retain\|retention" apps/web/src/app/(marketing)/legal`)

## Required changes
1. Add a daily job `governance.retention-sweep` (advisory-locked, `startSafeCron` pattern used elsewhere) that, per active policy, asks each owner service for subject ids past retention via a new subscriber method `__governance/retention-candidates` (class, cutoff) → ids, bounded batches of 500.
2. Exclude subjects under legal hold, with an open DSAR, or with an active subscription/enrollment where the policy says "after account closure".
3. Mode `RETENTION_MODE=dry_run | enforce`, default `dry_run`. Dry-run writes a `retention_runs` row with candidate counts per class and tenant and emits an audit event; enforce executes erasure per subject through the existing orchestrator with reason `retention`, producing receipts.
4. Platform-admin read route `GET /api/data-governance/retention/runs` (platform admin) returning run summaries (no subject ids).
5. Compare implemented periods with the periods stated in the public privacy policy and list mismatches in the report.

API contract changes: new internal subscriber method; new admin read route `GET /api/data-governance/retention/runs` → `{ items: [{ runId, mode, startedAt, finishedAt, byClass: { [class]: { candidates, erased, held } } }] }`.

## Constraints
- Enforce mode must not be enabled by this prompt.
- Migration for `retention_runs` additive and reversible.
- No new dependencies.

## Tests to write
`services/data-governance-svc/test/retention-sweep.test.ts`: dry-run counts but deletes nothing; legal hold excludes; enforce mode erases through orchestrator with receipts; job lock prevents concurrent runs.

## Verification commands
```
pnpm --filter @aivo/data-governance-svc test
pnpm --filter @aivo/data-governance-svc exec tsc --noEmit
pnpm db:check:down
```

## Definition of done
- All verification commands pass; first dry-run on staging produces a run summary.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B20`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. Include the policy versus privacy-policy mismatch list.
