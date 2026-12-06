"""Candidate registry validation, architecture / target-module allowlists
and bake-off / training admission (CC-29).

The registry is the directory ``ml/acquisition-candidates/`` — one JSON
record per candidate. It is the *canonical registry* the prompt names
beside ``APPROVED_BASE_MODELS``: nothing reaches a bake-off or a training
run except through a record that validates here, and a record whose
``approvalState`` is ``rejected`` is refused by every path (acquisition,
bake-off planning, training admission) regardless of what any other
document claims.

Fail-closed rules (all test-pinned):

  * an ``architectureFamily`` is acceptable only when it is a ``model_type``
    a stock transformers install loads AND the registry knows its
    architecture class names and its verified LoRA target modules
    (:data:`MODEL_TYPE_ARCHITECTURES`, :data:`LORA_TARGET_MODULE_ALLOWLIST`);
    an invented family name or an invented module name is refused;
  * the family must be traceable to a ``model_type`` READ from a
    config.json (``architectureFamilyProvenance.declaredModelType``);
  * the committed record never asserts a reviewed licence, a snapshot id or
    a weights digest — those are acquisition OUTPUT (``ml/approvals``);
  * a post-trained record names its paired base and vice versa; the two
    tracks are never compared as one stage;
  * target-module coverage is computed from the checkpoint's OWN tensor
    names (the safetensors index — available from metadata without moving
    a weight byte), so a bare-name target list that silently misses the
    linear-attention layers of a hybrid checkpoint is reported, not assumed.

Stdlib-only; issue-list convention.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.approvals import (
    APPROVAL_STATES,
    REJECTED_STATE,
    LadderVerdict,
    state_rank,
    verify_ladder,
)
from aivo_ml.acquisition.policy import BASE_MODEL_PROVIDERS, AcquisitionPolicy
from aivo_ml.acquisition.video_layout import VIDEO_ARTIFACTS, video_layout_for_record
from aivo_ml.receipts import SigningKeyring

REGISTRY_SPEC_VERSION = 2

TRAINING_STAGES: tuple[str, ...] = ("base", "post_trained")
STAGE_TRACKS: dict[str, str] = {
    "base": "base_bakeoff",
    "post_trained": "post_trained_suitability",
}
#: States a COMMITTED registry record may carry. The ladder itself lives in
#: the signed snapshot document; the registry records intent, identity and
#: — terminally — rejection.
REGISTRY_STATES: tuple[str, ...] = ("metadata_unverified", REJECTED_STATE)

#: Closed allowlist keyed by the ``model_type`` a checkpoint's config.json
#: declares → the architecture class names a stock transformers install
#: provides for it. A family outside this map is an invented or unsupported
#: architecture name and is refused.
MODEL_TYPE_ARCHITECTURES: dict[str, tuple[str, ...]] = {
    "qwen3_5": ("Qwen3_5ForConditionalGeneration", "Qwen3_5ForCausalLM"),
    # CC-38 (dual-model routing): the Qwen3.5 mixture-of-experts checkpoints
    # (Qwen/Qwen3.5-35B-A3B and its FP8 twin) declare model_type
    # ``qwen3_5_moe`` in config.json. Same hybrid linear/full-attention
    # layout as ``qwen3_5`` plus routed experts; the dense projection names
    # still cover attention and the shared expert. Reviewed as a stock
    # transformers class (no custom code; ``Qwen3_5MoeForConditionalGeneration``).
    "qwen3_5_moe": ("Qwen3_5MoeForConditionalGeneration", "Qwen3_5MoeForCausalLM"),
    # Reviewed for the deferred third comparator Qwen/Qwen3-8B-Base (CC-29
    # owner decision): dense text-only; parity with the training map's
    # ``qwen3`` entry is test-pinned.
    "qwen3": ("Qwen3ForCausalLM",),
    "qwen2": ("Qwen2ForCausalLM",),
    "mistral3": ("Mistral3ForConditionalGeneration",),
    "mistral": ("MistralForCausalLM",),
    "llama": ("LlamaForCausalLM",),
}

_DENSE_PROJECTIONS: tuple[str, ...] = (
    "q_proj",
    "k_proj",
    "v_proj",
    "o_proj",
    "gate_proj",
    "up_proj",
    "down_proj",
)

#: Verified LoRA target-module names per ``model_type``. Mirrors
#: ``aivo_ml.training.qlora.ARCHITECTURE_TARGET_MODULE_CANDIDATES`` — the
#: parity is test-pinned so the acquisition gate (stdlib-only, importable
#: without torch) can refuse an invented module name before the training
#: host ever sees it.
LORA_TARGET_MODULE_ALLOWLIST: dict[str, tuple[str, ...]] = {
    "qwen3_5": _DENSE_PROJECTIONS,
    "qwen3_5_moe": _DENSE_PROJECTIONS,
    "qwen3": _DENSE_PROJECTIONS,
    "qwen2": _DENSE_PROJECTIONS,
    "mistral3": _DENSE_PROJECTIONS,
    "mistral": _DENSE_PROJECTIONS,
    "llama": _DENSE_PROJECTIONS,
}

ATTENTION_TARGET_MODULES: tuple[str, ...] = ("q_proj", "k_proj", "v_proj", "o_proj")
MLP_TARGET_MODULES: tuple[str, ...] = ("gate_proj", "up_proj", "down_proj")

#: Module-path segments of the VISION half of a multimodal checkpoint.
#: Parity with ``aivo_ml.training.qlora.VISION_SUBTREE_MARKERS`` is
#: test-pinned; the vision tower is frozen by default everywhere.
VISION_SUBTREE_MARKERS: tuple[str, ...] = (
    "visual",
    "vision_tower",
    "vision_model",
    "vision_encoder",
    "image_encoder",
    "multi_modal_projector",
    "mm_projector",
    "image_newline",
)

#: Auxiliary heads that are not the served language model (Qwen3.5 ships a
#: multi-token-prediction block under ``mtp.*`` whose layer 0 reuses the
#: attention projection names). Never adapted, never counted as coverage.
AUXILIARY_SUBTREE_MARKERS: tuple[str, ...] = ("mtp",)

#: Segments that mark a LINEAR-attention / state-space block. Their
#: projections (``in_proj_*``/``out_proj``) are not on any target list, so a
#: layer built from one carries NO attention adapter under a bare-name
#: target list — exactly what the coverage report exposes.
LINEAR_ATTENTION_MARKERS: tuple[str, ...] = ("linear_attn", "mamba", "ssm", "gdn")

#: Parameter leaves under a module path in a safetensors index.
_PARAMETER_LEAVES: frozenset[str] = frozenset(
    {
        "weight",
        "bias",
        "weight_scale",
        "weight_scale_inv",
        "input_scale",
        "scale",
        "A_log",
        "dt_bias",
        "inv_freq",
    }
)

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9.-]{1,63}$")
MODEL_REF_RE = re.compile(r"^hf:[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_HEX40_RE = re.compile(r"^[0-9a-f]{40}$")
_HEX64_RE = re.compile(r"^[0-9a-f]{64}$")

COVERAGE_VERDICTS: tuple[str, ...] = ("full", "partial", "none")


def as_mapping(value: Any) -> dict[str, Any]:
    """A nested block as a dict, or ``{}`` when absent / not an object —
    so every consumer can ``.get`` without an Optional dance."""
    return dict(value) if isinstance(value, Mapping) else {}


def canonical_digest(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def registry_dir() -> Path:
    """``ml/acquisition-candidates`` relative to this package."""
    return Path(__file__).resolve().parents[3] / "acquisition-candidates"


def repo_root() -> Path:
    """The repository root (``ml/src/aivo_ml/acquisition`` → four levels up)."""
    return Path(__file__).resolve().parents[4]


def repo_relative(path: Path) -> str:
    """A path INSIDE the repository as a repo-relative POSIX string; a path
    outside it unchanged. Evidence documents record the former so a host
    directory never leaks into a committed report."""
    resolved = Path(path).resolve()
    try:
        return resolved.relative_to(repo_root()).as_posix()
    except ValueError:
        return str(path)


def approvals_dir() -> Path:
    """``ml/approvals`` — the acquisition OUTPUT directory (signed snapshots)."""
    return Path(__file__).resolve().parents[3] / "approvals"


# ── Registry loading ──────────────────────────────────────────────────


def load_registry(root: Path | None = None) -> tuple[dict[str, dict[str, Any]], list[str]]:
    """Every ``*.json`` record keyed by slug, plus load issues."""
    base = Path(root) if root is not None else registry_dir()
    records: dict[str, dict[str, Any]] = {}
    issues: list[str] = []
    if not base.is_dir():
        return records, [f"registry-dir-missing:{base}"]
    for path in sorted(base.glob("*.json")):
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            issues.append(f"{path.name}:unreadable:{type(exc).__name__}")
            continue
        if not isinstance(doc, dict):
            issues.append(f"{path.name}:not-an-object")
            continue
        slug = str(doc.get("candidateSlug") or path.stem)
        if slug in records:
            issues.append(f"{path.name}:duplicate-slug:{slug}")
            continue
        records[slug] = doc
    return records, issues


def load_snapshot_document(slug: str, root: Path | None = None) -> dict[str, Any] | None:
    """``ml/approvals/<slug>/00-snapshot.json`` when acquisition has run."""
    base = Path(root) if root is not None else approvals_dir()
    path = base / slug / "00-snapshot.json"
    if not path.is_file():
        return None
    doc = json.loads(path.read_text(encoding="utf-8"))
    return doc if isinstance(doc, dict) else None


def _repo_key(model_ref: Any) -> str:
    """``hf:Org/Name[@rev]`` → ``org/name`` (case-folded; the hub treats
    repository names case-insensitively)."""
    ref = str(model_ref or "")
    ref = ref.split(":", 1)[1] if ":" in ref else ref
    return ref.partition("@")[0].strip().lower()


def resolve_registry_record(
    candidate: Mapping[str, Any], root: Path | None = None
) -> tuple[dict[str, Any] | None, list[str]]:
    """The canonical registry record a candidate document is acquired under,
    plus every reason the acquisition must be REFUSED.

    The lookup is by ``candidateSlug`` AND by ``modelRef`` AND by the
    upstream repository name at ANY revision, across every committed
    record: a rejected candidate re-submitted under a fresh slug, a fresh
    revision or a re-cased repository name still resolves to its rejection.
    A candidate that matches NO record is refused too — an unregistered
    candidate is never acquired (fail closed). Returns ``(record, issues)``;
    the record is the slug match, else the modelRef match, else the
    repository match; ``issues`` non-empty means refuse.
    """
    records, load_issues = load_registry(root)
    issues = [f"registry:{p}" for p in load_issues]
    slug = str(candidate.get("candidateSlug") or "").strip()
    model_ref = str(candidate.get("modelRef") or "").strip()
    repo = _repo_key(model_ref)
    matches: list[tuple[str, str, dict[str, Any]]] = []
    if slug and slug in records:
        matches.append(("slug", slug, records[slug]))
    for rec_slug, record in records.items():
        if any(s == rec_slug for _, s, _ in matches):
            continue
        if model_ref and str(record.get("modelRef") or "") == model_ref:
            matches.append(("modelRef", rec_slug, record))
        elif repo and _repo_key(record.get("modelRef")) == repo:
            matches.append(("repository", rec_slug, record))
    if not matches:
        issues.append(
            f"candidate-not-in-registry:{slug or model_ref or '?'}: the canonical registry "
            "(ml/acquisition-candidates) has no record for this slug, modelRef or repository "
            "— an unregistered candidate is never acquired"
        )
        return None, issues
    for how, rec_slug, record in matches:
        if record.get("approvalState") == REJECTED_STATE:
            issues.append(
                f"candidate-rejected:{rec_slug}:matched-by-{how}: the canonical registry "
                "records a signed rejection — a rejected candidate is never acquired again "
                "under any slug, revision or repository spelling"
            )
    primary = matches[0][2]
    if model_ref and str(primary.get("modelRef") or "") != model_ref:
        issues.append(
            f"modelRef-differs-from-registry-record:{model_ref}!={primary.get('modelRef')}"
        )
    distinct = {s for _, s, _ in matches}
    selected = video_layout_for_record(primary)
    exact_adapter = (
        slug == primary.get("candidateSlug")
        and selected is not None
        and selected.kind == "video_lora"
        and all(
            (layout := video_layout_for_record(record)) is not None
            and layout.kind == "video_lora"
            and layout.repo == selected.repo
            for _, _, record in matches
        )
    )
    if (
        len(distinct) > 1
        and not exact_adapter
        and not any(r.get("approvalState") == REJECTED_STATE for _, _, r in matches)
    ):
        issues.append(
            "candidate-identity-ambiguous:" + ",".join(sorted(distinct)) + ": the slug and the "
            "modelRef resolve to different registry records"
        )
    return primary, issues


# ── Target-module validation and coverage ─────────────────────────────


def validate_target_modules(model_type: str, modules: Iterable[str]) -> list[str]:
    """Refuse an unknown ``model_type`` and any module name outside its
    verified allowlist. Bare names and fully-qualified paths are accepted;
    the LEAF must be allowlisted."""
    allowed = LORA_TARGET_MODULE_ALLOWLIST.get(str(model_type))
    if allowed is None:
        return [
            f"unknown-architecture-family:{model_type!r}: no verified target-module "
            "allowlist — an invented or unsupported architecture name is refused"
        ]
    issues: list[str] = []
    requested = [str(m) for m in modules]
    if not requested:
        issues.append("no-target-modules-requested")
    for name in requested:
        leaf = name.rsplit(".", 1)[-1]
        if leaf not in allowed:
            issues.append(
                f"target-module-not-allowlisted:{model_type}:{name}: verified modules "
                f"are {', '.join(allowed)}"
            )
    return issues


def _module_paths(tensor_names: Iterable[str]) -> set[str]:
    modules: set[str] = set()
    for tensor in tensor_names:
        parts = str(tensor).split(".")
        if len(parts) >= 2 and parts[-1] in _PARAMETER_LEAVES:
            parts = parts[:-1]
        modules.add(".".join(parts))
    return modules


def _layer_index(module: str) -> int | None:
    parts = module.split(".")
    for i, seg in enumerate(parts[:-1]):
        if seg == "layers" and parts[i + 1].isdigit():
            return int(parts[i + 1])
    return None


def target_module_coverage(
    tensor_names: Iterable[str],
    model_type: str,
    adapt_vision_tower: bool = False,
) -> dict[str, Any]:
    """What a bare-name target list would actually attach to, from the
    checkpoint's tensor names (a safetensors index ``weight_map`` or a
    loaded model's ``named_modules``).

    Vision and auxiliary (``mtp``) subtrees are excluded by default; every
    language-model layer is checked for at least one attention AND one MLP
    target. A hybrid checkpoint whose linear-attention layers carry no
    allowlisted projection is ``partial`` with the layers listed.
    """
    allowed = LORA_TARGET_MODULE_ALLOWLIST.get(str(model_type))
    if allowed is None:
        return {
            "modelType": model_type,
            "verdict": "none",
            "issues": [f"unknown-architecture-family:{model_type!r}"],
            "targetModules": [],
        }
    modules = _module_paths(tensor_names)
    targets: list[str] = []
    vision_excluded = 0
    auxiliary_excluded = 0
    per_layer_attention: dict[int, int] = {}
    per_layer_mlp: dict[int, int] = {}
    linear_layers: set[int] = set()
    language_layers: set[int] = set()
    unadapted_kinds: set[str] = set()
    for module in sorted(modules):
        parts = module.split(".")
        leaf = parts[-1]
        is_vision = any(seg in VISION_SUBTREE_MARKERS for seg in parts)
        is_aux = any(seg in AUXILIARY_SUBTREE_MARKERS for seg in parts)
        if is_aux:
            if leaf in allowed:
                auxiliary_excluded += 1
            continue
        if is_vision and not adapt_vision_tower:
            if leaf in allowed:
                vision_excluded += 1
            continue
        layer = _layer_index(module)
        if layer is not None and not is_vision:
            language_layers.add(layer)
            if any(seg in LINEAR_ATTENTION_MARKERS for seg in parts):
                linear_layers.add(layer)
        if leaf in allowed:
            targets.append(module)
            if layer is not None and not is_vision:
                if leaf in ATTENTION_TARGET_MODULES:
                    per_layer_attention[layer] = per_layer_attention.get(layer, 0) + 1
                elif leaf in MLP_TARGET_MODULES:
                    per_layer_mlp[layer] = per_layer_mlp.get(layer, 0) + 1
        elif layer is not None and not is_vision and "proj" in leaf:
            # A projection the allowlist does not name (Gated DeltaNet's
            # in_proj_qkv / in_proj_z / in_proj_a / in_proj_b / out_proj).
            unadapted_kinds.add(".".join(parts[-2:]) if len(parts) >= 2 else leaf)
    layers_total = len(language_layers)
    without_attention = sorted(
        layer for layer in language_layers if layer not in per_layer_attention
    )
    without_mlp = sorted(layer for layer in language_layers if layer not in per_layer_mlp)
    issues: list[str] = []
    if not targets:
        issues.append("no-target-modules-resolved: nothing outside the excluded subtrees matched")
    if without_attention:
        issues.append(
            f"layers-without-attention-target:{len(without_attention)}/{layers_total}: "
            "a bare-name target list leaves these layers' attention unadapted"
        )
    if without_mlp:
        issues.append(f"layers-without-mlp-target:{len(without_mlp)}/{layers_total}")
    if not targets:
        verdict = "none"
    elif without_attention or without_mlp:
        verdict = "partial"
    else:
        verdict = "full"
    return {
        "modelType": model_type,
        "verdict": verdict,
        "targetModules": sorted(targets),
        "targetModuleLeaves": sorted({t.rsplit(".", 1)[-1] for t in targets}),
        "languageLayersTotal": layers_total,
        "layersWithAttentionTargets": len(per_layer_attention),
        "layersWithoutAttentionTargets": without_attention,
        "layersWithoutMlpTargets": without_mlp,
        "linearAttentionLayers": sorted(linear_layers),
        "unadaptedLanguageProjectionKinds": sorted(unadapted_kinds),
        "visionTowerAdapted": bool(adapt_vision_tower),
        "visionModulesExcluded": vision_excluded,
        "auxiliaryModulesExcluded": auxiliary_excluded,
        "issues": issues,
    }


# ── Record validation ─────────────────────────────────────────────────


def _pinned_manifest_digest(rows: Iterable[Mapping[str, Any]]) -> str:
    ordered = sorted(
        (
            {
                "path": str(r.get("path")),
                "byteSize": r.get("byteSize"),
                "sha256": r.get("sha256"),
            }
            for r in rows
        ),
        key=lambda r: str(r["path"]),
    )
    return canonical_digest(ordered)


def pinned_manifest_digest(rows: Iterable[Mapping[str, Any]]) -> str:
    """Digest over the pinned upstream listing (path, byteSize, sha256)."""
    return _pinned_manifest_digest(rows)


def validate_upstream_recheck_block(block: Any, record: Mapping[str, Any]) -> list[str]:
    """Shape + consistency of a record's ``upstreamRecheck`` block."""
    issues: list[str] = []
    if not isinstance(block, Mapping):
        return ["upstreamRecheck:not-an-object"]
    if not _RFC3339_RE.match(str(block.get("recheckedAtUtc") or "")):
        issues.append("upstreamRecheck:recheckedAtUtc-not-rfc3339")
    if block.get("pinnedRevision") != record.get("revision"):
        issues.append("upstreamRecheck:pinnedRevision-differs-from-record-revision")
    head = block.get("headCommitAtRecheck")
    if head is not None and not _HEX40_RE.match(str(head)):
        issues.append("upstreamRecheck:headCommitAtRecheck-not-40-hex")
    if block.get("gated") not in (False, None):
        issues.append("upstreamRecheck:gated-repository: a gated repository cannot be acquired")
    rows = block.get("fileManifestPinned")
    if not isinstance(rows, list) or not rows:
        issues.append("upstreamRecheck:fileManifestPinned-missing")
        return issues
    policy = AcquisitionPolicy()
    for i, row in enumerate(rows):
        if not isinstance(row, Mapping):
            issues.append(f"upstreamRecheck:fileManifestPinned[{i}]:not-an-object")
            continue
        path = str(row.get("path") or "")
        if not path:
            issues.append(f"upstreamRecheck:fileManifestPinned[{i}]:missing-path")
            continue
        size = row.get("byteSize")
        if not isinstance(size, int) or size < 0:
            issues.append(f"upstreamRecheck:{path}:byteSize-invalid")
        digest = row.get("sha256")
        if digest is not None and not _HEX64_RE.match(str(digest)):
            issues.append(f"upstreamRecheck:{path}:sha256-invalid")
        if row.get("digestSource") not in DIGEST_SOURCES:
            issues.append(f"upstreamRecheck:{path}:digestSource-unknown")
        blockers = [
            p for p in policy.check_filename(path) if not p.startswith("file-not-allowlisted")
        ]
        if blockers:
            issues.append(f"upstreamRecheck:{path}:pinned-listing-taints-acquisition:{blockers[0]}")
    expected = _pinned_manifest_digest(r for r in rows if isinstance(r, Mapping))
    if block.get("pinnedManifestDigest") != expected:
        issues.append("upstreamRecheck:pinnedManifestDigest-mismatch")
    return issues


