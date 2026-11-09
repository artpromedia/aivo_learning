# Authority repair: exact implementation and evidence boundaries

This is partial development implementation evidence. It does not certify the
full uploaded audit or any production release. Original denominator and original
audit files are unchanged.

## Implemented and exercised with owned, rollback-only fixtures

| Path / policy | Discriminating evidence | Remaining scope |
| --- | --- | --- |
| Shared native-session verification | Existing bearer denied after session removal or user deactivation; switched-workspace bearer denied after membership revocation; revoked additional roles removed; customer bearer cannot retain historical staff extra roles | Sid-less/external sessions, all unrestored services, tenant suspension/released-family and all browser role journeys |
| Legacy customer mutation owner used by PUT, DELETE, reactivate, reset-password aliases | Staff refusal for each command, role/tenant move refusal, safe DTO, email verification reset, old bearer denial, forced password rotation; injected audit insertion failure rolls back a real SQL profile change | Full HTTP step-up alias journeys; invitation/delivery workflow and governed identity migration. Alias retirement is not replacement workflow completion |
| SCIM POST/PUT/PATCH/DELETE users | Actual HTTP handler requests with a fixture SCIM token; staff and child refusal, valid creation/enterprise-role replacement/deactivation, strict unsupported command rejection, stale update conflict, audit rollback, native bearer revocation, email verification reset | Real IdP protocol qualification, all supported client dialects, concurrency/crash/retry matrix and complete user/group lifecycle UI |
| SCIM authentication and user list | Expired token refused, group-only token cannot read users, malformed/unsupported filter refused, count=0 returns real total and no resource rows | Large-scale filter grammar qualification and snapshot consistency; complete group pagination |
| Common roster upsert/deactivate | Email collision cannot modify staff/child; authority change invalidates native sessions and loses prior email verification | School-specific import scope, ownership and assignment reconciliation, dry-run/resumable batch receipts |
| Delegated permission grants | Real HTTP create, duplicate refusal, revoke and idempotent repeat; next-read permission loss; injected audit insertion failure leaves no additional grant | Full role/scope matrix and UI, concurrent independent-session tests, step-up coverage, broader authority convergence |
| Additional-role mutations | Transactional audit/session invalidation, subject lock and replay-safe SQL writes; staff grant refusal | These route mutations were not separately driven through an HTTP step-up journey in this batch |

## Reproduction

```sh
pnpm --filter @workspace/scripts exec tsx --test \
  src/admin-saas-authority.test.ts src/admin-saas-regression.test.ts
```

Observed result: 9 tests passed, none skipped. Five are in the new authority
suite; four are the preserved billing/DTO/support/current-staff regressions.
Service-handler tests use in-process Fastify injection and the real canonical
development schema, not a public BFF browser journey. Explicit assertion failures
fail the command; missing database configuration is not treated as a skip.

```sh
pnpm --filter @aivo/identity-svc exec tsc --noEmit --pretty false
```

Observed result: failed. The imported dependency graph resolves incompatible
Drizzle types across the database and owner services and has unresolved shared
Fastify/pdf-parse declarations. No successful typecheck is claimed.

## Required decisions and dependencies

- Educational/IEP/baseline/brain privacy disposition requires an approved
  retention/deletion policy and owner contracts. No policy was invented and
  no legal hold, unknown ownership or existing approval was bypassed.
- General refund/credit/dispute/tax scope still requires concrete approved
  product/provider contracts. Hardware refunds do not certify those workflows.
- Real staff access, delivery/payment connections and provider qualification
  remain separate work. No staff browser session was manufactured for evidence.
- Subscription provisioning recovery, fleet aggregates/pagination, financial
  provenance/cross-invoice ordering, customer campus/import/IEP dependencies,
  exports/review/snapshots, privacy owners, applied flags/config, overlapping
  incidents/durable notifications, missing source services and all unexecuted
  UI/accessibility/localization states remain in the current ledgers.

No capability or acceptance row is closed in its entirety by this evidence.
