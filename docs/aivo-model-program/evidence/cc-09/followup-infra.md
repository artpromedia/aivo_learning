# CC-09 / CC-05 / CC-07 / CC-10 — infra & config follow-ups (items 1–9)

Base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch head at the time of
this pass: `debeb0e59f5bbc5754b346336b3115e50a07f3c0`). UTC window
2026-09-02T00:05Z → 2026-09-02T00:25Z. Tools: helm, kustomize, kubeconform,
actionlint (`/root/.local/bin`), node v22, python 3.11. No cluster was
contacted: every result below is a render/schema/lint/unit proof.
Nothing here was committed (orchestrator commits per the changed-file list).

| # | Item (source report) | Files | Gate / command | Result |
|---|---|---|---|---|
| 1 | CC-05: ai-svc projected token (audience `model-serving:invoke`, 600 s, path `model-serving-invoke`, mounted RO at `/var/run/secrets/aivo/workload-identity`) + `AIVO_WORKLOAD_TOKEN_FILE` | `infra/helm/aivo-service/values-{staging,production}-ai-svc.yaml` (existing files extended; chart's `tmp`/`cache` list entries repeated because Helm replaces lists) | `helm template ai-svc infra/helm/aivo-service -f values-<env>.yaml -f values-<env>-ai-svc.yaml --set serviceName=ai-svc --set image.repository=… --set image.digest=sha256:0…0 -n <ns> \| kubeconform -strict -ignore-missing-schemas -summary` | staging + production: `7 resources – Valid: 5, Invalid: 0, Errors: 0, Skipped: 2` (the 2 skipped are the chart's helm-test Pod / ServiceMonitor kinds, as in k8s-validate.sh); rendered Deployment carries `serviceAccountName: ai-svc`, env `AIVO_WORKLOAD_TOKEN_FILE=/var/run/secrets/aivo/workload-identity/model-serving-invoke`, projected `serviceAccountToken {audience: model-serving:invoke, expirationSeconds: 600, path: model-serving-invoke}`, `defaultMode: 288` |
| 2 | CC-05: gateway auth posture on CC-09's values files | `infra/helm/aivo-service/values-{staging,production}-model-serving-svc.yaml` — env `MODEL_SERVING_AUTH_MODE=dual`, `MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC=2026-10-01T00:00:00Z` (PLACEHOLDER; `config_validator._check_auth` refuses an unparseable/naive value or one > 30 days out with `PROD-AUTH-DUAL-SUNSET`, so the operator sets the real value at cutover and a stale one fails closed via `static-token-sunset`), `MODEL_SERVING_WORKLOAD_TRUST_FILE=/var/run/aivo/workload-trust/trust.json`; `volumeMounts`/`volumes` with the `model-serving-workload-trust` ConfigMap (operator-generated; no trust/JWKS content committed). CC-09's `networkPolicy`, `podSecurityContext`, probes, allowlist and `conformanceTest` blocks untouched | same recipe with `serviceName=model-serving-svc`; `node scripts/ci/check-network-policy-render.mjs`; `bash scripts/ci/k8s-validate.sh` | staging + production: `10 resources – Valid: 8, Invalid: 0, Errors: 0, Skipped: 2`; the three env vars and the `workload-trust` ConfigMap volume render; render gate `PASS: total=0` (self-test PASS); k8s-validate `all deploy targets render and pass kubeconform` |
| 3 | CC-07: brain-svc needs `AI_SVC_URL` (+ optional `AIVO_PLAYGROUND_BUDGET_TENANT`) | NEW `infra/helm/aivo-service/values-{staging,production}-brain-svc.yaml` (chart convention `values-<env>-<name>.yaml`, auto-picked by `scripts/deploy/deploy-from-manifest.sh`): `AI_SVC_URL: http://ai-svc:3000` (= `infra/k8s/web/base/svc-urls-configmap.yaml`), `AIVO_PLAYGROUND_BUDGET_TENANT: operator-playground` | helm template + kubeconform as above with `serviceName=brain-svc` | staging + production: `7 resources – Valid: 5, Invalid: 0, Errors: 0, Skipped: 2`; both env vars render. Provider keys / `AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS`: NOT present in any brain-svc env block (nothing to remove). `ANTHROPIC_API_KEY`/`OPENAI_API_KEY` still reach brain-svc only through the FLEET-WIDE `externalSecrets.data` list in `values-<env>.yaml` (rendered into every service's ExternalSecret) — a per-service override would have to duplicate the whole list (Helm replaces lists) and drift silently; recorded as a HOLD for the Helm/ESO owner rather than done here |
| 4 | CC-05 + CC-09: training runner identity + gateway URL | `infra/k8s/training-campaign-job.yaml` replaced with `docs/aivo-model-program/evidence/cc-05/k8s/training-campaign-job.cc05.yaml` (dedicated `ServiceAccount training-campaign-runner`, `serviceAccountName`, `automountServiceAccountToken: false`, projected token audience `model-serving:campaign.run`, `AIVO_WORKLOAD_TOKEN_FILE`) AND `AIVO_MODEL_PROGRAM_URL=http://model-serving-svc.aivo-staging.svc.cluster.local:3000/api/model-serving` (comment: `aivo-prod` in production; namespace `aivo` and port 80 were wrong) | `kubeconform -strict -ignore-missing-schemas -summary infra/k8s/training-campaign-job.yaml`; render gate (reads this file as the runner caller); `node --test scripts/ci/__tests__/check-network-policy-render.test.mjs` | `2 resources – Valid: 2` (ServiceAccount + Job); render gate PASS with `rendered caller training-campaign-runner (staging/production): 1 pod template(s) in aivo-ml`; node test 21/21 after a one-line fix in the test (it took the FIRST document as the Job; now selects by `kind: Job`) |
| 5 | CC-09: `MODEL_SERVING_SVC_URL` delivery | `infra/k8s/web/base/svc-urls-configmap.yaml` (+`MODEL_SERVING_SVC_URL: http://model-serving-svc:3000`), `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml` ConfigMap patch (+`http://model-serving-svc.aivo-prod.svc.cluster.local:3000`, FQDN form like its siblings). The cc-05 `patches:` block / `platform-admin.cc05.patch.yaml` in the base kept | `kustomize build infra/k8s/web/platform-admin/overlays/{staging,production} \| kubeconform …`; same for `infra/k8s/web/overlays/{staging,production}` | platform-admin staging + production `4 resources – Valid: 4`; production ConfigMap carries the key; web overlays `8/7 resources – Valid`, key present via the base ConfigMap |
| 6 | CC-10 P1: startup-gate inputs wired | `infra/k8s/model-serving/inference-replicas.yaml` (BOTH `startup-validation` init containers: `--manifest-digest=$(AIVO_MODEL_MANIFEST_DIGEST)`, `--snapshot-document=/etc/aivo/snapshot.approved.json`, `--required-approval-state=approved_for_adaptation`; env `AIVO_MODEL_MANIFEST_DIGEST` from `aivo-ali-binding-{a,b}` key `manifestDigest`; RO mount `snapshot-approval` at `/etc/aivo` from ConfigMap `aivo-ali-snapshot-approval-{a,b}` items `snapshot.approved.json`); `infra/k8s/model-serving/model-cache.yaml` (`manifestDigest: sha256:0…0` on both binding ConfigMaps — the repo's all-zero UNRESOLVED marker; the gate fails `manifest-digest-mismatch` until a real snapshot is bound, BLOCKED semantics kept); `ml/tests/test_startup_gate_deploy_wiring.py` strict `xfail` marker deleted (it XPASSes now) + docstring; `scripts/ci/check-model-serving-manifests.mjs` NEW rule `STARTUP-GATE-UNWIRED` (`startupGateWiringIssues` mirrors `gate_wiring_issues`: three flags, `$(ENV)` defined or `sha256:` pinned, state `approved_for_adaptation`, absolute path outside `/models`, RO mount, configMap/secret volume) + 7 self-test cases (wired control clean; unwired, wrong state, doc inside mirror, writable mount, emptyDir volume, undefined digest env all detected) | `cd ml && python -m pytest -q tests/test_startup_gate_deploy_wiring.py`; `node scripts/ci/check-model-serving-manifests.mjs --self-test && node scripts/ci/check-model-serving-manifests.mjs`; planted defect on the REAL file (replica b without `--snapshot-document`, then byte-identical restore); `kustomize build infra/k8s/overlays/model-serving/{staging,production} \| kubeconform`; `node scripts/ci/check-network-policy-render.mjs` | ml test `17 passed` (was 16 passed, 1 xfailed); gate self-test PASS, gate `PASS: total=0` (26 manifests, 3 RunPod configs); planted file → `FAIL: total=1 … (STARTUP-GATE-UNWIRED) … aivo-ali-inference-b:missing-flag:--snapshot-document`, restored digest identical, gate PASS again; plane overlays `17 resources – Valid: 17` each; render gate PASS |
| 7 | CC-09: workflow manifest glob | `.github/workflows/model-runtime-qualification.yml` — `Path("infra/k8s/model-serving").rglob("*.yaml")` | `actionlint .github/workflows/model-runtime-qualification.yml`; the step's Python run locally | actionlint clean; local run parses 5 files / 22 documents including `conformance/netpol-conformance-job.yaml: 4 document(s)` (previously not scanned) |
| 8 | CC-09: stale manifest citation | `services/model-serving-svc/src/model_serving_svc/egress.py` docstring (cites `infra/k8s/model-serving/networkpolicy.yaml` via `infra/k8s/overlays/model-serving/<env>` + the Helm policy from `values-<env>-model-serving-svc.yaml`); `docs/aivo-intelligence-engine/core/GAP_LEDGER.md` GL-A8-4 closure text per CC-09's snippet | `cd services/model-serving-svc && ruff check src/model_serving_svc/egress.py && python -m pytest -q tests/test_redteam_contracts.py` | ruff check clean; 23 passed. `ruff format --check` on egress.py fails on PRE-EXISTING lines (blank line after the docstring, a reflow at line ~80) — `git show HEAD:…egress.py \| ruff format --check -` also fails; not reformatted (unrelated lines) |
| 9 | CC-09: reported failing test | `services/model-serving-svc/tests/test_redteam_contracts.py::test_model_serving_has_no_mastery_or_assessment_write_client` | `cd services/model-serving-svc && python -m pytest -q tests/test_redteam_contracts.py` | `23 passed` BEFORE any change in this pass (the scorecard_authority.py docstring prose has already been reworded by its owner) — no change made to the test; CC-09's tokenize-based snippet is not needed |

Also updated: `docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md` §11.1 heading/first
paragraph (HOLD → landed, with the gate/tripwire facts) — the §11 section digest CC-10
pinned in `evidence/cc-10/artifact-digests-privacy-weights.json` must be regenerated by the
orchestrator (whole-file digest below).

## Finding fixed along the way

`defaultMode: 0440` (CC-05's evidence snippet) is octal 288 under YAML 1.1 (PyYAML,
go-yaml, Helm) but the string `"0440"` for the render gate's subset parser, so
`node scripts/ci/check-network-policy-render.mjs --self-test` failed its
PyYAML cross-check on the raw training-job render and `k8s-validate.sh` went red.
All three places this pass introduced it now use the decimal `288` (identical
under YAML 1.1 and 1.2; kubeconform valid). `infra/k8s/web/platform-admin/base/platform-admin.cc05.patch.yaml:44`
still carries `0440` — harmless there because kustomize re-serializes it to 288 before
the gate parses it (cross-check passes), but the same decimal form is recommended.

## BLOCKED_REAL_ENV / HOLD

* Live cutover (trust ConfigMap from `kubectl get --raw /openid/v1/jwks` + mirrored
  GitHub JWKS, migration 0258, `--trust-check`, dual soak, identity flip) — CC-05
  verification.md; the sunset placeholder must be replaced at cutover.
* Approval ConfigMaps `aivo-ali-snapshot-approval-{a,b}` and real `manifestDigest` /
  `modelSnapshotDigest` values exist only on a cluster with an acquired snapshot.
* brain-svc still receives the fleet-wide provider keys through the shared
  ExternalSecret list (Helm/ESO owner; see item 3).
* model-serving-svc is still not a `ci/components.json` component (CC-09 HOLD).

## Digests (sha256, final state of this pass)

```
e643ee0bc62e02ea326db1f28e9c5d66f7b584d794550c29df16ae13afcb14de  .github/workflows/model-runtime-qualification.yml
ebaa3a8f3e976caaa4882729407cc128c698a94a1aa0b32c59a5586a21eb76c5  docs/aivo-intelligence-engine/core/GAP_LEDGER.md
9de2c486c61e13adfada6b2056773d7d612c4da53ee6f30a3e66612ee238fc6d  docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md
a57c308739cf26c8d888c5f8b613c71b9948e6d0aa2cdf5f31db4039cada4e98  infra/helm/aivo-service/values-production-ai-svc.yaml
e5e19dbef5fbf6653a9118ce06aa2ab9f7b5a0d62651443589777ebbae1bc479  infra/helm/aivo-service/values-staging-ai-svc.yaml
595d59dc746f513c5a08685ecdb5c1d98893b98745a055e9ce636a6c20b7fa08  infra/helm/aivo-service/values-production-model-serving-svc.yaml
5e12c6cd50763d249e9cb5c772d7a88701987e3fdcbba6ce1d75aa8a9cb580cd  infra/helm/aivo-service/values-staging-model-serving-svc.yaml
1e0f6e2cf6853aa940ca1e67bd5143591ac6c81393bac68490d622b112fbe947  infra/helm/aivo-service/values-production-brain-svc.yaml
bbe32b2b06b442bd4ed26d9f93863fdef7aa772a5166183774a54f711a549396  infra/helm/aivo-service/values-staging-brain-svc.yaml
8d27ab6a9e03c81afebc592f2b90d0e6cfeb101369c80cdd3176676144af8182  infra/k8s/model-serving/inference-replicas.yaml
b6fb3a6261b7aa68d8a078ab0cf481573d30d12078972351fbda0cff25dbe384  infra/k8s/model-serving/model-cache.yaml
ff8c9b7edeadcb6bc01bdc971b9f88b8c3f8f67fdee31699718b81fcc9919ee6  infra/k8s/training-campaign-job.yaml
8049c2537c9a3a86999e327cb0b47d4934cd0201e8c250bcb738c4fce4372ee6  infra/k8s/web/base/svc-urls-configmap.yaml
316febf2c3edbbe14de26cdb129526fbce94aeb5e45f780828ed120a852010fd  infra/k8s/web/platform-admin/overlays/production/kustomization.yaml
8415f493b45052f889877fe9d39e837941ca76a0a9cd56b55b055821ceaa50b2  ml/tests/test_startup_gate_deploy_wiring.py
3e8a395fd7d3e1d2f909def96143d6df991da787dec75be7c58e9db9bfecc297  scripts/ci/__tests__/check-network-policy-render.test.mjs
2e418c69786eca7b04a5754215bff249250218809838c535694eb9aab2180e9f  scripts/ci/check-model-serving-manifests.mjs
bac4ed43cca6c0a5076a1edfafd0edc47b7c963be045f32dd20c221a326d20a4  services/model-serving-svc/src/model_serving_svc/egress.py
```

## Rollback

`git checkout -- <path>` for each modified file above; delete the two new
`values-<env>-brain-svc.yaml` files. Reverting item 6 must re-add the strict `xfail`
marker in `ml/tests/test_startup_gate_deploy_wiring.py` (or the test fails) — the
gate rule `STARTUP-GATE-UNWIRED` would then fail the manifests gate, which is the
intended fail-closed behaviour.
