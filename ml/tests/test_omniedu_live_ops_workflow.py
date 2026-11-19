"""Tests for governed RunPod OmniEdu live operations CLI and GitHub Actions workflow."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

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
    (snap / "preprocessor_config.json").write_text('{"image_processor_type":"qwen"}', encoding="utf-8")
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
    (bad / "config.json").write_text('{"model_type":"qwen3_5","auto_map":{"x":"y"}}', encoding="utf-8")
    (bad / "weights.pt").write_bytes(b"pickle")
    (bad / "helper.py").write_text("print(1)\n", encoding="utf-8")
    bad_scan = omniedu_live_ops.scan_local_snapshot_dir(bad, artifact_format="safetensors")
    assert bad_scan["valid"] is False
    assert any("forbidden-file-detected:weights.pt" in i for i in bad_scan["issues"])
    assert any("forbidden-file-detected:helper.py" in i for i in bad_scan["issues"])
    assert any("remote-code-key-forbidden-in-config.json" in i for i in bad_scan["issues"])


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


class _FakeS3:
    def __init__(self) -> None:
        self.objects: dict[tuple[str, str], bytes] = {}
        self.uploads: dict[str, tuple[str, str, dict[int, bytes]]] = {}
        self.aborted: list[str] = []
        self._seq = 0

    def put_object(self, *, Bucket: str, Key: str, Body: bytes) -> dict[str, str]:
        self.objects[(Bucket, Key)] = bytes(Body)
        return {"ETag": f'"put-{len(Body)}"'}

    def create_multipart_upload(self, *, Bucket: str, Key: str) -> dict[str, str]:
        self._seq += 1
        uid = f"upload-{self._seq}"
        self.uploads[uid] = (Bucket, Key, {})
        return {"UploadId": uid}

    def upload_part(
        self, *, Bucket: str, Key: str, UploadId: str, PartNumber: int, Body: bytes
    ) -> dict[str, str]:
        b, k, parts = self.uploads[UploadId]
        assert (b, k) == (Bucket, Key)
        parts[PartNumber] = bytes(Body)
        return {"ETag": f'"part-{PartNumber}-{len(Body)}"'}

    def complete_multipart_upload(
        self, *, Bucket: str, Key: str, UploadId: str, MultipartUpload: dict
    ) -> dict[str, str]:
        b, k, parts = self.uploads.pop(UploadId)
        assert (b, k) == (Bucket, Key)
        assembled = b"".join(parts[p["PartNumber"]] for p in MultipartUpload["Parts"])
        self.objects[(Bucket, Key)] = assembled
        return {"ETag": f'"mp-{len(assembled)}"'}

    def abort_multipart_upload(self, *, Bucket: str, Key: str, UploadId: str) -> None:
        self.uploads.pop(UploadId, None)
        self.aborted.append(UploadId)

    def head_object(self, *, Bucket: str, Key: str) -> dict[str, int]:
        return {"ContentLength": len(self.objects[(Bucket, Key)])}


def test_zero_disk_streaming_multipart_upload_and_abort_on_error():
    import hashlib

    import pytest

    s3 = _FakeS3()

    # Small file -> single PutObject.
    small = b"hello-config"
    r1 = omniedu_live_ops.stream_to_s3_with_sha256(
        [b"hello-", b"config"], s3, "zwm555gmyp", "k/small.json", part_size_bytes=64
    )
    assert r1["multipart"] is False
    assert r1["bytes"] == len(small)
    assert r1["sha256"] == hashlib.sha256(small).hexdigest()
    assert s3.objects[("zwm555gmyp", "k/small.json")] == small

    # Large file -> Multipart across 3 parts (exact + trailing remainder).
    large = b"0123456789abcdef" * 3 + b"XYZ"
    r2 = omniedu_live_ops.stream_to_s3_with_sha256(
        [large[:10], large[10:25], large[25:]],
        s3,
        "zwm555gmyp",
        "k/model.safetensors",
        part_size_bytes=16,
        expected_bytes=len(large),
    )
    assert r2["multipart"] is True
    assert r2["parts"] == 4
    assert r2["bytes"] == len(large)
    assert r2["sha256"] == hashlib.sha256(large).hexdigest()
    assert s3.objects[("zwm555gmyp", "k/model.safetensors")] == large

    # Mid-stream failure aborts multipart upload cleanly.
    def _failing_chunks():
        yield b"A" * 20
        raise RuntimeError("network-reset")

    with pytest.raises(RuntimeError, match="network-reset"):
        omniedu_live_ops.stream_to_s3_with_sha256(
            _failing_chunks(), s3, "zwm555gmyp", "k/broken.safetensors", part_size_bytes=16
        )
    assert len(s3.aborted) == 1
    assert ("zwm555gmyp", "k/broken.safetensors") not in s3.objects


def test_acquire_and_stream_to_s3_parity_and_preupload_fail_closed(tmp_path):
    files = {
        "config.json": b'{"model_type":"qwen3_5"}',
        "tokenizer_config.json": b'{"chat_template":"..."}',
        "preprocessor_config.json": b'{"image_processor_type":"qwen"}',
        "LICENSE": b"Apache-2.0\n",
        "model.safetensors": b"S" * 50,
        "configuration.json": b'{"ignored":true}',
        ".gitattributes": b"*.safetensors filter=lfs\n",
    }
    snap = tmp_path / "parity_snap"
    snap.mkdir()
    for name, raw in files.items():
        (snap / name).write_bytes(raw)
    local_scan = omniedu_live_ops.scan_local_snapshot_dir(snap, artifact_format="safetensors")

    s3 = _FakeS3()
    stream_scan = omniedu_live_ops.acquire_and_stream_to_s3(
        listed_files=[{"path": k, "size": len(v)} for k, v in files.items()],
        open_stream=lambda p: [files[p][:13], files[p][13:]],
        s3=s3,
        bucket="zwm555gmyp",
        s3_prefix="snapshots/omni-edu-9b/" + "b" * 40,
        artifact_format="safetensors",
        part_size_bytes=16,
        max_retries=0,
    )
    assert stream_scan["valid"] is True
    assert stream_scan["uploadedObjects"] == 5
    assert stream_scan["primaryWeightObject"] == "model.safetensors"
    assert set(stream_scan["skippedFiles"]) == {".gitattributes", "configuration.json"}
    assert stream_scan["weightsDigest"] == local_scan["weightsDigest"]
    assert stream_scan["tokenizerDigest"] == local_scan["tokenizerDigest"]
    assert stream_scan["chatTemplateDigest"] == local_scan["chatTemplateDigest"]
    assert stream_scan["processorDigest"] == local_scan["processorDigest"]
    assert stream_scan["licenseTextDigest"] == local_scan["licenseTextDigest"]

    # Tainted listing refuses BEFORE any HTTP download or S3 write.
    called: list[str] = []
    s3_tainted = _FakeS3()
    tainted = omniedu_live_ops.acquire_and_stream_to_s3(
        listed_files=[
            {"path": "config.json", "size": 10},
            {"path": "model.safetensors", "size": 10},
            {"path": "custom_layer.py", "size": 10},
        ],
        open_stream=lambda p: called.append(p) or [b""],
        s3=s3_tainted,
        bucket="zwm555gmyp",
        s3_prefix="snapshots/omni-edu-9b/" + "c" * 40,
        max_retries=0,
    )
    assert tainted["valid"] is False
    assert called == []
    assert s3_tainted.objects == {}

    # Remote-code key in config.json refuses BEFORE uploading anything to S3.
    s3_bad_cfg = _FakeS3()
    bad_cfg = omniedu_live_ops.acquire_and_stream_to_s3(
        listed_files=[
            {"path": "config.json", "size": 34},
            {"path": "model.safetensors", "size": 10},
        ],
        open_stream=lambda p: [b'{"auto_map":{"AutoModel":"x.Y"}}'] if p == "config.json" else [b"0" * 10],
        s3=s3_bad_cfg,
        bucket="zwm555gmyp",
        s3_prefix="snapshots/omni-edu-9b/" + "d" * 40,
        max_retries=0,
    )
    assert bad_cfg["valid"] is False
    assert any("remote-code-key-forbidden-in-config.json" in i for i in bad_cfg["issues"])
    assert s3_bad_cfg.objects == {}

