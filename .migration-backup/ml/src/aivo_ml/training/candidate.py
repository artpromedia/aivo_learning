"""Candidate export for a governed QLoRA adaptation run (C07).

A signed ``adapter-run-receipt/1`` alone is not a serving candidate: the
loop's receipted export is the trainable-STATE dump (``adapter_model.safetensors``
under the run directory, ``aivo-adapter-config/1`` beside it), while the
serving loader (``ml/runtime/vllm_config.py`` ``PreloadedAdapter`` →
``vllm --lora-modules <name>=<dir>``) consumes a canonical PEFT pair —
``adapter_config.json`` (``peft_type: LORA``, ``base_model_name_or_path``,
``target_modules``, ``r``, ``lora_alpha``) plus PEFT-keyed
``adapter_model.safetensors``. The envelope writes that pair under
``<run>/peft/`` (``peft_model.save_pretrained``); this module turns the run
into ONE immutable, content-addressed, signed candidate bundle whose
``adapter/`` IS that pair, and refuses every way the two could disagree:

* ``peft-config-missing`` / ``peft-weights-missing`` — the PEFT pair is
  absent (the trainable-state dump is never deployed in its place);
* ``adapter-pair-mismatch:<what>`` — the PEFT config's
  ``base_model_name_or_path`` / ``target_modules`` / ``r`` / ``lora_alpha``
  disagree with the run receipt, or the PEFT tensors (names, dtypes,
  shapes, BYTES) are not the receipted trainable state;
* the receipt is unsigned, not ``completed``, quarantined, or its adapter
  files do not hash to what it binds.

The bundle carries the PEFT pair (``adapter/``), the receipted
trainable state (``trainable-state/``), base + tokenizer references
(``base_snapshot.json`` — digests, never weights), the effective recipe,
the admitted input descriptor (materialization + campaign request), code /
image / GPU identity, the checkpoint sidecar list (with the remote keys
the run persisted them under), the training metrics, the signed run
receipt and the signed evaluation record — every file hashed into
``bundle.json`` (``bundleDigest`` over the manifest body) and signed in
``bundle.sig``. :func:`verify_candidate_dir` recomputes all of it from
bytes.

Remote layout (CC-02/03, ``aivo_runpod.config.OBJECT_KEY_LAYOUT``):
``export-bundles/{model_id}/{version}/{sha256}/{path}`` for every bundle
file, ``adapters/{adapter_name}/{sha256}/{file}`` for the two adapter
pairs, ``receipts/{kind}/{sha256}.json`` for the receipts and the
candidate document itself. :func:`verify_candidate_remote` HEADs and
re-downloads EVERY key and compares digests; only that yields
``remoteVerifiedAt`` — local file existence is never enough.

Stdlib + safetensors headers parsed by hand (no torch, no numpy): the
bytes are compared as bytes.
"""

from __future__ import annotations

import json
import os
import shutil
import struct
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    sign_document,
    verify_document_signature,
)
from aivo_ml.bundle.store import bundle_object_key
from aivo_ml.bundle.verify import digest_of, file_sha256_hex, manifest_body_digest
from aivo_ml.receipts import SigningKeyring
from aivo_ml.training.adapter_run import (
    ADAPTER_CONFIG_FILENAME,
    ADAPTER_CONFIG_KIND,
    ADAPTER_FILENAME,
    EVALUATION_KIND,
    PEFT_SUBDIR,
    QUARANTINE_FILENAME,
    RECEIPT_FILENAME,
    RECEIPT_KIND,
    receipt_signature_issues,
)

CANDIDATE_KIND = "aivo.candidate-bundle/1"
MANIFEST_KIND = "aivo.candidate-bundle-manifest/1"
SIGNATURE_KIND = "aivo.candidate-bundle-signature/1"
BUNDLE_FORMAT = "aivo-candidate-bundle/1"
MANIFEST_FILENAME = "bundle.json"
SIGNATURE_FILENAME = "bundle.sig"
CANDIDATE_FILENAME = "candidate.json"
ADAPTER_DIR = "adapter"
TRAINABLE_STATE_DIR = "trainable-state"
EVALUATION_FILENAME = "evaluation.json"
RECIPE_FILENAME = "recipe.json"
INPUTS_FILENAME = "inputs.json"
IDENTITY_FILENAME = "identity.json"
CHECKPOINTS_FILENAME = "checkpoints.json"
METRICS_FILENAME = "metrics.json"
BASE_SNAPSHOT_FILENAME = "base_snapshot.json"
SIDECAR_FILES: tuple[str, ...] = (MANIFEST_FILENAME, SIGNATURE_FILENAME)
SIGNER = "aivo_ml.training.candidate"
BUILDER_VERSION = "1"
PEFT_LORA_TYPE = "LORA"
#: Receipt classes (``receipts/{kind}/{sha}.json``) this module writes.
RUN_RECEIPT_CLASS = "adapter-run"
EVALUATION_RECEIPT_CLASS = "adapter-candidate-evaluation"
CANDIDATE_RECEIPT_CLASS = "candidate-bundle"
#: The serving loader's contract for the ``adapter/`` directory.
SERVING_LOADER = "vllm --lora-modules <adapter_name>=<bundle>/adapter (PreloadedAdapter)"
_MAX_SAFETENSORS_HEADER = 64 * 1024 * 1024
_HEX40 = 40
_HEX64 = 64


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _as_dict(value: Any) -> dict[str, Any]:
    return dict(value) if isinstance(value, Mapping) else {}


def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, UnicodeDecodeError):
        return None


def _write_json(path: Path, payload: Any) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return file_sha256_hex(path)


def _copy_regular(source: Path, target: Path) -> str:
    if source.is_symlink() or not source.is_file():
        raise CandidateRefused([f"source-not-a-regular-file:{source.name}"])
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)
    return file_sha256_hex(target)


def _embedded_digest(key: str) -> str | None:
    """The ``sha256:…`` a content-addressed key embeds: the first 64-hex path
    segment (``…/{sha}/{file}``) or the ``{sha}.json`` leaf of a receipt key."""
    for segment in key.split("/"):
        stem = segment[:-5] if segment.endswith(".json") else segment
        if len(stem) == _HEX64 and all(c in "0123456789abcdef" for c in stem):
            return "sha256:" + stem
    return None


