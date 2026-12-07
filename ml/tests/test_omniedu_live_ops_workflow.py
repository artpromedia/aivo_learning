"""Tests for governed RunPod OmniEdu live operations CLI and GitHub Actions workflow (R26, R27)."""

from __future__ import annotations

import hashlib
import io
import json
import re
import sys
import types
from pathlib import Path
from typing import Any

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
RUNPOD_SCRIPTS = REPO_ROOT / "infra" / "runpod" / "scripts"
if str(RUNPOD_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(RUNPOD_SCRIPTS))

import omniedu_live_ops  # noqa: E402

WORKFLOW_PATH = REPO_ROOT / ".github" / "workflows" / "runpod-omniedu-operations.yml"
SHA40_RE = re.compile(r"@[0-9a-f]{40}$")


class _FakeS3:
    def __init__(self) -> None:
        self.objects: dict[tuple[str, str], bytes] = {}
        self.metadata: dict[tuple[str, str], dict[str, str]] = {}
        self.last_modified: dict[tuple[str, str], str] = {}
        self.uploads: dict[str, tuple[str, str, dict[int, bytes]]] = {}
        self.aborted: list[str] = []
        self.head_checks: list[tuple[str, str]] = []
        self.write_count = 0
        self._seq = 0

    def _record(
        self, Bucket: str, Key: str, Body: bytes, metadata: dict[str, str] | None = None
    ) -> None:
        identity = (Bucket, Key)
        self._seq += 1
        self.objects[identity] = bytes(Body)
        self.metadata[identity] = dict(metadata or {})
        self.last_modified[identity] = f"2026-11-21T00:00:{self._seq:02d}Z"
        self.write_count += 1

    def put_object(self, *, Bucket: str, Key: str, Body: bytes, **kwargs: Any) -> dict[str, str]:
        data = Body.read() if hasattr(Body, "read") else bytes(Body)
        self._record(Bucket, Key, data, kwargs.get("Metadata"))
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
        self._record(Bucket, Key, assembled)
        return {"ETag": f'"mp-{len(assembled)}"'}

    def abort_multipart_upload(self, *, Bucket: str, Key: str, UploadId: str) -> None:
        self.uploads.pop(UploadId, None)
        self.aborted.append(UploadId)

    def head_object(self, *, Bucket: str, Key: str) -> dict[str, Any]:
        self.head_checks.append((Bucket, Key))
        identity = (Bucket, Key)
        if identity not in self.objects:
            error = _FakeS3ClientError("NoSuchKey", 404)
            raise error
        return {
            "ContentLength": len(self.objects[identity]),
            "Metadata": dict(self.metadata.get(identity, {})),
        }

    def get_object(self, *, Bucket: str, Key: str) -> dict[str, Any]:
        identity = (Bucket, Key)
        if identity not in self.objects:
            raise _FakeS3ClientError("NoSuchKey", 404)
        data = self.objects[identity]
        return {"Body": io.BytesIO(data), "ContentLength": len(data)}

    def list_objects_v2(self, *, Bucket: str, Prefix: str) -> dict[str, Any]:
        return {
            "Contents": [
                {"Key": key, "LastModified": self.last_modified[(bucket, key)]}
                for bucket, key in self.objects
                if bucket == Bucket and key.startswith(Prefix)
            ]
        }

    def upload_file(
        self, filename: str, bucket: str, key: str, ExtraArgs: dict[str, Any] | None = None
    ) -> None:
        metadata = (ExtraArgs or {}).get("Metadata")
        self._record(bucket, key, Path(filename).read_bytes(), metadata)

    def download_file(self, bucket: str, key: str, dest: str) -> None:
        identity = (bucket, key)
        if identity not in self.objects:
            raise _FakeS3ClientError("NoSuchKey", 404)
        Path(dest).write_bytes(self.objects[identity])


class _FakeS3ClientError(Exception):
    def __init__(self, code: str, status: int) -> None:
        super().__init__(code)
        self.response = {
            "Error": {"Code": code},
            "ResponseMetadata": {"HTTPStatusCode": status},
        }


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


