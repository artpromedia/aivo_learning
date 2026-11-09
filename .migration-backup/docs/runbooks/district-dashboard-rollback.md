# District dashboard — production rollback

**Scope:** rolling back a production release that broke the district-admin
dashboard (`/admin`) or its owning backend (`admin-svc`), and proving the
rollback restored service. Written for the on-call operator mid-incident.

**Companions:** `docs/runbooks/district-dashboard-outage.md` (diagnosis
first — know WHICH failure class you have before rolling anything),
`docs/runbooks/district-fault-injection.md` (the certification matrix and
alert map), `docs/runbooks/district-overview-scale.md` (read-path
operations; a database incident usually needs §1 there, not a rollback).

---

## 0. Decide whether rollback is the right lever (60 seconds)

Match the firing alert to the lever — rolling back on the wrong class wastes
the incident's best minutes:

| Signal | Class | Right lever |
|---|---|---|
| `DistrictCapabilityMissing` / smoke route probe red (404s) | Deploy shipped without the routes / flags | **Roll back admin-svc** (§2) — or fix the flag mount and roll forward if the cause is config, per outage runbook §4 |
| `DistrictFeatureDisabledInProduction`, no deliberate kill on record | Config regression (flag flipped) | **Config fix** (§4), not an image rollback |
| `DistrictRouteRegistrationMismatch` | Build/boot defect on a serving pod | **Roll back admin-svc** (§2) |
| `DistrictContractMismatch` | Web/admin-svc release-train skew | Roll back whichever side moved LAST (§2/§3) — restore the matched pair |
| `DistrictServingStale` / `DistrictSnapshotAgeHigh` | Database incident; LKG is working | NOT a rollback — database triage (`district-overview-scale.md` §1) |
| `DistrictOverviewLatencyP95High` after a deploy | Query-plan or code regression | **Roll back admin-svc** (§2); keep the plans (`docs/perf/district-overview-benchmark.md`) for the review |

## 1. Preconditions

- You know the LAST-GOOD commit: the newest commit whose **Deploy —
  Production** run went fully green (deploy-backend + smoke-backend). The
  deployments list in the repo's Environments view, or
  `helm history aivo-admin-svc -n aivo-prod`, names it.
- Production access: `PRODUCTION_KUBE_CONFIG` holders, or the **Rollback**
  workflow (preferred — it binds the `production` Environment approval).

## 2. Backend rollback (admin-svc)

Preferred — the audited path (GitHub → Actions → **Rollback**):

- `environment: production`, `target: none`, `components: all`
- `to_run_id`: the Build & Publish run id of the last-good commit
  (omit to `kubectl rollout undo` to the previous ReplicaSet).

Manual equivalent (break-glass, record everything in the incident doc):

```bash
kubectl -n aivo-prod rollout history deploy/admin-svc
kubectl -n aivo-prod rollout undo deploy/admin-svc          # previous revision
# or pin an exact digest:
kubectl -n aivo-prod set image deploy/admin-svc admin-svc=ghcr.io/artpromedia/aivo-admin-svc@sha256:<last-good>
kubectl -n aivo-prod rollout status deploy/admin-svc --timeout=180s
```

The rollout gate is real now: pods only Ready when `/ready` passes its nine
named checks (database, schema, **migration floor**, **district routes
registered**, **capability vs web parity**, …) — a rolled-back image that
cannot serve the district dashboard will refuse to become Ready rather than
serve 404s.

**Migration-floor caveat:** admin-svc's readiness pins the 0231 read-model
migration. Rolling back to an image OLDER than 2026-08 (pre-0231) keeps
readiness green (migrations are forward-compatible), but rolling back the
DATABASE is never part of this runbook — migrations roll forward only;
`migrations.yml` owns any reviewed down-path, and the LKG snapshot tables it
would drop hold customers' stale-serving coverage.

## 3. Web rollback (apps/web)

Only when the web side shipped the break (contract skew, a broken dashboard
render): **Rollback** workflow with `target: web-learner`,
`components: none`, same `to_run_id` discipline. Web and admin-svc ship the
shared `@aivo/admin-contracts`; after any single-sided rollback re-check
`DistrictContractMismatch` — if it keeps firing you restored an unmatched
pair and must roll the other side to the same commit.

## 4. Config rollback (flags — no image involved)

The 2026-08 class. The kill switch and its parity are config:

```bash
kubectl -n aivo-prod get configmap aivo-enterprise-flags -o yaml   # look at AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE
# Restore the committed state (never hand-edit values into drift):
git -C infra/k8s show origin/main:infra/k8s/.../aivo-enterprise-flags.yaml | kubectl -n aivo-prod apply -f -
kubectl -n aivo-prod rollout restart deploy/admin-svc              # env is read at boot
```

Web console parity: `aivo-web-flags` must agree — enabled together or dark
together. A deliberate kill stays typed (503 `feature_disabled`), never a
404; leave the kill switch ON only with the web console dark and an
incident record naming who decided.

## 5. Prove the rollback worked (do not skip)

```bash
# 1. Readiness with the deep checks:
kubectl -n aivo-prod exec deploy/admin-svc -- wget -qO- http://127.0.0.1:8080/ready | jq .

# 2. The exact outage signature, from inside the cluster:
kubectl -n aivo-prod run probe --rm -i --image=curlimages/curl --restart=Never -- \
  curl -s -o /dev/null -w '%{http_code}\n' \
  "http://admin-svc.aivo-prod.svc.cluster.local:8080/admin/districts/route-probe/overview?period=7d"
#    → MUST be 401/403 (route present, auth refused). 404 = still broken.

# 3. The certified smoke (the same gate deploys run):
bash scripts/smoke/smoke-all.sh --manifest release/release-manifest.json --env production
```

Then watch 15 minutes of `district-overview` Grafana
(`infra/grafana/district-overview.json`): capability_missing at zero,
p95 under threshold, stale-serving decaying to zero, readiness probes
passing. A customer-visible check of `/admin` (real district tenant) closes
the loop: header identity, live values, no incident banner.

## 6. Aftermath

- The incident review runs the fault-injection matrix
  (`district-fault-injection.md` §3) against the ROLLED-BACK build to prove
  the certified behaviors held, and against the broken build to name which
  gate should have caught it. A gap there is a P1 on the certification
  itself.
- Re-promotion of a fixed build goes through the FULL path — staging
  certification, fixture probe, smoke, approval. No fast lane exists after
  an incident; that is by design.