def _is_digest(value: Any) -> bool:
    return (
        isinstance(value, str)
        and value.startswith("sha256:")
        and len(value) == 7 + _HEX64
        and all(c in "0123456789abcdef" for c in value[7:])
    )


def _is_sha(value: Any) -> bool:
    return (
        isinstance(value, str)
        and len(value) == _HEX40
        and all(c in "0123456789abcdef" for c in value)
    )


class CandidateRefused(ValueError):
    """Fail-closed refusal carrying the complete issue list."""

    def __init__(self, issues: Sequence[str]):
        super().__init__("candidate refused: " + "; ".join(issues))
        self.issues = list(issues)


class ArtifactStoreLike(Protocol):
    """The CC-02/03 store surface (``aivo_runpod.storage.ArtifactObjectStore``)."""

    def put(self, key: str, source: Path) -> dict[str, Any]: ...

    def get(self, key: str, dest: Path) -> dict[str, Any]: ...

    def exists(self, key: str) -> bool: ...

    def identity(self) -> str: ...


# ── safetensors headers (stdlib) ──────────────────────────────────────


def read_safetensors_header(path: Path) -> dict[str, dict[str, Any]]:
    """``{tensor name: {dtype, shape, data_offsets}}`` from a safetensors
    file's JSON header (the ``__metadata__`` entry dropped). Never executes
    anything: eight little-endian length bytes, then JSON."""
    with Path(path).open("rb") as handle:
        raw = handle.read(8)
        if len(raw) != 8:
            raise ValueError("safetensors-header-truncated")
        (length,) = struct.unpack("<Q", raw)
        if length <= 0 or length > _MAX_SAFETENSORS_HEADER:
            raise ValueError(f"safetensors-header-length:{length}")
        header = json.loads(handle.read(length).decode("utf-8"))
    if not isinstance(header, dict):
        raise ValueError("safetensors-header-not-an-object")
    return {
        str(name): dict(entry)
        for name, entry in header.items()
        if name != "__metadata__" and isinstance(entry, dict)
    }


def _tensor_bytes(path: Path, header_length: int, entry: Mapping[str, Any]) -> bytes:
    start, end = (int(v) for v in entry["data_offsets"])
    with Path(path).open("rb") as handle:
        handle.seek(8 + header_length + start)
        return handle.read(end - start)


def _header_length(path: Path) -> int:
    with Path(path).open("rb") as handle:
        (length,) = struct.unpack("<Q", handle.read(8))
    return int(length)


def canonical_peft_name(name: str) -> str:
    """The PEFT-saved key for a trainable-state name: PEFT drops the
    adapter-name segment that follows ``lora_A`` / ``lora_B`` (``…lora_A.
    default.weight`` → ``…lora_A.weight``). Names without a LoRA segment are
    returned unchanged."""
    parts = name.split(".")
    out: list[str] = []
    skip = False
    for index, part in enumerate(parts):
        if skip:
            skip = False
            continue
        out.append(part)
        if (
            part.startswith("lora_")
            and index + 2 < len(parts)
            and parts[index + 1]
            not in (
                "weight",
                "bias",
            )
        ):
            skip = True
    return ".".join(out)


# ── the PEFT pair against the receipt ─────────────────────────────────


def _target_modules(value: Any) -> set[str]:
    if isinstance(value, str):
        return {value}
    if isinstance(value, list | tuple | set | frozenset):
        return {str(v) for v in value}
    return set()


def _same_base_reference(
    declared: Any, *, base_snapshot_dir: str | Path | None, snapshot_document: Mapping[str, Any]
) -> bool | None:
    """True/False when a reference to compare against exists; None when the
    caller supplied nothing to compare with (unverifiable, never a pass)."""
    if not isinstance(declared, str) or not declared.strip():
        return False
    candidates: list[str] = []
    if base_snapshot_dir is not None:
        candidates.append(str(Path(base_snapshot_dir)))
    for key in ("snapshotId", "modelRef", "repo", "immutableRevision"):
        value = snapshot_document.get(key)
        if isinstance(value, str) and value.strip():
            candidates.append(value)
    if not candidates:
        return None
    if base_snapshot_dir is not None:
        try:
            if Path(declared).resolve() == Path(base_snapshot_dir).resolve():
                return True
        except OSError:
            pass
    return declared in candidates


def peft_pair_issues(
    run_dir: str | Path,
    receipt: Mapping[str, Any],
    *,
    base_snapshot_dir: str | Path | None = None,
    snapshot_document: Mapping[str, Any] | None = None,
) -> list[str]:
    """Why ``<run>/peft/`` is NOT the canonical PEFT export of this receipt.
    Empty = the pair is present, describes the receipt's base / target
    modules / rank and carries exactly the receipted trainable state."""
    root = Path(run_dir)
    peft_dir = root / PEFT_SUBDIR
    issues: list[str] = []
    config_path = peft_dir / ADAPTER_CONFIG_FILENAME
    weights_path = peft_dir / ADAPTER_FILENAME
    if not config_path.is_file():
        issues.append("peft-config-missing")
    if not weights_path.is_file():
        issues.append("peft-weights-missing")
    if issues:
        return issues
    config = _read_json(config_path)
    if not isinstance(config, dict):
        return ["peft-config-unreadable"]
    if str(config.get("peft_type") or "").upper() != PEFT_LORA_TYPE:
        issues.append(f"peft-config-not-lora:{config.get('peft_type')}")
    plan = _as_dict(receipt.get("plan"))
    attachment = _as_dict(receipt.get("adapterAttachment"))
    for key, plan_key in (("r", "loraR"), ("lora_alpha", "loraAlpha")):
        declared, bound = config.get(key), plan.get(plan_key)
        if declared is None or bound is None or int(declared) != int(bound):
            issues.append(f"adapter-pair-mismatch:{plan_key}:{declared!r}!={bound!r}")
    attached = {str(v) for v in attachment.get("attached") or []}
    declared_modules = _target_modules(config.get("target_modules"))
    if not attached or declared_modules != attached:
        issues.append("adapter-pair-mismatch:target-modules")
    same_base = _same_base_reference(
        config.get("base_model_name_or_path"),
        base_snapshot_dir=base_snapshot_dir,
        snapshot_document=_as_dict(snapshot_document),
    )
    if same_base is None:
        issues.append("adapter-pair-unverifiable:base-model-ref: no base reference to compare")
    elif not same_base:
        issues.append("adapter-pair-mismatch:base-model-ref")
    # The tensors: names (PEFT-canonical), dtypes, shapes and BYTES equal the
    # receipted trainable state — the pair is one adapter in two spellings.
    artifact = _as_dict(receipt.get("adapterArtifact"))
    state_path = root / str(artifact.get("file") or ADAPTER_FILENAME)
    if not state_path.is_file():
        issues.append("trainable-state-missing")
        return issues
    try:
        peft_header = read_safetensors_header(weights_path)
        state_header = read_safetensors_header(state_path)
    except (OSError, ValueError, struct.error) as exc:
        return [*issues, f"safetensors-unreadable:{str(exc)[:80]}"]
    expected = {canonical_peft_name(name): name for name in state_header}
    if set(expected) != set(peft_header):
        issues.append("adapter-pair-mismatch:tensor-names")
        return issues
    peft_len, state_len = _header_length(weights_path), _header_length(state_path)
    for peft_name, state_name in sorted(expected.items()):
        a, b = peft_header[peft_name], state_header[state_name]
        if a.get("dtype") != b.get("dtype") or list(a.get("shape") or []) != list(
            b.get("shape") or []
        ):
            issues.append(f"adapter-pair-mismatch:tensor-layout:{peft_name}")
            continue
        if _tensor_bytes(weights_path, peft_len, a) != _tensor_bytes(state_path, state_len, b):
            issues.append(f"adapter-pair-mismatch:tensor-bytes:{peft_name}")
    return issues


