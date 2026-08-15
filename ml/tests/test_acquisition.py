"""Controlled model acquisition (Phase 3) — policy, cache, receipts, CLI.

NO network anywhere in this file: every acquisition runs over
LocalDirProvider against a fake repo tree built in tmp_path, with a
handcrafted (valid) safetensors file — no model downloads, no hub calls.
"""
from __future__ import annotations

import importlib.util
import json
import struct
import sys
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.cache import (  # noqa: E402
    build_manifest,
    read_manifest,
    snapshot_dir,
    verify_cache,
)
from aivo_ml.acquisition.policy import (  # noqa: E402
    BASE_MODEL_PROVIDERS,
    PICKLE_REFUSAL_REASON,
    TRUST_REMOTE_CODE,
    AcquisitionPolicy,
    PolicyInvalid,
)
from aivo_ml.acquisition.providers import (  # noqa: E402
    FetchFailed,
    FileTooLarge,
    LocalDirProvider,
    RemoteFile,
    copy_stream_guarded,
    fetch_with_retries,
)
from aivo_ml.acquisition.receipts import (  # noqa: E402
    AcquisitionReceipt,
    find_credential_material,
    redact_source_url,
    write_receipt,
)
from aivo_ml.acquisition.service import (  # noqa: E402
    AcquisitionRefused,
    acquire,
    parse_model_ref,
)

REV = "a" * 40
REPO = "acme/tiny-qwen2"
FAKE_TOKEN = "hf_FAKEFAKEFAKEFAKEFAKEFAKEFAKE0"


def make_safetensors_bytes() -> bytes:
    """A minimal VALID safetensors file, handcrafted from the format spec."""
    header = {
        "emb.weight": {"dtype": "F32", "shape": [2], "data_offsets": [0, 8]},
        "__metadata__": {"format": "pt"},
    }
    blob = json.dumps(header, separators=(",", ":")).encode()
    return struct.pack("<Q", len(blob)) + blob + b"\x00" * 8


def make_fake_repo(root: Path, repo: str = REPO, revision: str = REV, **overrides: bytes) -> Path:
    """Build a tiny fake hub repo dir for LocalDirProvider."""
    files: dict[str, bytes] = {
        "config.json": json.dumps({"model_type": "qwen2", "hidden_size": 2}).encode(),
        "generation_config.json": json.dumps({"do_sample": False}).encode(),
        "tokenizer.json": json.dumps({"version": "1.0", "model": {"type": "BPE"}}).encode(),
        "tokenizer_config.json": json.dumps({"tokenizer_class": "PreTrainedTokenizerFast"}).encode(),
        "README.md": b"# tiny-qwen2 (test fixture)\n",
        "LICENSE": b"Fake license text for tests only.\n",
        "model.safetensors": make_safetensors_bytes(),
    }
    files.update(overrides)
    directory = root / repo / revision
    directory.mkdir(parents=True, exist_ok=True)
    for name, blob in files.items():
        if blob is None:  # type: ignore[unreachable]
            continue
        (directory / name).write_bytes(blob)
    return directory


def candidate_record(candidate_id: str = "cand-test01") -> dict:
    return {"candidateId": candidate_id, "modelRef": f"hf:{REPO}", "provider": "huggingface"}


# ── Policy ────────────────────────────────────────────────────────────


def test_default_policy_is_valid_and_twin_literals_match():
    policy = AcquisitionPolicy()
    assert policy.validate() == []
    assert BASE_MODEL_PROVIDERS == ("huggingface",)
    assert TRUST_REMOTE_CODE is False
    assert policy.max_file_bytes == 25 * 1024**3


def test_policy_digest_is_content_addressed_and_camel_case():
    policy = AcquisitionPolicy()
    assert policy.digest().startswith("sha256:")
    assert policy.digest() == AcquisitionPolicy().digest()
    keys = set(policy.to_dict())
    assert {"providerAllowlist", "httpsOnly", "maxFileBytes", "trustRemoteCode"} <= keys
    assert policy.to_dict()["trustRemoteCode"] is False
    assert AcquisitionPolicy(max_file_bytes=1).digest() != policy.digest()


def test_weakened_policy_fails_validation():
    weak = AcquisitionPolicy(
        https_only=False, require_immutable_revision=False, forbid_archives=False
    )
    issues = weak.validate()
    assert any("https-only-disabled" in i for i in issues)
    assert any("mutable-revisions-enabled" in i for i in issues)
    assert any("archive-refusal-disabled" in i for i in issues)
    with pytest.raises(PolicyInvalid):
        weak.require_valid()


