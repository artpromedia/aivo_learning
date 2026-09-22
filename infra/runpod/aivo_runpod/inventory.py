"""Executable-target inventory (C01).

Walks every executable training/serving entrypoint the repository commits
— RunPod deployment templates, the legacy ``fleet.json``, the model-serving
Kubernetes manifests, the training-campaign Job, the two image Dockerfiles,
the adapter-run configs and the pins the model-program truth file names —
and classifies every unresolved field by:

  * ``consumer``        — which process reads the value;
  * ``environment``     — ``runpod`` | ``k8s`` | ``ci`` | ``local``;
  * ``producer``        — who resolves it (a workflow, a readback, an
                          operator action, a signed authority);
  * ``currentEvidence`` — where a resolved value already exists (path[:line]);
  * ``requiredAction``  — the exact command / owner that resolves it;
  * ``class``           — one of :data:`CLASSES`.

Supported secret references (``{{ RUNPOD_SECRET_name }}``, ``{"fromEnv"}``,
k8s ``secretKeyRef``) are NOT placeholders. Test fixtures and the
benchmark profile records are ``fixture``. The legacy fleet's
``<set-me:…>`` entries are ``example-only-template`` (that lane is retired
from production execution). The repository's deliberate F02 HOLD markers
(all-zero digests, ``PLACEHOLDER`` deployment ids, the unsigned DRAFT
release authority) are ``hold-marker``. Anything else unresolved is a
``placeholder`` and MUST carry a producer and a required action — the
inventory's job is honesty, not greenness: ``check_inventory`` fails only
when an unresolved executable field has no owner, when an executable
target carries a secret VALUE, or when a machine path leaked into the
output.

Output paths are always repository-relative POSIX paths. Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_runpod.config import PLACEHOLDER_DIGEST, is_known_secret_name

INVENTORY_KIND = "aivo.executable-target-inventory/1"
CLASSES: tuple[str, ...] = (
    "placeholder",
    "fixture",
    "example-only-template",
    "supported-secret-reference",
    "hold-marker",
    "resolved",
)
ENVIRONMENTS: tuple[str, ...] = ("runpod", "k8s", "ci", "local")
UNRESOLVED_CLASSES: frozenset[str] = frozenset({"placeholder", "hold-marker"})

REPO_ROOT = Path(__file__).resolve().parents[3]

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_DIGEST_ANYWHERE_RE = re.compile(r"sha256:[0-9a-f]{64}")
_SECRET_REF_RE = re.compile(r"^\{\{\s*RUNPOD_SECRET_([A-Z0-9_]+)\s*\}\}$")
_CREDENTIAL_RE = re.compile(
    r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}"
    r"|-----BEGIN[A-Z ]*PRIVATE KEY-----"
)
_SET_ME_RE = re.compile(r"<set-me:")
_REPLACE_RE = re.compile(r"REPLACE_WITH|PLACEHOLDER")
_IMAGE_LINE_RE = re.compile(r"^(\s*)(?:-\s*)?image:\s*(\S+)")
_KIND_RE = re.compile(r"^kind:\s*(\S+)")
_NAME_RE = re.compile(r"^  name:\s*(\S+)")
_DATA_KEY_RE = re.compile(r'^  ([A-Za-z0-9_.-]+):\s*"?([^"]*)"?\s*$')
_SECRET_KEY_REF_RE = re.compile(
    r"secretKeyRef:\s*\{\s*name:\s*([A-Za-z0-9_.-]+),\s*key:\s*([A-Za-z0-9_.-]+)"
)
_SECRET_KEY_REF_NAME_RE = re.compile(r"^\s*name:\s*([A-Za-z0-9_.-]+)\s*$")
_ARG_DIGEST_RE = re.compile(r"^(FROM|ARG)\s+([A-Z_]+)?=?([^\s#]*@sha256:[0-9a-f]{64})")
_MUTABLE_TAG_RE = re.compile(r"^[a-z0-9.-]+(?:/[A-Za-z0-9._-]+)+:[A-Za-z0-9._-]+$")
_MACHINE_PATH_RE = re.compile(r"^(?:/home/|/Users/|/tmp/|/root/|[A-Za-z]:\\)")

COMPILE_COMMAND = (
    "python3 infra/runpod/scripts/release_target.py compile --template {template} "
    "--environment <staging|production> --image-evidence "
    "infra/k8s/model-serving/supply-chain-record.json --snapshot-document "
    "ml/approvals/<candidate>/00-snapshot.json --registry-readback <readback.json> "
    "--storage-observations <volumes.json> --gpu-observation <gpu.json> --deployable"
)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def repo_relative(path: Path, root: Path = REPO_ROOT) -> str:
    try:
        return Path(path).resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return Path(path).name


@dataclass
class Entry:
    """One observed field of one executable target."""

    path: str
    locator: str
    field: str
    environment: str
    consumer: str
    cls: str
    value: str | None = None
    producer: str | None = None
    currentEvidence: str | None = None
    requiredAction: str | None = None
    note: str | None = None
    tags: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        doc = asdict(self)
        doc["class"] = doc.pop("cls")
        return doc


def _preview(value: Any, limit: int = 160) -> str | None:
    if value is None:
        return None
    text = json.dumps(value, ensure_ascii=False) if isinstance(value, (dict, list)) else str(value)
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _digest_class(value: Any) -> str:
    if value is None or value == "":
        return "placeholder"
    text = str(value)
    if text == PLACEHOLDER_DIGEST:
        return "hold-marker"
    if _SET_ME_RE.search(text) or _REPLACE_RE.search(text):
        return "placeholder"
    if _DIGEST_RE.match(text):
        return "resolved"
    return "placeholder"


# ── RunPod deployment templates ───────────────────────────────────────


def _supply_chain_digests(root: Path) -> dict[str, str | None]:
    record_path = root / "infra" / "k8s" / "model-serving" / "supply-chain-record.json"
    try:
        record = json.loads(record_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"inference": None, "training": None}
    return {
        "inference": (record.get("image") or {}).get("imageDigest"),
        "training": (record.get("trainingImage") or {}).get("imageDigest"),
    }


def scan_runpod_templates(root: Path = REPO_ROOT) -> list[Entry]:
    entries: list[Entry] = []
    base = root / "infra" / "runpod" / "deployments"
    evidence = _supply_chain_digests(root)
    consumer = "infra/runpod/scripts/deploy.py (DeploymentLifecycle.render_spec) / release_target.py compile"
    for path in sorted(base.rglob("*.json")):
        rel = repo_relative(path, root)
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            entries.append(
                Entry(
                    rel,
                    "$",
                    "document",
                    "runpod",
                    consumer,
                    "placeholder",
                    None,
                    "template author",
                    None,
                    f"fix invalid JSON in {rel}",
                )
            )
            continue
        if not isinstance(doc, dict):
            continue
        benchmark = "/benchmarks/" in f"/{rel}"
        workload = str(doc.get("workload") or "")
        fixture_note = (
            "benchmark profile record: a temporary capacity-matrix Pod, never a release target"
            if benchmark
            else None
        )

        def unresolved_class(cls: str, benchmark: bool = benchmark) -> str:
            return "fixture" if benchmark and cls in UNRESOLVED_CLASSES else cls

        # image digest
        image_cls = _digest_class(doc.get("imageDigest"))
        expected = evidence.get(workload)
        image_entry = Entry(
            rel,
            "$.imageDigest",
            "imageDigest",
            "runpod",
            consumer,
            unresolved_class(image_cls),
            _preview(doc.get("imageDigest")),
            "supply-chain workflow (model-serving-image-supply-chain / model-intake-gpu-qualification)",
            f"infra/k8s/model-serving/supply-chain-record.json:{'image' if workload == 'inference' else 'trainingImage'}.imageDigest",
            None if image_cls == "resolved" else COMPILE_COMMAND.format(template=rel),
            fixture_note,
        )
        if image_cls == "resolved" and expected and doc.get("imageDigest") != expected:
            image_entry.note = (
                "digest differs from the signed supply-chain record for this workload"
            )
            image_entry.tags.append("evidence-mismatch")
        entries.append(image_entry)
        # model snapshot pins
        for key in ("modelSnapshotDigest", "snapshotObjectKey"):
            value = doc.get(key)
            cls = (
                ("resolved" if value else "placeholder")
                if key == "snapshotObjectKey"
                else _digest_class(value)
            )
            entries.append(
                Entry(
                    rel,
                    f"$.{key}",
                    key,
                    "runpod",
                    consumer,
                    unresolved_class(cls),
                    _preview(value),
                    "approval ladder (ml/approvals/<candidate>/00-snapshot.json weightsDigest / immutableRevision) + operator pin",
                    "ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json:weightsDigest",
                    None
                    if cls == "resolved"
                    else (
                        f"pin {key} from the approved_for_adaptation snapshot document, then "
                        "`python3 infra/runpod/scripts/deploy.py verify --all`"
                    ),
                    fixture_note,
                )
            )
        # secret references (names only)
        for i, ref in enumerate(doc.get("secretRefs") or []):
            if not isinstance(ref, dict):
                continue
            name = str(ref.get("secretName") or "")
            known = is_known_secret_name(name)
            entries.append(
                Entry(
                    rel,
                    f"$.secretRefs[{i}]",
                    "secretRefs.secretName",
                    "runpod",
                    consumer,
                    "supported-secret-reference",
                    name,
                    "RunPod secret store (value substituted server-side; name from config.KNOWN_SECRET_NAMES)",
                    "infra/runpod/aivo_runpod/config.py:KNOWN_SECRET_NAMES",
                    None
                    if known
                    else f"unknown secret name {name}: add it to config.KNOWN_SECRET_NAMES or fix the template",
                    None if known else "unknown-secret-name",
                    ["known"] if known else ["unknown-secret-name"],
                )
            )
        for key, value in sorted((doc.get("env") or {}).items()):
            text = str(value)
            if _SECRET_REF_RE.match(text.strip()):
                entries.append(
                    Entry(
                        rel,
                        f"$.env.{key}",
                        f"env.{key}",
                        "runpod",
                        consumer,
                        "supported-secret-reference",
                        text.strip(),
                        "RunPod secret store",
                        None,
                        None,
                    )
                )
            elif _SET_ME_RE.search(text) or _REPLACE_RE.search(text):
                entries.append(
                    Entry(
                        rel,
                        f"$.env.{key}",
                        f"env.{key}",
                        "runpod",
                        consumer,
                        unresolved_class("placeholder"),
                        _preview(text),
                        "template author",
                        None,
                        f"replace the marker in {rel} env.{key}",
                        fixture_note,
                    )
                )
        # storage bindings (C03 contract): a null resourceId is UNRESOLVED
        bindings = doc.get("storageBindings")
        if isinstance(bindings, list):
            for i, binding in enumerate(bindings):
                if not isinstance(binding, dict):
                    continue
                purpose = str(binding.get("purpose") or f"#{i}")
                resource = binding.get("resourceId")
                cls = "resolved" if resource else "placeholder"
                entries.append(
                    Entry(
                        rel,
                        f"$.storageBindings[{i}].resourceId",
                        f"storageBindings.{purpose}.resourceId",
                        "runpod",
                        consumer,
                        unresolved_class(cls),
                        _preview(resource),
                        "operator RunPod volume creation (C03 storage lane) + readback",
                        None,
                        None
                        if resource
                        else (
                            f"storage-binding-resource-not-pinned:{purpose}: create the "
                            f"{binding.get('kind')} in {binding.get('dataCenterId')} and pin its id, then "
                            "`python3 infra/runpod/scripts/release_target.py observe --volumes`"
                        ),
                        fixture_note,
                    )
                )
        else:
            entries.append(
                Entry(
                    rel,
                    "$.storageBindings",
                    "storageBindings",
                    "runpod",
                    consumer,
                    unresolved_class("placeholder"),
                    None,
                    "C03 storage identity (template storageBindings) + operator RunPod volume creation",
                    None,
                    "add storageBindings[{purpose,kind,resourceId,dataCenterId,capacityGb,mountPath,accessMode,principal}] to the template (C03 lane), then re-run release_target.py compile",
                    fixture_note,
                )
            )
        # the full text: a secret VALUE in a template is a defect, never a class
        if _CREDENTIAL_RE.search(path.read_text(encoding="utf-8")):
            entries.append(
                Entry(
                    rel,
                    "$",
                    "document",
                    "runpod",
                    consumer,
                    "placeholder",
                    None,
                    "template author",
                    None,
                    f"remove the credential-shaped value from {rel}",
                    None,
                    ["secret-value"],
                )
            )
    return entries


# ── the legacy fleet ──────────────────────────────────────────────────


def scan_fleet(root: Path = REPO_ROOT) -> list[Entry]:
    entries: list[Entry] = []
    path = root / "infra" / "runpod" / "fleet.json"
    if not path.exists():
        return entries
    rel = repo_relative(path, root)
    consumer = (
        "infra/runpod/provision.mjs (legacy lane; name-based reconciliation, not authoritative)"
    )
    producer = "retired legacy lane: the canonical targets are infra/runpod/deployments/dual-model/*.json compiled by release_target.py"
    try:
        fleet = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return [
            Entry(
                rel,
                "$",
                "document",
                "runpod",
                consumer,
                "placeholder",
                None,
                "fleet author",
                None,
                f"fix invalid JSON in {rel}",
            )
        ]

    def walk_env(env: Any, locator: str, retired: bool) -> None:
        for key, value in sorted((env or {}).items()):
            if isinstance(value, dict) and value.get("fromEnv"):
                entries.append(
                    Entry(
                        rel,
                        f"{locator}.env.{key}",
                        f"env.{key}",
                        "runpod",
                        consumer,
                        "supported-secret-reference",
                        f'{{"fromEnv": "{value["fromEnv"]}"}}',
                        "provisioner process environment (legacy lane)",
                        None,
                        None,
                    )
                )
            elif isinstance(value, str) and _SET_ME_RE.search(value):
                entries.append(
                    Entry(
                        rel,
                        f"{locator}.env.{key}",
                        f"env.{key}",
                        "runpod",
                        consumer,
                        "example-only-template",
                        _preview(value),
                        producer,
                        "infra/runpod/deployments/dual-model/*.json:modelSnapshotDigest",
                        "do not fill: provision the ADR 0024 pools from the deployments templates (release_target.py compile); this fleet entry is retired-do-not-apply",
                        None,
                        ["retired"] if retired else [],
                    )
                )
            elif isinstance(value, str) and _DIGEST_RE.match(value):
                entries.append(
                    Entry(
                        rel,
                        f"{locator}.env.{key}",
                        f"env.{key}",
                        "runpod",
                        consumer,
                        "resolved",
                        value,
                        None,
                        None,
                        None,
                        "legacy lane pin",
                    )
                )

    for i, pod in enumerate(fleet.get("pods") or []):
        locator = f"$.pods[{i}]"
        retired = pod.get("provisioningLane") == "retired-do-not-apply"
        image = str(pod.get("imageName") or "")
        if _SET_ME_RE.search(image):
            cls = "example-only-template"
        elif _DIGEST_ANYWHERE_RE.search(image):
            cls = "resolved"
        else:
            cls = "example-only-template" if retired else "placeholder"
        entries.append(
            Entry(
                rel,
                f"{locator}.imageName",
                "imageName",
                "runpod",
                consumer,
                cls,
                _preview(image),
                producer if cls != "resolved" else None,
                "infra/k8s/model-serving/supply-chain-record.json:image.imageDigest"
                if cls != "resolved"
                else None,
                None
                if cls == "resolved"
                else "do not fill: retired lane; the signed inference image is pinned in the deployments templates",
                "legacy lane pin (name-based reconciliation)" if cls == "resolved" else None,
                ["retired"] if retired else [],
            )
        )
        walk_env(pod.get("env"), locator, retired)
    for i, endpoint in enumerate(fleet.get("serverless") or []):
        locator = f"$.serverless[{i}]"
        retired = endpoint.get("provisioningLane") == "retired-do-not-apply"
        template = endpoint.get("template") or {}
        image = str(template.get("imageName") or "")
        mutable = bool(_MUTABLE_TAG_RE.match(image) and "@sha256:" not in image)
        entries.append(
            Entry(
                rel,
                f"{locator}.template.imageName",
                "template.imageName",
                "runpod",
                consumer,
                "example-only-template",
                _preview(image),
                producer,
                None,
                "do not apply: unqualified specialist/overflow endpoint (Serverless lane is a separate topology qualification); provisioningLane retired-do-not-apply",
                "mutable tag" if mutable else None,
                ["retired" if retired else "unmarked", *(["mutable-tag"] if mutable else [])],
            )
        )
        walk_env(template.get("env"), f"{locator}.template", retired)
    return entries


# ── Kubernetes manifests ──────────────────────────────────────────────


def _split_documents(text: str) -> list[tuple[int, list[str]]]:
    docs: list[tuple[int, list[str]]] = []
    start = 1
    current: list[str] = []
    for number, line in enumerate(text.splitlines(), start=1):
        if line.strip() == "---":
            if any(ln.strip() and not ln.lstrip().startswith("#") for ln in current):
                docs.append((start, current))
            current = []
            start = number + 1
            continue
        current.append(line)
    if any(ln.strip() and not ln.lstrip().startswith("#") for ln in current):
        docs.append((start, current))
    return docs


def _doc_identity(lines: list[str]) -> tuple[str, str]:
    kind = name = ""
    in_metadata = False
    for line in lines:
        m = _KIND_RE.match(line)
        if m:
            kind = m.group(1)
        if line.startswith("metadata:"):
            in_metadata = True
            continue
        if in_metadata:
            m = _NAME_RE.match(line)
            if m and not name:
                name = m.group(1).strip('"')
            if line and not line.startswith(" "):
                in_metadata = False
    return kind, name


def scan_k8s_manifests(root: Path = REPO_ROOT) -> list[Entry]:
    entries: list[Entry] = []
    manifests = [
        *sorted((root / "infra" / "k8s" / "model-serving").glob("*.yaml")),
        root / "infra" / "k8s" / "training-campaign-job.yaml",
    ]
    for path in manifests:
        if not path.exists():
            continue
        rel = repo_relative(path, root)
        text = path.read_text(encoding="utf-8")
        consumer = (
            "kubectl apply (kustomize base infra/k8s/model-serving; startup_validation initContainer reads the binding ConfigMap)"
            if "model-serving" in rel
            else "kubectl create (aivo_ml.campaign runner Job)"
        )
        for start, lines in _split_documents(text):
            kind, name = _doc_identity(lines)
            in_data = kind == "ConfigMap" and False
            for offset, line in enumerate(lines):
                number = start + offset
                if kind == "ConfigMap":
                    if line.startswith("data:"):
                        in_data = True
                        continue
                    if in_data and line and not line.startswith(" "):
                        in_data = False
                    if in_data:
                        m = _DATA_KEY_RE.match(line)
                        if m:
                            key, value = m.group(1), m.group(2).strip()
                            if key.endswith("Digest"):
                                cls = _digest_class(value)
                                entries.append(
                                    Entry(
                                        rel,
                                        f"L{number}",
                                        f"ConfigMap/{name}:data.{key}",
                                        "k8s",
                                        consumer,
                                        cls,
                                        value,
                                        "release_target.py render k8s-binding (from the compiled release target)"
                                        if cls != "resolved"
                                        else None,
                                        "infra/k8s/model-serving/supply-chain-record.json:image.imageDigest"
                                        if key == "imageDigest"
                                        else "ml/approvals/<candidate>/00-snapshot.json:fileManifestDigest|weightsDigest",
                                        None
                                        if cls == "resolved"
                                        else "regenerate the binding: python3 infra/runpod/scripts/release_target.py render --target <release-target.json> --what k8s-binding --replica <a|b>",
                                    )
                                )
                            elif key == "deploymentId":
                                cls = (
                                    "hold-marker"
                                    if _REPLACE_RE.search(value)
                                    else ("placeholder" if not value else "resolved")
                                )
                                entries.append(
                                    Entry(
                                        rel,
                                        f"L{number}",
                                        f"ConfigMap/{name}:data.{key}",
                                        "k8s",
                                        consumer,
                                        cls,
                                        value,
                                        "registry readback (model-serving-svc GET /api/model-serving/deployments?modelId=<id>&active=true) after a real ADR 0018 binding",
                                        "ml/approvals/qwen3.5-35b-a3b-fp8/bindings/offline.json:deploymentId (offline rung request body; not a registered id)",
                                        None
                                        if cls == "resolved"
                                        else "register the binding (POST /api/model-serving/internal/deployments), read it back into registry-readback.json, then release_target.py compile --registry-readback … && render --what k8s-binding",
                                        "F02 HOLD marker: deliberately unresolved until a real traffic-stage binding exists"
                                        if cls == "hold-marker"
                                        else None,
                                    )
                                )
                m = _IMAGE_LINE_RE.match(line)
                if m:
                    image = m.group(2).strip('"')
                    if "REPLACE_WITH" in image:
                        cls = "placeholder"
                    elif image.endswith("@" + PLACEHOLDER_DIGEST):
                        cls = "hold-marker"
                    elif "@sha256:" in image:
                        cls = "resolved"
                    else:
                        cls = "placeholder"
                    repo = image.split("@", 1)[0].split(":", 1)[0]
                    evidence = None
                    if "aivo-ali-inference" in repo:
                        evidence = (
                            "infra/k8s/model-serving/supply-chain-record.json:image.imageDigest"
                        )
                    elif "aivo-ali-training" in repo:
                        evidence = "infra/k8s/model-serving/supply-chain-record.json:trainingImage.imageDigest"
                    elif "aivo-runtime-proxy" in repo:
                        evidence = "infra/k8s/model-serving/supply-chain-record.json:runtimeProxyImage.imageDigest"
                    action = None
                    if cls != "resolved":
                        action = (
                            f"pin the signed digest for {repo} from the supply-chain record (or build it through the supply-chain workflow) and update {rel}:L{number}"
                            if evidence
                            else f"build and sign {repo} through a supply-chain workflow (none exists for this image yet), then pin its digest at {rel}:L{number}"
                        )
                    entries.append(
                        Entry(
                            rel,
                            f"L{number}",
                            f"{kind}/{name}:image",
                            "k8s",
                            consumer,
                            cls,
                            _preview(image),
                            "supply-chain workflow (signed build + cosign + SBOM + scan)"
                            if cls != "resolved"
                            else None,
                            evidence,
                            action,
                            "F02 HOLD marker (deliberate; --deployable refuses it)"
                            if cls == "hold-marker"
                            else None,
                        )
                    )
                m = _SECRET_KEY_REF_RE.search(line)
                if m:
                    entries.append(
                        Entry(
                            rel,
                            f"L{number}",
                            f"{kind}/{name}:secretKeyRef",
                            "k8s",
                            consumer,
                            "supported-secret-reference",
                            f"{m.group(1)}/{m.group(2)}",
                            "cluster Secret (ESO/Vault)",
                            None,
                            None,
                        )
                    )
                elif "secretKeyRef:" in line and "{" not in line:
                    # multi-line form: the name sits on the next line
                    nxt = lines[offset + 1] if offset + 1 < len(lines) else ""
                    m2 = _SECRET_KEY_REF_NAME_RE.match(nxt)
                    if m2:
                        entries.append(
                            Entry(
                                rel,
                                f"L{number}",
                                f"{kind}/{name}:secretKeyRef",
                                "k8s",
                                consumer,
                                "supported-secret-reference",
                                m2.group(1),
                                "cluster Secret (ESO/Vault)",
                                None,
                                None,
                            )
                        )
                if "AIVO_MODEL_PROGRAM_URL" in line or (
                    "value:" in line and ".svc.cluster.local" in line
                ):
                    value = line.split("value:", 1)[-1].strip() if "value:" in line else None
                    if value:
                        scope = (
                            "staging"
                            if "aivo-staging" in value
                            else ("production" if "aivo-prod" in value else "unknown")
                        )
                        entries.append(
                            Entry(
                                rel,
                                f"L{number}",
                                f"{kind}/{name}:env.value(url)",
                                "k8s",
                                consumer,
                                "resolved",
                                _preview(value),
                                None,
                                None,
                                None,
                                f"environment-bound value (scope: {scope}); the compiler refuses it in the other environment",
                                [f"scope:{scope}"],
                            )
                        )
            if _CREDENTIAL_RE.search("\n".join(lines)):
                entries.append(
                    Entry(
                        rel,
                        f"L{start}",
                        f"{kind}/{name}",
                        "k8s",
                        consumer,
                        "placeholder",
                        None,
                        "manifest author",
                        None,
                        f"remove the credential-shaped value from {rel}",
                        None,
                        ["secret-value"],
                    )
                )
    return entries


# ── Dockerfiles ───────────────────────────────────────────────────────


def scan_dockerfiles(root: Path = REPO_ROOT) -> list[Entry]:
    entries: list[Entry] = []
    consumer = "docker build (supply-chain workflows model-serving-image-supply-chain / model-intake-gpu-qualification)"
    evidence_key = {
        "Dockerfile.ali-inference": "image.baseImage.digest",
        "Dockerfile.ali-training": "trainingImage.baseImage.digest",
    }
    for name in ("Dockerfile.ali-inference", "Dockerfile.ali-training"):
        path = root / "docker" / name
        if not path.exists():
            continue
        rel = repo_relative(path, root)
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            m = _ARG_DIGEST_RE.match(line)
            if not m:
                continue
            ref = m.group(3)
            cls = "hold-marker" if ref.endswith(PLACEHOLDER_DIGEST) else "resolved"
            entries.append(
                Entry(
                    rel,
                    f"L{number}",
                    f"{m.group(1)} {m.group(2) or ''}".strip(),
                    "ci",
                    consumer,
                    cls,
                    _preview(ref),
                    "supply-chain workflow base_digest input (reviewed base pin)"
                    if cls != "resolved"
                    else None,
                    f"infra/k8s/model-serving/supply-chain-record.json:{evidence_key[name]}",
                    None
                    if cls == "resolved"
                    else (
                        "deliberate: the committed ARG keeps the all-zero pin so a local build fails closed; "
                        f"the lane passes the reviewed digest (supply-chain-record.json {evidence_key[name]}) as --build-arg"
                    ),
                    "F02-style HOLD marker in source (not an executable release field)"
                    if cls == "hold-marker"
                    else None,
                )
            )
    return entries


# ── adapter runs / release authorities ────────────────────────────────


def _walk(node: Any, path: str = "$") -> list[tuple[str, Any]]:
    out: list[tuple[str, Any]] = []
    if isinstance(node, dict):
        for key, value in node.items():
            out.extend(_walk(value, f"{path}.{key}"))
    elif isinstance(node, list):
        for i, value in enumerate(node):
            out.extend(_walk(value, f"{path}[{i}]"))
    else:
        out.append((path, node))
    return out


def scan_adapter_runs(root: Path = REPO_ROOT) -> list[Entry]:
    entries: list[Entry] = []
    consumer = "ml/src/aivo_ml/training (campaign preflight / QLoRA config resolution)"
    for path in sorted((root / "ml" / "configs" / "adapter-runs").glob("*.json")):
        rel = repo_relative(path, root)
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        draft = ".DRAFT." in path.name or ".release-authority." in path.name
        for locator, value in _walk(doc):
            fld = locator[2:]
            if fld.startswith("$comment") or fld == "$comment":
                continue
            if locator.endswith(".value") and ".pins." in locator:
                pin = locator.split(".pins.", 1)[1].rsplit(".value", 1)[0]
                if value is None:
                    resolved_by = (doc.get("pins", {}).get(pin, {}) or {}).get("resolvedBy")
                    entries.append(
                        Entry(
                            rel,
                            locator,
                            f"pins.{pin}",
                            "local",
                            consumer,
                            "placeholder",
                            None,
                            str(resolved_by or "campaign resolution (C06)"),
                            None,
                            f"resolve pins.{pin} through the campaign preflight (C06 signed scope), never by hand",
                        )
                    )
                elif _DIGEST_RE.match(str(value)):
                    entries.append(
                        Entry(
                            rel, locator, f"pins.{pin}", "local", consumer, "resolved", str(value)
                        )
                    )
            elif draft and fld in ("configDigest", "signature") and value is None:
                entries.append(
                    Entry(
                        rel,
                        locator,
                        fld,
                        "local",
                        "ml/src/aivo_ml/training campaign admission (release authority gate)",
                        "hold-marker",
                        None,
                        "signed release authority (authorized human reviewer; C06 resolves the run plan first)",
                        None,
                        f"sign the release authority after the run plan is fully resolved: the DRAFT stays unsigned by design ({rel})",
                        "honest missing prerequisite, never filled by tooling",
                    )
                )
            elif isinstance(value, str) and (
                _SET_ME_RE.search(value) or value == PLACEHOLDER_DIGEST
            ):
                entries.append(
                    Entry(
                        rel,
                        locator,
                        fld,
                        "local",
                        consumer,
                        "hold-marker" if value == PLACEHOLDER_DIGEST else "placeholder",
                        _preview(value),
                        "campaign resolution (C06)",
                        None,
                        f"resolve {fld} in {rel}",
                    )
                )
    return entries


# ── model-program truth pins ──────────────────────────────────────────


def scan_truth_pins(root: Path = REPO_ROOT) -> list[Entry]:
    entries: list[Entry] = []
    path = root / "docs" / "aivo-model-program" / "MODEL_PROGRAM_TRUTH.json"
    if not path.exists():
        return entries
    rel = repo_relative(path, root)
    consumer = "scripts/ci/check-model-program-truth.mjs (truth gate)"
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return entries
    for locator, value in _walk(doc):
        if not isinstance(value, str):
            continue
        fld = locator[2:]
        if value == PLACEHOLDER_DIGEST:
            entries.append(
                Entry(
                    rel,
                    locator,
                    fld,
                    "ci",
                    consumer,
                    "hold-marker",
                    value,
                    "signed build / real binding",
                    None,
                    f"resolve the HOLD at {rel} {fld} only from a signed artifact",
                )
            )
        elif _SET_ME_RE.search(value) or "REPLACE_WITH" in value:
            entries.append(
                Entry(
                    rel,
                    locator,
                    fld,
                    "ci",
                    consumer,
                    "placeholder",
                    _preview(value),
                    "truth-file author",
                    None,
                    f"reconcile {fld} in {rel} against current scoped evidence",
                )
            )
        elif _DIGEST_RE.match(value):
            entries.append(Entry(rel, locator, fld, "ci", consumer, "resolved", value))
    return entries


# ── fixtures ──────────────────────────────────────────────────────────


def scan_fixtures(root: Path = REPO_ROOT, max_bytes: int = 512 * 1024) -> list[Entry]:
    entries: list[Entry] = []
    base = root / "ml" / "tests" / "fixtures"
    if not base.exists():
        return entries
    consumer = "ml/tests (pytest fixtures; never a release target)"
    for path in sorted(base.rglob("*.json")):
        try:
            if path.stat().st_size > max_bytes:
                continue
            text = path.read_text(encoding="utf-8")
        except OSError:
            continue
        rel = repo_relative(path, root)
        hits = 0
        if PLACEHOLDER_DIGEST in text:
            hits += 1
        if _SET_ME_RE.search(text) or "REPLACE_WITH" in text:
            hits += 1
        if re.search(r"sha256:([a-f])\1{63}", text):
            hits += 1
        if hits:
            entries.append(
                Entry(
                    rel,
                    "$",
                    "document",
                    "local",
                    consumer,
                    "fixture",
                    None,
                    None,
                    None,
                    None,
                    "test fixture: synthetic/placeholder values by design",
                )
            )
    return entries


# ── assembly ──────────────────────────────────────────────────────────


def build_inventory(root: Path = REPO_ROOT, source_sha: str | None = None) -> dict[str, Any]:
    entries: list[Entry] = []
    for scanner in (
        scan_runpod_templates,
        scan_fleet,
        scan_k8s_manifests,
        scan_dockerfiles,
        scan_adapter_runs,
        scan_truth_pins,
        scan_fixtures,
    ):
        entries.extend(scanner(root))
    rows = sorted(
        (e.to_dict() for e in entries), key=lambda r: (r["path"], r["locator"], r["field"])
    )
    by_class: dict[str, int] = dict.fromkeys(CLASSES, 0)
    by_env: dict[str, int] = dict.fromkeys(ENVIRONMENTS, 0)
    for row in rows:
        by_class[row["class"]] = by_class.get(row["class"], 0) + 1
        by_env[row["environment"]] = by_env.get(row["environment"], 0) + 1
    doc: dict[str, Any] = {
        "kind": INVENTORY_KIND,
        "generatedAt": _now(),
        "sourceSha": source_sha or "unknown",
        "classes": list(CLASSES),
        "rule": (
            "every placeholder/hold-marker on an executable target carries a producer and a "
            "requiredAction; supported secret references, fixtures and retired examples are "
            "not placeholders; paths are repository-relative"
        ),
        "summary": {
            "entries": len(rows),
            "byClass": by_class,
            "byEnvironment": by_env,
            "unresolvedExecutable": sum(1 for r in rows if r["class"] in UNRESOLVED_CLASSES),
        },
        "entries": rows,
    }
    doc["issues"] = check_inventory(doc)
    doc["contentDigest"] = (
        "sha256:"
        + hashlib.sha256(
            json.dumps(rows, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode(
                "utf-8"
            )
        ).hexdigest()
    )
    return doc


def check_inventory(doc: dict[str, Any]) -> list[str]:
    """Issue list; empty = every unresolved executable field has an owner,
    no executable target carries a secret value, no machine path leaked."""
    issues: list[str] = []
    for row in doc.get("entries") or []:
        key = f"{row.get('path')}:{row.get('locator')}"
        if row.get("class") not in CLASSES:
            issues.append(f"unknown-class:{key}:{row.get('class')}")
        if row.get("environment") not in ENVIRONMENTS:
            issues.append(f"unknown-environment:{key}")
        if row.get("class") in UNRESOLVED_CLASSES and not (
            row.get("producer") and row.get("requiredAction")
        ):
            issues.append(f"unclassified-unresolved:{key}")
        if "secret-value" in (row.get("tags") or []):
            issues.append(f"secret-value-in-executable-target:{key}")
        for fld in ("path", "currentEvidence", "locator"):
            value = row.get(fld)
            if isinstance(value, str) and (value.startswith("/") or _MACHINE_PATH_RE.match(value)):
                issues.append(f"absolute-path-in-inventory:{key}:{fld}")
    return sorted(set(issues))
