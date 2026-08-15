"""Track A execution gate — the 14 fail-closed steps, one by one.

Every test builds its own registry documents (candidate / snapshot /
terms twins) against a tmp copy of the repo-owned tiny-qwen2 fixture;
digests are computed with the adapter package's OWN hashing helpers
(``snapshot_digests``), so the tests pin the verifier against itself the
same way acquisition does. CPU only, no network, no downloads; the
fixture's weights are random — the claims here are about refusal and
provenance, never capability.
"""
from __future__ import annotations

import shutil
from pathlib import Path

import pytest

pytest.importorskip("torch")
pytest.importorskip("transformers")
pytest.importorskip("safetensors")

import json

from aivo_ml.adapters import ADAPTERS, snapshot_digests
from aivo_ml.training.track_a import (
    TRAINABLE_BASE_STATES,
    TrackAProof,
    TrackAViolation,
    base_initialization_issues,
    load_approved_base,
)

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "tiny-qwen2"

NOW = "2026-08-15T00:00:00Z"
EXPIRES = "2027-02-01"
REV = "ab" * 20
CID = "cand-tiny-qwen2"


def make_candidate(**overrides) -> dict:
    candidate = {
        "candidateId": CID,
        "modelRef": f"hf:test/tiny-qwen2@{REV}",
        "provider": "huggingface",
        "immutableRevision": REV,
        "displayName": "tiny qwen2 (repo fixture)",
        "architectureFamily": "qwen2_5_dense",
        "modelType": "dense_causal_lm",
        "parameterCountM": 1,
        "contextLength": 256,
        "tokenizerRef": f"hf:test/tiny-qwen2@{REV}#tokenizer",
        "licenseIdentifier": "apache-2.0",
        "approvalState": "approved_base",
        "metadataVerified": True,
        "registeredAt": "2026-08-01T00:00:00Z",
        "approvalExpiresOn": EXPIRES,
    }
    candidate.update(overrides)
    return candidate


def make_snapshot(local_dir: Path, **overrides) -> dict:
    digests = snapshot_digests(local_dir)  # the adapter package's own helpers
    snapshot = {
        "snapshotId": "snap-tiny-qwen2",
        "candidateId": CID,
        "immutableRevision": REV,
        "weightsDigest": digests["weightsDigest"],
        "tokenizerDigest": digests["tokenizerDigest"],
        "configDigest": digests["configDigest"],
        "fileManifest": digests["fileManifest"],
        "capturedAt": "2026-08-01T00:00:00Z",
        "capturedBy": "tool:test-fixture",
    }
    snapshot.update(overrides)
    return snapshot


def make_terms(**overrides) -> dict:
    terms = {
        "candidateId": CID,
        "commercialUse": "allowed",
        "derivativeModels": "allowed",
        "redistribution": "allowed",
        "modelOutputTraining": "unverified",
    }
    terms.update(overrides)
    return terms


@pytest.fixture
def local_dir(tmp_path) -> Path:
    copy = tmp_path / "tiny-qwen2"
    shutil.copytree(FIXTURE, copy)
    return copy


def load(local_dir, candidate=None, snapshot=None, terms=None, precision="fp32"):
    return load_approved_base(
        snapshot if snapshot is not None else make_snapshot(local_dir),
        candidate if candidate is not None else make_candidate(),
        local_dir,
        precision,
        terms_record=terms if terms is not None else make_terms(),
        now=NOW,
    )


def refusal(local_dir, **kwargs) -> list[str]:
    with pytest.raises(TrackAViolation) as exc_info:
        load(local_dir, **kwargs)
    return exc_info.value.issues


# ── Happy path ────────────────────────────────────────────────────────


