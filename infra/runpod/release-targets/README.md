# infra/runpod/release-targets — generated release configurations (git-ignored)

This directory holds the OUTPUT of the release-target compiler
(`infra/runpod/scripts/release_target.py compile … --write`, or
`deploy.py compile`). Nothing here is committed: every file except this
README and the `.gitignore` is ignored, because a generated target is an
operator artifact bound to real resource observations (registry readback,
volume ids, GPU catalog price/availability) — never a source example and
never a "production record" edited by hand.

Layout:

```
release-targets/
  <environment>/                 staging | production
    <deployment-name>/
      release-target.json        aivo.release-target/1 (the compiled document)
      runpod-create-spec.json    the reviewed plan == DeploymentLifecycle.render_spec(template)
      runpod-create-request.json REST v2 POST /pods body (only when resolved)
      k8s-binding-a.yaml         aivo-ali-binding-<pool>-a ConfigMap (inference, resolved only)
      k8s-binding-b.yaml
      gateway.env                AIVO_MODEL_RUNTIME_<ID>_URL / _REVISION (+ token secret NAME)
```

Rules the compiler enforces (see `infra/runpod/aivo_runpod/release_target.py`):

- the source templates in `infra/runpod/deployments/` are read, never edited;
- `resolved: true` only when validation passed AND `unresolved` is empty;
- a deployment id comes ONLY from a registry readback document
  (`GET /api/model-serving/deployments?modelId=…&active=true`), never from
  the template, the CLI or SQL;
- placeholder digests, `<set-me:…>`/`PLACEHOLDER` markers, mutable image
  tags, fixture hosts, wrong-environment URLs, missing storage resource
  ids and secret VALUES refuse the target;
- renderers refuse an unresolved target unless `--allow-unresolved`
  (review only) is passed, and never emit a marker.

Regenerate with:

```
python3 infra/runpod/scripts/release_target.py compile \
  --template infra/runpod/deployments/dual-model/aivo-ali-inference-tutor-a.json \
  --environment production \
  --image-evidence infra/k8s/model-serving/supply-chain-record.json \
  --snapshot-document ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json \
  --registry-readback registry-readback.json \
  --storage-observations volumes.json --gpu-observation gpu.json \
  --deployable --write
```