def test_acquire_and_pin_dry_run_variant_prefixes_and_local_policy_scanner(tmp_path):
    # Non-40-hex revision (e.g. mutable branch 'main') is refused.
    rc = omniedu_live_ops.main(
        ["acquire-and-pin", "--candidate", "omni-edu-9b", "--revision", "main"]
    )
    assert rc == 2

    # Dry-run plans for different formats/precisions of the SAME (slug, revision) MUST get distinct S3 prefixes (R27).
    rev = "a" * 40
    out_bf16 = tmp_path / "plan-bf16.json"
    out_fp8 = tmp_path / "plan-fp8.json"
    out_gguf = tmp_path / "plan-gguf.json"

    for fmt, prec, outp in (
        ("safetensors", "bf16", out_bf16),
        ("safetensors", "fp8", out_fp8),
        ("gguf", "gguf_q8_0", out_gguf),
    ):
        rc = omniedu_live_ops.main(
            [
                "acquire-and-pin",
                "--candidate",
                "omni-edu-9b",
                "--revision",
                rev,
                "--artifact-format",
                fmt,
                "--precision",
                prec,
                "--out",
                str(outp),
            ]
        )
        assert rc == 0

    r_bf16 = json.loads(out_bf16.read_text(encoding="utf-8"))
    r_fp8 = json.loads(out_fp8.read_text(encoding="utf-8"))
    r_gguf = json.loads(out_gguf.read_text(encoding="utf-8"))

    assert r_bf16["outcome"] == "DRY_RUN_PLAN_ONLY"
    assert r_bf16["weightsDownloaded"] is False
    assert r_bf16["targetSnapshotPrefix"] == f"snapshots/omni-edu-9b/{rev}/safetensors/bf16"
    assert r_fp8["targetSnapshotPrefix"] == f"snapshots/omni-edu-9b/{rev}/safetensors/fp8"
    assert r_gguf["targetSnapshotPrefix"] == f"snapshots/omni-edu-9b/{rev}/gguf/gguf_q8_0"
    assert len({r_bf16["targetSnapshotPrefix"], r_fp8["targetSnapshotPrefix"], r_gguf["targetSnapshotPrefix"]}) == 3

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


def test_snapshot_object_key_supports_single_file_sharded_and_gguf(tmp_path):
    prefix = "snapshots/omni-edu-9b/" + "a" * 40 + "/safetensors/bf16/1234567890abcdef"

    # 1. Single-file safetensors
    assert (
        omniedu_live_ops._snapshot_object_key(
            prefix,
            tmp_path,
            [{"path": "model.safetensors"}],
            "safetensors",
        )
        == f"{prefix}/model.safetensors"
    )

    # 2. Sharded safetensors with validated weight_map index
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

    # 3. GGUF with mmproj sidecar (selects the non-mmproj model weight)
    gguf_prefix = "snapshots/omni-edu-9b/" + "a" * 40 + "/gguf/gguf_q8_0/fedcba0987654321"
    assert (
        omniedu_live_ops._snapshot_object_key(
            gguf_prefix,
            tmp_path,
            [{"path": "model-Q8_0.gguf"}, {"path": "mmproj-model-f16.gguf"}],
            "gguf",
        )
        == f"{gguf_prefix}/model-Q8_0.gguf"
    )


