# Production cutover checklist

The first production deploy is genuinely riskier than a normal rollout, for one
reason: **staging being green does not validate production.** Staging runs
`NODE_ENV=staging`, which keeps every production fail-fast guard dormant.
Production turns them all on at once. If a required secret is missing, the pod
does not misbehave — it refuses to start.

Work top to bottom. Every step is idempotent. Do not skip step 5.

---

## 0. Prerequisite: staging must be green

`Deploy — Staging` must have succeeded for the commit you intend to promote —
`deploy`, `certify`, `deploy-backend`, and `smoke-backend` all passing. Production
refuses any digest that staging has not stamped `staging-certified-<sha>`.

---

## 1. Create the `production` GitHub Environment  *(you — GitHub UI)*

It does not exist yet, so `deploy-production.yml` cannot authenticate.

- Settings → Environments → **New environment** → `production`
- Add **Required reviewers** (at least one human). This is the last human gate
  before a deploy touches learner data.
- Add the environment secret **`PRODUCTION_KUBE_CONFIG`** = base64 of the prod
  kubeconfig:
  ```bash
  base64 -w0 ~/.kube/prod-config
  ```

Verify: `gh secret list --env production` lists `PRODUCTION_KUBE_CONFIG`.

---

## 2. Provision the NATS broker  *(you — one command per namespace)*

Five services (`comms`, `family`, `learning`, `recommendation`, `tutor`) call
`assertRealtimeBusReady()` at boot. Under `NODE_ENV=production` the realtime bus
**refuses** to fall back to a pod-local emitter and throws, because a silent
fallback loses every cross-service event while health probes stay green.

**Without this, those five pods crash-loop.**

```bash
kubectl apply -k infra/k8s/base/nats -n aivo-prod
kubectl -n aivo-prod rollout status deploy/nats
```

Also apply it to staging so staging actually exercises the real path:

```bash
kubectl apply -k infra/k8s/base/nats -n aivo-staging
kubectl -n aivo-staging rollout status deploy/nats
```

`NATS_URL` is injected by the chart (`infra/helm/aivo-service/values-<env>.yaml`),
not by a Secret — an in-cluster URL is not a secret.

> If the cluster cannot pull `nats:2.10-alpine` from Docker Hub, mirror it to
> `ghcr.io/artpromedia/nats` and update the image in `infra/k8s/base/nats/nats.yaml`.

---

## 3. Provision the boot-blocking secrets  *(you — one command)*

```bash
bash scripts/ops/provision-prod-secrets.sh production
```

It generates and merges the self-generatable secrets into `aivo-common-env`
(JWT RS256 keypair, `AUTH_SECRET`, `COOKIE_SECRET`, `INTERNAL_SERVICE_TOKEN`/`_KEY`,
`INTERNAL_AI_TOKEN`, `LTI_SESSION_SECRET`, `MFA_ENCRYPTION_KEY`,
`SURFACE_COOKIE_SECRET`, `SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY`).

It is **rotation-safe**: a key is written only if it is absent or still a known
dev placeholder. An existing real value is never overwritten — rotating
`JWT_PRIVATE_KEY` or `COOKIE_SECRET` would invalidate every live session. It
prints secret *names* and a status token only; no value is ever echoed. It does
not restart anything.

It then lists what it **cannot** mint. You must supply these into
`aivo-common-env` yourself:

| Secret | Consequence if missing |
|---|---|
| One of `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY` | ai-svc will not boot |
| `POSTMARK_API_TOKEN` | comms-svc will not boot |
| `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGINS` | identity-svc will not boot |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, price IDs | checkout fails at first use |
| `REDIS_URL` | durability degrades to in-memory |
| `EVIDENCE_S3_BUCKET` | SOC2 evidence cron fails at first run |
| `TWILIO_*` | only if `SMS_PROVIDER=twilio` |

platform-admin reads a **separate** secret, `web-platform-admin-secrets`
(`CF_ACCESS_AUD`, `PLATFORM_SESSION_KEY`, `JWT_PUBLIC_KEY`). `CF_ACCESS_AUD` comes
from `terraform output platform_admin_access_aud`.

---

## 4. Provision the web database  *(you — one command)*

The web BFF owns its own schema and migration journal. Pointing it at the platform
services' database makes the two migrators collide (`relation "learners" already
exists`) and `/api/health` 503s forever.

```bash
bash scripts/ops/provision-web-db.sh production
```

The production deploy also runs this automatically if `aivo-web-env` is absent.

---

## 5. Run the fail-closed preflight — **do not skip**  *(you)*

```bash
bash scripts/ops/provision-prod-secrets.sh production --check
```

It must print `PREFLIGHT: PASS`. It fails closed if any boot-blocking secret is
missing or still a placeholder, or if the NATS broker is absent. This is the check
that turns "the deploy crash-looped and I had to read pod logs" into "the deploy
never started."

---

## 6. Deploy

Run **Deploy — Production** (`workflow_dispatch`) with the `git_sha` you certified
in staging. It will:

1. `verify-promotion` — refuse any digest without a matching `staging-certified-<sha>`.
2. Wait for your environment reviewer approval.
3. Deploy web-learner, help-center, **and platform-admin** (each rollout fail-closed).
4. Deploy the ~30 backend services by digest via helm.
5. Smoke: in-cluster health for every component, then host routing (**blocking in
   production**).

---

## 7. Abort criteria

Stop and roll back if any of these appear:

- Any pod in `CrashLoopBackOff` — almost certainly a missing secret from step 3.
  Check which: `kubectl -n aivo-prod logs deploy/<svc> --previous | head -30`.
- `ImagePullBackOff` on platform-admin → the `ghcr-canary` pull secret is missing
  in `aivo-prod`.
- Rollout timeout → the deploy prints pod events, container logs, and the
  `/api/health` body automatically. Read those before retrying.

Rollback: `.github/workflows/rollback.yml`, or
`bash scripts/rollback/rollback-from-manifest.sh`.

---

## Known accepted risks (decide deliberately, before real learner data)

These are **not** bugs and nothing above fixes them. They are the audit's standing
infrastructure findings:

- **No database HA.** A single Postgres primary, no replica. Recovery from a host
  loss is restore-from-backup (pgBackRest is configured, with a daily
  restore-verify job).
- **No control-plane HA.** A single k3s control-plane node.
- **Staging shares the production cluster and database host.** A staging incident
  can affect production, and the staging gate that certifies production runs
  against prod-shared backing services.

Each is a business-risk decision, not a blocker a script can clear.
