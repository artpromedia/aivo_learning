# CC-05 — rendered-manifest validation (no cluster; kubeconform only)

Base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`. Tools: helm, kustomize,
kubeconform from `/root/.local/bin`. Nothing here was applied to a cluster —
every result is a **render + schema** check (`BLOCKED_REAL_ENV` for the live
cutover). The files in this directory are the exact snippets the mission
report hands to the orchestrator (`orchestratorActions`) because their
target files are owned by other missions/areas.

| File | Target (owner) | Command | Result |
|---|---|---|---|
| `ai-svc.values.cc05.yaml` | `infra/helm/aivo-service/values-{staging,production}-ai-svc.yaml` | `helm template ai-svc infra/helm/aivo-service -f infra/helm/aivo-service/values-production.yaml -f infra/helm/aivo-service/values-production-ai-svc.yaml -f docs/aivo-model-program/evidence/cc-05/k8s/ai-svc.values.cc05.yaml --set serviceName=ai-svc --set image.repository=ghcr.io/artpromedia/aivo-ai-svc --set image.digest=sha256:000…0 -n aivo-prod \| kubeconform -strict -ignore-missing-schemas -summary` | `7 resources - Valid: 5, Invalid: 0, Errors: 0, Skipped: 2`; rendered Deployment carries `serviceAccountToken: {audience: model-serving:invoke, expirationSeconds: 600, path: model-serving-invoke}`, `AIVO_WORKLOAD_TOKEN_FILE=/var/run/secrets/aivo/workload-identity/model-serving-invoke`, `serviceAccountName: ai-svc` (⇒ subject `system:serviceaccount:aivo-prod:ai-svc`) |
| `model-serving-svc.values.cc05.yaml` | `infra/helm/aivo-service/values-{staging,production}-model-serving-svc.yaml` (CC-09) | same recipe with `-f values-production-model-serving-svc.yaml -f …/model-serving-svc.values.cc05.yaml --set serviceName=model-serving-svc` | `10 resources - Valid: 8, Invalid: 0, Errors: 0, Skipped: 2`; env `MODEL_SERVING_AUTH_MODE`, `MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC`, `MODEL_SERVING_WORKLOAD_TRUST_FILE` and the `model-serving-workload-trust` ConfigMap volume rendered; CC-09/10's `node scripts/ci/check-network-policy-render.mjs` (self-test + run) still `PASS: total=0` |
| `model-serving-workload-trust.configmap.example.yaml` | new object in the gateway namespace (operator-generated) | `kubeconform -strict …`; `trust.json` parsed by `workload_identity.parse_trust_document` (2 issuers, both `jwksFile`, 5 grants — canonical digest in `artifact-digests.json`) | valid; `jwks.json` **and** `github-jwks.json` are **empty on purpose** — the gateway refuses to boot on them (`PROD-AUTH-TRUST-INVALID`); they are populated from `kubectl get --raw /openid/v1/jwks` and `curl …/.well-known/jwks` (the CI issuer is mirrored because CC-09's NetworkPolicy leaves the gateway no egress — review P2) |
| `training-campaign-job.cc05.yaml` | `infra/k8s/training-campaign-job.yaml` | `kubeconform -strict -ignore-missing-schemas -summary` | `Valid: 2` (ServiceAccount + Job); projected token audience `model-serving:campaign.run`, `serviceAccountName: training-campaign-runner`, `AIVO_WORKLOAD_TOKEN_FILE` |
| `platform-admin.cc05.patch.yaml` | `infra/k8s/web/platform-admin/base/kustomization.yaml` (`patches:`) | scratch kustomization = real `overlays/production` + this patch, `kustomize build --load-restrictor LoadRestrictionsNone` → kubeconform | `4 resources - Valid: 4`; two projected sources (`model-serving:read`, `model-serving:program.govern`) in the rendered Deployment |

Skipped resources in the Helm renders are the chart's `helm.sh/hook` test
pod / ServiceMonitor kinds kubeconform has no schema for (`-ignore-missing-schemas`),
identical to `scripts/ci/k8s-validate.sh`.

Grants in the example trust document use the subjects these renders produce:
`system:serviceaccount:aivo-prod:ai-svc`, `system:serviceaccount:aivo-prod:web-platform-admin`
(verify the platform-admin namespace on the live cluster: the base manifest
carries no namespace and the overlay sets it), `system:serviceaccount:aivo-ml:training-campaign-runner`,
`system:serviceaccount:aivo-prod:ops-alerts` (kill-switch automation; grant only
if that identity exists), and the GitHub OIDC environment subject for the
release pipeline. Operators must confirm each subject with
`kubectl -n <ns> get sa` before publishing the ConfigMap.