# ── local run integrity (what the bundle may be built from) ───────────


def run_integrity_issues(
    run_dir: str | Path, receipt: Mapping[str, Any], keyring: SigningKeyring | None
) -> list[str]:
    """The receipt verifies, is ``completed`` and not quarantined, and the
    receipted adapter files hash to what it binds. Checkpoint files are NOT
    required here (they were persisted remotely with their manifests); a
    candidate is built from the receipted export, never from local
    checkpoints."""
    root = Path(run_dir)
    issues = receipt_signature_issues(receipt, keyring)
    if receipt.get("kind") != RECEIPT_KIND:
        issues.append(f"receipt-kind:{receipt.get('kind')!r}")
    if receipt.get("status") != "completed":
        issues.append(f"receipt-run-not-completed:{receipt.get('status')}")
    if receipt.get("quarantine") or (root / QUARANTINE_FILENAME).exists():
        issues.append("run-quarantined")
    artifact = _as_dict(receipt.get("adapterArtifact"))
    if not artifact:
        issues.append("receipt-without-adapter-artifact")
        return issues
    if artifact.get("mergedIntoBase"):
        issues.append("adapter-merged-into-base")
    adapter_file = root / str(artifact.get("file") or ADAPTER_FILENAME)
    if not adapter_file.is_file():
        issues.append("adapter-file-missing")
    elif "sha256:" + file_sha256_hex(adapter_file) != artifact.get("sha256"):
        issues.append("adapter-digest-mismatch")
    config_file = root / str(artifact.get("configFile") or ADAPTER_CONFIG_FILENAME)
    if not config_file.is_file():
        issues.append("adapter-config-missing")
    elif "sha256:" + file_sha256_hex(config_file) != artifact.get("configSha256"):
        issues.append("adapter-config-digest-mismatch")
    else:
        config = _read_json(config_file)
        if not isinstance(config, dict) or config.get("kind") != ADAPTER_CONFIG_KIND:
            issues.append("adapter-config-kind")
        elif config.get("mergedIntoBase") is not False:
            issues.append("adapter-config-claims-merge")
    return issues


def evaluation_binding_issues(
    record: Mapping[str, Any], receipt: Mapping[str, Any], keyring: SigningKeyring | None
) -> list[str]:
    """The evaluation record is the ``adapter-candidate-evaluation/1`` of
    THIS receipt, signed, and (when it ran) loaded the PEFT pair."""
    issues: list[str] = []
    if record.get("kind") != EVALUATION_KIND:
        issues.append(f"evaluation-kind:{record.get('kind')!r}")
    receipt_digest = digest_of({k: v for k, v in receipt.items() if k != "signature"})
    if record.get("runReceiptDigest") != receipt_digest:
        issues.append("evaluation-not-bound-to-receipt")
    signature = record.get("signature")
    if not isinstance(signature, Mapping):
        issues.append("evaluation-unsigned")
    else:
        body = {k: v for k, v in record.items() if k != "signature"}
        issues.extend(
            f"evaluation-signature:{i}"
            for i in verify_document_signature(body, dict(signature), keyring)
        )
    if record.get("status") not in ("ran", "not_run", "failed"):
        issues.append(f"evaluation-status-unknown:{record.get('status')}")
    return issues


def not_run_evaluation(
    receipt: Mapping[str, Any],
    suite_version: str | None,
    reason: str,
    *,
    keyring: SigningKeyring | None = None,
) -> dict[str, Any]:
    """An honest ``not_run`` evaluation record bound to the receipt — what
    a host that cannot load the candidate (no torch / CUDA, missing assets)
    produces instead of a pass. Signed like a real record."""
    record: dict[str, Any] = {
        "kind": EVALUATION_KIND,
        "suiteVersion": suite_version,
        "suiteDigest": None,
        "itemSetDigest": None,
        "rubricDigest": None,
        "runReceiptDigest": digest_of({k: v for k, v in receipt.items() if k != "signature"}),
        "adapterDigest": _as_dict(receipt.get("adapterArtifact")).get("sha256"),
        "loadedArtifact": None,
        "adapterName": receipt.get("adapterName"),
        "runId": receipt.get("runId"),
        "evaluatedAt": _now(),
        "qualification": "HOLD",
        "harnessProofOnly": True,
        "status": "not_run",
        "counts": {"passed": 0, "failed": 0, "not_run": 0},
        "results": [],
        "blockers": [reason[:200]],
        "note": "the candidate was not evaluated on this host; it is not eligible",
    }
    record["signature"] = sign_document(dict(record), SIGNER, keyring)
    return record


def failed_categories(record: Mapping[str, Any]) -> list[str]:
    """Every category the evaluation FAILED — they stay visible on the
    candidate whatever the aggregate says."""
    return sorted(
        str(r.get("category"))
        for r in record.get("results") or []
        if isinstance(r, Mapping) and r.get("status") == "failed"
    )


# ── finalization ──────────────────────────────────────────────────────