DIGEST_SOURCES: tuple[str, ...] = (
    "lfs-pointer",
    "fetched-metadata-file",
    "not-obtainable-without-download",
)


def validate_candidate_record(record: Any, filename: str | None = None) -> list[str]:
    """Every problem with one committed registry record; empty = valid."""
    if not isinstance(record, Mapping):
        return ["record:not-an-object"]
    issues: list[str] = []
    if record.get("specVersion") != REGISTRY_SPEC_VERSION:
        issues.append(f"specVersion:{record.get('specVersion')!r}!={REGISTRY_SPEC_VERSION}")
    slug = str(record.get("candidateSlug") or "")
    if not SLUG_RE.match(slug):
        issues.append(f"candidateSlug:invalid:{slug!r}")
    if filename is not None and Path(filename).stem != slug:
        issues.append(f"candidateSlug:{slug!r}!=filename:{Path(filename).stem!r}")
    model_ref = str(record.get("modelRef") or "")
    if not MODEL_REF_RE.match(model_ref):
        issues.append(f"modelRef:invalid:{model_ref!r}: expected hf:<org>/<name>")
    if record.get("provider") not in BASE_MODEL_PROVIDERS:
        issues.append(f"provider-not-allowlisted:{record.get('provider')!r}")
    if slug in VIDEO_ARTIFACTS or record.get("artifactKind") is not None:
        return [*issues, *_validate_video_candidate(record, slug)]
    issues.extend(AcquisitionPolicy().check_revision(record.get("revision")))
    provenance = record.get("revisionProvenance")
    if not isinstance(provenance, Mapping):
        issues.append("revisionProvenance:missing: a pinned revision must say where it was read")
    else:
        resolved_from = str(provenance.get("resolvedFrom") or "")
        if not resolved_from.startswith("https://"):
            issues.append("revisionProvenance:resolvedFrom-not-https")
    if not str(record.get("displayName") or "").strip():
        issues.append("displayName:missing")

    family = str(record.get("architectureFamily") or "")
    if family not in MODEL_TYPE_ARCHITECTURES:
        issues.append(
            f"unknown-architecture-family:{family!r}: architectureFamily must be a "
            "model_type on the closed allowlist — invented names are refused"
        )
    arch_prov = record.get("architectureFamilyProvenance")
    captured = record.get("capturedFromSnapshot")
    declared_sources = [
        b for b in (arch_prov, captured) if isinstance(b, Mapping) and b.get("declaredModelType")
    ]
    if not declared_sources:
        issues.append(
            "architectureFamily:no-declared-model-type-provenance: the family must be "
            "traceable to a model_type read from a config.json"
        )
    for block in declared_sources:
        if block.get("declaredModelType") != family:
            issues.append(
                f"architectureFamily:{family!r}!=declaredModelType:"
                f"{block.get('declaredModelType')!r}"
            )
    for prov_block in (arch_prov, captured):
        if not isinstance(prov_block, Mapping):
            continue
        archs = prov_block.get("architectures")
        if archs is None:
            continue
        if not isinstance(archs, list) or not archs:
            issues.append("architectures:not-a-non-empty-list")
            continue
        allowed = MODEL_TYPE_ARCHITECTURES.get(family, ())
        for arch in archs:
            if arch not in allowed:
                issues.append(
                    f"unsupported-architecture:{arch!r}: not a class the registry "
                    f"knows for model_type {family!r}"
                )

    stage = str(record.get("trainingStage") or "")
    if stage not in TRAINING_STAGES:
        issues.append(f"trainingStage:unknown:{stage!r}")
    elif record.get("evaluationTrack") != STAGE_TRACKS[stage]:
        issues.append(
            f"evaluationTrack:{record.get('evaluationTrack')!r}!={STAGE_TRACKS[stage]!r}: "
            "a base model and a post-trained checkpoint never share a track"
        )
    if record.get("approvalState") not in REGISTRY_STATES:
        issues.append(
            f"approvalState:{record.get('approvalState')!r}: a committed record carries "
            f"only {', '.join(REGISTRY_STATES)} — the ladder lives in the signed snapshot"
        )
    if record.get("licenseIdentifier") != "unverified":
        issues.append(
            "licenseIdentifier:asserted: a committed record never asserts a reviewed "
            "licence (that is the legal rung of the ladder)"
        )
    if record.get("metadataVerified") is not False:
        issues.append("metadataVerified:must-be-false-in-the-committed-record")
    if isinstance(captured, Mapping):
        for key in ("snapshotId", "weightsDigest", "licenseTextDigest"):
            if captured.get(key) is not None:
                issues.append(
                    f"capturedFromSnapshot.{key}:asserted: acquisition output lives in "
                    "ml/approvals, a committed identity here is a faked acquisition"
                )
    paired = record.get("pairedCandidate")
    if paired is not None and not SLUG_RE.match(str(paired)):
        issues.append(f"pairedCandidate:invalid:{paired!r}")
    modules = record.get("qloraTargetModules")
    if modules is not None:
        if not isinstance(modules, list):
            issues.append("qloraTargetModules:not-a-list")
        else:
            issues.extend(validate_target_modules(family, modules))
    if record.get("adaptVisionTower") not in (None, False):
        issues.append(
            "adaptVisionTower:true: the vision tower is frozen by default; adapting it "
            "needs a separately approved vision mission, never a registry flag"
        )
    if "upstreamRecheck" in record:
        issues.extend(validate_upstream_recheck_block(record["upstreamRecheck"], record))
    return issues