class TestHappyPath:
    def test_approved_base_loads_with_proof(self, local_dir):
        model, tokenizer, proof = load(local_dir)
        assert model is not None and tokenizer is not None
        assert isinstance(proof, TrackAProof)
        assert proof.base_candidate_id == CID
        assert proof.immutable_revision == REV
        assert proof.weights_digest.startswith("sha256:")
        assert proof.tokenizer_digest.startswith("sha256:")
        assert proof.config_digest.startswith("sha256:")
        assert proof.weight_fingerprint.startswith("sha256:")
        assert proof.verified_at == NOW
        assert proof.issues == []

    def test_proof_is_content_addressed_camel_case(self, local_dir):
        _, _, proof = load(local_dir)
        doc = proof.to_dict()
        assert set(doc) == {
            "baseCandidateId",
            "immutableRevision",
            "weightsDigest",
            "tokenizerDigest",
            "configDigest",
            "weightFingerprint",
            "verifiedAt",
            "issues",
        }
        assert proof.digest().startswith("sha256:")
        assert len(proof.digest()) == len("sha256:") + 64

    def test_matching_reference_fingerprint_in_snapshot_passes(self, local_dir):
        _, _, proof = load(local_dir)
        snapshot = make_snapshot(local_dir, weightFingerprint=proof.weight_fingerprint)
        _, _, proof2 = load(local_dir, snapshot=snapshot)
        assert proof2.weight_fingerprint == proof.weight_fingerprint

    def test_trainable_base_states_twin(self):
        assert TRAINABLE_BASE_STATES == ("approved_base",)


# ── Refusals, one per required step ───────────────────────────────────