def test_unknown_provider_refused():
    policy = AcquisitionPolicy()
    assert policy.check_provider("modelscope") != []
    assert AcquisitionPolicy(provider_allowlist=("modelscope",)).validate() != []


@pytest.mark.parametrize("bad", ["main", "master", "v1.0", "refs/heads/main", "A" * 40, "abc123", "", None])
def test_mutable_or_malformed_revision_refused(bad):
    issues = AcquisitionPolicy().check_revision(bad)
    assert issues, bad
    assert any("revision" in i for i in issues)


def test_forty_hex_revision_accepted():
    assert AcquisitionPolicy().check_revision(REV) == []


def test_http_url_and_credentialed_url_refused():
    policy = AcquisitionPolicy()
    assert any("non-https" in i for i in policy.check_url("http://huggingface.co/x"))
    assert any("credentials-in-url" in i for i in policy.check_url("https://user:tok@host/x"))
    assert policy.check_url("https://huggingface.co/Qwen/Qwen3-8B") == []


def test_pickle_weights_refused_with_security_review_reason():
    policy = AcquisitionPolicy()
    for name in ("pytorch_model.bin", "model.pt", "weights.pkl", "last.ckpt"):
        issues = policy.check_filename(name)
        assert any(PICKLE_REFUSAL_REASON in i for i in issues), name


def test_archives_and_double_extensions_refused():
    policy = AcquisitionPolicy()
    for name in ("weights.zip", "weights.tar", "weights.tar.gz", "weights.tgz"):
        assert any(i.startswith("forbidden-archive") for i in policy.check_filename(name)), name
    # Double-extension tricks: the inner extension must not launder the outer.
    assert any(i.startswith("forbidden-archive") for i in policy.check_filename("model.safetensors.zip"))
    assert any(PICKLE_REFUSAL_REASON in i for i in policy.check_filename("model.safetensors.bin"))


def test_allowlisted_and_skipped_filenames():
    policy = AcquisitionPolicy()
    for name in ("model.safetensors", "tokenizer.model", "config.json", "LICENSE", "README.md", "NOTICE"):
        assert policy.check_filename(name) == [], name
    assert policy.check_filename("training_args.yaml") == ["file-not-allowlisted:training_args.yaml"]


# ── Providers ─────────────────────────────────────────────────────────


def test_local_provider_lists_and_fetches_with_streamed_sha256(tmp_path):
    repo_dir = make_fake_repo(tmp_path / "hub")
    provider = LocalDirProvider(tmp_path / "hub")
    listing = {f.name: f.byte_size for f in provider.list_files(REPO, REV)}
    assert listing["model.safetensors"] == (repo_dir / "model.safetensors").stat().st_size
    result = provider.fetch(REPO, REV, "LICENSE", tmp_path / "out" / "LICENSE", 10**6)
    import hashlib

    assert result.sha256 == hashlib.sha256((repo_dir / "LICENSE").read_bytes()).hexdigest()
    with pytest.raises(FetchFailed):
        provider.list_files(REPO, "b" * 40)


def test_size_guard_stops_before_writing_past_limit(tmp_path):
    make_fake_repo(tmp_path / "hub")
    provider = LocalDirProvider(tmp_path / "hub")
    dest = tmp_path / "out" / "model.safetensors"
    with pytest.raises(FileTooLarge):
        provider.fetch(REPO, REV, "model.safetensors", dest, max_bytes=4)
    assert not dest.exists(), "partial oversized file must be deleted"


def test_fetch_with_retries_backs_off_exponentially(tmp_path):
    make_fake_repo(tmp_path / "hub")

    class Flaky(LocalDirProvider):
        failures = 2

        def fetch(self, repo, revision, filename, dest, max_bytes):
            if self.failures > 0:
                self.failures -= 1
                raise FetchFailed("transient")
            return super().fetch(repo, revision, filename, dest, max_bytes)

    sleeps: list[float] = []
    result, attempts = fetch_with_retries(
        Flaky(tmp_path / "hub"), REPO, REV, "LICENSE", tmp_path / "o" / "LICENSE",
        10**6, max_retries=3, base_delay_seconds=0.5, sleep=sleeps.append,
    )
    assert attempts == 3
    assert sleeps == [0.5, 1.0]
    assert result.byte_size > 0


