# Runbook — migrating existing adults to Clerk (`pnpm auth:migrate:clerk`)

**Domain:** ADR 0022 §Migration strategy, step 3.
**CLI:** `services/identity-svc/scripts/clerk-migrate.ts` (invoked via
`pnpm auth:migrate:clerk`). `--help` prints the authoritative usage; this
runbook documents the operational loop around it.
**Ledger:** `clerk_migration_ledger` (`packages/db/src/schema/clerk-auth.ts`).
**Metrics:** `clerk_identity_link_created_total{source="migration"}`,
`clerk_identity_collision_total`, alert `ClerkIdentityCollisionSpike`.
**Hard scope:** adults only — the CLI selects `role != LEARNER` and never
reads `learner_pin_credentials`.

The migration is **resumable, idempotent, and dry-run by default**. Nothing it
does is destructive to AIVO: it creates Clerk users, imports password digests
(argon2id/bcrypt — never plaintext; Clerk verifies them natively), sets the
AIVO UUID as the Clerk `external_id`, and records per-user checkpoints in the
ledger. Legacy password hashes are **retained** in `users.password_hash`
throughout (rollback window, §8). The CLI **never sends email or SMS** — user
communication is operated separately per
`docs/auth/clerk-migration-communication-plan.md`.

---

## 1. Prerequisites (all must hold before `--apply`)

- Target environment's Clerk instance fully configured:
  `docs/auth/clerk-dashboard-configuration.md` checklist §14 green.
- Environment for the CLI shell:
  - `DATABASE_URL` — required in all modes (dry-run reads the DB too).
  - `CLERK_SECRET_KEY` — required for `--apply` (staging: the staging
    instance's `sk_test_`; production: `sk_live_` from Vault, exported into
    an ops-pod shell — never onto a laptop).
  - `CLERK_ISSUER` — required for `--apply` (recorded on `identity_links`).
- DB migration 0228 applied (`identity_links.issuer/status/migration_source`,
  `clerk_migration_ledger` exist).
- The run is announced in the ops channel with expected cohort size, and the
  matching communication wave (§1 of the communication plan) has gone out.

Run from an ops shell inside the environment (the identity-svc pod image
carries the repo tooling):

```bash
kubectl -n aivo-prod exec -it deploy/identity-svc -- sh
pnpm auth:migrate:clerk -- [options]
```

## 2. CLI options (matches `--help` — if they ever diverge, fix this table in the same PR)

| Option | Default | Meaning |
|---|---|---|
| *(none)* | — | **Dry run.** Reads the database, plans every eligible adult, writes ONLY report files (JSON + CSV) to `--out`. Zero writes to the database or Clerk. |
| `--apply` | off | Execute: create Clerk users (idempotent via `external_id` lookup), import supported password digests, write `identity_links` (`migration_source='migration'`) + ledger rows under this run's id. |
| `--checkpoint=<runId>` | — | Resume a previous `--apply` run under the same run id (only `pending`/`created`/`failed` rows are picked up). Requires `--apply`. |
| `--user=<aivoUuid>` | — | Single-user reconcile (§7). Errors if the UUID is not an adult (non-LEARNER) user. |
| `--adopt-clerk-user=<clerkUserId>` | — | Only with `--user`: operator adoption (§7b) — link that AIVO user to an EXISTING Clerk user (`user_…`). Dry-run without `--apply` prints the masked plan and writes nothing anywhere. Requires `CLERK_SECRET_KEY`/`CLERK_ISSUER` in both modes (dry-run reads Clerk). Not combinable with `--checkpoint`/`--limit`/`--force`. |
| `--privileged-evidence=<ref>` | — | Only with `--adopt-clerk-user`: ticket reference authorizing adoption of a non-PARENT **customer** AIVO user (TEACHER, CAREGIVER, …). Identifier verification still applies — evidence never substitutes for it. Platform-plane roles (`PLATFORM_ADMIN_ROLES`) are refused outright regardless of evidence (`platform_role_never_adopted`, third red-team round): the control plane never authenticates through customer Clerk. |
| `--force` | off | Only with `--user`: re-run a user whose ledger row is already `linked` (the one sanctioned way to reopen a terminal row). |
| `--out=<dir>` | `./migration-reports` | Report directory (gitignored). Reports carry **masked** identifiers only — still operational data: keep them in the ops vault, never in tickets. |
| `--limit=<n>` | all eligible | Process at most n users — the pacing control for staged rollout (there is deliberately NO operator tenant/role filter: the planner is a convergent full-cohort pass over CUSTOMER adults; door exposure is controlled by `tenants.auth_provider`, not by which users are migrated. The one built-in exclusion: `PLATFORM_ADMIN_ROLES` identities are never planned or migrated — third red-team round). |
| `--concurrency=<n>` | 4 (max 8) | Parallel Clerk API requests. Stay at the default unless Clerk-side 429s are zero; retryable errors back off exponentially (max 5 attempts/user). |
| `--include-deactivated=<mode>` | `skip` | `skip`: deactivated adults are left out entirely. `quarantine`: write them as ledger `quarantined` so the hold-out is explicit and queryable. Use `quarantine` for the final production passes. |
| `--help` | — | Authoritative usage text. |

