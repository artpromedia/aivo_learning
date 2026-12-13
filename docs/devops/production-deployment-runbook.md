# Production Deployment Runbook

> Operator procedure for promoting a **staging-certified** commit to
> **`aivo-prod`**. Production runs the **identical digests** staging certified —
> there is **no rebuild**. Workflows: `deploy-production.yml` → `verify-promotion`
> → **`verify-candidate-evidence` (P01 pre-mutation verdict)** → `promotion-ready`
> → `production` Environment approval → backup/migration readiness → `migrations.yml`
> (target) → `deploy` (`reusable-deploy.yml` + helm) → production smoke + host-routing
> → **`verify-post-rollout-evidence` (P01 post-rollout verdict)** → `release-metadata`.
> Namespace `aivo-prod`; registry `ghcr.io/artpromedia`. The verdicts, their reason
> codes, scope rules and the exact verification commands are in
> [`candidate-evidence-verdict.md`](./candidate-evidence-verdict.md).

## Preconditions

- The staging runbook completed for `<sha>`: `staging-certified-<sha>` markers
  exist and resolve to the same digests as `sha-<sha>` for every built image.
  (The marker now also requires green CI — incl. the P07 real-Postgres
  family/IEP certification — for `<sha>`: Deploy — Staging `verify-candidate-ci`.)
- Every run the candidate-evidence policy requires is **completed and green for
  `<sha>`** and at most 168 h old: CI, Security, gitleaks, sbom-sign, API/UI E2E,
  real-infra E2E, Build & Publish, Deploy — Staging; for full scope also the full
  Mobile E2E lane, Mobile Release (production track) and model-runtime-qualification.
  Deploy — Staging dispatches the full exact-release Mobile E2E lane and (for a
  `main` SHA) model-runtime-qualification for `<sha>` after every successful
  deployment — wait for both to finish green rather than dispatching them again.
  Mobile Release submits to the stores only when `<sha>`'s native runtime
  fingerprints changed; otherwise it records carry-forward evidence for the
  current store binaries (auto-dispatched after the exact-release Mobile E2E
  lane; see "Store release: native-fingerprint carry-forward" in
  `candidate-evidence-verdict.md`).
  Branch protection is policy, not this commit's result — check the runs.
- Production Environment configured: required reviewer(s), deployment branch rule
  `main`. Environment secrets present: `PRODUCTION_KUBE_CONFIG`,
  `PRODUCTION_DATABASE_URL`, production `ANTHROPIC_API_KEY` (see secret matrix).
