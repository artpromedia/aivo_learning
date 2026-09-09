"""The immutable runtime bundle builder (CC-35).

A bundle is the COMPLETE serving package for one exact artifact: the
receipt-bound weights (or the separate safetensors adapter plus an
immutable base-snapshot reference), tokenizer/processor files, model and
runtime configuration, prompt/schema/tool versions, the qualification
scorecard, the licence/attribution bundle, an SBOM, a vulnerability record,
a signed provenance statement, a manifest that hashes every file, and a
signature over the manifest. Nothing in it can move: every reference is a
digest or an immutable revision.

Export modes (``EXPORT_MODES``):

* ``qualification`` — the production path. Refused unless the receipt is
  signed AND verifiable here, the CC-34 full-evaluation scorecard is
  present, bound to this artifact and receipt, and ``qualification: PASS``,
  the attribution bundle and every version pin are supplied, the runtime
  posture is approved with a digest-pinned image, the base snapshot (for
  an adapter) is ``approved_for_adaptation`` and nothing is revoked. Only
  this mode can produce a bundle registrable at ``shadow``.
* ``engineering-proof`` — proves the builder on a toy artifact. A tampered
  or unsigned receipt is still refused; a receipt whose key this host does
  not hold is recorded ``BLOCKED_REAL_ENV``; a missing or non-PASS
  scorecard, missing attribution or missing version pins are RECORDED on
  the manifest under ``proofLimitations``. The bundle is registrable at
  ``offline`` only — the verifier recomputes that rule from the manifest
  (``shadow`` cannot be claimed by editing a field).

Every build writes a signed export receipt beside the bundle
(``<bundle>.export-receipt.json``) with the outcome ``completed``,
``refused`` (FAIL) or ``blocked_real_env`` and the complete issue list.
"""

from __future__ import annotations

import json
import os
import platform
import shutil
import sys
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    sign_document,
    verify_document_signature,
)
from aivo_ml.bundle.sbom import build_bundle_sbom, provenance_statement, vulnerability_record
from aivo_ml.bundle.verify import (
    ADAPTER_RECEIPT_KIND,
    BUNDLE_FORMAT,
    BUNDLE_MANIFEST,
    BUNDLE_SIGNATURE,
    BUNDLE_SIGNATURE_KIND,
    SCORECARD_KIND,
    RevocationList,
    digest_of,
    file_sha256_hex,
    manifest_body_digest,
    verify_bundle_dir,
)
from aivo_ml.receipts import SigningKeyring, TrainingReceipt, verify_receipt

EXPORT_MODES: tuple[str, ...] = ("qualification", "engineering-proof")
RUNTIME_KINDS: tuple[str, ...] = ("vllm", "aivo-cpu-runtime")
EXPORT_RECEIPT_KIND = "bundle-export-receipt/1"
BUILDER_ID = "ml/scripts/export_bundle.py"
BUILDER_VERSION = "1"
APPROVED_BASE_STATE = "approved_for_adaptation"
TRAINING_RECEIPT_FILE = "receipt.json"
TRAINING_WEIGHTS_FILE = "model.pt"
SAFETENSORS_WEIGHTS_FILE = "model.safetensors"
TOKENIZER_FILE = "tokenizer.json"
TOKENIZER_PROVENANCE_FILE = "tokenizer.provenance.json"
PROCESSOR_FILES: tuple[str, ...] = ("processor_config.json", "preprocessor_config.json")
ADAPTER_FILE = "adapter_model.safetensors"
ADAPTER_CONFIG_FILE = "adapter_config.json"
ATTRIBUTION_DIR = "attribution"
MAX_ATTRIBUTION_FILES = 64
MAX_ATTRIBUTION_BYTES = 8 * 1024 * 1024
#: Version pins a qualification export must carry (prompt/schema/tool).
REQUIRED_VERSION_KEYS: tuple[str, ...] = ("promptVersions", "schemaVersions", "toolVersions")
_KEY_UNAVAILABLE: frozenset[str] = frozenset(
    {"verification-key-unavailable", "signature-unverifiable: no keyring configured"}
)


def _as_dict(value: Any) -> dict[str, Any]:
    """A JSON object or an empty one — never None, never a non-object."""
    return value if isinstance(value, dict) else {}


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class BundleRefused(ValueError):
    """Fail-closed refusal carrying the complete issue list."""

    def __init__(self, issues: list[str]):
        super().__init__("bundle refused: " + "; ".join(issues))
        self.issues = list(issues)


# ── Candidate discovery ───────────────────────────────────────────────────


@dataclass(frozen=True)
class CandidateFiles:
    """Where a candidate's receipt-bound files live."""

    kind: str
    receipt_path: Path
    weights_path: Path
    tokenizer_path: Path | None
    adapter_config_path: Path | None
    extra_paths: tuple[Path, ...] = ()


