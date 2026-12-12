# Target CI/CD Architecture — AIVO Learning (Enterprise-Ready)

> **Status:** This is the **target/intended** design for the end-to-end release
> pipeline. It is the architecture the workstreams are implementing now. Where a
> workflow already exists today (`ci.yml`, `web-image.yml`, `help-center-image.yml`,
> `deploy-staging.yml`, `deploy-production.yml`, `reusable-deploy.yml`, `rollback.yml`,
> `sbom-sign.yml`, `codeql.yml`) it is called out as **(today)**. The remaining
> workflows (`build-artifacts.yml`, `migrations.yml`, `security.yml`,
> `infra-plan.yml`, `infra-deploy.yml`, `mobile-build.yml`, `mobile-release.yml`)
> are **(target)** — being added to extend the same invariants to all 34 components.

## 1. Overview

Every deployable AIVO component is declared once in **`ci/components.json`** — the
single source of truth. There are **34 components**:

- **26 Node services** (Fastify) built from `docker/Dockerfile.service`
- **4 Python services** — `ai-svc`, `brain-svc`, `curriculum-svc`, `mastery-svc`
  (FastAPI) built from `docker/Dockerfile.python-service`
- **3 web apps** — `web-learner` (apps/web), `web-help-center` (apps/help-center),
  `web-platform-admin` (apps/platform-admin)
- **1 mobile app** — `apps/mobile`, shipped via **EAS OTA — no container image**

Of these, **33 produce container images** under `ghcr.io/artpromedia/aivo-*`;
mobile is the sole non-containerized, non-required component.

Registry: **`ghcr.io`**, owner **`artpromedia`**, image prefix
**`ghcr.io/artpromedia`**. Environments: staging namespace **`aivo-staging`**
(kubeconfig secret `STAGING_KUBE_CONFIG`), production namespace **`aivo-prod`**
(kubeconfig secret `PRODUCTION_KUBE_CONFIG`). Cluster: K3s on Hetzner, fronted by
Cloudflare.

No workflow hard-codes a service list. Adding or removing a component means
editing `ci/components.json` only; the build matrix, release manifest, deploy
fan-out, smoke tests and host-routing verification all read from it.

## 2. Promotion chain (ASCII)

```
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ PULL REQUEST                                                                │
 │   ci.yml: verify (typecheck, lint, admin:separation, test, build,          │
 │           OpenAPI coverage)  + (target) docker/helm/k8s validation,        │
 │           no-stub gate, i18n, a11y                                          │
 │   security.yml (target): CodeQL, gitleaks, dependency-review,              │
 │           Trivy fs, IaC scan, kube policy, actions scan, SBOM validate     │
 │   infra-plan.yml (target): terraform plan only — NO apply                  │
 │   mobile-build.yml (target): Expo/EAS validate + preview build             │
 │   PRs CANNOT read production / Environment secrets.                         │
 └───────────────────────────────┬───────────────────────────────────────────┘
                                  │ merge to main (branch protection: required checks green)
                                  ▼
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ BUILD IMMUTABLE ARTIFACTS — build-artifacts.yml (target)                    │
 │   matrix over ci/components.json -> all 33 images                           │
 │   shared Dockerfiles -> tag sha-<commit> + @sha256 digest                   │
 │   per image: SBOM + provenance + Trivy CRITICAL (BLOCKING) + cosign sign    │
 │   emit release-manifest.json (schemaVersion 1)                              │
 └───────────────────────────────┬───────────────────────────────────────────┘
                                  │ publish manifest as workflow artifact
                                  ▼
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ DEPLOY STAGING — deploy-staging.yml  (env: staging, ns aivo-staging)        │
 │   consume release-manifest.json (resolve EXACT @sha256 per component)       │
 │   web apps   -> kustomize set image -> apply -> rollout status (health gate)│
 │   services   -> helm upgrade aivo-service --atomic (digest-pinned)          │
 │                                  │                                          │
 │                                  ▼                                          │
 │   STAGING MIGRATIONS — migrations.yml (target): advisory lock,             │
 │     backup verify, forward-only migrate, drift check, audit                 │
 │                                  │                                          │
 │                                  ▼                                          │
 │   STAGING SMOKE / E2E + HOST-ROUTING gate  (see §6)                         │
 │                                  │                                          │
 │                                  ▼                                          │
 │   on green: stamp staging-certified-<sha> marker on the exact digests       │
 └───────────────────────────────┬───────────────────────────────────────────┘
                                  │ (manual trigger of production with the same git_sha)
                                  ▼
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ DEPLOY PRODUCTION — deploy-production.yml  (env: production, ns aivo-prod)   │
 │   verify-promotion: sha-<commit> digest == staging-certified-<commit>       │
 │     digest for every built image  (FAIL CLOSED on missing/mismatch)         │
 │                                  │                                          │
 │                                  ▼                                          │
 │   PRODUCTION APPROVAL: GitHub Environment 'production' required reviewer     │
 │                                  │                                          │
 │                                  ▼                                          │
 │   BACKUP + MIGRATION READINESS: verify fresh backup, migrations.yml         │
 │     status/validate/dry-run, advisory lock                                  │
 │                                  │                                          │
 │                                  ▼                                          │
 │   PRODUCTION MIGRATIONS (forward-only; NO db:push --force in prod)          │
 │                                  │                                          │
 │                                  ▼                                          │
 │   DEPLOY SAME DIGESTS to aivo-prod  (NO rebuild)                            │
 │     web -> kustomize prod overlay ; services -> helm --atomic               │
 │                                  │                                          │
 │                                  ▼                                          │
 │   PRODUCTION SMOKE (non-destructive only)  +  host-routing gate             │
 │                                  │                                          │
 │                                  ▼                                          │
 │   RELEASE EVIDENCE: GitHub Deployment record + summary (commit, digests)    │
 └───────────────────────────────────────────────────────────────────────────┘

 ROLLBACK — rollback.yml (any time, fail-closed): K8s revision undo and/or
 digest re-pin to a prior staging-certified manifest. No partial green.
```

