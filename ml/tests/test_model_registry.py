"""ADR 0024 / CC-38 — the governed dual-model serving registry.

The two committed records (aivo-tutor, aivo-reasoner) are validated against
the acquisition registry and the signed approval ladder: every revision is a
40-hex pin equal to its candidate's, every weight digest is LFS-pinned,
readiness is DERIVED from what humans signed (nothing here can assert it),
health is never written to a file, and the two pools can never be scheduled
on one accelerator. Tampering cases prove each rule fails closed.
"""

from __future__ import annotations

import copy
import json
import re
import shutil
from pathlib import Path

import pytest

from aivo_ml.acquisition.candidate_registry import load_registry
from aivo_ml.model_registry import (
    CAPABILITIES,
    DEPRECATION_STATES,
    FILE_HEALTH_STATUS,
    POOLS,
    PRECISIONS,
    READINESS_STATES,
    REGISTRY_SCHEMA_VERSION,
    THINKING_MODES,
    derive_readiness,
    derive_record_readiness,
    load_model_registry,
    registry_dir,
    registry_view,
    validate_model_registry,
    validate_record,
)

ML_ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ML_ROOT / "model-registry"
CANDIDATES = ML_ROOT / "acquisition-candidates"
APPROVALS = ML_ROOT / "approvals"

EXPECTED = {
    "aivo-tutor": ("default-tutoring", "fp8", "qwen3.5-35b-a3b-fp8", "qwen3.5-35b-a3b"),
    "aivo-reasoner": ("advanced-reasoning", "bf16", "qwen3.8-27b", "qwen3.8-27b-fp8"),
}


@pytest.fixture(scope="module")
def candidates():
    records, issues = load_registry(CANDIDATES)
    assert issues == []
    return records


@pytest.fixture()
def registry_copy(tmp_path: Path) -> Path:
    dest = tmp_path / "model-registry"
    shutil.copytree(REGISTRY, dest)
    return dest


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def _save(path: Path, record: dict) -> None:
    path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")


def _issues_for(root: Path, model_id: str) -> list[str]:
    report = validate_model_registry(root, CANDIDATES, APPROVALS)
    return report["recordIssues"][model_id] + report["crossRecordIssues"]


# ── The committed registry ──────────────────────────────────────────────


def test_registry_dir_is_the_committed_location():
    assert registry_dir() == REGISTRY


def test_committed_registry_validates_clean():
    report = validate_model_registry(REGISTRY, CANDIDATES, APPROVALS)
    assert report["valid"], report
    assert report["records"] == ["aivo-reasoner", "aivo-tutor", "aivo-video"]
    assert report["crossRecordIssues"] == []
    assert all(v == [] for v in report["recordIssues"].values()), report["recordIssues"]


def test_committed_records_are_pinned_and_serve_distinct_pools(candidates):
    records, issues = load_model_registry(REGISTRY)
    assert issues == []
    pools = set()
    for model_id, (pool, serving_precision, serving_slug, parity_slug) in EXPECTED.items():
        record = records[model_id]
        assert record["schemaVersion"] == REGISTRY_SCHEMA_VERSION
        assert record["pool"] == pool
        assert record["identityKind"] == "approved_stock"
        assert record["servingVariant"] == serving_precision
        pools.add(pool)
        by_precision = {v["precision"]: v for v in record["variants"]}
        assert set(by_precision) == {"bf16", "fp8"}
        assert by_precision[serving_precision]["candidateSlug"] == serving_slug
        other = "bf16" if serving_precision == "fp8" else "fp8"
        assert by_precision[other]["candidateSlug"] == parity_slug
        for variant in record["variants"]:
            candidate = candidates[variant["candidateSlug"]]
            assert re.fullmatch(r"[0-9a-f]{40}", variant["revision"])
            assert variant["revision"] == candidate["revision"]
            assert variant["modelRef"] == candidate["modelRef"]
            recheck = candidate["upstreamRecheck"]
            assert variant["pinnedManifestDigest"] == recheck["pinnedManifestDigest"]
            assert recheck["weightFilesDigestPinned"] is True
            # a weights digest is only ever recorded from an ACQUIRED snapshot
            assert variant.get("weightsDigest") is None
        # the two pools are never co-located on one accelerator
        assert record["servingProfile"]["colocateWithOtherPool"] is False
        assert record["servingProfile"]["quantization"] == serving_precision
        assert set(record["servingProfile"]["thinkingModes"]) <= set(THINKING_MODES)
        assert record["servingProfile"]["defaultThinkingMode"] in THINKING_MODES
        assert set(record["capabilities"]) <= set(CAPABILITIES)
        assert set(record["modalities"]) == {"text", "image", "document"}
        assert record["rollbackModel"] == "aivo-educore"
    assert pools == set(POOLS)