def discover_candidate(run_dir: str | Path) -> CandidateFiles:
    """Recognise the two receipted layouts: a training run (``sft/`` or flat
    ``model.pt`` + ``receipt.json`` + ``tokenizer.json``) or a CC-30 adapter
    run (``receipt.json`` of kind ``adapter-run-receipt/1`` +
    ``adapter_model.safetensors`` + ``adapter_config.json``)."""
    root = Path(run_dir)
    if not root.is_dir():
        raise BundleRefused([f"run-dir-missing:{root}"])
    for sub in (root / "sft", root):
        receipt = sub / TRAINING_RECEIPT_FILE
        weights = sub / TRAINING_WEIGHTS_FILE
        if receipt.is_file() and weights.is_file():
            doc = _read_json(receipt)
            if isinstance(doc, dict) and doc.get("kind") == ADAPTER_RECEIPT_KIND:
                continue
            tokenizer = root / TOKENIZER_FILE
            extras = tuple(
                root / name
                for name in (TOKENIZER_PROVENANCE_FILE, *PROCESSOR_FILES)
                if (root / name).is_file()
            )
            return CandidateFiles(
                "training-receipt",
                receipt,
                weights,
                tokenizer if tokenizer.is_file() else None,
                None,
                extras,
            )
    receipt = root / TRAINING_RECEIPT_FILE
    if receipt.is_file():
        doc = _read_json(receipt)
        if isinstance(doc, dict) and doc.get("kind") == ADAPTER_RECEIPT_KIND:
            adapter = root / ADAPTER_FILE
            config = root / ADAPTER_CONFIG_FILE
            if not adapter.is_file() or not config.is_file():
                raise BundleRefused(["adapter-run-without-adapter-artifact"])
            return CandidateFiles("adapter-run-receipt", receipt, adapter, None, config, ())
    raise BundleRefused([f"no-receipted-candidate-in:{root}"])


def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, UnicodeDecodeError):
        return None


# ── Inputs / results ──────────────────────────────────────────────────────


def cpu_runtime_posture(
    *, max_prompt_chars: int = 32_768, max_new_tokens: int = 1024
) -> dict[str, Any]:
    """The posture of ``aivo_ml.runtime`` (the CPU pipeline-proof runtime):
    no remote code, no adapter loading at all, loopback only, no request
    logging, explicit bounds. No container image exists for it, and the
    record says so instead of inventing a digest."""
    return {
        "kind": "aivo-cpu-runtime",
        "trustRemoteCode": False,
        "runtimeLoraUpdatingEnabled": False,
        "egressDisabledAfterInit": True,
        "boundHost": "127.0.0.1",
        "publiclyReachable": False,
        "requestLogging": False,
        "bounds": {"maxPromptChars": max_prompt_chars, "maxNewTokens": max_new_tokens},
        "imageDigest": None,
        "imageDigestNote": "no container image exists for the CPU runtime (bare-host process)",
        "approved": True,
        "issues": [],
    }


@dataclass
class BundleInputs:
    """Everything the builder needs; nothing is discovered from the network."""

    run_dir: Path
    mode: str = "engineering-proof"
    scorecard: dict[str, Any] | None = None
    runtime_posture: dict[str, Any] = field(default_factory=cpu_runtime_posture)
    versions: dict[str, Any] = field(default_factory=dict)
    base_snapshot: dict[str, Any] | None = None
    attribution_dir: Path | None = None
    revocations: RevocationList = field(default_factory=RevocationList)
    code_sha: str = "unknown"
    container_digest: str = "not-recorded:bare-host-run"
    builder_id: str = BUILDER_ID
    #: Pinned generation defaults carried into the bundle (recorded, not enforced here).
    generation_defaults: dict[str, Any] = field(default_factory=dict)


@dataclass
class BundleBuildResult:
    outcome: str
    issues: list[str]
    bundle_dir: Path | None
    manifest: dict[str, Any] | None
    export_receipt: dict[str, Any]
    proof_limitations: list[str] = field(default_factory=list)

    @property
    def completed(self) -> bool:
        return self.outcome == "completed"


# ── Receipt / scorecard verification (builder side) ───────────────────────


def _classify(issues: list[str]) -> tuple[list[str], list[str]]:
    hard = [
        i for i in issues if i not in _KEY_UNAVAILABLE and not i.startswith("unknown-key-version")
    ]
    return hard, [i for i in issues if i not in hard]