## 3. Principles

1. **Build once, promote by digest.** `build-artifacts.yml` builds each image
   exactly once into `sha-<commit>` + an immutable `@sha256` digest. Staging and
   production deploy the *same bytes*. `reusable-deploy.yml` already rejects any
   ref not pinned by `@sha256:` (no `:latest` reaches a cluster); helm deploys set
   `image.digest`. Production performs **no rebuild**.
2. **No production before staging.** `deploy-production.yml` fails closed unless a
   `staging-certified-<commit>` marker exists *and* resolves to the identical
   digest as `sha-<commit>` for every built image. The marker is a registry-native
   promotion gate with no external state.
3. **Fail loudly.** Every release-critical step (digest gate, `rollout status`,
   `helm --atomic`, migration, backup verify, preflight) exits non-zero on
   failure. No `|| true` / `continue-on-error` on a release operation. The only
   advisory step today is the i18n ICU parity check in `ci.yml`.
4. **Staging isolation.** Staging runs in its own namespace (`aivo-staging`) with
   its own kubeconfig and its own secrets. Staging must never reuse production
   secrets unless explicitly approved and documented (see
   `environment-secret-matrix.md`). PRs cannot reach Environment secrets at all.

## 4. Component → pipeline mapping

| Kind | Count | Build (build-artifacts.yml) | Deploy method | Chart / overlay | Migrations |
|---|---|---|---|---|---|
| node-service | 26 | `docker/Dockerfile.service`, arg `SERVICE_NAME` | `helm upgrade --atomic` | `infra/helm/aivo-service` | per-service (forward-only) |
| python-service | 4 | `docker/Dockerfile.python-service`, arg `SERVICE_NAME` | `helm upgrade --atomic` | `infra/helm/aivo-service` | per-service (forward-only) |
| webapp: web-learner | 1 | `apps/web/Dockerfile`, arg `APP_NAME=web` | `kustomize-web` | `infra/k8s/web/overlays/<env>` | n/a (web BFF uses service DBs) |
| webapp: web-help-center | 1 | `apps/help-center/Dockerfile`, arg `APP_NAME=help-center` | `kustomize-web` | `infra/k8s/web/overlays/<env>` | n/a |
| webapp: web-platform-admin | 1 | `apps/platform-admin/Dockerfile`, arg `APP_NAME=platform-admin` | `kustomize-overlay` | `infra/k8s/overlays/hetzner` | n/a |
| mobile | 1 | none (EAS OTA — no container image) | `eas` | n/a | n/a |

The generic Helm chart `infra/helm/aivo-service` carries the shared contract for
all 30 services: `/health` liveness/readiness/startup probes, `image.digest`
precedence over `image.tag` (render fails closed if neither set), non-root
read-only-rootfs security context, HPA, PDB, ServiceMonitor, and External Secrets.
Per-image deploy values pin `serviceName` + `image.digest` from
`release-manifest.json`.

