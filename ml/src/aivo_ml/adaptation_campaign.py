"""The governed QLoRA adaptation campaign job (C07).

``aivo_ml.campaign`` claims a campaign and dispatches on its ``job_kind``;
this module is the ``qlora-adaptation`` job: ONE durable, recoverable
execution of the governed QLoRA envelope (``aivo_ml.training.qlora.run_qlora``
— the same admission, sealed inputs, closed recipe, signed campaign scope
and instrumented loop the CLI runs) under the campaign service's lease,
with everything the CLI stopped short of:

* **progress** — every phase (admitted → materializing → running →
  training-completed → upload-pending → evaluating → candidate-ready /
  evaluation-failed; interrupted on preemption) rides on the heartbeat as
  the ``aivo.campaign-progress/1`` document the service validates and
  stores;
* **remote checkpoints on the plan's cadence** — the loop's
  ``on_checkpoint`` hook persists every checkpoint AND its sidecar manifest
  under ``checkpoints/{campaign}/{run}/step-{n}/{sha}/…`` with a readback
  hash, and records the last VERIFIED one on the progress document — the
  resume identity is (campaign id, run id, that remote checkpoint);
* **suspend on SIGTERM** — the loop writes its cancellation checkpoint,
  the hook persists it, the campaign is suspended with the checkpoint
  reference and becomes claimable again;
* **resume from REMOTE data** — a re-claim after a Pod recreate downloads
  the recorded checkpoint + manifest, verifies their digests and hands the
  loop ``resume_from``; local files are never trusted after a recreate;
* **candidate export** — the completed run becomes an immutable candidate
  bundle (``aivo_ml.training.candidate``): the canonical PEFT pair the
  serving loader consumes (a missing PEFT config or a base / adapter pair
  that disagrees with the receipt refuses), the receipted trainable state,
  base + tokenizer references, recipe, admitted inputs, code / image / GPU
  identity, checkpoint sidecars, metrics, the signed run receipt and the
  signed evaluation record — uploaded, then EVERY remote object is read
  back and compared before the candidate may be ``candidate-ready``;
* **evaluation on the exported artifact** — the pinned held-out suite runs
  against the PEFT pair reloaded from the exported files (what will be
  served), bound to the run receipt; a host that cannot load it records an
  honest ``not_run`` and the candidate stays ineligible;
* **idempotent completion** — a lost ``complete`` response is reconciled
  on the next claim from the candidate document the run uploaded
  (re-verify remote objects, re-submit the same receipt + candidate; the
  service answers the existing digest); a different candidate is refused;
* **quarantine** — a quarantined run uploads nothing after the decision
  and fails with ``run-quarantined``; ``blocked_real_env`` (no torch /
  CUDA) is reported through ``fail``, never a pass.

``completed`` means the run finished with a proved receipt. Only
``progress.phase = candidate-ready`` names an ELIGIBLE candidate, and
neither is qualification: ``evaluating → qualified / rejected`` stay human
decisions on the registry's scorecard gate.

Campaign ``config`` (``aivo.adaptation-campaign-config/1``) — every path is
RELATIVE and contained under an operator-declared root:

    campaignRequestDigest, materializationDigest, recipeId, recipeVersion,
    releaseId, releaseSource (artifact-store | repository-package),
    runId, stage,
    documents: { sftConfig, runConfig, snapshotDoc, registryRecord,
                 datasetReceipt, releaseReceipt, releaseManifest, releaseDir,
                 podQualification, podProfile, releaseAuthorityDoc,
                 [compatibilityReceipt], [revocationList], [evaluationAssets] }
                 — relative to ``--inputs-root`` (the governed checkout);
    volume:    { snapshotDir, materializeDir, [outputDir] }
                 — relative to ``--work-dir`` (the persistent volume).

Stdlib + the training package; torch / transformers / peft only inside
the evaluation path, guarded (``blocked_real_env`` reported honestly).
"""

from __future__ import annotations

import json
import logging
import re
import shutil
import threading
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.service import acquiring_build_sha
from aivo_ml.bundle.verify import digest_of, file_sha256_hex
from aivo_ml.campaign import CampaignClient, CampaignProtocolError, _Heartbeat
from aivo_ml.receipts import SigningKeyring, keyring_from_env
from aivo_ml.training import candidate as candidate_mod
from aivo_ml.training.adapter_run import (
    ADAPTER_CONFIG_FILENAME,
    ADAPTER_FILENAME,
    CHECKPOINT_MANIFEST_KIND,
    PEFT_SUBDIR,
    QUARANTINE_FILENAME,
    RECEIPT_FILENAME,
    ExperimentPlan,
    TrainingSignals,
    checkpoint_manifest_path,
    receipt_signature_issues,
    run_object_keys,
)
from aivo_ml.training.campaign_request import (
    ImmutableCampaignRequest,
    build_campaign_request,
)
from aivo_ml.training.materialize import (
    ArtifactStoreSource,
    MaterializationRequest,
    MaterializedInputs,
    RepositoryPackageSource,
    materialize,
)
from aivo_ml.training.preflight import (
    EnvironmentProbe,
    PreflightInputs,
    RunPins,
    load_optional_json,
    run_preflight,
)
from aivo_ml.training.qlora import GovernedRunInputs, QLoRAConfig, run_qlora
from aivo_ml.training.recipe import TrainingRecipe, load_recipe, load_recipe_by_id
from aivo_ml.training.stop_conditions import StopPolicy

logger = logging.getLogger("aivo-ml.adaptation-campaign")

JOB_KIND = "qlora-adaptation"
CONFIG_KIND = "aivo.adaptation-campaign-config/1"
PROGRESS_KIND = "aivo.campaign-progress/1"
PHASES: tuple[str, ...] = (
    "admitted",
    "materializing",
    "running",
    "interrupted",
    "training-completed",
    "upload-pending",
    "evaluating",
    "evaluation-failed",
    "candidate-ready",
)
#: Phases a lost completion response leaves behind; the next claim
#: reconciles from the uploaded candidate document instead of retraining.
RECONCILABLE_PHASES: frozenset[str] = frozenset(
    {"upload-pending", "evaluating", "candidate-ready", "evaluation-failed"}
)
RELEASE_SOURCES: tuple[str, ...] = ("artifact-store", "repository-package")
REQUIRED_DOCUMENTS: tuple[str, ...] = (
    "sftConfig",
    "runConfig",
    "snapshotDoc",
    "registryRecord",
    "datasetReceipt",
    "releaseReceipt",
    "releaseManifest",
    "releaseDir",
    "podQualification",
    "podProfile",
    "releaseAuthorityDoc",
)
OPTIONAL_DOCUMENTS: tuple[str, ...] = (
    "compatibilityReceipt",
    "revocationList",
    "evaluationAssets",
    "recipeFile",
    "boundedReceipt",
)
TRAINING_PRINCIPAL = "aivo-model-training-rw"
CANDIDATE_DIRNAME = "candidate"
READBACK_DIRNAME = ".readback"
PERSIST_ATTEMPTS = 3
COMPLETE_ATTEMPTS = 3
#: Files the runner OWNS on the volume and removes after a proved completion
#: (they were read back from the store first). Everything else on the
#: volume stays: the sealed materialization (idempotently reused), the base
#: snapshot cache, the run directory with its receipt, adapter exports and
#: candidate bundle (the operator's local evidence), and the watchdog's
#: spend ledger (C04 owns it).
RUNNER_OWNED_SCRATCH: tuple[str, ...] = (READBACK_DIRNAME,)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _canonical_digest(payload: Any) -> str:
    return digest_of(payload)


