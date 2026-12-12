# AIVO — 4-Server vSwitch Inventory & Network Review

> Reconstructed from the repository (`infra/hetzner/netplan/`,
> `infra/k8s/overlays/hetzner/kustomization.yaml`, `infra/helm/values/hetzner.yaml`,
> `infra/cloudflare/`). Items marked **CONFIRM** must be read from the Hetzner
> console and `kubectl get nodes -o wide` / `kubectl top nodes` — exact CPU/RAM/disk
> and the inferred private IPs are not declared in IaC.
> Machine-readable: [`server-inventory.json`](./server-inventory.json).

## 1. Topology at a glance

```
                         Cloudflare (DNS, Access, WAF, Origin Pulls)
                                        │  (Full-strict TLS, IP allowlist)
                                        ▼
                         ┌──────────────────────────────┐
                         │  aivo-app1  10.0.0.2 / 95.216.245.40
                         │  k3s control-plane + worker (role=app)
                         │  ingress-nginx · bastion · Vault · ESO
                         └──────────────┬───────────────┘
            Hetzner vSwitch (VLAN 4000) │  private 10.0.0.0/24
        ┌───────────────────────────────┼───────────────────────────────┐
        ▼                               ▼                               ▼
 db1 10.0.0.1                    aivo-app2 10.0.0.3*             aivo-ml1 10.0.0.4*
 PostgreSQL 16 (NOT in k3s)      k3s worker (role=app)          k3s worker (role=ml)
 single primary, no replica      ~128GB RAM                     ml-heavy pinned here
```
`*` private IPs for app2/ml1 are **inferred** from the .2 base and role labels — **CONFIRM**.

## 2. Server inventory

| # | Node | Public IP | Private IP | Role | k8s role | CPU / RAM (per repo hints) | Failure-domain note |
|---|------|-----------|------------|------|----------|----------------------------|---------------------|
| 1 | **db1 (Server 1)** | CONFIRM | `10.0.0.1` | **PostgreSQL primary** (dedicated, not in cluster) | none | i7-8700 class / **CONFIRM** | **Single DB host, no replica/HA** |
| 2 | **aivo-app1** | `95.216.245.40` | `10.0.0.2` | k3s **control-plane** + app worker + bastion | control-plane + worker (`role=app`) | 8+ cores / ~128GB | **Single control-plane** — API down if lost |
| 3 | **aivo-app2** | CONFIRM | `10.0.0.3*` | k3s app worker | worker (`role=app`) | 8+ cores / ~128GB | App capacity; HPA reschedules to app1 |
| 4 | **aivo-ml1** | CONFIRM | `10.0.0.4*` | k3s ML worker | worker (`role=ml`, `aivo.ai/workload=ml-heavy`) | i9-9900K class / **CONFIRM** | ml-heavy pods **hard-pinned** — cannot reschedule |

**Verdict on composition:** all four servers are **production**: 1 dedicated DB + 3 k3s nodes
(1 control-plane+app, 1 app, 1 ML). This is a **DB-plus-application-nodes** layout with a
**single control-plane** and **no DB replica**. There is **no spare node and no dedicated
staging capacity**.

## 3. vSwitch & network

| Property | Value | Source |
|---|---|---|
| Interconnect | Hetzner vSwitch, **VLAN id 4000** | netplan `vlans.eno1.4000` |
| Private subnet | **10.0.0.0/24** | netplan + kustomization |
| Flannel iface | `eno1.4000` | netplan comment (k3s `--flannel-iface`) |
| Pod CIDR | `10.42.0.0/16` (k3s default — **not** overridden in repo) | k3s default |
| Service CIDR | `10.43.0.0/16` (k3s default — **not** overridden in repo) | k3s default |
| DB private access | Postgres reached at `10.0.0.1:5432` over the vSwitch | kustomization |
| Edge | Cloudflare → origin; **Authenticated Origin Pulls** + IP allowlist; TLS secret `cloudflare-origin-tls` | infra/cloudflare/README.md |
| SSH / bastion | via `aivo-app1` (95.216.245.40) | netplan |