@dataclass
class CandidateExport:
    outcome: str  # completed | refused | blocked_real_env
    issues: list[str]
    bundle_dir: Path | None
    manifest: dict[str, Any] | None
    candidate: dict[str, Any] | None
    export_receipt: dict[str, Any] = field(default_factory=dict)

    @property
    def completed(self) -> bool:
        return self.outcome == "completed"


def _recipe_document(recipe: Any) -> dict[str, Any]:
    if hasattr(recipe, "to_dict"):
        return dict(recipe.to_dict())
    return _as_dict(recipe)


def _request_document(request: Any) -> dict[str, Any]:
    if hasattr(request, "to_dict"):
        return dict(request.to_dict())
    return _as_dict(request)


def finalize_candidate(
    run_dir: str | Path,
    receipt: Mapping[str, Any],
    *,
    campaign_request: Any,
    materialization_descriptor: Mapping[str, Any],
    recipe: Any,
    image_digest: str | None,
    source_sha: str | None,
    gpu_profile: str | None,
    evaluation_record: Mapping[str, Any] | None,
    model_id: str,
    model_version: str,
    output_dir: str | Path,
    base_snapshot_document: Mapping[str, Any] | None = None,
    base_snapshot_dir: str | Path | None = None,
    checkpoint_records: Sequence[Mapping[str, Any]] = (),
    keyring: SigningKeyring | None = None,
    now: str | None = None,
) -> CandidateExport:
    """Build, sign and self-verify the immutable candidate bundle for one
    completed run. Never leaves a partial bundle (staged, then renamed).

    Refuses (``outcome = refused``) on: a receipt that does not verify or
    is not a completed, non-quarantined ``adapter-run-receipt/1``; adapter
    bytes that are not the receipt's; a missing PEFT pair or one that
    disagrees with the receipt; an evaluation record not bound to the
    receipt; unresolved code / image identity; a materialization / recipe /
    campaign request that is not the receipt's. Signing without a keyring is
    ``blocked_real_env`` (the run receipt could not have been signed either).
    """
    root = Path(run_dir)
    target = Path(output_dir)
    started = now or _now()
    issues: list[str] = []
    receipt_doc = dict(receipt)
    request_doc = _request_document(campaign_request)
    recipe_doc = _recipe_document(recipe)
    descriptor = dict(materialization_descriptor)
    snapshot_doc = _as_dict(base_snapshot_document)
    export_receipt: dict[str, Any] = {
        "kind": "aivo.candidate-export-receipt/1",
        "runId": receipt_doc.get("runId"),
        "campaignId": receipt_doc.get("campaignId"),
        "startedAt": started,
    }

    def finish(outcome: str, manifest: dict[str, Any] | None, candidate: dict[str, Any] | None):
        export_receipt.update(
            {
                "outcome": outcome,
                "issues": sorted(dict.fromkeys(issues)),
                "bundleDigest": (manifest or {}).get("bundleDigest"),
                "finishedAt": _now(),
            }
        )
        return CandidateExport(
            outcome,
            sorted(dict.fromkeys(issues)),
            target if outcome == "completed" else None,
            manifest,
            candidate,
            export_receipt,
        )

    if target.exists():
        issues.append(f"output-exists:{target.name}: a candidate bundle is immutable")
        return finish("refused", None, None)
    issues.extend(run_integrity_issues(root, receipt_doc, keyring))
    issues.extend(
        peft_pair_issues(
            root,
            receipt_doc,
            base_snapshot_dir=base_snapshot_dir,
            snapshot_document=snapshot_doc,
        )
    )
    # Lineage: the inputs handed in must be the ones the receipt was signed over.
    if receipt_doc.get("campaignRequestDigest") != request_doc.get("digest"):
        issues.append("campaign-request-not-the-receipts")
    if receipt_doc.get("materializedInputsDigest") != descriptor.get("contentDigest"):
        issues.append("materialization-not-the-receipts")
    if receipt_doc.get("recipeId") != recipe_doc.get("recipeId") or str(
        receipt_doc.get("recipeVersion")
    ) != str(recipe_doc.get("version")):
        issues.append("recipe-not-the-receipts")
    if not _is_digest(receipt_doc.get("baseWeightsDigest")):
        issues.append("receipt-base-weights-digest-missing")
    if not _is_digest(receipt_doc.get("tokenizerDigest")):
        issues.append("receipt-tokenizer-digest-missing")
    resolved_sha = source_sha if _is_sha(source_sha) else None
    if resolved_sha is None and _is_sha(receipt_doc.get("codeCommit")):
        resolved_sha = str(receipt_doc.get("codeCommit"))
    if resolved_sha is None:
        issues.append("source-sha-unresolved: code identity must be a 40-hex commit")
    resolved_image = image_digest if _is_digest(image_digest) else None
    if resolved_image is None and _is_digest(request_doc.get("containerDigest")):
        resolved_image = str(request_doc.get("containerDigest"))
    if resolved_image is None:
        issues.append("image-digest-unresolved: the training image must be digest-pinned")
    if not gpu_profile or not str(gpu_profile).strip():
        issues.append("gpu-profile-unresolved")
    evaluation = dict(evaluation_record) if evaluation_record is not None else None
    if evaluation is None:
        issues.append("evaluation-record-required")
    else:
        issues.extend(evaluation_binding_issues(evaluation, receipt_doc, keyring))
    if keyring is None:
        issues.append("bundle-unsigned: no signing keyring on this host")
        return finish("blocked_real_env", None, None)
    if issues:
        return finish("refused", None, None)
    assert evaluation is not None

    staging = target.parent / f".{target.name}.staging"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    files: dict[str, str] = {}
    try:
        artifact = _as_dict(receipt_doc.get("adapterArtifact"))
        peft_dir = root / PEFT_SUBDIR
        adapter_rel = f"{ADAPTER_DIR}/{ADAPTER_FILENAME}"
        adapter_cfg_rel = f"{ADAPTER_DIR}/{ADAPTER_CONFIG_FILENAME}"
        files[adapter_rel] = _copy_regular(peft_dir / ADAPTER_FILENAME, staging / adapter_rel)
        files[adapter_cfg_rel] = _copy_regular(
            peft_dir / ADAPTER_CONFIG_FILENAME, staging / adapter_cfg_rel
        )
        state_rel = f"{TRAINABLE_STATE_DIR}/{ADAPTER_FILENAME}"
        state_cfg_rel = f"{TRAINABLE_STATE_DIR}/{ADAPTER_CONFIG_FILENAME}"
        files[state_rel] = _copy_regular(
            root / str(artifact.get("file") or ADAPTER_FILENAME), staging / state_rel
        )
        files[state_cfg_rel] = _copy_regular(
            root / str(artifact.get("configFile") or ADAPTER_CONFIG_FILENAME),
            staging / state_cfg_rel,
        )
        files[RECEIPT_FILENAME] = _write_json(staging / RECEIPT_FILENAME, receipt_doc)
        files[EVALUATION_FILENAME] = _write_json(staging / EVALUATION_FILENAME, evaluation)
        files[RECIPE_FILENAME] = _write_json(
            staging / RECIPE_FILENAME,
            {"recipe": recipe_doc, "appliedRecipe": receipt_doc.get("appliedRecipe")},
        )
        files[INPUTS_FILENAME] = _write_json(
            staging / INPUTS_FILENAME,
            {
                "kind": "aivo.candidate-inputs/1",
                "materialization": descriptor,
                "campaignRequest": request_doc,
                "heldOutGroups": receipt_doc.get("heldOutGroups"),
                "preflightDigest": receipt_doc.get("preflightDigest"),
                "pins": receipt_doc.get("pins"),
            },
        )
        files[IDENTITY_FILENAME] = _write_json(
            staging / IDENTITY_FILENAME,
            {
                "kind": "aivo.candidate-identity/1",
                "sourceSha": resolved_sha,
                "imageDigest": resolved_image,
                "gpuProfile": gpu_profile,
                "gpuEvidence": receipt_doc.get("gpuEvidence"),
                "environment": receipt_doc.get("environment"),
                "codeCommit": receipt_doc.get("codeCommit"),
                "containerDigest": receipt_doc.get("containerDigest"),
                "snapshotBinding": receipt_doc.get("snapshotBinding"),
            },
        )
        checkpoints = [dict(c) for c in checkpoint_records]
        files[CHECKPOINTS_FILENAME] = _write_json(
            staging / CHECKPOINTS_FILENAME,
            {
                "kind": "aivo.candidate-checkpoints/1",
                "receiptCheckpoints": list(
                    _as_dict(receipt_doc.get("metrics")).get("checkpoints") or []
                ),
                "persisted": checkpoints,
            },
        )
        files[METRICS_FILENAME] = _write_json(
            staging / METRICS_FILENAME,
            {
                "kind": "aivo.candidate-metrics/1",
                "metrics": receipt_doc.get("metrics"),
                "lossHistory": receipt_doc.get("lossHistory"),
                "stopDecision": receipt_doc.get("stopDecision"),
            },
        )
        base_ref: dict[str, Any] = {
            "weightsDigest": receipt_doc.get("baseWeightsDigest"),
            "tokenizerDigest": receipt_doc.get("tokenizerDigest"),
            "snapshotId": snapshot_doc.get("snapshotId")
            or _as_dict(receipt_doc.get("snapshotBinding")).get("snapshotId"),
            "modelRef": snapshot_doc.get("modelRef") or snapshot_doc.get("repo"),
            "immutableRevision": snapshot_doc.get("immutableRevision")
            or snapshot_doc.get("revision"),
            "approvalState": snapshot_doc.get("approvalState")
            or _as_dict(receipt_doc.get("snapshotBinding")).get("approvalState"),
            "file": BASE_SNAPSHOT_FILENAME,
            "note": "references only — base weights are never copied into a candidate",
        }
        files[BASE_SNAPSHOT_FILENAME] = _write_json(
            staging / BASE_SNAPSHOT_FILENAME,
            {"reference": base_ref, "document": snapshot_doc or None},
        )
        receipt_digest = digest_of({k: v for k, v in receipt_doc.items() if k != "signature"})
        evaluation_digest = digest_of({k: v for k, v in evaluation.items() if k != "signature"})
        peft_config = _read_json(staging / adapter_cfg_rel) or {}
        manifest: dict[str, Any] = {
            "kind": MANIFEST_KIND,
            "bundleFormat": BUNDLE_FORMAT,
            "adapterName": receipt_doc.get("adapterName"),
            "runId": receipt_doc.get("runId"),
            "campaignId": receipt_doc.get("campaignId"),
            "modelId": model_id,
            "modelVersion": model_version,
            "servingAdapter": {
                "format": "peft-lora",
                "loader": SERVING_LOADER,
                "dir": ADAPTER_DIR,
                "file": adapter_rel,
                "sha256": "sha256:" + files[adapter_rel],
                "configFile": adapter_cfg_rel,
                "configSha256": "sha256:" + files[adapter_cfg_rel],
                "targetModules": sorted(_target_modules(peft_config.get("target_modules"))),
                "r": peft_config.get("r"),
                "loraAlpha": peft_config.get("lora_alpha"),
                "mergedIntoBase": False,
            },
            "trainableState": {
                "format": "aivo-adapter-config/1",
                "file": state_rel,
                "sha256": "sha256:" + files[state_rel],
                "configFile": state_cfg_rel,
                "configSha256": "sha256:" + files[state_cfg_rel],
                "receiptBound": True,
            },
            "receipt": {"file": RECEIPT_FILENAME, "kind": RECEIPT_KIND, "digest": receipt_digest},
            "evaluation": {
                "file": EVALUATION_FILENAME,
                "digest": evaluation_digest,
                "status": evaluation.get("status"),
                "suiteVersion": evaluation.get("suiteVersion"),
                "failedCategories": failed_categories(evaluation),
                "blockers": sorted(str(b) for b in evaluation.get("blockers") or []),
                "qualification": evaluation.get("qualification"),
            },
            "base": {k: v for k, v in base_ref.items() if k != "note"},
            "recipe": {
                "file": RECIPE_FILENAME,
                "recipeId": recipe_doc.get("recipeId"),
                "version": recipe_doc.get("version"),
                "digest": digest_of(recipe_doc),
                "hardwareProfile": recipe_doc.get("hardwareProfile"),
            },
            "inputs": {
                "file": INPUTS_FILENAME,
                "materializationDigest": descriptor.get("contentDigest"),
                "campaignRequestDigest": request_doc.get("digest"),
                "datasetReleaseId": descriptor.get("releaseId"),
                "datasetManifestDigest": descriptor.get("datasetManifestDigest"),
            },
            "identity": {
                "file": IDENTITY_FILENAME,
                "sourceSha": resolved_sha,
                "imageDigest": resolved_image,
                "gpuProfile": gpu_profile,
            },
            "checkpoints": {"file": CHECKPOINTS_FILENAME, "persisted": len(checkpoints)},
            "metrics": {"file": METRICS_FILENAME},
            "files": dict(sorted(files.items())),
            "builder": {"id": SIGNER, "version": BUILDER_VERSION},
            "createdAt": started,
        }
        manifest["bundleDigest"] = manifest_body_digest(manifest)
        manifest_hex = _write_json(staging / MANIFEST_FILENAME, manifest)
        signature_doc = {
            "kind": SIGNATURE_KIND,
            "manifestSha256": manifest_hex,
            "bundleDigest": manifest["bundleDigest"],
            "signature": sign_document(manifest, SIGNER, keyring),
        }
        _write_json(staging / SIGNATURE_FILENAME, signature_doc)
        verification = verify_candidate_dir(
            staging, keyring=keyring, expected_bundle_digest=manifest["bundleDigest"]
        )
        if verification:
            raise CandidateRefused([f"self-verification:{i}" for i in verification])
        os.replace(staging, target)
    except SigningRequired as exc:
        shutil.rmtree(staging, ignore_errors=True)
        issues.append(f"bundle-unsigned:{str(exc)[:120]}")
        return finish("blocked_real_env", None, None)
    except CandidateRefused as exc:
        shutil.rmtree(staging, ignore_errors=True)
        issues.extend(exc.issues)
        return finish("refused", None, None)
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise

    candidate: dict[str, Any] = {
        "kind": CANDIDATE_KIND,
        "bundleDigest": manifest["bundleDigest"],
        "adapterDigest": manifest["servingAdapter"]["sha256"],
        "adapterConfigDigest": manifest["servingAdapter"]["configSha256"],
        "baseWeightsDigest": receipt_doc.get("baseWeightsDigest"),
        "tokenizerDigest": receipt_doc.get("tokenizerDigest"),
        "recipeId": recipe_doc.get("recipeId"),
        "recipeVersion": recipe_doc.get("version"),
        "materializationDigest": descriptor.get("contentDigest"),
        "campaignRequestDigest": request_doc.get("digest"),
        "imageDigest": resolved_image,
        "sourceSha": resolved_sha,
        "gpuProfile": str(gpu_profile),
        "remoteKeys": {},
        "evaluation": {
            "status": evaluation.get("status"),
            "scorecardDigest": evaluation_digest,
            "suiteVersion": evaluation.get("suiteVersion"),
            "failedCategories": manifest["evaluation"]["failedCategories"],
            "blockers": manifest["evaluation"]["blockers"],
        },
        "receipts": {"run": receipt_digest, "evaluation": evaluation_digest},
        "remoteVerifiedAt": None,
        "eligible": False,
    }
    return finish("completed", manifest, candidate)


