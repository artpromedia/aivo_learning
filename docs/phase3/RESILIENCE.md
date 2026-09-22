# Resilience, backup/DR & progressive delivery (P3)

Operational resilience for AIVO Learning, ported/adapted from `aivo-virtual-brain`
and wired to **this** platform's real signals (the `aivo_bff_latency_seconds_bucket`
SLO histogram, the `aivo-web-ingress` ingress-nginx router, the `aivo-prod` /
`aivo-monitoring` / `aivo-staging` namespaces, and Postgres on Server 1).

Three pillars:

1. **Backup + restore verification** — `infra/backup/`
2. **Progressive delivery with auto-rollback** — `infra/rollouts/`
3. **Chaos experiments** — `infra/chaos/`

---

## 1. Backup & disaster recovery

### Targets

| Objective | Target | How it's met |
|---|---|---|
| **RPO** (max data loss) | ≤ 5 min | pgBackRest WAL archiving streams continuously; incremental backups hourly. |
| **RTO** (max time to recover) | ≤ 60 min | `restore` of the latest full+diff+incr set + WAL replay; rehearsed daily so the path is warm. |
| Backup durability | 4 fulls retained, S3 + KMS | `RETENTION_FULL=4`; bucket is versioned + SSE-KMS encrypted. |

### Schedule (`infra/backup/pgbackrest.sh`)

| Verb | Cadence | Command |
|---|---|---|
| `stanza-create` | once | `pgbackrest.sh stanza-create` |
| `full` | weekly | `pgbackrest.sh full` |
| `diff` | daily | `pgbackrest.sh diff` |
| `incr` | hourly | `pgbackrest.sh incr` |
| `check` | hourly | `pgbackrest.sh check` (repo + archive health) |

Backups land in `s3://$BACKUP_BUCKET`, KMS-encrypted (`$KMS_KEY_ID`), compressed,
with point-in-time recovery available across the retained window.

### Restore verification — the part most teams skip

"We have backups" only becomes "we can recover" if a restore is proven. The
`backup-restore-verify` CronJob (`infra/backup/restore-verify-cronjob.yaml`) runs
`infra/backup/verify-restore.sh` **daily at 04:00 UTC**:

1. **Preflight before any cleanup handler exists.** The dedicated scratch root
   (`RESTORE_SCRATCH_ROOT`) is canonicalised and validated — never `/` or a
   system directory, no symlink in any component, never a source/input path or
   inside/containing one (every source path is compared **as spelled and
   canonicalised** — a repository or WAL archive reached through a symlink or
   spelled `/./` protects its real directory too), never an existing cluster or
   nested inside one, owned by the invoking uid. A POSIX/CIFS pgBackRest repository
   (`PGBACKREST_REPO<N>_PATH` / `repo<N>-path`, default `/var/lib/pgbackrest`)
   is a protected source path like PGDATA; `repo<N>-path` / `repo<N>-type` /
   `pg1-path` are read from **every** file pgBackRest itself reads, in its
   resolution order — `PGBACKREST_CONFIG`, else
   `PGBACKREST_CONFIG_PATH/pgbackrest.conf`, else
   `/etc/pgbackrest/pgbackrest.conf`, else the legacy `/etc/pgbackrest.conf`
   (Debian/Ubuntu package default), plus every `*.conf` in
   `PGBACKREST_CONFIG_INCLUDE_PATH` (default `<config-path>/conf.d`) — so a
   repository configured only there is protected too. A refusal exits **without** calling
   `pg_ctl` or `rm` on anything. The drill also refuses source connection
   credentials (`DATABASE_URL`, `PGPASSWORD`, `PGHOST`, `STAGING_DB_*`), the
   legacy `RECOVERY_PGDATA` / `RECOVERY_SOCKET_DIR` overrides, and — with
   `RESTORE_MAX_RECOVERY_LAG_SECONDS` set — a `RECOVERY_TARGET_TIME` older than
   that bound (a point-in-time drill outside the RPO window is not evidence
   about the current backups and can never stand in for a failed daily drill).
2. Create ONE unique, token-owned drill directory beneath the root; only then
   install cleanup, which acts solely on that directory and stops solely the
   postmaster PID it launched.
