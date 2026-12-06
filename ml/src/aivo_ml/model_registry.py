"""Governed serving-model registry (CC-38, dual-model routing).

``ml/model-registry/<model-id>.json`` holds ONE record per AIVO family member
that the dual-model routing layer may address (``aivo-tutor`` — the default
tutoring pool, ``aivo-reasoner`` — the advanced reasoning pool). A record is
the durable, reviewable identity card of a served model: canonical family id,
the pinned upstream revision and manifest digest per precision variant, the
architecture facts the acquisition recheck captured, modalities, context
limits, quantization, tokenizer/processor identity, licence provenance,
approved deployment environments, capabilities, evaluation suite pins, the
rollback model, activation date and deprecation state.

What a record may NOT do, enforced by :func:`validate_record` (fail closed):

  * name a floating revision (``main``, ``latest``, a tag, a short sha) — a
    revision is a full 40-hex commit sha, exactly the acquisition policy rule;
  * assert a manifest digest, a weights digest or an approval that the
    acquisition registry / the signed approval ladder does not carry: every
    pin is cross-checked against ``ml/acquisition-candidates/<slug>.json``
    (``upstreamRecheck.pinnedManifestDigest``) and every ``readinessStatus``
    is DERIVED from ``ml/approvals/<slug>/00-snapshot.json`` — a record that
    claims more than the ladder shows is invalid;
  * assert live health: ``healthStatus`` is always ``unknown`` in the file;
    the serving gateway derives the live value from bindings + runtime
    identity probes (model-serving-svc ``model_registry.py``);
  * name an approved deployment environment before the approval ladder is
    complete for the serving variant.

Readiness vocabulary (derived, closed): ``not_registered`` (no candidate
record), ``metadata_unverified`` (candidate registered, nothing signed),
``security_reviewed`` / ``license_reviewed`` / ``benchmark_qualified``
(ladder rungs), ``approved`` (``approved_for_adaptation`` reached),
``rejected``. Serving additionally needs a registry binding at a traffic
stage — that is the gateway's verdict, never this file's.

Stdlib-only; issue-list convention.
"""

from __future__ import annotations

import json
import os
import re
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.candidate_registry import (
    approvals_dir,
    load_registry,
    load_snapshot_document,
)
from aivo_ml.acquisition.video_layout import VIDEO_ARTIFACTS, video_layout_for_record
from aivo_ml.corpus.sft_corpus.example_contract import AIVO_MODEL_FAMILY

REGISTRY_SCHEMA_VERSION = "aivo.model-registry/1"

#: The two pools the dual-model architecture routes between (ADR 0024).
POOLS: tuple[str, ...] = ("default-tutoring", "advanced-reasoning")

#: Closed precision vocabulary for a serving variant.
PRECISIONS: tuple[str, ...] = ("bf16", "fp8")

#: Closed modality vocabulary.
MODALITIES: tuple[str, ...] = ("text", "image", "document", "video")

VIDEO_VARIANTS = {
    "i2v-a14b": "wan-video",
    "t2v-a14b": "wan-video-t2v",
    "ti2v-5b": "wan-video-ti2v",
    "longcat-video": "longcat-video",
}

#: Closed capability vocabulary — the router's task types (services/ai-svc
#: ``routing/taxonomy.py`` is the twin; parity is test-pinned there).
CAPABILITIES: tuple[str, ...] = (
    "tutor_conversation",
    "lesson_delivery",
    "hint",
    "encouragement",
    "grade_level_rewrite",
    "accessibility_adaptation",
    "summarization",
    "translation",
    "curriculum_question",
    "practice_generation",
    "lesson_overview_extension",
    "lesson_overview_shot_list",
    "complex_stem",
    "multi_step_reasoning",
    "visual_homework",
    "document_understanding",
    "misconception_diagnosis",
    "assessment_generation",
    "assessment_review",
    "learning_path_decision",
    "iep_adaptation",
    "verification",
)

DEPLOYMENT_ENVIRONMENTS: tuple[str, ...] = ("staging", "production")

