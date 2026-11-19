"""Tests for governed RunPod OmniEdu live operations CLI and GitHub Actions workflow."""

from __future__ import annotations

import json
import re
import sys
import types
from pathlib import Path

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
RUNPOD_SCRIPTS = REPO_ROOT / "infra" / "runpod" / "scripts"
if str(RUNPOD_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(RUNPOD_SCRIPTS))

import omniedu_live_ops  # noqa: E402

WORKFLOW_PATH = REPO_ROOT / ".github" / "workflows" / "runpod-omniedu-operations.yml"
SHA40_RE = re.compile(r"@[0-9a-f]{40}$")


def test_workflow_enforces_dispatch_only_minimal_permissions_and_pinned_actions():
    raw = WORKFLOW_PATH.read_text(encoding="utf-8")
    doc = yaml.safe_load(raw)

    # Trigger is strictly workflow_dispatch (never push/PR auto-spend).
    triggers = doc.get("on") or doc.get(True)
    assert list(triggers.keys()) == ["workflow_dispatch"]
    assert doc["permissions"] == {"contents": "read"}

    # Must NEVER touch production k8s/Helm/cluster secrets (production-mutation-graph invariant).
    code_lines = "\n".join(line for line in raw.splitlines() if not line.lstrip().startswith("#"))
    assert "PRODUCTION_" not in code_lines
    assert "environment: production" not in code_lines
    assert "aivo-prod" not in code_lines
    assert "helm " not in code_lines
    assert "kubectl " not in code_lines

    # Every GitHub Action `uses:` must be pinned to an exact 40-hex commit SHA.
    for job_name, job in doc["jobs"].items():
        for step in job["steps"]:
            uses = step.get("uses")
            if uses:
                assert SHA40_RE.search(uses), f"{job_name}: unpinned action {uses}"
                if uses.startswith("actions/checkout@"):
                    assert step.get("with", {}).get("persist-credentials") is False

    acquire_steps = doc["jobs"]["acquire-snapshot"]["steps"]
    disk_guard_index = next(
        i
        for i, step in enumerate(acquire_steps)
        if step.get("name") == "Make room and guard disk space for snapshot download"
    )
    install_index = next(
        i
        for i, step in enumerate(acquire_steps)
        if step.get("name") == "Install pinned acquisition clients (apply only)"
    )
    download_index = next(
        i
        for i, step in enumerate(acquire_steps)
        if step.get("name") == "Execute acquire-and-pin (dry-run plan unless apply=true)"
    )
    disk_guard = acquire_steps[disk_guard_index]
    assert disk_guard.get("if") == "inputs.apply"
    assert "sudo rm -rf /usr/local/lib/android /usr/share/dotnet /opt/ghc" in disk_guard["run"]
    assert "available_bytes < required_bytes" in disk_guard["run"]
    assert disk_guard_index < install_index < download_index