class TestRefusals:
    def test_unapproved_state_refused(self, local_dir):  # step 1
        issues = refusal(local_dir, candidate=make_candidate(approvalState="evaluating"))
        assert any("approval-state" in issue for issue in issues)

    def test_expired_approval_refused(self, local_dir):  # step 2
        issues = refusal(local_dir, candidate=make_candidate(approvalExpiresOn="2026-01-01"))
        assert any("approval-expired" in issue for issue in issues)

    def test_missing_expiry_refused_field_is_required(self, local_dir):  # step 2
        candidate = make_candidate()
        del candidate["approvalExpiresOn"]
        issues = refusal(local_dir, candidate=candidate)
        assert any("approvalExpiresOn is required" in issue for issue in issues)

    def test_revoked_refused(self, local_dir):  # step 3
        issues = refusal(local_dir, candidate=make_candidate(approvalState="revoked"))
        assert any("approval-revoked" in issue for issue in issues)

    def test_metadata_unverified_refused(self, local_dir):  # step 4
        issues = refusal(local_dir, candidate=make_candidate(metadataVerified=False))
        assert any("metadata-unverified" in issue for issue in issues)

    def test_unreviewed_architecture_refused(self, local_dir):  # step 5
        issues = refusal(local_dir, candidate=make_candidate(architectureFamily="gpt_neox"))
        assert any("architecture-unreviewed" in issue for issue in issues)

    def test_tampered_weights_refused(self, local_dir):  # step 7
        snapshot = make_snapshot(local_dir)  # digests of the UNtampered bytes
        weights = local_dir / "model.safetensors"
        raw = bytearray(weights.read_bytes())
        raw[len(raw) // 2] ^= 0xFF  # flip one byte mid-file
        weights.write_bytes(bytes(raw))
        issues = refusal(local_dir, snapshot=snapshot)
        assert any("sha256 mismatch" in issue for issue in issues)
        assert any("weightsDigest" in issue for issue in issues)

    def test_terms_unverified_refused(self, local_dir):  # step 8
        issues = refusal(local_dir, terms=make_terms(commercialUse="unverified"))
        assert any("commercialUse" in issue for issue in issues)
        issues = refusal(local_dir, terms=make_terms(derivativeModels="prohibited"))
        assert any("derivativeModels" in issue for issue in issues)

    def test_wrong_tokenizer_digest_refused(self, local_dir):  # step 12
        snapshot = make_snapshot(local_dir, tokenizerDigest="sha256:" + "0" * 64)
        issues = refusal(local_dir, snapshot=snapshot)
        assert any("tokenizer" in issue for issue in issues)

    def test_architecture_mismatch_refused(self, local_dir):  # step 13
        # A llama_3_1 candidate pointed at qwen2 bytes: the records pass,
        # the config's architectures field betrays the substitution.
        candidate = make_candidate(architectureFamily="llama_3_1")
        issues = refusal(local_dir, candidate=candidate)
        assert any("Qwen2ForCausalLM" in issue for issue in issues)

    def test_auto_map_in_config_is_remote_code_refusal(self, local_dir):  # step 14
        config_path = local_dir / "config.json"
        config = json.loads(config_path.read_text(encoding="utf-8"))
        config["auto_map"] = {"AutoModelForCausalLM": "modeling_evil.EvilModel"}
        config_path.write_text(json.dumps(config, indent=2), encoding="utf-8")
        # Snapshot built AFTER the edit: digests agree, auto_map still refuses.
        snapshot = make_snapshot(local_dir)
        issues = refusal(local_dir, snapshot=snapshot)
        assert any("remote code requires separate security review" in issue for issue in issues)

    def test_reference_fingerprint_mismatch_refused(self, local_dir):  # step 11a
        snapshot = make_snapshot(local_dir, weightFingerprint="sha256:" + "f" * 64)
        issues = refusal(local_dir, snapshot=snapshot)
        assert any("weight-fingerprint" in issue for issue in issues)

    def test_fp8_experimental_refused(self, local_dir):
        issues = refusal(local_dir, precision="fp8_experimental")
        assert any("fp8_experimental" in issue for issue in issues)

    def test_issue_list_is_cumulative(self, local_dir):
        # House convention: every record problem reported at once.
        candidate = make_candidate(
            approvalState="evaluating", metadataVerified=False, approvalExpiresOn="2026-01-01"
        )
        issues = refusal(
            local_dir, candidate=candidate, terms=make_terms(commercialUse="unverified")
        )
        assert len(issues) >= 4


# ── Proof of base initialization (step 11b) ───────────────────────────


class TestBaseInitializationProof:
    def test_from_pretrained_passes_the_tensor_byte_check(self, local_dir):
        adapter = ADAPTERS["qwen2_5_dense"]
        model = adapter.load_model(local_dir, "fp32")
        assert base_initialization_issues(model, local_dir) == []

    def test_from_config_random_init_cannot_pass(self, local_dir):
        # A random init "differing from the loaded fingerprint" would prove
        # nothing; the gate instead demands byte-identity with the file on
        # disk, which a from_config init cannot produce.
        from transformers import AutoConfig, AutoModelForCausalLM

        config = AutoConfig.from_pretrained(str(local_dir), local_files_only=True)
        random_model = AutoModelForCausalLM.from_config(config)
        issues = base_initialization_issues(random_model, local_dir)
        assert issues != []
        assert any("NOT" in issue for issue in issues)

    def test_fingerprint_is_deterministic_across_loads(self, local_dir):
        adapter = ADAPTERS["qwen2_5_dense"]
        first = adapter.weight_fingerprint(adapter.load_model(local_dir, "fp32"))
        second = adapter.weight_fingerprint(adapter.load_model(local_dir, "fp32"))
        assert first == second
        assert first.startswith("sha256:")

    def test_random_init_fingerprint_differs_from_loaded(self, local_dir):
        from transformers import AutoConfig, AutoModelForCausalLM

        adapter = ADAPTERS["qwen2_5_dense"]
        loaded = adapter.weight_fingerprint(adapter.load_model(local_dir, "fp32"))
        config = AutoConfig.from_pretrained(str(local_dir), local_files_only=True)
        random_fp = adapter.weight_fingerprint(AutoModelForCausalLM.from_config(config))
        assert loaded != random_fp


# ── The second gate stays shut ────────────────────────────────────────


class TestSecondGate:
    def test_approved_base_models_literal_remains_empty(self):
        # track_a takes explicit registry documents; the local-path config
        # gate is independent and must stay empty until a base is approved.
        from aivo_ml.training.config import APPROVED_BASE_MODELS

        assert APPROVED_BASE_MODELS == {}
