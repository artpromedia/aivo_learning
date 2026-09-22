"""CC-10 — the startup gate's ONLY production invocation must feed it.

``ml/runtime/startup_validation.py`` step 6 FAILS (not "blocked") when no
signed snapshot document is supplied: approval evidence is a deployment
input, and a Pod without it must never become READY. That makes the
init-container args in ``infra/k8s/model-serving/inference-replicas.yaml``
load-bearing: an invocation that omits ``--manifest-digest``,
``--snapshot-document`` and ``--required-approval-state`` (or mounts no
approval document) fails on EVERY Pod, approved or not.

This module is the planted-defect proof for that wiring:

* ``gate_wiring_issues`` inspects a rendered manifest (PyYAML, anchors and
  aliases resolved) and returns closed issue codes;
* the wired fixture is the exact delta recorded for the infra owner in
  INFERENCE_SECURITY_RUNBOOK.md §11 and it passes;
* every single-defect mutation of it is caught;
* the checked-in manifest is asserted directly: the §11.1 delta landed in
  the CC-09/CC-10 infra follow-up (both replicas wired, ``manifestDigest``
  bound, approval document mounted read-only outside the mirror), so a
  regression of the wiring is a hard failure here and
  ``STARTUP-GATE-UNWIRED`` in scripts/ci/check-model-serving-manifests.mjs.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
INFERENCE_MANIFEST = REPO_ROOT / "infra" / "k8s" / "model-serving" / "inference-replicas.yaml"
#: ADR 0024: the two dual-model pools run the SAME gate with the same inputs.
DUAL_MODEL_MANIFEST = REPO_ROOT / "infra" / "k8s" / "model-serving" / "dual-model-pools.yaml"

REQUIRED_FLAGS: tuple[str, ...] = (
    "--manifest-digest",
    "--snapshot-document",
    "--required-approval-state",
)
REQUIRED_APPROVAL_STATE = "approved_for_adaptation"
READ_ONLY_MIRROR = "/models"
#: C08: the init container may only run the STATIC phase (no engine exists
#: yet); the live probes run inside the aivo-ingress container.
REQUIRED_PHASE = "static"


def _startup_validation_containers(pod_spec: dict[str, Any]) -> list[dict[str, Any]]:
    found = []
    for container in pod_spec.get("initContainers") or []:
        words = [str(w) for w in (container.get("command") or []) + (container.get("args") or [])]
        if any("startup_validation" in w for w in words):
            found.append(container)
    return found


def _flag_value(args: list[str], flag: str) -> str | None:
    for index, arg in enumerate(args):
        if arg == flag:
            return args[index + 1] if index + 1 < len(args) else ""
        if arg.startswith(flag + "="):
            return arg.split("=", 1)[1]
    return None


def _env_names(container: dict[str, Any]) -> set[str]:
    return {str(e.get("name")) for e in container.get("env") or []}


def _approval_mount_issues(
    name: str, container: dict[str, Any], pod_spec: dict[str, Any], doc_path: str
) -> list[str]:
    """The document must be mounted read-only from a ConfigMap/Secret
    volume whose mountPath contains it, outside the read-only mirror."""
    issues: list[str] = []
    if not doc_path.startswith("/"):
        return [f"{name}:snapshot-document-not-absolute"]
    if doc_path == READ_ONLY_MIRROR or doc_path.startswith(READ_ONLY_MIRROR + "/"):
        issues.append(f"{name}:snapshot-document-inside-read-only-mirror")
    volumes = {str(v.get("name")): v for v in pod_spec.get("volumes") or []}
    covering = [
        m
        for m in container.get("volumeMounts") or []
        if doc_path.startswith(str(m.get("mountPath", "")).rstrip("/") + "/")
        or doc_path == str(m.get("mountPath", ""))
    ]
    if not covering:
        issues.append(f"{name}:snapshot-document-not-mounted")
        return issues
    for mount in covering:
        volume = volumes.get(str(mount.get("name")))
        if volume is None:
            issues.append(f"{name}:snapshot-document-volume-undefined")
            continue
        if not ("configMap" in volume or "secret" in volume):
            issues.append(f"{name}:snapshot-document-volume-not-configmap-or-secret")
        if mount.get("readOnly") is not True:
            issues.append(f"{name}:snapshot-document-mount-not-read-only")
    return issues


def gate_wiring_issues(manifest_text: str) -> list[str]:
    """Closed issue codes for every Deployment's startup-validation init
    container in a rendered manifest; ``[]`` means the gate is wired."""
    issues: list[str] = []
    documents = [d for d in yaml.safe_load_all(manifest_text) if isinstance(d, dict)]
    deployments = [d for d in documents if d.get("kind") == "Deployment"]
    if not deployments:
        return ["no-deployment"]
    for deployment in deployments:
        name = str(deployment.get("metadata", {}).get("name", "?"))
        pod_spec = deployment.get("spec", {}).get("template", {}).get("spec", {})
        containers = _startup_validation_containers(pod_spec)
        if not containers:
            issues.append(f"{name}:no-startup-validation-init-container")
            continue
        for container in containers:
            args = [str(a) for a in container.get("args") or []]
            for flag in REQUIRED_FLAGS:
                if _flag_value(args, flag) is None:
                    issues.append(f"{name}:missing-flag:{flag}")
            manifest_digest = _flag_value(args, "--manifest-digest")
            if manifest_digest is not None:
                if manifest_digest.startswith("$(") and manifest_digest.endswith(")"):
                    if manifest_digest[2:-1] not in _env_names(container):
                        issues.append(f"{name}:manifest-digest-env-undefined")
                elif not manifest_digest.startswith("sha256:"):
                    issues.append(f"{name}:manifest-digest-not-pinned")
            state = _flag_value(args, "--required-approval-state")
            if state is not None and state != REQUIRED_APPROVAL_STATE:
                issues.append(f"{name}:required-approval-state:{state or '<empty>'}")
            doc_path = _flag_value(args, "--snapshot-document")
            if doc_path is not None:
                issues.extend(_approval_mount_issues(name, container, pod_spec, doc_path))
            phase = _flag_value(args, "--phase")
            if phase != REQUIRED_PHASE:
                issues.append(f"{name}:phase-not-static:{phase or '<missing>'}")
    return issues


# ── The wired shape (the exact delta recorded in the runbook) ─────────

WIRED_MANIFEST = """
apiVersion: apps/v1
kind: Deployment
metadata:
  name: aivo-ali-inference-a
