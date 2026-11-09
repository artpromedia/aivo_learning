"""Training loop for ``aivo-kt`` (CC-32) — REAL code, CPU-runnable.

Masked next-step binary cross-entropy over :class:`FeatureWindow`s built
from the TRAIN side of a verified :class:`aivo_ml.kt.splits.KtSplit`.
What the loop guarantees, and the tests prove:

* the dataset is a verified ``aivo_kt_event_sequences`` release
  (:mod:`.dataset`); a release flagged with deleted records or a revoked
  source refuses the run (deletion lineage → retraining, never training
  on the flagged release);
* the split is re-verified (:func:`aivo_ml.kt.splits.split_issues`)
  before the first step — a learner or tenant on both sides, a train
  event in the gap or an eval label before the cutoff refuses;
* skill vocabulary and normalisation statistics come from the train side
  only; calibration uses a learner-disjoint CALIBRATION partition carved
  out of train (never the eval split);
* seeds fixed, one thread: byte-identical ``model.bin`` for the same
  inputs;
* the receipt is written by the loop from its own outcome (``failed`` +
  reason + no signature on a crash; ``completed`` signed only with a key);
* telemetry (objective, batch construction, calibration temperature,
  steps, losses, peak RSS, throughput, wall, an honest cost line) is
  digested into the receipt;
* the device is SELECTED and MEASURED, never assumed: ``TrainConfig.device``
  (``cpu`` | ``cuda``) is resolved by :func:`resolve_device` — ``cuda``
  without CUDA is refused (:class:`DeviceUnavailable`, BLOCKED_REAL_ENV)
  — and the telemetry / receipt environment label is derived from the
  declared environment (``fixture`` | ``pod``), the device actually used
  and the release's data origin (:func:`environment_label`); a Pod run
  can never be stamped ``fixture`` and a CPU run can never be stamped
  ``cuda``.
"""

from __future__ import annotations

import hashlib
import json
import random
import resource
import time
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import torch
from torch import nn

from aivo_ml.kt import KT_MODEL_ID
from aivo_ml.kt.dataset import KT_FAMILY, KtDataset, KtDatasetRefused
from aivo_ml.kt.features import (
    FEATURE_SCHEMA_VERSION,
    KtSequence,
    LabeledWindow,
    SkillVocabulary,
    TrainStats,
    digest_of,
    feature_vocabulary_digest,
)
from aivo_ml.kt.models import (
    BaseModelNotApproved,
    KtModel,
    KtModelConfig,
    build_model,
    save_model,
    set_seeds,
)
from aivo_ml.kt.splits import KtSplit, SplitRefused, split_issues
from aivo_ml.receipts import (
    SigningKeyring,
    TrainingInputs,
    TrainingReceipt,
    TrainingRun,
    sign_receipt,
)

TRAINER_VERSION = "1.1.0"
TRACK = "track-b"
DEVICES: tuple[str, ...] = ("cpu", "cuda")
ENVIRONMENTS: tuple[str, ...] = ("fixture", "pod")
OBJECTIVE = "masked-next-step-bce/1"
TRAINER_SIGNER = "aivo_ml.kt.train"
RECEIPT_FILE = "receipt.json"
TELEMETRY_FILE = "training-telemetry.json"
SPLIT_FILE = "split.json"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class DeviceUnavailable(RuntimeError):
    """The requested accelerator is not present here (BLOCKED_REAL_ENV) —
    the run refuses instead of silently training on the CPU."""


@dataclass(frozen=True)
class TrainConfig:
    epochs: int = 8
    batch_size: int = 64
    learning_rate: float = 5e-3
    weight_decay: float = 1e-4
    max_steps: int = 0
    seed: int = 20260901
    grad_clip: float = 1.0
    #: Share of TRAIN learners held out (learner-disjoint) for temperature
    #: calibration.
    calibration_learner_fraction: float = 0.2
    #: History length the windows carry (≤ the feature cap).
    window_len: int = 64
    #: Requested device: ``cpu`` or ``cuda`` (refused when CUDA is absent).
    device: str = "cpu"
    #: Declared environment: ``fixture`` (a local machinery run) or ``pod``
    #: (a qualified RunPod Pod). The label in the telemetry is derived from
    #: this AND the measured device AND the data origin — never a literal.
    environment: str = "fixture"

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.epochs <= 0 or self.batch_size <= 0:
            issues.append("epochs and batch_size must be positive")
        if self.learning_rate <= 0:
            issues.append("learning_rate must be positive")
        if not 0 < self.calibration_learner_fraction < 1:
            issues.append("calibration_learner_fraction must be in (0, 1)")
        if self.max_steps < 0:
            issues.append("max_steps must be >= 0")
        if self.window_len <= 0:
            issues.append("window_len must be positive")
        if self.device not in DEVICES:
            issues.append(f"device must be one of {DEVICES}: {self.device!r}")
        if self.environment not in ENVIRONMENTS:
            issues.append(f"environment must be one of {ENVIRONMENTS}: {self.environment!r}")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {**asdict(self), "objective": OBJECTIVE, "trainerVersion": TRAINER_VERSION}

    def digest(self) -> str:
        return digest_of(self.to_dict())


