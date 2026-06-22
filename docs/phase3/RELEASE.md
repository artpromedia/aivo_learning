# AIVO Phase 3 — Data, Migrations & Release Readiness (PROMPT 7)

## Data & migrations

- **Schema is the source of truth** — TypeScript in `db/schema/**`; `drizzle-kit generate` emits
  journaled SQL (`db/migrations/0000..0002`), applied on connect (`db/client.ts`).
- **Expand/contract, additive only** — every migration is `CREATE`-only (no `DROP TABLE/COLUMN`),
  asserted in `__tests__/release.test.ts`. This is what makes zero-downtime deploy + rollback safe:
  new code tolerates old schema and vice-versa across a release boundary.
- **Idempotent seed** — `seedIfEmpty` is a no-op when the tenant exists (tested); safe to run on every
  boot. Real content: goal bank, standards graph, CBM series, lessons, guardrails, a11y levels,
  compliance consents.
- **Legacy data path** — to migrate from the legacy AIVO-LMS Postgres, point `DATABASE_URL` at it and
  map legacy `iep_*`/`learners` rows into the schema here (column shapes mirror the legacy tables per
  GAP-MAP §2); the connectors in `services/integrations` re-import roster/SSO.

## Release process

1. **CI gate** — `.github/workflows/ci.yml` must be green (typecheck + lint + 90+ tests + build).
2. **Promote** — build the Next standalone image; deploy **blue/green** (or canary): bring up the new
   color, run the smoke suite against it, shift traffic, keep the old color warm for rollback.
3. **Feature-flag risky paths** — gate new write paths (e.g. LTI passback, erasure) behind a flag so
   they can be dark-launched and killed without a redeploy.
4. **Migrations** — run additive migrations **before** promoting new code (expand); remove old columns
   only a release later (contract), never in the same deploy.
5. **Smoke test** — `GET /api/health` 200, a signed-in read on each surface, one tutor turn, one
   roster-sync ping. Promotion gates on green.

## Mobile (Expo / EAS)

The mobile app ships on a **separate** track from the web/backend above —
over-the-air, not blue/green. Pipeline: [`.github/workflows/mobile.yml`](../../.github/workflows/mobile.yml).

- **CI gate** — every push/PR typechecks `apps/mobile` and runs a real Metro
  export (the same bundling `eas update` does), so a green run is a publishable payload.
- **Promote (OTA)** — push to `main` publishes an **EAS Update** to the `production`
  channel; installed apps apply it on next launch. JS + assets only; the
  `fingerprint` runtimeVersion policy keeps incompatible updates off mismatched binaries.
- **Native releases** — native/SDK/app-config changes can't ship OTA; they need a
  manual `eas build` + store submission, marked with a `mobile-vX.Y.Z` git tag.
- **Rollback** — `eas update --branch production` re-points to a prior update, or
  `eas channel:rollout` / republish the last good group (no store round-trip).

Full flow, versioning model, and setup: [`apps/mobile/DEPLOYMENT.md`](../../apps/mobile/DEPLOYMENT.md).

## Rollback

- **Code** — shift traffic back to the previous color (seconds); the additive-migration invariant
  guarantees the old code runs against the new schema.
- **Migration** — never destructive in-release, so rollback needs no down-migration; a contract step
  is only scheduled once the prior release is fully retired.

## Backups & DR

- **Postgres (prod)** — nightly `pg_dump` + WAL archiving (PITR). **RPO ≤ 5 min** (WAL), **RTO ≤ 1 h**
  (restore + replay). Quarterly restore drill into a scratch env; verify `verifyAuditChain` passes
  post-restore (audit integrity is the acceptance check).
- **PGlite (dev/demo)** — the on-disk data dir (`.aivo-data`) is the store; back up by copying it.
- **Audit retention** — 7 yr (FERPA); excluded from the retention purge (`retentionSweep`), included
  in backups, integrity-verified on restore.

## Exit criterion (Phase 3 → Phase 4 pilot)

Green CI (E2E + a11y + security gates) · live `/api/health` + metrics · runbooks indexed
(`OBSERVABILITY.md`) · tested rollback (additive migrations + blue/green) · backup/restore drill with
audit-chain verification.