@pytest.mark.parametrize("hf_token", [None, "hf_explicit_test_token"])
def test_apply_streaming_scopes_prefix_by_format_precision_and_variant_digest(
    tmp_path, monkeypatch, capsys, hf_token
):
    revision = "a" * 40
    variants = [
        (
            "safetensors",
            "bf16",
            {
                "config.json": b'{"model_type":"qwen3_5"}',
                "model.safetensors": b"synthetic bf16 safetensors fixture",
            },
            "model.safetensors",
        ),
        (
            "safetensors",
            "fp8",
            {
                "config.json": b'{"model_type":"qwen3_5"}',
                "model.safetensors.index.json": json.dumps(
                    {
                        "weight_map": {
                            "w.0": "model-00001-of-00002.safetensors",
                            "w.1": "model-00002-of-00002.safetensors",
                        }
                    }
                ).encode("utf-8"),
                "model-00001-of-00002.safetensors": b"shard-one-fp8",
                "model-00002-of-00002.safetensors": b"shard-two-fp8",
            },
            "model.safetensors.index.json",
        ),
        (
            "gguf",
            "gguf_q8_0",
            {
                "config.json": b'{"model_type":"qwen3_5"}',
                "omni-edu-9b-Q8_0.gguf": b"gguf-q8-bytes",
                "mmproj-9b-f16.gguf": b"mmproj-bytes",
            },
            "omni-edu-9b-Q8_0.gguf",
        ),
    ]

    fake_s3 = _FakeS3()
    seen_s3_kwargs: dict[str, object] = {}
    current_files: dict[str, bytes] = {}

    class _FakeRepoFile:
        def __init__(self, path: str, data: bytes) -> None:
            self.path = path
            self.size = len(data)
            self.lfs = {"sha256": hashlib.sha256(data).hexdigest()}
            self.blob_id = None

    class _FakeHfApi:
        def __init__(self, *, token=None) -> None:
            assert token == hf_token

        def list_repo_tree(self, *, repo_id: str, revision: str, recursive: bool):
            assert repo_id == "lhpku20010120/Omni-Edu-9B"
            assert revision == "a" * 40
            assert recursive is True
            return [_FakeRepoFile(p, b) for p, b in current_files.items()]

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
        return _FakeResp(current_files[rel])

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

    clock = ["2026-11-21T01:49:42Z"]
    monkeypatch.setattr(omniedu_live_ops, "_now_utc", lambda: clock[0])

    prefixes: set[str] = set()
    bf16_files: dict[str, bytes] | None = None
    bf16_prefix: str | None = None
    bf16_manifest_bytes: bytes | None = None
    for fmt, prec, fixture_files, expected_leaf in variants:
        current_files = fixture_files
        report_path = tmp_path / f"acquire-{fmt}-{prec}.json"
        rc = omniedu_live_ops.main(
            [
                "acquire-and-pin",
                "--candidate",
                "omni-edu-9b",
                "--revision",
                revision,
                "--artifact-format",
                fmt,
                "--precision",
                prec,
                "--apply",
                "--out",
                str(report_path),
            ]
        )
        assert rc == 0, capsys.readouterr().out
        report = json.loads(report_path.read_text(encoding="utf-8"))
        prefix = report["targetSnapshotPrefix"]
        assert prefix.startswith(f"snapshots/omni-edu-9b/{revision}/{fmt}/{prec}/")
        prefixes.add(prefix)

        expected_key = f"{prefix}/{expected_leaf}"
        manifest_key = f"{prefix}/snapshot-manifest.json"
        assert report["snapshotObjectKey"] == expected_key
        assert report["pinningPatch"]["snapshotObjectKey"] == expected_key
        assert report["snapshotManifestKey"] == manifest_key
        assert ("zwm555gmyp", expected_key) in fake_s3.objects
        assert ("zwm555gmyp", manifest_key) in fake_s3.objects
        assert ("zwm555gmyp", expected_key) in fake_s3.head_checks
        assert ("zwm555gmyp", manifest_key) in fake_s3.head_checks
        manifest_doc = json.loads(fake_s3.objects[("zwm555gmyp", manifest_key)].decode("utf-8"))
        assert manifest_doc["snapshotObjectKey"] == expected_key
        assert manifest_doc["artifactFormat"] == fmt
        assert manifest_doc["precision"] == prec
        assert manifest_doc["variantIdentityDigest"] == report["variantIdentityDigest"]
        if fmt == "safetensors" and prec == "bf16":
            bf16_files = fixture_files
            bf16_prefix = prefix
            bf16_manifest_bytes = fake_s3.objects[("zwm555gmyp", manifest_key)]

    # All 3 variants under the same (slug, revision) coexist in S3 with zero overwrites!
    assert len(prefixes) == 3
    assert bf16_files is not None and bf16_prefix is not None and bf16_manifest_bytes is not None
    current_files = bf16_files
    clock[0] = "2026-11-21T01:49:43Z"
    writes_before_reacquisition = fake_s3.write_count
    reacquired_report_path = tmp_path / "acquire-bf16-again.json"
    rc = omniedu_live_ops.main(
        [
            "acquire-and-pin",
            "--candidate",
            "omni-edu-9b",
            "--revision",
            revision,
            "--artifact-format",
            "safetensors",
            "--precision",
            "bf16",
            "--apply",
            "--out",
            str(reacquired_report_path),
        ]
    )
    assert rc == 0
    reacquired = json.loads(reacquired_report_path.read_text(encoding="utf-8"))
    reacquired_manifest_key = f"{bf16_prefix}/snapshot-manifest.json"
    assert reacquired["generatedAtUtc"] == clock[0]
    assert (
        reacquired["snapshotManifestDigest"]
        == "sha256:" + hashlib.sha256(bf16_manifest_bytes).hexdigest()
    )
    assert fake_s3.objects[("zwm555gmyp", reacquired_manifest_key)] == bf16_manifest_bytes
    assert reacquired["scan"]["uploadedObjects"] == 0
    assert reacquired["scan"]["reusedObjects"] == len(bf16_files) + 1
    assert reacquired["weightsDownloaded"] is True
    assert fake_s3.write_count == writes_before_reacquisition

    conflicting_files = {
        **bf16_files,
        "model.safetensors": b"changed source bytes under the same listed identity",
    }
    conflicting_scan = omniedu_live_ops.acquire_and_stream_to_s3(
        listed_files=[
            {
                "path": name,
                "size": len(raw),
                "sha256": hashlib.sha256(raw).hexdigest(),
            }
            for name, raw in bf16_files.items()
        ],
        open_stream=lambda name: [conflicting_files[name]],
        s3=fake_s3,
        bucket="zwm555gmyp",
        s3_prefix=f"snapshots/omni-edu-9b/{revision}/safetensors/bf16",
        artifact_format="safetensors",
        precision="bf16",
        candidate_slug="omni-edu-9b",
        source_revision=revision,
        artifact_id="omni-edu-9b-bf16-safetensors",
        scope_prefix_by_variant_digest=True,
    )
    assert conflicting_scan["valid"] is False
    assert (
        "reacquired-source-file-identity-conflict:model.safetensors" in conflicting_scan["issues"]
    )
    assert fake_s3.write_count == writes_before_reacquisition

    cfg_kwargs = seen_s3_kwargs["config"].kwargs
    assert cfg_kwargs["signature_version"] == "s3v4"
    assert cfg_kwargs["s3"]["addressing_style"] == "path"
    assert cfg_kwargs["s3"]["payload_signing_enabled"] is True