def verify_candidate_receipt(
    candidate: CandidateFiles, keyring: SigningKeyring | None
) -> tuple[dict[str, Any], str, str, list[str], list[str]]:
    """``(receipt, receipt_digest, artifact_digest, hard_issues, blocked_issues)``.
    The artifact digest is RECOMPUTED from the weights file and must equal
    what the receipt binds."""
    doc = _read_json(candidate.receipt_path)
    if not isinstance(doc, dict):
        raise BundleRefused(["receipt-unreadable"])
    body = {k: v for k, v in doc.items() if k != "signature"}
    receipt_digest = digest_of(body)
    hard: list[str] = []
    blocked: list[str] = []
    if not doc.get("signature"):
        raise BundleRefused(["receipt-unsigned: refusing to bundle an unsigned receipt"])
    actual = "sha256:" + file_sha256_hex(candidate.weights_path)
    if candidate.kind == "training-receipt":
        try:
            parsed = TrainingReceipt.from_dict(doc)
        except (TypeError, ValueError) as exc:
            raise BundleRefused([f"receipt-malformed:{type(exc).__name__}"]) from None
        h, b = _classify(verify_receipt(parsed, keyring))
        hard.extend(f"receipt:{i}" for i in h)
        blocked.extend(f"receipt:{i}" for i in b)
        if parsed.artifact_digest != actual:
            hard.append(
                f"receipt-artifact-digest-mismatch: receipt binds {parsed.artifact_digest}, "
                f"weights hash to {actual}"
            )
        return doc, receipt_digest, parsed.artifact_digest, hard, blocked
    if doc.get("kind") != ADAPTER_RECEIPT_KIND:
        raise BundleRefused([f"receipt-kind-unknown:{doc.get('kind')!r}"])
    if doc.get("status") != "completed":
        hard.append(f"receipt:run-not-completed:{doc.get('status')}")
    h, b = _classify(verify_document_signature(body, dict(doc["signature"]), keyring))
    hard.extend(f"receipt:{i}" for i in h)
    blocked.extend(f"receipt:{i}" for i in b)
    artifact = _as_dict(doc.get("adapterArtifact"))
    bound = str(artifact.get("sha256") or "") if isinstance(artifact, dict) else ""
    if bound != actual:
        hard.append(
            f"receipt-artifact-digest-mismatch: receipt binds {bound!r}, adapter is {actual}"
        )
    if isinstance(artifact, dict) and artifact.get("mergedIntoBase"):
        hard.append("adapter-merged-into-base: only a separate adapter is bundled")
    if candidate.adapter_config_path is not None:
        config_actual = "sha256:" + file_sha256_hex(candidate.adapter_config_path)
        if isinstance(artifact, dict) and artifact.get("configSha256") != config_actual:
            hard.append("adapter-config-digest-mismatch")
    return doc, receipt_digest, bound, hard, blocked


def scorecard_binding_issues(
    scorecard: dict[str, Any], *, artifact_digest: str, receipt_digest: str, receipt_kind: str
) -> list[str]:
    """Why a CC-34 scorecard does NOT describe this exact candidate."""
    issues: list[str] = []
    if scorecard.get("kind") != SCORECARD_KIND:
        issues.append(f"scorecard-kind-unknown:{scorecard.get('kind')!r}")
        return issues
    manifest = _as_dict(scorecard.get("manifest"))
    candidate = _as_dict(manifest.get("candidate"))
    if candidate.get("artifactDigest") != artifact_digest:
        issues.append("scorecard-not-for-this-artifact")
    if candidate.get("receiptKind") != receipt_kind:
        issues.append(f"scorecard-receipt-kind-mismatch:{candidate.get('receiptKind')!r}")
    rv = _as_dict(manifest.get("receiptVerification"))
    if not isinstance(rv, dict) or rv.get("receiptDigest") != receipt_digest:
        issues.append("scorecard-not-bound-to-this-receipt")
    if scorecard.get("qualification") not in ("PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV"):
        issues.append(f"scorecard-status-unknown:{scorecard.get('qualification')!r}")
    if not scorecard.get("scorecardId"):
        issues.append("scorecard-id-missing")
    try:
        from aivo_ml.evals.qualification.decision import scorecard_privacy_issues

        leaks = scorecard_privacy_issues(scorecard)
    except ImportError:  # pragma: no cover - the evals package ships with ml
        leaks = []
    issues.extend(f"scorecard-leaks:{leak}" for leak in leaks[:8])
    return issues


# ── Build ─────────────────────────────────────────────────────────────────


def _copy_regular(source: Path, target: Path) -> str:
    if source.is_symlink() or not source.is_file():
        raise BundleRefused([f"source-not-a-regular-file:{source.name}"])
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)
    return file_sha256_hex(target)


def _write_json(target: Path, payload: Any) -> str:
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return file_sha256_hex(target)


def _model_config_from_checkpoint(
    weights: Path, artifact_digest: str
) -> tuple[dict[str, Any] | None, dict[str, Any] | None, str | None]:
    """``(config, state_dict, blocker)`` from the digest-verified,
    weights-only checkpoint; a missing torch is a blocker, not a guess."""
    try:
        from aivo_ml.checkpoints import load_payload
    except ImportError as exc:  # pragma: no cover - torch missing
        return None, None, f"model-config-unavailable:torch-missing:{exc}"
    try:
        payload = load_payload(weights, artifact_digest)
    except Exception as exc:  # the loader's own refusal IS the finding
        return None, None, f"checkpoint-refused:{type(exc).__name__}:{str(exc)[:160]}"
    config = payload.get("config")
    state = payload.get("model")
    if not isinstance(config, dict) or not config:
        return None, None, "checkpoint-carries-no-model-config"
    if not isinstance(state, dict) or not state:
        return dict(config), None, "checkpoint-carries-no-model-state"
    return dict(config), dict(state), None