**Network isolation gaps for staging:** the cluster uses the default flat pod/service CIDRs and
`staging.yaml` ships with **`networkPolicy: false`**. A staging namespace on this cluster would
sit on the same pod network as production with no policy fence, and would reach the same
`10.0.0.1` Postgres host — so "accidental production DB access", "shared queues", "shared object
storage", "shared secrets", and "cross-environment service discovery" are all **live risks** if
staging is co-located without remediation.

## 4. Hostname → app/service routing

Source of truth: `ci/components.json` (`hostRouting` = live, `hostRoutingGaps` = ghost routes).

| Hostname | Backend | Status |
|---|---|---|
| `app.aivolearning.com` | **web-learner** (apps/web — learner/parent/teacher/therapist/caregiver **surfaces**) | LIVE (app exists) |
| `help.aivolearning.com` | **web-help-center** (apps/help-center) | LIVE (app exists) |
| `admin.aivolearning.com` | **web-platform-admin** (apps/platform-admin): Okta workforce SSO + host allowlist + CF-IP ingress allowlist + NetworkPolicy | LIVE (app exists) |
| `api.aivolearning.com` | backend services (`/api/v1/*`) | LIVE (ingress) |
| `ws.aivolearning.com` | realtime/websocket (messaging, notifications) | LIVE (ingress) |
| `aivolearning.com`, `www` | web-marketing | **GHOST — no app in repo** |
| `teacher.` `parent.` `district.` `author.` `creator.` `docs.` | web-teacher / web-parent / web-admin / web-author / web-creator / web-dev-portal | **GHOST — no app in repo** |
| `status.aivolearning.com` | status-page-svc | service exists; confirm ingress |

> **Finding (deployment integrity):** the hetzner ingress advertises many hosts whose backing
> app does not exist in the repo. The host-routing smoke gate (`scripts/smoke/smoke-host-routing.sh`)
> already **fails closed** if any ghost route answers as live. The role-specific "apps" named in
> the request (parent/teacher/therapist/caregiver/learner) are **role surfaces of `apps/web`**
> served at `app.aivolearning.com`, not separate deployables. Only **3 web apps** + mobile exist.
> The district/school-admin app (`district.aivolearning.com` → web-admin) is **not yet built**.

## 5. Capacity signals (what the repo shows)

- **Steady-state production requests** (Helm `hetzner.yaml`: replicaCount 2, HPA min 2/max 10,
  requests 100m CPU / 256Mi per pod): **30 backend services × 2 = ~60 pods ≈ 6 CPU / 15GB
  requested** at the floor, plus 3 web apps, Vault (3×250m), ESO, ClamAV (200m/1Gi),
  ingress-nginx, CoreDNS, monitoring. **Realistic floor ≈ 7–8 CPU / ~20GB across the 3 k3s nodes.**
- **Limits are heavily overcommitted**: the same services sum to **tens of CPU** in limits; under
  HPA scale-out (to 10 replicas) the cluster can request **30+ CPU / 75GB+** — which is where the
  128GB app nodes matter and where staging contention would bite.
- **ML node is special**: ml-heavy pods request up to 6Gi (limit 8Gi) and are **hard-pinned** to
  `aivo-ml1`. Little spare there.
- **CONFIRM with**: `kubectl top nodes`, `kubectl get hpa -A`, `kubectl describe nodes | grep -A5 Allocated`.

## 6. What to collect from the Hetzner console / cluster (not in repo)

1. Exact public IPs + names for app2 and ml1; confirm db1's name/IP/public IP.
2. CPU model, core count, RAM, disk type & size per server.
3. `kubectl get nodes -o wide` (roles, labels, taints), `kubectl top nodes` (live utilization).
4. PostgreSQL: version, HA/replica status, connection limits, current size.
5. vSwitch firewall rules, which ports are open between nodes and to the internet.
6. Whether `STAGING_KUBE_CONFIG` points at **this** cluster (a separate context/namespace) or a
   **different** cluster — this materially changes the staging isolation story.

→ Continue to [`staging-infrastructure-recommendation.md`](./staging-infrastructure-recommendation.md)
for the 5th-server decision.