def test_committed_records_assert_nothing_a_human_has_not_signed(candidates):
    """Readiness, license review, deployment environments, health and
    activation are all derived or absent: the registry never approves. A
    record may assert exactly the readiness its SERVING variant's signed
    ladder derives — both serving snapshots reached approved_for_adaptation
    on 2026-09-14 (four distinct human rungs) — and nothing beyond it."""
    records, _ = load_model_registry(REGISTRY)
    for model_id, record in records.items():
        derived = derive_record_readiness(record, candidates, APPROVALS)
        assert record["readinessStatus"] == derived, model_id
        assert READINESS_STATES.index(derived) <= READINESS_STATES.index("approved")
        # legal review is asserted only when EVERY variant's ladder carries a
        # signed legal rung (aivo-tutor: fp8 + bf16 both signed 2026-09-13);
        # the reasoner's fp8 parity variant is unsigned, so it stays false
        every_variant_reviewed = all(
            READINESS_STATES.index(derive_readiness(v["candidateSlug"], candidates, APPROVALS))
            >= READINESS_STATES.index("license_reviewed")
            for v in record["variants"]
        )
        assert record["license"]["reviewed"] is every_variant_reviewed, model_id
        if record["license"]["reviewed"]:
            assert re.fullmatch(r"sha256:[0-9a-f]{64}", record["license"]["licenseTextDigest"])
        else:
            assert record["license"]["licenseTextDigest"] is None
        assert record["approvedDeploymentEnvironments"] == []
        assert record["healthStatus"] == FILE_HEALTH_STATUS == "unknown"
        if model_id == "aivo-video":
            assert "pool" not in record
            assert record["modalities"] == ["video"]
            assert all(
                v["weightsDigest"] is None and v["artifactDigest"] is None
                for v in record["variants"]
            )
            continue
        assert record["deprecationState"] == "not_activated"
        assert record["activationDate"] is None
        assert record["evaluation"]["safetyScorecardId"] is None
        assert record["evaluation"]["curriculumScorecardId"] is None
        for variant in record["variants"]:
            assert variant["readinessStatus"] == derive_readiness(
                variant["candidateSlug"], candidates, APPROVALS
            ), (model_id, variant["candidateSlug"])
            # the evidence a reviewer reads is committed under the CC-38 folder
            evidence = ML_ROOT.parent / variant["recheckEvidence"]
            assert evidence.exists(), variant["recheckEvidence"]
    assert records["aivo-reasoner"]["readinessStatus"] == "approved"
    assert records["aivo-tutor"]["readinessStatus"] == "approved"
    assert records["aivo-tutor"]["license"]["reviewed"] is True
    assert records["aivo-reasoner"]["license"]["reviewed"] is False


def test_capability_split_matches_the_routing_policy():
    """The default pool serves the everyday tutoring surface; the advanced
    pool is the ONLY model registered for the mandatory-escalation tasks."""
    records, _ = load_model_registry(REGISTRY)
    tutor = set(records["aivo-tutor"]["capabilities"])
    reasoner = set(records["aivo-reasoner"]["capabilities"])
    mandatory_advanced = {
        "visual_homework",
        "document_understanding",
        "complex_stem",
        "assessment_generation",
        "assessment_review",
        "learning_path_decision",
        "iep_adaptation",
        "verification",
    }
    assert mandatory_advanced <= reasoner
    assert not (mandatory_advanced & tutor)
    assert {"tutor_conversation", "hint", "encouragement", "lesson_delivery"} <= tutor