# ── byte-level verification of a bundle directory ─────────────────────


def verify_candidate_dir(
    bundle_dir: str | Path,
    *,
    keyring: SigningKeyring | None,
    expected_bundle_digest: str | None = None,
) -> list[str]:
    """Recompute everything from bytes: every manifest row hashes, no extra
    or missing file, the manifest body digest is ``bundleDigest`` (and the
    pinned one), the signature verifies, the PEFT pair and the receipted
    trainable state are the manifest's, the receipt and evaluation digests
    match their files. Empty = verified."""
    root = Path(bundle_dir)
    manifest = _read_json(root / MANIFEST_FILENAME)
    if not isinstance(manifest, dict):
        return ["manifest-missing-or-unreadable"]
    issues: list[str] = []
    if manifest.get("kind") != MANIFEST_KIND or manifest.get("bundleFormat") != BUNDLE_FORMAT:
        issues.append("manifest-kind")
    if manifest_body_digest(manifest) != manifest.get("bundleDigest"):
        issues.append("bundle-digest-not-the-manifest-body")
    if (
        expected_bundle_digest is not None
        and manifest.get("bundleDigest") != expected_bundle_digest
    ):
        issues.append("bundle-digest-not-the-pinned-one")
    files = _as_dict(manifest.get("files"))
    for rel, expected_hex in sorted(files.items()):
        if ".." in rel.split("/") or rel.startswith("/"):
            issues.append(f"unsafe-path:{rel}")
            continue
        path = root / rel
        if not path.is_file() or path.is_symlink():
            issues.append(f"file-missing:{rel}")
        elif file_sha256_hex(path) != expected_hex:
            issues.append(f"file-digest-mismatch:{rel}")
    present = {
        p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file() or p.is_symlink()
    }
    for extra in sorted(present - set(files) - set(SIDECAR_FILES)):
        issues.append(f"file-extra:{extra}")
    signature_doc = _read_json(root / SIGNATURE_FILENAME)
    if not isinstance(signature_doc, dict) or not isinstance(signature_doc.get("signature"), dict):
        issues.append("bundle-signature-missing")
    else:
        if signature_doc.get("bundleDigest") != manifest.get("bundleDigest"):
            issues.append("bundle-signature-digest-mismatch")
        if signature_doc.get("manifestSha256") != file_sha256_hex(root / MANIFEST_FILENAME):
            issues.append("bundle-signature-manifest-mismatch")
        issues.extend(
            f"bundle-signature:{i}"
            for i in verify_document_signature(manifest, dict(signature_doc["signature"]), keyring)
        )
    serving = _as_dict(manifest.get("servingAdapter"))
    for label, rel_key, digest_key in (
        ("serving-adapter", "file", "sha256"),
        ("serving-adapter-config", "configFile", "configSha256"),
    ):
        rel = str(serving.get(rel_key) or "")
        if rel not in files or "sha256:" + files.get(rel, "") != serving.get(digest_key):
            issues.append(f"{label}-not-in-manifest")
    receipt_doc = _read_json(root / RECEIPT_FILENAME)
    if isinstance(receipt_doc, dict):
        if digest_of({k: v for k, v in receipt_doc.items() if k != "signature"}) != _as_dict(
            manifest.get("receipt")
        ).get("digest"):
            issues.append("receipt-digest-not-the-manifests")
        if receipt_doc.get("status") != "completed" or receipt_doc.get("quarantine"):
            issues.append("receipt-not-a-completed-run")
        issues.extend(f"receipt:{i}" for i in receipt_signature_issues(receipt_doc, keyring))
        state = _as_dict(manifest.get("trainableState"))
        bound = _as_dict(receipt_doc.get("adapterArtifact")).get("sha256")
        if bound != state.get("sha256"):
            issues.append("trainable-state-not-the-receipts")
    else:
        issues.append("receipt-missing-or-unreadable")
    evaluation_doc = _read_json(root / EVALUATION_FILENAME)
    if isinstance(evaluation_doc, dict):
        if digest_of({k: v for k, v in evaluation_doc.items() if k != "signature"}) != _as_dict(
            manifest.get("evaluation")
        ).get("digest"):
            issues.append("evaluation-digest-not-the-manifests")
    else:
        issues.append("evaluation-missing-or-unreadable")
    return sorted(dict.fromkeys(issues))