def test_file_too_large_is_never_retried(tmp_path):
    make_fake_repo(tmp_path / "hub")
    sleeps: list[float] = []
    with pytest.raises(FileTooLarge):
        fetch_with_retries(
            LocalDirProvider(tmp_path / "hub"), REPO, REV, "model.safetensors",
            tmp_path / "o" / "m", 4, max_retries=5, sleep=sleeps.append,
        )
    assert sleeps == []


# ── Cache manifest + offline verification ─────────────────────────────


def _acquired(tmp_path, policy=None, cand=None):
    make_fake_repo(tmp_path / "hub")
    provider = LocalDirProvider(tmp_path / "hub")
    return acquire(
        cand or candidate_record(), provider, policy or AcquisitionPolicy(),
        tmp_path / "cache", revision=REV, sleep=lambda _s: None,
    )


def test_acquire_happy_path_snapshot_shape_and_manifest(tmp_path):
    snapshot, receipt = _acquired(tmp_path)
    # Twin field names of BaseModelSnapshot (educore-production.ts).
    for key in (
        "snapshotId", "candidateId", "immutableRevision", "weightsDigest",
        "tokenizerDigest", "configDigest", "modelCardDigest",
        "licenseTextDigest", "fileManifest", "capturedAt", "capturedBy",
    ):
        assert key in snapshot, key
    assert snapshot["immutableRevision"] == REV
    for key in ("weightsDigest", "tokenizerDigest", "configDigest", "modelCardDigest", "licenseTextDigest"):
        assert snapshot[key].startswith("sha256:"), key
    paths = {row["path"] for row in snapshot["fileManifest"]}
    assert {"model.safetensors", "config.json", "tokenizer.json", "README.md", "LICENSE"} <= paths
    for row in snapshot["fileManifest"]:
        assert set(row) == {"path", "sha256", "byteSize"}

    dest = snapshot_dir(tmp_path / "cache", "huggingface", "acme", "tiny-qwen2", REV)
    manifest = read_manifest(dest)
    assert manifest["revision"] == REV
    assert manifest["policyDigest"] == AcquisitionPolicy().digest()
    assert verify_cache(dest) == []

    assert receipt.outcome == "completed"
    assert receipt.validate() == []
    receipt_files = list((tmp_path / "cache" / "receipts").glob("*.json"))
    assert len(receipt_files) == 1


def test_acquire_is_deterministic_in_digests(tmp_path):
    snapshot_a, _ = _acquired(tmp_path)
    other = tmp_path / "again"
    make_fake_repo(other / "hub")
    snapshot_b, _ = acquire(
        candidate_record(), LocalDirProvider(other / "hub"), AcquisitionPolicy(),
        other / "cache", revision=REV,
    )
    for key in ("weightsDigest", "tokenizerDigest", "configDigest", "modelCardDigest", "licenseTextDigest"):
        assert snapshot_a[key] == snapshot_b[key]


def test_offline_verify_catches_a_flipped_byte(tmp_path):
    _acquired(tmp_path)
    dest = snapshot_dir(tmp_path / "cache", "huggingface", "acme", "tiny-qwen2", REV)
    target = dest / "model.safetensors"
    blob = bytearray(target.read_bytes())
    blob[-1] ^= 0x01
    target.write_bytes(bytes(blob))
    issues = verify_cache(dest)
    assert any(i.startswith("sha256-mismatch:model.safetensors") for i in issues)


def test_offline_verify_catches_missing_and_unmanifested_files(tmp_path):
    _acquired(tmp_path)
    dest = snapshot_dir(tmp_path / "cache", "huggingface", "acme", "tiny-qwen2", REV)
    (dest / "LICENSE").unlink()
    (dest / "extra.json").write_text("{}", encoding="utf-8")
    issues = verify_cache(dest)
    assert any(i.startswith("missing-file:LICENSE") for i in issues)
    assert any(i.startswith("unmanifested-file:extra.json") for i in issues)


def test_verify_cache_quota(tmp_path):
    _acquired(tmp_path)
    dest = snapshot_dir(tmp_path / "cache", "huggingface", "acme", "tiny-qwen2", REV)
    assert any(i.startswith("quota-exceeded") for i in verify_cache(dest, max_total_bytes=10))
    assert verify_cache(dest, max_total_bytes=10**9) == []