def _validate_video_candidate(record: Mapping[str, Any], slug: str) -> list[str]:
    layout = video_layout_for_record(record)
    if layout is None:
        return [f"unreviewed-video-artifact-identity:{slug}"]
    issues: list[str] = []
    if record.get("artifactKind") != layout.kind:
        issues.append(f"video-artifact-kind-mismatch:{slug}")
    if (
        record.get("adapterPath") != layout.adapter_path
        or record.get("baseCandidate") != layout.base_slug
    ):
        issues.append(f"video-adapter-layout-mismatch:{slug}")
    if not isinstance(record.get("displayName"), str) or not record["displayName"].strip():
        issues.append("displayName:missing")
    if (
        record.get("approvalState") not in REGISTRY_STATES
        or record.get("metadataVerified") is not False
    ):
        issues.append("video-candidate-metadata-or-approval-asserted")
    if record.get("licenseIdentifier") != "unverified":
        issues.append("licenseIdentifier:asserted")
    if any(
        record.get(key) is not None
        for key in (
            "weightsDigest",
            "licenseTextDigest",
            "snapshotId",
            "capturedFromSnapshot",
            "trainingStage",
            "qloraTargetModules",
            "pairedCandidate",
        )
    ):
        issues.append("video-candidate-asserts-snapshot-or-training-state")
    if record.get("revision") is not None:
        issues.extend(AcquisitionPolicy().check_revision(record.get("revision")))
        if as_mapping(record.get("revisionProvenance")).get("resolvedFrom") != (
            f"https://huggingface.co/api/models/{layout.repo}"
        ):
            issues.append("video-candidate-revision-provenance-missing")
        recheck = record.get("upstreamRecheck")
        issues.extend(validate_upstream_recheck_block(recheck, record))
        if (
            not isinstance(recheck, Mapping)
            or recheck.get("weightFilesDigestPinned") is not True
            or recheck.get("weightsDownloaded") is not False
            or recheck.get("status") != "PASS"
        ):
            issues.append("video-candidate-metadata-recheck-required")
    elif record.get("revisionProvenance") is not None or record.get("upstreamRecheck") is not None:
        issues.append("video-candidate-unpinned-with-revision-evidence")
    return issues