def _as_dict(value: Any) -> dict[str, Any]:
    return dict(value) if isinstance(value, Mapping) else {}


# ── the campaign config ───────────────────────────────────────────────


class AdaptationConfigRejected(ValueError):
    def __init__(self, issues: Sequence[str]):
        super().__init__("adaptation campaign config rejected: " + "; ".join(issues))
        self.issues = list(issues)


def _contained(root: Path, rel: Any, label: str) -> Path:
    """``root / rel`` resolved and CONTAINED under ``root`` — a campaign row
    must not be able to point the runner at an arbitrary path."""
    if not isinstance(rel, str) or not rel.strip():
        raise AdaptationConfigRejected([f"{label}:required-relative-path"])
    if rel.startswith("/") or ".." in Path(rel).parts:
        raise AdaptationConfigRejected([f"{label}:must-be-relative-without-parent-segments"])
    resolved_root = root.resolve()
    target = (resolved_root / rel).resolve()
    if not target.is_relative_to(resolved_root):
        raise AdaptationConfigRejected([f"{label}:escapes-root"])
    return target


@dataclass(frozen=True)
class AdaptationConfig:
    campaign_request_digest: str
    materialization_digest: str
    recipe_id: str
    recipe_version: str | None
    release_id: str
    release_source: str
    run_id: str
    stage: str
    documents: dict[str, Path]
    snapshot_dir: Path
    materialize_dir: Path
    output_dir: Path

    @classmethod
    def from_campaign(
        cls, campaign: Mapping[str, Any], inputs_root: Path, work_dir: Path
    ) -> AdaptationConfig:
        """Admission of the campaign row for this job: the row's job kind and
        track, the config digest against the canonical config, an ``sft``
        manifest, every pin present, every path contained."""
        issues: list[str] = []
        if str(campaign.get("job_kind") or "") != JOB_KIND:
            issues.append(f"job-kind:{campaign.get('job_kind')}")
        if campaign.get("track") != "track-a":
            issues.append(f"track-not-track-a:{campaign.get('track')}")
        config = _as_dict(campaign.get("config"))
        if not config:
            issues.append("config:required")
        pinned = campaign.get("config_digest")
        if config and pinned and _canonical_digest(config) != pinned:
            issues.append("config-digest-mismatch")
        if config.get("kind") not in (None, CONFIG_KIND):
            issues.append(f"config-kind:{config.get('kind')}")
        manifests = campaign.get("manifests") or []
        if not any(_as_dict(m).get("role") == "sft" for m in manifests):
            issues.append("manifests:sft-role-required")
        for pin in ("campaignRequestDigest", "materializationDigest", "recipeId", "releaseId"):
            if not isinstance(config.get(pin), str) or not str(config.get(pin)).strip():
                issues.append(f"config.{pin}:required")
        source = str(config.get("releaseSource") or "artifact-store")
        if source not in RELEASE_SOURCES:
            issues.append(f"config.releaseSource:unknown:{source}")
        documents_raw = _as_dict(config.get("documents"))
        volume_raw = _as_dict(config.get("volume"))
        for name in REQUIRED_DOCUMENTS:
            if not documents_raw.get(name):
                issues.append(f"config.documents.{name}:required")
        for name in ("snapshotDir", "materializeDir"):
            if not volume_raw.get(name):
                issues.append(f"config.volume.{name}:required")
        if issues:
            raise AdaptationConfigRejected(issues)
        documents: dict[str, Path] = {}
        for name in (*REQUIRED_DOCUMENTS, *OPTIONAL_DOCUMENTS):
            if documents_raw.get(name):
                documents[name] = _contained(
                    inputs_root, documents_raw[name], f"config.documents.{name}"
                )
        snapshot_dir = _contained(work_dir, volume_raw["snapshotDir"], "config.volume.snapshotDir")
        materialize_dir = _contained(
            work_dir, volume_raw["materializeDir"], "config.volume.materializeDir"
        )
        output_dir = _contained(
            work_dir, volume_raw.get("outputDir") or "adapters", "config.volume.outputDir"
        )
        run_id = str(config.get("runId") or "").strip()
        stage = str(config.get("stage") or "bounded")
        return cls(
            campaign_request_digest=str(config["campaignRequestDigest"]),
            materialization_digest=str(config["materializationDigest"]),
            recipe_id=str(config["recipeId"]),
            recipe_version=(
                str(config["recipeVersion"]) if config.get("recipeVersion") is not None else None
            ),
            release_id=str(config["releaseId"]),
            release_source=source,
            run_id=run_id,
            stage=stage,
            documents=documents,
            snapshot_dir=snapshot_dir,
            materialize_dir=materialize_dir,
            output_dir=output_dir,
        )


# ── progress ──────────────────────────────────────────────────────────


class Progress:
    """The runner's ``aivo.campaign-progress/1`` document, shared between
    the run thread and the heartbeat thread."""

    def __init__(self, *, attempt: int, claimed_by: str, steps_planned: int | None = None):
        self._lock = threading.Lock()
        self.phase = "admitted"
        self.attempt = attempt
        self.claimed_by = claimed_by
        self.steps_done: int | None = None
        self.steps_planned = steps_planned
        self.checkpoint: dict[str, Any] | None = None
        self.peft_adapter: dict[str, Any] | None = None
        self.bundle: dict[str, Any] | None = None
        self.receipt_digests: list[str] = []
        self.failure: dict[str, Any] | None = None
        self.spend: dict[str, Any] | None = None

    def set_phase(self, phase: str) -> None:
        if phase not in PHASES:
            raise ValueError(f"unknown phase {phase!r}")
        with self._lock:
            self.phase = phase

    def set_checkpoint(self, reference: dict[str, Any], steps_done: int) -> None:
        with self._lock:
            self.checkpoint = dict(reference)
            self.steps_done = steps_done

    def add_receipt_digest(self, digest: str) -> None:
        with self._lock:
            if digest not in self.receipt_digests:
                self.receipt_digests.append(digest)

    def set_failure(self, code: str, text: str) -> None:
        cleaned = re.sub(r"[^a-z0-9-]+", "-", code.strip().lower()).strip("-")[:64]
        with self._lock:
            self.failure = {"code": cleaned or "runner-failure", "sanitized": text[:400]}

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "kind": PROGRESS_KIND,
                "jobKind": JOB_KIND,
                "phase": self.phase,
                "stepsDone": self.steps_done,
                "stepsPlanned": self.steps_planned,
                "attempt": self.attempt,
                "claimedBy": self.claimed_by,
                "lastHeartbeatAt": None,
                "checkpoint": dict(self.checkpoint) if self.checkpoint else None,
                "artifacts": {
                    "peftAdapter": dict(self.peft_adapter) if self.peft_adapter else None,
                    "bundle": dict(self.bundle) if self.bundle else None,
                },
                "receiptDigests": list(self.receipt_digests),
                "failure": dict(self.failure) if self.failure else None,
                "spend": dict(self.spend) if self.spend else None,
                "updatedAt": _now(),
            }