def test_weights_digest_is_over_ordered_weight_file_digests(tmp_path):
    rows = [
        {"path": "model-00002.safetensors", "sha256": "b" * 64, "byteSize": 1},
        {"path": "model-00001.safetensors", "sha256": "a" * 64, "byteSize": 1},
        {"path": "config.json", "sha256": "c" * 64, "byteSize": 1},
    ]
    forward = build_manifest(rows, "huggingface", REV, "2026-08-15T00:00:00Z", "sha256:" + "0" * 64)
    reordered = build_manifest(list(reversed(rows)), "huggingface", REV, "2026-08-15T00:00:00Z", "sha256:" + "0" * 64)
    assert forward["digests"]["weightsDigest"] == reordered["digests"]["weightsDigest"]
    assert forward["digests"]["weightsDigest"] != forward["digests"]["configDigest"]


# ── acquire() refusals (all over LocalDirProvider, no network) ────────


def test_acquire_refuses_mutable_revision_and_writes_failed_receipt(tmp_path):
    make_fake_repo(tmp_path / "hub")
    with pytest.raises(AcquisitionRefused) as excinfo:
        acquire(
            candidate_record(), LocalDirProvider(tmp_path / "hub"), AcquisitionPolicy(),
            tmp_path / "cache", revision="main",
        )
    assert any("mutable-revision" in i for i in excinfo.value.issues)
    receipt = excinfo.value.receipt
    assert receipt.outcome == "failed"
    assert list((tmp_path / "cache" / "receipts").glob("*.json")), "failed attempt must leave a receipt"


def test_acquire_refuses_pickle_weights_repo(tmp_path):
    make_fake_repo(tmp_path / "hub", **{"pytorch_model.bin": b"\x80\x02pickle"})
    with pytest.raises(AcquisitionRefused) as excinfo:
        acquire(candidate_record(), LocalDirProvider(tmp_path / "hub"), AcquisitionPolicy(), tmp_path / "cache", revision=REV)
    assert any(PICKLE_REFUSAL_REASON in i for i in excinfo.value.issues)


def test_acquire_refuses_archive_in_repo(tmp_path):
    make_fake_repo(tmp_path / "hub", **{"model.safetensors.zip": b"PK\x03\x04"})
    with pytest.raises(AcquisitionRefused) as excinfo:
        acquire(candidate_record(), LocalDirProvider(tmp_path / "hub"), AcquisitionPolicy(), tmp_path / "cache", revision=REV)
    assert any(i.startswith("forbidden-archive:model.safetensors.zip") for i in excinfo.value.issues)


def test_acquire_refuses_oversized_file(tmp_path):
    with pytest.raises(AcquisitionRefused) as excinfo:
        _acquired(tmp_path, policy=AcquisitionPolicy(max_file_bytes=16, max_total_bytes=16))
    assert any(i.startswith("file-exceeds-max-file-bytes") for i in excinfo.value.issues)


def test_acquire_refuses_over_total_quota(tmp_path):
    with pytest.raises(AcquisitionRefused) as excinfo:
        _acquired(tmp_path, policy=AcquisitionPolicy(max_file_bytes=200, max_total_bytes=250))
    assert any(i.startswith("total-exceeds-max-total-bytes") for i in excinfo.value.issues)


def test_acquire_refuses_repo_missing_required_roles(tmp_path):
    root = tmp_path / "hub"
    directory = make_fake_repo(root)
    (directory / "LICENSE").unlink()
    with pytest.raises(AcquisitionRefused) as excinfo:
        acquire(candidate_record(), LocalDirProvider(root), AcquisitionPolicy(), tmp_path / "cache", revision=REV)
    assert any("missing-required-file:license" in i.lower() for i in excinfo.value.issues)


def test_acquire_refuses_unknown_provider_in_candidate(tmp_path):
    make_fake_repo(tmp_path / "hub")
    cand = dict(candidate_record(), provider="modelscope")
    with pytest.raises(AcquisitionRefused) as excinfo:
        acquire(cand, LocalDirProvider(tmp_path / "hub"), AcquisitionPolicy(), tmp_path / "cache", revision=REV)
    assert any("provider-not-allowlisted" in i for i in excinfo.value.issues)


