# Production Redis recovery

This is a separate Redis service on `aivo-db1`, using the healthy root
filesystem at `/var/lib/redis-recovery` and private TCP port **6380**.
It does not reuse, delete, or repair `/data/secondary/redis` on the failed
secondary NVMe device, stop the old Redis process, or change PostgreSQL.

The operator approved starting with fresh Redis state on 2026-10-07.
Old sessions, queued work, and other Redis-only state are not migrated.
This is single-node recovery, not HA or a substitute for off-host backups.

## Installation

- Install `redis-recovery.conf` at `/etc/redis/redis-recovery.conf`
  (root:redis, mode 0640).
- Generate a strong, unique password directly into
  `/etc/redis/redis-recovery-auth.conf` as a Redis `requirepass` directive
  (root:redis, mode 0640). Never put the password in source, CLI arguments,
  logs, or this document.
- Install `redis-recovery.service` under `/etc/systemd/system/`, run
  `systemctl daemon-reload`, and enable/start `redis-recovery`.
  `StateDirectory` creates the data directory with the Redis service owner.
- Permit TCP 6380 only from the private node and pod networks
  (`10.0.0.0/24`, `10.42.0.0/16`); do not expose it publicly.
- Verify unauthenticated requests are rejected and authenticated PING and
  persistence checks pass, including from a production application pod.

## Application cutover

Patch **only** `REDIS_URL` in `secret/aivo-prod/platform`, preserving every
other field. Use the new password and `10.0.0.1:6380`. Pass credentials over
stdin or through the secret-management API, not shell arguments.

Let ESO refresh the production Secrets, verify their values match Vault
without printing them, then restart only the affected deployments and check
their readiness. Do not change staging or point production at its Redis.
Do not fall back automatically to the failed port 6379.

The production Terraform root currently describes a different, not-yet-live
data plane and owns the `platform` document in its desired configuration.
**Do not apply it to this live deployment without reconciling/importing the
actual infrastructure first**: it can replace Redis, PostgreSQL, and NATS
connection strings. This recovery endpoint must be included in that
reconciliation.

## Follow-up

Recover the failed NVMe with the provider. The old Redis AOF/RDB and local
backup directory share that disk; they are not a usable independent backup.
Provision off-host Redis backups and verify restore before calling the
recovered service disaster-recovery ready. Rotate the old Redis credential
where it remains in legacy backup tooling, without restarting the stuck
service or writing to the failed volume.