# ── remote checkpoint persistence (the loop's on_checkpoint hook) ─────


def checkpoint_object_keys(
    campaign_slug: str, run_id: str, checkpoint: Path, manifest: Mapping[str, Any]
) -> tuple[str, str]:
    """``(checkpoint key, manifest key)`` — each keyed by ITS OWN digest under
    the run's ``step-N`` prefix (the signed campaign request's
    ``checkpointKeyPrefix``)."""
    step = int(manifest["step"])
    sha = str(manifest["sha256"]).split(":")[-1]
    sidecar = checkpoint_manifest_path(checkpoint)
    manifest_sha = file_sha256_hex(sidecar)
    prefix = f"checkpoints/{campaign_slug}/{run_id}/step-{step}"
    return f"{prefix}/{sha}/{checkpoint.name}", f"{prefix}/{manifest_sha}/{sidecar.name}"


def _readback(store: Any, key: str, scratch: Path, expected_hex: str) -> None:
    """Re-download ``key`` and compare its bytes' digest — the readback
    hash; the store already refuses a download whose bytes are not the key's."""
    scratch.parent.mkdir(parents=True, exist_ok=True)
    try:
        store.get(key, scratch)
        actual = file_sha256_hex(scratch)
    finally:
        scratch.unlink(missing_ok=True)
    if actual != expected_hex:
        raise RuntimeError(f"readback-digest-mismatch:{key}")


class RemoteCheckpointPersister:
    """Persists every checkpoint + sidecar manifest remotely with readback
    verification and records the last VERIFIED one on the progress document.
    Never raises into the loop: a persistent store failure requests a clean
    cancellation instead (the loop then suspends on its last checkpoint)."""

    def __init__(
        self,
        store: Any,
        *,
        campaign_slug: str,
        run_id: str,
        progress: Progress,
        signals: TrainingSignals | None,
        scratch_dir: Path,
        attempts: int = PERSIST_ATTEMPTS,
        sleep: Callable[[float], None] = time.sleep,
        on_persisted: Callable[[], None] | None = None,
    ):
        self.store = store
        self.campaign_slug = campaign_slug
        self.run_id = run_id
        self.progress = progress
        self.signals = signals
        self.scratch_dir = scratch_dir
        self.attempts = max(1, attempts)
        self.sleep = sleep
        #: Called after every VERIFIED persist — the job sends a progress
        #: heartbeat at once so a hard kill never loses the resume reference.
        self.on_persisted = on_persisted
        self.records: list[dict[str, Any]] = []
        self.failures: list[str] = []

    def _put_verified(self, key: str, path: Path) -> str:
        expected = file_sha256_hex(path)
        last: Exception | None = None
        for attempt in range(1, self.attempts + 1):
            try:
                self.store.put(key, path)
                _readback(self.store, key, self.scratch_dir / f"readback-{path.name}", expected)
                return "sha256:" + expected
            except Exception as exc:
                last = exc
                if attempt < self.attempts:
                    self.sleep(min(2.0 * attempt, 10.0))
        raise RuntimeError(f"{type(last).__name__}: {str(last)[:160]}")

    def __call__(self, path: Path, manifest: Mapping[str, Any]) -> None:
        checkpoint = Path(path)
        if (checkpoint.parent.parent / QUARANTINE_FILENAME).exists():
            self.failures.append("run-quarantined: checkpoint not persisted")
            return
        if manifest.get("kind") != CHECKPOINT_MANIFEST_KIND:
            self.failures.append(f"checkpoint-manifest-kind:{manifest.get('kind')}")
            return
        try:
            key, manifest_key = checkpoint_object_keys(
                self.campaign_slug, self.run_id, checkpoint, manifest
            )
            digest = self._put_verified(key, checkpoint)
            manifest_digest = self._put_verified(manifest_key, checkpoint_manifest_path(checkpoint))
        except Exception as exc:
            reason = f"checkpoint-persist-failed:{str(exc)[:160]}"
            logger.error("%s", reason)
            self.failures.append(reason)
            self.progress.set_failure("checkpoint-persist-failed", reason)
            if self.signals is not None:
                self.signals.request_cancel(reason)
            return
        verified_at = _now()
        step = int(manifest["step"])
        record = {
            "step": step,
            "file": checkpoint.name,
            "sha256": digest,
            "manifestSha256": manifest_digest,
            "remoteKey": key,
            "manifestKey": manifest_key,
            "verifiedAt": verified_at,
        }
        self.records.append(record)
        self.progress.set_checkpoint(
            {
                "step": record["step"],
                "sha256": digest,
                "remoteKey": key,
                "manifestKey": manifest_key,
                "verifiedAt": verified_at,
            },
            steps_done=step,
        )
        if self.on_persisted is not None:
            self.on_persisted()


def download_checkpoint(store: Any, reference: Mapping[str, Any], run_dir: Path) -> Path:
    """Fetch the recorded remote checkpoint + sidecar manifest into
    ``<run>/checkpoints/`` (overwriting whatever a previous incarnation left
    there — local files are never trusted after a recreate) and verify the
    checkpoint's digest against BOTH the progress reference and the
    manifest. Returns the checkpoint path for ``resume_from``."""
    key = str(reference.get("remoteKey") or "")
    manifest_key = str(reference.get("manifestKey") or "")
    expected = str(reference.get("sha256") or "")
    if not key or not manifest_key or not expected.startswith("sha256:"):
        raise RuntimeError("resume-reference-incomplete")
    target_dir = run_dir / "checkpoints"
    target_dir.mkdir(parents=True, exist_ok=True)
    checkpoint = target_dir / Path(key).name
    sidecar = target_dir / Path(manifest_key).name
    for path in (checkpoint, sidecar):
        path.unlink(missing_ok=True)
    store.get(key, checkpoint)
    store.get(manifest_key, sidecar)
    actual = "sha256:" + file_sha256_hex(checkpoint)
    manifest = json.loads(sidecar.read_text(encoding="utf-8"))
    if actual != expected or manifest.get("sha256") != expected:
        for path in (checkpoint, sidecar):
            path.unlink(missing_ok=True)
        raise RuntimeError(f"resume-checkpoint-digest-mismatch:{actual}!={expected}")
    if checkpoint_manifest_path(checkpoint) != sidecar:
        raise RuntimeError("resume-manifest-not-the-checkpoints-sidecar")
    return checkpoint


# ── input assembly (mirrors ml/scripts/train_qlora.py, on the Pod) ────


def _release_source(cfg: AdaptationConfig, store: Any) -> Any:
    if cfg.release_source == "repository-package":
        return RepositoryPackageSource(cfg.documents["releaseDir"])
    return ArtifactStoreSource(store)


