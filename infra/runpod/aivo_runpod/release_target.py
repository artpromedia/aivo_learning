"""Release-target compiler (C01): ONE versioned, fully-resolved release
configuration per deployment template — or an honest list of what is
still missing and who produces it.

``compile_release_target`` takes the canonical ``DeploymentConfig``
template (the source example, never edited), the signed image evidence
(``aivo.image-evidence/1`` or the committed supply-chain record), the
signed snapshot document (approval ladder), and the REAL observations an
operator obtained separately — the registry readback (the only source of
a deployment id), the RunPod volume observations and the GPU catalog
observation — and emits an ``aivo.release-target/1`` document that holds
exactly: image repository + digest (cross-checked against the evidence,
never silently copied; a training digest can never land on the inference
repository), model id/version, weights/tokenizer/manifest/bundle digests,
source SHA, startup command, allowed stage, GPU profile + data centre,
storage bindings (resource ids), endpoint/auth REFERENCES (names only),
budget, rollback.

Every field the inputs cannot resolve lands in ``unresolved`` with the
producer and the exact operator action. ``resolved`` is true only when
that list is empty AND validation passed. Validation refuses placeholder
digests, mutable tags, ``<set-me:…>``/``PLACEHOLDER`` markers, fixture
hosts, wrong-environment URLs, missing storage resource ids, an inline
deployment id, and any secret VALUE.

Compile never touches the network. The renderers turn a target into the
RunPod create spec (byte-equal to ``DeploymentLifecycle.render_spec`` for
the same template — one canonical renderer, two entrypoints), the v2
create request, the per-replica Kubernetes binding ConfigMap and the
gateway environment (URL + revision; tokens by NAME only).

Stdlib-only; ``aivo_ml`` (signature verification) and ``ml/runtime``
(pool profiles, vLLM argv) are imported lazily and their absence is
reported as ``blocked_real_env`` — never as a pass.
"""

from __future__ import annotations

import copy
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from aivo_runpod.client import FakeRunPodClient
from aivo_runpod.config import (
    APPROVED_IMAGE_REPOSITORIES,
    GPU_PROFILES,
    PLACEHOLDER_DIGEST,
    DeploymentConfig,
    is_known_secret_name,
    principal_for_secret,
    secret_class,
)
from aivo_runpod.lifecycle import DeploymentLifecycle
from aivo_runpod.restv2 import build_create_body
from aivo_runpod.sync import CONFIG_KEYS, ConfigLoadError, diff_states, load_config_dict

RELEASE_TARGET_KIND = "aivo.release-target/1"
IMAGE_EVIDENCE_KIND = "aivo.image-evidence/1"
ENVIRONMENTS: tuple[str, ...] = ("staging", "production")
#: ci/components.json environments.<env>.namespace (gateway) and the
#: model-serving overlays (serving plane).
ENVIRONMENT_NAMESPACES: dict[str, dict[str, str]] = {
    "staging": {"gateway": "aivo-staging", "serving": "aivo-model-serving-staging"},
    "production": {"gateway": "aivo-prod", "serving": "aivo-model-serving"},
}
#: Namespace tokens that must never appear in a target compiled for the
#: OTHER environment (the production serving namespace is a prefix of the
#: staging one, so it is matched on its service suffix).
WRONG_ENVIRONMENT_TOKENS: dict[str, tuple[str, ...]] = {
    "production": ("aivo-staging", "aivo-model-serving-staging"),
    "staging": ("aivo-prod", "aivo-model-serving.svc"),
}
#: Template issues that mean "an external input is not pinned yet" (an
#: honest missing prerequisite with an owner), not a defect — the F02
#: default lane tolerates exactly these; ``--deployable`` refuses them.
UNPINNED_ISSUE_PREFIXES: tuple[str, ...] = (
    "image-digest-not-pinned",
    "model-snapshot-digest-not-pinned",
    "storage-binding-resource-not-pinned",
    "storage-binding-missing",
    "execute-refused:image-digest-null",
    "execute-refused:image-digest-not-pinned",
    "execute-refused:model-snapshot-digest-null",
    "execute-refused:model-snapshot-digest-not-pinned",
    "execute-refused:snapshot-object-key-missing",
    "execute-refused:storage-binding-resource-not-pinned",
)
DEPLOYMENT_STAGES: tuple[str, ...] = ("offline", "shadow", "staging", "canary", "production")
TRAFFIC_STAGES: tuple[str, ...] = ("canary", "production")
STORAGE_PURPOSES: tuple[str, ...] = (
    "weights-cache",
    "checkpoint-staging",
    "authoritative-artifacts",
    "evidence",
)
STORAGE_KINDS: tuple[str, ...] = ("runpod-network-volume", "s3-object-store")
RELEASE_TARGET_MOUNT = "/etc/aivo/release-target.json"
INFERENCE_STARTUP_ARGV: tuple[str, ...] = (
    "python3",
    "-m",
    "supervisor",
    "--release-target",
    RELEASE_TARGET_MOUNT,
)
TRAINING_STARTUP_ARGV: tuple[str, ...] = (
    "python3",
    "-m",
    "aivo_ml.campaign",
    "--once",
    "--corpus-root=/workspace/corpora",
    "--work-dir=/workspace/work",
)
SNAPSHOT_MOUNT_DIR = "/models/current"
READBACK_COMMAND = (
    'curl -sS --header "Authorization: Bearer ${{AIVO_WORKLOAD_TOKEN}}" '
    '"${{AIVO_MODEL_PROGRAM_URL}}/deployments?modelId={model_id}&active=true" '
    "-o registry-readback.json  # token from the workload identity, never in the command text"
)

REPO_ROOT = Path(__file__).resolve().parents[3]
RELEASE_TARGETS_DIR = REPO_ROOT / "infra" / "runpod" / "release-targets"

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SHA40_RE = re.compile(r"^[0-9a-f]{40}$")
_SECRET_REF_RE = re.compile(r"^\{\{\s*RUNPOD_SECRET_([A-Z0-9_]+)\s*\}\}$")
_CREDENTIAL_RE = re.compile(
    r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}"
    r"|-----BEGIN[A-Z ]*PRIVATE KEY-----|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
)
_SECRET_NAMED_ENV_RE = re.compile(r"(_KEY|_SECRET|_TOKEN|PASSWORD|PASSWD|CREDENTIAL)(_V\d+)?$")
_PLACEHOLDER_MARKER_RE = re.compile(r"<set-me:|REPLACE_WITH|PLACEHOLDER")
_URL_RE = re.compile(r"https?://[^\s\"'<>]+")
_IMAGE_REF_RE = re.compile(
    r"^[a-z0-9.-]+(?:/[A-Za-z0-9._-]+)+(?::[A-Za-z0-9._-]+)?(?:@sha256:[0-9a-f]{64})?$"
)
_HOST_LIKE_KEY_RE = re.compile(r"(URL|HOST|ENDPOINT|url|host|endpoint)")
_FIXTURE_HOSTS = frozenset({"localhost", "127.0.0.1", "::1", "0.0.0.0", "example.com"})
_FIXTURE_SUFFIXES = (".example.com", ".test", ".invalid", ".example", ".localhost")
_SQL_RE = re.compile(r"\b(INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b", re.I)


class ReleaseTargetError(ValueError):
    """A template or input cannot be compiled at all (malformed)."""