def calibration_partition(
    sequences: Sequence[KtSequence], fraction: float, seed: int
) -> tuple[list[KtSequence], list[KtSequence]]:
    """Learner-disjoint fit / calibration partition of the TRAIN side by a
    salted hash of the learner surrogate (deterministic)."""
    learners = sorted({s.learner_surrogate for s in sequences})
    if len(learners) < 2:
        return list(sequences), []
    ordered = sorted(
        learners, key=lambda k: hashlib.sha256(f"{seed}|calibration|{k}".encode()).hexdigest()
    )
    n_cal = max(1, round(fraction * len(ordered)))
    n_cal = min(n_cal, len(ordered) - 1)
    calib = set(ordered[:n_cal])
    fit = [s for s in sequences if s.learner_surrogate not in calib]
    cal = [s for s in sequences if s.learner_surrogate in calib]
    return fit, cal


def resolve_device(requested: str) -> dict[str, Any]:
    """Measure the device the run will use. ``cuda`` is honoured only when
    CUDA is actually available — otherwise :class:`DeviceUnavailable`
    (BLOCKED_REAL_ENV): a GPU run is never silently downgraded to the CPU.
    The device NAME is recorded (a product name, never a Pod id)."""
    if requested not in DEVICES:
        raise ValueError(f"device must be one of {DEVICES}: {requested!r}")
    cuda_available = bool(torch.cuda.is_available())
    if requested == "cuda":
        if not cuda_available:
            raise DeviceUnavailable(
                "device=cuda requested but torch.cuda.is_available() is False here "
                "(BLOCKED_REAL_ENV: run on a qualified Pod, or pass device=cpu for a "
                "machinery-only run)"
            )
        name: str | None = str(torch.cuda.get_device_name(0))
    else:
        name = None
    return {
        "requested": requested,
        "used": requested,
        "cudaAvailable": cuda_available,
        "deviceName": name,
        "threads": torch.get_num_threads(),
    }


def environment_label(environment: str, device_used: str, data_origin: str | None) -> str:
    """The honest environment string: declared environment, MEASURED
    device and the release's data origin, with the readiness caveat that
    applies. Never a literal ``cpu-fixture``."""
    origin = data_origin or "unknown"
    if environment == "fixture":
        return (
            f"fixture/{device_used}/{origin} (a local machinery run is never a PASS for a "
            "GPU/production gate)"
        )
    caveat = (
        "qualification is decided by the scorecard on real data, never by this label"
        if device_used == "cuda"
        else "declared pod but the run used the CPU: not a GPU run"
    )
    return f"pod/{device_used}/{origin} ({caveat})"


def cost_estimate(wall_seconds: float, usd_per_hour: float | None) -> dict[str, Any]:
    if usd_per_hour is None:
        return {
            "usd": None,
            "basis": "unavailable: no hourly rate supplied (RunPod Pod pricing is BLOCKED_REAL_ENV here)",
            "wallSeconds": round(wall_seconds, 3),
        }
    return {
        "usd": round(wall_seconds / 3600.0 * usd_per_hour, 6),
        "basis": f"wall-clock {wall_seconds:.1f}s x operator-supplied {usd_per_hour} USD/h",
        "wallSeconds": round(wall_seconds, 3),
    }


@dataclass
class TrainingResult:
    receipt: TrainingReceipt
    telemetry: dict[str, Any]
    run_dir: Path
    model: KtModel | None

    @property
    def status(self) -> str:
        return self.receipt.run.status


def dataset_training_blockers(dataset: KtDataset) -> list[str]:
    """Why this dataset may not be trained on (lineage + family facts)."""
    issues: list[str] = []
    if dataset.family != KT_FAMILY:
        issues.append(f"dataset-family-not-kt:{dataset.family}")
    if dataset.contains_deleted_records:
        issues.append("dataset-carries-deleted-records:retrain-on-the-rebuilt-release")
    if dataset.contains_revoked_source:
        issues.append("dataset-carries-revoked-source")
    if not dataset.sequences:
        issues.append("dataset-empty")
    return issues


