"""Signed, digest-pinned baseline BAKE-OFF PLAN, run receipts and the
selection decision (CC-29).

The plan is the one document a bake-off run may execute under:

  * every candidate enters through the canonical registry and the ladder
    (:func:`candidate_registry.benchmark_admission`: a valid, signed,
    separation-of-duties ladder at ``license_reviewed``; a rejected
    candidate is excluded);
  * the evaluation matrix is IDENTICAL per candidate — it is stored once,
    digested once, and every (candidate, precision) run binds the same
    matrix digest;
  * the runtime (inference image digest, vLLM / transformers / torch
    versions, GPU profile, Pod-qualification digest) is an operator-supplied
    PIN; a plan without it is ``BLOCKED_REAL_ENV`` and cannot back a live
    run;
  * the plan is content-addressed (``pinnedDigest``) and SIGNED with the
    program keyring; the digest is handed to the executor OUT OF BAND and
    :func:`verify_bakeoff_plan` refuses a plan whose digest was not
    supplied — a re-signed file that rewrites its own pin never verifies
    against itself;
  * the ITEM BANKS are pinned in the plan too (``itemBanks``: kind,
    item-set digest, evaluation-registry id — resolved against
    :class:`aivo_ml.evals.registry.EvaluationRegistry`); a live run refuses
    a bank whose computed digest is not pinned, and the selection refuses a
    track whose receipts do not all carry one identical pinned digest;
  * the SERVING PRECISION is bound, not labelled: :data:`SERVING_PRECISIONS`
    is the closed map from a plan precision to the vLLM dtype/quantization,
    :func:`serving_spec` derives the exact approved argv/env per
    (candidate, precision) and its ``servingArgvDigest`` is stored in the
    plan's run rows; the run script refuses a serving record that differs,
    the receipt carries the served dtype/quantization/argv digest, and the
    selection refuses a receipt whose argv digest is not the plan's;
  * the GPU record is checked against the plan's pinned ``gpuProfile``
    (:data:`GPU_PROFILES`) at run time, in the receipt and at selection;
  * a :class:`BakeoffRunReceipt` binds a run to the plan digest, the
    candidate's snapshot id and weights digest, the runtime image digest,
    the execution record, the item-set digest, the serving argv digest and
    the GPU record — ``EXECUTED`` is refused for committed seed items;
  * a scorecard must NAME the receipt it grades (``executionEvidence``
    carries the receipt id or the execution-record digest);
  * :func:`selection_decision` produces ``HOLD`` with the EXACT missing
    evidence, or a selection that is still PENDING the educational and
    release rungs; it never selects on tokens/second, popularity or a
    single benchmark (``compare_candidates`` ranks by
    ``cost_per_successful_response`` only).

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.candidate_registry import (
    LORA_TARGET_MODULE_ALLOWLIST,
    STAGE_TRACKS,
    AdmissionVerdict,
    as_mapping,
    benchmark_admission,
    canonical_digest,
    validate_candidate_record,
)
from aivo_ml.acquisition.receipts import (
    SigningRequired,
    find_credential_material,
    payload_digest,
    sign_document,
    verify_document_signature,
)
from aivo_ml.acquisition.video_layout import video_layout_for_record
from aivo_ml.evals.aivo_ali import (
    AIVO_ALI_SUITE_VERSION,
    CandidateScorecard,
    all_categories,
    compare_candidates,
    suite_digest,
)
from aivo_ml.evals.fingerprints import content_field_leaks, item_set_digest
from aivo_ml.evals.registry import ITEM_BANK_KINDS, EvaluationRegistry
from aivo_ml.receipts import SigningKeyring

BAKEOFF_PLAN_VERSION = "1.0.0"
BAKEOFF_SUITE_VERSION = "aivo-bakeoff/1.0.0"
PLAN_STATUSES: tuple[str, ...] = ("READY", "BLOCKED_REAL_ENV", "HOLD", "FAIL")
CANDIDATE_PLAN_STATUSES: tuple[str, ...] = (
    "ADMITTED",
    "BLOCKED_REAL_ENV",
    "HOLD",
    "FAIL",
    "EXCLUDED",
)
RUN_OUTCOMES: tuple[str, ...] = ("EXECUTED", "BLOCKED_REAL_ENV", "REFUSED", "CANCELLED")
SELECTION_DECISIONS: tuple[str, ...] = ("HOLD", "SELECTED_FOR_SFT_PENDING_APPROVAL", "REJECTED")

#: The only item-bank kinds an EXECUTED receipt may be backed by (closed
#: vocabulary from the evaluation registry). ``synthetic-seed`` and
#: ``committed-probes`` prove the harness shape and never select.
SELECTABLE_ITEM_BANK_KINDS: tuple[str, ...] = ("public-benchmark", "private-holdout")

#: The ONLY serving precision a bake-off receipt may carry, with the vLLM
#: dtype / quantization it MEANS. The acquired safetensors bytes are served
#: as-is in bfloat16 (an FP8-published checkpoint goes through vLLM's fp8
#: weight path; its receipt records ``servedWeightFormat``). There is no
#: in-flight int8 path for these checkpoints that keeps the signed snapshot
#: bytes (an int8 checkpoint would be DIFFERENT bytes needing its own
#: acquisition and ladder), and nf4 is the QLoRA TRAINING-time weight
#: quantization — a capacity probe, never a serving variant. Both were
#: label-only in an earlier plan; a receipt naming them is refused.
SERVING_PRECISIONS: dict[str, dict[str, str | None]] = {
    "bf16": {"dtype": "bfloat16", "quantization": None},
}

#: Capacity-probe variants (``ml/scripts/capacity_probe.py``): a REAL
#: allocation on the Pod, recorded by the probe itself — no run receipt.
CAPACITY_PROBE_PRECISIONS: dict[str, dict[str, str | None]] = {
    "bf16": {"precision": "bf16", "quantization": None},
    "nf4": {"precision": "bf16", "quantization": "nf4"},
}

#: The GPU profiles a runtime pin may name → what the CAPTURED GPU record
#: must show for a run under that plan.
GPU_PROFILES: dict[str, dict[str, Any]] = {
    "a100-pcie-80gb": {"gpuNameContains": "A100", "minGpuMemoryMiB": 80000},
    "rtx-6000-ada-48gb": {"gpuNameContains": "RTX 6000 Ada", "minGpuMemoryMiB": 48000},
}

#: An item-bank pin in the plan: the bank's kind, the digest of its item
#: set (ids + exact content hashes, never the items) and the evaluation
#: registry record it resolves to.
ITEM_BANK_PIN_FIELDS: tuple[str, ...] = ("kind", "itemSetDigest", "registryId")

#: The approved serving bounds (mirrors ``ml/runtime/vllm_config``
#: defaults; parity with ``VllmRuntimeConfig.to_args()`` is test-pinned).
SERVING_BOUNDS: dict[str, Any] = {
    "maxModelLen": 16384,
    "maxNumBatchedTokens": 8192,
    "maxNumSeqs": 32,
    "maxOutputTokens": 1024,
    "gpuMemoryUtilization": 0.9,
    "host": "127.0.0.1",
    "port": 8000,
}

#: The GPU record an EXECUTED receipt must carry — captured on the Pod
#: (``bakeoff_plan.py capture-gpu-record``), never typed in.
GPU_RECORD_REQUIRED_FIELDS: tuple[str, ...] = (
    "gpuName",
    "gpuCount",
    "gpuMemoryMiB",
    "driverVersion",
    "capturedAtUtc",
    "capturedBy",
)

#: Operator-supplied runtime pins. Every field is required for READY.
RUNTIME_PIN_FIELDS: tuple[str, ...] = (
    "inferenceImageDigest",
    "vllmVersion",
    "transformersVersion",
    "torchVersion",
    "gpuProfile",
    "podQualificationDigest",
)
PROMPT_DIMENSIONS: tuple[str, ...] = (
    "curriculum_grounding_with_retrieval",
    "factuality",
    "grade_adaptation",
    "tutoring_hints",
    "structured_json_tool_use",
    "math_code_verification",
    "multilingual_priority_languages",
    "accommodation_behaviour",
    "safety_privacy",
    "prompt_injection",
    "latency",
    "throughput",
    "memory",
    "cost",
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_VERSION_RE = re.compile(r"^[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}$")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def bakeoff_suite_path() -> Path:
    return Path(__file__).resolve().parents[3] / "evals" / "bakeoff" / "bakeoff-suite-v1.json"


def load_bakeoff_suite(path: Path | None = None) -> dict[str, Any]:
    doc = json.loads((path or bakeoff_suite_path()).read_text(encoding="utf-8"))
    if not isinstance(doc, dict):
        raise ValueError("bakeoff suite definition is not an object")
    return doc


def bakeoff_suite_digest(suite: Mapping[str, Any]) -> str:
    return canonical_digest(dict(suite))


def bakeoff_suite_issues(suite: Mapping[str, Any], manifest: Mapping[str, Any]) -> list[str]:
    """Every problem with the suite definition against the frozen aivo_ali
    manifest: full category coverage, no unknown categories, no content
    keys, the fourteen prompt dimensions present, positive bounds."""
    issues: list[str] = []
    if suite.get("recordKind") != "bakeoff-suite-definition":
        issues.append("suite:recordKind-invalid")
    if suite.get("bakeoffSuiteVersion") != BAKEOFF_SUITE_VERSION:
        issues.append(
            f"suite:version:{suite.get('bakeoffSuiteVersion')!r}!={BAKEOFF_SUITE_VERSION!r}"
        )
    if suite.get("aivoAliSuiteVersion") != manifest.get("suiteVersion"):
        issues.append("suite:aivoAliSuiteVersion-mismatch")
    if suite.get("identicalPerCandidate") is not True:
        issues.append("suite:identicalPerCandidate-must-be-true")
    if suite.get("selectionMetric") != "cost_per_successful_response":
        issues.append("suite:selectionMetric-must-be-cost_per_successful_response")
    for leak in content_field_leaks(dict(suite)):
        issues.append(f"suite:content-key:{leak}")
    dims = suite.get("dimensions")
    if not isinstance(dims, list) or not dims:
        return [*issues, "suite:dimensions-missing"]
    known = set(all_categories(dict(manifest)))
    covered: dict[str, str] = {}
    ids: list[str] = []
    for i, dim in enumerate(dims):
        if not isinstance(dim, Mapping):
            issues.append(f"suite:dimensions[{i}]:not-an-object")
            continue
        dim_id = str(dim.get("dimensionId") or "")
        ids.append(dim_id)
        cats = dim.get("aivoAliCategories")
        if not isinstance(cats, list) or not cats:
            issues.append(f"suite:{dim_id}:aivoAliCategories-missing")
            continue
        for cat in cats:
            if cat not in known:
                issues.append(f"suite:{dim_id}:unknown-category:{cat}")
            elif cat in covered:
                issues.append(f"suite:{dim_id}:category-double-counted:{cat}~{covered[cat]}")
            covered[cat] = dim_id
        if not dim.get("operational"):
            for key in ("itemBudgetPerCategory", "maxOutputTokens", "timeoutSeconds"):
                value = dim.get(key)
                if not isinstance(value, int) or value <= 0:
                    issues.append(f"suite:{dim_id}:{key}-not-positive")
    for required in PROMPT_DIMENSIONS:
        if required not in ids:
            issues.append(f"suite:prompt-dimension-missing:{required}")
    missing = sorted(known - set(covered))
    if missing:
        issues.append(f"suite:categories-uncovered:{','.join(missing)}")
    bounds = suite.get("bounds")
    if not isinstance(bounds, Mapping):
        issues.append("suite:bounds-missing")
    else:
        for key in (
            "maxItemsPerCandidatePrecision",
            "maxWallClockHoursPerCandidatePrecision",
            "maxGpuHoursTotal",
            "maxSpendUsdTotal",
        ):
            value = bounds.get(key)
            if not isinstance(value, int | float) or value <= 0:
                issues.append(f"suite:bounds:{key}-not-positive")
    tm = suite.get("targetModuleCompatibility")
    if not isinstance(tm, Mapping) or tm.get("adaptVisionTower") is not False:
        issues.append("suite:targetModuleCompatibility.adaptVisionTower-must-be-false")
    langs = suite.get("priorityLanguages")
    if not isinstance(langs, list) or len(langs) < 2:
        issues.append("suite:priorityLanguages-missing")
    for key, allowed in (
        ("precisionVariants", SERVING_PRECISIONS),
        ("capacityProbeVariants", CAPACITY_PROBE_PRECISIONS),
    ):
        block = suite.get(key)
        if not isinstance(block, Mapping):
            issues.append(f"suite:{key}-missing")
            continue
        for stage in ("base", "post_trained"):
            variants = block.get(stage)
            if not isinstance(variants, list) or not variants:
                issues.append(f"suite:{key}:{stage}-missing")
                continue
            for variant in variants:
                if variant not in allowed:
                    issues.append(
                        f"suite:{key}:{stage}:unknown-variant:{variant}: only "
                        f"{','.join(allowed)} — a label without a bound runtime path is refused"
                    )
    return issues


def evaluation_matrix(suite: Mapping[str, Any]) -> dict[str, Any]:
    """The identical per-candidate matrix (dimensions + probes + bounds)."""
    return {
        "bakeoffSuiteVersion": suite.get("bakeoffSuiteVersion"),
        "aivoAliSuiteVersion": suite.get("aivoAliSuiteVersion"),
        "dimensions": [dict(d) for d in suite.get("dimensions") or []],
        "operationalProbe": dict(suite.get("operationalProbe") or {}),
        "priorityLanguages": list(suite.get("priorityLanguages") or []),
        "bounds": {
            k: v for k, v in (suite.get("bounds") or {}).items() if not str(k).startswith("$")
        },
        "targetModuleCompatibility": dict(suite.get("targetModuleCompatibility") or {}),
        "stageRules": dict(suite.get("stageRules") or {}),
        "selectionMetric": suite.get("selectionMetric"),
        "prohibitedSelectionBases": list(suite.get("prohibitedSelectionBases") or []),
        "precisionVariants": {
            k: list(v)
            for k, v in (suite.get("precisionVariants") or {}).items()
            if not str(k).startswith("$")
        },
        "capacityProbeVariants": {
            k: list(v)
            for k, v in (suite.get("capacityProbeVariants") or {}).items()
            if not str(k).startswith("$")
        },
        "servingPrecisions": {k: dict(v) for k, v in SERVING_PRECISIONS.items()},
        "servingBounds": dict(SERVING_BOUNDS),
    }


# ── Runtime pins ──────────────────────────────────────────────────────


def runtime_pin_issues(pins: Mapping[str, Any] | None) -> list[str]:
    if pins is None:
        return ["runtime-pins-not-supplied: the operator must pin the qualified runtime"]
    issues: list[str] = []
    for key in RUNTIME_PIN_FIELDS:
        value = pins.get(key)
        if value in (None, ""):
            issues.append(f"runtime-pin-missing:{key}")
            continue
        if key.endswith("Digest") and not _DIGEST_RE.match(str(value)):
            issues.append(f"runtime-pin-invalid:{key}: expected sha256:<64 hex>")
        elif key.endswith("Version") and not _VERSION_RE.match(str(value)):
            issues.append(f"runtime-pin-invalid:{key}")
    if pins.get("gpuProfile") not in (None, "", *GPU_PROFILES):
        issues.append(f"runtime-pin-invalid:gpuProfile:{pins.get('gpuProfile')!r}")
    for hit in find_credential_material(dict(pins)):
        issues.append(f"runtime-pin-credential-material:{hit}")
    return issues


# ── Item-bank pins (resolved against the evaluation registry) ─────────


def item_bank_digest(items: Iterable[Mapping[str, Any]]) -> str:
    """The digest a bank's item set has for the harness — the SAME formula
    ``aivo_ml.evals.harness.execute_items`` records as ``itemSetDigest``
    (ids + exact content hashes; never an item)."""
    return item_set_digest((str(i.get("itemId", "?")), str(i.get("prompt", ""))) for i in items)


def item_bank_pin_issues(pins: Any, registry: EvaluationRegistry | None = None) -> list[str]:
    """Every problem with the plan's item-bank pins; empty = pinned.

    A pin names a SELECTABLE kind, a sha256 item-set digest and the
    evaluation-registry record it resolves to: a ``private-holdout`` pin
    must name a holdout spec at ``PASS`` (or a registered suite record of
    that kind with the same digest); a ``public-benchmark`` pin must name
    an ADMITTED benchmark. A digest that is a registered seed / committed
    probe set is refused — a relabelled seed bank never backs a run.
    """
    if pins is None:
        return [
            "item-banks-not-pinned: the operator must pin the item bank(s) — kind, "
            "itemSetDigest, registryId — resolved from the evaluation registry"
        ]
    if not isinstance(pins, list) or not pins:
        return ["item-banks-invalid: expected a non-empty list of pins"]
    reg = registry if registry is not None else EvaluationRegistry.load()
    issues: list[str] = [f"evaluation-registry:{p}" for p in reg.issues]
    seed_digests = {
        str(r.get("itemSetDigest")): v
        for v, r in reg.suites.items()
        if r.get("itemBankKind") in ("synthetic-seed", "committed-probes")
    }
    seen: set[str] = set()
    for i, pin in enumerate(pins):
        if not isinstance(pin, Mapping):
            issues.append(f"item-bank-pin[{i}]:not-an-object")
            continue
        for key in ITEM_BANK_PIN_FIELDS:
            if pin.get(key) in (None, ""):
                issues.append(f"item-bank-pin[{i}]:missing:{key}")
        kind = pin.get("kind")
        digest = str(pin.get("itemSetDigest") or "")
        registry_id = str(pin.get("registryId") or "")
        if kind not in SELECTABLE_ITEM_BANK_KINDS:
            issues.append(f"item-bank-pin[{i}]:kind-not-selectable:{kind}")
        if not _DIGEST_RE.match(digest):
            issues.append(f"item-bank-pin[{i}]:itemSetDigest-invalid")
        elif digest in seed_digests:
            issues.append(
                f"item-bank-pin[{i}]:digest-is-a-registered-seed-set:{seed_digests[digest]}: "
                "committed seed items never back a live run"
            )
        if digest in seen:
            issues.append(f"item-bank-pin[{i}]:duplicate-digest")
        seen.add(digest)
        if kind == "private-holdout":
            spec = reg.holdout_specs.get(registry_id)
            suite_record = reg.suites.get(registry_id)
            if spec is not None:
                if spec.get("status") != "PASS":
                    issues.append(
                        f"item-bank-pin[{i}]:holdout-spec-not-pass:{registry_id}:{spec.get('status')}"
                    )
            elif suite_record is not None:
                if (
                    suite_record.get("itemBankKind") != kind
                    or suite_record.get("itemSetDigest") != digest
                ):
                    issues.append(
                        f"item-bank-pin[{i}]:registered-suite-does-not-match:{registry_id}"
                    )
            else:
                issues.append(f"item-bank-pin[{i}]:registryId-not-registered:{registry_id}")
        elif kind == "public-benchmark":
            entry = reg.benchmarks.get(registry_id)
            if entry is None:
                issues.append(f"item-bank-pin[{i}]:registryId-not-registered:{registry_id}")
            elif entry.get("admissionState") != "admitted":
                issues.append(
                    f"item-bank-pin[{i}]:benchmark-not-admitted:{registry_id}:"
                    f"{entry.get('admissionState')}"
                )
        for hit in find_credential_material(dict(pin)):
            issues.append(f"item-bank-pin[{i}]:credential-material:{hit}")
    return issues


def item_bank_pin_shape_issues(pins: Any) -> list[str]:
    """The registry-free half of :func:`item_bank_pin_issues` — what a
    verifier without the evaluation registry can still check."""
    if not isinstance(pins, list):
        return ["item-banks-invalid: expected a list"]
    issues: list[str] = []
    for i, pin in enumerate(pins):
        if not isinstance(pin, Mapping):
            issues.append(f"item-bank-pin[{i}]:not-an-object")
            continue
        if pin.get("kind") not in SELECTABLE_ITEM_BANK_KINDS:
            issues.append(f"item-bank-pin[{i}]:kind-not-selectable:{pin.get('kind')}")
        if not _DIGEST_RE.match(str(pin.get("itemSetDigest") or "")):
            issues.append(f"item-bank-pin[{i}]:itemSetDigest-invalid")
        if not str(pin.get("registryId") or "").strip():
            issues.append(f"item-bank-pin[{i}]:missing:registryId")
    return issues


def pinned_item_bank_digests(plan: Mapping[str, Any]) -> dict[str, str]:
    """``itemSetDigest → kind`` for every pin in a plan."""
    return {
        str(p.get("itemSetDigest")): str(p.get("kind"))
        for p in plan.get("itemBanks") or []
        if isinstance(p, Mapping)
    }


# ── Candidate entries ─────────────────────────────────────────────────


def _serving_notes(record: Mapping[str, Any]) -> list[str]:
    recheck = as_mapping(record.get("upstreamRecheck"))
    tokenizer = as_mapping(recheck.get("tokenizer"))
    config = as_mapping(recheck.get("config"))
    notes: list[str] = []
    location = tokenizer.get("chatTemplateLocation")
    if location == "chat_template.jinja":
        if tokenizer.get("mistralNativeTokenizerPresent"):
            notes.append(
                "chat template lives only in chat_template.jinja, which the runtime file set "
                "refuses: serve with vLLM `--tokenizer-mode mistral` over the acquired tekken.json; "
                "the HF apply_chat_template path is unavailable in the snapshot"
            )
        else:
            notes.append(
                "chat template only in chat_template.jinja and no mistral tokenizer: BLOCKED"
            )
    quant = as_mapping(config.get("quantizationConfig"))
    if quant:
        notes.append(
            f"upstream weights are {quant.get('quantMethod')} ({quant.get('activationScheme')} activations): "
            "the 'bf16' variant is a DEQUANTIZED form; A100 (sm80) has no native FP8 kernels, "
            "record the kernel path actually used"
        )
    if config.get("visionConfigPresent"):
        notes.append(
            "vision-language checkpoint: vLLM `--limit-mm-per-prompt.image=4`; vision tower frozen for adaptation"
        )
    return notes


def candidate_plan_entry(
    record: Mapping[str, Any],
    snapshot: Mapping[str, Any] | None,
    suite: Mapping[str, Any],
    keyring: SigningKeyring | None,
    excluded_reviewers: Iterable[str] = (),
) -> dict[str, Any]:
    slug = str(record.get("candidateSlug") or "")
    stage = str(record.get("trainingStage") or "")
    family = str(record.get("architectureFamily") or "")
    admission: AdmissionVerdict = benchmark_admission(record, snapshot, keyring, excluded_reviewers)
    recheck = as_mapping(record.get("upstreamRecheck"))
    config = as_mapping(recheck.get("config"))
    index = as_mapping(recheck.get("safetensorsIndex"))
    coverage = as_mapping(index.get("targetModuleCoverage")) or None
    quant = as_mapping(config.get("quantizationConfig")) or None
    variants = list((suite.get("precisionVariants") or {}).get(stage) or [])
    probes = list((suite.get("capacityProbeVariants") or {}).get(stage) or [])
    if record.get("approvalState") == "rejected" or any(
        i.startswith("candidate-rejected") for i in admission.issues
    ):
        status = "EXCLUDED"
    elif admission.admitted:
        status = "ADMITTED"
    else:
        status = admission.status if admission.status in CANDIDATE_PLAN_STATUSES else "HOLD"
    return {
        "candidateSlug": slug,
        "modelRef": record.get("modelRef"),
        "revision": record.get("revision"),
        "trainingStage": stage,
        "evaluationTrack": STAGE_TRACKS.get(stage),
        "architectureFamily": family,
        "pairedCandidate": record.get("pairedCandidate"),
        "snapshotId": snapshot.get("snapshotId") if snapshot else None,
        "weightsDigest": snapshot.get("weightsDigest") if snapshot else None,
        "fileManifestDigest": snapshot.get("fileManifestDigest") if snapshot else None,
        "pinnedManifestDigest": recheck.get("pinnedManifestDigest"),
        "status": status,
        "admission": admission.to_dict(),
        "precisionVariants": variants,
        "capacityProbeVariants": probes,
        "contextLength": config.get("maxPositionEmbeddings"),
        "requiredTransformersVersion": config.get("transformersVersionDeclared"),
        "visionTowerPresent": config.get("visionConfigPresent"),
        "upstreamWeightFormat": (
            f"{quant.get('quantMethod')}:{quant.get('activationScheme')}"
            if quant
            else config.get("dtype")
        ),
        "targetModuleCompatibility": {
            "modelType": family,
            "allowlistedModules": list(LORA_TARGET_MODULE_ALLOWLIST.get(family, ())),
            "adaptVisionTower": False,
            "coverageFromIndex": coverage,
            "verdict": coverage.get("verdict") if coverage else "unknown-until-index-read",
        },
        "servingNotes": _serving_notes(record),
    }


# ── GPU record (captured on the Pod; validated, never typed in) ───────


def gpu_record_issues(record: Any) -> list[str]:
    """Every problem with a GPU record at once; empty = usable."""
    if not isinstance(record, Mapping) or not record:
        return ["gpu-record-missing-or-empty"]
    issues: list[str] = []
    for key in GPU_RECORD_REQUIRED_FIELDS:
        if key not in record or record.get(key) in (None, ""):
            issues.append(f"gpu-record-missing:{key}")
    count = record.get("gpuCount")
    if not isinstance(count, int) or isinstance(count, bool) or count < 1:
        issues.append("gpu-record-invalid:gpuCount")
    memory = record.get("gpuMemoryMiB")
    if not isinstance(memory, int) or isinstance(memory, bool) or memory < 1:
        issues.append("gpu-record-invalid:gpuMemoryMiB")
    if not _RFC3339_RE.match(str(record.get("capturedAtUtc") or "")):
        issues.append("gpu-record-invalid:capturedAtUtc")
    for hit in find_credential_material(dict(record)):
        issues.append(f"gpu-record-credential-material:{hit}")
    return issues


def gpu_record_profile_issues(record: Any, gpu_profile: Any) -> list[str]:
    """Does a CAPTURED GPU record match the plan's pinned ``gpuProfile``?
    A run on any other GPU under an A100 plan is refused."""
    profile = GPU_PROFILES.get(str(gpu_profile or ""))
    if profile is None:
        return [
            f"gpu-profile-unknown:{gpu_profile!r}: the plan must pin one of {','.join(GPU_PROFILES)}"
        ]
    if not isinstance(record, Mapping):
        return ["gpu-record-missing-or-empty"]
    issues: list[str] = []
    name = str(record.get("gpuName") or "")
    if profile["gpuNameContains"].lower() not in name.lower():
        issues.append(
            f"gpu-record-not-plan-profile:{gpu_profile}:gpuName={name!r} does not name "
            f"{profile['gpuNameContains']!r}"
        )
    memory = record.get("gpuMemoryMiB")
    if (
        not isinstance(memory, int)
        or isinstance(memory, bool)
        or memory < profile["minGpuMemoryMiB"]
    ):
        issues.append(
            f"gpu-record-not-plan-profile:{gpu_profile}:gpuMemoryMiB={memory!r}<"
            f"{profile['minGpuMemoryMiB']}"
        )
    return issues


NVIDIA_SMI_QUERY: tuple[str, ...] = (
    "nvidia-smi",
    "--query-gpu=name,memory.total,driver_version",
    "--format=csv,noheader,nounits",
)


def gpu_record_from_nvidia_smi(csv_text: str, captured_at: str) -> dict[str, Any]:
    """Parse ``nvidia-smi --query-gpu=name,memory.total,driver_version
    --format=csv,noheader,nounits`` output into the record the receipt
    binds. Raises ``ValueError`` on anything but one or more well-formed
    rows of ONE GPU model (a mixed Pod is not a bake-off host)."""
    rows: list[tuple[str, int, str]] = []
    for line in csv_text.splitlines():
        if not line.strip():
            continue
        parts = [part.strip() for part in line.split(",")]
        if len(parts) != 3 or not parts[0] or not parts[2]:
            raise ValueError(f"nvidia-smi row not name,memory.total,driver_version: {line!r}")
        try:
            memory = int(float(parts[1]))
        except ValueError as exc:
            raise ValueError(f"nvidia-smi memory.total not numeric: {parts[1]!r}") from exc
        rows.append((parts[0], memory, parts[2]))
    if not rows:
        raise ValueError("nvidia-smi reported no GPU")
    names = {r[0] for r in rows}
    drivers = {r[2] for r in rows}
    if len(names) != 1 or len(drivers) != 1:
        raise ValueError(f"mixed GPU models/drivers on one host: {sorted(names)} {sorted(drivers)}")
    record = {
        "gpuName": rows[0][0],
        "gpuCount": len(rows),
        "gpuMemoryMiB": min(r[1] for r in rows),
        "driverVersion": rows[0][2],
        "capturedAtUtc": captured_at,
        "capturedBy": " ".join(NVIDIA_SMI_QUERY),
    }
    issues = gpu_record_issues(record)
    if issues:
        raise ValueError("; ".join(issues))
    return record


# ── Serving spec: the precision BOUND to an argv, not a label ─────────


def serving_spec(
    entry: Mapping[str, Any], precision: str, weights_digest: str | None = None
) -> dict[str, Any]:
    """The exact approved vLLM argv/env for one (candidate, precision) —
    mirrors ``ml/runtime/vllm_config.VllmRuntimeConfig.to_args()/to_env()``
    (parity test-pinned) — and its content digest. The run script refuses a
    serving record that differs; the receipt and the selection bind it.
    Raises ``ValueError`` for a precision outside :data:`SERVING_PRECISIONS`.
    """
    spec = SERVING_PRECISIONS.get(str(precision))
    if spec is None:
        raise ValueError(
            f"precision-not-servable:{precision}: only {','.join(SERVING_PRECISIONS)} "
            "has a bound runtime path"
        )
    slug = str(entry.get("candidateSlug") or "")
    snapshot_dir = f"/models/{slug}/{entry.get('revision')}"
    digest = weights_digest or entry.get("weightsDigest") or "<weights-digest>"
    argv = [
        "--model", snapshot_dir,
        "--served-model-name", slug,
        "--download-dir", snapshot_dir,
        "--load-format", "safetensors",
        "--dtype", str(spec["dtype"]),
        "--generation-config", "vllm",
        "--max-model-len", str(SERVING_BOUNDS["maxModelLen"]),
        "--max-num-batched-tokens", str(SERVING_BOUNDS["maxNumBatchedTokens"]),
        "--max-num-seqs", str(SERVING_BOUNDS["maxNumSeqs"]),
        "--gpu-memory-utilization", str(SERVING_BOUNDS["gpuMemoryUtilization"]),
        "--host", str(SERVING_BOUNDS["host"]),
        "--port", str(SERVING_BOUNDS["port"]),
        "--no-enable-log-requests",
        "--disable-fastapi-docs",
    ]  # fmt: skip
    if entry.get("visionTowerPresent"):
        argv += ["--limit-mm-per-prompt.image=4"]
    if spec["quantization"]:
        argv += ["--quantization", str(spec["quantization"])]
    if any("tokenizer-mode mistral" in str(n) for n in entry.get("servingNotes") or []):
        argv += ["--tokenizer-mode", "mistral"]
    env = {
        "VLLM_ALLOW_RUNTIME_LORA_UPDATING": "0",
        "VLLM_NO_USAGE_STATS": "1",
        "VLLM_DO_NOT_TRACK": "1",
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
        "AIVO_RUNTIME_EGRESS_DISABLED": "1",
        "AIVO_SERVED_MODEL_DIGEST": str(digest),
        "AIVO_MAX_OUTPUT_TOKENS": str(SERVING_BOUNDS["maxOutputTokens"]),
    }
    return {
        "candidateSlug": slug,
        "precision": str(precision),
        "dtype": spec["dtype"],
        "quantization": spec["quantization"],
        "servedWeightFormat": entry.get("upstreamWeightFormat"),
        "snapshotDir": snapshot_dir,
        "servedModelName": slug,
        "maxModelLen": SERVING_BOUNDS["maxModelLen"],
        "argv": argv,
        "env": env,
        "servingArgvDigest": canonical_digest({"argv": argv, "env": env}),
    }


def serving_record_issues(record: Any, expected: Mapping[str, Any], plan_digest: str) -> list[str]:
    """Does a serving record (``bakeoff_plan.py serving-record``) describe
    EXACTLY the plan's approved serve for this run?"""
    if not isinstance(record, Mapping):
        return ["serving-record-not-an-object"]
    issues: list[str] = []
    if record.get("recordKind") != "bakeoff-serving-record":
        issues.append("serving-record-kind-invalid")
    if record.get("planDigest") != plan_digest:
        issues.append("serving-record-for-other-plan")
    for key in ("candidateSlug", "precision"):
        if record.get(key) != expected.get(key):
            issues.append(f"serving-record-for-other-run:{key}={record.get(key)!r}")
    if list(record.get("argv") or []) != list(expected["argv"]) or dict(
        record.get("env") or {}
    ) != dict(expected["env"]):
        issues.append(
            "serving-record-not-plan-argv: the served argv/env is not the plan's approved "
            "serve for this candidate and precision"
        )
    if record.get("servingArgvDigest") != expected["servingArgvDigest"]:
        issues.append("serving-record-argv-digest-mismatch")
    for key in ("dtype", "quantization"):
        if record.get(key) != expected.get(key):
            issues.append(f"serving-record-{key}-mismatch:{record.get(key)!r}")
    return issues


