"""CC-32 — the ``aivo-kt`` training loop on a tiny CPU fixture.

What these tests can honestly prove: the loop refuses a flagged release
and a leaking split before the first step, fits statistics and the
vocabulary on the train side only, calibrates on a learner-disjoint
partition, records every tracked quantity, writes the receipt from its
own outcome (a planted crash → ``failed`` + reason + no signature) and
reproduces ``model.bin`` byte for byte for the same seed. They do NOT
show that anything trains well at scale, and the telemetry says so.
"""

from __future__ import annotations

import json
import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "kt"))

from kt_testkit import KEYRING, cutoff_day, release_kt_sequences

from aivo_ml.kt.dataset import KtDatasetRefused, load_released_kt_sequences
from aivo_ml.kt.models import MODEL_FILE, BaseModelNotApproved, KtModelConfig
from aivo_ml.kt.splits import KtSplit, SplitConfig, SplitRefused, split_sequences
from aivo_ml.kt.train import (
    RECEIPT_FILE,
    SPLIT_FILE,
    TELEMETRY_FILE,
    TrainConfig,
    calibration_partition,
    cost_estimate,
    train_kt,
)
from aivo_ml.receipts import verify_receipt

FAST = TrainConfig(epochs=2, batch_size=32)


@pytest.fixture(scope="module")
def prepared(tmp_path_factory):
    fx = release_kt_sequences(tmp_path_factory.mktemp("kt-train"))
    dataset = load_released_kt_sequences(fx["release_dir"], fx["store"], KEYRING)
    split = split_sequences(
        dataset.sequences, SplitConfig(cutoff_day=cutoff_day(), min_learners_per_tenant=2)
    )
    return {"fx": fx, "dataset": dataset, "split": split}


def test_calibration_partition_is_learner_disjoint_and_deterministic(prepared):
    fit, cal = calibration_partition(prepared["split"].train, 0.25, seed=1)
    assert fit and cal
    assert {s.learner_surrogate for s in fit}.isdisjoint({s.learner_surrogate for s in cal})
    again = calibration_partition(prepared["split"].train, 0.25, seed=1)
    assert [s.record_id for s in again[1]] == [s.record_id for s in cal]


def test_training_completes_records_every_tracked_quantity_and_signs_the_receipt(
    prepared, tmp_path
):
    split = prepared["split"]
    result = train_kt(
        prepared["dataset"], split, KtModelConfig(), FAST, tmp_path / "run", keyring=KEYRING
    )
    assert result.status == "completed" and result.model is not None
    receipt = result.receipt
    assert receipt.signature is not None and verify_receipt(receipt, KEYRING) == []
    assert receipt.model_id == "aivo-kt" and receipt.track == "track-b"
    assert receipt.artifact_digest.startswith("sha256:")
    assert receipt.inputs.data_origin == prepared["dataset"].data_origin
    assert receipt.inputs.base_model is None
    assert receipt.run.steps_completed == receipt.run.steps_planned > 0
    tele = result.telemetry
    for key in (
        "objective",
        "featureVocabularyDigest",
        "skillVocabularyDigest",
        "trainStatsDigest",
        "datasetDigest",
        "splitDigest",
        "calibration",
        "batchConstruction",
        "epochLosses",
        "peakRssMb",
        "throughputWindowsPerSecond",
        "cost",
        "environment",
    ):
        assert key in tele, key
    assert tele["device"] == "cpu" and tele["threads"] == 1
    assert tele["calibration"]["temperature"] is not None
    assert tele["calibration"]["calibrationLearners"] > 0
    assert tele["cost"]["usd"] is None  # no hourly rate here: BLOCKED_REAL_ENV, never invented
    assert "never a PASS" in tele["environment"]
    assert len(tele["epochLosses"]) == FAST.epochs
    for name in (MODEL_FILE, RECEIPT_FILE, TELEMETRY_FILE, SPLIT_FILE):
        assert (tmp_path / "run" / name).exists()
    split_doc = json.loads((tmp_path / "run" / SPLIT_FILE).read_text())
    assert set(split_doc["fit"]).isdisjoint(split_doc["calibration"])
    assert set(split_doc["train"]).isdisjoint(split_doc["eval"])
    # Vocabulary and statistics come from the TRAIN side only.
    train_skills = {e.skill_id for s in split.train for e in s.events}
    assert set(result.model.vocabulary.skills) == train_skills
    assert result.model.stats.fitted_on == split.report.train_learner_digest


def test_the_same_seed_reproduces_the_artifact_byte_for_byte(prepared, tmp_path):
    a = train_kt(
        prepared["dataset"],
        prepared["split"],
        KtModelConfig(),
        FAST,
        tmp_path / "a",
        keyring=KEYRING,
    )
    b = train_kt(
        prepared["dataset"],
        prepared["split"],
        KtModelConfig(),
        FAST,
        tmp_path / "b",
        keyring=KEYRING,
    )
    assert a.receipt.artifact_digest == b.receipt.artifact_digest
    assert (tmp_path / "a" / MODEL_FILE).read_bytes() == (tmp_path / "b" / MODEL_FILE).read_bytes()
    c = train_kt(
        prepared["dataset"],
        prepared["split"],
        KtModelConfig(seed=7),
        replace(FAST, seed=7),
        tmp_path / "c",
        keyring=KEYRING,
    )
    assert c.receipt.artifact_digest != a.receipt.artifact_digest


