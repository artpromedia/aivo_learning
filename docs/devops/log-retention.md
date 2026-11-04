# Log retention, level and identifiers

SEC-3 (red team 4 November 2026). This page states the policy, what in this
repository enforces it today, and what an operator still has to set on the
cluster. No step below has been performed by the change that added it.

## Policy

| Item | Rule |
| --- | --- |
| Retention | Application logs (stdout of every service and web app) are kept for **30 days** at most, in any store. Logs exported for an incident under legal hold are the only exception and are tracked in the incident record. |
| Level | `info` in staging and production. `debug` / `trace` are never committed for a deployed environment. |
| Identifiers | No email addresses in log lines. Log the user id; when an address must correlate across events, log `emailHash: emailLogHash(email)` from `@aivo/security` (the same 12-hex sha256 prefix comms-svc logs as `toHash`). |

## What enforces it today

- **Level.** `infra/helm/aivo-service/values-staging.yaml` and
  `infra/k8s/web/overlays/staging/kustomization.yaml` moved from `debug` to
  `info` (production was already `info`). `scripts/ci/check-log-pii.mjs`
  (CI verify-static) fails when a staging or production deploy file sets
  `LOG_LEVEL` to `debug` or `trace`.
- **Identifiers.** The same script fails when a log call in admin-svc or
  identity-svc passes an email value (`{ email }`, `user.email`,
  `` `${email}` ``…). The lines it found on 2026-11-04 (identity-svc
  password reset, verification, SAML and OIDC JIT rejections; admin-svc
  newsletter confirmation) now log the user id or the hash.
- **Retention.** Nothing in this repository sets a retention period, because
  nothing here ships logs anywhere:
  - there are no Loki, Promtail, Vector or Fluent Bit manifests under
    `infra/`;
  - the `datadog:` block in `infra/helm/aivo-service/values*.yaml` is not
    read by any chart template, so it deploys no agent and sets no retention;
  - pods write JSON lines to stdout and the k3s kubelet keeps the rotated
    container log files on the node. The k3s defaults
    (`container-log-max-size=10Mi`, `container-log-max-files=5`) bound them by
    size per container, not by age, and the files go with the pod.

So the 30-day ceiling holds today only because node-local rotation keeps far
less than 30 days for any busy service. It is not a guarantee.

## Operator steps

1. **Nodes.** On each k3s node, set the kubelet log rotation explicitly in
   `/etc/rancher/k3s/config.yaml` and restart k3s one node at a time:

   ```yaml
   kubelet-arg:
     - "container-log-max-size=50Mi"
     - "container-log-max-files=5"
   ```

   and cap node/system logs in `/etc/systemd/journald.conf`:
   `MaxRetentionSec=30day`, then `systemctl restart systemd-journald`.
2. **Any log sink.** When logs are shipped off the node (Datadog Logs, Loki,
   a cloud bucket), set that store's retention to 30 days before the first
   line lands — Datadog: the log index retention; Loki:
   `limits_config.retention_period: 720h` with compactor retention enabled;
   a bucket: a 30-day lifecycle expiry. Record the setting and where it lives
   in this file.
3. **Debug for an investigation.** Raise the level on one deployment only,
   for a bounded window, and revert it in the same incident:
   `kubectl -n <ns> set env deploy/<svc> LOG_LEVEL=debug`, then
   `LOG_LEVEL=info`. Never commit it.
4. **Review.** Check the node settings and any sink retention quarterly and
   after every cluster rebuild.