Built-in exclusions (no flag needed): learners; seed/fixture accounts
(seed email domains + `provisioned_by` seed markers); adults with no usable
identifier (`skip_no_identifier`); already-linked adults
(`skip_already_linked`); ambiguous duplicate identifiers (held as
`review_collision`, §6). Unsupported password-hash schemes migrate without
the digest — those adults sign in via OTP/social and can set a new password
in Clerk.

## 3. Ledger states

Dry-run writes **no** ledger rows — the plan lives in the report files.
`--apply` owns these states:

| `status` | Meaning | Exit path |
|---|---|---|
| `pending` | Queued in an apply run | → `created`/`linked`/`failed`/`skipped`/`collision`/`quarantined` |
| `created` | Clerk user exists; link not yet written (crash window) | resume finishes the link → `linked` |
| `linked` | Terminal success: Clerk user + `identity_links` row exist | reopened only by `--user … --force` |
| `failed` | Error after retries; `last_error` holds the redacted class (429/5xx exhausted, or fatal API error) | next apply/resume pass re-queues it (`failed → pending` is a legal transition) |
| `skipped` | Ineligible at execution time | re-plan after fixing data |
| `collision` | Identifier conflicts with another user/Clerk account | human triage (§6) — never auto-retried |
| `quarantined` | Deactivated adult held out by policy (`--include-deactivated=quarantine`) | resolves only if reactivated, then re-run |

`checkpoint` and `migration_run_id` both carry the run id;
`password_migrated` records whether a digest was imported.

## 4. The loop: dry-run → review → apply → verify → reconcile

### 4.1 Dry-run

```bash
pnpm auth:migrate:clerk -- --out=./migration-reports
```

Console prints totals (by role, by planned action, `smsEligible` count —
feed that number into `docs/auth/clerk-sms-operations.md` §5) plus the top
duplicate identifier groups. Full detail lands in
`migration-reports/clerk-migration-plan-<runId>.json` / `.csv`.

### 4.2 Review

From the report: confirm `migrate` actions ≈ expected cohort;
`review_collision` small (< 0.5 %) and each group explainable;
`skip_no_identifier` matches known data quality; excluded fixtures are only
fixtures. Do not proceed past a collision rate you haven't explained (§6).

### 4.3 Apply (paced)

```bash
# first production wave — bounded, default concurrency
pnpm auth:migrate:clerk -- --apply --limit=500 --out=./migration-reports
# note the printed runId; subsequent waves raise/remove --limit
```

Interrupt-safe: `Ctrl-C`/pod eviction loses nothing — resume with

```bash
pnpm auth:migrate:clerk -- --apply --checkpoint=<runId>
```

### 4.4 Verify

```sql
-- terminal-state accounting for the run: everything in a known state
SELECT status, count(*) FROM clerk_migration_ledger
WHERE migration_run_id = '<runId>' GROUP BY status;

-- links written by migration overall
SELECT count(*) FROM identity_links
WHERE provider = 'clerk' AND migration_source = 'migration';
```

Spot-check 3 users in the Clerk dashboard: `external_id` equals the AIVO
UUID; email verified iff verified in AIVO; **no metadata** beyond the
CLI's `migrationRunId` marker. Then have one migrated test adult sign in
with their existing password → exchange 200 →
`clerk_exchange_success_total{resolution="linked"}` increments.

### 4.5 Reconcile

Nightly during the cutover window (or after any incident): re-run
`--apply` (no limit). The pass is convergent — already-linked adults are
skipped, `failed` rows are re-queued, adults created since the last pass are
picked up. Watch `ClerkIdentityCollisionSpike` while it runs.

## 5. Resumability guarantees

- One ledger row per user (`clerk_migration_ledger_user_uq`) — re-running
  never duplicates.