def test_a_planted_crash_yields_a_failed_unsigned_receipt_and_no_weights(prepared, tmp_path):
    result = train_kt(
        prepared["dataset"],
        prepared["split"],
        KtModelConfig(),
        FAST,
        tmp_path / "crash",
        keyring=KEYRING,
        fail_at_step=1,
    )
    assert result.status == "failed" and result.model is None
    assert result.receipt.signature is None
    assert result.receipt.artifact_digest == ""
    assert "planted-failure-at-step-1" in (result.receipt.run.failure_reason or "")
    assert not (tmp_path / "crash" / MODEL_FILE).exists()
    doc = json.loads((tmp_path / "crash" / RECEIPT_FILE).read_text())
    assert doc["run"]["status"] == "failed" and doc.get("signature") is None


def test_without_a_key_the_receipt_stays_unsigned(prepared, tmp_path):
    result = train_kt(
        prepared["dataset"], prepared["split"], KtModelConfig(), FAST, tmp_path / "nokey"
    )
    assert result.status == "completed" and result.receipt.signature is None
    assert verify_receipt(result.receipt, KEYRING) != []


def test_a_flagged_release_a_leaking_split_and_an_unapproved_base_refuse_the_run(
    prepared, tmp_path
):
    dataset, split = prepared["dataset"], prepared["split"]
    flagged = replace(dataset, contains_deleted_records=True)
    with pytest.raises(KtDatasetRefused) as exc:
        train_kt(flagged, split, KtModelConfig(), FAST, tmp_path / "flagged", keyring=KEYRING)
    assert "dataset-carries-deleted-records:retrain-on-the-rebuilt-release" in exc.value.issues
    revoked = replace(dataset, contains_revoked_source=True)
    with pytest.raises(KtDatasetRefused):
        train_kt(revoked, split, KtModelConfig(), FAST, tmp_path / "revoked", keyring=KEYRING)
    leaking = KtSplit(
        train=[*split.train, split.eval[0]],
        eval=split.eval,
        config=split.config,
        report=split.report,
    )
    with pytest.raises(SplitRefused) as exc:
        train_kt(dataset, leaking, KtModelConfig(), FAST, tmp_path / "leak", keyring=KEYRING)
    assert any(i.startswith("learner-on-both-sides") for i in exc.value.issues)
    with pytest.raises(BaseModelNotApproved):
        train_kt(
            dataset,
            split,
            KtModelConfig(base_model="hub/kt-base"),
            FAST,
            tmp_path / "base",
            keyring=KEYRING,
        )
    with pytest.raises(ValueError, match="configuration invalid"):
        train_kt(dataset, split, KtModelConfig(), TrainConfig(epochs=0), tmp_path / "cfg")


def test_cost_estimate_is_honest_without_a_rate():
    assert cost_estimate(120.0, None)["usd"] is None
    assert "BLOCKED_REAL_ENV" in cost_estimate(120.0, None)["basis"]
    assert cost_estimate(3600.0, 2.5)["usd"] == pytest.approx(2.5)


def test_the_device_is_measured_and_cuda_is_refused_when_absent(prepared, tmp_path):
    """The environment label is derived from the declared environment, the
    MEASURED device and the data origin — never a literal ``cpu-fixture``;
    ``device=cuda`` without CUDA is refused (BLOCKED_REAL_ENV), never a
    silent CPU run."""
    import torch

    from aivo_ml.kt.train import (
        DeviceUnavailable,
        environment_label,
        resolve_device,
    )

    assert TrainConfig(device="tpu").validate() and TrainConfig(environment="laptop").validate()
    with pytest.raises(ValueError):
        train_kt(
            prepared["dataset"],
            prepared["split"],
            KtModelConfig(),
            TrainConfig(epochs=1, device="tpu"),
            tmp_path / "tpu",
        )
    cpu = resolve_device("cpu")
    assert cpu["used"] == "cpu" and cpu["deviceName"] is None
    if torch.cuda.is_available():  # a real accelerator: the name is recorded, the run uses it
        cuda = resolve_device("cuda")
        assert cuda["used"] == "cuda" and cuda["deviceName"]
        assert "cuda" in environment_label("pod", "cuda", "synthetic")
    else:
        with pytest.raises(DeviceUnavailable, match="BLOCKED_REAL_ENV"):
            resolve_device("cuda")
        with pytest.raises(DeviceUnavailable):
            train_kt(
                prepared["dataset"],
                prepared["split"],
                KtModelConfig(),
                TrainConfig(epochs=1, device="cuda", environment="pod"),
                tmp_path / "cuda",
            )
        assert not (tmp_path / "cuda").exists()  # refused before anything was written
    # A declared Pod run never carries the fixture label; a CPU run says so.
    result = train_kt(
        prepared["dataset"],
        prepared["split"],
        KtModelConfig(),
        TrainConfig(epochs=1, batch_size=32, environment="pod"),
        tmp_path / "pod",
    )
    tele = result.telemetry
    assert tele["environmentDeclared"] == "pod" and tele["device"] == "cpu"
    assert (
        tele["environment"].startswith("pod/cpu/synthetic")
        and "not a GPU run" in tele["environment"]
    )
    assert "cpu-fixture" not in tele["environment"] and "fixture" not in tele["environment"]
    assert "cpu-fixture" not in result.receipt.notes and tele["environment"] in result.receipt.notes
    assert tele["deviceRequested"] == "cpu" and tele["cudaAvailable"] == torch.cuda.is_available()
    # And the fixture label carries the measured device and the data origin.
    fixture = environment_label("fixture", "cpu", "synthetic")
    assert fixture.startswith("fixture/cpu/synthetic") and "never a PASS" in fixture
