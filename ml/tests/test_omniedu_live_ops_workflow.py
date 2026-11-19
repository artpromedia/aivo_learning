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


@pytest.mark.parametrize("hf_token", [None, "hf_explicit_test_token"])
def test_apply_report_key_is_an_uploaded_object_for_single_file_snapshot(
    tmp_path, monkeypatch, capsys, hf_token
):
    revision = "a" * 40
    fixture_files = {
        "config.json": b'{"model_type":"qwen3_5"}',
        "model.safetensors": b"synthetic safetensors fixture",
    }
    fake_s3 = _FakeS3()
    seen_s3_kwargs: dict[str, object] = {}

    class _FakeRepoFile:
        def __init__(self, path: str, size: int) -> None:
            self.path = path
            self.size = size

    class _FakeHfApi:
        def __init__(self, *, token=None) -> None:
            assert token == hf_token

        def list_repo_tree(self, *, repo_id: str, revision: str, recursive: bool):
            assert repo_id == "lhpku20010120/Omni-Edu-9B"
            assert revision == "a" * 40
            assert recursive is True
            return [_FakeRepoFile(p, len(b)) for p, b in fixture_files.items()]

    class _FakeResp:
        def __init__(self, data: bytes) -> None:
            self._data = data

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def raise_for_status(self) -> None:
            return None

        def iter_content(self, chunk_size: int):
            yield self._data

    def fake_get(url: str, *, headers, stream, allow_redirects, timeout):
        assert headers.get("Accept-Encoding") == "identity"
        assert headers.get("authorization") == f"Bearer {hf_token or 'hf_cached_login'}"
        assert stream is True
        assert allow_redirects is True
        rel = url.rsplit("/", 1)[-1]
        return _FakeResp(fixture_files[rel])

    class _FakeConfig:
        def __init__(self, **kwargs) -> None:
            self.kwargs = kwargs

    def fake_boto3_client(service: str, **kwargs):
        assert service == "s3"
        seen_s3_kwargs.update(kwargs)
        return fake_s3

    fake_hub = types.ModuleType("huggingface_hub")
    fake_hub.HfApi = _FakeHfApi
    fake_hub.hf_hub_url = lambda *, repo_id, filename, revision: f"https://hf.test/{filename}"
    fake_hf_api = types.ModuleType("huggingface_hub.hf_api")
    fake_hf_api.RepoFile = _FakeRepoFile

    def fake_build_hf_headers(*, token=None):
        # The real SDK resolves a cached CLI login when HF_TOKEN is unset and token is None.
        assert token == hf_token
        return {
            "user-agent": "huggingface_hub/test",
            "authorization": f"Bearer {token or 'hf_cached_login'}",
        }

    fake_hub_utils = types.ModuleType("huggingface_hub.utils")
    fake_hub_utils.build_hf_headers = fake_build_hf_headers
    fake_requests = types.ModuleType("requests")
    fake_requests.get = fake_get
    fake_boto3 = types.ModuleType("boto3")
    fake_boto3.client = fake_boto3_client
    fake_botocore = types.ModuleType("botocore")
    fake_botocore_cfg = types.ModuleType("botocore.config")
    fake_botocore_cfg.Config = _FakeConfig

    monkeypatch.setitem(sys.modules, "huggingface_hub", fake_hub)
    monkeypatch.setitem(sys.modules, "huggingface_hub.hf_api", fake_hf_api)
    monkeypatch.setitem(sys.modules, "huggingface_hub.utils", fake_hub_utils)
    monkeypatch.setitem(sys.modules, "requests", fake_requests)
    monkeypatch.setitem(sys.modules, "boto3", fake_boto3)
    monkeypatch.setitem(sys.modules, "botocore", fake_botocore)
    monkeypatch.setitem(sys.modules, "botocore.config", fake_botocore_cfg)
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "test-access-key")
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_SECRET_KEY", "test-secret-key")
    if hf_token is None:
        monkeypatch.delenv("HF_TOKEN", raising=False)
    else:
        monkeypatch.setenv("HF_TOKEN", hf_token)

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
    uploaded = {key for _bucket, key in fake_s3.objects}
    assert report["snapshotObjectKey"] == expected_key
    assert report["pinningPatch"]["snapshotObjectKey"] == expected_key
    assert expected_key in uploaded
    assert report["uploadedObjects"] == len(uploaded)
    cfg_kwargs = seen_s3_kwargs["config"].kwargs
    assert cfg_kwargs["signature_version"] == "s3v4"
    assert cfg_kwargs["s3"]["addressing_style"] == "path"
    assert cfg_kwargs["s3"]["payload_signing_enabled"] is True