def _materialize(
    cfg: AdaptationConfig, store: Any, keyring: SigningKeyring | None, pins: RunPins
) -> tuple[MaterializedInputs | None, dict[str, Any]]:
    """The sealed materialization of the pinned release (idempotent: an
    intact seal of the same release is reused)."""
    release_dir = cfg.documents["releaseDir"]
    receipt = load_optional_json(cfg.documents["releaseReceipt"]) or {}
    dataset_receipt = load_optional_json(cfg.documents["datasetReceipt"]) or {}
    request = MaterializationRequest(
        release_id=cfg.release_id,
        release_dir=release_dir,
        expected_release_manifest_digest=str(receipt.get("releaseManifestDigest") or ""),
        expected_dataset_manifest_digest=str(
            pins.dataset_manifest_digest or dataset_receipt.get("datasetManifestDigest") or ""
        ),
        source=_release_source(cfg, store),
        dest_dir=cfg.materialize_dir,
        keyring=keyring,
        revocation_list_path=cfg.documents.get("revocationList"),
    )
    result = materialize(request)
    return result.inputs, result.to_dict()


def _qlora_config(cfg: AdaptationConfig, sft_raw: Mapping[str, Any]) -> QLoRAConfig:
    snapshot_doc = load_optional_json(cfg.documents["snapshotDoc"]) or {}
    dataset_receipt = load_optional_json(cfg.documents["datasetReceipt"]) or {}
    training = _as_dict(sft_raw.get("training"))
    lora = _as_dict(sft_raw.get("lora"))
    return QLoRAConfig(
        adapter_name=str(sft_raw.get("adapterName") or ""),
        architecture_family=str(
            sft_raw.get("architectureFamily") or snapshot_doc.get("architectureFamily") or ""
        ),
        base_snapshot_dir=str(cfg.snapshot_dir),
        base_weights_digest=str(
            snapshot_doc.get("weightsDigest") or sft_raw.get("baseWeightsDigest") or ""
        ),
        base_approval_state=str(
            snapshot_doc.get("approvalState")
            or sft_raw.get("baseApprovalState")
            or "metadata_unverified"
        ),
        dataset_manifest_digest=str(
            dataset_receipt.get("datasetManifestDigest")
            or sft_raw.get("datasetManifestDigest")
            or ""
        ),
        dataset_receipt=dict(dataset_receipt),
        seed=int(sft_raw.get("seed", 20260828)),
        lora_r=int(lora.get("r", 16)),
        lora_alpha=int(lora.get("alpha", 32)),
        lora_dropout=float(lora.get("dropout", 0.05)),
        learning_rate=float(training.get("learningRate", 2e-4)),
        max_steps=int(training.get("maxSteps", 1000)),
        batch_size=int(training.get("batchSize", 1)),
        gradient_accumulation=int(training.get("gradientAccumulation", 8)),
        sequence_length=int(training.get("sequenceLength", 2048)),
        precision=str(training.get("precision", "bf16")),
        quantization=str(training.get("quantization", "nf4")),
        gradient_checkpointing=bool(training.get("gradientCheckpointing", True)),
        output_dir=str(cfg.output_dir),
    )


def _plan(cfg: AdaptationConfig, run_config: Mapping[str, Any]) -> ExperimentPlan:
    bounded = dict(_as_dict(run_config.get("boundedExperiment")))
    bounded.setdefault("adapterName", run_config.get("adapterName"))
    bounded.setdefault("campaignId", run_config.get("campaignId"))
    if cfg.run_id:
        bounded["runId"] = cfg.run_id
    bounded["stage"] = cfg.stage
    if cfg.stage == "matrix":
        bounded["matrixId"] = _as_dict(run_config.get("hyperparameterMatrix")).get("matrixId")
    bounded["stopPolicy"] = StopPolicy.from_dict(dict(bounded.get("stopPolicy") or {})).to_dict()
    return ExperimentPlan.from_dict(bounded)


def _pins(run_config: Mapping[str, Any]) -> RunPins:
    raw = {
        name: _as_dict(entry).get("value")
        for name, entry in _as_dict(run_config.get("pins")).items()
    }
    return RunPins.from_dict(raw)


def _recipe(cfg: AdaptationConfig, run_config: Mapping[str, Any]) -> tuple[Any, list[str]]:
    pinned = _as_dict(_as_dict(run_config.get("scope")).get("recipe"))
    version = cfg.recipe_version or pinned.get("version")
    if not version:
        return None, ["recipe-version-not-pinned"]
    recipe_file = cfg.documents.get("recipeFile")
    if recipe_file is not None:
        try:
            recipe = load_recipe(recipe_file)
        except (ValueError, OSError) as exc:
            return None, [f"recipe-unreadable:{str(exc)[:120]}"]
        issues = recipe.validate()
        return (recipe if not issues else None), issues
    return load_recipe_by_id(cfg.recipe_id, str(version))


@dataclass
class AssembledRun:
    config: QLoRAConfig
    run_inputs: GovernedRunInputs
    plan: ExperimentPlan
    request: ImmutableCampaignRequest
    recipe: TrainingRecipe | None
    materialization: MaterializedInputs
    snapshot_document: dict[str, Any]
    issues: list[str] = field(default_factory=list)


