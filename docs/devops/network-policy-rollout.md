# NetworkPolicy rollout: default-deny for every Helm service (SEC-2)

Red team 4 November 2026, SEC-2 "Network". Design note:
`docs/security/redteam-2026-11-04-backend-design.md`.

Status: **prepared, not applied.** The values are committed with
`networkPolicy.enabled: true` in every `values-staging-<service>.yaml` and
`values-production-<service>.yaml`. Merging ships them to staging with the next
staging deploy. Production gets them only when the production promotion is
approved, so **hold that approval until the staging soak in §3 has passed.**
Every step below is an operator step. Nothing here was run against a cluster.

## 1. What ships

Each of the 32 Helm services renders one `NetworkPolicy` named after the
release (`templates/networkpolicy.yaml`). Every policy denies by default in
both directions and allows only the traffic below.

**Ingress, all on the service port (3000):**

- From the ingress controller: any pod in namespace `ingress-nginx`. This is
  `peerSets.ingressController` in `values-<env>.yaml`. model-serving-svc does
  not get this rule; its policy is the reviewed CC-09 gateway policy and is
  unchanged.
- From named callers in the same namespace: pods labelled
  `app.kubernetes.io/name: <caller>`, listed in `allowFrom.workloads`. A
  workload is a caller when its code reads the service's URL variable
  (`<NAME>_SVC_URL`, or an alias such as `ALERTS_PROXY_URL` or
  `AIVO_MODEL_GATEWAY_URL`). Callers include the web pods: `web-learner`,
  `web-platform-admin` and `web-help-center`.
- Prometheus scrape: from `aivo-monitoring`, pods labelled
  `app.kubernetes.io/name: prometheus` (`metricsScrape`).

**Egress:**

- Cluster DNS: `kube-system`, pods labelled `k8s-app: kube-dns`, port 53 over
  UDP and TCP.
- Named callees in the same namespace on port 3000 (`allowTo.workloads`),
  derived the same way as callers.
- The named sets each service uses (`allowTo.egressSets`). Each set is defined
  once in `values-<env>.yaml`:

| Set | Allows | Evidence in the repo |
|---|---|---|
| `database` | db1 `10.0.0.1/32` on TCP 5432, plus CNPG pods `cnpg.io/cluster: aivo-<env>-pg` on 5432 | `docs/devops/server-inventory.json`; staging `DATABASE_URL` names db1 (Deploy — Staging #904); CNPG is the target in `infra/terraform/envs/<env>` |
| `redis` | db1 on 6380 and 6379 (production) or 6379 (staging), plus pods `app.kubernetes.io/instance: aivo-redis` on 6379 | `infra/hetzner/redis-recovery/README.md` (production recovery instance on 6380); `infra/terraform/modules/redis` |
| `nats` | pods `app.kubernetes.io/instance: nats` on 4222, plus `10.0.0.0/24` on 4222 | `infra/terraform/modules/nats`; the credential matrix records the broker only as `10.0.0.x:4222`, so the documented private subnet is allowed on that one port |
| `telemetry` | `monitoring`, pods `app.kubernetes.io/name: otel-collector`, on 4317 | `OTEL_EXPORTER_OTLP_ENDPOINT` in `values-<env>.yaml` (the same peer the gateway policy uses) |
| `objectStore` | namespace `aivo` on 9000 | `AWS_ENDPOINT_URL_S3` = `minio.aivo.svc.cluster.local:9000` (pod labels are not recorded, so the peer is the namespace) |
| `internet` | any public address on TCP 443; RFC 1918, CGNAT (100.64/10) and link-local ranges are excluded | third-party APIs: Stripe, Postmark, SendGrid, Twilio, APNs, FCM, Clerk, Google, Apple, Clever, ClassLink, Schoology, LLM providers, PagerDuty, Opsgenie, Slack |

Per service (production; staging has the same shape):

| Service | ingress-nginx | callers admitted | callees allowed | egress sets |
|---|---|---|---|---|
| admin-svc | yes | 5 | 10 | database, objectStore, telemetry, internet |
| ai-svc | yes | 13 | 10 | database, nats, objectStore, telemetry, internet |
| alerts-proxy-svc | yes | 14 | 1 | database, telemetry, internet |
| assessment-svc | yes | 7 | 8 | database, nats, objectStore, telemetry, internet |
| audit-svc | yes | 19 | 1 | database, objectStore, telemetry |
| billing-svc | yes | 8 | 4 | database, telemetry, internet |
| brain-svc | yes | 11 | 9 | database, telemetry |
| comms-svc | yes | 11 | 2 | database, nats, telemetry, internet |
| curriculum-svc | yes | 6 | 0 | telemetry |
| data-governance-svc | yes | 3 | 9 | database, objectStore, telemetry |
| engagement-svc | yes | 6 | 5 | database, nats, telemetry |
| family-svc | yes | 6 | 10 | database, nats, objectStore, telemetry |
| homework-svc | yes | 2 | 2 | database, objectStore, telemetry, internet |
| i18n-svc | yes | 2 | 1 | database, telemetry |
| identity-svc | yes | 23 | 7 | database, redis, objectStore, telemetry, internet |
| iep-svc | yes | 2 | 3 | database, nats, telemetry |
| integration-svc | yes | 10 | 6 | database, redis, telemetry, internet |
| learning-svc | yes | 8 | 15 | database, nats, objectStore, telemetry |
| mastery-svc | yes | 2 | 1 | database, telemetry |
| math-recognizer-svc | yes | 2 | 0 | telemetry |
| model-serving-svc | no | 2 | 1 | gateway policy (CC-09, unchanged) |
| problem-session-svc | yes | 3 | 2 | database, telemetry |
| recommendation-svc | yes | 7 | 5 | database, nats, telemetry |
| reports-svc | yes | 1 | 10 | database, redis, objectStore, telemetry |
| research-svc | yes | 2 | 2 | database, telemetry |
| responsible-ai-svc | yes | 4 | 1 | database, telemetry |
| science-solver-svc | yes | 1 | 0 | telemetry |
| speech-eval-svc | yes | 2 | 3 | database, telemetry |
| status-page-svc | yes | 5 | 16 | database, telemetry |
| subject-brain-svc | yes | 2 | 1 | database, telemetry |
| tenant-svc | yes | 4 | 1 | database, telemetry |
| tutor-svc | yes | 4 | 15 | database, nats, telemetry |

This change adds no policy to the web pods. They keep their current network
access, and the services admit them as named callers.

**Gates that hold this in place:**

- `scripts/ci/check-network-policy-edges.mjs` derives every caller-to-callee
  edge from code again and compares it with the rendered policies. It fails on
  a missing egress, a missing ingress, or an allowance that no code needs.
- `scripts/ci/k8s-validate.sh` renders every service with its per-env values,
  runs kubeconform on the output, and requires a NetworkPolicy and an
  ExternalSecret in each render.
- `scripts/ci/check-network-policy-render.mjs` still enforces the gateway's
  closed caller set.

## 2. Verify these facts first (on the cluster, read-only)

The policies are only as right as these facts. Anything marked `VERIFY` in
`values-<env>.yaml` must be confirmed before staging is enabled.

1. **NetworkPolicy is enforced at all.** k3s enforces NetworkPolicy through
   its built-in kube-router controller unless the server was started with
   `--disable-network-policy`. The repo does not record the k3s flags. Check
   them on aivo-app1 (`/etc/systemd/system/k3s.service` or
   `/etc/rancher/k3s/config.yaml`). If enforcement is disabled, the policies
   are inert: they do no harm, and they also give no protection.
2. **The ingress controller.** Run
   `kubectl get pods -A -l app.kubernetes.io/name=ingress-nginx -o wide` and
   read `.spec.hostNetwork`. The namespace must be `ingress-nginx`. If the
   controller runs with `hostNetwork: true`, its packets carry node addresses
   and the namespace peer never matches. In that case, add the node subnet
   (`- ipBlock: { cidr: 10.0.0.0/24 }`, from the server inventory) to
   `peerSets.ingressController` in both `values-<env>.yaml` files before
   enabling anything.
3. **The scraper and the collector.**
   `kubectl -n aivo-monitoring get pods --show-labels` must show
   `app.kubernetes.io/name=prometheus`.
   `kubectl -n monitoring get pods --show-labels` must show
   `app.kubernetes.io/name=otel-collector`.
4. **DNS.** `kubectl -n kube-system get pods -l k8s-app=kube-dns` must list
   the CoreDNS pods.
5. **Where the data plane actually is.** Print only host and port, never the
   URL:
   `kubectl -n <ns> exec deploy/identity-svc -- node -e 'for (const k of ["DATABASE_URL","REDIS_URL","NATS_URL"]) { const v = process.env[k]; if (v) { const u = new URL(v); console.log(k, u.hostname, u.port) } }'`.
   Each host must fall inside its set: 10.0.0.1, the CNPG `-rw` service,
   `aivo-redis-master`, `nats`, or the 10.0.0.0/24 subnet. If the NATS host is
   confirmed, narrow the `nats` set to that host's `/32`.
6. **MinIO.** `kubectl -n aivo get svc minio` must exist and serve on port 9000.

## 3. Staging first

1. Do the checks in §2 for `aivo-staging`.
2. Deploy staging as usual. Every service rolls with its policy, and readiness
   stays green whatever the policy does, because kubelet probes are exempt.
   Green readiness is therefore **not** evidence that the policies are right.
3. Observe drops. kube-router does not log dropped packets by default, so
   watch for their symptoms:
   - the staging smoke, E2E journey and agent-eval runs, which must stay as
     green as they were before the deploy;
   - service logs and metrics showing connect timeouts (`ETIMEDOUT`,
     `ECONNREFUSED`, `upstream connect error`) to a `*_SVC_URL` host, the
     database, Redis, NATS or a provider API;
   - Prometheus target health: every service target must stay `up`;
   - spot probes from a caller pod, for example
     `kubectl -n aivo-staging exec deploy/tutor-svc -- node -e 'fetch("http://identity-svc:3000/health").then(r => console.log(r.status))'`,
     and the same probe to a workload the caller must **not** reach, which
     should time out.
4. Soak for at least 48 hours, covering one scheduled job cycle (nightly
   jobs, reminders, report runs).
5. When a legitimate flow is dropped, fix it in code-backed values only. Add
   the edge to the caller's `allowTo.workloads` and the callee's
   `allowFrom.workloads`, in both environments, and the edge gate confirms
   the code names it. Never widen a rule to allow-all.

## 4. Production

1. Do the checks in §2 for `aivo-prod`. Pay particular attention to the Redis
   recovery instance on db1:6380 and the db1 Postgres host.
2. Approve the production promotion. Watch the same signals as in §3.3 for
   the first hour and through the first nightly cycle.

## 5. Trusted proxy ranges

Set this while you are on the cluster.
`IDENTITY_TRUSTED_PROXY_CIDRS` and `TRUSTED_PROXY_CIDRS` in
`values-<env>.yaml` are empty placeholders. The chart skips empty values, so
every service keeps its safe default: no proxy is trusted, and `request.ip` is
the socket peer.

The real ranges are the addresses of the immediate proxies: the ingress
controller pods, and the web BFF pods that forward `x-forwarded-for` (SEC-1).
The repo does not record them. The pod CIDR in the server inventory is marked
"k3s default — not overridden in repo". Find the ranges with
`kubectl get nodes -o jsonpath='{.items[*].spec.podCIDR}'`, plus the node
subnet if the controller runs with hostNetwork.

Set both variables only **after** the policies are enforced. Default-deny
ingress is what limits who can open a connection with a forged
`x-forwarded-for`. Never use `0.0.0.0/0`.

## 6. Rollback

- **One service:** set `networkPolicy.enabled: false` in
  `values-<env>-<service>.yaml` and redeploy that service
  (`scripts/deploy/deploy-from-manifest.sh --only <service>`). Helm deletes the
  NetworkPolicy object on the upgrade, and traffic is restored at once.
- **Emergency, no deploy possible:**
  `kubectl -n <ns> delete networkpolicy <service>` restores traffic until the
  next helm upgrade re-creates the policy. Record this break-glass action and
  follow it with the values change above.
- **Whole fleet:** set `enabled: false` in every per-service file. The shared
  `values-<env>.yaml` keeps `enabled: false` and only defines the sets.

## 7. Keeping it right

- **A service starts calling another one:** the edge gate fails until both
  per-service files carry the edge.
- **A service starts calling a new third-party API:** add `internet` to its
  `allowTo.egressSets`, or a narrower `ipBlock` set if the provider publishes
  its ranges.
- **A new Helm service:** create both per-service files with its secret block
  (`node scripts/ci/check-secret-scoping.mjs --suggest <service>`) and its
  policy block.