- A verified, recent production database backup is available (see step 3), and
  the `backup-restore-verify` drill has published a passing receipt within the
  last 48 h (`verify-restore-drill`; first-time setup: see "Restore drill:
  prerequisites and one-time bootstrap" below).
- GitHub `production` Environment secrets for the evidence gates:
  `CANDIDATE_EVIDENCE_HMAC_KEY` (HMAC-signs the P01 verdicts; without it they
  are only sha256-sealed) and `BACKUP_DR_RECEIPT_HMAC_KEY` (must equal
  `hmacKey` of `secret/backup-dr-receipt-signing` in `aivo-system`).
- Namespace exists: `kubectl get ns aivo-prod`. On-call is aware; change window open.

## Procedure

1. **Confirm staging certification.**
   ```bash
   docker buildx imagetools inspect ghcr.io/artpromedia/aivo-web-learner:sha-<sha> --format '{{json .Manifest.Digest}}'
   docker buildx imagetools inspect ghcr.io/artpromedia/aivo-web-learner:staging-certified-<sha> --format '{{json .Manifest.Digest}}'
   ```
   The two digests MUST match. `verify-promotion` enforces this for every image
   and **fails closed** on any missing marker or digest mismatch.

2. **Trigger production deploy.**
   ```bash
   gh workflow run deploy-production.yml -f git_sha=<sha>
   ```
   Jobs: `verify-promotion` → `verify-candidate-evidence` → `promotion-ready` →
   `publish-scorecard-secret` (Environment-gated; re-checks the verdict after
   approval) → `deploy` → `deploy-backend` → `verify-post-rollout-evidence` →
   `release-metadata`.
   Read the `verify-candidate-evidence` summary (artifact
   `candidate-evidence-pre-mutation`) **before approving**: a HOLD names every
   missing/red/stale/mismatched piece of evidence and nothing has been mutated.

3. **Backup verification (before any migration or deploy).**
   ```bash
   # confirm a fresh, restorable backup exists
   kubectl -n aivo-prod get cronjob,job | grep -i backup
   infra/backup/verify-restore.sh   # restore into a scratch/non-prod namespace and assert success
   ```
   Do not proceed if the backup is stale or restore-verify fails.

4. **Approve the `production` Environment gate.** GitHub pauses
   `publish-scorecard-secret` — the first production mutation job — for the
   required reviewer. Review the run Summary (commit, digests) and approve.
   No cluster change happens before this approval. **After** the approval and
   before any `kubectl`, that job re-checks this run's pre-mutation verdict
   (same run, same SHA, `PHASE_PASS`, generated at most `maxVerdictAgeHours` —
   4 h — earlier; policy `phases.pre-mutation`). If the approval came later than
   that, nothing is mutated: use **Re-run all jobs** (a "re-run failed jobs"
   keeps the old verdict and fails again) so the evidence is re-evaluated.
   The frontend `deploy`, `deploy-backend` and `smoke-backend` then ask for
   their own approvals in turn (`deploy` now waits for that re-check); approve
   them promptly — their reusable workflows do not yet re-check the verdict
   inside the job (follow-up).

5. **Production migration readiness + run** (`migrations.yml`): advisory lock →
   `status` → `validate` → `dry-run` → backup-verify confirmed → forward-only
   `migrate`. **`db:push --force` is forbidden in production.** Use
   expand-and-contract for breaking changes so the currently-running pods stay
   compatible. **Order:** `identity-svc` first, then services that depend on it,
   then web. Migrations complete (or are confirmed no-op) before pods roll.
   Migration `0349_bx10_district_id_aliases` also handles the legacy UUID
   `learners.district_id` layout: it preserves that column and its foreign key
   as `legacy_school_district_id`, then fills the canonical varchar column from
   `school_districts.nces_id`. Missing or malformed NCES mappings refuse the
   transaction; never cast a UUID into a guessed district identifier.
   Rollback restores the UUID layout only if canonical affiliations have not
   subsequently changed, otherwise it refuses rather than discarding new data.
   **Tutor add-on grace (P14, O21).** This release ends a tutor add-on's grace
   at `grace_ends_at` (readers stop granting; billing-svc's daily
   `billing.addon-grace-expiry` job moves the row to `expired`, one audit event
   per tenant). Nobody is cut off by the deploy itself: migration
   `0412_tutor_addon_grace_provision` gives every add-on in grace whose end has
   already passed, or that has no end, seven days counted from the moment the
   migrate step runs in that environment, and prints the numbers in the
   migrate log:
   `0412_tutor_addon_grace_provision: N tutor add-on row(s) across M tenant(s) given seven days of grace, until <time> UTC (K with a non-canonical status spelling)`.
   Grace rows that still had time left keep their own end. Before migrating,
   run this read-only count (any read-only role; it changes nothing) to know
   what to expect; the migrate log's numbers are the authoritative ones, since
   more rows can lapse in between:
   ```sql
   -- ws = the readers' trim set (JavaScript String.prototype.trim()), the
   -- same list 0412 uses on a UTF8 database. Do not write E'\v': in
   -- PostgreSQL that is the letter v.
   WITH ws AS (
     SELECT chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32)
         || chr(160) || chr(5760) || chr(8192) || chr(8193) || chr(8194)
         || chr(8195) || chr(8196) || chr(8197) || chr(8198) || chr(8199)
         || chr(8200) || chr(8201) || chr(8202) || chr(8232) || chr(8233)
         || chr(8239) || chr(8287) || chr(12288) || chr(65279) AS s
   )
   SELECT count(*)                                         AS addons,
          count(DISTINCT tenant_id)                        AS tenants,
          count(*) FILTER (WHERE grace_ends_at IS NULL)    AS without_end,
          count(*) FILTER (WHERE status <> 'grace_period') AS noncanonical
     FROM tutor_subscriptions, ws
    WHERE lower(btrim(status, ws.s)) = 'grace_period'
      AND (grace_ends_at IS NULL OR grace_ends_at <= now() AT TIME ZONE 'UTC');
   ```
   Who to tell, and by when: give the migrate log's `N` / `M` and the `until`
   time to the billing owner and support on the day the migrate step runs, so
   the affected families can be contacted well before that time (after it, the
   tutors stop and the job expires the rows). The seven days start at the
   migrate step, not at the deploy: the pending-migration gate makes the
   migrate run before the new code serves traffic, and until the new code is
   live the old code keeps granting these rows, so the days in between are
   simply part of the seven. Deploy promptly after migrating; if the deploy
   slips past the `until` time, the new readers stop those tutors the moment
   they serve (0412 does not run again), so stop and ask the billing owner
   before deploying. If `K` is not 0, also tell the
   billing owner: those rows' status is stored in a non-standard spelling, so
   the readers stop granting them at the new end but the job does not mark
   them `expired`. The down file keeps the new end dates (see
   `packages/db/drizzle/down/0412_tutor_addon_grace_provision.down.sql`); the
   earlier ones are only in the pre-migration backup.
   **P01 gate:** `migrate` (and `backfill-journal*`) in production runs only
   after `verify-migration-evidence` passed the `production-migration` verdict
   for the EXACT commit being applied (the dispatched ref's `github.sha`: its
   CI incl. migration cycle + P07 DB certification, Security, supply chain,
   build and staging deployment). Read-only `status`/`validate`/`dry-run` run
   ungated (`inspect-production`). Keep artifact
   `candidate-evidence-production-migration` — it records which commit's
   migrations production received.

6. **Deploy the SAME digests.**
   - Web apps: `reusable-deploy.yml` pins the certified digests into
     `infra/k8s/web/overlays/production`, applies server-side, and gates on
     `rollout status` (fail closed). `web-platform-admin` deploys via the
     `infra/k8s/overlays/hetzner` overlay.
   - Services: `helm upgrade --install <svc> infra/helm/aivo-service -n aivo-prod
     --atomic --timeout 5m --set image.digest=<certified-digest>` per component.
   - No image is built here.

7. **Production smoke — NON-DESTRUCTIVE ONLY.** Read-only assertions, no writes,
   no test tenants, no destructive fixtures:
   - `GET /api/health` 200 on `web-learner`, `web-help-center`, `web-platform-admin`.
   - `GET /health` 200 on every service Deployment (read-only probe).
   - Host-routing gate: each `hostRouting` host (`app`/`help`/`admin`.aivolearning.com)
     resolves to a ready backend; **no `hostRoutingGaps` host is live** (architecture §6).
   - `admin.aivolearning.com` enforces Cloudflare Access (expect a redirect to the
     `aivolearning.cloudflareaccess.com` login without an Access session) and is
     not cached. The `platform-login-gate` job reaches the app with a Cloudflare
     service token (`PLATFORM_GATE_CF_ACCESS_CLIENT_ID` / `_SECRET`) and fails,
     naming the secret, when either is missing.
   - Identity read path (e.g. token introspection / public JWKS) returns 200.
   - No POST/PUT/DELETE against real data in smoke.

8. **Post-rollout verdict.** `verify-post-rollout-evidence` re-checks all
   evidence, this run's rollout/smoke/identity jobs, the deploy report (a HELD
   component is not installed) and — model scope — a production model-readiness
   audit dispatched after the rollout. Only `ROLLOUT_VERIFIED` (full scope) or
   `ROLLOUT_VERIFIED_PARTIAL` (justified emergency-partial) lets the run
   continue — a verified rollout, never a production GO.

