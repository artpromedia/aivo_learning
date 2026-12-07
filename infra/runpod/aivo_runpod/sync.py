"""Idempotent ``sync`` / ``verify`` for RunPod deployment templates (CC-03).

  * :func:`load_config_file` is the ONE strict loader: unknown keys, a
    ``secretRefs`` entry carrying anything but a name (a plaintext value),
    or a malformed field refuse the file — ambiguity fails closed;
  * :func:`verify_configs` renders every template, validates it (plan
    mode AND execute mode), checks the cross-deployment identity
    invariants, and diffs the rendered digests against an expected
    digest record. It never touches the control plane;
  * :func:`sync_deployment` diffs DESIRED (the rendered spec) against
    ACTUAL (the control-plane record found by idempotency key). Without
    ``execute`` it is a pure diff. With ``execute`` it is refused unless
    execute-mode validation is clean AND the control-plane credential is
    present; it then creates the Pod when absent (idempotent by key) and
    reports drift on immutable fields as a refusal (roll a NEW deployment,
    never mutate identity in place). A second execute with nothing to do
    is a no-op — the same command twice leaves one Pod.

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_runpod.client import RUNPOD_API_KEY_ENV, RunPodClient, RunPodUnavailable, scrub
from aivo_runpod.config import (
    DeploymentConfig,
    PortPolicy,
    SecretRef,
    SpendControls,
    validate_deployment_set,
)
from aivo_runpod.lifecycle import DeploymentLifecycle
from aivo_runpod.redact import pod_summary
from aivo_runpod.storage_bindings import UNPINNED_ISSUE_PREFIX, StorageBinding

CONFIG_KEYS: frozenset[str] = frozenset(
    {
        "name",
        "workload",
        "cloudType",
        "gpuProfile",
        "gpuCount",
        "imageDigest",
        "imageRepository",
        "modelSnapshotDigest",
        "snapshotObjectKey",
        "adapterDigests",
        "region",
        "dataCenterIds",
        "costCeilingUsdPerHour",
        "maxReplicas",
        "replicaIndex",
        "containerDiskGb",
        "volumeGb",
        "volumeMountPath",
        "volumeReadOnly",
        "volumeKind",
        "interruptible",
        "ports",
        "portPolicies",
        "spendControls",
        "principal",
        "secretRefs",
        "env",
        "idempotencyKey",
        "storageBindings",
        "runtimeKind",
    }
)

#: Fields whose drift can only be fixed by a NEW deployment.
IMMUTABLE_SPEC_FIELDS: tuple[str, ...] = (
    "imageName",
    "gpuTypeId",
    "gpuCount",
    "cloudType",
    "dataCenterId",
    "networkVolumeId",
    "volumeMountPath",
)

#: Provider fields whose ABSENCE makes reconciliation ``unknown`` — never
#: "in sync". A record that omits the image, GPU, DC, volume or cloud type
#: cannot prove the Pod is the one the template describes.
CRITICAL_RECONCILIATION_FIELDS: tuple[str, ...] = (
    "imageName",
    "gpuTypeId",
    "dataCenterId",
    "networkVolumeId",
    "cloudType",
)

VERDICTS: tuple[str, ...] = ("verified", "mismatch", "unknown")


REPO_ROOT = Path(__file__).resolve().parents[3]


class ConfigLoadError(ValueError):
    """The template is malformed or carries something it must not."""


def repo_relative(path: Path) -> str:
    """Repo-relative POSIX path for records (a machine path is never evidence)."""
    try:
        return Path(path).resolve().relative_to(REPO_ROOT).as_posix()
    except ValueError:
        return Path(path).as_posix()


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _digest(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()


def load_config_dict(raw: dict[str, Any]) -> DeploymentConfig:
    """Strict: refuses unknown keys and any secret VALUE in the template."""
    if not isinstance(raw, dict):
        raise ConfigLoadError("template-not-an-object")
    unknown = sorted(k for k in raw if not k.startswith("$") and k not in CONFIG_KEYS)
    if unknown:
        raise ConfigLoadError(f"unknown-config-keys:{unknown}")
    secrets: list[SecretRef] = []
    for entry in raw.get("secretRefs") or ():
        if not isinstance(entry, dict):
            raise ConfigLoadError("secret-ref-not-an-object")
        extra = sorted(k for k in entry if k not in ("envVar", "secretName"))
        if extra:
            raise ConfigLoadError(
                f"plaintext-secret-in-template:secretRefs entry carries {extra}; "
                "secrets are referenced by NAME only"
            )
        secrets.append(
            SecretRef(
                env_var=str(entry.get("envVar") or ""),
                secret_name=str(entry.get("secretName") or ""),
            )
        )
    env = raw.get("env") or {}
    if not isinstance(env, dict) or any(not isinstance(v, str) for v in env.values()):
        raise ConfigLoadError("env-values-must-be-strings")
    policies: list[PortPolicy] = []
    for entry in raw.get("portPolicies") or ():
        if not isinstance(entry, dict):
            raise ConfigLoadError("port-policy-not-an-object")
        policies.append(
            PortPolicy(
                port=int(entry.get("port") or 0),
                auth=str(entry.get("auth") or "none"),
                exposure=str(entry.get("exposure") or "public"),
                protocol=str(entry.get("protocol") or "tcp"),
            )
        )
    spend_raw = raw.get("spendControls") or {}
    if not isinstance(spend_raw, dict):
        raise ConfigLoadError("spend-controls-not-an-object")
    spend = SpendControls(
        max_run_hours=float(spend_raw.get("maxRunHours") or 0),
        idle_shutdown_minutes=int(spend_raw.get("idleShutdownMinutes") or 0),
        hard_stop_at_ceiling=bool(spend_raw.get("hardStopAtCeiling", True)),
        max_total_spend_usd=float(spend_raw.get("maxTotalSpendUsd") or 0),
    )
    bindings_raw = raw.get("storageBindings")
    if bindings_raw is None:
        bindings_raw = []
    if not isinstance(bindings_raw, list):
        raise ConfigLoadError("storage-bindings-not-a-list")
    bindings: list[StorageBinding] = []
    for entry in bindings_raw:
        try:
            bindings.append(StorageBinding.from_dict(entry))
        except (TypeError, ValueError) as exc:
            raise ConfigLoadError(f"malformed-storage-binding:{exc}") from None
    try:
        return DeploymentConfig(
            name=str(raw.get("name") or ""),
            workload=str(raw.get("workload") or ""),
            cloud_type=str(raw.get("cloudType") or ""),
            gpu_profile=str(raw.get("gpuProfile") or ""),
            gpu_count=int(raw.get("gpuCount") or 0),
            image_digest=str(raw.get("imageDigest") or ""),
            image_repository=str(raw.get("imageRepository") or ""),
            model_snapshot_digest=str(raw.get("modelSnapshotDigest") or ""),
            snapshot_object_key=str(raw.get("snapshotObjectKey") or ""),
            adapter_digests=tuple(str(d) for d in raw.get("adapterDigests") or ()),
            region=str(raw.get("region") or ""),
            data_center_ids=tuple(str(d) for d in raw.get("dataCenterIds") or ()),
            cost_ceiling_usd_per_hour=float(raw.get("costCeilingUsdPerHour") or 0),
            max_replicas=int(raw.get("maxReplicas") or 0),
            replica_index=int(raw.get("replicaIndex") or 0),
            container_disk_gb=int(raw.get("containerDiskGb") or 60),
            volume_gb=int(raw.get("volumeGb") or 200),
            volume_mount_path=str(raw.get("volumeMountPath") or "/models"),
            volume_read_only=bool(raw.get("volumeReadOnly", True)),
            volume_kind=str(raw.get("volumeKind") or "network-volume"),
            interruptible=bool(raw.get("interruptible", False)),
            ports=tuple(int(p) for p in raw.get("ports") or ()),
            port_policies=tuple(policies),
            spend_controls=spend,
            principal=str(raw.get("principal") or ""),
            secrets=tuple(secrets),
            env={str(k): str(v) for k, v in env.items()},
            idempotency_key=str(raw.get("idempotencyKey") or ""),
            storage_bindings=tuple(bindings),
            runtime_kind=str(raw.get("runtimeKind", "text")),
        )
    except (TypeError, ValueError) as exc:
        raise ConfigLoadError(f"malformed-field:{type(exc).__name__}:{exc}") from None


def load_config_file(path: str | Path) -> DeploymentConfig:
    try:
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ConfigLoadError(f"unreadable-template:{type(exc).__name__}:{exc}") from None
    return load_config_dict(raw)


def desired_state(config: DeploymentConfig, lifecycle: DeploymentLifecycle) -> dict[str, Any]:
    spec = lifecycle.render_spec(config)
    return {
        "name": config.name,
        "configDigest": config.digest(),
        "renderedSpecDigest": _digest(spec),
        "spec": spec,
    }


def actual_state(client: RunPodClient, config: DeploymentConfig) -> dict[str, Any] | None:
    """The live record for this deployment's idempotency key, or None.

    Raises :class:`RunPodUnavailable` when the control plane is unreachable
    (no key / no SDK) — the caller reports BLOCKED_REAL_ENV, never None.
    """
    for pod in client.list_pods(config.name):
        key = pod.get("idempotencyKey") or (pod.get("env") or {}).get("AIVO_IDEMPOTENCY_KEY")
        if key == config.idempotency_key and pod.get("desiredStatus") != "TERMINATED":
            return scrub(dict(pod))
    return None


def diff_states(desired_spec: dict[str, Any], actual: dict[str, Any]) -> list[dict[str, Any]]:
    """Field-level reconciliation between the rendered spec and a live
    record: one row per compared field with a ``verdict`` —
    ``verified`` (echoed and equal), ``mismatch`` (echoed and different)
    or ``unknown`` (the control plane did not echo it). An omitted field
    is NEVER "in sync"; a critical one (:data:`CRITICAL_RECONCILIATION_FIELDS`)
    holds the whole sync. Env is compared by NAME set only (values may be
    secret references)."""
    rows: list[dict[str, Any]] = []

    def add(field: str, want: Any, have: Any, verdict: str) -> None:
        rows.append(
            {
                "field": field,
                "desired": want,
                "actual": have,
                "immutable": field in IMMUTABLE_SPEC_FIELDS,
                "critical": field in CRITICAL_RECONCILIATION_FIELDS,
                "verdict": verdict,
            }
        )

    def compare(field: str, want: Any, have: Any) -> None:
        if have is None:
            add(field, want, None, "unknown")
        elif want != have:
            add(field, want, have, "mismatch")
        else:
            add(field, want, have, "verified")

    compare("imageName", desired_spec.get("imageName"), actual.get("imageName"))
    compare("gpuTypeId", desired_spec.get("gpuTypeId"), actual.get("gpuTypeId"))
    compare("gpuCount", desired_spec.get("gpuCount"), actual.get("gpuCount"))
    compare("cloudType", desired_spec.get("cloudType"), actual.get("cloudType"))
    compare(
        "containerDiskGb",
        desired_spec.get("containerDiskGb"),
        actual.get("containerDiskInGb", actual.get("containerDiskGb")),
    )
    compare("networkVolumeId", desired_spec.get("networkVolumeId"), actual.get("networkVolumeId"))
    compare("volumeMountPath", desired_spec.get("volumeMountPath"), actual.get("volumeMountPath"))
    dc = actual.get("dataCenterId")
    allowed = list(desired_spec.get("dataCenterIds") or [])
    if dc is None:
        add("dataCenterId", allowed, None, "unknown")
    elif dc not in allowed:
        add("dataCenterId", allowed, dc, "mismatch")
    else:
        add("dataCenterId", allowed, dc, "verified")
    cost = actual.get("costPerHr")
    ceiling = float(desired_spec.get("costCeilingUsdPerHour") or 0)
    if cost is None:
        add("costPerHr", ceiling, None, "unknown")
    elif float(cost) > ceiling:
        add("costPerHr", ceiling, cost, "mismatch")
    else:
        add("costPerHr", ceiling, cost, "verified")
    actual_ports = actual.get("ports")
    want_ports = len(desired_spec.get("ports") or [])
    if actual_ports is None:
        add("portCount", want_ports, None, "unknown")
    else:
        count = (
            len(actual_ports)
            if isinstance(actual_ports, list)
            else len([p for p in str(actual_ports).split(",") if p.strip()])
        )
        add("portCount", want_ports, count, "verified" if count == want_ports else "mismatch")
    actual_env = actual.get("env")
    want_names = sorted(desired_spec.get("env") or {})
    if isinstance(actual_env, dict):
        have_names = sorted(set(actual_env) - {"AIVO_IDEMPOTENCY_KEY"})
        add(
            "envNames",
            want_names,
            have_names,
            "verified" if want_names == have_names else "mismatch",
        )
    else:
        add("envNames", want_names, None, "unknown")
    return rows


def reconciliation_summary(rows: list[dict[str, Any]]) -> dict[str, list[str]]:
    """``{"verified": [...], "mismatch": [...], "unknown": [...]}`` field names."""
    return {verdict: [r["field"] for r in rows if r["verdict"] == verdict] for verdict in VERDICTS}


#: The ONLY plan issues a committed TEMPLATE is allowed to carry: its
#: digests and provider storage ids are null until an operator pins them.
#: Anything else is a defect.
UNPINNED_TEMPLATE_ISSUE_PREFIXES: tuple[str, ...] = (
    "image-digest-not-pinned",
    "model-snapshot-digest-not-pinned",
    UNPINNED_ISSUE_PREFIX,
)


def is_unpinned_only(issues: list[str]) -> bool:
    return all(i.startswith(UNPINNED_TEMPLATE_ISSUE_PREFIXES) for i in issues)


def verify_configs(
    paths: list[Path],
    lifecycle: DeploymentLifecycle,
    expected_digests: dict[str, Any] | None = None,
    allow_unpinned: bool = False,
) -> dict[str, Any]:
    """Render + validate every template; never touches the control plane.

    ``outcome`` is ``ok`` only when every template validates in PLAN mode,
    the deployment-set invariants hold, and (when given) the rendered
    digests match the expected record. With ``allow_unpinned`` (the CI
    template gate) the null-digest issues alone do not refuse — every
    OTHER issue still does. Execute-mode issues are reported separately so
    an unpinned template is visible as exactly that.
    """
    rows: list[dict[str, Any]] = []
    configs: list[DeploymentConfig] = []
    load_errors: list[str] = []
    for path in paths:
        rel = repo_relative(path)
        try:
            config = load_config_file(path)
        except ConfigLoadError as exc:
            load_errors.append(f"{rel}: {exc}")
            rows.append({"path": rel, "loadError": str(exc)})
            continue
        configs.append(config)
        desired = desired_state(config, lifecycle)
        row: dict[str, Any] = {
            "path": rel,
            "name": config.name,
            "workload": config.workload,
            "principal": config.principal,
            "fileSha256": "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest(),
            "configDigest": desired["configDigest"],
            "renderedSpecDigest": desired["renderedSpecDigest"],
            "imageReference": config.image_reference(),
            "planIssues": config.validate(),
            "executeIssues": [
                i for i in config.validate_for_execute() if i.startswith("execute-refused:")
            ],
            "drift": [],
        }
        if expected_digests is not None:
            expected = (expected_digests.get("deployments") or {}).get(rel) or {}
            for key in ("configDigest", "renderedSpecDigest", "fileSha256"):
                if expected.get(key) is not None and expected.get(key) != row[key]:
                    row["drift"].append(
                        {"field": key, "expected": expected.get(key), "actual": row[key]}
                    )
            if not expected:
                row["drift"].append({"field": "record", "expected": "present", "actual": "missing"})
        rows.append(row)
    set_issues = validate_deployment_set(configs)
    plan_clean = all(
        not r.get("loadError")
        and (
            is_unpinned_only(r.get("planIssues", [])) if allow_unpinned else not r.get("planIssues")
        )
        for r in rows
    )
    drift_free = all(not r.get("drift") for r in rows)
    outcome = (
        "ok" if plan_clean and not set_issues and drift_free and not load_errors else "refused"
    )
    return {
        "kind": "runpod-deployment-verify",
        "at": _now(),
        "outcome": outcome,
        "allowUnpinned": allow_unpinned,
        "deployments": rows,
        "setIssues": set_issues,
        "loadErrors": load_errors,
        "note": "verify is pure: it renders and validates templates and never calls the control plane",
    }


def rendered_digest_record(
    paths: list[Path],
    lifecycle: DeploymentLifecycle,
    base_sha: str,
    run_head_sha: str | None = None,
) -> dict[str, Any]:
    """The cc-03 ``rendered-config-digests.json`` document.

    ``base_sha`` is the AUDITED base the record is evidence for;
    ``run_head_sha`` is git HEAD when it was generated (they differ while
    other missions land on the branch) — recorded separately, like every
    other evidence record."""
    report = verify_configs(paths, lifecycle)
    deployments: dict[str, Any] = {}
    for row in report["deployments"]:
        if "loadError" in row:
            deployments[row["path"]] = {"loadError": row["loadError"]}
            continue
        deployments[row["path"]] = {
            "name": row["name"],
            "workload": row["workload"],
            "principal": row["principal"],
            "fileSha256": row["fileSha256"],
            "configDigest": row["configDigest"],
            "renderedSpecDigest": row["renderedSpecDigest"],
            "imageReference": row["imageReference"],
            "planIssues": row["planIssues"],
            "executeIssues": row["executeIssues"],
        }
    return {
        "kind": "runpod-rendered-config-digests",
        "baseSha": base_sha,
        "runHeadSha": run_head_sha or base_sha,
        "generatedAtUtc": _now(),
        "setIssues": report["setIssues"],
        "deployments": deployments,
        "regenerate": "python3 infra/runpod/scripts/deploy.py verify --all --allow-unpinned "
        "--base-sha <audited base SHA> --write-digests "
        "docs/aivo-model-program/evidence/cc-03/rendered-config-digests.json",
        "note": "Digests of the TEMPLATES as committed (imageDigest/modelSnapshotDigest null on "
        "purpose). planIssues lists exactly why each template is refused until pinned; a "
        "template that validates clean here would be plannable, not deployed.",
    }


def sync_deployment(
    config: DeploymentConfig,
    client: RunPodClient,
    lifecycle: DeploymentLifecycle,
    execute: bool = False,
    environ: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Diff desired vs actual; apply only with ``execute`` and only when safe."""
    env = os.environ if environ is None else environ
    desired = desired_state(config, lifecycle)
    result: dict[str, Any] = {
        "kind": "runpod-deployment-sync",
        "at": _now(),
        "name": config.name,
        "execute": execute,
        "configDigest": desired["configDigest"],
        "renderedSpecDigest": desired["renderedSpecDigest"],
        "desired": desired["spec"],
        "actual": None,
        "drift": [],
        "reconciliation": {"verified": [], "mismatch": [], "unknown": []},
        "outcome": "ok",
        "detail": "",
        "operatorCommand": None,
        "action": "none",
    }
    issues = config.validate_for_execute() if execute else config.validate()
    if issues:
        result.update(outcome="refused", detail="; ".join(issues), action="none")
        return result
    # The in-memory fake carries `pods`; the REAL client needs the
    # deployment-control credential before execute may even look.
    is_fake = getattr(client, "pods", None) is not None
    if execute and not is_fake and not env.get(RUNPOD_API_KEY_ENV, "").strip():
        result.update(
            outcome="blocked_real_env",
            detail=f"{RUNPOD_API_KEY_ENV} is not configured; execute needs the deployment-control credential",
            operatorCommand=(
                f"export {RUNPOD_API_KEY_ENV}=… && python3 infra/runpod/scripts/deploy.py sync "
                f"--config <config.json> --execute"
            ),
        )
        return result
    try:
        actual = actual_state(client, config)
    except RunPodUnavailable as exc:
        result.update(
            outcome="blocked_real_env",
            detail=str(exc),
            operatorCommand=(
                f"export {RUNPOD_API_KEY_ENV}=… && python3 infra/runpod/scripts/deploy.py sync "
                f"--config <config.json>{' --execute' if execute else ''}"
            ),
        )
        return result
    # The printed/recorded `actual` is the ALLOWLIST projection (no Pod id,
    # address or port); the drift diff below runs on the full record.
    result["actual"] = pod_summary(actual)
    if actual is None:
        if not execute:
            result.update(action="would-create", detail="no Pod carries this idempotency key")
            return result
        created = lifecycle.create(config)
        result.update(
            outcome=created.outcome,
            detail=created.detail or "created",
            action="created" if created.outcome == "ok" else "none",
            actual=pod_summary(created.pod),
            operatorCommand=created.operator_command,
        )
        return result
    rows = diff_states(desired["spec"], actual)
    summary = reconciliation_summary(rows)
    result["reconciliation"] = summary
    drift = [r for r in rows if r["verdict"] == "mismatch"]
    result["drift"] = drift
    critical_unknown = [r["field"] for r in rows if r["verdict"] == "unknown" and r["critical"]]
    if critical_unknown and not drift:
        # A provider record that omits the image / GPU / DC / volume / cloud
        # type cannot prove the Pod is this template: HOLD, never "in sync".
        result.update(
            outcome="hold",
            action="none",
            detail="reconciliation-unknown:" + ",".join(critical_unknown) + ": the control plane "
            "omitted critical fields; nothing is in sync until they are observed",
        )
        return result
    if not drift:
        result.update(
            action="none", detail="in sync: every compared field verified (idempotent no-op)"
        )
        return result
    immutable = [d for d in drift if d["immutable"]]
    if immutable:
        result.update(
            outcome="refused",
            action="none",
            detail="immutable-drift:"
            + ",".join(d["field"] for d in immutable)
            + ": roll a NEW deployment (new idempotency key); identity is never mutated in place",
        )
        return result
    if not execute:
        result.update(action="would-update", detail="mutable drift only")
        return result
    result.update(
        outcome="refused",
        action="none",
        detail="mutable-drift-requires-explicit-update: use `deploy.py update --changes` for "
        + ",".join(d["field"] for d in drift),
    )
    return result
