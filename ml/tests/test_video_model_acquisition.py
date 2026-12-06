"""Video intake with synthetic files and metadata-only Hub replay."""

from __future__ import annotations

import hashlib
import json
from dataclasses import replace
from pathlib import Path

import numpy as np
import pytest
from safetensors.numpy import save_file

from aivo_ml.acquisition.cache import read_manifest, snapshot_dir, verify_cache
from aivo_ml.acquisition.candidate_registry import load_registry, resolve_registry_record
from aivo_ml.acquisition.offline_load import verify_offline_load
from aivo_ml.acquisition.policy import AcquisitionPolicy
from aivo_ml.acquisition.providers import LocalDirProvider
from aivo_ml.acquisition.service import AcquisitionRefused, acquire
from aivo_ml.acquisition.upstream_recheck import (
    StaticHubMetadataClient,
    recheck_block_for_record,
    recheck_candidate,
)
from aivo_ml.acquisition.video_layout import VIDEO_ARTIFACTS, component_classes
from aivo_ml.model_registry import validate_model_registry
from aivo_ml.receipts import keyring_from_env

REVISION = "4" * 40
CANDIDATES = Path(__file__).resolve().parents[1] / "acquisition-candidates"


class ReplayProvider(LocalDirProvider):
    """Supply LFS pins without using the network or a real publisher artifact."""

    fetched: list[str]

    def __init__(self, root: Path):
        super().__init__(root)
        self.fetched = []

    def list_files(self, repo, revision):
        return [
            replace(
                entry,
                lfs_oid=hashlib.sha256(
                    (self.root / repo / revision / entry.name).read_bytes()
                ).hexdigest(),
            )
            if entry.name.endswith(".safetensors")
            else entry
            for entry in super().list_files(repo, revision)
        ]

    def fetch(self, repo, revision, filename, dest, max_bytes):
        self.fetched.append(filename)
        return super().fetch(repo, revision, filename, dest, max_bytes)


def _write(root: Path, name: str, payload) -> None:
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    if name.endswith(".safetensors"):
        save_file({"weight": np.array([1], dtype=np.float32)}, str(path))
    elif isinstance(payload, dict):
        path.write_text(json.dumps(payload), encoding="utf-8")
    else:
        path.write_text(payload, encoding="utf-8")


def _repo(root: Path, slug: str) -> Path:
    layout = VIDEO_ARTIFACTS[slug]
    path = root / layout.repo / REVISION
    path.mkdir(parents=True, exist_ok=True)
    _write(path, "README.md", "---\nlicense: apache-2.0\n---\nSynthetic card.\n")
    if layout.adapter_path:
        _write(path, layout.adapter_path, None)
        return path

    classes = component_classes(layout)
    if layout.pipeline_class:
        _write(
            path,
            "model_index.json",
            {
                "_class_name": layout.pipeline_class,
                **{component: list(pair) for component, pair in classes.items()},
                **{component: [None, None] for component in layout.null_components},
            },
        )
    else:
        _write(path, "model_index.json", {"model_name": "LongCat-Video"})
        _write(path, "config.json", {"model_name": "LongCat-Video"})
        _write(path, "lora/cfg_step_lora.safetensors", None)
        _write(path, "lora/refinement_lora.safetensors", None)

    _write(path, "scheduler/scheduler_config.json", {"_class_name": classes["scheduler"][1]})
    _write(
        path,
        "text_encoder/config.json",
        {"model_type": "umt5", "architectures": ["UMT5EncoderModel"]},
    )
    _write(path, "tokenizer/tokenizer_config.json", {"tokenizer_class": "T5Tokenizer"})
    _write(path, "tokenizer/special_tokens_map.json", {})
    _write(path, "tokenizer/tokenizer.json", {})
    _write(path, "tokenizer/spiece.model", "synthetic token bytes")
    for component, stem in layout.weight_stems().items():
        if component != "text_encoder":
            _write(path, f"{component}/config.json", {"_class_name": classes[component][1]})
        if component == "transformer":
            shard = f"{stem}-00001-of-00001.safetensors"
            _write(path, f"{component}/{shard}", None)
            _write(
                path,
                f"{component}/{stem}.safetensors.index.json",
                {"weight_map": {"weight": shard}},
            )
        else:
            _write(path, f"{component}/{stem}.safetensors", None)
    return path