def _convert_to_safetensors(state: dict[str, Any], target: Path) -> tuple[str | None, str | None]:
    """``(sha256hex, blocker)`` — the preferred runtime weight format."""
    try:
        from safetensors.torch import save_file
    except ImportError as exc:
        return None, f"safetensors-unavailable:{exc}"
    try:
        save_file(
            {k: v.detach().cpu().clone().contiguous() for k, v in state.items()},
            str(target),
            metadata={"format": "pt", "aivo": "runtime-bundle/2"},
        )
    except Exception as exc:
        return None, f"safetensors-conversion-failed:{type(exc).__name__}"
    return file_sha256_hex(target), None


def _tokenizer_record(
    candidate: CandidateFiles, receipt: dict[str, Any], staging: Path, files: dict[str, str]
) -> tuple[dict[str, Any], list[str]]:
    issues: list[str] = []
    if candidate.tokenizer_path is None:
        if candidate.kind == "adapter-run-receipt":
            return {"source": "base-snapshot", "file": None}, issues
        issues.append("tokenizer-missing:tokenizer.json")
        return {"source": "missing", "file": None}, issues
    files[TOKENIZER_FILE] = _copy_regular(candidate.tokenizer_path, staging / TOKENIZER_FILE)
    record: dict[str, Any] = {
        "source": "bundle",
        "file": TOKENIZER_FILE,
        "sha256": files[TOKENIZER_FILE],
    }
    expected = (_as_dict(receipt.get("inputs"))).get("tokenizer_digest")
    try:
        from aivo_ml.tokenizer.bpe import BpeTokenizer

        actual = BpeTokenizer.load(staging / TOKENIZER_FILE).digest()
        record["contentDigest"] = actual
        if expected and actual != expected:
            issues.append("tokenizer-not-the-receipts: content digest differs from the receipt")
    except Exception as exc:
        issues.append(f"tokenizer-unreadable:{type(exc).__name__}")
    for extra in candidate.extra_paths:
        files[extra.name] = _copy_regular(extra, staging / extra.name)
    record["extraFiles"] = [p.name for p in candidate.extra_paths]
    return record, issues


def _attribution_record(
    attribution_dir: Path | None, receipt: dict[str, Any], staging: Path, files: dict[str, str]
) -> tuple[dict[str, Any], list[str]]:
    inputs = _as_dict(receipt.get("inputs"))
    summary: dict[str, Any] = {
        "kind": "bundle-attribution/1",
        "baseModel": inputs.get("base_model") or receipt.get("baseSnapshotId"),
        "baseModelLicense": inputs.get("base_model_license") or receipt.get("baseModelLicense"),
        "corpusManifestDigest": inputs.get("corpus_manifest_digest")
        or receipt.get("datasetManifestDigest"),
        "dataOrigin": inputs.get("data_origin") or receipt.get("dataOrigin"),
        "files": [],
    }
    if attribution_dir is None:
        return {"status": "absent"}, ["attribution-bundle-missing"]
    root = Path(attribution_dir)
    if not root.is_dir():
        return {"status": "absent"}, [f"attribution-dir-missing:{root}"]
    copied: list[str] = []
    total = 0
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            return {"status": "absent"}, [f"attribution-symlink-refused:{path.name}"]
        if not path.is_file():
            continue
        rel = path.relative_to(root).as_posix()
        if len(copied) >= MAX_ATTRIBUTION_FILES:
            return {"status": "absent"}, ["attribution-too-many-files"]
        total += path.stat().st_size
        if total > MAX_ATTRIBUTION_BYTES:
            return {"status": "absent"}, ["attribution-too-large"]
        target_rel = f"{ATTRIBUTION_DIR}/{rel}"
        files[target_rel] = _copy_regular(path, staging / target_rel)
        copied.append(target_rel)
    if not copied:
        return {"status": "absent"}, ["attribution-dir-empty"]
    summary["files"] = copied
    index_rel = f"{ATTRIBUTION_DIR}/attribution.json"
    files[index_rel] = _write_json(staging / index_rel, summary)
    return {"status": "present", "dir": ATTRIBUTION_DIR, "index": index_rel, "files": copied}, []


def _versions_document(
    inputs: BundleInputs, scorecard: dict[str, Any] | None
) -> tuple[dict[str, Any], list[str]]:
    manifest = (scorecard or {}).get("manifest") if scorecard else None
    manifest = manifest if isinstance(manifest, dict) else {}
    doc: dict[str, Any] = {
        "kind": "bundle-versions/1",
        "promptVersions": dict(_as_dict(inputs.versions.get("promptVersions"))),
        "schemaVersions": dict(_as_dict(inputs.versions.get("schemaVersions"))),
        "toolVersions": dict(_as_dict(inputs.versions.get("toolVersions"))),
        "evalSuiteVersion": manifest.get("suiteVersion"),
        "packVersions": dict(_as_dict(manifest.get("packVersions"))),
        "scorecardPromptVersions": dict(_as_dict(manifest.get("promptVersions"))),
        "scorecardPromptDigests": dict(_as_dict(manifest.get("promptDigests"))),
        "generationDefaults": dict(inputs.generation_defaults),
    }
    missing = [key for key in REQUIRED_VERSION_KEYS if not doc[key]]
    return doc, [f"versions-missing:{key}" for key in missing]