spec:
  template:
    spec:
      initContainers:
        - name: startup-validation
          command: [python3, -m, startup_validation]
          args:
            - --deployment-id=$(AIVO_DEPLOYMENT_ID)
            - --replica=aivo-ali-inference-a
            - --snapshot-dir=/models/current
            - --weights-digest=$(AIVO_MODEL_SNAPSHOT_DIGEST)
            - --manifest-digest=$(AIVO_MODEL_MANIFEST_DIGEST)
            - --snapshot-document=/etc/aivo/snapshot.approved.json
            - --required-approval-state=approved_for_adaptation
            - --image-digest=$(AIVO_RUNTIME_IMAGE_DIGEST)
            - --served-model-name=aivo-educore
            - --phase=static
            - --report-file=/var/run/aivo/startup-static.json
          env:
            - name: AIVO_DEPLOYMENT_ID
              valueFrom: { configMapKeyRef: { name: aivo-ali-binding-a, key: deploymentId } }
            - name: AIVO_MODEL_SNAPSHOT_DIGEST
              valueFrom: { configMapKeyRef: { name: aivo-ali-binding-a, key: modelSnapshotDigest } }
            - name: AIVO_MODEL_MANIFEST_DIGEST
              valueFrom: { configMapKeyRef: { name: aivo-ali-binding-a, key: manifestDigest } }
            - name: AIVO_RUNTIME_IMAGE_DIGEST
              valueFrom: { configMapKeyRef: { name: aivo-ali-binding-a, key: imageDigest } }
          securityContext: &hardened
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
          volumeMounts:
            - { name: model-cache, mountPath: /models, readOnly: true }
            - { name: snapshot-approval, mountPath: /etc/aivo, readOnly: true }
            - { name: tmp, mountPath: /tmp }
      containers:
        - name: vllm
          securityContext: *hardened
      volumes:
        - name: model-cache
          persistentVolumeClaim: { claimName: aivo-model-cache, readOnly: true }
        - name: snapshot-approval
          configMap:
            name: aivo-ali-snapshot-approval-a
            items: [{ key: snapshot.approved.json, path: snapshot.approved.json }]
        - { name: tmp, emptyDir: {} }