def validate_registry(root: Path | None = None) -> dict[str, Any]:
    """Every record plus cross-record rules. ``valid`` is True only when
    nothing at all is wrong."""
    records, load_issues = load_registry(root)
    per_record: dict[str, list[str]] = {}
    for slug, record in records.items():
        per_record[slug] = validate_candidate_record(record, f"{slug}.json")
    cross: list[str] = list(load_issues)
    seen_refs: dict[tuple[str, str, str | None], str] = {}
    for slug, record in records.items():
        layout = video_layout_for_record(record)
        adapter = layout.adapter_path if layout is not None else None
        key = (str(record.get("modelRef")), str(record.get("revision")), adapter)
        if layout is not None and layout.base_slug and layout.base_slug not in records:
            cross.append(f"{slug}:video-adapter-base-candidate-missing:{layout.base_slug}")
        if key in seen_refs:
            cross.append(f"duplicate-modelRef-revision:{slug}~{seen_refs[key]}")
        seen_refs[key] = slug
        paired = record.get("pairedCandidate")
        if paired is None:
            continue
        other = records.get(str(paired))
        if other is None:
            cross.append(f"{slug}:pairedCandidate-missing:{paired}")
            continue
        if other.get("trainingStage") == record.get("trainingStage"):
            cross.append(f"{slug}:pairedCandidate-same-stage:{paired}")
        if other.get("pairedCandidate") not in (None, slug):
            cross.append(f"{slug}:pairedCandidate-not-reciprocal:{paired}")
        if other.get("architectureFamily") != record.get("architectureFamily"):
            cross.append(f"{slug}:pairedCandidate-different-family:{paired}")
    rejected = sorted(s for s, r in records.items() if r.get("approvalState") == REJECTED_STATE)
    return {
        "registryDir": repo_relative(Path(root) if root is not None else registry_dir()),
        "records": sorted(records),
        "recordIssues": per_record,
        "crossRecordIssues": cross,
        "rejectedCandidates": rejected,
        "valid": not cross and not any(per_record.values()),
    }