## 5. Single-source-of-truth registry concept

`release-manifest.json` is the contract between the build stage and every deploy
stage. Schema (`schemaVersion: 1`):

```json
{
  "schemaVersion": 1,
  "commit": "<full-sha>",
  "ref": "refs/heads/main",
  "runId": "<github-run-id>",
  "registry": "ghcr.io/artpromedia",
  "builtAt": "<iso-8601>",
  "images": {
    "identity-svc":  { "repository": "ghcr.io/artpromedia/aivo-identity-svc", "tag": "sha-<commit>", "digest": "sha256:...", "kind": "node-service" },
    "ai-svc":        { "repository": "ghcr.io/artpromedia/aivo-ai-svc",       "tag": "sha-<commit>", "digest": "sha256:...", "kind": "python-service" },
    "web-learner":   { "repository": "ghcr.io/artpromedia/aivo-web-learner",  "tag": "sha-<commit>", "digest": "sha256:...", "kind": "webapp" }
  }
}
```

Deploy workflows never invent image references — they read `images.<component>.digest`
and pin it. Because the same manifest feeds staging and production, the bytes are
provably identical end to end. `mobile` is absent from `images` (no container).

## 6. Host routing, platform-admin / district separation, and the integrity gap

### Live host routing (`ci/components.json -> hostRouting`)

| Host | Component | Notes |
|---|---|---|
| `app.aivolearning.com` | `web-learner` | learner/parent BFF |
| `help.aivolearning.com` | `web-help-center` | help/support |
| `admin.aivolearning.com` | `web-platform-admin` | internal control plane |

`web-platform-admin` is the **internal** control plane. It is isolated from the
customer surface two ways: (1) the `ci.yml` **admin:separation** gate fails the
build if platform-admin routes/components/API imports leak into `web-learner` or
the two apps import each other; (2) at the edge, `admin.aivolearning.com` is
proxied by Cloudflare with an origin whitelist restricted to Cloudflare IPs and
caching disabled (`infra/cloudflare/platform-admin-edge.tf`). Sign-in is Okta
workforce SSO with a phishing-resistant ACR, the only sign-in gate (Cloudflare
Access was removed on 2026-12-12 by owner decision). The
customer-facing "district" admin surface is a *separate* concern from this
platform admin — see the host-routing gap below: `district.aivolearning.com`
(`web-admin`) has **no app in this repo**.

### Host-routing integrity gap (declared but unbacked)

`ci/components.json -> hostRoutingGaps` records **8 ingress hosts advertised in
`infra/k8s/overlays/hetzner/web-ingress.yaml` whose backend Service has NO
deployable app in this repo**:

| Host | Intended backend | Status |
|---|---|---|
| `aivolearning.com` | web-marketing | no app in repo |
| `www.aivolearning.com` | web-marketing | no app in repo |
| `teacher.aivolearning.com` | web-teacher | no app in repo |
| `parent.aivolearning.com` | web-parent | no app in repo |
| `district.aivolearning.com` | web-admin | no app in repo |
| `author.aivolearning.com` | web-author | no app in repo |
| `creator.aivolearning.com` | web-creator | no app in repo |
| `docs.aivolearning.com` | web-dev-portal | no app in repo |

This is a **deployment-integrity finding**: an ingress can advertise a public host
that resolves to a Service with zero healthy endpoints, producing a hard 503 for
real users while every deploy still reports green.

### How the host-routing smoke gate catches it

After every staging and production deploy, the **host-routing smoke gate** runs as
part of the smoke stage. It cross-checks the *advertised* ingress hosts against
the *deployable* components in `ci/components.json`:

- For each host in `hostRouting`, it asserts the backing Deployment exists, has
  ready endpoints, and answers its `health_endpoint` (e.g. `web-learner` →
  `/api/health`). A host with no ready backend **fails the gate**.
- For each host in `hostRoutingGaps`, the gate asserts the host is **not**
  advertised as live (no Service with ready endpoints) — i.e. it must not be
  silently serving 503s. If any of the 8 gap hosts is wired up without a backing
  deployment from this repo, the gate **fails the deploy** rather than letting a
  broken public host ship. Closing a gap means adding the component to
  `ci/components.json` (so it gets built, deployed, and health-checked) — not
  hand-editing the ingress.

This turns the integrity gap from an invisible runtime 503 into a loud, blocking
CI failure, consistent with the fail-loudly principle.