9. **Release evidence.** `release-metadata` records a GitHub Deployment for
   environment `production` (payload: decision, scope, verdict sha256, and
   `productionGo` naming the P11 certificate as the GO authority) and writes
   the rollout Summary (commit + per-image digests). The production GO
   decision is the outcome of `production-certificate.yml` (triggered by this
   run's completion; artifact `production-certificate-<sha>`,
   `docs/release/production-certificate-runbook.md`) — the only artifact that
   can claim one. Verify it independently
   (run-identity provenance — reads the verdict the run published, via the API):
   `GITHUB_TOKEN=$(gh auth token) node scripts/ci/verify-candidate-evidence.mjs verify --run <prod-run-id> --expect-sha <sha> --expect-phase post-rollout --expect-decision ROLLOUT_VERIFIED,ROLLOUT_VERIFIED_PARTIAL`
   (or `--verdict post-rollout-verdict.json --require-signature` with
   `CANDIDATE_EVIDENCE_HMAC_KEY` — which proves only that a holder of the key
   sealed it, not which run produced it). A downloaded verdict without either is
   only self-consistent, never proof — `verify` refuses it as a decision. It
   also refuses a verdict evaluated under a policy other than the committed one
   (after a policy change, pass the policy of the verdict's
   `evaluator.workflowSha` with `--policy`).

