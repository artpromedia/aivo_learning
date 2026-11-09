"""CC-36 — the Secure Cloud benchmark profile records are honest
fail-closed templates: recorded image pins, unresolved model snapshots,
no ports, hard spend/idle caps, and the
training A100 is structurally NOT part of the inference topology."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
from aivo_runpod.sync import load_config_file

REPO_ROOT = Path(__file__).resolve().parents[2]
DEPLOYMENTS = REPO_ROOT / "infra" / "runpod" / "deployments"
BENCHMARKS = DEPLOYMENTS / "benchmarks"
BENCHMARK_FILES = sorted(BENCHMARKS.glob("*.json"))


@pytest.fixture(scope="module")
def inference_image_digest():
    record = json.loads(
        (REPO_ROOT / "infra/k8s/model-serving/supply-chain-record.json").read_text()
    )
    digest = record["image"]["imageDigest"]
    assert isinstance(digest, str) and re.fullmatch(r"sha256:[0-9a-f]{64}", digest)
    assert digest != "sha256:" + "0" * 64
    return digest


def test_all_three_qualification_profiles_have_a_benchmark_record():
    profiles = {json.loads(p.read_text())["gpuProfile"] for p in BENCHMARK_FILES}
    assert profiles == {"rtx-6000-ada-48gb", "l40s-48gb", "a100-pcie-80gb"}


@pytest.mark.parametrize("path", BENCHMARK_FILES, ids=lambda p: p.name)
def test_benchmark_record_is_refused_only_for_unresolved_snapshot_and_storage(
    path, inference_image_digest
):
    config = load_config_file(path)
    assert config.image_digest == inference_image_digest
    issues = config.validate()
    assert set(issues) == {
        "model-snapshot-digest-not-pinned",
        "storage-binding-resource-not-pinned:weights-cache",
    }, issues
    execute_issues = config.validate_for_execute()
    assert any(
        issue.startswith("execute-refused:model-snapshot-digest-null:") for issue in execute_issues
    )
    assert any(
        issue.startswith("execute-refused:snapshot-object-key-missing:") for issue in execute_issues
    )
    assert any(
        issue.startswith("execute-refused:storage-binding-resource-not-pinned:weights-cache:")
        for issue in execute_issues
    )
    assert not any(issue.startswith("execute-refused:image-digest-") for issue in execute_issues)
    assert config.workload == "inference"
    assert config.cloud_type == "SECURE_CLOUD"
    assert not config.ports and not config.interruptible
    assert config.volume_read_only and config.gpu_count == 1
    assert config.principal == "aivo-model-inference-ro"
    assert config.env["AIVO_RUNTIME_EGRESS_DISABLED"] == "1"
    assert config.env["VLLM_ALLOW_RUNTIME_LORA_UPDATING"] == "0"


@pytest.mark.parametrize("path", BENCHMARK_FILES, ids=lambda p: p.name)
def test_benchmark_record_carries_hard_spend_and_idle_caps(path):
    raw = json.loads(path.read_text())
    spend = raw["spendControls"]
    assert spend["hardStopAtCeiling"] is True
    assert 0 < spend["maxRunHours"] <= 24
    assert 0 < spend["idleShutdownMinutes"] <= 60
    assert spend["maxTotalSpendUsd"] >= spend["maxRunHours"] * raw["costCeilingUsdPerHour"]


@pytest.mark.parametrize("path", BENCHMARK_FILES, ids=lambda p: p.name)
def test_benchmark_record_carries_no_operational_identifiers_or_numbers(
    path, inference_image_digest
):
    text = path.read_text(encoding="utf-8")
    assert not re.search(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", text), path.name
    assert "https://" not in text and "http://" not in text
    assert not re.search(r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}", text)
    raw = json.loads(text)
    assert raw["imageDigest"] == inference_image_digest
    assert raw["modelSnapshotDigest"] is None
    assert raw["snapshotObjectKey"] is None
    assert "BLOCKED_REAL_ENV" in raw["$comment"]


def test_benchmark_records_do_not_leak_into_the_ha_template_set():
    """CC-03's template gate pins deployments/*.json to exactly the two
    inference replicas + one training Pod; benchmark records live in
    benchmarks/ so `deploy.py --all` and the qualification suite never
    treat a benchmark Pod as topology."""
    top_level = sorted(p.name for p in DEPLOYMENTS.glob("*.json"))
    assert top_level == [
        "aivo-ali-inference-a.json",
        "aivo-ali-inference-b.json",
        "aivo-ali-training-a100.json",
    ]


def test_the_training_a100_is_not_the_ha_topology():
    """The single training A100 is a TEMPORARY training Pod: workload
    'training', one replica, writable workspace — structurally disjoint
    from the two-replica read-only inference topology."""
    training = json.loads((DEPLOYMENTS / "aivo-ali-training-a100.json").read_text())
    assert training["workload"] == "training"
    assert training["maxReplicas"] == 1
    assert training["volumeReadOnly"] is False
    inference = [
        json.loads((DEPLOYMENTS / name).read_text())
        for name in ("aivo-ali-inference-a.json", "aivo-ali-inference-b.json")
    ]
    assert all(c["workload"] == "inference" for c in inference)
    assert len(inference) >= 2  # survives the loss of one replica structurally
    # Independent failure domains: different data centers by design.
    assert inference[0]["dataCenterIds"] != inference[1]["dataCenterIds"]
    # And no inference replica reuses the training Pod's identity or profile+key.
    for c in inference:
        assert c["name"] != training["name"]
        assert c["idempotencyKey"] != training["idempotencyKey"]
        assert c["principal"] != training["principal"]