DEPRECATION_STATES: tuple[str, ...] = ("not_activated", "active", "deprecated", "retired")

READINESS_STATES: tuple[str, ...] = (
    "not_registered",
    "metadata_unverified",
    "security_reviewed",
    "license_reviewed",
    "benchmark_qualified",
    "approved",
    "rejected",
)

#: A record never asserts live health — the gateway derives it.
FILE_HEALTH_STATUS = "unknown"

THINKING_MODES: tuple[str, ...] = ("non_thinking", "thinking")

_HEX40_RE = re.compile(r"^[0-9a-f]{40}$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_FLOATING_REVISIONS = frozenset({"main", "master", "latest", "head", "HEAD"})


#: Env override for a container where the package is installed away from the
#: checkout (model-serving-svc reads the registry through this module).
REGISTRY_DIR_ENV = "AIVO_MODEL_REGISTRY_DIR"


def registry_dir() -> Path:
    """``ml/model-registry``: the env override when set, else relative to
    this package (the repository checkout / an editable install)."""
    override = os.environ.get(REGISTRY_DIR_ENV, "").strip()
    if override:
        return Path(override)
    return Path(__file__).resolve().parents[2] / "model-registry"


def load_model_registry(root: Path | None = None) -> tuple[dict[str, dict[str, Any]], list[str]]:
    """Every ``*.json`` record keyed by model id, plus load issues."""
    base = Path(root) if root is not None else registry_dir()
    records: dict[str, dict[str, Any]] = {}
    issues: list[str] = []
    if not base.is_dir():
        return records, [f"model-registry-dir-missing:{base}"]
    for path in sorted(base.glob("*.json")):
        if path.name == "owned-role-split.json":
            continue
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            issues.append(f"{path.name}:unreadable:{type(exc).__name__}")
            continue
        if not isinstance(doc, dict):
            issues.append(f"{path.name}:not-an-object")
            continue
        model_id = str(doc.get("modelId") or path.stem)
        if model_id != path.stem:
            issues.append(f"{path.name}:modelId-differs-from-filename:{model_id}")
        if model_id in records:
            issues.append(f"{path.name}:duplicate-model-id:{model_id}")
            continue
        records[model_id] = doc
    return records, issues


# ── Derivations ───────────────────────────────────────────────────────


def derive_readiness(
    candidate_slug: str,
    candidates: Mapping[str, Mapping[str, Any]],
    approvals_root: Path | None = None,
) -> str:
    """Readiness of ONE serving variant, derived from the acquisition
    registry and the signed ladder. Never read from the model record."""
    candidate = candidates.get(candidate_slug)
    if candidate is None:
        return "not_registered"
    if candidate.get("approvalState") == "rejected":
        return "rejected"
    snapshot = load_snapshot_document(candidate_slug, approvals_root)
    if snapshot is None:
        return "metadata_unverified"
    state = str(snapshot.get("approvalState") or "metadata_unverified")
    if state == "rejected":
        return "rejected"
    if state == "approved_for_adaptation":
        return "approved"
    if state in READINESS_STATES:
        return state
    return "metadata_unverified"


def _variant_issues(
    model_id: str,
    variant: Mapping[str, Any],
    candidates: Mapping[str, Mapping[str, Any]],
    approvals_root: Path | None,
) -> list[str]:
    issues: list[str] = []
    label = f"{model_id}:variant:{variant.get('precision')}"
    if variant.get("precision") not in PRECISIONS:
        issues.append(f"{label}:precision-unknown")
    slug = str(variant.get("candidateSlug") or "")
    candidate = candidates.get(slug)
    if candidate is None:
        issues.append(f"{label}:candidate-not-in-acquisition-registry:{slug or '?'}")
        return issues
    revision = str(variant.get("revision") or "")
    if revision in _FLOATING_REVISIONS or not _HEX40_RE.match(revision):
        issues.append(f"{label}:revision-not-pinned:{revision!r}")
    if revision != str(candidate.get("revision") or ""):
        issues.append(f"{label}:revision-differs-from-candidate")
    if str(variant.get("modelRef") or "") != str(candidate.get("modelRef") or ""):
        issues.append(f"{label}:modelRef-differs-from-candidate")
    recheck = candidate.get("upstreamRecheck")
    pinned = variant.get("pinnedManifestDigest")
    if not isinstance(recheck, Mapping):
        issues.append(f"{label}:candidate-has-no-upstream-recheck")
    else:
        if not _DIGEST_RE.match(str(pinned or "")):
            issues.append(f"{label}:pinnedManifestDigest-invalid")
        elif pinned != recheck.get("pinnedManifestDigest"):
            issues.append(f"{label}:pinnedManifestDigest-differs-from-recheck")
        if recheck.get("weightFilesDigestPinned") is not True:
            issues.append(f"{label}:weight-digests-not-pinned-upstream")
    for key in ("weightsDigest", "artifactDigest"):
        value = variant.get(key)
        snapshot = load_snapshot_document(slug, approvals_root)
        if value is None:
            continue
        if not _DIGEST_RE.match(str(value)):
            issues.append(f"{label}:{key}-invalid")
        elif key == "weightsDigest" and (
            snapshot is None or snapshot.get("weightsDigest") != value
        ):
            issues.append(f"{label}:weightsDigest-not-backed-by-acquired-snapshot")
    derived = derive_readiness(slug, candidates, approvals_root)
    if variant.get("readinessStatus") != derived:
        issues.append(
            f"{label}:readinessStatus-asserted:{variant.get('readinessStatus')}!=derived:{derived}"
        )
    quant = variant.get("quantization")
    if quant not in PRECISIONS:
        issues.append(f"{label}:quantization-unknown:{quant}")
    elif quant != variant.get("precision"):
        issues.append(f"{label}:quantization-differs-from-precision")
    return issues


def validate_record(
    record: Any,
    candidates: Mapping[str, Mapping[str, Any]] | None = None,
    approvals_root: Path | None = None,
) -> list[str]:
    """Every problem with one model-registry record; empty = valid."""
    if not isinstance(record, Mapping):
        return ["record:not-an-object"]
    if candidates is None:
        candidates, _ = load_registry()
    issues: list[str] = []
    if record.get("schemaVersion") != REGISTRY_SCHEMA_VERSION:
        issues.append(f"schemaVersion:{record.get('schemaVersion')!r}")
    model_id = str(record.get("modelId") or "")
    if model_id == "aivo-video" or (
        isinstance(record.get("modalities"), list) and "video" in record["modalities"]
    ):
        return [*issues, *_video_record_issues(record, candidates, approvals_root)]
    if model_id not in AIVO_MODEL_FAMILY:
        issues.append(f"modelId-not-in-family:{model_id!r}")
    if record.get("pool") not in POOLS:
        issues.append(f"pool-unknown:{record.get('pool')!r}")
    if record.get("identityKind") != "approved_stock":
        issues.append(f"identityKind:{record.get('identityKind')!r}: stock checkpoints only")
    if not str(record.get("displayName") or "").strip():
        issues.append("displayName:missing")

    arch = record.get("architecture")
    if not isinstance(arch, Mapping):
        issues.append("architecture:missing")
    else:
        for key in ("type", "className", "parameterCount"):
            if arch.get(key) in (None, ""):
                issues.append(f"architecture.{key}:missing")
        count = arch.get("parameterCount")
        if not isinstance(count, int) or count <= 0:
            issues.append("architecture.parameterCount:invalid")
        active = arch.get("activeParameterCount")
        if active is not None and (
            not isinstance(active, int) or active <= 0 or active > (count or 0)
        ):
            issues.append("architecture.activeParameterCount:invalid")

    modalities = record.get("modalities")
    if not isinstance(modalities, list) or not modalities:
        issues.append("modalities:missing")
    else:
        issues.extend(f"modality-unknown:{m}" for m in modalities if m not in MODALITIES)

    ctx = record.get("contextWindow")
    if not isinstance(ctx, Mapping):
        issues.append("contextWindow:missing")
    else:
        for key in ("maxPositionEmbeddings", "servingMaxModelLen", "maxOutputTokens"):
            value = ctx.get(key)
            if not isinstance(value, int) or value <= 0:
                issues.append(f"contextWindow.{key}:invalid")
        if isinstance(ctx.get("servingMaxModelLen"), int) and isinstance(
            ctx.get("maxPositionEmbeddings"), int
        ):
            if ctx["servingMaxModelLen"] > ctx["maxPositionEmbeddings"]:
                issues.append("contextWindow.servingMaxModelLen-exceeds-model")
            if (
                isinstance(ctx.get("maxOutputTokens"), int)
                and ctx["maxOutputTokens"] >= ctx["servingMaxModelLen"]
            ):
                issues.append("contextWindow.maxOutputTokens-not-below-max-model-len")

    tokenizer = record.get("tokenizer")
    if not isinstance(tokenizer, Mapping) or not tokenizer.get("className"):
        issues.append("tokenizer.className:missing")
    processor = record.get("processor")
    if not isinstance(processor, Mapping) or not isinstance(processor.get("files"), list):
        issues.append("processor.files:missing")

    licence = record.get("license")
    if not isinstance(licence, Mapping):
        issues.append("license:missing")
    else:
        if not licence.get("upstreamDeclared"):
            issues.append("license.upstreamDeclared:missing")
        if licence.get("reviewed") is not False and not _every_variant_reviewed(
            record, candidates, approvals_root
        ):
            issues.append("license.reviewed:asserted-without-a-signed-legal-rung")

    caps = record.get("capabilities")
    if not isinstance(caps, list) or not caps:
        issues.append("capabilities:missing")
    else:
        issues.extend(f"capability-unknown:{c}" for c in caps if c not in CAPABILITIES)

    if record.get("healthStatus") != FILE_HEALTH_STATUS:
        issues.append("healthStatus:asserted: live health is derived by the gateway")

    variants = record.get("variants")
    if not isinstance(variants, list) or not variants:
        issues.append("variants:missing")
        variants = []
    seen_precisions: set[str] = set()
    for variant in variants:
        if not isinstance(variant, Mapping):
            issues.append(f"{model_id}:variant:not-an-object")
            continue
        precision = str(variant.get("precision"))
        if precision in seen_precisions:
            issues.append(f"{model_id}:variant:duplicate-precision:{precision}")
        seen_precisions.add(precision)
        issues.extend(_variant_issues(model_id, variant, candidates, approvals_root))
    serving_variant = record.get("servingVariant")
    if serving_variant not in seen_precisions:
        issues.append(f"servingVariant-not-a-declared-variant:{serving_variant!r}")

    approved_envs = record.get("approvedDeploymentEnvironments")
    if not isinstance(approved_envs, list):
        issues.append("approvedDeploymentEnvironments:missing")
    else:
        issues.extend(
            f"deployment-environment-unknown:{e}"
            for e in approved_envs
            if e not in DEPLOYMENT_ENVIRONMENTS
        )
        if approved_envs and not _serving_variant_approved(record, candidates, approvals_root):
            issues.append(
                "approvedDeploymentEnvironments:asserted-before-the-serving-variant-is-approved"
            )
    readiness = record.get("readinessStatus")
    derived_overall = derive_record_readiness(record, candidates, approvals_root)
    if readiness != derived_overall:
        issues.append(f"readinessStatus-asserted:{readiness}!=derived:{derived_overall}")

    evals = record.get("evaluation")
    if not isinstance(evals, Mapping):
        issues.append("evaluation:missing")
    else:
        for key in ("safetySuiteVersion", "curriculumSuiteVersion"):
            if not str(evals.get(key) or "").strip():
                issues.append(f"evaluation.{key}:missing")
        for key in ("safetyScorecardId", "curriculumScorecardId", "parityScorecardId"):
            if evals.get(key) is not None and not str(evals.get(key)).strip():
                issues.append(f"evaluation.{key}:empty")
        # ADR 0024: "parity with bf16 must be demonstrated on the curriculum
        # evaluation suite before an FP8 binding reaches a traffic stage."
        # `parityGate` was a prose string nothing read, so a pool serving a
        # lossy re-encoding could be asserted deployable with no parity
        # evidence at all. The gate below asserts only that the evidence
        # EXISTS and names a parity reference — what counts as parity (the
        # thresholds) stays with the evaluation suite and its human reviewer.
        if _serving_precision_needs_parity(record):
            if not str(evals.get("parityGate") or "").strip():
                issues.append("evaluation.parityGate:missing-for-a-quantized-serving-variant")
            references = [
                v
                for v in record.get("variants") or []
                if isinstance(v, Mapping) and v.get("servingRole") == "parity-reference"
            ]
            if not references:
                issues.append("variants:no-parity-reference-for-a-quantized-serving-variant")
            if approved_envs and not str(evals.get("parityScorecardId") or "").strip():
                issues.append(
                    "approvedDeploymentEnvironments:asserted-before-"
                    "evaluation.parityScorecardId records the ADR 0024 parity evidence"
                )

    rollback = record.get("rollbackModel")
    if rollback not in AIVO_MODEL_FAMILY:
        issues.append(f"rollbackModel-not-in-family:{rollback!r}")
    elif rollback == model_id:
        issues.append("rollbackModel-is-self")

    deprecation = record.get("deprecationState")
    if deprecation not in DEPRECATION_STATES:
        issues.append(f"deprecationState-unknown:{deprecation!r}")
    activation = record.get("activationDate")
    if activation is not None and not _RFC3339_RE.match(str(activation)):
        issues.append("activationDate:not-rfc3339")
    if deprecation == "not_activated" and activation is not None:
        issues.append("activationDate:set-while-not-activated")
    if deprecation in ("active", "deprecated", "retired") and activation is None:
        issues.append("activationDate:missing-for-activated-model")
    if deprecation == "active" and not approved_envs:
        issues.append("deprecationState:active-without-an-approved-environment")

    serving = record.get("servingProfile")
    if not isinstance(serving, Mapping):
        issues.append("servingProfile:missing")
    else:
        if not isinstance(serving.get("gpuProfiles"), list) or not serving["gpuProfiles"]:
            issues.append("servingProfile.gpuProfiles:missing")
        modes = serving.get("thinkingModes")
        if not isinstance(modes, list) or not modes:
            issues.append("servingProfile.thinkingModes:missing")
        else:
            issues.extend(f"thinking-mode-unknown:{m}" for m in modes if m not in THINKING_MODES)
        if serving.get("colocateWithOtherPool") is not False:
            issues.append("servingProfile.colocateWithOtherPool:must-be-false (ADR 0024)")
    return issues


def _video_record_issues(
    record: Mapping[str, Any],
    candidates: Mapping[str, Mapping[str, Any]],
    approvals_root: Path | None,
) -> list[str]:
    issues: list[str] = []
    if record.get("modelId") != "aivo-video" or record.get("modalities") != ["video"]:
        issues.append("video-model-identity-mismatch")
    if record.get("identityKind") != "approved_stock":
        issues.append("video-model-identity-kind-invalid")
    if any(field in record for field in ("pool", "contextWindow", "rollbackModel")):
        issues.append("video-model-text-only-fields")
    if record.get("healthStatus") != FILE_HEALTH_STATUS:
        issues.append("healthStatus:asserted: live health is derived by the gateway")
    if not record.get("displayName"):
        issues.append("displayName:missing")
    licence = record.get("license")
    if not isinstance(licence, Mapping) or (
        licence.get("reviewed") is not False
        and not _every_variant_reviewed(record, candidates, approvals_root)
    ):
        issues.append("license.reviewed:asserted-without-a-signed-legal-rung")
    variants = record.get("variants")
    if not isinstance(variants, list) or not variants:
        issues.append("variants:missing")
        variants = []
    declared: set[str] = set()
    for variant in variants:
        if not isinstance(variant, Mapping):
            issues.append("video-variant:not-an-object")
            continue
        name = str(variant.get("variant") or "")
        if name in declared:
            issues.append(f"video-variant:duplicate:{name}")
        declared.add(name)
        expected_slug = VIDEO_VARIANTS.get(name)
        if expected_slug is None or variant.get("candidateSlug") != expected_slug:
            issues.append(f"video-variant:unknown-identity:{name}")
            continue
        candidate = candidates.get(expected_slug)
        layout = video_layout_for_record(candidate)
        if layout is None or variant.get("modelRef") != f"hf:{VIDEO_ARTIFACTS[expected_slug].repo}":
            issues.append(f"video-variant:unregistered-candidate:{name}")
            continue
        revision = variant.get("revision")
        if revision is not None and (
            not isinstance(revision, str)
            or not _HEX40_RE.fullmatch(revision)
            or revision != (candidate or {}).get("revision")
        ):
            issues.append(f"video-variant:revision-not-pinned:{name}")
        snapshot = load_snapshot_document(expected_slug, approvals_root)
        for digest_key in ("weightsDigest", "artifactDigest"):
            digest = variant.get(digest_key)
            if digest is None:
                continue
            if (
                revision is None
                or not _DIGEST_RE.fullmatch(str(digest))
                or not snapshot
                or (
                    snapshot.get("weightsDigest") != digest
                    or snapshot.get("immutableRevision") != revision
                )
            ):
                issues.append(f"video-variant:{digest_key}-not-backed-by-acquired-snapshot:{name}")
        if variant.get("readinessStatus") != derive_readiness(
            expected_slug, candidates, approvals_root
        ):
            issues.append(f"video-variant:readinessStatus-asserted:{name}")
    if record.get("servingVariant") not in declared:
        issues.append("servingVariant-not-a-declared-variant")
    if record.get("readinessStatus") != derive_record_readiness(record, candidates, approvals_root):
        issues.append("readinessStatus-asserted")
    approved_envs = record.get("approvedDeploymentEnvironments")
    if not isinstance(approved_envs, list) or any(
        env not in DEPLOYMENT_ENVIRONMENTS for env in approved_envs
    ):
        issues.append("approvedDeploymentEnvironments:invalid")
    elif approved_envs and not _serving_variant_approved(record, candidates, approvals_root):
        issues.append(
            "approvedDeploymentEnvironments:asserted-before-the-serving-variant-is-approved"
        )
    return issues


def _variant_key(record: Mapping[str, Any], variant: Mapping[str, Any]) -> Any:
    return variant.get("variant" if record.get("modelId") == "aivo-video" else "precision")


def _every_variant_reviewed(
    record: Mapping[str, Any],
    candidates: Mapping[str, Mapping[str, Any]],
    approvals_root: Path | None,
) -> bool:
    order = READINESS_STATES.index("license_reviewed")
    for variant in record.get("variants") or []:
        if not isinstance(variant, Mapping):
            return False
        state = derive_readiness(
            str(variant.get("candidateSlug") or ""), candidates, approvals_root
        )
        if state == "rejected" or READINESS_STATES.index(state) < order:
            return False
    return True


#: Precisions that ARE the reference — serving one of these needs no parity
#: evidence because there is nothing to be equivalent to. Anything else
#: (fp8, nf4, int8, awq, gptq, …) is a lossy re-encoding of the reference
#: weights and must clear the ADR 0024 parity gate first.
REFERENCE_PRECISIONS: frozenset[str] = frozenset({"bf16", "fp16", "fp32", "none", ""})


def _serving_precision_needs_parity(record: Mapping[str, Any]) -> bool:
    """True when the record serves a lossy re-encoding of its reference."""
    serving = str(record.get("servingVariant") or "")
    for variant in record.get("variants") or []:
        if isinstance(variant, Mapping) and variant.get("precision") == serving:
            quantization = str(variant.get("quantization") or variant.get("precision") or "")
            return quantization.lower() not in REFERENCE_PRECISIONS
    return False


def _serving_variant_approved(
    record: Mapping[str, Any],
    candidates: Mapping[str, Mapping[str, Any]],
    approvals_root: Path | None,
) -> bool:
    for variant in record.get("variants") or []:
        if isinstance(variant, Mapping) and _variant_key(record, variant) == record.get(
            "servingVariant"
        ):
            state = derive_readiness(
                str(variant.get("candidateSlug") or ""), candidates, approvals_root
            )
            return state == "approved"
    return False


def derive_record_readiness(
    record: Mapping[str, Any],
    candidates: Mapping[str, Mapping[str, Any]] | None = None,
    approvals_root: Path | None = None,
) -> str:
    """The record's readiness = the readiness of its SERVING variant."""
    if candidates is None:
        candidates, _ = load_registry()
    for variant in record.get("variants") or []:
        if isinstance(variant, Mapping) and _variant_key(record, variant) == record.get(
            "servingVariant"
        ):
            return derive_readiness(
                str(variant.get("candidateSlug") or ""), candidates, approvals_root
            )
    return "not_registered"


def validate_model_registry(
    root: Path | None = None,
    candidates_root: Path | None = None,
    approvals_root: Path | None = None,
) -> dict[str, Any]:
    """Every record plus cross-record rules; ``valid`` only when nothing is wrong."""
    records, load_issues = load_model_registry(root)
    candidates, candidate_issues = load_registry(candidates_root)
    approvals_root = approvals_root if approvals_root is not None else approvals_dir()
    per_record = {
        model_id: validate_record(record, candidates, approvals_root)
        for model_id, record in records.items()
    }
    cross: list[str] = [*load_issues, *(f"candidates:{p}" for p in candidate_issues)]
    pools: dict[str, str] = {}
    for model_id, record in records.items():
        pool = record.get("pool")
        if isinstance(pool, str):
            if pool in pools:
                cross.append(f"pool-served-twice:{pool}:{pools[pool]}~{model_id}")
            pools[pool] = model_id
        rollback = record.get("rollbackModel")
        if rollback in records and records[rollback].get("rollbackModel") == model_id:
            cross.append(f"rollback-cycle:{model_id}<->{rollback}")
    return {
        "registryDir": str(root if root is not None else registry_dir()),
        "records": sorted(records),
        "recordIssues": per_record,
        "crossRecordIssues": cross,
        "readiness": {
            model_id: derive_record_readiness(record, candidates, approvals_root)
            for model_id, record in records.items()
        },
        "valid": not cross and not any(per_record.values()),
    }


def registry_view(
    root: Path | None = None,
    candidates_root: Path | None = None,
    approvals_root: Path | None = None,
) -> list[dict[str, Any]]:
    """The records with their DERIVED readiness, for the gateway read model.
    Never raises: an invalid record is returned with its issues so a console
    shows the truth instead of nothing."""
    records, _ = load_model_registry(root)
    candidates, _ = load_registry(candidates_root)
    approvals_root = approvals_root if approvals_root is not None else approvals_dir()
    view: list[dict[str, Any]] = []
    for _model_id, record in sorted(records.items()):
        issues = validate_record(record, candidates, approvals_root)
        variants = []
        for variant in record.get("variants") or []:
            if not isinstance(variant, Mapping):
                continue
            variants.append(
                {
                    **dict(variant),
                    "readinessStatus": derive_readiness(
                        str(variant.get("candidateSlug") or ""), candidates, approvals_root
                    ),
                }
            )
        view.append(
            {
                **dict(record),
                "variants": variants,
                "readinessStatus": derive_record_readiness(record, candidates, approvals_root),
                "healthStatus": FILE_HEALTH_STATUS,
                "recordIssues": issues,
            }
        )
    return view