## Restore drill: prerequisites and one-time bootstrap

The production source database was verified as PostgreSQL **15.15** on
2026-10-11. Physical backups require the same PostgreSQL major for recovery:
`docker/Dockerfile.pgbackrest` and the real restore-drill CI lane therefore use
PostgreSQL **15**. Before a source major-version upgrade, update and certify the
restore image together with that upgrade. Do not restore PostgreSQL 15 data
with PostgreSQL 16 binaries.

The restored migration journal must be **`drizzle.__drizzle_migrations`**, as
created by the repository's migrator. A missing journal fails the drill; do not
create a placeholder in `public` or relax the receipt check to manufacture a
passing result. Image/script fixes require a new built and staging-certified
candidate: never replace the backup image behind an older certified manifest.

The audit check verifies the restored `audit_events` of the drill database
(`aivo`, the platform services' schema: one table-wide chain ordered by the
`seq` bigserial, not a per-tenant counter). What it does is decided by the
restored schema, never by configuration:

- **Hash chain (`prev_hash` and `hash` present — production).** Every hashed
  row's hash is recomputed from the row's own content with the platform's
  canonical event hash, and every link (`prev_hash` equals the previous row's
  `hash`) is checked, by `infra/backup/verify-audit-chain.mjs`. Interleaved
  tenant events and numeric `seq` gaps are not failures: a rolled-back insert
  consumes a `seq` value. Altered content, an altered or removed hash, a
  removed row and a removed-then-relinked row fail the drill.
- **Legacy schema (neither column).** Only `seq` contiguity is checked, and the
  receipt says so: `checks.auditChain.mode` is `legacy-seq` and
  `contentVerified` is `false`. Production is not expected to take this path.
  A gate can refuse such a receipt, and any receipt from a drill image without
  the content verifier, with
  `verify-restore-receipt.mjs --require-audit-content-verification`. P7
  (owner-accepted default, 2026-11-15) wires it in behind two switches that
  are OFF until the dry run below has passed on restored production data:
  the `require_audit_content_verification` input of
  `backup-restore-drill.yml` (default `false`, per dispatch) and, for the
  promotion gate in `deploy-production.yml`, the repository variable
  `AIVO_REQUIRE_RESTORE_AUDIT_CONTENT_VERIFICATION` (unset; set it to `true`
  to make `verify-release-manifest.mjs` pass
  `--require-restore-audit-content-verification`). Switching them on makes
  the content-verifying image mandatory for the restore evidence; it is the
  release owner's step, taken after that dry run.
- **Anything else fails closed:** a table with only one of the two columns, a
  hash chain of another shape, a table in which no row carries a hash, a
  missing verifier or node runtime in the image, and a row export that fails or
  delivers a different number of rows than the table holds.

The verifier and its node runtime are part of the backup image
(`docker/Dockerfile.pgbackrest`); a change to either changes the image digest
and needs the same new built and staging-certified candidate as any other
image/script fix. The receipt records the verifier's sha256
(`auditChainVerifierSha256`) beside the script's.

Not covered, by design of an unanchored chain: rows removed from the end of the
chain, and a rewrite of a row together with every later row's hash. The web
app's own database (`aivo_web`) keeps a differently shaped per-tenant
`audit_events`; the platform check refuses that table shape rather than
mis-verifying it.