3. Restore the selected backup set (latest, or the newest set that precedes
   `RECOVERY_TARGET_TIME`) into the drill PGDATA with **read-only** repository
   credentials (tablespaces mapped into the drill directory), boot a throwaway
   Postgres on it with a **drill-owned** `pg_hba.conf`/`pg_ident.conf` and
   forced `data_directory`/`config_file`/socket/port/no-`external_pid_file`/
   empty `archive_cleanup_command`+`recovery_end_command` options (the restored
   cluster's configuration can never redirect it or run hooks against the
   archive), and wait until recovery is complete (`pg_is_in_recovery() =
   false`; `RECOVERY_REPLAY_TIMEOUT`, decoupled from the `pg_ctl` start wait).
   The restored PGDATA may never point outside the drill directory: a base
   backup carrying any symlink (the `pg_wal` link a `pg_basebackup --waldir`
   backup carries points at the backup's own WAL directory) is refused before
   a byte is copied, and after either restore source every symlink left in
   the drill PGDATA must resolve inside the drill directory (pgBackRest's
   mapped tablespace links do) or the drill fails before booting anything.
   The pgBackRest restore itself is called with `--no-delta --no-link-all
   --reset-link-map --reset-tablespace-map --reset-recovery-option` (explicit
   command-line overrides beat a host `pgbackrest.conf` / `PGBACKREST_*` env
   carrying `delta=y`, `link-all=y`, a `link-map`, a per-tablespace
   `tablespace-map` — which would otherwise override `--tablespace-map-all`
   and make pgBackRest write that tablespace's restored data outside the
   drill directory — or a `recovery-option` such as a foreign
   `restore_command`), so the isolation never rests on pgBackRest's own
   "destination not empty" rule and `--tablespace-map-all` is the only
   tablespace destination. A standby-taken base backup's
   `standby.signal` is dropped from the drill copy (never from the input) so
   the drill promotes from the archive instead of waiting as a standby.
   **RPO is bounded, not just measured**: the backup's stop LSN must have been
   replayed, a "latest" drill must have replayed through the newest archived
   WAL segment known at drill start (a WAL-archive gap makes Postgres promote
   silently short of it — that is a FAILURE), and every drill's last replayed
   commit must be younger than `RESTORE_MAX_RECOVERY_LAG_SECONDS` (26 h in the
   CronJob) — a PITR drill is bounded by the same window, not exempted by its
   target.
4. Verify the **recovered** database: migration journal present, spine tables
   `tenants`, `learners`, `iep_profiles`, `audit_events` exist and are
   non-empty, every **required sentinel row** (`RESTORE_SENTINEL`) is present
   (and, for PITR, `RESTORE_SENTINEL_ABSENT` rows are absent), no orphan
   learners, and the **audit hash-chain is contiguous** (no `seq` gaps per
   tenant). A SQL error is a failure — nothing is swallowed into "0 gaps".
5. Write a sha256-hashed + HMAC-signed receipt **outside scratch** (PVC
   `backup-dr-receipts`) recording the backup identity (label / type / LSN /
   timestamps / `backup_label`), recovered LSN, last replayed transaction time,
   timeline, measured restore / boot / verify / RTO seconds, recovery lag (RPO
   actual), the PITR target and whether it was reached, every table count and
   sentinel check, and the exact image digest; publish it to
   `configmap/backup-restore-receipt` (aivo-system).

The CronJob is a **release-bound template**: `scripts/deploy/render-backup-dr-cronjob.mjs`
binds its image pin and `RECOVERY_IMAGE_DIGEST` from `manifest.opsImages.backup-dr`
(built from `docker/Dockerfile.pgbackrest` by `build-artifacts.yml`) and refuses an
absent, all-zero or mismatched pin; `deploy-from-manifest.sh` applies it with the
backend (`--only … ops-image`). Production promotion (`deploy-production.yml`
`verify-restore-drill`) reads the receipt back read-only and fails closed unless
it is fresh (≤ 48 h), passed, hash- and signature-verified, produced by the
pinned image, and RPO-bounded (`--max-restore-recovery-lag-hours 26`; recovered
through the archive end and the backup's stop LSN, re-derived from the receipt's
own LSN/segment fields; a point-in-time receipt's target must itself lie inside
that window), and verified the pinned database and table set (`--restore-db aivo
--restore-required-tables tenants,learners,iep_profiles,audit_events` — the
CronJob's own `RECOVERY_DB` / `REQUIRED_TABLES` contract, so a manual Job created
from the CronJob with either overridden publishes a receipt the gate refuses) — no
receipt, no promotion (bootstrap needs an explicit
recorded `require_restore_drill=false` waiver). `deploy-from-manifest.sh`
applies the committed support objects (`infra/backup/restore-verify-support.yaml`:
ServiceAccount, Role, RoleBinding, receipts PVC) before the CronJob on every
deploy, so a Job can never wedge on a missing ServiceAccount or PVC. A green drill every morning **and** a
verified receipt at promotion time are the evidence the RTO above is real.

Tests (`pnpm backup:restore:test`): the exact script against fake commands with a
disposable existing cluster (refused, untouched, no `pg_ctl`/`rm`), symlink / root /
nested / overlap refusals (including a POSIX pgBackRest repository), symlinks inside
a base backup or a restored PGDATA, invocation-owned cleanup only; the
release-manifest pin and receipt gate (absent/zero/mismatched pins,
stale/failed/unsigned receipts, stale data, old PITR targets);
and two **actual isolated disposable Postgres restores**: `initdb` →
`pg_basebackup` + WAL archive → the drill in `RESTORE_SOURCE=basebackup-archive`
mode (the source's HBA rejects local connections and names an
`external_pid_file` outside the drill, so only a drill that ignores the restored
configuration can pass; a second `pg_basebackup --waldir` backup with a symlinked
`pg_wal` is refused and its WAL directory stays untouched), and `initdb` (+ a
tablespace) → `pgbackrest backup` into
a posix repository → the drill in `RESTORE_SOURCE=pgbackrest` mode (the
CronJob's own path, real pgBackRest). Both pass for latest and PITR and fail
for a wrong target, a missing sentinel, SQL errors and a **WAL-archive gap**
(silent truncation). CI runs them with `AIVO_REQUIRE_RESTORE_DRILL_TESTS=1`, so
a missing binary fails the gate instead of skipping it.

### Manual restore drill (run quarterly)

```bash
# 1. Inspect what's recoverable
pgbackrest --stanza=aivo info

# 2. Run the exact production drill ad hoc (same image, same receipt path):
kubectl -n aivo-system create job --from=cronjob/backup-restore-verify restore-drill-manual
kubectl -n aivo-system logs -f job/restore-drill-manual
#   point-in-time: add RECOVERY_TARGET_TIME="2026-06-21 09:00:00+00" (and a
#   RESTORE_SENTINEL_ABSENT row written after it) to the Job's env. The
#   target must lie inside the inherited RESTORE_MAX_RECOVERY_LAG_SECONDS
#   window (26 h) — an older target is refused in preflight, and the
#   promotion gate refuses such a receipt anyway: a manual PITR drill can
#   never "green" a failed daily drill.

# 3. Read the receipt the promotion gate will read, and verify it locally
bash scripts/ci/fetch-restore-receipt.sh --namespace aivo-system --out restore-drill
RESTORE_RECEIPT_HMAC_KEY=… node scripts/ci/verify-restore-receipt.mjs \
  --receipt restore-drill/receipt.json --require-signature \
  --image-digest "$(cat restore-drill/live-image-digest)" --max-age-hours 48
```

---

## 2. Progressive delivery (Argo Rollouts)

`infra/rollouts/` turns a deploy from "flip all pods, hope" into a measured canary
that **rolls itself back** on an SLO breach.

### How `web-learner` ships a new version

`web-learner-rollout.yaml` (canary strategy, ingress-nginx traffic routing on
`aivo-web-ingress`):

```
10%  ── pause 5m ── ANALYSIS GATE ── 25% ── pause 5m ── 50% ── pause 5m ── 100%
                         │
        success-rate >= 99%  AND  p95 latency <= 500ms
        (5 readings; 2 consecutive breaches → ABORT → 100% back to stable)
```

A **background** analysis also runs for the whole rollout (`startingStep: 1`), so a
regression at any weight aborts immediately rather than only at the discrete gate.

### Gates (`analysis-templates.yaml`)

| Template | Signal | SLO | Source |
|---|---|---|---|
| `bff-success-rate` | non-5xx ratio on the canary Service | ≥ 99% | `nginx_ingress_controller_requests` (ingress-nginx) |
| `bff-latency-p95` | p95 BFF latency for `surface=~"learner.*"` | ≤ 500 ms | `aivo_bff_latency_seconds_bucket` (matches `aivo-slo-alerts.yaml`) |

Both query Prometheus at
`prometheus-operated.aivo-monitoring.svc.cluster.local:9090` (confirm the service
name for your kube-prometheus install).

### Adoption

Delivered opt-in — **not** wired into the hetzner kustomization. To adopt: install
the Argo Rollouts controller, remove the `web-learner` Deployment from kustomize,
`kubectl apply -f infra/rollouts/`. Clone to `web-teacher` / `web-admin` by
changing the names and the `surface` arg. Manual controls:

```bash
kubectl argo rollouts get rollout web-learner -n aivo-prod --watch
kubectl argo rollouts promote web-learner -n aivo-prod   # skip a pause
kubectl argo rollouts abort   web-learner -n aivo-prod   # force rollback
```

---

## 3. Chaos engineering (`infra/chaos/`, staging only)

Continuously prove the resilience properties instead of assuming them. All
manifests target `aivo-staging`; see `infra/chaos/README.md`.

| Experiment | Proves | Expected behaviour |
|---|---|---|
| `podchaos-pod-kill.yaml` (recurring) | High availability | Surviving replica serves; killed pod reschedules; no user-visible outage. |
| `networkchaos-llm-provider-outage.yaml` | Graceful degradation | Baseline falls back to the Sprint-3 bank; `aivo_baseline_fallback_total` rises, no 5xx storm. |
| `networkchaos-db-partition.yaml` | Fail-closed isolation | BFF returns 5xx / denies; **no** stale or cross-tenant data served; audit chain intact on recovery. |

---

## Verification status

These are infrastructure manifests + scripts; they are validated for **syntax**
here (`bash -n` on the scripts, YAML parse on every manifest). End-to-end
behaviour requires the live cluster + controllers (Argo Rollouts, Chaos Mesh,
pgBackRest image, kube-prometheus). Each file documents the controller it needs and
the signal it asserts so a reviewer can wire it without guesswork.