def test_registry_view_derives_readiness_and_health_and_never_raises(registry_copy):
    view = registry_view(REGISTRY, CANDIDATES, APPROVALS)
    assert [row["modelId"] for row in view] == ["aivo-reasoner", "aivo-tutor", "aivo-video"]
    for row in view:
        assert row["readinessStatus"] in READINESS_STATES
        assert row["healthStatus"] == "unknown"
        assert row["recordIssues"] == []
        assert all(v["readinessStatus"] in READINESS_STATES for v in row["variants"])
    # a tampered record is still SHOWN, with its issues, instead of vanishing
    path = registry_copy / "aivo-tutor.json"
    record = _load(path)
    record["readinessStatus"] = "rejected"
    _save(path, record)
    tampered = {r["modelId"]: r for r in registry_view(registry_copy, CANDIDATES, APPROVALS)}
    assert tampered["aivo-tutor"]["readinessStatus"] == "approved"  # derived, not asserted
    assert any(
        i.startswith("readinessStatus-asserted:rejected")
        for i in tampered["aivo-tutor"]["recordIssues"]
    )


# ── Tampering: every rule fails closed ──────────────────────────────────


@pytest.mark.parametrize(
    ("mutate", "expected"),
    [
        (
            lambda r: r.update(readinessStatus="rejected"),
            "readinessStatus-asserted:rejected!=derived:approved",
        ),
        (
            lambda r: r.update(healthStatus="healthy"),
            "healthStatus:asserted: live health is derived by the gateway",
        ),
        (
            # the serving variant IS approved now; the FP8 pool still may not
            # assert an environment without the ADR 0024 parity evidence on record
            lambda r: (
                r.update(approvedDeploymentEnvironments=["production"]),
                r["evaluation"].update(parityScorecardId=None),
            ),
            "approvedDeploymentEnvironments:asserted-before-"
            "evaluation.parityScorecardId records the ADR 0024 parity evidence",
        ),
        (lambda r: r.update(pool="gpu-pool-1"), "pool-unknown:'gpu-pool-1'"),
        (
            lambda r: r.update(identityKind="aivo_derivative"),
            "identityKind:'aivo_derivative': stock checkpoints only",
        ),
        (lambda r: r.update(rollbackModel="aivo-tutor"), "rollbackModel-is-self"),
        (lambda r: r.update(rollbackModel="gpt-4o"), "rollbackModel-not-in-family:'gpt-4o'"),
        (
            lambda r: r.update(
                servingProfile={**r["servingProfile"], "colocateWithOtherPool": True}
            ),
            "servingProfile.colocateWithOtherPool:must-be-false (ADR 0024)",
        ),
        (
            lambda r: r.update(deprecationState="active"),
            "deprecationState:active-without-an-approved-environment",
        ),
        (lambda r: r.update(deprecationState="sunset"), "deprecationState-unknown:'sunset'"),
        (lambda r: r.update(servingVariant="int4"), "servingVariant-not-a-declared-variant:'int4'"),
        (
            lambda r: r.update(schemaVersion="aivo.model-registry/0"),
            "schemaVersion:'aivo.model-registry/0'",
        ),
    ],
)
def test_record_level_tampering_is_refused(registry_copy, mutate, expected):
    path = registry_copy / "aivo-tutor.json"
    record = _load(path)
    mutate(record)
    _save(path, record)
    issues = _issues_for(registry_copy, "aivo-tutor")
    assert expected in issues, issues


def test_license_reviewed_needs_every_variant_legal_reviewed(registry_copy):
    """aivo-tutor may assert license.reviewed (fp8 + bf16 both legal-signed);
    aivo-reasoner may not (its fp8 parity variant is unsigned)."""
    assert _issues_for(registry_copy, "aivo-tutor") == []
    path = registry_copy / "aivo-reasoner.json"
    record = _load(path)
    record["license"]["reviewed"] = True
    _save(path, record)
    assert "license.reviewed:asserted-without-a-signed-legal-rung" in _issues_for(
        registry_copy, "aivo-reasoner"
    )