# ── remote layout, upload, readback verification ──────────────────────


def candidate_object_keys(
    bundle_dir: str | Path, manifest: Mapping[str, Any]
) -> list[tuple[str, str, Path]]:
    """``(name, key, file)`` for every object of a candidate: each bundle
    file under ``export-bundles/{model}/{version}/{sha}/{path}`` (plus the
    two sidecars), the serving PEFT pair and the receipted trainable state
    under ``adapters/{name}/{sha}/{file}``, the run receipt and evaluation
    record under ``receipts/{kind}/{sha}.json``. Every key embeds ITS OWN
    bytes' digest: the store refuses a key whose digest is not the bytes."""
    root = Path(bundle_dir)
    model_id = str(manifest["modelId"])
    version = str(manifest["modelVersion"])
    adapter_name = str(manifest["adapterName"])
    rows: list[tuple[str, str, Path]] = []
    for rel in sorted(_as_dict(manifest.get("files"))):
        path = root / rel
        rows.append(
            (
                f"bundle:{rel}",
                bundle_object_key(model_id, version, file_sha256_hex(path), rel),
                path,
            )
        )
    for sidecar in SIDECAR_FILES:
        path = root / sidecar
        if path.is_file():
            rows.append(
                (
                    f"bundle:{sidecar}",
                    bundle_object_key(model_id, version, file_sha256_hex(path), sidecar),
                    path,
                )
            )
    serving = _as_dict(manifest.get("servingAdapter"))
    state = _as_dict(manifest.get("trainableState"))
    for name, adapter_rel in (
        ("peftAdapter", serving.get("file")),
        ("peftAdapterConfig", serving.get("configFile")),
        ("trainableState", state.get("file")),
        ("trainableStateConfig", state.get("configFile")),
    ):
        path = root / str(adapter_rel)
        rows.append((name, f"adapters/{adapter_name}/{file_sha256_hex(path)}/{path.name}", path))
    receipt_path = root / RECEIPT_FILENAME
    rows.append(
        (
            "runReceipt",
            f"receipts/{RUN_RECEIPT_CLASS}/{file_sha256_hex(receipt_path)}.json",
            receipt_path,
        )
    )
    evaluation_path = root / EVALUATION_FILENAME
    rows.append(
        (
            "evaluation",
            f"receipts/{EVALUATION_RECEIPT_CLASS}/{file_sha256_hex(evaluation_path)}.json",
            evaluation_path,
        )
    )
    return rows