def test_acquire_verifies_safetensors_header(tmp_path):
    pytest.importorskip("safetensors")
    make_fake_repo(tmp_path / "hub", **{"model.safetensors": b"not a safetensors file at all"})
    with pytest.raises(AcquisitionRefused) as excinfo:
        acquire(candidate_record(), LocalDirProvider(tmp_path / "hub"), AcquisitionPolicy(), tmp_path / "cache", revision=REV)
    assert any(i.startswith("safetensors-header-invalid") for i in excinfo.value.issues)


def test_acquire_records_retries_in_receipt(tmp_path):
    make_fake_repo(tmp_path / "hub")

    class Flaky(LocalDirProvider):
        remaining = 1

        def fetch(self, repo, revision, filename, dest, max_bytes):
            if filename == "LICENSE" and Flaky.remaining > 0:
                Flaky.remaining -= 1
                raise FetchFailed("transient")
            return super().fetch(repo, revision, filename, dest, max_bytes)

    _, receipt = acquire(
        candidate_record(), Flaky(tmp_path / "hub"), AcquisitionPolicy(),
        tmp_path / "cache", revision=REV, sleep=lambda _s: None,
    )
    assert receipt.outcome == "completed"
    assert {"path": "LICENSE", "attempts": 2} in receipt.retries


def test_parse_model_ref():
    assert parse_model_ref("hf:Qwen/Qwen3-8B") == ("Qwen/Qwen3-8B", None)
    assert parse_model_ref(f"hf:Qwen/Qwen3-8B@{REV}") == ("Qwen/Qwen3-8B", REV)


# ── Receipts: credentials can never appear ────────────────────────────


def test_redact_source_url_drops_everything_but_scheme_and_host():
    url = f"https://user:{FAKE_TOKEN}@huggingface.co/Qwen/Qwen3-8B?token={FAKE_TOKEN}#frag"
    assert redact_source_url(url) == "https://huggingface.co"
    assert redact_source_url("not a url") == ""


def test_find_credential_material_flags_tokens():
    assert find_credential_material({"a": [f"Bearer {FAKE_TOKEN}"]}) == ["$.a[0]"]
    assert find_credential_material({"url": "https://x.co/f?token=abc"}) == ["$.url"]
    assert find_credential_material({"ok": "models/huggingface/acme"}) == []


def test_receipt_with_token_fails_validation_and_refuses_to_write(tmp_path):
    receipt = AcquisitionReceipt(
        receipt_id="acq-x", candidate_id="cand-x", provider="huggingface",
        repo=REPO, revision=REV, outcome="failed", issues=[f"boom {FAKE_TOKEN}"],
        policy_digest=AcquisitionPolicy().digest(),
        started_at="2026-08-15T00:00:00Z", finished_at="2026-08-15T00:00:01Z",
    )
    assert any(i.startswith("credential-material-in-receipt") for i in receipt.validate())
    with pytest.raises(ValueError):
        write_receipt(tmp_path / "r.json", receipt)


def test_credentials_never_reach_receipt_or_snapshot(tmp_path, monkeypatch):
    monkeypatch.setenv("HF_TOKEN", FAKE_TOKEN)
    snapshot, receipt = _acquired(tmp_path)
    serialized = json.dumps(snapshot) + json.dumps(receipt.to_dict())
    for path in (tmp_path / "cache").rglob("*.json"):
        serialized += path.read_text(encoding="utf-8")
    assert FAKE_TOKEN not in serialized
    assert receipt.validate() == []
    assert all(url.startswith("file://") or url == redact_source_url(url) for url in receipt.source_urls)


def test_failed_receipt_without_issues_is_invalid():
    receipt = AcquisitionReceipt(
        receipt_id="acq-x", candidate_id="cand-x", provider="huggingface",
        repo=REPO, revision=REV, outcome="failed",
        policy_digest=AcquisitionPolicy().digest(),
        started_at="2026-08-15T00:00:00Z", finished_at="2026-08-15T00:00:01Z",
    )
    assert "failed-without-issues" in receipt.validate()


# ── CLI ───────────────────────────────────────────────────────────────