def _base_snapshot_ref(
    inputs: BundleInputs,
    candidate: CandidateFiles,
    receipt: dict[str, Any],
    staging: Path,
    files: dict[str, str],
) -> tuple[dict[str, Any] | None, list[str]]:
    doc = inputs.base_snapshot
    if doc is None:
        if candidate.kind == "adapter-run-receipt":
            return None, ["base-snapshot-missing: an adapter bundle needs its immutable base ref"]
        return None, []
    issues: list[str] = []
    ref = {
        "snapshotId": doc.get("snapshotId"),
        "weightsDigest": doc.get("weightsDigest"),
        # The canonical snapshot document emits `immutableRevision`
        # (aivo_ml.acquisition.service, scripts/acquire_base_model.py) — the
        # signed CC-29 approval carries that key and no `revision` at all, so
        # reading `revision` alone refused EVERY adapter bundle built from a
        # real approved base with `base-snapshot-missing-field:revision`.
        # `revision` stays accepted for older hand-written documents.
        "revision": doc.get("immutableRevision") or doc.get("revision"),
        "provider": doc.get("provider"),
        "modelRef": doc.get("modelRef") or doc.get("repo"),
        "approvalState": doc.get("approvalState"),
        "fileManifestDigest": doc.get("fileManifestDigest"),
        "file": "base_snapshot.json",
    }
    for key in ("snapshotId", "weightsDigest", "revision"):
        if not ref.get(key):
            issues.append(f"base-snapshot-missing-field:{key}")
    if ref.get("approvalState") != APPROVED_BASE_STATE:
        issues.append(f"base-snapshot-not-approved:{ref.get('approvalState')}")
    for key in ("snapshotId", "weightsDigest"):
        value = str(ref.get(key) or "")
        if value and value in inputs.revocations.base_snapshots:
            issues.append(f"revoked:base:{value}")
    bound = receipt.get("baseSnapshotId") or receipt.get("baseWeightsDigest")
    if bound and bound not in (ref.get("snapshotId"), ref.get("weightsDigest")):
        issues.append("base-snapshot-not-the-receipts")
    files["base_snapshot.json"] = _write_json(staging / "base_snapshot.json", doc)
    return ref, issues