# ── Operator steps (exact commands; every one BLOCKED_REAL_ENV here) ──


def operator_steps(candidates: list[Mapping[str, Any]]) -> list[dict[str, Any]]:
    steps: list[dict[str, Any]] = [
        {
            "step": 1,
            "purpose": "Qualify the RunPod A100 Pod (CC-02) and record the qualification digest",
            "command": (
                "bash infra/runpod/scripts/run_pod_qualification.sh --out docs/aivo-model-program/evidence/cc-02 "
                "--base-sha <base-sha> --snapshot-config /models/<slug>/<revision> "
                "--checkpoint-dir /workspace/checkpoints "
                "--image-ref ghcr.io/artpromedia/aivo-ali-training@sha256:<digest>"
            ),
            "requires": ["AIVO_RUNPOD_API_KEY (operator host)", "A100 PCIe 80GB Secure Cloud Pod"],
            "status": "BLOCKED_REAL_ENV",
        },
        {
            "step": 2,
            "purpose": "Pin the runtime (image digest, vLLM/transformers/torch versions) into runtime-pins.json",
            "command": (
                "python3 infra/runpod/scripts/resolve_image_digest.py --ref ghcr.io/artpromedia/aivo-ali-inference@sha256:<digest> "
                '--out <evidence>/image-supply-chain.json && python3 -c "import vllm, transformers, torch; print(vllm.__version__, transformers.__version__, torch.__version__)"'
            ),
            "requires": ["registry credential", "built inference image"],
            "status": "BLOCKED_REAL_ENV",
        },
        {
            "step": 3,
            "purpose": (
                "Pin the item bank(s) into item-banks.json (kind, itemSetDigest, registryId from the "
                "evaluation registry: a PASS private-holdout spec or an ADMITTED public benchmark) and "
                "build + sign the plan; hand the pinned digest out of band"
            ),
            "command": (
                "python3 ml/scripts/bakeoff_plan.py build --out <plan.json> --runtime-pins <runtime-pins.json> "
                "--item-banks <item-banks.json> && "
                "python3 ml/scripts/bakeoff_plan.py sign --plan <plan.json> --signer <issuer-id>"
            ),
            "requires": [
                "AIVO_TRAINING_RECEIPT_KEY_V<N> (program key)",
                "a PASS private holdout set",
            ],
            "status": "BLOCKED_REAL_ENV",
        },
        {
            "step": 4,
            "purpose": "Capture the GPU record on the Pod (nvidia-smi; refused without a GPU) — every EXECUTED receipt binds it and it must match the plan's gpuProfile",
            "command": "python3 ml/scripts/bakeoff_plan.py capture-gpu-record --out <evidence>/gpu-record.json",
            "requires": ["nvidia-smi on the qualified Pod"],
            "status": "BLOCKED_REAL_ENV",
        },
    ]
    n = 5
    for c in candidates:
        slug = c.get("candidateSlug")
        rev = c.get("revision")
        steps.append(
            {
                "step": n,
                "candidateSlug": slug,
                "purpose": "Restore the immutable snapshot from the authoritative store and re-verify offline",
                "command": (
                    f"python3 ml/scripts/acquire_base_model.py verify --cache-dir /models/{slug}/{rev} && "
                    f"python3 ml/scripts/acquire_base_model.py verify-offline --cache-dir /models/{slug}/{rev} --load-weights --full"
                ),
                "requires": [
                    "AIVO_MODEL_ARTIFACTS object-store read credential",
                    "transformers+torch on the Pod",
                ],
                "status": "BLOCKED_REAL_ENV",
            }
        )
        n += 1
        for probe in c.get("capacityProbeVariants") or []:
            spec = CAPACITY_PROBE_PRECISIONS[probe]
            quant = f" --quantization {spec['quantization']}" if spec["quantization"] else ""
            vision = " --vision" if c.get("visionTowerPresent") else ""
            steps.append(
                {
                    "step": n,
                    "candidateSlug": slug,
                    "capacityProbe": probe,
                    "purpose": (
                        "Capacity probe with a REAL allocation (VERIFIED_FIT only); nf4 is the QLoRA "
                        "training-time weight quantization — a probe, never a serving variant"
                    ),
                    "command": (
                        f"python3 ml/scripts/capacity_probe.py --snapshot-config /models/{slug}/{rev} "
                        f"--precision {spec['precision']}{quant} --context-length 16384 "
                        f"--sequence-length 2048 --batch-size 1 --grad-accum 8{vision} --adapter-params 40000000"
                    ),
                    "status": "BLOCKED_REAL_ENV",
                }
            )
            n += 1
        for precision in c.get("precisionVariants") or []:
            serve = serving_spec(c, precision)
            record_path = f"<evidence>/serving-record-{slug}-{precision}.json"
            steps.append(
                {
                    "step": n,
                    "candidateSlug": slug,
                    "precision": precision,
                    "purpose": (
                        "Write the serving record for this (candidate, precision) from the signed plan "
                        "(the exact approved vLLM argv/env and its digest); the run step refuses any "
                        "other serve"
                    ),
                    "command": (
                        f"python3 ml/scripts/bakeoff_plan.py serving-record --plan <plan.json> "
                        f"--expected-digest <pinned-digest> --candidate {slug} --precision {precision} "
                        f"--out {record_path}"
                    ),
                    "servingArgvDigest": serve["servingArgvDigest"],
                    "status": "BLOCKED_REAL_ENV",
                }
            )
            n += 1
            env_prefix = " ".join(f"{k}={v}" for k, v in serve["env"].items())
            steps.append(
                {
                    "step": n,
                    "candidateSlug": slug,
                    "precision": precision,
                    "purpose": (
                        "Serve on loopback with EXACTLY the recorded argv/env "
                        "(ml/runtime/vllm_config.VllmRuntimeConfig.to_args/to_env) and execute the "
                        "pinned item set; the signed run receipt binds the plan digest, the snapshot "
                        "bytes, the runtime image, the item-set digest, the serving argv digest and "
                        "the GPU record"
                    ),
                    "command": (
                        f"{env_prefix} vllm serve {' '.join(serve['argv'])} & "
                        f"python3 ml/scripts/run_bakeoff_items.py --plan <plan.json> --expected-plan-digest <pinned-digest> "
                        f"--candidate {slug} --served-model-name {slug} --precision {precision} "
                        f"--endpoint http://127.0.0.1:8000 "
                        f"--items <private-holdout-bank.json> --item-bank-kind private-holdout "
                        f"--serving-record {record_path} "
                        f"--gpu-record <evidence>/gpu-record.json "
                        f"--out <evidence>/execution-{slug}-{precision}.json "
                        f"--receipt-out <evidence>/run-receipt-{slug}-{precision}.json"
                    ),
                    "servingArgvDigest": serve["servingArgvDigest"],
                    "status": "BLOCKED_REAL_ENV",
                }
            )
            n += 1
    steps.append(
        {
            "step": n,
            "purpose": "Grade (educational reviewer, human) → scorecards naming their receipt (executionEvidence = receiptId); decide",
            "command": (
                "python3 ml/scripts/bakeoff_plan.py select --plan <plan.json> --expected-digest <pinned-digest> "
                "--scorecards <dir> --receipts <dir> --out <evidence>/selection-decision.json"
            ),
            "status": "BLOCKED_REAL_ENV",
        }
    )
    steps.append(
        {
            "step": n + 1,
            "purpose": "Educational rung (03-educational.json) and release rung (04-release.json) by two FURTHER distinct reviewers; only then may APPROVED_BASE_MODELS change",
            "command": (
                "python3 ml/scripts/sign_approval.py --record ml/approvals/<slug>/03-educational.json --snapshot ml/approvals/<slug>/00-snapshot.json && "
                "python3 ml/scripts/acquire_base_model.py approve --snapshot ml/approvals/<slug>/00-snapshot.json "
                "--record ml/approvals/<slug>/03-educational.json --out ml/approvals/<slug>/00-snapshot.json"
            ),
            "status": "BLOCKED_REAL_ENV",
        }
    )
    return steps