def _load_cli():
    spec = importlib.util.spec_from_file_location(
        "acquire_base_model", ML_ROOT / "scripts" / "acquire_base_model.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_cli_register_intent_emits_unverified_candidate(tmp_path, capsys):
    cli = _load_cli()
    out = tmp_path / "candidate.json"
    code = cli.main([
        "register-intent", "--spec", str(ML_ROOT / "acquisition-candidates" / "qwen3-8b.json"),
        "--out", str(out),
    ])
    assert code == 0
    candidate = json.loads(out.read_text(encoding="utf-8"))
    assert candidate["approvalState"] == "metadata_unverified"
    assert candidate["metadataVerified"] is False
    assert candidate["immutableRevision"] is None
    assert "sha256:" not in out.read_text(encoding="utf-8")


def test_cli_acquire_refuses_mutable_revision(tmp_path):
    cli = _load_cli()
    cand = tmp_path / "cand.json"
    cand.write_text(json.dumps(candidate_record()), encoding="utf-8")
    code = cli.main([
        "acquire", "--candidate", str(cand), "--revision", "main",
        "--cache-root", str(tmp_path / "cache"), "--provider", "localdir",
        "--local-root", str(tmp_path / "hub"),
    ])
    assert code == 2
    assert not (tmp_path / "cache").exists(), "refusal happens before any byte moves"


def test_cli_acquire_and_verify_roundtrip(tmp_path, capsys):
    cli = _load_cli()
    make_fake_repo(tmp_path / "hub")
    cand = tmp_path / "cand.json"
    cand.write_text(json.dumps(candidate_record()), encoding="utf-8")
    code = cli.main([
        "acquire", "--candidate", str(cand), "--revision", REV,
        "--cache-root", str(tmp_path / "cache"), "--provider", "localdir",
        "--local-root", str(tmp_path / "hub"),
    ])
    assert code == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["snapshot"]["weightsDigest"].startswith("sha256:")

    cache_dir = snapshot_dir(tmp_path / "cache", "huggingface", "acme", "tiny-qwen2", REV)
    assert cli.main(["verify", "--cache-dir", str(cache_dir)]) == 0
    target = cache_dir / "config.json"
    blob = bytearray(target.read_bytes())
    blob[0] ^= 0x01
    target.write_bytes(bytes(blob))
    assert cli.main(["verify", "--cache-dir", str(cache_dir)]) == 1


# ── Candidate spec files (data, not claims) ───────────────────────────

EXPECTED_CANDIDATE_SLUGS = {
    "qwen3-8b",
    "llama-3.1-8b-instruct",
    "mistral-7b-instruct-v0.3",
    "qwen2.5-math-7b-instruct",
    "qwen2.5-coder-7b-instruct",
    "educhat-reference",
}


def test_six_candidate_specs_exist_and_are_honestly_unverified():
    spec_dir = ML_ROOT / "acquisition-candidates"
    paths = sorted(spec_dir.glob("*.json"))
    specs = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in paths}
    assert set(specs) == EXPECTED_CANDIDATE_SLUGS
    for slug, spec in specs.items():
        assert spec["metadataVerified"] is False, slug
        assert spec["revision"] is None, slug
        assert spec["approvalState"] == "candidate", slug
        assert spec["licenseIdentifier"] == "unverified", slug
        assert "@" not in spec["modelRef"], f"{slug}: modelRef must not pin an invented revision"
        raw = (spec_dir / f"{slug}.json").read_text(encoding="utf-8")
        assert "sha256:" not in raw, f"{slug}: no digests may exist before acquisition"


def test_llama_and_educhat_license_postures():
    spec_dir = ML_ROOT / "acquisition-candidates"
    llama = json.loads((spec_dir / "llama-3.1-8b-instruct.json").read_text(encoding="utf-8"))
    assert any("legal review" in n.lower() for n in llama["notes"])
    educhat = json.loads((spec_dir / "educhat-reference.json").read_text(encoding="utf-8"))
    assert educhat["commerciallyBlockedDefault"] is True
    assert educhat["architectureFamily"] is None


def test_copy_stream_guarded_exact_limit_ok(tmp_path):
    import io

    result = copy_stream_guarded(io.BytesIO(b"12345678"), tmp_path / "f", max_bytes=8)
    assert result.byte_size == 8
    with pytest.raises(FileTooLarge):
        copy_stream_guarded(io.BytesIO(b"123456789"), tmp_path / "g", max_bytes=8)


def test_remote_file_is_frozen():
    import dataclasses

    entry = RemoteFile(name="x", byte_size=1)
    with pytest.raises(dataclasses.FrozenInstanceError):
        entry.name = "y"  # type: ignore[misc]