@pytest.mark.parametrize(
    ("mutate", "expected"),
    [
        (lambda v: v.update(revision="main"), "revision-not-pinned:'main'"),
        (lambda v: v.update(revision="refs/heads/main"), "revision-not-pinned:'refs/heads/main'"),
        (lambda v: v.update(revision="a" * 40), "revision-differs-from-candidate"),
        (
            lambda v: v.update(modelRef="Qwen/Qwen3.5-35B-A3B-Instruct"),
            "modelRef-differs-from-candidate",
        ),
        (
            lambda v: v.update(pinnedManifestDigest="sha256:" + "0" * 64),
            "pinnedManifestDigest-differs-from-recheck",
        ),
        (lambda v: v.update(pinnedManifestDigest="md5:abc"), "pinnedManifestDigest-invalid"),
        (
            lambda v: v.update(candidateSlug="qwen3.5-35b-a3b-int4"),
            "candidate-not-in-acquisition-registry:qwen3.5-35b-a3b-int4",
        ),
        (
            lambda v: v.update(weightsDigest="sha256:" + "1" * 64),
            "weightsDigest-not-backed-by-acquired-snapshot",
        ),
        (lambda v: v.update(precision="int8"), "precision-unknown"),
        (
            lambda v: v.update(readinessStatus="benchmark_qualified"),
            "readinessStatus-asserted:benchmark_qualified!=derived:approved",
        ),
    ],
)
def test_variant_level_tampering_is_refused(registry_copy, mutate, expected):
    path = registry_copy / "aivo-tutor.json"
    record = _load(path)
    serving = next(v for v in record["variants"] if v["precision"] == record["servingVariant"])
    mutate(serving)
    _save(path, record)
    issues = _issues_for(registry_copy, "aivo-tutor")
    assert any(i.endswith(expected) or i == expected for i in issues), (expected, issues)


def test_floating_revision_is_refused_even_when_the_candidate_floats(registry_copy, tmp_path):
    """A floating revision in BOTH the record and a (tampered) candidate is
    still refused: the pin rule is enforced on the record itself."""
    cand_copy = tmp_path / "candidates"
    shutil.copytree(CANDIDATES, cand_copy)
    cpath = cand_copy / "qwen3.5-35b-a3b-fp8.json"
    candidate = _load(cpath)
    candidate["revision"] = "main"
    _save(cpath, candidate)
    path = registry_copy / "aivo-tutor.json"
    record = _load(path)
    serving = next(v for v in record["variants"] if v["precision"] == "fp8")
    serving["revision"] = "main"
    _save(path, record)
    report = validate_model_registry(registry_copy, cand_copy, APPROVALS)
    assert not report["valid"]
    assert any("revision-not-pinned:'main'" in i for i in report["recordIssues"]["aivo-tutor"])


def test_two_records_may_not_serve_the_same_pool(registry_copy):
    path = registry_copy / "aivo-reasoner.json"
    record = _load(path)
    record["pool"] = "default-tutoring"
    _save(path, record)
    report = validate_model_registry(registry_copy, CANDIDATES, APPROVALS)
    assert (
        "pool-served-twice:default-tutoring:aivo-reasoner~aivo-tutor" in report["crossRecordIssues"]
    )
    assert not report["valid"]


def test_rollback_cycle_is_refused(registry_copy):
    for model_id, rollback in (("aivo-tutor", "aivo-reasoner"), ("aivo-reasoner", "aivo-tutor")):
        path = registry_copy / f"{model_id}.json"
        record = _load(path)
        record["rollbackModel"] = rollback
        _save(path, record)
    report = validate_model_registry(registry_copy, CANDIDATES, APPROVALS)
    assert any(i.startswith("rollback-cycle:") for i in report["crossRecordIssues"])


def test_filename_must_match_model_id_and_ids_are_unique(registry_copy):
    src = registry_copy / "aivo-tutor.json"
    (registry_copy / "aivo-tutoring.json").write_text(
        src.read_text(encoding="utf-8"), encoding="utf-8"
    )
    _records, issues = load_model_registry(registry_copy)
    assert "aivo-tutoring.json:modelId-differs-from-filename:aivo-tutor" in issues
    assert "aivo-tutoring.json:duplicate-model-id:aivo-tutor" in issues


def test_unknown_family_id_is_refused(candidates):
    record = _load(REGISTRY / "aivo-tutor.json")
    record["modelId"] = "aivo-gpt"
    issues = validate_record(record, candidates, APPROVALS)
    assert "modelId-not-in-family:'aivo-gpt'" in issues