class ReleaseTargetUnresolved(ValueError):
    """A renderer was asked to emit an executable artifact from an
    unresolved target."""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _canonical_digest(payload: Any) -> str:
    text = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


def repo_relative(path: Path) -> str:
    try:
        return Path(path).resolve().relative_to(REPO_ROOT.resolve()).as_posix()
    except ValueError:
        return Path(path).name


def git_head_sha(cwd: Path = REPO_ROOT) -> str:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607 — git from PATH by design
            check=False,
            capture_output=True,
            text=True,
            timeout=10,
            cwd=str(cwd),
        )
        return out.stdout.strip() if out.returncode == 0 else "unknown"
    except (OSError, subprocess.TimeoutExpired):
        return "unknown"


def _ml_path(*parts: str) -> None:
    target = REPO_ROOT.joinpath(*parts)
    if str(target) not in sys.path:
        sys.path.insert(0, str(target))


def _unresolved(field: str, producer: str, action: str) -> dict[str, str]:
    return {"field": field, "producer": producer, "requiredAction": action}


def is_unpinned_issue(issue: str) -> bool:
    text = issue.removeprefix("template:")
    return text.startswith(UNPINNED_ISSUE_PREFIXES)


def is_unpinned_only(issues: list[str]) -> bool:
    """True when every issue is an unpinned external input (empty = True)."""
    return all(is_unpinned_issue(i) for i in issues)


# ── input loading ─────────────────────────────────────────────────────


def load_json(path: str | Path) -> Any:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ReleaseTargetError(
            f"unreadable-input:{Path(path).name}:{type(exc).__name__}"
        ) from None


def load_template(path: str | Path) -> tuple[dict[str, Any], DeploymentConfig, dict[str, Any]]:
    """``(raw, config, extensions)`` — the raw template JSON, the typed
    config (strict loader over the canonical keys) and the extension keys
    other slices add to templates (``storageBindings`` …) read directly."""
    raw = load_json(path)
    if not isinstance(raw, dict):
        raise ReleaseTargetError("template-not-an-object")
    canonical = {k: v for k, v in raw.items() if k in CONFIG_KEYS or k.startswith("$")}
    extensions = {k: v for k, v in raw.items() if k not in canonical}
    try:
        config = load_config_dict(canonical)
    except ConfigLoadError as exc:
        raise ReleaseTargetError(f"template-load:{exc}") from None
    return raw, config, extensions


def snapshot_document_path_for(config: DeploymentConfig) -> Path | None:
    """``snapshots/<candidate>/<revision>/…`` → ``ml/approvals/<candidate>/00-snapshot.json``."""
    key = config.snapshot_object_key or ""
    parts = key.split("/")
    if len(parts) < 4 or parts[0] != "snapshots":
        return None
    candidate = REPO_ROOT / "ml" / "approvals" / parts[1] / "00-snapshot.json"
    return candidate if candidate.exists() else None


# ── section builders ──────────────────────────────────────────────────


def _image_section(
    config: DeploymentConfig,
    evidence: dict[str, Any] | None,
    issues: list[str],
    unresolved: list[dict[str, str]],
) -> dict[str, Any]:
    repository = config.resolved_image_repository()
    expected_repo = APPROVED_IMAGE_REPOSITORIES.get(config.workload)
    section: dict[str, Any] = {
        "repository": repository,
        "digest": config.image_digest,
        "reference": config.image_reference(),
        "workload": config.workload,
        "sourceCommit": None,
        "evidence": None,
    }
    if expected_repo and repository != expected_repo:
        issues.append(f"image-repository-workload-mismatch:{repository}!={expected_repo}")
    if not isinstance(evidence, dict):
        unresolved.append(
            _unresolved(
                "image.evidence",
                "supply-chain workflow (model-serving-image-supply-chain / model-intake-gpu-qualification)",
                "pass --image-evidence infra/k8s/model-serving/supply-chain-record.json (or the workflow's aivo.image-evidence/1 document)",
            )
        )
        return section
    record: dict[str, Any] = {}
    other_digest: str | None = None
    kind = str(evidence.get("kind") or "")
    if kind == IMAGE_EVIDENCE_KIND:
        # The lanes emit the digests nested (``sbom.digest``, ``scan.digest``,
        # ``provenance.digest``, ``baseImage.digest`` — the shape
        # check-image-evidence-policy.mjs validates); the flat keys are an
        # older spelling still accepted so neither form reads as unproven.
        def _nested(section: str, flat_key: str) -> Any:
            node = evidence.get(section)
            nested = node.get("digest") if isinstance(node, dict) else None
            return nested if nested is not None else evidence.get(flat_key)

        scan = evidence.get("scan") if isinstance(evidence.get("scan"), dict) else {}
        record = {
            "kind": kind,
            "image": evidence.get("image"),
            "imageDigest": evidence.get("imageDigest"),
            "sourceCommit": evidence.get("sourceCommit"),
            "baseImageDigest": _nested("baseImage", "baseImageDigest"),
            "sbomDigest": _nested("sbom", "sbomDigest"),
            "scanDigest": _nested("scan", "scanDigest"),
            "provenanceDigest": _nested("provenance", "provenanceDigest"),
            "signature": evidence.get("signature"),
            "scanCounts": scan.get("counts"),
            "scanTool": {k: scan.get(k) for k in ("tool", "version", "dbBuilt")},
            "securityReviewStatus": evidence.get("securityReviewStatus"),
            "builtAt": evidence.get("builtAt"),
        }
    else:
        key = "image" if config.workload == "inference" else "trainingImage"
        other_key = "trainingImage" if key == "image" else "image"
        rec = evidence.get(key) if isinstance(evidence.get(key), dict) else None
        other = evidence.get(other_key) if isinstance(evidence.get(other_key), dict) else {}
        other_digest = other.get("imageDigest")
        if rec is None:
            issues.append(f"image-evidence-missing-record:{key}")
            return section
        att = rec.get("attestations") if isinstance(rec.get("attestations"), dict) else {}
        review = rec.get("securityReview") if isinstance(rec.get("securityReview"), dict) else {}
        record = {
            "kind": f"supply-chain-record/{evidence.get('recordVersion', '?')}:{key}",
            "image": rec.get("name"),
            "imageDigest": rec.get("imageDigest"),
            "sourceCommit": rec.get("sourceCommit"),
            "baseImageDigest": (rec.get("baseImage") or {}).get("digest"),
            "sbomDigest": (att.get("sbom") or {}).get("digest"),
            "scanDigest": (att.get("vulnerabilityScan") or {}).get("digest"),
            "provenanceDigest": (att.get("provenance") or {}).get("digest"),
            "signature": att.get("signature"),
            "scanCounts": review.get("observed")
            or (att.get("vulnerabilityScan") or {}).get("observed"),
            "scanTool": {
                "tool": review.get("scanner"),
                "version": review.get("scannerVersion"),
                "dbBuilt": review.get("databaseBuilt"),
            },
            "securityReviewStatus": review.get("status"),
            "builtAt": rec.get("buildTimestamp"),
        }
    section["evidence"] = record
    section["sourceCommit"] = record.get("sourceCommit")
    if record.get("image") and record.get("image") != repository:
        issues.append(f"image-evidence-repository-mismatch:{record.get('image')}")
    if record.get("imageDigest") != config.image_digest:
        if other_digest and config.image_digest == other_digest:
            issues.append(
                "image-digest-cross-workload-copy: the template pins the OTHER workload's "
                "signed digest on this repository"
            )
        issues.append("image-digest-evidence-mismatch")
    commit = str(record.get("sourceCommit") or "")
    if not _SHA40_RE.match(commit):
        issues.append("image-evidence-source-commit-invalid")
    for name in ("sbomDigest", "scanDigest", "provenanceDigest"):
        if not _DIGEST_RE.match(str(record.get(name) or "")):
            unresolved.append(
                _unresolved(
                    f"image.evidence.{name}",
                    "supply-chain workflow (SBOM / scan / provenance attestation for THIS digest)",
                    f"produce {name} for {config.image_reference()} through the supply-chain workflow and record it",
                )
            )
    if not isinstance(record.get("signature"), dict):
        unresolved.append(
            _unresolved(
                "image.evidence.signature",
                "supply-chain workflow (cosign keyless signature)",
                f"cosign verify {config.image_reference()} --certificate-identity-regexp '.*artpromedia.*' and record the identity",
            )
        )
    counts = record.get("scanCounts") if isinstance(record.get("scanCounts"), dict) else {}
    critical = counts.get("critical")
    if isinstance(critical, int) and critical > 0:
        issues.append(f"image-scan-critical-findings:{critical}")
    status = str(record.get("securityReviewStatus") or "").upper()
    if status == "HOLD":
        high = counts.get("high")
        unresolved.append(
            _unresolved(
                "image.securityReview",
                "security reviewer over the supply-chain workflow output (C10)",
                f"record an evidence-backed disposition for the {high if high is not None else 'open'} "
                f"High findings of {config.image_reference()} (securityReview.status PASS) or rebuild "
                "through the supply-chain workflow, then re-run compile",
            )
        )
    elif status not in ("PASS", ""):
        issues.append(f"image-security-review-not-passed:{status}")
    return section