def test_snapshot_object_key_refuses_shards_without_an_uploaded_index(tmp_path):
    with pytest.raises(ValueError, match="snapshot-weight-index-missing-or-ambiguous"):
        omniedu_live_ops._snapshot_object_key(
            "snapshots/omni-edu-9b/" + "a" * 40 + "/safetensors/bf16",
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
        s3_prefix="snapshots/omni-edu-9b/" + "e" * 40 + "/safetensors/bf16",
        max_retries=0,
    )
    assert bad_layout["valid"] is False
    assert bad_layout["outcomeOverride"] == "REFUSED_SNAPSHOT_LAYOUT"
    assert any("snapshot-weight-index-missing-or-ambiguous" in i for i in bad_layout["issues"])
    assert s3_bad_layout.objects == {}


def test_pod_lifecycle_plan_refuses_unconfirmed_and_executes_persistent_fake_rehearsal(tmp_path):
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

    # Create without confirmation token, unpinned digests, or persistent state/budget dirs MUST exit 2.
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
    assert any("persistent-state-dir-required" in i for i in create_doc["issues"])
    assert any("persistent-budget-ledger-required" in i for i in create_doc["issues"])

    # In-repo state/budget dirs are refused even with --fake!
    pinned_cfg = json.loads(
        (
            REPO_ROOT / "infra" / "runpod" / "model-stack-2026-11" / "aivo-omniedu-9b-tutor-a.json"
        ).read_text(encoding="utf-8")
    )
    pinned_cfg["imageDigest"] = "sha256:" + "1" * 64
    pinned_cfg["modelSnapshotDigest"] = "sha256:" + "2" * 64
    pinned_cfg["snapshotObjectKey"] = (
        "snapshots/omni-edu-9b/" + "a" * 40 + "/safetensors/bf16/0123456789abcdef/model.safetensors"
    )
    for vol in pinned_cfg.get("storageBindings", []):
        vol["resourceId"] = "vol-test-us-ks-2-01"
    pinned_path = tmp_path / "pinned-manifest.json"
    pinned_path.write_text(json.dumps(pinned_cfg, indent=2), encoding="utf-8")

    # Rehearsal create executes deploy.py directly with persistent outside-repo state, budget & receipts (R26).
    # $50 cap is genuinely refused by deploy.py's BudgetLedger (24h @ $2.50/hr + storage = $60.69 > $50).
    state_dir = tmp_path / "runpod-state"
    budget_ledger_low = tmp_path / "runpod-budget-low.json"
    receipts_dir = tmp_path / "runpod-receipts"
    out_low = tmp_path / "pod-rehearsal-low.json"
    rc_low = omniedu_live_ops.main(
        [
            "pod-lifecycle",
            "--action",
            "create",
            "--manifest",
            "aivo-omniedu-9b-tutor-a",
            "--manifest-path",
            str(pinned_path),
            "--confirm-paid-compute",
            omniedu_live_ops.PAID_COMPUTE_CONFIRMATION,
            "--budget-cap-usd",
            "50",
            "--state-dir",
            str(state_dir),
            "--budget-ledger",
            str(budget_ledger_low),
            "--receipts-dir",
            str(receipts_dir),
            "--fake",
            "--out",
            str(out_low),
        ]
    )
    assert rc_low == 1
    low_doc = json.loads(out_low.read_text(encoding="utf-8"))
    assert "budget-aggregate-cap-exceeded" in low_doc["deployResult"]["detail"]

    # With $100 budget cap, rehearsal create succeeds and persists durable state, budget reservation & receipt.
    budget_ledger = tmp_path / "runpod-budget.json"
    out_rehearsal = tmp_path / "pod-rehearsal-create.json"
    rc_reh = omniedu_live_ops.main(
        [
            "pod-lifecycle",
            "--action",
            "create",
            "--manifest",
            "aivo-omniedu-9b-tutor-a",
            "--manifest-path",
            str(pinned_path),
            "--confirm-paid-compute",
            omniedu_live_ops.PAID_COMPUTE_CONFIRMATION,
            "--budget-cap-usd",
            "100",
            "--state-dir",
            str(state_dir),
            "--budget-ledger",
            str(budget_ledger),
            "--receipts-dir",
            str(receipts_dir),
            "--fake",
            "--out",
            str(out_rehearsal),
        ]
    )
    assert rc_reh == 0
    reh_doc = json.loads(out_rehearsal.read_text(encoding="utf-8"))
    assert reh_doc["outcome"] == "EXECUTED_REHEARSAL"
    assert reh_doc["deployExitCode"] == 0
    assert reh_doc["deployResult"]["outcome"] == "ok"
    assert "canonicalDeployCommand" not in reh_doc
    assert state_dir.is_dir()
    assert budget_ledger.is_file()
    assert list(receipts_dir.glob("*.json"))