def _metadata_result(provider: ReplayProvider, slug: str) -> tuple[dict, dict]:
    layout = VIDEO_ARTIFACTS[slug]
    records, issues = load_registry(CANDIDATES)
    assert not issues
    # Replay pinning from the pre-pin shape; the committed record carries the real pin.
    assert records[slug]["revision"]
    record = {**records[slug], "revision": None, "revisionProvenance": None, "upstreamRecheck": None}
    rows = []
    files = {}
    for entry in provider.list_files(layout.repo, REVISION):
        row = {"path": entry.name, "size": entry.byte_size, "type": "file"}
        if entry.lfs_oid:
            row["lfs"] = {"oid": entry.lfs_oid}
        else:
            files[layout.repo, REVISION, entry.name] = (
                provider.root / layout.repo / REVISION / entry.name
            ).read_bytes()
        rows.append(row)
    client = StaticHubMetadataClient(
        {layout.repo: {"sha": REVISION, "cardData": {"license": "apache-2.0"}}},
        {(layout.repo, REVISION): rows},
        files,
    )
    return record, recheck_candidate(record, client)


def _pin(provider: ReplayProvider, slug: str) -> dict:
    record, result = _metadata_result(provider, slug)
    assert result["status"] == "PASS", result
    assert result["weightsDownloaded"] is False
    assert result["pinnedRevision"] == REVISION
    assert not any(name.endswith(".safetensors") for name in result["metadataFilesFetched"])
    return {
        **record,
        "revision": result["pinnedRevision"],
        "revisionProvenance": {
            "resolvedFrom": f"https://huggingface.co/api/models/{VIDEO_ARTIFACTS[slug].repo}",
        },
        "upstreamRecheck": recheck_block_for_record(result),
    }


@pytest.fixture()
def signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-only-video-acquisition-key")
    return keyring_from_env()


def _acquire(provider: ReplayProvider, record: dict, cache: Path, keyring, base=None):
    return acquire(
        record,
        provider,
        AcquisitionPolicy(),
        cache,
        revision=REVISION,
        freeze=False,
        registry_record=record,
        keyring=keyring,
        base_snapshot=base,
    )[0]


def _cached_base(cache: Path, slug: str) -> Path:
    org, name = VIDEO_ARTIFACTS[slug].repo.split("/")
    return snapshot_dir(cache, "huggingface", org, name, REVISION)


@pytest.mark.parametrize("slug", ("wan-video", "wan-video-t2v", "wan-video-ti2v", "longcat-video"))
def test_registered_layout_acquires_and_checks_headers(slug, tmp_path, signing_key):
    source = tmp_path / "source"
    _repo(source, slug)
    provider = ReplayProvider(source)
    cache = tmp_path / "cache"
    snapshot = _acquire(provider, _pin(provider, slug), cache, signing_key)
    mirror = _cached_base(cache, slug)
    assert verify_cache(mirror) == []
    assert snapshot["approvalState"] == "metadata_unverified"
    assert read_manifest(mirror)["videoArtifact"] == slug
    assert all(
        row["sha256"] == row["lfsOid"]
        for row in snapshot["fileManifest"]
        if row["path"].endswith(".safetensors")
    )
    headers = verify_offline_load(mirror)
    assert headers.outcome == "PASS", headers.error
    assert headers.to_dict()["socketsDisabled"] is True
    assert headers.details["safetensorsHeaders"] >= 3

    # A subsequent attempt leaves the prior signed mirror intact.
    with pytest.raises(AcquisitionRefused, match="video-snapshot-already-present"):
        _acquire(provider, _pin(provider, slug), cache, signing_key)
    assert verify_cache(mirror) == []


@pytest.mark.parametrize(
    ("planted", "error"),
    [
        ("transformer/planted.py", "forbidden-executable"),
        ("other/config.json", "unreviewed-video-file"),
        ("examples/planted.bin", "forbidden-weight-format"),
    ],
)
def test_unsafe_nested_listing_refuses_before_fetch(planted, error, tmp_path, signing_key):
    source = tmp_path / "source"
    path = _repo(source, "wan-video")
    provider = ReplayProvider(source)
    pinned = _pin(provider, "wan-video")
    _write(path, planted, {} if planted.endswith(".json") else "synthetic blocked bytes")
    _, recheck = _metadata_result(provider, "wan-video")
    assert recheck["status"] == "FAIL"
    assert any(error in issue for issue in recheck["issues"])
    with pytest.raises(AcquisitionRefused, match=error):
        _acquire(provider, pinned, tmp_path / "cache", signing_key)
    assert provider.fetched == []


