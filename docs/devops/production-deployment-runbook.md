# Production Deployment Runbook

> **Status (2026-06-26):** The canonical CD pipeline is **implemented and
> statically validated** for the two CI-built frontends (`web-learner`,
> `web-help-center`). It is **not yet executed against a live cluster** — that
> requires the environment secrets and kubeconfig below and is the one remaining
> blocked verification. Backend services are out of scope until they gain their
> own image-build workflows.

## Pipeline (implemented workflows)

```
web-image.yml / help-center-image.yml        (build once: sha-<commit> + digest + SBOM + provenance + Trivy gate)
        │
        ▼  Deploy — Staging  (deploy-staging.yml)   [auto on image build, or manual]
        ├─ resolve immutable digest of sha-<commit>
        ├─ reusable-deploy.yml -> kustomize pin @digest -> apply -> rollout status (health gate, fail closed)
        └─ on success: stamp staging-certified-<commit> marker on the exact digest
        │
        ▼  Deploy — Production  (deploy-production.yml)   [manual, environment: production]
        ├─ verify sha-<commit> digest == staging-certified-<commit> digest  (fail closed if missing/mismatch)
        ├─ production Environment approval (required reviewer)
        ├─ reusable-deploy.yml -> deploy the SAME digest to aivo-prod -> rollout status (fail closed)
        └─ record GitHub deployment marker + release summary
```

### Why this satisfies the release-engineering invariants

- **Build once, promote the digest.** Production resolves the same `sha-<commit>`
  digest staging deployed; `reusable-deploy.yml` rejects any ref not pinned by
  `@sha256:` (no `:latest` reaches a cluster).
- **No production before staging.** `deploy-production.yml` fails closed unless a
  `staging-certified-<commit>` marker exists *and* resolves to the identical
  digest — a registry-native promotion gate with no external state.
- **Fail closed.** Every release-critical step (`rollout status`, digest gate,
  preflight) exits non-zero on failure; there is no `|| true` / `continue-on-error`
  on a release op.
- **Gated.** The deploy job binds to the `production` GitHub Environment, so the
  required reviewer approves before any cluster mutation.

## One-time setup required to execute

| Item | Where | Notes |
|---|---|---|
| `STAGING_KUBE_CONFIG` | repo or `staging` env secret | base64 kubeconfig, namespace-scoped to `aivo-staging` |
| `PRODUCTION_KUBE_CONFIG` | **`production` environment** secret | base64 kubeconfig, scoped to `aivo-prod`; never a repo secret |
| `production` GitHub Environment | Settings → Environments | required reviewer(s); deployment branch rule = `main` |
| `staging` GitHub Environment | Settings → Environments | optional reviewer |
| Namespaces | cluster | `kubectl create namespace aivo-staging aivo-prod` |
| GHCR pull secret | both namespaces | `ghcr-pull-secret` for private image pulls |

## Manual promotion

1. Confirm `Deploy — Staging` succeeded for the commit (marker tag exists).
2. Run **Actions → Deploy — Production → Run workflow**, input the `git_sha`.
3. Approve the `production` environment prompt.
4. Watch `reusable-deploy` rollout status; on green, the GitHub deployment marker
   is recorded automatically.

## Database migrations

`packages/db/src/migrate.ts` applies **versioned, journaled Drizzle migrations**
and exits non-zero on failure. When backend-service CD is added, the migration
job must call it directly (never `db:push`), wrapped in a Postgres advisory lock
with lock + statement timeouts and a backup-verify preflight, using
expand-and-contract for breaking changes.