def test_bakeoff_preflight_step_reports_an_unpinned_candidate_as_a_notice_under_errexit(tmp_path):
    """The runner starts bash with errexit. Run the step's own script that way.

    Run 44847895635 failed with exit 3: the script read ``rc=$?`` on the line
    after the CLI call, which errexit never reaches, so the branch that turns
    "candidate not pinned yet" into a notice was dead code.
    """
    import os
    import subprocess

    doc = yaml.safe_load(WORKFLOW_PATH.read_text(encoding="utf-8"))
    step = next(
        s
        for s in doc["jobs"]["bakeoff-preflight"]["steps"]
        if str(s.get("name", "")).startswith("Check bakeoff readiness")
    )
    assert "shell" not in step, "this test assumes the runner's default shell (bash -e)"
    script = tmp_path / "step.sh"
    script.write_text(step["run"], encoding="utf-8")
    env = {
        **os.environ,
        "RUNNER_TEMP": str(tmp_path),
        "CANDIDATE": "omni-edu-9b",
        "HW_PROFILE": "runpod-a100-pcie-80gb-vllm-cuda",
    }
    done = subprocess.run(
        ["bash", "-e", str(script)],
        cwd=REPO_ROOT,
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    report = json.loads((tmp_path / "bakeoff-preflight.json").read_text(encoding="utf-8"))
    if report["readyForLiveBakeoff"]:
        # The candidate has since been pinned and reviewed: plain success.
        assert done.returncode == 0, done.stderr
        assert "::notice::" not in done.stdout
    else:
        assert report["blockers"], "a not-ready report names its blockers"
        assert done.returncode == 0, f"exit {done.returncode}: {done.stderr[-400:]}"
        assert "::notice::candidate not yet pinned/reviewed for live bakeoff" in done.stdout

    # An unknown candidate is a real failure and must stay one (CLI exit 2).
    refused = subprocess.run(
        ["bash", "-e", str(script)],
        cwd=REPO_ROOT,
        env={**env, "CANDIDATE": "no-such-candidate"},
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    assert refused.returncode == 2, refused.stdout[-400:]

    # No run block may read an exit code on its own line: under errexit that
    # line is unreachable after a failing command.
    for job_name, job in doc["jobs"].items():
        for s in job["steps"]:
            for line in str(s.get("run", "")).splitlines():
                assert line.strip() != "rc=$?", f"{job_name}: bare `rc=$?` is dead under errexit"


def test_bakeoff_preflight_reports_honest_blockers_and_ingests_verified_receipts(tmp_path):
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
    # BF16 + revision + reviewed license are pinned; the FP8/GGUF variants are not acquired yet.
    assert not any("unpinned-sourceRevision" in b for b in doc["blockers"])
    assert not any(b.startswith("artifact[omni-edu-9b-bf16-safetensors]") for b in doc["blockers"])
    assert any(
        b.startswith("artifact[omni-edu-9b-fp8-safetensors]:artifact-unpinned-digest")
        for b in doc["blockers"]
    )

    # Ingesting a verified receipt populates executedRuns while still keeping unpinned blockers honest.
    rec_path = tmp_path / "bakeoff-receipt.json"
    rec_path.write_text(
        json.dumps(
            {
                "candidateSlug": "omni-edu-9b",
                "receiptDigest": "sha256:" + "c" * 64,
                "status": "completed",
                "generatedAtUtc": "2026-11-19T12:00:00Z",
            }
        ),
        encoding="utf-8",
    )
    out2 = tmp_path / "bakeoff-with-receipt.json"
    rc2 = omniedu_live_ops.main(
        [
            "bakeoff-preflight",
            "--candidate",
            "omni-edu-9b",
            "--hardware-profile",
            "amd-ryzen-ai-max-395-128gb-vllm-rocm",
            "--receipt",
            str(rec_path),
            "--out",
            str(out2),
        ]
    )
    assert rc2 == 3
    doc2 = json.loads(out2.read_text(encoding="utf-8"))
    assert len(doc2["executedRuns"]) == 1
    assert doc2["executedRuns"][0]["receiptDigest"] == "sha256:" + "c" * 64


def test_zero_disk_streaming_multipart_upload_and_abort_on_error():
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

    # Large file -> Multipart across 4 parts (exact + trailing remainder).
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
        s3_prefix="snapshots/omni-edu-9b/" + "b" * 40 + "/safetensors/bf16",
        artifact_format="safetensors",
        precision="bf16",
        part_size_bytes=16,
        max_retries=0,
        scope_prefix_by_variant_digest=True,
    )
    assert stream_scan["valid"] is True
    # 5 repo files (6 with a standalone chat template) + 1 immutable snapshot-manifest.json
    assert stream_scan["uploadedObjects"] == (7 if standalone_template else 6)
    assert stream_scan["primaryWeightObject"] == "model.safetensors"
    expected_skipped = {".gitattributes", "configuration.json"}
    if standalone_template:
        expected_skipped.add("trainer_state.json")
        template = files["chat_template.jinja"]
        assert (
            s3.objects[("zwm555gmyp", f"{stream_scan['snapshotPrefix']}/chat_template.jinja")]
            == template
        )
        assert stream_scan["chatTemplateDigest"] == "sha256:" + hashlib.sha256(template).hexdigest()
    assert set(stream_scan["skippedFiles"]) == expected_skipped
    assert stream_scan["weightsDigest"] == local_scan["weightsDigest"]
    assert stream_scan["tokenizerDigest"] == local_scan["tokenizerDigest"]
    assert stream_scan["chatTemplateDigest"] == local_scan["chatTemplateDigest"]
    assert stream_scan["processorDigest"] == local_scan["processorDigest"]
    assert stream_scan["licenseTextDigest"] == local_scan["licenseTextDigest"]
    assert stream_scan["snapshotManifestKey"].endswith("/snapshot-manifest.json")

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
        s3_prefix="snapshots/omni-edu-9b/" + "c" * 40 + "/safetensors/bf16",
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
        s3_prefix="snapshots/omni-edu-9b/" + "d" * 40 + "/safetensors/bf16",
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
        s3_prefix=f"snapshots/test/{'a' * 40}/safetensors/bf16",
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