def test_unreviewed_pipeline_class_is_refused_during_metadata_inspection(tmp_path, signing_key):
    source = tmp_path / "source"
    path = _repo(source, "wan-video")
    provider = ReplayProvider(source)
    record = _pin(provider, "wan-video")
    model_index = path / "model_index.json"
    contents = json.loads(model_index.read_text())
    contents["_class_name"] = "UnknownPipelineXxxxxxxx"
    _write(path, "model_index.json", contents)
    _, result = _metadata_result(provider, "wan-video")
    assert result["status"] == "FAIL"
    assert any("unreviewed-video-pipeline" in issue for issue in result["issues"])
    # Even a pinned file set containing the planted model index cannot
    # get to weight fetches. The closed class map is checked independently.
    record["upstreamRecheck"] = recheck_block_for_record(result)
    with pytest.raises(AcquisitionRefused, match="unreviewed-video-pipeline"):
        _acquire(provider, record, tmp_path / "cache", signing_key)
    assert provider.fetched
    assert not any(name.endswith(".safetensors") for name in provider.fetched)


def test_lora_requires_signed_local_base_and_selects_one_file(tmp_path, signing_key):
    source = tmp_path / "source"
    cache = tmp_path / "cache"
    base_slug = "wan-video"
    adapter_slug = "wan-video-lora-i2v-high"
    _repo(source, base_slug)
    path = _repo(source, adapter_slug)
    _write(path, VIDEO_ARTIFACTS["wan-video-lora-i2v-low"].adapter_path, None)
    provider = ReplayProvider(source)
    adapter = _pin(provider, adapter_slug)

    resolved, issues = resolve_registry_record(adapter, CANDIDATES)
    assert not issues
    assert resolved["candidateSlug"] == adapter_slug
    with pytest.raises(AcquisitionRefused, match="video-adapter-base-snapshot-required"):
        _acquire(provider, adapter, cache, signing_key)
    assert provider.fetched == []

    base = _acquire(provider, _pin(provider, base_slug), cache, signing_key)
    provider.fetched.clear()
    with pytest.raises(AcquisitionRefused, match=r"base-snapshot:.*unsigned"):
        _acquire(
            provider,
            adapter,
            cache,
            signing_key,
            {k: v for k, v in base.items() if k != "signature"},
        )
    assert provider.fetched == []
    snapshot = _acquire(provider, adapter, cache, signing_key, base)
    assert snapshot["dependentOn"] == {
        name: base[name]
        for name in (
            "candidateId",
            "snapshotId",
            "immutableRevision",
            "weightsDigest",
            "fileManifestDigest",
        )
    }
    assert [p for p in provider.fetched if p.endswith(".safetensors")] == [
        VIDEO_ARTIFACTS[adapter_slug].adapter_path
    ]
    mirror = _cached_base(cache, adapter_slug).parent / adapter_slug / REVISION
    assert verify_cache(mirror) == []
    assert verify_offline_load(mirror).outcome == "PASS"


def test_video_metadata_load_scans_headers_without_gpu(tmp_path, signing_key, monkeypatch):
    source = tmp_path / "source"
    cache = tmp_path / "cache"
    slug = "wan-video"
    _repo(source, slug)
    provider = ReplayProvider(source)
    _acquire(provider, _pin(provider, slug), cache, signing_key)
    mirror = _cached_base(cache, slug)
    monkeypatch.setenv("CUDA_VISIBLE_DEVICES", "")
    result = verify_offline_load(mirror, load_weights=True)
    assert result.outcome == "BLOCKED_REAL_ENV", result.error
    assert result.to_dict()["socketsDisabled"] is True
    assert "safetensors-headers:validated" in result.steps
    assert "CUDA unavailable" in result.error


def test_video_registry_declares_no_text_pool_or_unverified_digests():
    report = validate_model_registry()
    assert report["valid"], report
    assert report["readiness"]["aivo-video"] == "metadata_unverified"