def test_snapshot_object_key_refuses_shards_without_an_uploaded_index(tmp_path):
    with pytest.raises(ValueError, match="snapshot-weight-index-missing-or-ambiguous"):
        omniedu_live_ops._snapshot_object_key(
            "snapshots/omni-edu-9b/" + "a" * 40,
            tmp_path,
            [{"path": "model-00001-of-00002.safetensors"}],
            "safetensors",
        )

    # Streaming path also refuses sharded weights without index BEFORE any S3 write.
    s3_bad_layout = _FakeS3()
    bad_layout = omniedu_live_ops.acquire_and_stream_to_s3(
        listed_files=[
            {"path": "config.json", "size": 24},
            {"path": "model-00001-of-00002.safetensors", "size": 10},
        ],
        open_stream=lambda p: [b'{"model_type":"qwen3_5"}'] if p == "config.json" else [b"0" * 10],
        s3=s3_bad_layout,
        bucket="zwm555gmyp",
        s3_prefix="snapshots/omni-edu-9b/" + "e" * 40,
        max_retries=0,
    )
    assert bad_layout["valid"] is False
    assert bad_layout["outcomeOverride"] == "REFUSED_SNAPSHOT_LAYOUT"
    assert any("snapshot-weight-index-missing-or-ambiguous" in i for i in bad_layout["issues"])
    assert s3_bad_layout.objects == {}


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


@pytest.mark.parametrize("standalone_template", [False, True])
def test_acquire_and_stream_to_s3_parity_and_preupload_fail_closed(tmp_path, standalone_template):
    files = {
        "config.json": b'{"model_type":"qwen3_5"}',
        "tokenizer_config.json": b'{"chat_template":"..."}',
        "preprocessor_config.json": b'{"image_processor_type":"qwen"}',
        "LICENSE": b"Apache-2.0\n",
        "model.safetensors": b"S" * 50,
        "configuration.json": b'{"ignored":true}',
        ".gitattributes": b"*.safetensors filter=lfs\n",
    }
    if standalone_template:
        files["tokenizer_config.json"] = b'{"tokenizer_class":"TokenizersBackend"}'
        files["chat_template.jinja"] = b"{{ messages[0]['content'] }}"
        files["trainer_state.json"] = b'{"training_only":true}'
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
    assert stream_scan["uploadedObjects"] == (6 if standalone_template else 5)
    assert stream_scan["primaryWeightObject"] == "model.safetensors"
    expected_skipped = {".gitattributes", "configuration.json"}
    if standalone_template:
        expected_skipped.add("trainer_state.json")
        import hashlib

        template = files["chat_template.jinja"]
        assert (
            s3.objects[("zwm555gmyp", f"snapshots/omni-edu-9b/{'b' * 40}/chat_template.jinja")]
            == template
        )
        assert stream_scan["chatTemplateDigest"] == "sha256:" + hashlib.sha256(template).hexdigest()
    assert set(stream_scan["skippedFiles"]) == expected_skipped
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
        open_stream=lambda p: (
            [b'{"auto_map":{"AutoModel":"x.Y"}}'] if p == "config.json" else [b"0" * 10]
        ),
        s3=s3_bad_cfg,
        bucket="zwm555gmyp",
        s3_prefix="snapshots/omni-edu-9b/" + "d" * 40,
        max_retries=0,
    )
    assert bad_cfg["valid"] is False
    assert any("remote-code-key-forbidden-in-config.json" in i for i in bad_cfg["issues"])
    assert s3_bad_cfg.objects == {}


def test_tokenizer_config_without_template_does_not_claim_a_template_digest(tmp_path):
    files = {
        "config.json": b'{"model_type":"qwen3_5"}',
        "tokenizer_config.json": b'{"tokenizer_class":"TokenizersBackend"}',
        "model.safetensors": b"synthetic weights",
    }
    for name, raw in files.items():
        (tmp_path / name).write_bytes(raw)
    local = omniedu_live_ops.scan_local_snapshot_dir(tmp_path)
    streamed = omniedu_live_ops.acquire_and_stream_to_s3(
        listed_files=[{"path": name, "size": len(raw)} for name, raw in files.items()],
        open_stream=lambda name: [files[name]],
        s3=_FakeS3(),
        bucket="test-bucket",
        s3_prefix="snapshots/test",
        max_retries=0,
    )
    assert local["chatTemplateDigest"] is None
    assert streamed["chatTemplateDigest"] is None