def build_bundle(
    inputs: BundleInputs,
    output_dir: str | Path,
    *,
    keyring: SigningKeyring | None = None,
    now: str | None = None,
) -> BundleBuildResult:
    """Build, sign and self-verify one bundle. Never leaves a partial bundle:
    the tree is staged beside the target and renamed into place only after
    the manifest verified from bytes."""
    started = now or _now()
    invocation = uuid.uuid4().hex
    target = Path(output_dir)
    receipt_path = target.parent / f"{target.name}.export-receipt.json"
    issues: list[str] = []
    blocked: list[str] = []
    limitations: list[str] = []

    def finish(outcome: str, manifest: dict[str, Any] | None) -> BundleBuildResult:
        receipt = {
            "kind": EXPORT_RECEIPT_KIND,
            "outcome": outcome,
            "mode": inputs.mode,
            "runDir": str(inputs.run_dir),
            "bundleDir": str(target) if outcome == "completed" else None,
            "bundleDigest": (manifest or {}).get("bundleDigest"),
            "artifactDigest": (manifest or {}).get("artifactDigest"),
            "receiptDigest": (manifest or {}).get("receiptDigest"),
            "scorecardDigest": ((manifest or {}).get("qualification") or {}).get("scorecardDigest"),
            "registrableStages": list((manifest or {}).get("registrableStages") or []),
            "issues": list(issues),
            "blocked": list(blocked),
            "proofLimitations": list(limitations),
            "builder": {"id": inputs.builder_id, "version": BUILDER_VERSION},
            "codeSha": inputs.code_sha,
            "containerDigest": inputs.container_digest,
            "invocationId": invocation,
            "startedAt": started,
            "finishedAt": _now(),
        }
        try:
            receipt["signature"] = sign_document(dict(receipt), inputs.builder_id, keyring)
        except SigningRequired:
            receipt["signature"] = None
            receipt["signatureStatus"] = "BLOCKED_REAL_ENV"
        receipt_path.parent.mkdir(parents=True, exist_ok=True)
        receipt_path.write_text(
            json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        return BundleBuildResult(
            outcome,
            list(issues),
            target if outcome == "completed" else None,
            manifest,
            receipt,
            list(limitations),
        )

    if inputs.mode not in EXPORT_MODES:
        issues.append(f"export-mode-unknown:{inputs.mode!r}")
        return finish("refused", None)
    qualification_mode = inputs.mode == "qualification"
    if target.exists():
        issues.append(f"output-exists:{target}: a bundle is immutable; export to a new directory")
        return finish("refused", None)

    # 1. candidate + receipt ---------------------------------------------------
    try:
        candidate = discover_candidate(inputs.run_dir)
        receipt, receipt_digest, artifact_digest, hard, env = verify_candidate_receipt(
            candidate, keyring
        )
    except BundleRefused as exc:
        issues.extend(exc.issues)
        return finish("refused", None)
    issues.extend(hard)
    receipt_status = "PASS"
    if env:
        receipt_status = "BLOCKED_REAL_ENV"
        if qualification_mode:
            blocked.extend(env)
        else:
            limitations.extend(env)
    if hard:
        return finish("refused", None)
    if artifact_digest in inputs.revocations.artifact_digests:
        issues.append(f"revoked:artifact:{artifact_digest}")
        return finish("refused", None)
    model_id = str(receipt.get("modelId") or receipt.get("familyMember") or "")
    model_version = str(receipt.get("modelVersion") or "")
    track = receipt.get("track") or ("track-a" if candidate.kind == "adapter-run-receipt" else None)
    if not model_id or not model_version:
        issues.append("receipt-missing-model-identity")
        return finish("refused", None)

    # 2. scorecard -------------------------------------------------------------
    scorecard = inputs.scorecard
    qualification: dict[str, Any]
    if scorecard is None:
        qualification = {"status": "NOT_APPLICABLE", "reason": "no scorecard supplied"}
        if qualification_mode:
            issues.append("scorecard-required: qualification export needs the CC-34 scorecard")
        else:
            limitations.append("no-scorecard: export is an engineering proof, offline-only")
    else:
        sc_issues = scorecard_binding_issues(
            scorecard,
            artifact_digest=artifact_digest,
            receipt_digest=receipt_digest,
            receipt_kind=candidate.kind,
        )
        issues.extend(sc_issues)
        status = str(scorecard.get("qualification"))
        sc_manifest = _as_dict(scorecard.get("manifest"))
        qualification = {
            "status": status,
            "scorecardId": scorecard.get("scorecardId"),
            "scorecardDigest": digest_of(scorecard),
            "scorecardFile": "scorecard.json",
            "manifestDigest": scorecard.get("manifestDigest"),
            "mode": sc_manifest.get("mode"),
            "evaluatedAt": scorecard.get("evaluatedAt"),
            "blockers": len(scorecard.get("blockers") or []),
        }
        if qualification_mode:
            if status != "PASS":
                issues.append(f"scorecard-not-passing:{status}")
            if sc_manifest.get("mode") != "qualification":
                issues.append(f"scorecard-mode-not-qualification:{sc_manifest.get('mode')}")
        elif status != "PASS":
            limitations.append(f"scorecard-{status}: the candidate is not qualified")
    if qualification_mode and receipt_status != "PASS":
        issues.append("receipt-not-verifiable-here: qualification export needs the receipt key")
    if issues:
        return finish("refused", None)

    # 3. stage the tree ------------------------------------------------------------
    staging = target.parent / f".{target.name}.staging-{invocation[:8]}"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    files: dict[str, str] = {}
    try:
        files[TRAINING_RECEIPT_FILE] = _write_json(staging / TRAINING_RECEIPT_FILE, receipt)
        weights: dict[str, Any]
        model_config: dict[str, Any] | None = None
        if candidate.kind == "training-receipt":
            files[TRAINING_WEIGHTS_FILE] = _copy_regular(
                candidate.weights_path, staging / TRAINING_WEIGHTS_FILE
            )
            weights = {"receiptBoundFile": TRAINING_WEIGHTS_FILE, "format": "torch-weights-only"}
            model_config, state, blocker = _model_config_from_checkpoint(
                staging / TRAINING_WEIGHTS_FILE, artifact_digest
            )
            if blocker is not None:
                if blocker.startswith("checkpoint-"):
                    issues.append(blocker)
                elif qualification_mode:
                    blocked.append(blocker)
                else:
                    limitations.append(blocker)
            weights["safetensorsFile"] = None
            if state is not None:
                st_hex, st_blocker = _convert_to_safetensors(
                    state, staging / SAFETENSORS_WEIGHTS_FILE
                )
                if st_hex is not None:
                    files[SAFETENSORS_WEIGHTS_FILE] = st_hex
                    weights["safetensorsFile"] = SAFETENSORS_WEIGHTS_FILE
                    weights["safetensorsDigest"] = "sha256:" + st_hex
                    weights["conversion"] = {
                        "from": TRAINING_WEIGHTS_FILE,
                        "tensorCount": len(state),
                        "status": "PASS",
                    }
                else:
                    weights["conversion"] = {"from": TRAINING_WEIGHTS_FILE, "status": st_blocker}
                    (blocked if qualification_mode else limitations).append(str(st_blocker))
            if (
                qualification_mode
                and inputs.runtime_posture.get("kind") == "vllm"
                and not weights.get("safetensorsFile")
            ):
                issues.append("vllm-runtime-requires-safetensors-weights")
        else:
            adapter_rel = f"adapter/{ADAPTER_FILE}"
            config_rel = f"adapter/{ADAPTER_CONFIG_FILE}"
            files[adapter_rel] = _copy_regular(candidate.weights_path, staging / adapter_rel)
            assert candidate.adapter_config_path is not None  # discover_candidate guarantees it
            files[config_rel] = _copy_regular(candidate.adapter_config_path, staging / config_rel)
            adapter_config = _read_json(staging / config_rel) or {}
            weights = {
                "receiptBoundFile": adapter_rel,
                "format": "safetensors",
                "adapterConfigFile": config_rel,
                "adapterName": adapter_config.get("adapterName") or receipt.get("adapterName"),
                "mergedIntoBase": False,
                "safetensorsFile": adapter_rel,
            }
            model_config = {
                "adapter": adapter_config.get("kind"),
                "loraR": adapter_config.get("loraR"),
            }

        tokenizer, tok_issues = _tokenizer_record(candidate, receipt, staging, files)
        issues.extend(tok_issues)
        base_ref, base_issues = _base_snapshot_ref(inputs, candidate, receipt, staging, files)
        issues.extend(base_issues)
        attribution, attr_issues = _attribution_record(
            inputs.attribution_dir, receipt, staging, files
        )
        if attr_issues:
            (issues if qualification_mode else limitations).extend(attr_issues)
        versions_doc, version_issues = _versions_document(inputs, scorecard)
        if version_issues:
            (issues if qualification_mode else limitations).extend(version_issues)
        files["versions.json"] = _write_json(staging / "versions.json", versions_doc)

        posture = dict(inputs.runtime_posture)
        runtime_kind = str(posture.get("kind") or "")
        if runtime_kind not in RUNTIME_KINDS:
            issues.append(f"runtime-kind-unknown:{runtime_kind!r}")
        if posture.get("approved") is not True or posture.get("issues"):
            issues.append(
                "runtime-posture-not-approved:" + ";".join(map(str, posture.get("issues") or []))
            )
        if posture.get("trustRemoteCode") is not False:
            issues.append("runtime-trust-remote-code-not-false")
        if posture.get("runtimeLoraUpdatingEnabled") is not False:
            issues.append("runtime-lora-updating-not-disabled")
        if posture.get("egressDisabledAfterInit") is not True:
            issues.append("runtime-egress-not-disabled")
        if runtime_kind == "vllm" and not str(posture.get("imageDigest") or "").startswith(
            "sha256:"
        ):
            (issues if qualification_mode else limitations).append(
                "runtime-image-not-digest-pinned"
            )
        files["runtime_config.json"] = _write_json(staging / "runtime_config.json", posture)
        if model_config is not None:
            files["model_config.json"] = _write_json(staging / "model_config.json", model_config)
        if scorecard is not None:
            files["scorecard.json"] = _write_json(staging / "scorecard.json", scorecard)

        if issues:
            raise BundleRefused(issues)

        # 4. SBOM / vulnerability / provenance ------------------------------------------
        inventory_rows = [
            {"path": rel, "sha256": hexdigest, "byteSize": (staging / rel).stat().st_size}
            for rel, hexdigest in sorted(files.items())
        ]
        sbom_doc, sbom_tool = build_bundle_sbom(
            staging, inventory_rows, model_id, model_version, started
        )
        files["sbom.json"] = _write_json(staging / "sbom.json", sbom_doc)
        vuln = vulnerability_record(staging / "sbom.json", started)
        files["vulnerability.json"] = _write_json(staging / "vulnerability.json", vuln)
        if vuln.get("status") == "FAIL":
            raise BundleRefused(["vulnerability-scan-failed"])
        if vuln.get("status") != "PASS":
            (blocked if qualification_mode else limitations).append(
                f"vulnerability-scan:{vuln.get('status')}"
            )
        materials = [
            {"name": "training-receipt", "digest": {"sha256": receipt_digest.split(":")[1]}},
            {"name": "tokenizer", "digest": {"sha256": files.get(TOKENIZER_FILE, "")}}
            if TOKENIZER_FILE in files
            else {"name": "tokenizer", "uri": "base-snapshot"},
            {"name": "builder-code", "digest": {"gitCommit": inputs.code_sha}},
            {"name": "builder-container", "uri": inputs.container_digest},
        ]
        if scorecard is not None:
            materials.append(
                {
                    "name": "full-evaluation-scorecard",
                    "digest": {"sha256": qualification["scorecardDigest"].split(":")[1]},
                }
            )
        if base_ref is not None:
            materials.append(
                {
                    "name": "base-snapshot",
                    "uri": str(base_ref.get("snapshotId")),
                    "digest": {"sha256": str(base_ref.get("weightsDigest") or "").split(":")[-1]},
                }
            )
        subjects = [{"name": rel, "sha256": hexdigest} for rel, hexdigest in sorted(files.items())]
        provenance = provenance_statement(
            subjects=subjects,
            materials=materials,
            builder_id=inputs.builder_id,
            invocation_id=invocation,
            started_on=started,
            finished_on=_now(),
            code_sha=inputs.code_sha,
            container_digest=inputs.container_digest,
            export_mode=inputs.mode,
            keyring=keyring,
        )
        files["provenance.json"] = _write_json(staging / "provenance.json", provenance)
        if provenance.get("signatureStatus") != "PASS":
            (blocked if qualification_mode else limitations).append("provenance-unsigned")

        # 5. manifest ------------------------------------------------------------------------
        registrable = ["offline"]
        if qualification_mode and qualification.get("status") == "PASS":
            registrable.append("shadow")
        manifest: dict[str, Any] = {
            "bundleFormat": BUNDLE_FORMAT,
            "modelId": model_id,
            "modelVersion": model_version,
            "track": track,
            "artifactDigest": artifact_digest,
            "receiptKind": candidate.kind,
            "receiptFile": TRAINING_RECEIPT_FILE,
            "receiptDigest": receipt_digest,
            "receiptVerification": {"status": receipt_status, "issues": list(env)},
            "exportMode": inputs.mode,
            "registrableStages": registrable,
            "qualification": qualification,
            "weights": weights,
            "baseSnapshot": base_ref,
            "tokenizer": tokenizer,
            "modelConfig": model_config or {},
            "runtime": {
                "kind": runtime_kind,
                "postureFile": "runtime_config.json",
                "postureDigest": digest_of(posture),
                "imageDigest": posture.get("imageDigest"),
                "trustRemoteCode": False,
                "runtimeLoraUpdatingEnabled": False,
                "egressDisabledAfterInit": True,
                "bounds": dict(_as_dict(posture.get("bounds"))),
            },
            "versions": {
                "file": "versions.json",
                "digest": digest_of(versions_doc),
                "promptVersions": versions_doc["promptVersions"],
                "schemaVersions": versions_doc["schemaVersions"],
                "toolVersions": versions_doc["toolVersions"],
                "evalSuiteVersion": versions_doc["evalSuiteVersion"],
            },
            "attribution": attribution,
            "sbom": {
                "file": "sbom.json",
                "sha256": files["sbom.json"],
                "kind": sbom_tool["kind"],
                "fullSbom": sbom_tool["fullSbom"],
                "tool": sbom_tool,
            },
            "provenance": {
                "file": "provenance.json",
                "sha256": files["provenance.json"],
                "signed": provenance.get("signatureStatus") == "PASS",
            },
            "vulnerability": {
                "file": "vulnerability.json",
                "sha256": files["vulnerability.json"],
                "status": vuln.get("status"),
            },
            "files": dict(sorted(files.items())),
            "codeSha": inputs.code_sha,
            "containerDigest": inputs.container_digest,
            "builder": {"id": inputs.builder_id, "version": BUILDER_VERSION},
            "environment": {"python": sys.version.split()[0], "platform": platform.platform()},
            "createdAt": started,
            "proofLimitations": sorted(set(limitations)),
        }
        manifest["bundleDigest"] = manifest_body_digest(manifest)
        manifest_hex = _write_json(staging / BUNDLE_MANIFEST, manifest)
        signature_doc: dict[str, Any] = {
            "kind": BUNDLE_SIGNATURE_KIND,
            "manifestSha256": manifest_hex,
            "bundleDigest": manifest["bundleDigest"],
        }
        try:
            signature_doc["signature"] = sign_document(manifest, inputs.builder_id, keyring)
            signature_doc["status"] = "PASS"
        except SigningRequired:
            signature_doc["signature"] = None
            signature_doc["status"] = "BLOCKED_REAL_ENV"
            signature_doc["operatorCommand"] = (
                "export AIVO_TRAINING_RECEIPT_KEY_V<N>=… && python ml/scripts/export_bundle.py "
                f"sign --bundle {target}"
            )
            blocked.append("bundle-unsigned: no AIVO_TRAINING_RECEIPT_KEY_V<N> on this host")
        _write_json(staging / BUNDLE_SIGNATURE, signature_doc)

        # 6. self-verify from bytes BEFORE the bundle exists at its final path -------------
        verification = verify_bundle_dir(
            staging,
            keyring=keyring,
            expected_bundle_digest=manifest["bundleDigest"],
            revocations=inputs.revocations,
            require_signature=False,
        )
        if verification.issues:
            raise BundleRefused([f"self-verification:{i}" for i in verification.issues])
        os.replace(staging, target)
    except BundleRefused as exc:
        shutil.rmtree(staging, ignore_errors=True)
        for issue in exc.issues:
            if issue not in issues:
                issues.append(issue)
        return finish("refused", None)
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise

    outcome = "blocked_real_env" if (qualification_mode and blocked) else "completed"
    if outcome == "blocked_real_env":
        # A qualification bundle that cannot be signed/verified here is not a
        # deliverable: leave the bytes for inspection, report the block.
        return finish(outcome, manifest)
    return finish("completed", manifest)


__all__ = [
    "APPROVED_BASE_STATE",
    "BUILDER_ID",
    "BUILDER_VERSION",
    "EXPORT_MODES",
    "EXPORT_RECEIPT_KIND",
    "REQUIRED_VERSION_KEYS",
    "RUNTIME_KINDS",
    "BundleBuildResult",
    "BundleInputs",
    "BundleRefused",
    "CandidateFiles",
    "build_bundle",
    "cpu_runtime_posture",
    "discover_candidate",
    "scorecard_binding_issues",
    "verify_candidate_receipt",
]