The web BFF database is the drill's second database (P8, owner-accepted
default of 2026-11-15): the CronJob sets `RECOVERY_WEB_DB=aivo_web`, and the
drill verifies that database's per-tenant chain by content
(`verify-audit-chain.mjs --profile aivo_web`) from a start point: every row
from each tenant's first seq written at or after it (a row's `created_at` is
the start of the transaction that appended it, so it is not monotonic in
`seq` and never picks rows on its own). Rows written before the X20 fix (`053f522e6`, the
per-tenant append lock) may be forked and are never verified, so the start
point is an operator fact and is not committed. To turn the check on, once
that fix runs in production:

1. Confirm `aivo_web` lives in the cluster the `aivo` stanza backs up (the
   check fails a drill whose restore does not contain it).
2. Pick an RFC3339 UTC instant after the fix reached production, e.g. the
   finish time of the production deploy that carried it, and run the
   verifier read-only against a restored copy or quiesced replica of
   `aivo_web` with `--profile aivo_web --verify-from <instant>` (export with
   `export-sql`, count with `count-sql`, same flags), as for `aivo` below.
3. When that run passes, add the key `RECOVERY_WEB_AUDIT_VERIFY_FROM` with
   that instant to `configmap/backup-dr-drill-config` in `aivo-system`.

Until step 3 the receipt records `checks.webAuditChain.mode = "not-enabled"`
and nothing is read from `aivo_web`.

If the drill reports an audit failure, the pod log names the failed check, the
`seq` and the row id of up to 20 rows (never row content), and the receipt
carries the counts and the first failure. Run the same verifier read-only
against the source database before drawing a conclusion: a failure that is also
present on the source is a defect in the live audit history (or a writer the
verifier does not model), not in the backup. Never renumber, re-hash, relink or
delete audit history to make the drill pass.

The same read-only run is the dry run required before a backup image carrying
a new verifier is allowed to gate promotion (a false mismatch on genuine rows
would block the P11 certificate). From a trusted terminal, with a read-only
role, against a restored copy or a quiesced replica of the `aivo` database:

```bash
# Prints only counts, seq numbers, row ids, check names and hashed key names.
SQL="$(node infra/backup/verify-audit-chain.mjs export-sql)"
ROWS="$(psql -X -q -tA -v ON_ERROR_STOP=1 -c 'SELECT count(*) FROM audit_events')"
psql -X -q -tA -v ON_ERROR_STOP=1 -v FETCH_COUNT=2000 <<<"$SQL" \
  | node infra/backup/verify-audit-chain.mjs verify --expect-rows "$ROWS"
```

Exit 0 is an intact chain, 1 names corrupt rows, 2 means it refused to judge
(on a database that is still being written to the row count moves between the
two statements; use a quiesced copy).

`verify-restore-drill` reads `configmap/backup-restore-receipt` in
`aivo-system`, which only the `backup-restore-verify` CronJob (daily 04:00 UTC,
installed by the `backup-dr` component of a production deploy) publishes.

1. **Cluster prerequisites** (once; `backup-dr` refuses to install without them):
   - `secret/backup-dr-secrets` — pgBackRest Hetzner S3 config + cipher pass:
     run `infra/backup/set-hetzner-s3-secret.sh` on a control-plane node.
   - `secret/backup-dr-receipt-signing` with key `hmacKey` (a random 32-byte
     hex value, e.g. `openssl rand -hex 32`).
   - `configmap/backup-dr-drill-config` with key `RESTORE_SENTINEL`: at least
     one `table:column:value` row (`;`-separated) the restored database must
     contain.
2. **GitHub secret:** set `BACKUP_DR_RECEIPT_HMAC_KEY` in the `production`
   Environment to the same value as `hmacKey`.