- Clerk-side idempotency: existing Clerk user for the `external_id` (or a
  `created`/`failed` row with a stored Clerk user id) is adopted, never
  duplicated.
- Ledger transitions are a validated state machine
  (`canTransitionLedger`) — an illegal jump aborts rather than corrupts.
- Reports are per-run files; nothing in the loop depends on local state
  surviving between runs except the database itself.

## 6. Collision-report triage

A `review_collision` plan entry / `collision` ledger row means the
unique-identifier assumption failed. Triage each group from the report CSV:

1. **Duplicate identifier across AIVO adults** (shared family inbox, re-used
   phone): support contacts the owners; one keeps the identifier, the other
   adds their own → next pass migrates both.
2. **Identifier already on a Clerk user with a different/absent
   `external_id`** (self-signup raced migration): confirm ownership with the
   user, then single-user reconcile (§7). Never auto-link — this is the
   account-takeover shape the safeguards exist for.
3. **Anything involving a privileged role** (PLATFORM_*/district/school/
   sponsor): out of migration scope by design — those adults arrive via
   invitation acceptance at their cutover step. Leave the row in collision.

Live-exchange collisions (as opposed to migration-time ones) additionally
emit audit event `CLERK_IDENTITY_COLLISION` and increment
`clerk_identity_collision_total{kind}`. Abort an apply run if the spike
alert fires mid-run.

## 7. Single-user reconcile

For support escalations ("my account says identity review"):

```bash
# what does the planner think of this user? (dry-run, no writes)
pnpm auth:migrate:clerk -- --user=<aivo-uuid>

# apply for that one user once the conflict is resolved
pnpm auth:migrate:clerk -- --user=<aivo-uuid> --apply

# redo a user whose ledger already says linked (e.g. Clerk account was
# deleted and recreated during support handling)
pnpm auth:migrate:clerk -- --user=<aivo-uuid> --apply --force
```

This path uses the same trust rules and the same ledger row; it is the only
sanctioned way to hand-link an account (no SQL inserts into
`identity_links` — ever).

## 7b. Operator adoption of an existing Clerk user

For triage case §6.2 (an identifier already lives on a Clerk user the person
confirmed they own — e.g. self-signup raced migration):

```bash
# dry-run: prints the masked plan, writes nothing (reads Clerk + DB only)
pnpm auth:migrate:clerk -- --user=<aivo-uuid> --adopt-clerk-user=<user_…>

# execute once the plan looks right
pnpm auth:migrate:clerk -- --user=<aivo-uuid> --adopt-clerk-user=<user_…> --apply
```

With `--apply` the CLI, in order: verifies at least one **verified** Clerk
email/phone matches the AIVO user's email or a verified
`user_contact_methods` row; refuses if the subject is linked or ledgered to
a different AIVO user, if the AIVO user holds a clerk link to a different
subject, or if the Clerk `external_id` carries a different value; sets
`external_id` to the AIVO UUID when empty; inserts the `identity_links` row
(`migration_source='migration'`); claims the ledger row → `linked`
atomically (a concurrent run loses and refuses); and appends audit event
`CLERK_MIGRATION_ADOPTED`. Re-running the same pair exits 0 reporting
already-linked.

Non-PARENT **customer** roles refuse unless `--privileged-evidence=<ticket-ref>`
is passed — and the identifier match is still required (mirrors the exchange's
PARENT-only identifier-match rule). Platform-plane roles refuse
UNCONDITIONALLY (`platform_role_never_adopted`) — no evidence flag applies;
the bulk planner likewise excludes them at load
(`platform_role_never_migrated`), so no plan entry, ledger row, or Clerk API
call ever exists for a platform identity. All output is masked; refusals are
typed (`identifier_mismatch`, `subject_linked_to_other_user`, …) and exit 1.

## 8. Rollback-window policy (legacy hashes retained)

- `users.password_hash` is **not** cleared, moved, or re-encrypted by
  migration. Legacy password login keeps working wherever tenant policy
  allows it (`tenants.auth_provider` in `legacy`/`dual`).
- The rollback window is **90 days after the final cutover step**
  (`docs/auth/clerk-cutover-runbook.md` step 12). Within it, rollback is
  configuration-only (`docs/auth/clerk-rollback-runbook.md`).
- Only after the window does a separate, ADR-governed cleanup consider
  retiring legacy credentials. Nothing in this runbook deletes anything.
- TOTP/WebAuthn credentials are likewise retained; adults re-enroll MFA in
  Clerk (secret export would be unsafe, per ADR).