"""


def test_wired_manifest_has_no_issues():
    assert gate_wiring_issues(WIRED_MANIFEST) == []


@pytest.mark.parametrize(
    ("mutation", "expected"),
    [
        (
            ("            - --manifest-digest=$(AIVO_MODEL_MANIFEST_DIGEST)\n", ""),
            "aivo-ali-inference-a:missing-flag:--manifest-digest",
        ),
        (
            ("            - --snapshot-document=/etc/aivo/snapshot.approved.json\n", ""),
            "aivo-ali-inference-a:missing-flag:--snapshot-document",
        ),
        (
            ("            - --required-approval-state=approved_for_adaptation\n", ""),
            "aivo-ali-inference-a:missing-flag:--required-approval-state",
        ),
        (
            (
                "--required-approval-state=approved_for_adaptation",
                "--required-approval-state=acquired",
            ),
            "aivo-ali-inference-a:required-approval-state:acquired",
        ),
        (
            (
                "            - name: AIVO_MODEL_MANIFEST_DIGEST\n"
                "              valueFrom: { configMapKeyRef: { name: aivo-ali-binding-a, key: manifestDigest } }\n",
                "",
            ),
            "aivo-ali-inference-a:manifest-digest-env-undefined",
        ),
        (
            ("--manifest-digest=$(AIVO_MODEL_MANIFEST_DIGEST)", "--manifest-digest=latest"),
            "aivo-ali-inference-a:manifest-digest-not-pinned",
        ),
        (
            (
                "            - { name: snapshot-approval, mountPath: /etc/aivo, readOnly: true }\n",
                "",
            ),
            "aivo-ali-inference-a:snapshot-document-not-mounted",
        ),
        (
            (
                "{ name: snapshot-approval, mountPath: /etc/aivo, readOnly: true }",
                "{ name: snapshot-approval, mountPath: /etc/aivo }",
            ),
            "aivo-ali-inference-a:snapshot-document-mount-not-read-only",
        ),
        (
            (
                "          configMap:\n"
                "            name: aivo-ali-snapshot-approval-a\n"
                "            items: [{ key: snapshot.approved.json, path: snapshot.approved.json }]\n",
                "          emptyDir: {}\n",
            ),
            "aivo-ali-inference-a:snapshot-document-volume-not-configmap-or-secret",
        ),
        (
            (
                "--snapshot-document=/etc/aivo/snapshot.approved.json",
                "--snapshot-document=/models/current/snapshot.approved.json",
            ),
            "aivo-ali-inference-a:snapshot-document-inside-read-only-mirror",
        ),
        (
            (
                "--snapshot-document=/etc/aivo/snapshot.approved.json",
                "--snapshot-document=snapshot.json",
            ),
            "aivo-ali-inference-a:snapshot-document-not-absolute",
        ),
        (
            (
                "command: [python3, -m, startup_validation]",
                "command: [python3, -m, something_else]",
            ),
            "aivo-ali-inference-a:no-startup-validation-init-container",
        ),
        # C08: an init container that runs the live steps before the engine
        # exists (no --phase, or phase all/live) is the pre-C08 ordering bug.
        (
            ("            - --phase=static\n", ""),
            "aivo-ali-inference-a:phase-not-static:<missing>",
        ),
        (
            ("--phase=static", "--phase=all"),
            "aivo-ali-inference-a:phase-not-static:all",
        ),
    ],
    ids=lambda v: v if isinstance(v, str) else "mutate",
)
def test_every_planted_wiring_defect_is_caught(mutation, expected):
    old, new = mutation
    assert WIRED_MANIFEST.count(old) == 1, old
    issues = gate_wiring_issues(WIRED_MANIFEST.replace(old, new, 1))
    assert expected in issues, issues


def test_secret_volume_is_also_accepted():
    wired = WIRED_MANIFEST.replace(
        "          configMap:\n            name: aivo-ali-snapshot-approval-a\n",
        "          secret:\n            secretName: aivo-ali-snapshot-approval-a\n",
        1,
    )
    assert gate_wiring_issues(wired) == []


def test_two_flag_forms_are_accepted():
    wired = WIRED_MANIFEST.replace(
        "            - --required-approval-state=approved_for_adaptation\n",
        "            - --required-approval-state\n            - approved_for_adaptation\n",
        1,
    )
    assert gate_wiring_issues(wired) == []


# ── The checked-in manifest: an explicit tripwire, never a silent skip ──


def test_checked_in_manifest_is_the_one_the_gate_runs_from():
    text = INFERENCE_MANIFEST.read_text()
    documents = [d for d in yaml.safe_load_all(text) if isinstance(d, dict)]
    deployments = [d for d in documents if d.get("kind") == "Deployment"]
    assert {d["metadata"]["name"] for d in deployments} == {
        "aivo-ali-inference-a",
        "aivo-ali-inference-b",
    }
    for deployment in deployments:
        pod_spec = deployment["spec"]["template"]["spec"]
        assert len(_startup_validation_containers(pod_spec)) == 1, deployment["metadata"]["name"]


def test_checked_in_inference_manifest_wires_the_gate():
    assert gate_wiring_issues(INFERENCE_MANIFEST.read_text()) == []


def _ingress_containers(pod_spec: dict[str, Any]) -> list[dict[str, Any]]:
    return [c for c in pod_spec.get("containers") or [] if c.get("name") == "aivo-ingress"]


@pytest.mark.parametrize(
    "manifest", [INFERENCE_MANIFEST, DUAL_MODEL_MANIFEST], ids=lambda p: p.name
)
def test_checked_in_manifests_run_the_live_phase_inside_the_ingress(manifest: Path):
    """C08/C09: the init container is static-only; every Deployment runs the
    aivo-ingress container (loopback 8080, --live-verify, the static report
    from the shared run volume, the release target mounted read-only) and
    the runtime-proxy forwards ONLY the gateway contract to it."""
    documents = [d for d in yaml.safe_load_all(manifest.read_text()) if isinstance(d, dict)]
    configmaps = {d["metadata"]["name"] for d in documents if d.get("kind") == "ConfigMap"}
    for deployment in (d for d in documents if d.get("kind") == "Deployment"):
        name = deployment["metadata"]["name"]
        pod_spec = deployment["spec"]["template"]["spec"]
        init = _startup_validation_containers(pod_spec)[0]
        init_args = [str(a) for a in init.get("args") or []]
        assert _flag_value(init_args, "--phase") == "static", name
        report = _flag_value(init_args, "--report-file")
        assert report == "/var/run/aivo/startup-static.json", name
        assert any(m["name"] == "run" for m in init["volumeMounts"]), name
        ingress = _ingress_containers(pod_spec)
        assert len(ingress) == 1, name
        args = [str(a) for a in ingress[0].get("args") or []]
        assert "--live-verify" in args and "--allow-unauthenticated-loopback" not in args, name
        assert _flag_value(args, "--bind") == "127.0.0.1:8080", name
        assert _flag_value(args, "--engine-url") == "http://127.0.0.1:8000", name
        assert _flag_value(args, "--static-report") == report, name
        assert _flag_value(args, "--release-target") == "/etc/aivo/release-target.json", name
        assert _flag_value(args, "--replica") == name, name
        env = {e["name"] for e in ingress[0].get("env") or []}
        assert {"AIVO_RUNTIME_INGRESS_TOKEN", "AIVO_TRAINING_RECEIPT_KEY_V1"} <= env, name
        mounts = {m["mountPath"]: m for m in ingress[0]["volumeMounts"]}
        assert mounts["/etc/aivo/release-target.json"]["readOnly"] is True, name
        assert mounts["/models"]["readOnly"] is True, name
        volumes = {v["name"]: v for v in pod_spec["volumes"]}
        target_cm = volumes["release-target"]["configMap"]["name"]
        assert target_cm == f"aivo-ali-release-target-{name.removeprefix('aivo-ali-inference-')}"
        assert target_cm in configmaps, name
        proxy = next(c for c in pod_spec["containers"] if c["name"] == "runtime-proxy")
        proxy_env = {e["name"]: e.get("value") for e in proxy["env"]}
        assert proxy_env["AIVO_UPSTREAM"] == "http://127.0.0.1:8080", name
        assert proxy_env["AIVO_ALLOWED_PATHS"] == "/invoke,/healthz", name
        assert "AIVO_UPSTREAM_TOKEN" in proxy_env, name
        # the raw engine port is never a proxy upstream any more
        assert "8000" not in str(proxy_env["AIVO_UPSTREAM"]), name


# ── ADR 0024: the dual-model pool manifest runs the same gate ─────────────


def test_checked_in_dual_model_pool_manifest_wires_the_gate():
    text = DUAL_MODEL_MANIFEST.read_text()
    documents = [d for d in yaml.safe_load_all(text) if isinstance(d, dict)]
    deployments = [d for d in documents if d.get("kind") == "Deployment"]
    assert {d["metadata"]["name"] for d in deployments} == {
        "aivo-ali-inference-tutor-a",
        "aivo-ali-inference-tutor-b",
        "aivo-ali-inference-reasoner-a",
        "aivo-ali-inference-reasoner-b",
    }
    assert gate_wiring_issues(text) == []
    for deployment in deployments:
        name = deployment["metadata"]["name"]
        pod_spec = deployment["spec"]["template"]["spec"]
        containers = _startup_validation_containers(pod_spec)
        assert len(containers) == 1, name
        args = [str(a) for a in containers[0].get("args") or []]
        # Multimodal pools validate the processor/vision files too.
        assert "--vision" in args, name
        served = _flag_value(args, "--served-model-name")
        assert served == deployment["metadata"]["labels"]["aivo.dev/model"], name
        # The pool's own binding + approval ConfigMaps, never another replica's.
        env_refs = {
            e["valueFrom"]["configMapKeyRef"]["name"]
            for e in containers[0].get("env") or []
            if "configMapKeyRef" in (e.get("valueFrom") or {})
        }
        assert env_refs == {f"aivo-ali-binding-{name.removeprefix('aivo-ali-inference-')}"}, name


#: Every serving-plane manifest: the cache synchronizer and both pools' replicas.
SERVING_PLANE_MANIFESTS = (
    INFERENCE_MANIFEST,
    DUAL_MODEL_MANIFEST,
    REPO_ROOT / "infra" / "k8s" / "model-serving" / "model-cache.yaml",
)
#: object-storage-policy.json: the training MAC keyring belongs to
#: aivo-receipt-signing alone; aivo-model-inference-ro holds
#: AIVO_SERVING_RECEIPT_KEY_V*. The RunPod templates for the same pools bind
#: `secretName: AIVO_SERVING_RECEIPT_KEY_V1` explicitly
#: (infra/runpod/deployments/dual-model/*.json). The k8s path takes the split
#: RUNPOD_IDENTITIES_AND_STORAGE.md §1a prescribes: a DISTINCT Secret, so the
#: serving ServiceAccounts never need read access to the training keyring at
#: all. Sharing `aivo-model-signing` let an operator satisfy the manifest with
#: the TRAINING key and hand every replica the authority to forge training
#: receipts, with nothing in the repository to catch it.
TRAINING_SIGNING_SECRET = "aivo-model-signing"
SERVING_SIGNING_SECRET = "aivo-serving-signing"


def _secret_key_refs(node: Any, found: list[tuple[str, str]]) -> None:
    """Every (secretName, key) pair reachable in a rendered manifest."""
    if isinstance(node, dict):
        ref = node.get("secretKeyRef")
        if isinstance(ref, dict) and ref.get("name") and ref.get("key"):
            found.append((str(ref["name"]), str(ref["key"])))
        for value in node.values():
            _secret_key_refs(value, found)
    elif isinstance(node, list):
        for value in node:
            _secret_key_refs(value, found)


@pytest.mark.parametrize("manifest", SERVING_PLANE_MANIFESTS, ids=lambda p: p.name)
def test_serving_plane_never_binds_the_training_signing_secret(manifest: Path):
    refs: list[tuple[str, str]] = []
    for document in yaml.safe_load_all(manifest.read_text()):
        _secret_key_refs(document, refs)
    signing = [(n, k) for n, k in refs if n.endswith("-signing")]
    assert signing, f"{manifest.name} binds no signing key at all"
    offenders = [(n, k) for n, k in signing if n == TRAINING_SIGNING_SECRET]
    assert offenders == [], (
        f"{manifest.name} mounts the training signing Secret on the serving plane: "
        f"{offenders}; use {SERVING_SIGNING_SECRET} (RUNPOD_IDENTITIES_AND_STORAGE.md §1a)"
    )
    assert {n for n, _ in signing} == {SERVING_SIGNING_SECRET}, sorted({n for n, _ in signing})