3. **Install the drill before promotion (no waiver).** After the prerequisites
   above exist, use the new staging-certified candidate's downloaded release
   manifest to render and install only the restore infrastructure:

   Without local cluster access, use the approval-bound
   [restore bootstrap workflow](../../.github/workflows/backup-restore-bootstrap.yml)
   with the [operator-provisioned inputs and plan/apply steps](production-cutover-checklist.md#missing-backup-restore-receipt).
   It validates the exact successful main build and its manifest, installs only
   the missing restore infrastructure, and preserves matching existing signing
   keys/sentinels. Plan mode enumerates each resource's presence, intended action,
   and missing-resource list without values. Access/API failures stop the plan;
   they are not evidence of absence. Apply installs the CronJob **suspended** and
   verifies the image, suspension, support resources, signing key and sentinel
   by readback. A bootstrap green is installation evidence, not recovery proof.

   From an approved production cluster terminal under the production operation
   lock, use the same bootstrap implementation (not a raw CronJob apply):

   ```bash
   # RELEASE_SHA and both BACKUP_DR_* values must already be provisioned
   # through the approved channel. Never echo them or enable shell tracing.
   BOOTSTRAP_MODE=plan node scripts/deploy/bootstrap-backup-dr.mjs release-manifest.json
   # Only after the plan, exact build/digest and production approval are checked:
   BOOTSTRAP_MODE=apply node scripts/deploy/bootstrap-backup-dr.mjs release-manifest.json
   ```

   Run these from that candidate's checkout against the verified production
   context. Never apply the unrendered CronJob template. Continue with step 4,
   verify the signed receipt, then promote with `require_restore_drill=true`.
   Do not bypass the restore requirement to install the bootstrap resources.

4. **First drill:** use `backup-restore-drill.yml` from main, `mode=check`,
   then explicitly approve `mode=run` under its production environment and
   `deploy-production` concurrency lock. The suspended CronJob can still be
   used as the template for this isolated manual Job. The workflow checks the
   nonzero image digest, no retries, deadline and active jobs, waits for the
   Job, and uses the canonical verifier for the newly published HMAC receipt.
   Do not export raw receipts or sentinel values to Actions logs/artifacts.
   The receipt must prove sentinel, migration journal, WAL/backup continuity,
   recovery target, timing, stanza/database and image binding; installation
   alone certifies none of these. Retain failed Job/receipt evidence privately
   for investigation; do not overwrite or delete it to manufacture a pass.
5. **Enable the schedule only after a verified successful drill**, as a separate
   approved operation under the same lock:
   `kubectl -n aivo-system patch cronjob backup-restore-verify --type=merge -p '{"spec":{"suspend":false}}'`.
   Read back `spec.suspend` and the immutable image; do not change the image,
   signing key or sentinel while enabling scheduling.
6. **Every later promotion** keeps the default `require_restore_drill=true`;
   the daily drill keeps the receipt inside the 48 h window. A failed or
   missing drill HOLDs the promotion — fix the drill, never re-waive it.

## Verification

```bash
export KUBECONFIG=~/.kube/aivo-prod
kubectl -n aivo-prod get deploy -o wide
kubectl -n aivo-prod rollout status deploy/web-learner --timeout=300s
kubectl -n aivo-prod rollout status deploy/web-help-center --timeout=300s
helm -n aivo-prod history identity-svc | tail -3
gh api repos/:owner/:repo/deployments --jq '.[0] | {sha,environment,created_at}'
```

## Abort criteria

- `verify-promotion` fails (missing marker / digest mismatch) — STOP, fix staging.
- `verify-candidate-evidence` HOLDs — STOP; the reason codes name the evidence to
  produce (never re-dispatch hoping for a different answer on unchanged evidence).
- `verify-post-rollout-evidence` HOLDs — the installation happened but the rollout
  is NOT verified and is not recorded; produce the missing evidence and re-run the job
  **within 72 h of the rollout and before any other production mutation**
  (promotion, production rollback or migration — `production-quiescence`), or
  roll back (`rollback-runbook.md`) / promote again.
- Backup verify fails or backup is stale — STOP.
- Migration `validate`/`dry-run` fails or drift detected — STOP, do not deploy.
- Any `rollout status` times out or `helm --atomic` fails (the affected service
  auto-rolls-back; assess whether to roll back the whole release).
- Production smoke or host-routing gate fails → go to `rollback-runbook.md`.

## Evidence capture

- `verify-promotion` digests; approval reviewer + timestamp.
- `candidate-evidence-pre-mutation` and `candidate-evidence-post-rollout` artifacts
  (sealed verdicts + observed snapshots).
- Migration audit log; backup-restore-verify result.
- `gh run view <prod-run-id> --log`; the GitHub Deployment record.
- Deployed digests per component (release Summary).