# ── Admission (bake-off and training) ─────────────────────────────────

BENCHMARK_REQUIRED_STATE = "license_reviewed"
TRAINING_REQUIRED_STATE = "approved_for_adaptation"


@dataclass
class AdmissionVerdict:
    """Whether a candidate may enter a stage, and exactly why not."""

    slug: str
    purpose: str
    required_state: str
    admitted: bool
    status: str
    issues: list[str] = field(default_factory=list)
    ladder: LadderVerdict | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "candidateSlug": self.slug,
            "purpose": self.purpose,
            "requiredState": self.required_state,
            "admitted": self.admitted,
            "status": self.status,
            "issues": list(self.issues),
            "ladder": self.ladder.to_dict() if self.ladder is not None else None,
        }


def _admission(
    purpose: str,
    required_state: str,
    record: Mapping[str, Any] | None,
    snapshot: Mapping[str, Any] | None,
    keyring: SigningKeyring | None,
    excluded_reviewers: Iterable[str] = (),
) -> AdmissionVerdict:
    slug = str((record or {}).get("candidateSlug") or (snapshot or {}).get("candidateId") or "")
    issues: list[str] = []
    ladder: LadderVerdict | None = None
    blocked_real_env = False
    if record is None:
        issues.append("candidate-not-in-registry: the canonical registry has no record")
    else:
        record_issues = validate_candidate_record(record)
        issues.extend(f"registry-record:{p}" for p in record_issues)
        if purpose == "training" and video_layout_for_record(record) is not None:
            issues.append("inference-only-video-artifact")
        if record.get("approvalState") == REJECTED_STATE:
            issues.append(
                f"candidate-rejected-in-registry:{slug}: a rejected candidate is refused "
                "through every path"
            )
    if snapshot is None:
        issues.append("no-acquired-snapshot: acquisition has not produced a signed snapshot")
    else:
        if record is not None:
            if snapshot.get("candidateId") not in (slug, record.get("candidateId")):
                issues.append(
                    f"snapshot-candidate-mismatch:{snapshot.get('candidateId')!r}!={slug!r}"
                )
            if snapshot.get("immutableRevision") != record.get("revision"):
                issues.append(
                    "snapshot-revision-not-the-pinned-revision:"
                    f"{snapshot.get('immutableRevision')!r}!={record.get('revision')!r}"
                )
            if snapshot.get("modelRef") not in (None, record.get("modelRef")):
                issues.append("snapshot-modelRef-mismatch")
            recheck = as_mapping(record.get("upstreamRecheck"))
            if recheck:
                pinned = {
                    str(r.get("path")): r.get("sha256")
                    for r in recheck.get("fileManifestPinned") or []
                    if isinstance(r, Mapping)
                }
                for row in snapshot.get("fileManifest") or []:
                    if not isinstance(row, Mapping):
                        continue
                    expected = pinned.get(str(row.get("path")))
                    if expected is not None and expected != row.get("sha256"):
                        issues.append(f"pinned-file-digest-mismatch:{row.get('path')}")
        ladder = verify_ladder(snapshot, keyring, excluded_reviewers)
        if ladder.rejected:
            issues.append("candidate-rejected-by-ladder: a signed rejection is terminal")
        issues.extend(f"ladder:{p}" for p in ladder.structural_issues)
        if not ladder.signature_verifiable:
            blocked_real_env = True
            issues.append(
                "ladder-signatures-unverifiable: no AIVO_TRAINING_RECEIPT_KEY_V<N> in this "
                "environment — the ladder state cannot be trusted here (BLOCKED_REAL_ENV)"
            )
        else:
            issues.extend(f"ladder:{p}" for p in ladder.signature_issues)
        effective = ladder.verified_state if ladder.signature_verifiable else APPROVAL_STATES[0]
        if state_rank(effective) < state_rank(required_state):
            issues.append(f"approval-insufficient:{effective}<{required_state}")
    admitted = not issues
    if admitted:
        status = "PASS"
    elif blocked_real_env and all(
        i.startswith(("ladder-signatures-unverifiable", "approval-insufficient")) for i in issues
    ):
        status = "BLOCKED_REAL_ENV"
    elif any(
        i.startswith(("candidate-rejected", "registry-record:", "snapshot-", "pinned-file"))
        for i in issues
    ):
        status = "FAIL"
    else:
        status = "HOLD"
    return AdmissionVerdict(slug, purpose, required_state, admitted, status, issues, ladder)


