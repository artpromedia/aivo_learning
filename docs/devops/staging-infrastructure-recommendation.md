# Staging Infrastructure & 5th-Server Recommendation

> Decision document for AIVO's principal DevOps engineer / infra architect.
> Companion data: [`server-inventory.md`](./server-inventory.md),
> [`environment-credential-matrix.md`](./environment-credential-matrix.md).

---

## TL;DR — Recommendation: **YES. Provision a 5th server for staging.**

```
Recommendation: Provision a 5th server for staging.

Reason:
- The current 4 servers are ALL production capacity: 1 dedicated PostgreSQL host
  (10.0.0.1) + 3 k3s nodes (1 single control-plane+app, 1 app, 1 ML-pinned).
- There is no spare node, no control-plane HA, and no DB replica.
- Staging is currently configured to run IN the production cluster (namespace
  aivo-staging) with networkPolicy OFF — i.e. LESS isolated than production.
- Staging must not share the production database, Redis, NATS, queues, object
  storage, secrets, or ingress. On the current flat vSwitch that isolation
  cannot be guaranteed.
- CI/CD already expects a staging gate (STAGING_KUBE_CONFIG, staging-certified
  markers) before production promotion; it deserves real, isolated capacity.
- A dedicated staging node sharply reduces the blast radius of migrations, Helm
  changes, and load tests.

Minimum 5th-server role:
- Single-node staging k3s (or a dedicated staging worker joined to a separate
  staging control-plane), namespace aivo-staging.
- Separate staging PostgreSQL (own instance/host), separate Redis + NATS.
- Separate object-storage bucket/prefix (aivo-staging-*).
- Staging-only secrets in Vault; email sink + Stripe TEST keys only.
- Own ingress hostnames (staging-*.aivolearning.com) and Cloudflare records.

Do NOT use the 5th server for production workloads unless staging is moved
elsewhere first.
```

This matches the default policy: *use a separate staging server unless the four
servers have clear spare capacity **and** staging can be fully isolated from
production data, secrets, queues, object storage, and ingress.* Here the four
servers are production capacity and full isolation is not currently achievable —
so the fifth server is **strongly preferred**.

---

## Why — evidence from the repository

| Finding | Evidence | Implication for staging |
|---|---|---|
| All 4 servers are production | `kustomization.yaml` ("3 bare-metal servers", "Database runs on Server 1 (10.0.0.1) — not in-cluster"); netplan control-plane on app1 | No idle host to absorb staging |
| Single control-plane | netplan `--node-ip=10.0.0.2 --advertise-address=10.0.0.2` only on app1 | Staging churn (CRDs, API load) endangers the prod API server |
| Single DB, no replica | DB on `10.0.0.1`, no replica manifest anywhere | Staging sharing the host risks the one production DB |
| Staging is in-cluster on the prod control-plane | `infra/helm/aivo-service/values-staging.yaml`: `replicaCount 2`, `autoscaling.enabled true` (min:1, max:3), `networkPolicy.enabled true` (permissive: allows `aivo-staging` + `kong` namespaces) | Even with NetworkPolicy on, staging shares the single k3s control-plane, PostgreSQL host `10.0.0.1`, Vault, Redis, NATS, and ingress with prod |
| Flat network, default CIDRs | vSwitch `10.0.0.0/24`; pod/service CIDRs are k3s defaults; not segmented | "Accidental prod DB access", "shared queues/secrets", "cross-env discovery" are all live |
| restore-verify writes to a "staging DB" | `backup-dr-secrets` keys `STAGING_DB_*`; daily pgBackRest restore-verify | A real staging app pointed at that DB would test against **production data** (COPPA/FERPA/SOC2 risk) |
| ML node is hard-pinned & full | `aivo.ai/workload=ml-heavy` nodeSelector on `aivo-ml1`; 6–8Gi pods | No ML headroom for a staging ML path |
| CI already gates on staging | `STAGING_KUBE_CONFIG`, `staging-certified-<sha>` markers in `deploy-staging.yml` | The pipeline is built around a staging environment that should be real and isolated |

There is likely **RAM headroom** on the 128GB app nodes, but the binding
constraint is **isolation + blast radius**, not raw memory. Co-locating staging
fails the isolation half of the test.

---

## Options considered

### Option A — Staging namespace on the existing 4 servers — **NOT recommended now**
Acceptable only if ALL of these hold. Current status in brackets:

- [ ] Production has clear spare CPU/RAM/disk headroom — *partial (RAM yes, CPU/limits overcommitted)*
- [ ] Staging has strict resource quotas — *not present*
- [ ] Separate staging database — *not guaranteed (same DB host 10.0.0.1)*
- [ ] Separate Redis / event bus — *not present*
- [ ] Separate object-storage bucket/prefix — *not configured*
- [ ] Separate secrets — *possible via Vault, not yet split*
- [ ] Separate ingress hostnames — *not configured*
- [ ] Staging cannot send real email / live billing — *not enforced*
- [ ] NetworkPolicies prevent cross-env access — **disabled in staging.yaml**
- [ ] CI/CD cannot deploy staging manifests into prod — *same cluster raises risk*
- [ ] Load tests will not run on prod capacity — *cannot guarantee on shared nodes*
- [ ] Team accepts shared-node blast radius — *decision required*