def _ladder_verdict(
    snapshot: dict[str, Any], keyring: Any
) -> tuple[dict[str, Any] | None, str | None]:
    """``(verdict dict, error)`` — error is set when aivo_ml is unavailable."""
    try:
        _ml_path("ml", "src")
        from aivo_ml.acquisition.approvals import verify_ladder
    except ImportError as exc:
        return None, f"signer unavailable: {type(exc).__name__}"
    try:
        verdict = verify_ladder(snapshot, keyring)
    except Exception as exc:  # a malformed document is a refusal, not a crash
        return {"structuralIssues": [f"verify-ladder-failed:{type(exc).__name__}"]}, None
    return verdict.to_dict(), None


def _snapshot_section(
    config: DeploymentConfig,
    snapshot: dict[str, Any] | None,
    keyring: Any,
    issues: list[str],
    unresolved: list[dict[str, str]],
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    model: dict[str, Any] = {
        "modelId": None,
        "modelVersion": None,
        "modelRef": None,
        "revision": None,
        "snapshotId": None,
        "candidateId": None,
        "pool": (config.env or {}).get("AIVO_POOL"),
    }
    digests: dict[str, Any] = {
        "weights": config.model_snapshot_digest or None,
        "tokenizer": None,
        "manifest": None,
        "config": None,
        "bundle": None,
        "snapshotObjectKey": config.snapshot_object_key or None,
    }
    approval: dict[str, Any] = {
        "status": "BLOCKED_REAL_ENV",
        "declaredState": None,
        "verifiedState": None,
        "provisionalState": None,
        "signatureVerifiable": False,
        "issues": [],
    }
    if not isinstance(snapshot, dict):
        unresolved.append(
            _unresolved(
                "model.snapshot",
                "approval ladder (ml/approvals/<candidate>/00-snapshot.json)",
                "pass --snapshot-document ml/approvals/<candidate>/00-snapshot.json for the snapshot the template pins",
            )
        )
        return model, digests, approval
    model.update(
        modelRef=snapshot.get("modelRef"),
        revision=snapshot.get("immutableRevision") or snapshot.get("upstreamCommit"),
        modelVersion=snapshot.get("immutableRevision") or snapshot.get("upstreamCommit"),
        snapshotId=snapshot.get("snapshotId"),
        candidateId=snapshot.get("candidateId"),
    )
    digests.update(
        tokenizer=snapshot.get("tokenizerDigest"),
        manifest=snapshot.get("fileManifestDigest"),
        config=snapshot.get("configDigest"),
    )
    weights = str(snapshot.get("weightsDigest") or "")
    if not _DIGEST_RE.match(weights):
        issues.append("snapshot-weights-digest-invalid")
    elif config.model_snapshot_digest != weights:
        issues.append(
            "model-snapshot-digest-mismatch: template pin differs from the signed snapshot"
        )
    for name, value in (("tokenizer", digests["tokenizer"]), ("manifest", digests["manifest"])):
        if not _DIGEST_RE.match(str(value or "")):
            issues.append(f"snapshot-{name}-digest-invalid")
    prefix = f"snapshots/{model['candidateId']}/{model['revision']}/"
    if not str(config.snapshot_object_key or "").startswith(prefix):
        issues.append(f"snapshot-object-key-mismatch: expected prefix {prefix}")
    verdict, error = _ladder_verdict(snapshot, keyring)
    if verdict is None:
        approval["issues"] = [error or "verifier-unavailable"]
        unresolved.append(
            _unresolved(
                "approval.verifier",
                "aivo_ml (ml/src) on the compiling host",
                "run compile from a checkout with ml/src available (pip install -e ml) so the ladder signatures can be verified",
            )
        )
        return model, digests, approval
    approval.update(
        declaredState=verdict.get("declaredState"),
        verifiedState=verdict.get("verifiedState"),
        provisionalState=verdict.get("provisionalState"),
        signatureVerifiable=bool(verdict.get("signatureVerifiable")),
        issues=[*(verdict.get("structuralIssues") or []), *(verdict.get("signatureIssues") or [])],
        rungs=[
            {
                k: r.get(k)
                for k in (
                    "reviewKind",
                    "toState",
                    "decidedAt",
                    "structurallyValid",
                    "signatureVerified",
                )
            }
            for r in (verdict.get("rungs") or [])
        ],
    )
    structural = list(verdict.get("structuralIssues") or [])
    if structural:
        approval["status"] = "FAIL"
        issues.extend(f"snapshot-ladder:{i}" for i in structural)
        return model, digests, approval
    if verdict.get("rejected"):
        approval["status"] = "FAIL"
        issues.append("snapshot-rejected")
        return model, digests, approval
    provisional = str(verdict.get("provisionalState") or "")
    if provisional != "approved_for_adaptation":
        approval["status"] = "FAIL"
        issues.append(f"snapshot-not-approved:{provisional or 'unknown'}")
        return model, digests, approval
    if not verdict.get("signatureVerifiable"):
        approval["status"] = "BLOCKED_REAL_ENV"
        versions = sorted(
            {
                str((r.get("signature") or {}).get("keyVersion"))
                for r in (snapshot.get("approvals") or [])
                if isinstance(r, dict) and isinstance(r.get("signature"), dict)
            }
        )
        unresolved.append(
            _unresolved(
                "approval.signatureVerification",
                "operator keyring AIVO_TRAINING_RECEIPT_KEY_V<N> (verification-only versions included)",
                "export AIVO_TRAINING_RECEIPT_KEY_V"
                + "/".join(versions or ["<N>"])
                + "=<from the secret manager, never in a CLI argument> and re-run compile; "
                "ladder signatures are never treated as verified without the keyring",
            )
        )
        return model, digests, approval
    if str(verdict.get("verifiedState")) != "approved_for_adaptation":
        approval["status"] = "FAIL"
        issues.append(f"snapshot-signature-state:{verdict.get('verifiedState')}")
        return model, digests, approval
    approval["status"] = "PASS"
    return model, digests, approval


def _pool_profile(pool: str | None) -> tuple[Any, Any, str | None]:
    """``(profile, modules, error)`` for the template's AIVO_POOL."""
    if not pool:
        return None, None, "pool-not-declared: the template env names no AIVO_POOL"
    try:
        _ml_path("ml", "runtime")
        import pool_profiles
        import vllm_config
    except ImportError as exc:
        return None, None, f"runtime-modules-unavailable:{type(exc).__name__}"
    try:
        profiles = pool_profiles.load_pool_profiles()
    except pool_profiles.PoolProfileError as exc:
        return None, None, f"pool-profiles-refused:{exc}"
    profile = profiles.get(pool)
    if profile is None:
        return None, None, f"pool-unknown:{pool}"
    return profile, (pool_profiles, vllm_config), None


def _startup_section(
    config: DeploymentConfig,
    spec: dict[str, Any],
    model: dict[str, Any],
    digests: dict[str, Any],
    deployment_id: str | None,
    issues: list[str],
) -> dict[str, Any]:
    section: dict[str, Any] = {
        "argv": list(
            INFERENCE_STARTUP_ARGV if config.workload == "inference" else TRAINING_STARTUP_ARGV
        ),
        "releaseTargetPath": RELEASE_TARGET_MOUNT,
        "contract": (
            "supervisor (C08) reads the mounted release target, verifies identity and launches runtimeArgv"
            if config.workload == "inference"
            else "aivo_ml.campaign --once (ml/src/aivo_ml/campaign.py; infra/k8s/training-campaign-job.yaml is the Kubernetes twin)"
        ),
        "runtimeArgv": None,
        "runtimeEnv": {},
        "env": dict(spec.get("env") or {}),
        "snapshotDir": SNAPSHOT_MOUNT_DIR,
        "poolBoundsSource": None,
    }
    profile, modules, error = _pool_profile(model.get("pool"))
    if profile is None:
        issues.append(error or "pool-profile-unavailable")
        return section
    pool_profiles, vllm_config = modules
    model["modelId"] = profile.model_id
    if model.get("modelRef") and profile.model_ref != model.get("modelRef"):
        issues.append(
            f"pool-profile-model-ref-mismatch:{profile.model_ref}!={model.get('modelRef')}"
        )
    if model.get("revision") and profile.revision != model.get("revision"):
        issues.append("pool-profile-revision-mismatch")
    bounds = pool_profiles.runtime_bounds_configmap(profile)
    section["poolBoundsSource"] = (
        f"ml/model-registry/{profile.model_id}.json via ml/runtime/pool_profiles.py"
    )
    for key, value in bounds.items():
        template_value = (config.env or {}).get(key)
        if (
            config.workload == "inference"
            and template_value is not None
            and template_value != value
        ):
            issues.append(f"pool-bounds-drift:{key}")
    if config.workload != "inference":
        return section
    if not _DIGEST_RE.match(str(digests.get("weights") or "")):
        return section
    kwargs = pool_profiles.runtime_config_kwargs(
        profile,
        SNAPSHOT_MOUNT_DIR,
        str(digests["weights"]),
        model_version=str(model.get("modelVersion") or ""),
        deployment_id=str(deployment_id or ""),
        bundle_digest=str(digests.get("bundle") or ""),
    )
    runtime = vllm_config.VllmRuntimeConfig(**kwargs)
    runtime_issues = vllm_config.validate_runtime_config(runtime)
    issues.extend(f"runtime-config:{i}" for i in runtime_issues)
    section["runtimeArgv"] = ["vllm", "serve", *runtime.to_args()]
    runtime_env = runtime.to_env()
    section["runtimeEnv"] = runtime_env
    merged = dict(section["env"])
    for key, value in runtime_env.items():
        if key in merged and merged[key] != value:
            issues.append(f"startup-env-conflict:{key}")
        merged.setdefault(key, value)
    section["env"] = dict(sorted(merged.items()))
    return section


def _registry_section(
    config: DeploymentConfig,
    model: dict[str, Any],
    digests: dict[str, Any],
    readback: Any,
    issues: list[str],
    unresolved: list[dict[str, str]],
) -> tuple[dict[str, Any], dict[str, Any]]:
    stage: dict[str, Any] = {
        "allowed": None,
        "deploymentId": None,
        "activatedAt": None,
        "gatewayRoute": None,
        "receiptStatus": None,
        "source": None,
    }
    rollback: dict[str, Any] = {"rollbackDeploymentId": None, "source": None, "note": None}
    if config.workload != "inference":
        stage["note"] = "training campaign: stage and rollback are serving concepts"
        rollback["note"] = stage["note"]
        return stage, rollback
    model_id = str(model.get("modelId") or "")
    producer = "registry readback (model-serving-svc GET /api/model-serving/deployments?modelId=<id>&active=true)"
    command = READBACK_COMMAND.format(model_id=model_id or "<model-id>")
    if readback is None:
        unresolved.append(
            _unresolved(
                "stage.deploymentId",
                producer,
                command + " ; then pass --registry-readback registry-readback.json",
            )
        )
        unresolved.append(
            _unresolved(
                "rollback.rollbackDeploymentId",
                producer,
                "same readback document (rollback_deployment_id of the active binding)",
            )
        )
        return stage, rollback
    rows: Any = readback.get("deployments") if isinstance(readback, dict) else readback
    if not isinstance(rows, list) or any(not isinstance(r, dict) for r in rows):
        issues.append("registry-readback-malformed: expected {deployments: [...]} from the API")
        return stage, rollback
    text = json.dumps(rows)
    if _SQL_RE.search(text):
        issues.append(
            "registry-readback-carries-sql: a readback is an API response, never a statement"
        )
        return stage, rollback
    matches = [
        r
        for r in rows
        if str(r.get("model_id") or r.get("modelId") or "") == model_id
        and r.get("active", True) is not False
    ]
    if not matches:
        unresolved.append(
            _unresolved(
                "stage.deploymentId",
                producer,
                f"no active binding for {model_id or '<model-id>'} in the readback: register it "
                "(POST /api/model-serving/internal/deployments with the signed offline document) "
                "and re-run the readback: " + command,
            )
        )
        return stage, rollback
    row = matches[0]
    deployment_id = str(row.get("deployment_id") or row.get("deploymentId") or "")
    if not deployment_id or "placeholder" in deployment_id.lower():
        issues.append("registry-deployment-id-placeholder")
        return stage, rollback
    artifact = str(row.get("artifact_digest") or row.get("artifactDigest") or "")
    if artifact != str(digests.get("weights") or ""):
        issues.append("registry-binding-digest-mismatch: the active binding is for different bytes")
    version = str(row.get("model_version") or row.get("modelVersion") or "")
    if version and version != str(model.get("modelVersion") or ""):
        issues.append("registry-binding-version-mismatch")
    stage_value = str(row.get("stage") or "")
    if stage_value not in DEPLOYMENT_STAGES:
        issues.append(f"registry-stage-unknown:{stage_value or 'null'}")
    receipt_status = row.get("receipt_status") or row.get("receiptStatus")
    if receipt_status is not None and str(receipt_status).lower() != "verified":
        issues.append(f"registry-receipt-not-verified:{receipt_status}")
    stage.update(
        allowed=stage_value or None,
        deploymentId=deployment_id,
        activatedAt=row.get("activated_at") or row.get("activatedAt"),
        gatewayRoute=row.get("gateway_route") or row.get("gatewayRoute"),
        receiptStatus=receipt_status,
        source="registry-readback",
    )
    rollback_id = row.get("rollback_deployment_id") or row.get("rollbackDeploymentId")
    if rollback_id:
        if str(rollback_id) == deployment_id:
            issues.append("registry-rollback-is-self")
        rollback.update(rollbackDeploymentId=str(rollback_id), source="registry-readback")
    elif stage_value in TRAFFIC_STAGES:
        unresolved.append(
            _unresolved(
                "rollback.rollbackDeploymentId",
                producer,
                f"a {stage_value} binding needs a rollback target: promote through the gateway "
                "(the previous production binding becomes rollback_deployment_id) and re-run the readback",
            )
        )
    else:
        rollback["note"] = f"not required below a traffic stage (stage {stage_value or 'unknown'})"
    return stage, rollback


def _storage_section(
    config: DeploymentConfig,
    bindings: Any,
    observations: Any,
    issues: list[str],
    unresolved: list[dict[str, str]],
) -> dict[str, Any]:
    """Storage identity from the template's ``storageBindings`` (read from
    the JSON directly — contract (b)); shape validation is the config's
    (``storage_bindings.validate_storage_bindings`` via ``template:``
    issues). Here: a null resource id is UNRESOLVED, and a pinned network
    volume is cross-checked against the operator's volume observations."""
    section: dict[str, Any] = {
        "volumeMountPath": config.volume_mount_path,
        "volumeGb": config.volume_gb,
        "volumeReadOnly": config.volume_read_only,
        "volumeKind": config.volume_kind,
        "bindings": [],
    }
    if not isinstance(bindings, list) or not bindings:
        unresolved.append(
            _unresolved(
                "storage.bindings",
                "C03 storage identity (template storageBindings) + operator RunPod volume creation",
                "add storageBindings[{purpose,kind,resourceId,dataCenterId,capacityGb,mountPath,"
                "accessMode,principal}] to the template, pin the per-DC network volume ids, then "
                "re-run compile with --storage-observations",
            )
        )
        return section
    by_id: dict[str, dict[str, Any]] = {}
    if isinstance(observations, dict) and isinstance(observations.get("volumes"), list):
        observations = observations["volumes"]
    if isinstance(observations, list):
        by_id = {str(o.get("id")): o for o in observations if isinstance(o, dict) and o.get("id")}
    for i, binding in enumerate(bindings):
        if not isinstance(binding, dict):
            issues.append(f"storage-binding-malformed:{i}")
            continue
        purpose = str(binding.get("purpose") or f"#{i}")
        entry = {
            "purpose": purpose,
            "kind": binding.get("kind"),
            "resourceId": binding.get("resourceId"),
            "dataCenterId": binding.get("dataCenterId"),
            "capacityGb": binding.get("capacityGb"),
            "mountPath": binding.get("mountPath"),
            "accessMode": binding.get("accessMode"),
            "principal": binding.get("principal"),
            "observed": None,
        }
        section["bindings"].append(entry)
        resource = entry["resourceId"]
        if not resource:
            code = f"storage-binding-resource-not-pinned:{purpose}"
            issues.append(code)
            unresolved.append(
                _unresolved(
                    f"storage.{purpose}.resourceId",
                    "operator RunPod volume creation (C03 storage lane)",
                    f"{code}: create the {entry['kind']} in {entry['dataCenterId']} "
                    f"({entry['capacityGb']} GB) and pin its id into the template's storageBindings, "
                    "then python3 infra/runpod/scripts/release_target.py observe --volumes "
                    "--out volumes.json",
                )
            )
            continue
        if entry["kind"] != "runpod-network-volume":
            continue
        observed = by_id.get(str(resource))
        if observed is None:
            unresolved.append(
                _unresolved(
                    f"storage.{purpose}.observation",
                    "RunPod volume readback (release_target.py observe --volumes)",
                    "python3 infra/runpod/scripts/release_target.py observe --volumes --out "
                    f"volumes.json  # must list {resource}",
                )
            )
            continue
        entry["observed"] = {
            k: observed.get(k)
            for k in ("id", "name", "sizeGb", "dataCenterId", "observedAt", "source")
        }
        if observed.get("source") not in (None, "rest-v2"):
            issues.append(f"storage-observation-not-real:{purpose}:{observed.get('source')}")
        if observed.get("dataCenterId") and observed.get("dataCenterId") != entry["dataCenterId"]:
            issues.append(f"storage-observation-datacenter-mismatch:{purpose}")
        size = observed.get("sizeGb")
        capacity = entry["capacityGb"]
        if isinstance(size, int) and isinstance(capacity, int) and size < capacity:
            issues.append(f"storage-observation-capacity-short:{purpose}:{size}<{capacity}")
    return section


def _gpu_section(
    config: DeploymentConfig,
    observation: Any,
    issues: list[str],
    unresolved: list[dict[str, str]],
) -> dict[str, Any]:
    profile = GPU_PROFILES.get(config.gpu_profile) or {}
    section: dict[str, Any] = {
        "profile": config.gpu_profile,
        "runpodId": profile.get("runpodId"),
        "vramGb": (profile.get("vramBytes") or 0) // 1024**3 or None,
        "count": config.gpu_count,
        "cloudType": "SECURE",
        "dataCenterIds": list(config.data_center_ids),
        "observation": None,
    }
    dc = config.data_center_ids[0] if config.data_center_ids else "<dc>"
    command = (
        f"python3 infra/runpod/scripts/release_target.py observe --gpu-profile {config.gpu_profile} "
        f"--data-center {dc} --out gpu.json"
    )
    if not isinstance(observation, dict):
        unresolved.append(
            _unresolved(
                "gpu.observation", "RunPod catalog readback (REST v2 /catalog/gpus)", command
            )
        )
        return section
    section["observation"] = {
        k: observation.get(k)
        for k in (
            "available",
            "availabilityLevel",
            "priceUsdPerHour",
            "observedAt",
            "source",
            "gpuTypeId",
            "dataCenterId",
            "cloudType",
        )
    }
    if observation.get("source") != "rest-v2":
        issues.append(f"gpu-observation-not-real:{observation.get('source') or 'unknown'}")
    if observation.get("gpuTypeId") and observation.get("gpuTypeId") != profile.get("runpodId"):
        issues.append("gpu-observation-type-mismatch")
    if (
        observation.get("dataCenterId")
        and observation.get("dataCenterId") not in config.data_center_ids
    ):
        issues.append("gpu-observation-datacenter-mismatch")
    if str(observation.get("cloudType") or "SECURE").upper() != "SECURE":
        issues.append("gpu-observation-not-secure-cloud")
    available = observation.get("available")
    if available is False:
        issues.append(f"gpu-unavailable:{observation.get('dataCenterId') or dc}")
    elif available is None:
        unresolved.append(
            _unresolved("gpu.observation.available", "RunPod catalog readback", command)
        )
    price = observation.get("priceUsdPerHour")
    if isinstance(price, (int, float)) and not isinstance(price, bool):
        if float(price) > float(config.cost_ceiling_usd_per_hour):
            issues.append(f"gpu-price-above-ceiling:{price}>{config.cost_ceiling_usd_per_hour}")
    else:
        unresolved.append(
            _unresolved("gpu.observation.priceUsdPerHour", "RunPod catalog readback", command)
        )
    return section


def _endpoints_section(
    config: DeploymentConfig, model: dict[str, Any], environment: str
) -> dict[str, Any]:
    ns = ENVIRONMENT_NAMESPACES[environment]
    serving_secret_names = sorted(
        {
            ref.secret_name
            for ref in config.secrets
            if secret_class(ref.secret_name) == "serving-runtime"
        }
    )
    section: dict[str, Any] = {
        "gatewayEnv": {},
        "runtimeUrlEnvName": None,
        "balancerService": None,
        "authSecretNames": serving_secret_names,
        "modelProgramUrl": f"http://model-serving-svc.{ns['gateway']}.svc.cluster.local:3000/api/model-serving",
        "note": "references only: URLs are cluster-internal service names; tokens are secret NAMES",
    }
    model_id = str(model.get("modelId") or "")
    if config.workload == "inference" and model_id:
        short = model_id.removeprefix("aivo-")
        env_id = re.sub(r"[^A-Z0-9]", "_", model_id.upper())
        section["runtimeUrlEnvName"] = f"AIVO_MODEL_RUNTIME_{env_id}_URL"
        section["balancerService"] = f"aivo-runtime-balancer-{short}"
        section["gatewayEnv"] = {
            f"AIVO_MODEL_RUNTIME_{env_id}_URL": (
                f"http://aivo-runtime-balancer-{short}.{ns['gateway']}.svc.cluster.local:8000"
            ),
            f"AIVO_MODEL_RUNTIME_{env_id}_REVISION": str(model.get("revision") or ""),
        }
    return section


def _training_authority(
    config: DeploymentConfig, model: dict[str, Any], unresolved: list[dict[str, str]]
) -> dict[str, Any] | None:
    if config.workload != "training":
        return None
    pool = str(model.get("pool") or "")
    short = {"default-tutoring": "tutor", "advanced-reasoning": "reasoner"}.get(pool)
    section: dict[str, Any] = {"releaseAuthority": None, "runPlan": None}
    if short is None:
        unresolved.append(
            _unresolved(
                "campaign.releaseAuthority",
                "signed release authority (authorized human reviewer)",
                "declare AIVO_POOL in the training template so the campaign's release authority can be located",
            )
        )
        return section
    runs = REPO_ROOT / "ml" / "configs" / "adapter-runs"
    plan = runs / f"aivo-ali-pedagogy-{short}-v0.1.run.json"
    draft = runs / f"aivo-ali-pedagogy-{short}-v0.1.release-authority.DRAFT.json"
    signed = runs / f"aivo-ali-pedagogy-{short}-v0.1.release-authority.json"
    section["runPlan"] = repo_relative(plan) if plan.exists() else None
    if signed.exists():
        doc = load_json(signed)
        if isinstance(doc, dict) and isinstance(doc.get("signature"), dict):
            section["releaseAuthority"] = repo_relative(signed)
            return section
    section["releaseAuthority"] = None
    unresolved.append(
        _unresolved(
            "campaign.releaseAuthority",
            "signed release authority (authorized human reviewer over the fully resolved run plan; C06)",
            f"resolve the run plan pins ({repo_relative(plan)}) through the campaign preflight, then the "
            f"authorized reviewer signs {repo_relative(draft).replace('.DRAFT', '')}; the DRAFT stays unsigned",
        )
    )
    return section


# ── document-wide validation ──────────────────────────────────────────


def _leaves(node: Any, path: str = "$") -> list[tuple[str, Any]]:
    out: list[tuple[str, Any]] = []
    if isinstance(node, dict):
        for key, value in node.items():
            out.extend(_leaves(value, f"{path}.{key}"))
    elif isinstance(node, list):
        for i, value in enumerate(node):
            out.extend(_leaves(value, f"{path}[{i}]"))
    else:
        out.append((path, node))
    return out


def _looks_like_image_ref(value: str) -> bool:
    """``registry.host/repo[:tag][@digest]`` — the first segment is a registry
    host (has a dot) and the last carries a tag or digest."""
    if not _IMAGE_REF_RE.match(value) or "/" not in value:
        return False
    head, _sep, tail = value.partition("/")
    return "." in head and (":" in tail.rsplit("/", 1)[-1] or "@sha256:" in tail)


def _host_of(text: str) -> str | None:
    if "://" in text:
        return (urlsplit(text).hostname or "").lower() or None
    if re.match(r"^[A-Za-z0-9.-]+(?::\d+)?$", text) and "." in text:
        return text.split(":", 1)[0].lower()
    return None


def _is_fixture_host(host: str) -> bool:
    return (
        host in _FIXTURE_HOSTS
        or host.endswith(_FIXTURE_SUFFIXES)
        or host.startswith("fake-")
        or host.split(".", 1)[0] == "example"
    )


def scan_document_issues(doc: dict[str, Any], environment: str) -> list[str]:
    """Placeholder digests, markers, mutable tags, fixture hosts, wrong-
    environment URLs and secret VALUES anywhere in the executable sections."""
    issues: list[str] = []
    executable = {
        k: doc.get(k)
        for k in (
            "image",
            "model",
            "digests",
            "startup",
            "stage",
            "gpu",
            "storage",
            "endpoints",
            "secrets",
            "budget",
            "rollback",
            "runpod",
        )
    }
    for path, value in _leaves(executable):
        key = path.rsplit(".", 1)[-1]
        if not isinstance(value, str):
            continue
        if value == PLACEHOLDER_DIGEST:
            issues.append(f"placeholder-digest:{path}")
        if _PLACEHOLDER_MARKER_RE.search(value):
            issues.append(f"placeholder-marker:{path}")
        if _CREDENTIAL_RE.search(value):
            issues.append(f"secret-value-in-target:{path}")
        if _looks_like_image_ref(value) and "@sha256:" not in value:
            issues.append(f"mutable-image-tag:{path}")
        if ":latest" in value.lower() and "/" in value:
            issues.append(f"mutable-image-tag:latest:{path}")
        if "://" in value or _HOST_LIKE_KEY_RE.search(key):
            host = _host_of(value)
            if host and _is_fixture_host(host):
                issues.append(f"fixture-host:{path}")
        for token in WRONG_ENVIRONMENT_TOKENS[environment]:
            if token in value:
                issues.append(f"wrong-environment-url:{path}:{token}")
    env = (doc.get("startup") or {}).get("env") or {}
    for key, value in env.items():
        text = str(value)
        if _SECRET_REF_RE.match(text.strip()):
            continue
        if (
            text.strip()
            and (is_known_secret_name(key) or _SECRET_NAMED_ENV_RE.search(key))
            and key
            not in (
                "AIVO_IDEMPOTENCY_KEY",
                "AIVO_MODEL_SNAPSHOT_OBJECT_KEY",
            )
        ):
            issues.append(f"secret-value-inlined:{key}")
    return sorted(set(issues))


# ── the compiler ──────────────────────────────────────────────────────


def compile_release_target(
    template_path: str | Path,
    *,
    image_evidence: dict[str, Any] | None,
    snapshot_document: dict[str, Any] | None,
    bundle_manifest: dict[str, Any] | None = None,
    registry_readback: Any = None,
    storage_observations: Any = None,
    gpu_observation: dict[str, Any] | None = None,
    environment: str,
    source_sha: str,
    keyring: Any = None,
) -> dict[str, Any]:
    """The ``aivo.release-target/1`` document for one template. Pure: no
    network, no writes, the template is never edited."""
    if environment not in ENVIRONMENTS:
        raise ReleaseTargetError(f"environment-unknown:{environment!r}")
    template_path = Path(template_path)
    raw, config, extensions = load_template(template_path)
    if config.runtime_kind == "video":
        raise ReleaseTargetError(
            "video-runtime-text-compiler-refused: use deploy.py verify/create with the "
            "reviewed video template; video gateway release bindings remain separately gated"
        )
    issues: list[str] = []
    unresolved: list[dict[str, str]] = []

    lifecycle = DeploymentLifecycle(FakeRunPodClient(), Path(tempfile.gettempdir()))
    spec = lifecycle.render_spec(config)  # the ONE canonical renderer; never writes
    issues.extend(f"template:{i}" for i in config.validate_for_execute())
    inline_id = raw.get("deploymentId") or (raw.get("env") or {}).get("AIVO_DEPLOYMENT_ID")
    if inline_id:
        issues.append(
            "deployment-id-inline-refused: deployment ids come only from a registry readback"
        )
    if not _SHA40_RE.match(str(source_sha or "")):
        issues.append(f"source-sha-invalid:{str(source_sha)[:12] or 'null'}")

    image = _image_section(config, image_evidence, issues, unresolved)
    model, digests, approval = _snapshot_section(
        config, snapshot_document, keyring, issues, unresolved
    )
    if isinstance(bundle_manifest, dict):
        bundle = str(bundle_manifest.get("bundleDigest") or "")
        if not _DIGEST_RE.match(bundle):
            issues.append("bundle-digest-invalid")
        else:
            digests["bundle"] = bundle
    # the pool profile fixes the model id before the registry lookup
    profile, _modules, _err = _pool_profile(model.get("pool"))
    if profile is not None:
        model["modelId"] = profile.model_id
    stage, rollback = _registry_section(
        config, model, digests, registry_readback, issues, unresolved
    )
    startup = _startup_section(config, spec, model, digests, stage.get("deploymentId"), issues)
    storage = _storage_section(
        config, raw.get("storageBindings"), storage_observations, issues, unresolved
    )
    gpu = _gpu_section(config, gpu_observation, issues, unresolved)
    endpoints = _endpoints_section(config, model, environment)
    campaign = _training_authority(config, model, unresolved)
    secrets = [
        {
            "envVar": ref.env_var,
            "secretName": ref.secret_name,
            "class": secret_class(ref.secret_name),
            "principal": principal_for_secret(ref.secret_name),
            "reference": "{{ RUNPOD_SECRET_" + ref.secret_name + " }}",
        }
        for ref in config.secrets
    ]
    doc: dict[str, Any] = {
        "kind": RELEASE_TARGET_KIND,
        "generatedAt": _now(),
        "environment": environment,
        "sourceSha": source_sha,
        "name": config.name,
        "workload": config.workload,
        "principal": config.principal,
        "template": {
            "path": repo_relative(template_path),
            "fileSha256": "sha256:" + hashlib.sha256(template_path.read_bytes()).hexdigest(),
            "configDigest": config.digest(),
            "renderedSpecDigest": _canonical_digest(spec),
            "extensions": sorted(extensions),
            "note": "the source example is never edited by the compiler",
        },
        "image": image,
        "model": model,
        "digests": digests,
        "approval": approval,
        "startup": startup,
        "stage": stage,
        "gpu": gpu,
        "storage": storage,
        "endpoints": endpoints,
        "secrets": secrets,
        "budget": {
            "costCeilingUsdPerHour": config.cost_ceiling_usd_per_hour,
            "spendControls": config.spend_controls.to_dict(),
            "observedPriceUsdPerHour": (gpu.get("observation") or {}).get("priceUsdPerHour"),
        },
        "rollback": rollback,
        "runpod": {
            "createSpec": spec,
            "idempotencyKey": config.idempotency_key,
            "region": config.region,
        },
    }
    if campaign is not None:
        doc["campaign"] = campaign
    issues.extend(scan_document_issues(doc, environment))
    dedup = sorted(set(issues))
    unresolved_sorted = sorted(unresolved, key=lambda u: u["field"])
    doc["validation"] = {"issues": dedup, "passed": not dedup}
    doc["unresolved"] = unresolved_sorted
    doc["resolved"] = not dedup and not unresolved_sorted
    doc["contentDigest"] = _canonical_digest({k: v for k, v in doc.items() if k != "generatedAt"})
    return doc


# ── observation diff ──────────────────────────────────────────────────


def diff_observed(target: dict[str, Any], pod_record: dict[str, Any]) -> list[dict[str, Any]]:
    """Reconciliation rows (``verdict`` verified/mismatch/unknown, per
    ``sync.diff_states``) between the target's rendered spec and a live Pod
    record, plus the identity fields the target adds (idempotency key,
    image digest, bound volume). Only rows that are NOT verified are
    returned: identity is the COMPLETE tuple, never the name — a Pod that
    merely shares the name but runs another image is immutable drift."""
    spec = (target.get("runpod") or {}).get("createSpec") or {}
    rows = [r for r in diff_states(spec, pod_record) if r.get("verdict") != "verified"]

    def add(field: str, want: Any, have: Any, verdict: str, immutable: bool) -> None:
        rows.append(
            {
                "field": field,
                "desired": want,
                "actual": have,
                "immutable": immutable,
                "critical": True,
                "verdict": verdict,
            }
        )

    want_key = (target.get("runpod") or {}).get("idempotencyKey")
    have_key = pod_record.get("idempotencyKey") or (pod_record.get("env") or {}).get(
        "AIVO_IDEMPOTENCY_KEY"
    )
    if want_key and have_key is None:
        add("idempotencyKey", want_key, None, "unknown", True)
    elif want_key and have_key != want_key:
        add("idempotencyKey", want_key, have_key, "mismatch", True)
    have_name = pod_record.get("name")
    if have_name is not None and have_name != spec.get("name"):
        add("name", spec.get("name"), have_name, "mismatch", False)
    want_digest = (target.get("image") or {}).get("digest")
    have_image = str(pod_record.get("imageName") or "")
    image_mismatch = any(r["field"] == "imageName" and r["verdict"] == "mismatch" for r in rows)
    if have_image and want_digest and want_digest not in have_image and not image_mismatch:
        add("imageDigest", want_digest, have_image.rsplit("@", 1)[-1], "mismatch", True)
    return rows


def drift_summary(rows: list[dict[str, Any]]) -> dict[str, list[str]]:
    return {
        "mismatch": [r["field"] for r in rows if r["verdict"] == "mismatch"],
        "unknown": [r["field"] for r in rows if r["verdict"] == "unknown"],
        "immutable": [r["field"] for r in rows if r["verdict"] == "mismatch" and r["immutable"]],
    }


# ── renderers ─────────────────────────────────────────────────────────


def _require_resolved(target: dict[str, Any], allow_unresolved: bool, what: str) -> None:
    if target.get("kind") != RELEASE_TARGET_KIND:
        raise ReleaseTargetError(f"not-a-release-target:{target.get('kind')!r}")
    if not target.get("resolved") and not allow_unresolved:
        pending = [u["field"] for u in target.get("unresolved") or []]
        issues = (target.get("validation") or {}).get("issues") or []
        raise ReleaseTargetUnresolved(
            f"{what}: release target is not resolved (issues={issues[:5]}, unresolved={pending[:5]})"
        )


def render_runpod_create_spec(
    target: dict[str, Any], *, allow_unresolved: bool = False
) -> dict[str, Any]:
    """The reviewed control-plane plan — identical to
    ``DeploymentLifecycle.render_spec`` for the same template."""
    _require_resolved(target, allow_unresolved, "runpod-spec")
    return copy.deepcopy(target["runpod"]["createSpec"])


def render_runpod_create_request(
    target: dict[str, Any], *, allow_unresolved: bool = False
) -> dict[str, Any]:
    """The REST v2 ``POST /pods`` body (nested), with the pinned network
    volume from the storage bindings."""
    _require_resolved(target, allow_unresolved, "runpod-request")
    spec = target["runpod"]["createSpec"]
    volume = spec.get("networkVolumeId") or next(
        (
            b.get("resourceId")
            for b in ((target.get("storage") or {}).get("bindings") or [])
            if b.get("kind") == "runpod-network-volume"
            and b.get("purpose") in ("weights-cache", "checkpoint-staging")
        ),
        None,
    )
    return build_create_body(spec, target["runpod"]["idempotencyKey"], network_volume_id=volume)


def _yaml_str(value: Any) -> str:
    return json.dumps("" if value is None else str(value), ensure_ascii=False)


def render_k8s_binding_configmap(
    target: dict[str, Any], replica: str, *, allow_unresolved: bool = False
) -> str:
    """The ``aivo-ali-binding-<pool>-<replica>`` ConfigMap. Refuses to emit
    a binding without a registry-issued deployment id — a PLACEHOLDER is
    never generated."""
    _require_resolved(target, allow_unresolved, "k8s-binding")
    if replica not in ("a", "b"):
        raise ReleaseTargetError(f"replica-unknown:{replica}")
    deployment_id = (target.get("stage") or {}).get("deploymentId")
    if not deployment_id:
        raise ReleaseTargetUnresolved(
            "k8s-binding: stage.deploymentId is unresolved (registry readback required)"
        )
    model_id = str((target.get("model") or {}).get("modelId") or "")
    if not model_id:
        raise ReleaseTargetUnresolved("k8s-binding: model.modelId is unresolved")
    short = model_id.removeprefix("aivo-")
    pool = (target.get("model") or {}).get("pool") or ""
    digests = target.get("digests") or {}
    snapshot_key = str(digests.get("snapshotObjectKey") or "")
    snapshot_path = snapshot_key.rsplit("/", 1)[0] if "/" in snapshot_key else snapshot_key
    ns = ENVIRONMENT_NAMESPACES[target["environment"]]["serving"]
    lines = [
        "# generated by infra/runpod/scripts/release_target.py render --what k8s-binding",
        f"# release target {target.get('contentDigest')} (source {target.get('sourceSha')}); never hand-edited",
        "apiVersion: v1",
        "kind: ConfigMap",
        "metadata:",
        f"  name: aivo-ali-binding-{short}-{replica}",
        f"  namespace: {ns}",
        "  labels:",
        f"    aivo.dev/pool: {pool}",
        "    aivo.dev/generated-by: release-target-compiler",
        "data:",
        f"  deploymentId: {_yaml_str(deployment_id)}",
        f"  imageDigest: {_yaml_str((target.get('image') or {}).get('digest'))}",
        f"  modelSnapshotDigest: {_yaml_str(digests.get('weights'))}",
        f"  manifestDigest: {_yaml_str(digests.get('manifest'))}",
        f"  snapshotPath: {_yaml_str(snapshot_path)}",
        f"  region: {_yaml_str((target.get('runpod') or {}).get('region'))}",
    ]
    text = "\n".join(lines) + "\n"
    for token in ("PLACEHOLDER", PLACEHOLDER_DIGEST, "<set-me:"):
        if token in text:
            raise ReleaseTargetUnresolved(f"k8s-binding: refusing to emit a marker ({token[:12]})")
    return text


def render_gateway_env(target: dict[str, Any], *, allow_unresolved: bool = False) -> dict[str, str]:
    """``AIVO_MODEL_RUNTIME_<ID>_URL`` / ``_REVISION`` for the gateway; the
    runtime token rides by secret NAME only."""
    _require_resolved(target, allow_unresolved, "gateway-env")
    endpoints = target.get("endpoints") or {}
    env = dict(endpoints.get("gatewayEnv") or {})
    for name in endpoints.get("authSecretNames") or []:
        env[
            f"{endpoints.get('runtimeUrlEnvName', 'AIVO_MODEL_RUNTIME_URL').removesuffix('_URL')}_TOKEN_SECRET_NAME"
        ] = name
    return env


# ── generated files ───────────────────────────────────────────────────


def write_release_target(target: dict[str, Any], out_root: Path | None = None) -> list[str]:
    """Write the target and its renderings under
    ``infra/runpod/release-targets/<env>/<name>/`` (git-ignored). Never
    inside ``deployments/``."""
    root = Path(out_root) if out_root is not None else RELEASE_TARGETS_DIR
    if "deployments" in Path(root).resolve().parts:
        raise ReleaseTargetError("release-targets-root-inside-deployments")
    out_dir = root / target["environment"] / target["name"]
    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[str] = []

    def emit(name: str, text: str) -> None:
        (out_dir / name).write_text(text, encoding="utf-8")
        written.append(str(out_dir / name))

    emit("release-target.json", json.dumps(target, indent=2, sort_keys=True) + "\n")
    emit(
        "runpod-create-spec.json",
        json.dumps(
            render_runpod_create_spec(target, allow_unresolved=True), indent=2, sort_keys=True
        )
        + "\n",
    )
    if target.get("resolved"):
        emit(
            "runpod-create-request.json",
            json.dumps(render_runpod_create_request(target), indent=2, sort_keys=True) + "\n",
        )
        for replica in ("a", "b"):
            if target.get("workload") == "inference":
                emit(f"k8s-binding-{replica}.yaml", render_k8s_binding_configmap(target, replica))
        emit(
            "gateway.env",
            "".join(f"{k}={v}\n" for k, v in sorted(render_gateway_env(target).items())),
        )
    return written


def secrets_presence(
    target: dict[str, Any], environ: dict[str, str] | None = None
) -> dict[str, list[str]]:
    """Which referenced secret NAMES are present in the environment. Names
    only — the values are never read into the result."""
    env = os.environ if environ is None else environ
    names = sorted({s["secretName"] for s in target.get("secrets") or []})
    present = [n for n in names if str(env.get(n, "")).strip()]
    return {"present": present, "missing": [n for n in names if n not in present]}