def train_kt(
    dataset: KtDataset,
    split: KtSplit,
    model_config: KtModelConfig,
    train_config: TrainConfig,
    out_dir: str | Path,
    *,
    keyring: SigningKeyring | None = None,
    signer: str = TRAINER_SIGNER,
    model_version: str = "0.1.0-fixture",
    dedup_report_digest: str | None = None,
    contamination_report_digest: str | None = None,
    usd_per_hour: float | None = None,
    fail_at_step: int | None = None,
) -> TrainingResult:
    """Train, calibrate, save, receipt. Fail closed on inputs; a crash is
    recorded, never hidden."""
    issues = [*model_config.validate(), *train_config.validate()]
    if issues:
        if any(i.startswith("base-model-not-approved") for i in issues):
            raise BaseModelNotApproved("; ".join(issues))
        raise ValueError("configuration invalid: " + "; ".join(issues))
    blockers = dataset_training_blockers(dataset)
    if blockers:
        raise KtDatasetRefused(blockers)
    leaks = split_issues(split)
    if leaks:
        raise SplitRefused(leaks)

    device = resolve_device(train_config.device)  # refuses cuda without CUDA
    label = environment_label(train_config.environment, device["used"], dataset.data_origin)

    run_dir = Path(out_dir)
    run_dir.mkdir(parents=True, exist_ok=True)
    fit_seqs, cal_seqs = calibration_partition(
        split.train, train_config.calibration_learner_fraction, train_config.seed
    )
    stats = TrainStats.fit(fit_seqs, fitted_on=split.report.train_learner_digest)
    vocabulary = SkillVocabulary.from_sequences(split.train)
    model = build_model(model_config, vocabulary, stats).to(device["used"])
    window_len = min(train_config.window_len, model_config.max_len)
    fit_split = KtSplit(train=fit_seqs, eval=[], config=split.config, report=split.report)
    cal_split = KtSplit(train=cal_seqs, eval=[], config=split.config, report=split.report)
    fit_windows: list[LabeledWindow] = fit_split.train_windows(window_len)
    cal_windows: list[LabeledWindow] = cal_split.train_windows(window_len)
    if not fit_windows:
        raise SplitRefused(["no-train-windows-after-calibration-partition"])

    set_seeds(train_config.seed)
    optimizer = torch.optim.AdamW(
        model.module.parameters(),
        lr=train_config.learning_rate,
        weight_decay=train_config.weight_decay,
    )
    bce = nn.BCEWithLogitsLoss()
    steps_per_epoch = (len(fit_windows) + train_config.batch_size - 1) // train_config.batch_size
    planned = steps_per_epoch * train_config.epochs
    if train_config.max_steps:
        planned = min(planned, train_config.max_steps)

    started = _now()
    clock = time.perf_counter()
    rng = random.Random(train_config.seed)  # noqa: S311 - reproducible batch order, not security
    step = 0
    labels_seen = 0
    epoch_losses: list[float] = []
    final_loss: float | None = None
    status = "running"
    failure: str | None = None
    temperature: float | None = None
    try:
        for _epoch in range(train_config.epochs):
            order = list(fit_windows)
            rng.shuffle(order)
            model.module.train()
            losses: list[float] = []
            for start in range(0, len(order), train_config.batch_size):
                if step >= planned:
                    break
                if fail_at_step is not None and step == fail_at_step:
                    raise RuntimeError(f"planted-failure-at-step-{step}")
                batch = order[start : start + train_config.batch_size]
                logits = model.logits([lw.window for lw in batch])
                y = torch.tensor([1.0 if lw.label else 0.0 for lw in batch], device=logits.device)
                loss = bce(logits, y)
                if not torch.isfinite(loss):
                    raise RuntimeError("non-finite loss")
                optimizer.zero_grad(set_to_none=True)
                loss.backward()
                if train_config.grad_clip > 0:
                    nn.utils.clip_grad_norm_(model.module.parameters(), train_config.grad_clip)
                optimizer.step()
                losses.append(float(loss.item()))
                labels_seen += len(batch)
                step += 1
            if losses:
                epoch_losses.append(sum(losses) / len(losses))
                final_loss = epoch_losses[-1]
            if step >= planned:
                break
        temperature = model.fit_temperature(
            [lw.window for lw in cal_windows], [lw.label for lw in cal_windows]
        )
        status = "completed"
    except Exception as exc:  # the receipt must record ANY failure, never hide one
        status = "failed"
        failure = f"{type(exc).__name__}: {exc}"
    wall = time.perf_counter() - clock
    finished = _now()

    artifact_digest = ""
    cal_loss: float | None = None
    if status == "completed":
        model.module.eval()
        if cal_windows:
            with torch.no_grad():
                logits = model.logits([lw.window for lw in cal_windows])
                y = torch.tensor(
                    [1.0 if lw.label else 0.0 for lw in cal_windows], device=logits.device
                )
                cal_loss = float(bce(logits, y).item())
        artifact_digest = save_model(model, run_dir, model_version)

    peak_rss_mb = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0
    telemetry: dict[str, Any] = {
        "trainerVersion": TRAINER_VERSION,
        "objective": OBJECTIVE,
        "track": TRACK,
        "modelId": KT_MODEL_ID,
        "modelVersion": model_version,
        "modelKind": model_config.kind,
        "modelConfigDigest": model_config.digest(),
        "trainConfigDigest": train_config.digest(),
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
        "featureVocabularyDigest": feature_vocabulary_digest(),
        "skillGraphVersion": vocabulary.skill_graph_version,
        "skillVocabularyDigest": vocabulary.digest(),
        "trainStatsDigest": stats.digest(),
        "datasetDigest": dataset.digest(),
        "releaseId": dataset.release_id,
        "releaseManifestDigest": dataset.release_manifest_digest,
        "dataOrigin": dataset.data_origin,
        "split": split.report.to_dict(),
        "splitDigest": split.report.digest(),
        "calibration": {
            "fitLearners": len({s.learner_surrogate for s in fit_seqs}),
            "calibrationLearners": len({s.learner_surrogate for s in cal_seqs}),
            "calibrationWindows": len(cal_windows),
            "temperature": None if temperature is None else round(temperature, 6),
            "calibrationLoss": None if cal_loss is None else round(cal_loss, 6),
        },
        "batchConstruction": {
            "batchSize": train_config.batch_size,
            "windowLen": window_len,
            "trainWindows": len(fit_windows),
            "shuffle": f"seeded-random/{train_config.seed}",
        },
        "stepsPlanned": planned,
        "stepsCompleted": step,
        "epochLosses": [round(x, 6) for x in epoch_losses],
        "finalTrainLoss": round(final_loss, 6) if final_loss is not None else None,
        "labelsSeen": labels_seen,
        "wallSeconds": round(wall, 3),
        "throughputWindowsPerSecond": round(labels_seen / wall, 3) if wall > 0 else None,
        "peakRssMb": round(peak_rss_mb, 1),
        "device": device["used"],
        "deviceRequested": device["requested"],
        "deviceName": device["deviceName"],
        "cudaAvailable": device["cudaAvailable"],
        "threads": device["threads"],
        "torchVersion": torch.__version__,
        "cost": cost_estimate(wall, usd_per_hour),
        "environmentDeclared": train_config.environment,
        "environment": label,
        "status": status,
        "failureReason": failure,
        "seed": train_config.seed,
    }
    (run_dir / SPLIT_FILE).write_text(
        json.dumps(
            {
                "scheme": split.report.scheme,
                "report": split.report.to_dict(),
                "train": sorted(s.record_id for s in split.train),
                "eval": sorted(s.record_id for s in split.eval),
                "fit": sorted(s.record_id for s in fit_seqs),
                "calibration": sorted(s.record_id for s in cal_seqs),
            },
            indent=2,
            sort_keys=True,
        )
        + "\n",
        encoding="utf-8",
    )
    (run_dir / TELEMETRY_FILE).write_text(
        json.dumps(telemetry, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    telemetry_digest = digest_of(telemetry)

    receipt = TrainingReceipt(
        model_id=KT_MODEL_ID,
        model_version=model_version,
        track=TRACK,
        artifact_digest=artifact_digest,
        inputs=TrainingInputs(
            corpus_manifest_digest=dataset.dataset_manifest_digest,
            tokenizer_digest=feature_vocabulary_digest(),
            config_digest=digest_of(
                {
                    "model": model_config.to_dict(),
                    "train": train_config.to_dict(),
                    "datasetDigest": dataset.digest(),
                    "releaseManifestDigest": dataset.release_manifest_digest,
                    "splitDigest": split.report.digest(),
                    "skillVocabularyDigest": vocabulary.digest(),
                }
            ),
            dedup_report_digest=dedup_report_digest,
            contamination_report_digest=contamination_report_digest,
            data_origin=dataset.data_origin,
            base_model=None,
            base_model_license=None,
        ),
        run=TrainingRun(
            status=status,
            started_at=started,
            finished_at=finished,
            steps_completed=step,
            steps_planned=planned,
            tokens_seen=labels_seen,
            final_loss=final_loss,
            failure_reason=failure,
            world_size=1,
        ),
        notes=f"aivo-kt {model_config.kind} telemetry {telemetry_digest}; environment {label}",
    )
    if status == "completed" and keyring is not None:
        sign_receipt(receipt, signer, keyring, finished)
    (run_dir / RECEIPT_FILE).write_text(
        json.dumps(receipt.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return TrainingResult(
        receipt=receipt,
        telemetry=telemetry,
        run_dir=run_dir,
        model=model if status == "completed" else None,
    )