# ── Plan build / digest / sign / verify ───────────────────────────────


def build_bakeoff_plan(
    records: Mapping[str, Mapping[str, Any]],
    snapshots: Mapping[str, Mapping[str, Any] | None],
    suite: Mapping[str, Any],
    manifest: Mapping[str, Any],
    runtime_pins: Mapping[str, Any] | None,
    issued_by: str,
    now: Callable[[], str] = _now,
    keyring: SigningKeyring | None = None,
    excluded_reviewers: Iterable[str] = (),
    plan_id: str | None = None,
    item_bank_pins: Iterable[Mapping[str, Any]] | None = None,
    evaluation_registry: EvaluationRegistry | None = None,
) -> dict[str, Any]:
    """The plan document (unsigned; ``pinnedDigest`` filled).

    ``item_bank_pins`` are the operator-supplied bank pins resolved against
    ``evaluation_registry`` (the committed one by default); without valid
    pins the plan is ``BLOCKED_REAL_ENV`` exactly like a plan without
    runtime pins — a live run cannot execute under it.
    """
    issues = bakeoff_suite_issues(suite, manifest)
    entries: list[dict[str, Any]] = []
    for slug in sorted(records):
        record = records[slug]
        rec_issues = validate_candidate_record(record, f"{slug}.json")
        if rec_issues:
            issues.extend(f"registry:{slug}:{p}" for p in rec_issues)
        if video_layout_for_record(record) is not None:
            # Video artifacts have their own evaluation and review. The text
            # bake-off has no valid execution or selection track for them.
            continue
        entries.append(
            candidate_plan_entry(record, snapshots.get(slug), suite, keyring, excluded_reviewers)
        )
    matrix = evaluation_matrix(suite)
    matrix_digest = canonical_digest(matrix)
    runs: list[dict[str, Any]] = []
    probes: list[dict[str, Any]] = []
    for e in entries:
        if e["status"] == "EXCLUDED":
            continue
        for p in e["precisionVariants"]:
            serve = serving_spec(e, p)
            runs.append(
                {
                    "candidateSlug": e["candidateSlug"],
                    "precision": p,
                    "evaluationTrack": e["evaluationTrack"],
                    "matrixDigest": matrix_digest,
                    "dtype": serve["dtype"],
                    "quantization": serve["quantization"],
                    "servedWeightFormat": serve["servedWeightFormat"],
                    "servingArgvDigest": serve["servingArgvDigest"],
                }
            )
        for probe in e["capacityProbeVariants"]:
            probes.append(
                {
                    "candidateSlug": e["candidateSlug"],
                    "capacityProbe": probe,
                    "precision": CAPACITY_PROBE_PRECISIONS[probe]["precision"],
                    "quantization": CAPACITY_PROBE_PRECISIONS[probe]["quantization"],
                    "receiptRequired": False,
                }
            )
    pins_list = [dict(p) for p in item_bank_pins] if item_bank_pins is not None else None
    bank_issues = item_bank_pin_issues(pins_list, evaluation_registry)
    pin_issues = runtime_pin_issues(runtime_pins)
    admitted_base = [
        e for e in entries if e["status"] == "ADMITTED" and e["evaluationTrack"] == "base_bakeoff"
    ]
    blocked = [e for e in entries if e["status"] == "BLOCKED_REAL_ENV"]
    held = [e for e in entries if e["status"] in ("HOLD", "FAIL")]
    reasons: list[str] = list(issues)
    if pin_issues:
        reasons.extend(pin_issues)
    if bank_issues:
        reasons.extend(bank_issues)
    for e in blocked:
        reasons.append(f"candidate-blocked-real-env:{e['candidateSlug']}")
    for e in held:
        reasons.append(f"candidate-{e['status'].lower()}:{e['candidateSlug']}")
    if len(admitted_base) < 2:
        reasons.append(
            f"fewer-than-two-admitted-base-candidates:{len(admitted_base)}: a bake-off needs a comparator"
        )
    if issues or any(e["status"] == "FAIL" for e in entries):
        status = "FAIL"
    elif pin_issues or bank_issues or blocked:
        status = "BLOCKED_REAL_ENV"
    elif held or len(admitted_base) < 2:
        status = "HOLD"
    else:
        status = "READY"
    issued_at = now()
    pid = plan_id or (
        "bakeoff-"
        + hashlib.sha256(
            f"{issued_at}\n{matrix_digest}\n{','.join(sorted(records))}".encode()
        ).hexdigest()[:16]
    )
    plan: dict[str, Any] = {
        "planVersion": BAKEOFF_PLAN_VERSION,
        "planId": pid,
        "issuedAtUtc": issued_at,
        "issuedBy": issued_by,
        "bakeoffSuiteVersion": suite.get("bakeoffSuiteVersion"),
        "bakeoffSuiteDigest": bakeoff_suite_digest(suite),
        "aivoAliSuiteVersion": manifest.get("suiteVersion"),
        "aivoAliSuiteDigest": suite_digest(dict(manifest)),
        "evaluationMatrix": matrix,
        "evaluationMatrixDigest": matrix_digest,
        "candidates": entries,
        "candidatePrecisionRuns": runs,
        "capacityProbeRuns": probes,
        "itemBanks": [{k: p.get(k) for k in ITEM_BANK_PIN_FIELDS} for p in (pins_list or [])],
        "itemBankPinIssues": bank_issues,
        "excludedCandidates": [
            {"candidateSlug": e["candidateSlug"], "reasons": e["admission"]["issues"]}
            for e in entries
            if e["status"] == "EXCLUDED"
        ],
        "runtime": {k: (runtime_pins or {}).get(k) for k in RUNTIME_PIN_FIELDS},
        "runtimePinIssues": pin_issues,
        "operatorSteps": operator_steps([e for e in entries if e["status"] != "EXCLUDED"]),
        "status": status,
        "statusReasons": reasons,
        "selectionRule": (
            "compare_candidates ranks SELECTED_FOR_SFT scorecards by cost_per_successful_response "
            "within one track; tokens/second, popularity, leaderboard scores and single benchmarks "
            "never select"
        ),
        "signature": None,
    }
    plan["pinnedDigest"] = bakeoff_plan_digest(plan)
    return plan