def test_context_window_consistency_is_enforced(candidates):
    record = _load(REGISTRY / "aivo-tutor.json")
    record["contextWindow"]["servingMaxModelLen"] = (
        record["contextWindow"]["maxPositionEmbeddings"] * 2
    )
    assert "contextWindow.servingMaxModelLen-exceeds-model" in validate_record(
        record, candidates, APPROVALS
    )
    record = _load(REGISTRY / "aivo-tutor.json")
    record["contextWindow"]["maxOutputTokens"] = record["contextWindow"]["servingMaxModelLen"]
    assert "contextWindow.maxOutputTokens-not-below-max-model-len" in validate_record(
        record, candidates, APPROVALS
    )


def test_activation_requires_an_approved_environment(candidates):
    record = _load(REGISTRY / "aivo-reasoner.json")
    record["deprecationState"] = "active"
    record["activationDate"] = "2026-09-08T00:00:00Z"
    issues = validate_record(record, candidates, APPROVALS)
    assert "deprecationState:active-without-an-approved-environment" in issues
    record = _load(REGISTRY / "aivo-reasoner.json")
    record["activationDate"] = "2026-09-08T00:00:00Z"
    assert "activationDate:set-while-not-activated" in validate_record(
        record, candidates, APPROVALS
    )


def test_a_quantized_serving_variant_may_not_be_deployed_without_parity_evidence(candidates):
    """ADR 0024: FP8 must clear the bf16 parity gate before a traffic stage.

    `parityGate` was prose that nothing read, so the tutoring pool — which
    serves the official FP8 checkpoint — could have asserted an approved
    deployment environment with no parity evidence at all. The gate asserts
    only that the evidence EXISTS; the thresholds live in the evaluation
    suite and its human reviewer.
    """
    record = _load(REGISTRY / "aivo-tutor.json")
    assert record["servingVariant"] == "fp8"
    # the committed record carries the rung-03 scorecard id; strip it to prove the gate fires
    record["evaluation"]["parityScorecardId"] = None
    record["approvedDeploymentEnvironments"] = ["production"]
    issues = validate_record(record, candidates, APPROVALS)
    assert any("evaluation.parityScorecardId" in i for i in issues), issues

    # Recording the parity evidence clears exactly that issue.
    record["evaluation"]["parityScorecardId"] = "sc-aivo-tutor-fp8-bf16-parity-0001"
    assert not any(
        "evaluation.parityScorecardId" in i for i in validate_record(record, candidates, APPROVALS)
    )

    # A bf16 serving variant IS the reference — the gate must not fire.
    reasoner = _load(REGISTRY / "aivo-reasoner.json")
    assert reasoner["servingVariant"] == "bf16"
    reasoner["approvedDeploymentEnvironments"] = ["production"]
    assert not any("parity" in i for i in validate_record(reasoner, candidates, APPROVALS))


def test_a_quantized_serving_variant_needs_a_declared_parity_reference(candidates):
    record = _load(REGISTRY / "aivo-tutor.json")
    for variant in record["variants"]:
        if variant.get("servingRole") == "parity-reference":
            variant["servingRole"] = "production-serving-candidate"
    issues = validate_record(record, candidates, APPROVALS)
    assert "variants:no-parity-reference-for-a-quantized-serving-variant" in issues

    record = _load(REGISTRY / "aivo-tutor.json")
    record["evaluation"]["parityGate"] = ""
    assert "evaluation.parityGate:missing-for-a-quantized-serving-variant" in validate_record(
        record, candidates, APPROVALS
    )


def test_vocabularies_are_closed():
    assert POOLS == ("default-tutoring", "advanced-reasoning")
    assert PRECISIONS == ("bf16", "fp8")
    assert THINKING_MODES == ("non_thinking", "thinking")
    assert DEPRECATION_STATES == ("not_activated", "active", "deprecated", "retired")
    assert "approved" in READINESS_STATES and "rejected" in READINESS_STATES
    assert len(CAPABILITIES) == 21 and len(set(CAPABILITIES)) == 21


def test_deep_copy_of_a_clean_record_stays_clean(candidates):
    """Guard against validators that mutate their input."""
    record = _load(REGISTRY / "aivo-tutor.json")
    before = copy.deepcopy(record)
    assert validate_record(record, candidates, APPROVALS) == []
    assert record == before