def write_candidate_document(path: str | Path, candidate: Mapping[str, Any]) -> Path:
    target = Path(path)
    _write_json(target, dict(candidate))
    return target


def upload_candidate(
    store: ArtifactStoreLike,
    export: CandidateExport,
    *,
    candidate_document_path: str | Path,
    extra_keys: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    """Put every candidate object through the immutable store (write-once;
    a re-put of identical bytes is idempotent, different bytes are refused
    by the store), then the candidate DOCUMENT itself under
    ``receipts/candidate-bundle/{sha}.json`` — the pointer a reclaiming
    runner reconciles from after a lost completion response. Fills
    ``export.candidate["remoteKeys"]``. ``extra_keys`` are objects the run
    already persisted (checkpoints + sidecar manifests) that the candidate
    must name too. Returns the record (``status`` PASS / FAIL /
    BLOCKED_REAL_ENV)."""
    assert export.bundle_dir is not None and export.manifest is not None
    assert export.candidate is not None
    record: dict[str, Any] = {
        "kind": "aivo.candidate-upload-record/1",
        "store": store.identity(),
        "bundleDigest": export.manifest.get("bundleDigest"),
        "startedAt": _now(),
        "objects": [],
    }
    status = "PASS"
    remote: dict[str, str] = dict(extra_keys or {})
    for name, key, path in candidate_object_keys(export.bundle_dir, export.manifest):
        try:
            result = store.put(key, path)
        except Exception as exc:
            kind = type(exc).__name__
            if kind == "ObjectStoreUnavailable":
                record["objects"].append(
                    {
                        "name": name,
                        "key": key,
                        "status": "BLOCKED_REAL_ENV",
                        "reason": str(exc)[:200],
                    }
                )
                if status != "FAIL":
                    status = "BLOCKED_REAL_ENV"
            else:
                record["objects"].append(
                    {
                        "name": name,
                        "key": key,
                        "status": "FAIL",
                        "reason": f"{kind}: {str(exc)[:200]}",
                    }
                )
                status = "FAIL"
            continue
        record["objects"].append(
            {
                "name": name,
                "key": key,
                "status": "PASS",
                "outcome": result.get("outcome"),
                "sha256": result.get("sha256"),
            }
        )
        remote[name] = key
    if status == "PASS":
        export.candidate["remoteKeys"] = dict(sorted(remote.items()))
        document_path = write_candidate_document(candidate_document_path, export.candidate)
        key = f"receipts/{CANDIDATE_RECEIPT_CLASS}/{file_sha256_hex(document_path)}.json"
        try:
            result = store.put(key, document_path)
        except Exception as exc:
            kind = type(exc).__name__
            status = "BLOCKED_REAL_ENV" if kind == "ObjectStoreUnavailable" else "FAIL"
            record["objects"].append(
                {"name": "candidate", "key": key, "status": status, "reason": str(exc)[:200]}
            )
        else:
            record["objects"].append(
                {
                    "name": "candidate",
                    "key": key,
                    "status": "PASS",
                    "outcome": result.get("outcome"),
                    "sha256": result.get("sha256"),
                }
            )
            remote["candidate"] = key
            export.candidate["remoteKeys"] = dict(sorted(remote.items()))
            write_candidate_document(candidate_document_path, export.candidate)
    record["status"] = status
    record["finishedAt"] = _now()
    return record


def verify_candidate_remote(
    store: ArtifactStoreLike,
    candidate: Mapping[str, Any],
    *,
    scratch_dir: str | Path,
    expected_digests: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    """HEAD and RE-DOWNLOAD every remote key the candidate names and compare
    digests (every key embeds its bytes' sha256; the store refuses a
    readback whose bytes differ, and the digest is recomputed here again).
    ``expected_digests`` (name → ``sha256:…``) pins named objects further —
    the serving pair to the candidate's ``adapterDigest`` /
    ``adapterConfigDigest``. The record's ``verifiedAt`` is set ONLY when
    every object read back clean; the candidate document itself (the
    pre-verification snapshot) is compared on identity, not on the
    instant."""
    scratch = Path(scratch_dir)
    scratch.mkdir(parents=True, exist_ok=True)
    keys = _as_dict(candidate.get("remoteKeys"))
    record: dict[str, Any] = {
        "kind": "aivo.candidate-remote-verification/1",
        "store": store.identity(),
        "bundleDigest": candidate.get("bundleDigest"),
        "startedAt": _now(),
        "objects": [],
        "issues": [],
        "verifiedAt": None,
    }
    if not keys:
        record["issues"].append("candidate-without-remote-keys")
    pinned = dict(expected_digests or {})
    pinned.setdefault("peftAdapter", str(candidate.get("adapterDigest") or ""))
    pinned.setdefault("peftAdapterConfig", str(candidate.get("adapterConfigDigest") or ""))
    for index, (name, key) in enumerate(sorted(keys.items())):
        entry: dict[str, Any] = {"name": name, "key": key}
        try:
            if not store.exists(key):
                entry["status"] = "FAIL"
                entry["reason"] = "object-missing"
                record["issues"].append(f"remote-object-missing:{name}")
                record["objects"].append(entry)
                continue
            dest = scratch / f"{index:03d}-{Path(key).name}"
            result = store.get(key, dest)
            actual = "sha256:" + file_sha256_hex(dest)
            if actual != _embedded_digest(key):
                entry["status"] = "FAIL"
                entry["reason"] = "readback-digest-not-the-key"
                record["issues"].append(f"remote-object-digest-mismatch:{name}")
            elif pinned.get(name) and pinned[name] != actual:
                entry["status"] = "FAIL"
                entry["reason"] = "readback-digest-not-the-candidates"
                record["issues"].append(f"remote-object-not-the-candidates:{name}")
            else:
                entry["status"] = "PASS"
                entry["sha256"] = result.get("sha256") or actual
            dest.unlink(missing_ok=True)
        except Exception as exc:
            kind = type(exc).__name__
            entry["status"] = "BLOCKED_REAL_ENV" if kind == "ObjectStoreUnavailable" else "FAIL"
            entry["reason"] = f"{kind}: {str(exc)[:200]}"
            record["issues"].append(
                f"remote-object-{'unreachable' if kind == 'ObjectStoreUnavailable' else 'refused'}:{name}"
            )
        record["objects"].append(entry)
    statuses = {o.get("status") for o in record["objects"]}
    if record["issues"]:
        record["status"] = "BLOCKED_REAL_ENV" if statuses == {"BLOCKED_REAL_ENV"} else "FAIL"
    else:
        record["status"] = "PASS"
        record["verifiedAt"] = _now()
    record["finishedAt"] = _now()
    return record


def candidate_eligibility_issues(candidate: Mapping[str, Any]) -> list[str]:
    """Twin of ``model_serving_svc.model_program.candidate_eligibility_issues``
    (test-pinned): why a candidate is NOT eligible. Empty = eligible."""
    issues: list[str] = []
    if candidate.get("remoteVerifiedAt") is None:
        issues.append("candidate-not-remote-verified")
    evaluation = _as_dict(candidate.get("evaluation"))
    status = evaluation.get("status")
    if status != "ran":
        issues.append(f"candidate-evaluation-not-run:{status}")
    if evaluation.get("scorecardDigest") is None:
        issues.append("candidate-evaluation-unbound")
    blockers = evaluation.get("blockers") or []
    if blockers:
        issues.append(f"candidate-evaluation-blockers:{len(blockers)}")
    failed = evaluation.get("failedCategories") or []
    if failed:
        issues.append(f"candidate-evaluation-failed-categories:{len(failed)}")
    if not _as_dict(candidate.get("receipts")).get("evaluation"):
        issues.append("candidate-evaluation-receipt-missing")
    return issues


def finalize_eligibility(
    candidate: Mapping[str, Any], verification: Mapping[str, Any]
) -> dict[str, Any]:
    """The candidate with ``remoteVerifiedAt`` taken from a PASS remote
    verification and ``eligible`` DERIVED (never asserted)."""
    out = dict(candidate)
    out["remoteVerifiedAt"] = (
        verification.get("verifiedAt") if verification.get("status") == "PASS" else None
    )
    out["eligible"] = not candidate_eligibility_issues(out)
    return out


__all__ = [
    "ADAPTER_DIR",
    "BUNDLE_FORMAT",
    "CANDIDATE_FILENAME",
    "CANDIDATE_KIND",
    "CANDIDATE_RECEIPT_CLASS",
    "EVALUATION_FILENAME",
    "EVALUATION_RECEIPT_CLASS",
    "MANIFEST_FILENAME",
    "MANIFEST_KIND",
    "RUN_RECEIPT_CLASS",
    "SERVING_LOADER",
    "SIGNATURE_FILENAME",
    "SIGNER",
    "TRAINABLE_STATE_DIR",
    "ArtifactStoreLike",
    "CandidateExport",
    "CandidateRefused",
    "candidate_eligibility_issues",
    "candidate_object_keys",
    "canonical_peft_name",
    "evaluation_binding_issues",
    "failed_categories",
    "finalize_candidate",
    "finalize_eligibility",
    "not_run_evaluation",
    "peft_pair_issues",
    "read_safetensors_header",
    "run_integrity_issues",
    "upload_candidate",
    "verify_candidate_dir",
    "verify_candidate_remote",
    "write_candidate_document",
]