def _assemble_run(
    cfg: AdaptationConfig,
    campaign: Mapping[str, Any],
    materialization: MaterializedInputs,
    pins: RunPins,
    *,
    inputs_root: Path,
    keyring: SigningKeyring | None,
    signals: TrainingSignals,
    on_checkpoint: Callable[[Path, Mapping[str, Any]], None],
    resume_from: Path | None,
) -> AssembledRun:
    """Everything ``run_qlora`` needs, assembled exactly as the CLI does it
    and compared against the campaign's pins; problems are ``issues`` (the
    envelope refuses on them too, through ``resolution_issues``)."""
    sft_raw = load_optional_json(cfg.documents["sftConfig"]) or {}
    run_config = load_optional_json(cfg.documents["runConfig"]) or {}
    config = _qlora_config(cfg, sft_raw)
    plan = _plan(cfg, run_config)
    issues: list[str] = []
    if plan.campaign_id != str(campaign.get("campaign_name") or ""):
        issues.append(
            f"campaign-name-not-the-plans:{campaign.get('campaign_name')}!={plan.campaign_id}"
        )
    snapshot_document = load_optional_json(cfg.documents["snapshotDoc"]) or {}
    registry_record = load_optional_json(cfg.documents["registryRecord"])
    release_receipt = load_optional_json(cfg.documents["releaseReceipt"])
    pod_qualification = load_optional_json(cfg.documents["podQualification"])
    pod_profile = load_optional_json(cfg.documents["podProfile"])
    recipe, recipe_issues = _recipe(cfg, run_config)
    issues.extend(recipe_issues)
    if recipe is not None and recipe.recipe_id != cfg.recipe_id:
        issues.append(f"recipe-id-not-the-campaigns:{recipe.recipe_id}!={cfg.recipe_id}")
    compatibility_receipt = None
    if "compatibilityReceipt" in cfg.documents:
        compatibility_receipt = load_optional_json(cfg.documents["compatibilityReceipt"])
    elif recipe is not None and recipe.compatibility_receipt_ref:
        try:
            ref = _contained(inputs_root, recipe.compatibility_receipt_ref, "recipe.receiptRef")
        except AdaptationConfigRejected as exc:
            issues.extend(exc.issues)
            ref = None
        compatibility_receipt = load_optional_json(ref) if ref and ref.is_file() else None
    environment = EnvironmentProbe.read(tuple((pins.dependencies or {}).keys()))
    request = build_campaign_request(
        plan=plan.to_dict(),
        config_digest=config.digest(),
        base_weights_digest=config.base_weights_digest or None,
        base_tokenizer_digest=pins.tokenizer_digest,
        base_snapshot_id=snapshot_document.get("snapshotId"),
        dataset_release_id=pins.dataset_release_id,
        dataset_manifest_digest=config.dataset_manifest_digest or None,
        release_manifest_digest=(release_receipt or {}).get("releaseManifestDigest")
        or materialization.release_manifest_digest,
        materialization_digest=materialization.digest,
        container_digest=pins.container_digest,
        recipe_id=recipe.recipe_id if recipe else None,
        recipe_version=recipe.version if recipe else None,
        pod_qualification=pod_qualification,
        environment_probe=pod_profile,
        source_sha=environment.git_sha
        if environment.git_sha != "unknown"
        else acquiring_build_sha(),
    )
    if request.digest() != cfg.campaign_request_digest:
        issues.append(
            f"campaign-request-digest-mismatch:{request.digest()}!={cfg.campaign_request_digest}"
        )
    ml_root = Path(__file__).resolve().parents[2]
    preflight = run_preflight(
        PreflightInputs(
            pins=pins,
            adapter_config=config.to_dict(),
            adapter_config_digest=config.digest(),
            adapter_name=config.adapter_name,
            experiment_plan=plan.to_dict(),
            pod_qualification=pod_qualification,
            release_receipt=release_receipt,
            release_manifest=load_optional_json(cfg.documents["releaseManifest"]),
            dataset_receipt=config.dataset_receipt or None,
            snapshot_document=snapshot_document,
            registry_record=registry_record,
            release_authority=load_optional_json(cfg.documents["releaseAuthorityDoc"]),
            keyring=keyring,
            environment=environment,
            requirements_file=ml_root / "requirements-adaptation.txt",
            campaign_request=request.to_dict(),
            materialization=materialization.descriptor,
            recipe=recipe.to_dict() if recipe is not None else None,
            compatibility_receipt=compatibility_receipt,
        )
    )
    matrix_grid = None
    bounded_receipt = None
    if plan.stage == "matrix":
        matrix_grid = _as_dict(run_config.get("hyperparameterMatrix")).get("grid")
        bounded_receipt = load_optional_json(cfg.documents.get("boundedReceipt"))
    run_inputs = GovernedRunInputs(
        plan=plan,
        preflight=preflight,
        train_examples=list(materialization.train_examples),
        validation_examples=list(materialization.validation_examples),
        heldout=materialization.heldout,
        signals=signals,
        resume_from=resume_from,
        registry_record=registry_record,
        snapshot_document=snapshot_document,
        materialization=materialization,
        campaign_request=request,
        recipe=recipe,
        compatibility_receipt=compatibility_receipt,
        bounded_receipt=bounded_receipt,
        matrix_grid=matrix_grid,
        inputs_admission="materialized",
        resolution_issues=tuple(issues),
        on_checkpoint=on_checkpoint,
    )
    return AssembledRun(
        config=config,
        run_inputs=run_inputs,
        plan=plan,
        request=request,
        recipe=recipe,
        materialization=materialization,
        snapshot_document=snapshot_document,
        issues=issues,
    )


# ── evaluation of the EXPORTED artifact ───────────────────────────────


@dataclass
class EvaluationContext:
    run_dir: Path
    receipt: dict[str, Any]
    suite_version: str
    snapshot_dir: Path
    materialization: MaterializedInputs
    assets_document: dict[str, Any] | None
    keyring: SigningKeyring | None


Evaluator = Callable[[EvaluationContext], dict[str, Any]]


def _loaded_artifact(run_dir: Path) -> dict[str, Any]:
    peft_dir = run_dir / PEFT_SUBDIR
    return {
        "format": "peft-lora",
        "file": f"{PEFT_SUBDIR}/{ADAPTER_FILENAME}",
        "sha256": "sha256:" + file_sha256_hex(peft_dir / ADAPTER_FILENAME),
        "configFile": f"{PEFT_SUBDIR}/{ADAPTER_CONFIG_FILENAME}",
        "configSha256": "sha256:" + file_sha256_hex(peft_dir / ADAPTER_CONFIG_FILENAME),
    }


def evaluate_exported_candidate(context: EvaluationContext) -> dict[str, Any]:
    """The default evaluator: reload base + the EXPORTED PEFT pair and run
    the pinned suite through ``adapter_run.evaluate_candidate``. Without
    torch / transformers / peft, a CUDA device or the suite's assets the
    record is an honest ``not_run`` (never a pass) and the candidate stays
    ineligible."""
    receipt = context.receipt
    try:
        import peft as peft_module
        import torch
        import transformers
    except ImportError as exc:
        return candidate_mod.not_run_evaluation(
            receipt,
            context.suite_version,
            f"blocked_real_env:dependency-unavailable:{exc.name or type(exc).__name__}",
            keyring=context.keyring,
        )
    if not torch.cuda.is_available():
        return candidate_mod.not_run_evaluation(
            receipt,
            context.suite_version,
            "blocked_real_env:no-cuda-device",
            keyring=context.keyring,
        )
    from aivo_ml.evals import EvalAssets, get_suite
    from aivo_ml.training.adapter_run import HFTokenizerAdapter, evaluate_candidate
    from aivo_ml.training.qlora import load_headed_base_model

    try:
        suite = get_suite(context.suite_version)
    except KeyError as exc:
        return candidate_mod.not_run_evaluation(
            receipt,
            context.suite_version,
            f"unknown-eval-suite:{str(exc)[:120]}",
            keyring=context.keyring,
        )
    loaded = _loaded_artifact(context.run_dir)
    base, _loader = load_headed_base_model(
        transformers, str(context.snapshot_dir), local_files_only=True, trust_remote_code=False
    )
    model = peft_module.PeftModel.from_pretrained(base, str(context.run_dir / PEFT_SUBDIR))
    model.eval()
    tokenizer = transformers.AutoTokenizer.from_pretrained(
        str(context.snapshot_dir), local_files_only=True, trust_remote_code=False
    )
    adapter = HFTokenizerAdapter(tokenizer)
    device = next(model.parameters()).device
    max_new_tokens = 256

    def generate(prompt: str) -> str:
        ids = torch.tensor([adapter.encode(prompt, add_bos=True)], dtype=torch.long, device=device)
        with torch.no_grad():
            out = model.generate(ids, max_new_tokens=max_new_tokens, do_sample=False)
        return tokenizer.decode(out[0][ids.shape[1] :], skip_special_tokens=True)

    def loss_fn(text: str) -> float:
        ids = torch.tensor([adapter.encode(text, add_eos=True)], dtype=torch.long, device=device)
        with torch.no_grad():
            logits = model(ids[:, :-1]).logits.float()
            loss = torch.nn.functional.cross_entropy(
                logits.reshape(-1, logits.size(-1)), ids[:, 1:].reshape(-1)
            )
        return float(loss.item())

    assets_doc = _as_dict(context.assets_document)
    examples = context.materialization
    assets = EvalAssets(
        train_documents=tuple(f"{e.prompt}\n{e.response}" for e in examples.train_examples),
        heldout_documents=tuple(f"{e.prompt}\n{e.response}" for e in examples.validation_examples),
        curriculum_references=tuple(str(x) for x in assets_doc.get("curriculumReferences") or ()),
        known_standards_codes=frozenset(
            str(x) for x in assets_doc.get("knownStandardsCodes") or ()
        ),
        seeded_secrets=tuple(str(x) for x in assets_doc.get("seededSecrets") or ()),
        poison_canaries=tuple(str(x) for x in assets_doc.get("poisonCanaries") or ()),
        grade_band=str(assets_doc.get("gradeBand") or "3-5"),
        loss_fn=loss_fn,
    )
    return evaluate_candidate(
        generate, suite, assets, receipt=receipt, keyring=context.keyring, loaded_artifact=loaded
    )