Too many unmet conditions. Only viable as a **temporary** functional-smoke
namespace with quotas + NetworkPolicies + separate backing services bolted on —
and even then not for migration or load testing.

### Option B — Add a 5th server as a dedicated staging node — **RECOMMENDED**
Fits because the four servers are production capacity, the cluster has no spare
or HA headroom, and staging needs its own DB/Redis/NATS and ingress. Shapes:

- **B1 (recommended): single-node staging k3s cluster** on the 5th server.
  Fully separate control-plane + workloads + (co-located) Postgres/Redis/NATS for
  staging. Cleanest isolation; its own kubeconfig is exactly what
  `STAGING_KUBE_CONFIG` should point at. Best blast-radius reduction per euro.
- **B2: dedicated staging worker joined to a separate staging control-plane** —
  more moving parts; only if you want staging to mirror multi-node scheduling.
- **B3: staging DB + test-services node**, apps still scheduled elsewhere — weaker;
  reintroduces cross-cluster coupling.

### Option C — More than one staging server — **later / enterprise**
Justified only when staging must mirror production HA (rolling deploys, failover,
ingress behavior) or run heavy load tests. For now, 1 node is enough for
functional + migration + smoke staging; revisit 2–3 nodes (and a **separate
managed/dedicated staging database**, not co-located) before enterprise rollout
or sustained load testing.

---

## Recommended 5th server — sizing, role, placement

| Attribute | Recommendation |
|---|---|
| **Role** | Dedicated **staging** — single-node k3s (Option B1). Never runs production. |
| **Sizing (start)** | 8 cores / 32–64GB RAM / NVMe ≥ 480GB. Staging runs `replicaCount 1`, HPA off, so it needs far less than prod. If staging must exercise an ML path, size RAM to the heaviest single ML pod (≥ 8GB free) or stub ML in staging. |
| **OS / k8s** | Same distro + k3s version as production (parity). |
| **Network** | Join the **same Hetzner vSwitch (VLAN 4000)** for private connectivity, **but** assign a distinct address (e.g. `10.0.0.5`) **and** firewall it so it **cannot reach** `10.0.0.1:5432` (prod Postgres) or prod node ports. Prefer a **separate vSwitch/VLAN** for staging if budget allows — strongest fence. |
| **Backing services** | Co-locate **staging** Postgres + Redis + NATS on this node (or a small managed instance). Never point staging at prod datastores. |
| **Object storage** | Separate bucket/prefix: `aivo-staging-*`. No access to `aivo-prod-*`. |
| **Secrets** | Separate Vault path/policies for staging; staging service tokens, JWT keypair, and `MFA_ENCRYPTION_KEY` distinct from prod. |
| **Providers** | Stripe **TEST** keys; Postmark **sandbox**; SMS `mock`; APNs **sandbox**; low-quota AI keys. |
| **Ingress / DNS** | `staging-app`, `staging-help`, `staging-admin`, `staging-api`.aivolearning.com via Cloudflare; own origin cert; Access policy for `staging-admin`. |
| **CI** | `STAGING_KUBE_CONFIG` → this node's kubeconfig. The existing staging gate + `staging-certified-<sha>` markers now run against real isolated infra. |
| **Quotas** | ResourceQuota + LimitRange on `aivo-staging` so a staging load test can't exhaust the node. |

---

## Migration path (incremental, no production disruption)

1. **Provision** the 5th server; install k3s (Option B1); join vSwitch with a
   distinct IP; apply firewall rules blocking access to prod DB/nodes.
2. **Stand up staging backing services** (Postgres/Redis/NATS) on the node; seed
   a **synthetic** dataset (never a prod copy unless DSAR-safe and approved).
3. **Create staging Vault path + policies**; populate staging-only secrets
   (TEST/sandbox providers). Wire External Secrets Operator on the staging node.
4. **Point CI** `STAGING_KUBE_CONFIG` at the new kubeconfig; create Cloudflare
   `staging-*` records + origin cert + Access policy for `staging-admin`.
5. **Deploy** via the existing `deploy-staging.yml`; run `pnpm env:check:staging`
   and `scripts/ci/secret-preflight.sh` (ENVIRONMENT=staging) first.
6. **Verify isolation**: from a staging pod, confirm `10.0.0.1:5432` is
   unreachable, prod buckets are denied, and prod service DNS does not resolve
   across clusters. Run `smoke-host-routing.sh --env staging`.
7. **Decommission the in-cluster `aivo-staging` namespace** from the production
   cluster once the dedicated node is green (removes the co-location risk).
8. **Document** the new node in `server-inventory.*` and flip the staging
   `networkPolicy` story to "separate cluster" in this doc.

---

## If the audit later shows real spare capacity + full isolation

If (and only if) `kubectl top nodes` shows durable CPU/RAM headroom **and** you
implement separate staging DB/Redis/NATS/bucket/secrets/ingress **and** enable
NetworkPolicies + ResourceQuotas, the fallback statement is:

> A 5th server is not mandatory immediately, but staging must be isolated through
> namespaces, secrets, resource quotas, network policies, and separate backing
> services. Provision a 5th server before load testing, migration testing, or
> enterprise rollout.

Given the current evidence (single control-plane, single DB, `networkPolicy:false`,
shared DB host, restore-verify writing to a "staging DB"), AIVO does **not** meet
that bar today — so the primary recommendation stands: **provision the 5th server.**