def test_acquire_and_pin_dry_run_and_local_policy_scanner(tmp_path):
    # Non-40-hex revision (e.g. mutable branch 'main') is refused.
    rc = omniedu_live_ops.main(
        ["acquire-and-pin", "--candidate", "omni-edu-9b", "--revision", "main"]
    )
    assert rc == 2

    # Dry-run plan with valid 40-hex revision succeeds cleanly without downloading.
    out_plan = tmp_path / "plan.json"
    rc = omniedu_live_ops.main(
        [
            "acquire-and-pin",
            "--candidate",
            "omni-edu-9b",
            "--revision",
            "a" * 40,
            "--out",
            str(out_plan),
        ]
    )
    assert rc == 0
    report = json.loads(out_plan.read_text(encoding="utf-8"))
    assert report["outcome"] == "DRY_RUN_PLAN_ONLY"
    assert report["weightsDownloaded"] is False
    assert report["targetSnapshotPrefix"] == f"snapshots/omni-edu-9b/{'a' * 40}"

    # Clean local snapshot dir produces deterministic SHA-256 digests.
    snap = tmp_path / "clean_snap"
    snap.mkdir()
    (snap / "config.json").write_text('{"model_type":"qwen3_5"}', encoding="utf-8")
    (snap / "tokenizer_config.json").write_text('{"chat_template":"..."}', encoding="utf-8")
    (snap / "preprocessor_config.json").write_text(
        '{"image_processor_type":"qwen"}', encoding="utf-8"
    )
    (snap / "LICENSE").write_text("Apache-2.0\n", encoding="utf-8")
    (snap / "model-00001-of-00001.safetensors").write_bytes(b"fake-safetensors-bytes")

    scan = omniedu_live_ops.scan_local_snapshot_dir(snap, artifact_format="safetensors")
    assert scan["valid"] is True, scan["issues"]
    assert scan["weightsDigest"].startswith("sha256:")
    assert scan["tokenizerDigest"].startswith("sha256:")
    assert scan["chatTemplateDigest"].startswith("sha256:")
    assert scan["processorDigest"].startswith("sha256:")
    assert scan["licenseTextDigest"].startswith("sha256:")

    # Forbidden pickle / python / auto_map files fail closed!
    bad = tmp_path / "bad_snap"
    bad.mkdir()
    (bad / "config.json").write_text(
        '{"model_type":"qwen3_5","auto_map":{"x":"y"}}', encoding="utf-8"
    )
    (bad / "weights.pt").write_bytes(b"pickle")
    (bad / "helper.py").write_text("print(1)\n", encoding="utf-8")
    bad_scan = omniedu_live_ops.scan_local_snapshot_dir(bad, artifact_format="safetensors")
    assert bad_scan["valid"] is False
    assert any("forbidden-file-detected:weights.pt" in i for i in bad_scan["issues"])
    assert any("forbidden-file-detected:helper.py" in i for i in bad_scan["issues"])
    assert any("remote-code-key-forbidden-in-config.json" in i for i in bad_scan["issues"])


def test_snapshot_object_key_uses_an_existing_weight_or_shard_index(tmp_path):
    prefix = "snapshots/omni-edu-9b/" + "a" * 40

    assert (
        omniedu_live_ops._snapshot_object_key(
            prefix,
            tmp_path,
            [{"path": "model.safetensors"}],
            "safetensors",
        )
        == f"{prefix}/model.safetensors"
    )

    index_path = tmp_path / "model.safetensors.index.json"
    index_path.write_text(
        json.dumps(
            {
                "weight_map": {
                    "tensor.one": "model-00001-of-00002.safetensors",
                    "tensor.two": "model-00002-of-00002.safetensors",
                }
            }
        ),
        encoding="utf-8",
    )
    try:
        assert (
            omniedu_live_ops._snapshot_object_key(
                prefix,
                tmp_path,
                [
                    {"path": "model-00001-of-00002.safetensors"},
                    {"path": "model-00002-of-00002.safetensors"},
                    {"path": "model.safetensors.index.json"},
                ],
                "safetensors",
            )
            == f"{prefix}/model.safetensors.index.json"
        )
    finally:
        index_path.unlink()

    assert (
        omniedu_live_ops._snapshot_object_key(
            prefix,
            tmp_path,
            [{"path": "model-Q8_0.gguf"}, {"path": "mmproj-model-f16.gguf"}],
            "gguf",
        )
        == f"{prefix}/model-Q8_0.gguf"
    )