@pytest.mark.parametrize("template", [b" \n", b"\xff"])
def test_invalid_standalone_template_is_refused_before_upload(tmp_path, template):
    files = {
        "config.json": b'{"model_type":"qwen3_5"}',
        "chat_template.jinja": template,
        "model.safetensors": b"synthetic weights",
    }
    for name, raw in files.items():
        (tmp_path / name).write_bytes(raw)
    s3 = _FakeS3()
    local = omniedu_live_ops.scan_local_snapshot_dir(tmp_path)
    streamed = omniedu_live_ops.acquire_and_stream_to_s3(
        listed_files=[{"path": name, "size": len(raw)} for name, raw in files.items()],
        open_stream=lambda name: [files[name]],
        s3=s3,
        bucket="test-bucket",
        s3_prefix="snapshots/test",
        max_retries=0,
    )
    assert local["valid"] is False
    assert streamed["valid"] is False
    assert any("chat-template-" in issue for issue in streamed["issues"])
    assert s3.objects == {}


def test_template_prefetch_stops_at_the_metadata_size_limit(monkeypatch):
    policy = omniedu_live_ops._policy_for_format("safetensors")
    policy.max_json_bytes = 32
    monkeypatch.setattr(omniedu_live_ops, "_policy_for_format", lambda _: policy)
    s3 = _FakeS3()
    with pytest.raises(ValueError, match=r"metadata-exceeds-max-bytes:chat_template\.jinja"):
        omniedu_live_ops.acquire_and_stream_to_s3(
            listed_files=[
                {"path": "chat_template.jinja", "size": None},
                {"path": "model.safetensors", "size": 1},
            ],
            open_stream=lambda _: [b"x" * 17, b"x" * 16],
            s3=s3,
            bucket="test-bucket",
            s3_prefix="snapshots/test",
            max_retries=0,
        )
    assert s3.objects == {}


def test_prefetch_and_upload_retry_transient_stream_failures(monkeypatch):
    delays = []
    monkeypatch.setattr(omniedu_live_ops.time, "sleep", delays.append)
    index_raw = json.dumps(
        {
            "weight_map": {
                "tensor.one": "model-00001-of-00002.safetensors",
                "tensor.two": "model-00002-of-00002.safetensors",
            }
        }
    ).encode()
    files = {
        "config.json": b'{"model_type":"qwen3_5"}',
        "model.safetensors.index.json": index_raw,
        "model-00001-of-00002.safetensors": b"1" * 10,
        "model-00002-of-00002.safetensors": b"2" * 10,
    }
    listed = [{"path": k, "size": len(v)} for k, v in files.items()]
    prefix = "snapshots/omni-edu-9b/" + "f" * 40

    def flaky_open_stream(failures: dict[str, int], opened: list[str]):
        def _open(rel: str):
            opened.append(rel)
            data = files[rel]
            if failures.get(rel, 0) > 0:
                failures[rel] -= 1

                def _reset_mid_stream():
                    yield data[:5]
                    raise ConnectionResetError(f"reset:{rel}")

                return _reset_mid_stream()
            return [data]

        return _open

    opened: list[str] = []
    s3 = _FakeS3()
    scan = omniedu_live_ops.acquire_and_stream_to_s3(
        listed_files=listed,
        open_stream=flaky_open_stream(
            {
                "config.json": 1,
                "model.safetensors.index.json": 1,
                "model-00002-of-00002.safetensors": 1,
            },
            opened,
        ),
        s3=s3,
        bucket="zwm555gmyp",
        s3_prefix=prefix,
        max_retries=1,
    )
    assert scan["valid"] is True
    assert scan["snapshotObjectKey"] == f"{prefix}/model.safetensors.index.json"
    assert opened.count("config.json") == 2
    assert opened.count("model.safetensors.index.json") == 2
    assert opened.count("model-00002-of-00002.safetensors") == 2
    assert (
        delays == [omniedu_live_ops._policy_for_format("safetensors").retry_base_delay_seconds] * 3
    )
    # Partial bytes from the failed attempts are discarded, never uploaded.
    for rel, raw in files.items():
        assert s3.objects[("zwm555gmyp", f"{prefix}/{rel}")] == raw

    # Exhausted index retries refuse before any S3 write.
    for retries in (0, 1):
        opened_exhausted = []
        s3_exhausted = _FakeS3()
        with pytest.raises(
            ConnectionResetError, match=re.escape("reset:model.safetensors.index.json")
        ):
            omniedu_live_ops.acquire_and_stream_to_s3(
                listed_files=listed,
                open_stream=flaky_open_stream(
                    {"model.safetensors.index.json": retries + 1}, opened_exhausted
                ),
                s3=s3_exhausted,
                bucket="zwm555gmyp",
                s3_prefix=prefix,
                max_retries=retries,
            )
        assert opened_exhausted.count("model.safetensors.index.json") == retries + 1
        assert s3_exhausted.objects == {}