def bakeoff_plan_payload(doc: Mapping[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in doc.items() if k not in ("signature", "pinnedDigest")}


def bakeoff_plan_digest(doc: Mapping[str, Any]) -> str:
    return payload_digest(bakeoff_plan_payload(doc))


def sign_bakeoff_plan(
    doc: Mapping[str, Any],
    signer: str,
    keyring: SigningKeyring | None = None,
    signed_at: str | None = None,
) -> dict[str, Any]:
    """Attach the program signature; refuses to re-sign (edits hide)."""
    if doc.get("signature") is not None:
        raise ValueError("plan is already signed — refusing to re-sign")
    signed = dict(doc)
    signed["signature"] = sign_document(bakeoff_plan_payload(doc), signer, keyring, signed_at)
    signed["pinnedDigest"] = bakeoff_plan_digest(doc)
    return signed


def verify_bakeoff_plan(
    doc: Any,
    expected_digest: str | None,
    keyring: SigningKeyring | None = None,
    suite: Mapping[str, Any] | None = None,
) -> list[str]:
    """Structure + handed-out digest + signature. Empty = executable plan."""
    if not isinstance(doc, Mapping):
        return ["plan:not-an-object"]
    issues: list[str] = []
    if doc.get("planVersion") != BAKEOFF_PLAN_VERSION:
        issues.append(f"plan:version:{doc.get('planVersion')!r}")
    for key in ("planId", "issuedBy", "bakeoffSuiteVersion", "aivoAliSuiteVersion"):
        if not str(doc.get(key) or "").strip():
            issues.append(f"plan:missing:{key}")
    if not _RFC3339_RE.match(str(doc.get("issuedAtUtc") or "")):
        issues.append("plan:issuedAtUtc-not-rfc3339")
    for key in (
        "bakeoffSuiteDigest",
        "aivoAliSuiteDigest",
        "evaluationMatrixDigest",
        "pinnedDigest",
    ):
        if not _DIGEST_RE.match(str(doc.get(key) or "")):
            issues.append(f"plan:missing-or-invalid:{key}")
    if doc.get("status") not in PLAN_STATUSES:
        issues.append(f"plan:status-unknown:{doc.get('status')!r}")
    candidates = doc.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        issues.append("plan:candidates-missing")
        candidates = []
    matrix = doc.get("evaluationMatrix")
    if not isinstance(matrix, Mapping):
        issues.append("plan:evaluationMatrix-missing")
    elif canonical_digest(dict(matrix)) != doc.get("evaluationMatrixDigest"):
        issues.append("plan:evaluationMatrixDigest-mismatch")
    runs = doc.get("candidatePrecisionRuns")
    by_slug = {c.get("candidateSlug"): c for c in candidates if isinstance(c, Mapping)}
    if isinstance(runs, list):
        digests = {r.get("matrixDigest") for r in runs if isinstance(r, Mapping)}
        if len(digests) > 1 or (digests and digests != {doc.get("evaluationMatrixDigest")}):
            issues.append("plan:candidate-runs-not-identical-matrix")
        for r in runs:
            if not isinstance(r, Mapping):
                issues.append("plan:run-not-an-object")
                continue
            slug = r.get("candidateSlug")
            precision = str(r.get("precision"))
            entry = by_slug.get(slug)
            if precision not in SERVING_PRECISIONS or entry is None:
                issues.append(f"plan:run-precision-not-servable:{slug}:{precision}")
                continue
            expected = serving_spec(entry, precision)
            if (
                r.get("servingArgvDigest") != expected["servingArgvDigest"]
                or r.get("dtype") != expected["dtype"]
                or r.get("quantization") != expected["quantization"]
            ):
                issues.append(f"plan:run-serving-argv-mismatch:{slug}:{precision}")
    issues.extend(f"plan:{p}" for p in item_bank_pin_shape_issues(doc.get("itemBanks")))
    for c in candidates:
        if not isinstance(c, Mapping):
            issues.append("plan:candidate-not-an-object")
            continue
        if c.get("status") not in CANDIDATE_PLAN_STATUSES:
            issues.append(f"plan:{c.get('candidateSlug')}:status-unknown")
        if c.get("status") == "ADMITTED" and not _DIGEST_RE.match(
            str(c.get("weightsDigest") or "")
        ):
            issues.append(f"plan:{c.get('candidateSlug')}:admitted-without-weights-digest")
        tm = c.get("targetModuleCompatibility")
        if not isinstance(tm, Mapping) or tm.get("adaptVisionTower") is not False:
            issues.append(f"plan:{c.get('candidateSlug')}:vision-tower-not-frozen")
    if doc.get("status") == "READY":
        issues.extend(f"plan:ready-but-{p}" for p in runtime_pin_issues(doc.get("runtime")))
        if not doc.get("itemBanks") or doc.get("itemBankPinIssues"):
            issues.append("plan:ready-but-item-banks-not-pinned")
    if suite is not None and bakeoff_suite_digest(suite) != doc.get("bakeoffSuiteDigest"):
        issues.append("plan:suite-definition-drift: the committed suite differs from the plan's")
    for hit in find_credential_material(dict(doc)):
        issues.append(f"plan:credential-material:{hit}")
    computed = bakeoff_plan_digest(doc)
    if doc.get("pinnedDigest") != computed:
        issues.append("plan:pinnedDigest-does-not-match-content")
    if not expected_digest:
        issues.append("plan-digest-not-pinned: the expected digest must be handed out of band")
    elif expected_digest != computed:
        issues.append("plan-digest-mismatch: the handed-out digest does not match this plan")
    signature = doc.get("signature")
    if not isinstance(signature, Mapping):
        issues.append("plan-unsigned")
    else:
        issues.extend(
            f"plan-signature:{p}"
            for p in verify_document_signature(bakeoff_plan_payload(doc), dict(signature), keyring)
        )
    return issues


def execution_binding(
    plan: Mapping[str, Any],
    expected_digest: str | None,
    candidate_slug: str,
    keyring: SigningKeyring | None = None,
    live: bool = False,
    suite: Mapping[str, Any] | None = None,
) -> tuple[dict[str, Any] | None, list[str]]:
    """What an execution may bind to. ``live`` (a real endpoint) requires
    a READY plan and an ADMITTED candidate; a dry run may bind to any
    listed, non-excluded candidate and records the plan's blockers."""
    issues = verify_bakeoff_plan(plan, expected_digest, keyring, suite)
    if issues:
        return None, issues
    entry = next(
        (c for c in plan.get("candidates") or [] if c.get("candidateSlug") == candidate_slug), None
    )
    if entry is None:
        return None, [f"candidate-not-in-plan:{candidate_slug}"]
    if entry.get("status") == "EXCLUDED":
        return None, [
            f"candidate-excluded-from-plan:{candidate_slug}:"
            + ",".join(entry["admission"]["issues"][:3])
        ]
    if live:
        if plan.get("status") != "READY":
            issues.append(
                f"plan-not-ready:{plan.get('status')}: "
                + "; ".join(plan.get("statusReasons") or [])[:400]
            )
        if entry.get("status") != "ADMITTED":
            issues.append(f"candidate-not-admitted:{candidate_slug}:{entry.get('status')}")
        if issues:
            return None, issues
    return {
        "planId": plan.get("planId"),
        "planDigest": plan.get("pinnedDigest"),
        "candidateSlug": candidate_slug,
        "snapshotId": entry.get("snapshotId"),
        "weightsDigest": entry.get("weightsDigest"),
        "revision": entry.get("revision"),
        "trainingStage": entry.get("trainingStage"),
        "evaluationTrack": entry.get("evaluationTrack"),
        "candidateStatus": entry.get("status"),
        "precisionVariants": list(entry.get("precisionVariants") or []),
        "planStatus": plan.get("status"),
        "evaluationMatrixDigest": plan.get("evaluationMatrixDigest"),
        "runtimeImageDigest": (plan.get("runtime") or {}).get("inferenceImageDigest"),
        "gpuProfile": (plan.get("runtime") or {}).get("gpuProfile"),
        "itemBanks": [dict(p) for p in plan.get("itemBanks") or [] if isinstance(p, Mapping)],
        "servingSpecs": {
            p: serving_spec(entry, p)
            for p in entry.get("precisionVariants") or []
            if p in SERVING_PRECISIONS
        },
        "live": live,
    }, []


# ── Run receipts ──────────────────────────────────────────────────────


@dataclass
class BakeoffRunReceipt:
    """One (candidate, precision) bake-off run, bound to the plan digest."""

    receipt_id: str
    plan_id: str
    plan_digest: str
    candidate_slug: str
    snapshot_id: str
    weights_digest: str
    precision: str
    runtime_image_digest: str | None
    execution_record_digest: str | None
    item_set_digest: str | None
    item_bank_kind: str
    started_at: str
    finished_at: str
    outcome: str
    gpu_record: dict[str, Any] = field(default_factory=dict)
    issues: list[str] = field(default_factory=list)
    recorded_by: str = "ml/scripts/run_bakeoff_items.py"
    signature: dict[str, Any] | None = None
    #: CC-29 precision binding: the served dtype / quantization and the
    #: digest of the exact argv/env the runtime was launched with.
    serving_argv_digest: str | None = None
    served_dtype: str | None = None
    served_quantization: str | None = None
    #: The plan's pinned GPU profile the captured record was checked against.
    gpu_profile: str | None = None

    def payload(self) -> dict[str, Any]:
        return {
            "receiptKind": "bakeoff-run-receipt",
            "receiptId": self.receipt_id,
            "planId": self.plan_id,
            "planDigest": self.plan_digest,
            "candidateSlug": self.candidate_slug,
            "snapshotId": self.snapshot_id,
            "weightsDigest": self.weights_digest,
            "precision": self.precision,
            "runtimeImageDigest": self.runtime_image_digest,
            "executionRecordDigest": self.execution_record_digest,
            "itemSetDigest": self.item_set_digest,
            "itemBankKind": self.item_bank_kind,
            "startedAt": self.started_at,
            "finishedAt": self.finished_at,
            "outcome": self.outcome,
            "gpuRecord": dict(self.gpu_record),
            "gpuProfile": self.gpu_profile,
            "servingArgvDigest": self.serving_argv_digest,
            "servedDtype": self.served_dtype,
            "servedQuantization": self.served_quantization,
            "issues": list(self.issues),
            "recordedBy": self.recorded_by,
        }

    def to_dict(self) -> dict[str, Any]:
        doc = self.payload()
        if self.signature is not None:
            doc["signature"] = dict(self.signature)
        return doc

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> BakeoffRunReceipt:
        return cls(
            receipt_id=str(raw.get("receiptId") or ""),
            plan_id=str(raw.get("planId") or ""),
            plan_digest=str(raw.get("planDigest") or ""),
            candidate_slug=str(raw.get("candidateSlug") or ""),
            snapshot_id=str(raw.get("snapshotId") or ""),
            weights_digest=str(raw.get("weightsDigest") or ""),
            precision=str(raw.get("precision") or ""),
            runtime_image_digest=raw.get("runtimeImageDigest"),
            execution_record_digest=raw.get("executionRecordDigest"),
            item_set_digest=raw.get("itemSetDigest"),
            item_bank_kind=str(raw.get("itemBankKind") or ""),
            started_at=str(raw.get("startedAt") or ""),
            finished_at=str(raw.get("finishedAt") or ""),
            outcome=str(raw.get("outcome") or ""),
            gpu_record=dict(raw.get("gpuRecord") or {}),
            issues=list(raw.get("issues") or []),
            recorded_by=str(raw.get("recordedBy") or ""),
            signature=dict(raw["signature"]) if isinstance(raw.get("signature"), Mapping) else None,
            serving_argv_digest=raw.get("servingArgvDigest"),
            served_dtype=raw.get("servedDtype"),
            served_quantization=raw.get("servedQuantization"),
            gpu_profile=raw.get("gpuProfile"),
        )

    def sign(self, signer: str, keyring: SigningKeyring | None = None) -> None:
        self.signature = sign_document(self.payload(), signer, keyring)

    def validate(self, keyring: SigningKeyring | None = None) -> list[str]:
        issues: list[str] = []
        for key, value in (
            ("receiptId", self.receipt_id),
            ("planId", self.plan_id),
            ("candidateSlug", self.candidate_slug),
            ("snapshotId", self.snapshot_id),
            ("precision", self.precision),
            ("itemBankKind", self.item_bank_kind),
        ):
            if not str(value).strip():
                issues.append(f"missing:{key}")
        for key, value in (
            ("planDigest", self.plan_digest),
            ("weightsDigest", self.weights_digest),
        ):
            if not _DIGEST_RE.match(value or ""):
                issues.append(f"invalid:{key}")
        for key, value in (("startedAt", self.started_at), ("finishedAt", self.finished_at)):
            if not _RFC3339_RE.match(value or ""):
                issues.append(f"invalid:{key}")
        if self.outcome not in RUN_OUTCOMES:
            issues.append(f"invalid:outcome:{self.outcome!r}")
        if self.item_bank_kind and self.item_bank_kind not in ITEM_BANK_KINDS:
            issues.append(f"invalid:itemBankKind:{self.item_bank_kind!r}")
        if self.outcome == "EXECUTED":
            for req_key, req_value in (
                ("runtimeImageDigest", self.runtime_image_digest),
                ("executionRecordDigest", self.execution_record_digest),
                ("itemSetDigest", self.item_set_digest),
            ):
                if not _DIGEST_RE.match(str(req_value or "")):
                    issues.append(f"executed-without:{req_key}")
            if not self.gpu_record:
                issues.append("executed-without:gpuRecord")
            else:
                issues.extend(f"gpuRecord:{p}" for p in gpu_record_issues(self.gpu_record))
                issues.extend(
                    f"gpuRecord:{p}"
                    for p in gpu_record_profile_issues(self.gpu_record, self.gpu_profile)
                )
            spec = SERVING_PRECISIONS.get(self.precision)
            if spec is None:
                issues.append(
                    f"precision-not-servable:{self.precision}: only "
                    f"{','.join(SERVING_PRECISIONS)} has a bound runtime path"
                )
            elif (
                self.served_dtype != spec["dtype"]
                or self.served_quantization != spec["quantization"]
            ):
                issues.append(
                    f"precision-not-bound-to-served-runtime:{self.precision}: served "
                    f"dtype={self.served_dtype!r} quantization={self.served_quantization!r}"
                )
            if not _DIGEST_RE.match(str(self.serving_argv_digest or "")):
                issues.append("executed-without:servingArgvDigest")
            if self.item_bank_kind == "synthetic-seed":
                issues.append(
                    "seed-items-cannot-back-an-executed-receipt: the suite forbids selection on seeds"
                )
            elif self.item_bank_kind not in SELECTABLE_ITEM_BANK_KINDS:
                issues.append(f"item-bank-kind-not-selectable:{self.item_bank_kind}")
        elif not self.issues:
            issues.append(f"{self.outcome.lower()}-without-issues")
        if self.signature is None:
            issues.append("unsigned-receipt")
        else:
            issues.extend(verify_document_signature(self.payload(), self.signature, keyring))
        for hit in find_credential_material(self.to_dict()):
            issues.append(f"credential-material:{hit}")
        return issues


def write_run_receipt(
    path: Path,
    receipt: BakeoffRunReceipt,
    signer: str,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
) -> list[str]:
    """Sign (fail closed) and persist. Returns the notes recorded."""
    notes: list[str] = []
    try:
        receipt.sign(signer, keyring)
    except SigningRequired:
        if not allow_unsigned:
            raise
        notes.append("unsigned-output-allowed-by-caller")
        receipt.issues.append("unsigned-output-allowed-by-caller")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(receipt.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return notes


# ── Selection decision ────────────────────────────────────────────────


def selection_decision(
    plan: Mapping[str, Any],
    scorecards: Iterable[CandidateScorecard],
    manifest: Mapping[str, Any],
    receipts: Iterable[BakeoffRunReceipt],
    keyring: SigningKeyring | None = None,
    now: Callable[[], str] = _now,
) -> dict[str, Any]:
    """HOLD with the exact missing evidence, or a selection PENDING the
    educational and release rungs. Never a final approval."""
    cards = list(scorecards)
    recs = list(receipts)
    per_candidate: dict[str, dict[str, Any]] = {}
    hold_reasons: list[str] = []
    plan_status = plan.get("status")
    if plan_status != "READY":
        hold_reasons.append(
            f"plan-status:{plan_status}: " + "; ".join(plan.get("statusReasons") or [])[:600]
        )
    receipts_by_key: dict[tuple[str, str], BakeoffRunReceipt] = {}
    for r in recs:
        receipts_by_key[(r.candidate_slug, r.precision)] = r
    run_rows = {
        (str(r.get("candidateSlug")), str(r.get("precision"))): r
        for r in plan.get("candidatePrecisionRuns") or []
        if isinstance(r, Mapping)
    }
    pinned_banks = pinned_item_bank_digests(plan)
    plan_gpu_profile = (plan.get("runtime") or {}).get("gpuProfile")
    item_sets_by_track: dict[str, set[str]] = {}
    for entry in plan.get("candidates") or []:
        slug = str(entry.get("candidateSlug"))
        missing: list[str] = []
        if entry.get("status") == "EXCLUDED":
            per_candidate[slug] = {
                "status": "EXCLUDED",
                "missingEvidence": ["candidate-excluded"],
                "runs": {},
            }
            continue
        if entry.get("status") != "ADMITTED":
            missing.append(
                f"admission:{entry.get('status')}:"
                + "; ".join((entry.get("admission") or {}).get("issues") or [])[:300]
            )
        runs: dict[str, dict[str, Any]] = {}
        for precision in entry.get("precisionVariants") or []:
            run_missing: list[str] = []
            receipt = receipts_by_key.get((slug, precision))
            if receipt is None:
                run_missing.append("no-signed-run-receipt")
            else:
                problems = receipt.validate(keyring)
                run_missing.extend(f"receipt:{p}" for p in problems)
                if receipt.plan_digest != plan.get("pinnedDigest"):
                    run_missing.append("receipt-bound-to-another-plan")
                if receipt.snapshot_id != entry.get(
                    "snapshotId"
                ) or receipt.weights_digest != entry.get("weightsDigest"):
                    run_missing.append("receipt-bound-to-other-bytes")
                if receipt.outcome != "EXECUTED":
                    run_missing.append(f"receipt-outcome:{receipt.outcome}")
                row = run_rows.get((slug, precision))
                if row is None or receipt.serving_argv_digest != row.get("servingArgvDigest"):
                    run_missing.append(
                        "receipt-serving-argv-not-plan: the receipt does not bind the plan's "
                        "approved serve for this precision"
                    )
                if receipt.gpu_profile != plan_gpu_profile:
                    run_missing.append(
                        f"receipt-gpu-profile-not-plan:{receipt.gpu_profile}!={plan_gpu_profile}"
                    )
                digest = str(receipt.item_set_digest or "")
                if digest not in pinned_banks:
                    run_missing.append("receipt-item-set-not-pinned-in-plan")
                elif pinned_banks[digest] != receipt.item_bank_kind:
                    run_missing.append(
                        f"receipt-item-bank-kind-not-pinned-kind:{receipt.item_bank_kind}"
                    )
                if receipt.outcome == "EXECUTED":
                    item_sets_by_track.setdefault(str(entry.get("evaluationTrack")), set()).add(
                        digest
                    )
            card = next(
                (c for c in cards if c.candidate_slug == slug and c.precision == precision), None
            )
            if card is None:
                run_missing.append("no-scorecard")
            else:
                if not card.executed:
                    run_missing.append("scorecard-not-executed")
                if card.suite_version != manifest.get("suiteVersion"):
                    run_missing.append("scorecard-suite-version-mismatch")
                if receipt is not None and card.executed and not card.execution_evidence:
                    run_missing.append("scorecard-without-execution-evidence")
                elif receipt is not None and card.executed:
                    evidence = str(card.execution_evidence)
                    bound = {receipt.receipt_id, str(receipt.execution_record_digest or "")}
                    if not any(b and b in evidence for b in bound):
                        run_missing.append(
                            "scorecard-not-bound-to-receipt: executionEvidence must name the "
                            f"receipt ({receipt.receipt_id}) or its execution-record digest"
                        )
            runs[precision] = {
                "missingEvidence": run_missing,
                "scorecardDigest": card.digest() if card else None,
            }
            missing.extend(f"{precision}:{m}" for m in run_missing)
        per_candidate[slug] = {
            "status": entry.get("status"),
            "evaluationTrack": entry.get("evaluationTrack"),
            "missingEvidence": missing,
            "runs": runs,
        }
    for track, digests in sorted(item_sets_by_track.items()):
        if len(digests) > 1:
            hold_reasons.append(
                f"item-set-not-identical:{track}: the candidates of one track must run the "
                f"SAME pinned item set ({len(digests)} distinct digests)"
            )
    comparisons: dict[str, Any] = {}
    for track in ("base_bakeoff", "post_trained_suitability"):
        track_cards = [c for c in cards if c.evaluation_track == track]
        if track_cards:
            try:
                comparisons[track] = compare_candidates(track_cards, dict(manifest))
            except ValueError as exc:
                hold_reasons.append(f"comparison-refused:{track}:{exc}")
    base_report = as_mapping(comparisons.get("base_bakeoff")) or None
    winner: str | None = base_report.get("winner") if base_report else None
    evidence_complete = not hold_reasons and all(
        not v["missingEvidence"] for v in per_candidate.values() if v["status"] != "EXCLUDED"
    )
    if evidence_complete and winner:
        decision = "SELECTED_FOR_SFT_PENDING_APPROVAL"
    elif (
        evidence_complete
        and base_report is not None
        and all(r.get("outcome") == "REJECTED" for r in base_report.get("candidates") or [])
    ):
        decision = "REJECTED"
    else:
        decision = "HOLD"
    return {
        "decisionKind": "bakeoff-selection-decision",
        "decidedAtUtc": now(),
        "planId": plan.get("planId"),
        "planDigest": plan.get("pinnedDigest"),
        "aivoAliSuiteVersion": manifest.get("suiteVersion"),
        "decision": decision,
        "selectedCandidate": winner if decision == "SELECTED_FOR_SFT_PENDING_APPROVAL" else None,
        "selectionMetric": "cost_per_successful_response",
        "prohibitedSelectionBases": list(
            (plan.get("evaluationMatrix") or {}).get("prohibitedSelectionBases") or []
        ),
        "holdReasons": hold_reasons,
        "candidates": per_candidate,
        "comparisons": comparisons,
        "nextSteps": (
            [
                "educational rung: a DISTINCT educational reviewer signs 03-educational.json over the scorecard digests",
                "release rung: a fourth distinct reviewer signs 04-release.json",
                "only then: add the candidate to APPROVED_BASE_MODELS in the same commit as the signed release record",
            ]
            if decision == "SELECTED_FOR_SFT_PENDING_APPROVAL"
            else ["supply every item under missingEvidence / holdReasons; re-run select"]
        ),
        "approvesNothing": True,
    }


__all__ = [
    "BAKEOFF_PLAN_VERSION",
    "BAKEOFF_SUITE_VERSION",
    "CANDIDATE_PLAN_STATUSES",
    "CAPACITY_PROBE_PRECISIONS",
    "GPU_PROFILES",
    "GPU_RECORD_REQUIRED_FIELDS",
    "ITEM_BANK_PIN_FIELDS",
    "NVIDIA_SMI_QUERY",
    "PLAN_STATUSES",
    "PROMPT_DIMENSIONS",
    "RUNTIME_PIN_FIELDS",
    "RUN_OUTCOMES",
    "SELECTABLE_ITEM_BANK_KINDS",
    "SELECTION_DECISIONS",
    "SERVING_BOUNDS",
    "SERVING_PRECISIONS",
    "BakeoffRunReceipt",
    "bakeoff_plan_digest",
    "bakeoff_plan_payload",
    "bakeoff_suite_digest",
    "bakeoff_suite_issues",
    "bakeoff_suite_path",
    "build_bakeoff_plan",
    "candidate_plan_entry",
    "evaluation_matrix",
    "execution_binding",
    "gpu_record_from_nvidia_smi",
    "gpu_record_issues",
    "gpu_record_profile_issues",
    "item_bank_digest",
    "item_bank_pin_issues",
    "item_bank_pin_shape_issues",
    "load_bakeoff_suite",
    "operator_steps",
    "pinned_item_bank_digests",
    "runtime_pin_issues",
    "selection_decision",
    "serving_record_issues",
    "serving_spec",
    "sign_bakeoff_plan",
    "verify_bakeoff_plan",
    "write_run_receipt",
]

# Keep the aivo_ali suite version importable for callers that pin it.
_ = AIVO_ALI_SUITE_VERSION