def benchmark_admission(
    record: Mapping[str, Any] | None,
    snapshot: Mapping[str, Any] | None,
    keyring: SigningKeyring | None = None,
    excluded_reviewers: Iterable[str] = (),
) -> AdmissionVerdict:
    """May this candidate enter the bake-off? Requires a valid ladder at
    ``license_reviewed`` (security AND legal rungs, distinct reviewers)."""
    return _admission(
        "bakeoff", BENCHMARK_REQUIRED_STATE, record, snapshot, keyring, excluded_reviewers
    )


def training_admission(
    record: Mapping[str, Any] | None,
    snapshot: Mapping[str, Any] | None,
    keyring: SigningKeyring | None = None,
    excluded_reviewers: Iterable[str] = (),
    required_state: str = TRAINING_REQUIRED_STATE,
) -> AdmissionVerdict:
    """May this candidate be adapted? Requires the FULL ladder (four distinct
    signed reviewers) and a registry record that is not rejected. A forged
    document claiming ``approved_for_adaptation`` is refused by the ladder
    walk; a rejected registry record is refused whatever the document says."""
    return _admission("training", required_state, record, snapshot, keyring, excluded_reviewers)


__all__ = [
    "ATTENTION_TARGET_MODULES",
    "AUXILIARY_SUBTREE_MARKERS",
    "BENCHMARK_REQUIRED_STATE",
    "COVERAGE_VERDICTS",
    "DIGEST_SOURCES",
    "LINEAR_ATTENTION_MARKERS",
    "LORA_TARGET_MODULE_ALLOWLIST",
    "MLP_TARGET_MODULES",
    "MODEL_TYPE_ARCHITECTURES",
    "REGISTRY_SPEC_VERSION",
    "REGISTRY_STATES",
    "STAGE_TRACKS",
    "TRAINING_REQUIRED_STATE",
    "TRAINING_STAGES",
    "VISION_SUBTREE_MARKERS",
    "AdmissionVerdict",
    "approvals_dir",
    "as_mapping",
    "benchmark_admission",
    "canonical_digest",
    "load_registry",
    "load_snapshot_document",
    "pinned_manifest_digest",
    "registry_dir",
    "repo_relative",
    "repo_root",
    "resolve_registry_record",
    "target_module_coverage",
    "training_admission",
    "validate_candidate_record",
    "validate_registry",
    "validate_target_modules",
    "validate_upstream_recheck_block",
]