def test_apply_report_key_is_an_uploaded_object_for_single_file_snapshot(
    tmp_path, monkeypatch, capsys
):
    revision = "a" * 40
    uploaded: set[str] = set()

    def fake_snapshot_download(*, repo_id, revision, local_dir, token, ignore_patterns):
        assert repo_id == "lhpku20010120/Omni-Edu-9B"
        assert revision == "a" * 40
        assert token is None
        root = Path(local_dir)
        root.mkdir(parents=True)
        (root / "config.json").write_text('{"model_type":"qwen3_5"}', encoding="utf-8")
        (root / "model.safetensors").write_bytes(b"synthetic safetensors fixture")

    def fake_upload_file(filename, bucket, key):
        assert Path(filename).is_file()
        assert bucket == "zwm555gmyp"
        uploaded.add(key)

    fake_hub = types.ModuleType("huggingface_hub")
    fake_hub.snapshot_download = fake_snapshot_download
    fake_boto3 = types.ModuleType("boto3")
    fake_boto3.client = lambda *args, **kwargs: types.SimpleNamespace(upload_file=fake_upload_file)
    monkeypatch.setitem(sys.modules, "huggingface_hub", fake_hub)
    monkeypatch.setitem(sys.modules, "boto3", fake_boto3)
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "test-access-key")
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_SECRET_KEY", "test-secret-key")

    report_path = tmp_path / "acquire-report.json"
    rc = omniedu_live_ops.main(
        [
            "acquire-and-pin",
            "--candidate",
            "omni-edu-9b",
            "--revision",
            revision,
            "--apply",
            "--out",
            str(report_path),
        ]
    )

    assert rc == 0, capsys.readouterr().out
    report = json.loads(report_path.read_text(encoding="utf-8"))
    expected_key = f"snapshots/omni-edu-9b/{revision}/model.safetensors"
    assert report["snapshotObjectKey"] == expected_key
    assert report["pinningPatch"]["snapshotObjectKey"] == expected_key
    assert expected_key in uploaded
    assert report["uploadedObjects"] == len(uploaded)


def test_snapshot_object_key_refuses_shards_without_an_uploaded_index(tmp_path):
    with pytest.raises(ValueError, match="snapshot-weight-index-missing-or-ambiguous"):
        omniedu_live_ops._snapshot_object_key(
            "snapshots/omni-edu-9b/" + "a" * 40,
            tmp_path,
            [{"path": "model-00001-of-00002.safetensors"}],
            "safetensors",
        )


def test_pod_lifecycle_plan_succeeds_and_create_refuses_unconfirmed_or_unpinned(tmp_path):
    out_plan = tmp_path / "pod-plan.json"
    rc = omniedu_live_ops.main(
        [
            "pod-lifecycle",
            "--action",
            "plan",
            "--manifest",
            "aivo-omniedu-9b-tutor-a",
            "--out",
            str(out_plan),
        ]
    )
    assert rc == 0
    plan_doc = json.loads(out_plan.read_text(encoding="utf-8"))
    assert plan_doc["outcome"] == "PLAN_BLOCKED_UNPINNED"
    assert plan_doc["executeIssues"]

    # Create without confirmation token and with unpinned digests MUST exit 2.
    out_create = tmp_path / "pod-create.json"
    rc_create = omniedu_live_ops.main(
        [
            "pod-lifecycle",
            "--action",
            "create",
            "--manifest",
            "aivo-omniedu-9b-tutor-a",
            "--out",
            str(out_create),
        ]
    )
    assert rc_create == 2
    create_doc = json.loads(out_create.read_text(encoding="utf-8"))
    assert create_doc["outcome"] == "REFUSED"
    assert any("paid-compute-confirmation-required" in i for i in create_doc["issues"])
    assert any("model-snapshot-digest-not-pinned" in i for i in create_doc["issues"])


def test_bakeoff_preflight_reports_honest_blockers_without_fabricating_runs(tmp_path):
    out = tmp_path / "bakeoff.json"
    rc = omniedu_live_ops.main(
        [
            "bakeoff-preflight",
            "--candidate",
            "omni-edu-9b",
            "--hardware-profile",
            "amd-ryzen-ai-max-395-128gb-vllm-rocm",
            "--out",
            str(out),
        ]
    )
    assert rc == 3
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert doc["readyForLiveBakeoff"] is False
    assert doc["executedRuns"] == []
    assert any("unpinned-sourceRevision" in b for b in doc["blockers"])