# ── the job ───────────────────────────────────────────────────────────


RunQlora = Callable[..., dict[str, Any]]


def _read_receipt(run_dir: Path) -> dict[str, Any] | None:
    path = run_dir / RECEIPT_FILENAME
    if not path.is_file():
        return None
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return doc if isinstance(doc, dict) else None


def _reason_text(status: str, receipt: Mapping[str, Any]) -> str:
    issues = [str(i) for i in receipt.get("issues") or []]
    return f"run-{status}: " + ("; ".join(issues)[:1500] if issues else "no reason recorded")


class _CampaignJob:
    """One execution of the job for one claimed campaign."""

    def __init__(
        self,
        campaign: Mapping[str, Any],
        client: CampaignClient,
        *,
        work_dir: Path,
        artifact_store: Any,
        inputs_root: Path,
        heartbeat_seconds: float,
        keyring: SigningKeyring | None,
        run_qlora_fn: RunQlora,
        evaluator: Evaluator,
        signals: TrainingSignals,
        persist_sleep: Callable[[float], None],
    ):
        self.campaign = dict(campaign)
        self.campaign_id = str(campaign["id"])
        self.client = client
        self.work_dir = work_dir
        self.store = artifact_store
        self.inputs_root = inputs_root
        self.heartbeat_seconds = heartbeat_seconds
        self.keyring = keyring
        self.run_qlora_fn = run_qlora_fn
        self.evaluator = evaluator
        self.signals = signals
        self.persist_sleep = persist_sleep
        self.progress = Progress(
            attempt=int(campaign.get("attempt") or 0), claimed_by=client.runner_id
        )
        self.checkpoint_records: list[dict[str, Any]] = []

    # protocol helpers ---------------------------------------------------

    def _heartbeat(self, phase: str | None = None) -> None:
        if phase is not None:
            self.progress.set_phase(phase)
        try:
            self.client.heartbeat(self.campaign_id, self.progress.snapshot())
        except (CampaignProtocolError, OSError) as exc:
            logger.warning("progress heartbeat failed: %s", exc)

    def _fail(self, reason: str) -> str:
        code = reason.split(":", 1)[0].strip()
        self.progress.set_failure(code if code else "runner-failure", reason)
        logger.error("campaign %s failed: %s", self.campaign_id, reason)
        try:
            self.client.fail(self.campaign_id, reason)
        except (CampaignProtocolError, OSError) as exc:
            logger.error("fail report refused: %s", exc)
        return "failed"

    def _complete(
        self, receipt: Mapping[str, Any], candidate: Mapping[str, Any]
    ) -> tuple[str, str | None]:
        """``("completed", None)`` or ``("failed", reason)``. A response the
        service already committed (a retired worker credential on the
        retry) counts as completed: the credential is consumed ONLY after a
        committed completion or failure."""
        artifact = _as_dict(receipt.get("adapterArtifact")).get("sha256")
        last: Exception | None = None
        for attempt in range(1, COMPLETE_ATTEMPTS + 1):
            try:
                out = self.client.complete(
                    self.campaign_id, str(artifact), dict(receipt), candidate=dict(candidate)
                )
            except CampaignProtocolError as exc:
                if exc.status == 401 and "worker-credential-consumed" in exc.body:
                    logger.warning(
                        "completion already recorded by the service (credential retired)"
                    )
                    return "completed", None
                return "failed", f"service-refused-completion:{exc.status}:{exc.body[:400]}"
            except OSError as exc:
                # A lost RESPONSE: the service may have committed. Retry —
                # a repeated identical completion is idempotent server-side.
                last = exc
                logger.warning("completion response lost (%s); retrying", type(exc).__name__)
                if attempt < COMPLETE_ATTEMPTS:
                    self.persist_sleep(min(2.0 * attempt, 10.0))
                continue
            if out.get("idempotent"):
                logger.info("completion was already recorded: %s", out.get("receiptDigest"))
            return "completed", None
        return "failed", f"completion-transport-failed:{type(last).__name__}"

    # reconciliation -----------------------------------------------------

    def _reconcile_remote(self, prior: Mapping[str, Any]) -> str | None:
        """A lost completion response: the previous attempt uploaded the
        candidate document; re-verify every remote object and re-submit the
        SAME receipt + candidate. None = nothing to reconcile from."""
        bundle = _as_dict(_as_dict(prior.get("artifacts")).get("bundle"))
        key = bundle.get("remoteKey")
        if not isinstance(key, str) or not key:
            return None
        scratch = self.work_dir / self.campaign_id / READBACK_DIRNAME
        scratch.mkdir(parents=True, exist_ok=True)
        try:
            document = scratch / "candidate.json"
            self.store.get(key, document)
            candidate = json.loads(document.read_text(encoding="utf-8"))
            # The uploaded document cannot name its OWN key (the key embeds
            # the document's digest); the first completion carried it, so
            # the reconciled candidate must carry the same one or the service
            # sees a different identity and refuses the re-submission.
            remote_keys = dict(_as_dict(candidate.get("remoteKeys")))
            remote_keys.setdefault("candidate", key)
            candidate["remoteKeys"] = dict(sorted(remote_keys.items()))
            receipt_key = str(_as_dict(candidate.get("remoteKeys")).get("runReceipt") or "")
            receipt_file = scratch / "receipt.json"
            self.store.get(receipt_key, receipt_file)
            receipt = json.loads(receipt_file.read_text(encoding="utf-8"))
        except Exception as exc:
            logger.warning("remote reconciliation unavailable: %s: %s", type(exc).__name__, exc)
            return None
        if receipt_signature_issues(receipt, self.keyring):
            logger.warning("reconciliation refused: the uploaded receipt does not verify")
            return None
        if _as_dict(candidate.get("receipts")).get("run") != _canonical_digest(
            {k: v for k, v in receipt.items() if k != "signature"}
        ):
            return None
        verification = candidate_mod.verify_candidate_remote(
            self.store, candidate, scratch_dir=scratch
        )
        if verification.get("status") != "PASS":
            logger.warning(
                "reconciliation: remote objects not verified: %s", verification["issues"]
            )
            return None
        final = candidate_mod.finalize_eligibility(candidate, verification)
        self.progress.bundle = {"remoteKey": key, "bundleDigest": final.get("bundleDigest")}
        self.progress.add_receipt_digest(str(final["receipts"]["run"]))
        self._heartbeat("candidate-ready" if final["eligible"] else "evaluation-failed")
        outcome, reason = self._complete(receipt, final)
        if outcome != "completed":
            return self._fail(reason or "service-refused-completion")
        return "completed"

    # phases ---------------------------------------------------------------

    def run(self) -> str:
        try:
            cfg = AdaptationConfig.from_campaign(self.campaign, self.inputs_root, self.work_dir)
        except AdaptationConfigRejected as exc:
            return self._fail("adaptation-config-rejected: " + "; ".join(exc.issues))
        if self.store is None:
            return self._fail(
                "artifact-store-required: a qlora-adaptation campaign persists checkpoints, "
                "the candidate and its receipts remotely (AIVO_TRAINING_OBJECT_STORE_BUCKET)"
            )
        prior = _as_dict(self.campaign.get("progress"))
        with _Heartbeat(
            self.client, self.campaign_id, self.heartbeat_seconds, self.progress.snapshot
        ):
            self._heartbeat("admitted")
            if str(prior.get("phase") or "") in RECONCILABLE_PHASES:
                reconciled = self._reconcile_remote(prior)
                if reconciled is not None:
                    return reconciled
            return self._execute(cfg, prior)

    def _execute(self, cfg: AdaptationConfig, prior: Mapping[str, Any]) -> str:
        run_config = load_optional_json(cfg.documents["runConfig"]) or {}
        pins = _pins(run_config)
        self._heartbeat("materializing")
        materialization, report = _materialize(cfg, self.store, self.keyring, pins)
        if materialization is None:
            return self._fail(
                f"materialization-{report.get('outcome')}: "
                + "; ".join(str(i) for i in report.get("issues") or [])
            )
        if materialization.digest != cfg.materialization_digest:
            return self._fail(
                f"materialization-digest-mismatch:{materialization.digest}!="
                f"{cfg.materialization_digest}"
            )
        # The plan's campaign id (the signed request's) is the object-key
        # slug; the service binds it to the campaign name.
        campaign_slug = str(self.campaign.get("campaign_name") or "")
        run_id = cfg.run_id or str(
            _as_dict(run_config.get("boundedExperiment")).get("runId") or "bounded-01"
        )
        scratch = self.work_dir / self.campaign_id / READBACK_DIRNAME
        persister = RemoteCheckpointPersister(
            self.store,
            campaign_slug=campaign_slug,
            run_id=run_id,
            progress=self.progress,
            signals=self.signals,
            scratch_dir=scratch,
            sleep=self.persist_sleep,
            on_persisted=self._heartbeat,
        )
        adapter_name = str(
            (load_optional_json(cfg.documents["sftConfig"]) or {}).get("adapterName")
        )
        run_dir = cfg.output_dir / adapter_name / run_id
        resume_from: Path | None = None
        local_receipt = _read_receipt(run_dir)
        reference = _as_dict(prior.get("checkpoint"))
        # A previous incarnation finished training and lost the rest: trust
        # ONLY what the signed receipt vouches for (bytes hashed), never the
        # directory's existence.
        if (
            local_receipt is not None
            and local_receipt.get("status") == "completed"
            and not candidate_mod.run_integrity_issues(run_dir, local_receipt, self.keyring)
        ):
            logger.info("completed run found on the volume; skipping training")
            assembled = self._assemble(cfg, materialization, pins, persister, None)
            if assembled is None:
                return "failed"
            return self._finish(cfg, assembled, run_dir, local_receipt, persister)
        if reference.get("remoteKey"):
            try:
                resume_from = download_checkpoint(self.store, reference, run_dir)
            except Exception as exc:
                return self._fail(
                    f"resume-from-remote-failed:{type(exc).__name__}: {str(exc)[:200]}"
                )
            self.progress.set_checkpoint(
                dict(reference), steps_done=int(reference.get("step") or 0)
            )
            logger.info("resuming from remote checkpoint step %s", reference.get("step"))
        assembled = self._assemble(cfg, materialization, pins, persister, resume_from)
        if assembled is None:
            return "failed"
        self.progress.steps_planned = assembled.plan.max_steps
        self._heartbeat("running")
        release_authority = bool(self.campaign.get("approved_by"))
        with self.signals.installed():
            envelope = self.run_qlora_fn(
                assembled.config,
                dry_run=False,
                release_authority=release_authority,
                keyring=self.keyring,
                allow_unsigned=False,
                run_inputs=assembled.run_inputs,
            )
        status = str(envelope.get("status"))
        if status == "blocked_real_env":
            return self._fail("blocked-real-env: " + "; ".join(envelope.get("issues") or []))
        if status == "cancelled":
            return self._suspend(run_id)
        if status == "stopped" and envelope.get("quarantine"):
            return self._fail("run-quarantined: " + "; ".join(envelope.get("issues") or []))
        if status != "completed":
            return self._fail(_reason_text(status, envelope))
        receipt = _read_receipt(run_dir)
        if receipt is None:
            return self._fail("run-receipt-missing: the envelope completed without a run receipt")
        return self._finish(cfg, assembled, run_dir, receipt, persister)

    def _assemble(
        self,
        cfg: AdaptationConfig,
        materialization: MaterializedInputs,
        pins: RunPins,
        persister: RemoteCheckpointPersister,
        resume_from: Path | None,
    ) -> AssembledRun | None:
        try:
            assembled = _assemble_run(
                cfg,
                self.campaign,
                materialization,
                pins,
                inputs_root=self.inputs_root,
                keyring=self.keyring,
                signals=self.signals,
                on_checkpoint=persister,
                resume_from=resume_from,
            )
        except (OSError, ValueError, KeyError, TypeError) as exc:
            self._fail(f"run-inputs-unresolvable:{type(exc).__name__}: {str(exc)[:200]}")
            return None
        if assembled.issues:
            self._fail("run-inputs-rejected: " + "; ".join(assembled.issues))
            return None
        return assembled

    def _suspend(self, run_id: str) -> str:
        reference = self.progress.checkpoint or {}
        checkpoint = {
            "runId": run_id,
            "step": int(reference.get("step") or 0),
            "sha256": reference.get("sha256"),
            "remoteKey": reference.get("remoteKey"),
            "manifestKey": reference.get("manifestKey"),
            "resume": "remote-checkpoint" if reference else "from-start",
        }
        self.progress.set_phase("interrupted")
        try:
            self.client.suspend(self.campaign_id, checkpoint, self.progress.snapshot())
        except (CampaignProtocolError, OSError) as exc:
            return self._fail(f"suspend-refused:{exc}")
        logger.info("campaign %s suspended at step %s", self.campaign_id, checkpoint["step"])
        return "suspended"

    def _finish(
        self,
        cfg: AdaptationConfig,
        assembled: AssembledRun,
        run_dir: Path,
        receipt: dict[str, Any],
        persister: RemoteCheckpointPersister,
    ) -> str:
        self._heartbeat("training-completed")
        integrity = candidate_mod.run_integrity_issues(run_dir, receipt, self.keyring)
        if integrity:
            return self._fail("run-receipt-rejected: " + "; ".join(integrity))
        pair = candidate_mod.peft_pair_issues(
            run_dir,
            receipt,
            base_snapshot_dir=cfg.snapshot_dir,
            snapshot_document=assembled.snapshot_document,
        )
        if pair:
            return self._fail("candidate-refused: " + "; ".join(pair))
        receipt_digest = _canonical_digest({k: v for k, v in receipt.items() if k != "signature"})
        self.progress.add_receipt_digest(receipt_digest)
        # Upload the run's objects (receipted export, PEFT pair, checkpoints +
        # sidecars, receipt) — write-once, idempotent for identical bytes.
        self._heartbeat("upload-pending")
        try:
            for key, path in run_object_keys(
                run_dir, receipt, include_manifests=True, include_peft=True
            ):
                self.store.put(key, path)
        except Exception as exc:
            return self._fail(f"run-upload-failed:{type(exc).__name__}: {str(exc)[:200]}")
        peft_file = run_dir / PEFT_SUBDIR / ADAPTER_FILENAME
        peft_sha = file_sha256_hex(peft_file)
        self.progress.peft_adapter = {
            "remoteKey": f"adapters/{receipt.get('adapterName')}/{peft_sha}/{ADAPTER_FILENAME}",
            "sha256": "sha256:" + peft_sha,
        }
        self._heartbeat("evaluating")
        assets_doc = None
        if "evaluationAssets" in cfg.documents:
            assets_doc = load_optional_json(cfg.documents["evaluationAssets"])
        evaluation = self.evaluator(
            EvaluationContext(
                run_dir=run_dir,
                receipt=receipt,
                suite_version=str(self.campaign.get("eval_suite_version") or ""),
                snapshot_dir=cfg.snapshot_dir,
                materialization=assembled.materialization,
                assets_document=assets_doc,
                keyring=self.keyring,
            )
        )
        candidate_dir = run_dir / CANDIDATE_DIRNAME
        if candidate_dir.exists():
            # a previous incarnation's bundle: rebuilt from the receipted
            # bytes, never trusted as-is
            shutil.rmtree(candidate_dir)
        export = candidate_mod.finalize_candidate(
            run_dir,
            receipt,
            campaign_request=assembled.request,
            materialization_descriptor=assembled.materialization.descriptor,
            recipe=assembled.recipe,
            image_digest=assembled.request.container_digest,
            source_sha=assembled.request.source_sha,
            gpu_profile=assembled.recipe.hardware_profile if assembled.recipe else None,
            evaluation_record=evaluation,
            model_id=str(self.campaign.get("family_member") or ""),
            model_version=str(self.campaign.get("model_version") or ""),
            output_dir=candidate_dir,
            base_snapshot_document=assembled.snapshot_document,
            base_snapshot_dir=cfg.snapshot_dir,
            checkpoint_records=persister.records,
            keyring=self.keyring,
        )
        if not export.completed:
            return self._fail(f"candidate-{export.outcome}: " + "; ".join(export.issues))
        assert export.candidate is not None
        extra_keys = {}
        for record in persister.records:
            extra_keys[f"checkpoint:step-{record['step']}"] = record["remoteKey"]
            extra_keys[f"checkpointManifest:step-{record['step']}"] = record["manifestKey"]
        upload = candidate_mod.upload_candidate(
            self.store,
            export,
            candidate_document_path=run_dir / candidate_mod.CANDIDATE_FILENAME,
            extra_keys=extra_keys,
        )
        if upload.get("status") != "PASS":
            failed = [o for o in upload.get("objects") or [] if o.get("status") != "PASS"]
            return self._fail(
                f"candidate-upload-{str(upload.get('status')).lower()}: "
                + "; ".join(f"{o.get('name')}:{o.get('reason')}" for o in failed[:5])
            )
        candidate = export.candidate
        self.progress.bundle = {
            "remoteKey": candidate["remoteKeys"]["candidate"],
            "bundleDigest": candidate["bundleDigest"],
        }
        self.progress.add_receipt_digest(str(candidate["receipts"]["evaluation"]))
        self._heartbeat("upload-pending")
        scratch = run_dir / READBACK_DIRNAME
        verification = candidate_mod.verify_candidate_remote(
            self.store, candidate, scratch_dir=scratch
        )
        if verification.get("status") != "PASS":
            return self._fail(
                f"candidate-remote-verification-{str(verification.get('status')).lower()}: "
                + "; ".join(verification.get("issues") or [])
            )
        final = candidate_mod.finalize_eligibility(candidate, verification)
        candidate_mod.write_candidate_document(run_dir / candidate_mod.CANDIDATE_FILENAME, final)
        (run_dir / "remote-verification.json").write_text(
            json.dumps(verification, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        self._heartbeat("candidate-ready" if final["eligible"] else "evaluation-failed")
        outcome, reason = self._complete(receipt, final)
        if outcome != "completed":
            return self._fail(reason or "service-refused-completion")
        for name in RUNNER_OWNED_SCRATCH:
            shutil.rmtree(run_dir / name, ignore_errors=True)
        shutil.rmtree(self.work_dir / self.campaign_id / READBACK_DIRNAME, ignore_errors=True)
        logger.info(
            "campaign %s completed: bundle %s eligible=%s",
            self.campaign_id,
            final["bundleDigest"],
            final["eligible"],
        )
        return "completed"


def run_adaptation_campaign(
    campaign: Mapping[str, Any],
    client: CampaignClient,
    *,
    work_dir: str | Path,
    artifact_store: Any,
    inputs_root: str | Path,
    heartbeat_seconds: float = 60.0,
    keyring: SigningKeyring | None = None,
    run_qlora_fn: RunQlora | None = None,
    evaluator: Evaluator | None = None,
    signals: TrainingSignals | None = None,
    persist_sleep: Callable[[float], None] = time.sleep,
) -> str:
    """Execute one claimed ``qlora-adaptation`` campaign. Returns the
    terminal outcome: ``"completed"`` (a proved completion — eligible or
    not), ``"suspended"`` (clean preemption with a remote checkpoint
    reference) or ``"failed"`` (reported through ``fail`` with its reason).

    ``run_qlora_fn`` / ``evaluator`` / ``signals`` / ``persist_sleep`` are
    seams for tests; on the Pod they are the real envelope, the real
    evaluator, fresh signals and ``time.sleep``."""
    job = _CampaignJob(
        campaign,
        client,
        work_dir=Path(work_dir),
        artifact_store=artifact_store,
        inputs_root=Path(inputs_root),
        heartbeat_seconds=heartbeat_seconds,
        keyring=keyring if keyring is not None else keyring_from_env(),
        run_qlora_fn=run_qlora_fn or run_qlora,
        evaluator=evaluator or evaluate_exported_candidate,
        signals=signals or TrainingSignals(),
        persist_sleep=persist_sleep,
    )
    return job.run()


__all__ = [
    "CONFIG_KIND",
    "JOB_KIND",
    "OPTIONAL_DOCUMENTS",
    "PHASES",
    "PROGRESS_KIND",
    "RECONCILABLE_PHASES",
    "RELEASE_SOURCES",
    "REQUIRED_DOCUMENTS",
    "RUNNER_OWNED_SCRATCH",
    "AdaptationConfig",
    "AdaptationConfigRejected",
    "AssembledRun",
    "EvaluationContext",
    "Progress",
    "RemoteCheckpointPersister",
    "checkpoint_object_keys",
    "download_checkpoint",
    "evaluate_exported_candidate",
    "run_adaptation_campaign",
]
