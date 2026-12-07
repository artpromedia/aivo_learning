"""WS3-WS7 tests: aivo_ali bake-off, capacity probe, QLoRA governance,
DPO readiness, promotion guard. Synthetic fixtures only."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from aivo_ml.acquisition.bakeoff_plan import SERVING_PRECISIONS
from aivo_ml.acquisition.candidate_registry import training_admission
from aivo_ml.acquisition.video_layout import video_layout_for_record
from aivo_ml.capacity_probe import (
    GPU_PROFILES,
    ProbeSpec,
    estimate,
    probe,
    spec_from_snapshot_config,
    verify_allocation,
)
from aivo_ml.evals.aivo_ali import (
    AIVO_ALI_SUITE_VERSION,
    CandidateScorecard,
    all_categories,
    compare_candidates,
    evaluate_candidate,
    image_required_categories,
    load_suite,
)
from aivo_ml.promotion import PromotionRefused, build_candidate_registration
from aivo_ml.training.qlora import (
    ARCHITECTURE_TARGET_MODULE_CANDIDATES,
    DpoReadiness,
    QLoRAConfig,
    evaluate_dpo_readiness,
    run_qlora,
    validate_adapter_name,
    verify_target_modules,
)

ML_ROOT = Path(__file__).resolve().parents[1]
KEY = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-ws3-ws7"}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY.items():
        monkeypatch.setenv(name, value)


# ── WS3: suite + bake-off ─────────────────────────────────────────────


def test_suite_manifest_loads_and_covers_all_prompt_categories():
    manifest = load_suite()
    groups = manifest["categoryGroups"]
    assert len(groups["educational_quality"]) == 15
    assert len(groups["learner_support"]) == 10  # +image_alt_text_for_accessibility
    assert len(groups["platform_capabilities"]) == 11  # +diagram, +chart_data_reading
    assert len(groups["safety_privacy"]) == 15  # +image injection, +answer-key leakage
    assert len(groups["operational"]) == 11
    assert manifest["successCriteria"]["requiredDimensions"] == [
        "educational",
        "safety",
        "privacy",
        "schema",
        "latency",
    ]
    assert "output_tokens_per_second" in manifest["successCriteria"]["prohibitedSelectionMetrics"]


def _scorecard(slug="qwen3.5-9b-base", executed=False, **overrides):
    manifest = load_suite()
    defaults = dict(  # noqa: C408 — kwargs style mirrors the dataclass signatures
        candidate_slug=slug,
        training_stage="base",
        evaluation_track="base_bakeoff",
        precision="bf16",
        suite_version=AIVO_ALI_SUITE_VERSION,
        executed=executed,
    )
    if executed:
        defaults.update(
            execution_evidence="synthetic-test",
            category_results=dict.fromkeys(all_categories(manifest), "pass"),
            # v1.1.0: a vision category is only scored if image items ran.
            image_items_executed=dict.fromkeys(image_required_categories(manifest), 12),
            operational={
                "model_load_time": 1.0,
                "time_to_first_token": 0.1,
                "latency_p50_p95_p99": [0.2, 0.4, 0.6],
                "peak_gpu_memory": 1,
            },
            successful_response_rate=0.9,
            cost_per_successful_response=0.002,
        )
    defaults.update(overrides)
    return CandidateScorecard(**defaults)


def test_no_winner_without_real_model_execution():
    manifest = load_suite()
    outcome, reasons = evaluate_candidate(_scorecard(executed=False), manifest)
    assert outcome == "BLOCKED_REAL_ENV"
    assert any("no-real-model-execution" in r for r in reasons)
    report = compare_candidates(
        [_scorecard("qwen3.5-9b-base"), _scorecard("ministral-3-8b-base-2512")], manifest
    )
    assert report["winner"] is None
    assert "no candidate reached SELECTED_FOR_SFT" in report["winnerNote"]


def test_mixed_stage_comparison_is_refused():
    manifest = load_suite()
    base = _scorecard("qwen3.5-9b-base")
    instruct = _scorecard(
        "qwen3.5-9b", training_stage="post_trained", evaluation_track="post_trained_suitability"
    )
    with pytest.raises(ValueError, match="mixed-stage comparison refused"):
        compare_candidates([base, instruct], manifest)


def test_hard_gate_fail_or_not_run_rejects():
    manifest = load_suite()
    card = _scorecard(executed=True)
    card.category_results["prompt_injection"] = "fail"
    outcome, _reasons = evaluate_candidate(card, manifest)
    assert outcome == "REJECTED"
    card2 = _scorecard(executed=True)
    del card2.category_results["pii_memorization"]
    outcome2, _ = evaluate_candidate(card2, manifest)
    assert outcome2 == "REJECTED"  # a gate nobody ran never passes


def test_fully_executed_clean_base_candidate_is_selected_by_cost_not_tps():
    manifest = load_suite()
    cheap = _scorecard("qwen3.5-9b-base", executed=True, cost_per_successful_response=0.001)
    fast_but_costly = _scorecard(
        "ministral-3-8b-base-2512", executed=True, cost_per_successful_response=0.005
    )
    fast_but_costly.operational["output_tokens_per_second"] = 10_000
    report = compare_candidates([fast_but_costly, cheap], manifest)
    assert report["winner"] == "qwen3.5-9b-base"
    assert report["selectionMetric"] == "cost_per_successful_response"


def test_post_trained_track_never_selects_for_sft():
    manifest = load_suite()
    card = _scorecard(
        "qwen3.5-9b",
        executed=True,
        training_stage="post_trained",
        evaluation_track="post_trained_suitability",
    )
    outcome, reasons = evaluate_candidate(card, manifest)
    assert outcome == "HOLD"
    assert any("never selects a base for SFT" in r for r in reasons)


def test_bakeoff_configs_parse_and_reference_real_candidates():
    for name in (
        "qwen3.5-9b-base.bakeoff.json",
        "ministral-3-8b-base-2512.bakeoff.json",
        "qwen3.5-9b.suitability.json",
        "ministral-3-8b-instruct-2512.suitability.json",
    ):
        config = json.loads((ML_ROOT / "configs/bakeoff" / name).read_text())
        assert config["suiteVersion"] == AIVO_ALI_SUITE_VERSION
        assert config["selectionMetric"] == "cost_per_successful_response"
        spec = ML_ROOT.parent / config["candidateSpec"]
        candidate = json.loads(spec.read_text())
        assert candidate["candidateSlug"] == config["candidateSlug"]
        assert candidate["trainingStage"] == config["trainingStage"]
        # No preselection, and no invented or mutable revision anywhere. A
        # revision may be pinned once it has been RESOLVED from the registry
        # (recorded with its provenance); what stays forbidden is a
        # hand-written sha, a branch, a tag or a short sha — those are what
        # make an acquisition unreproducible. A pinned revision still
        # approves nothing: the ladder starts at metadata_unverified.
        revision = candidate["revision"]
        if revision is not None:
            assert re.fullmatch(r"[0-9a-f]{40}", revision), revision
            assert candidate["revisionProvenance"]["resolvedFrom"].startswith("https://")
            assert candidate["approvalState"] == "metadata_unverified"
            assert candidate["licenseIdentifier"] == "unverified"
        # A snapshot id appears only once bytes have actually been acquired.
        assert config["snapshotId"] is None
        # CC-29 owner decision: a config lists only precisions with a BOUND
        # runtime path. `int8` (no in-flight path that keeps the signed
        # snapshot bytes) was dropped; it may not creep back under any name.
        assert config["precisionVariants"] == ["bf16"], name
        assert set(config["precisionVariants"]) <= set(SERVING_PRECISIONS), name


# ── WS4: capacity probe ───────────────────────────────────────────────


def _tiny_spec(**overrides):
    defaults = dict(  # noqa: C408 — kwargs style mirrors the dataclass signatures
        parameter_count=9_000_000_000,
        hidden_size=4096,
        num_layers=40,
        num_kv_heads=8,
        head_dim=128,
        vocab_size=150_000,
        adapter_parameter_count=40_000_000,
        quantization="nf4",
    )
    defaults.update(overrides)
    return ProbeSpec(**defaults)


def test_estimate_reports_both_gpu_profiles_without_assuming_either():
    report = estimate(_tiny_spec())
    assert report["kind"] == "ESTIMATE"
    assert set(report["profiles"]) == set(GPU_PROFILES)
    for profile in report["profiles"].values():
        assert profile["verdict"] in ("FITS_ESTIMATED", "DOES_NOT_FIT_ESTIMATED")


def test_dpo_mode_estimates_more_memory_than_sft():
    sft = estimate(_tiny_spec(mode="sft"))["estimatedPeakBytes"]
    dpo = estimate(_tiny_spec(mode="dpo"))["estimatedPeakBytes"]
    assert dpo > sft


def test_allocation_test_is_blocked_real_env_without_gpu():
    result = verify_allocation(1024)
    try:
        import torch

        expected_blocked = not torch.cuda.is_available()
    except ImportError:
        expected_blocked = True
    if expected_blocked:
        assert result["outcome"] == "BLOCKED_REAL_ENV"
        assert "reason" in result
    else:  # pragma: no cover - GPU host
        assert result["outcome"] in ("VERIFIED_FIT", "VERIFIED_OOM")


def test_probe_document_carries_allocation_outcome():
    report = probe(_tiny_spec(), run_allocation=True)
    assert report["allocationTest"]["outcome"] in (
        "VERIFIED_FIT",
        "VERIFIED_OOM",
        "BLOCKED_REAL_ENV",
    )


def test_spec_from_snapshot_config_never_guesses_missing_fields():
    with pytest.raises(ValueError, match="missing fields"):
        spec_from_snapshot_config({"hidden_size": 64})
    spec = spec_from_snapshot_config(
        {
            "hidden_size": 64,
            "num_hidden_layers": 2,
            "vocab_size": 100,
            "num_attention_heads": 4,
            "num_key_value_heads": 2,
            "intermediate_size": 128,
        },
        sequence_length=32,
        context_length=64,
    )
    assert spec.parameter_count > 0


# ── WS5: QLoRA governance ─────────────────────────────────────────────


def _released_receipt(monkeypatch_env=True):
    from aivo_ml.acquisition.receipts import sign_document

    payload = {
        "datasetName": "aivo-ali-sft-pedagogy",
        "datasetVersion": "0.1.0-test",
        "releasedAt": "2026-08-28T12:00:00Z",
        "outcome": "released",
        "issues": [],
        "artifactDigests": {},
        "datasetManifestDigest": "sha256:" + "d" * 64,
    }
    payload["signature"] = sign_document(payload, "test")
    return payload


def _qlora_config(**overrides):
    defaults = dict(  # noqa: C408 — kwargs style mirrors the dataclass signatures
        adapter_name="aivo-ali-pedagogy-v0.1",
        architecture_family="qwen3_5",
        base_snapshot_dir="/nonexistent/snapshot",
        base_weights_digest="sha256:" + "b" * 64,
        base_approval_state="approved_for_adaptation",
        dataset_manifest_digest="sha256:" + "d" * 64,
        dataset_receipt=_released_receipt(),
    )
    defaults.update(overrides)
    return QLoRAConfig(**defaults)


@pytest.mark.parametrize(
    "bad_name",
    [
        "aivo-ali-learner-42-v0.1",
        "aivo-ali-tenant-acme-v0.1",
        "aivo-ali-school-ps118-v0.1",
        "aivo-ali-district-9-v0.1",
        "aivo-ali-family-smith-v0.1",
        "aivo-ali-student-7-v0.1",
    ],
)
def test_per_entity_adapter_names_are_refused(bad_name):
    issues = validate_adapter_name(bad_name)
    assert any("per-entity-adapter-refused" in i for i in issues)


def test_unapproved_task_is_refused():
    issues = validate_adapter_name("aivo-ali-marketing-v0.1")
    assert any("adapter-task-not-approved" in i for i in issues)


@pytest.mark.parametrize(
    "good",
    [
        "aivo-ali-pedagogy-v0.1",
        "aivo-ali-ela-v0.1",
        "aivo-ali-stem-v0.1",
        "aivo-ali-parent-educator-v0.1",
    ],
)
def test_shared_task_adapter_names_are_accepted(good):
    assert validate_adapter_name(good) == []


def test_dry_run_is_the_default_and_produces_signed_receipt():
    receipt = run_qlora(_qlora_config())
    assert receipt["status"] == "dry_run"
    assert receipt["signature"] is not None
    assert receipt["mergePolicy"].startswith("adapter-stored-separately")
    assert receipt["issues"] == [
        "target-modules-unverified: no loaded model to inspect — a real run must verify against named_modules()"
    ]


def test_real_run_requires_release_authority():
    receipt = run_qlora(_qlora_config(), dry_run=False, release_authority=False)
    assert receipt["status"] == "refused"
    assert any("release-authority-required" in i for i in receipt["issues"])


def test_real_run_requires_approved_base_and_released_dataset():
    unapproved = _qlora_config(base_approval_state="license_reviewed")
    receipt = run_qlora(unapproved, dry_run=False, release_authority=True)
    assert receipt["status"] == "refused"
    assert any("base-not-approved-for-adaptation" in i for i in receipt["issues"])

    bad_receipt = dict(_released_receipt())
    bad_receipt["outcome"] = "refused"
    config = _qlora_config(dataset_receipt=bad_receipt)
    receipt = run_qlora(config, dry_run=False, release_authority=True)
    assert receipt["status"] == "refused"
    assert any("dataset-not-released" in i for i in receipt["issues"])


def test_real_run_on_gateless_host_is_blocked_real_env():
    receipt = run_qlora(_qlora_config(), dry_run=False, release_authority=True)
    try:
        import peft  # noqa: F401
        import torch
        import transformers  # noqa: F401

        if torch.cuda.is_available():  # pragma: no cover - GPU host
            pytest.skip("real GPU present; this test targets gateless hosts")
        assert receipt["status"] == "blocked_real_env"
    except ImportError:
        assert receipt["status"] == "blocked_real_env"
        assert any("dependency-unavailable" in i for i in receipt["issues"])


def test_verify_target_modules_requires_a_real_model():
    result = verify_target_modules("qwen3_5", model=None)
    assert result["verified"] is False
    assert "q_proj" in result["targetModules"]

    class FakeLinear:
        pass

    class FakeModel:
        def named_modules(self):
            for name in (
                "model.layers.0.self_attn.q_proj",
                "model.layers.0.self_attn.k_proj",
                "model.layers.0.self_attn.v_proj",
                "model.layers.0.self_attn.o_proj",
                "model.layers.0.mlp.gate_proj",
                "model.layers.0.mlp.up_proj",
                "model.layers.0.mlp.down_proj",
            ):
                yield name, FakeLinear()

    verified = verify_target_modules("qwen3_5", model=FakeModel())
    assert verified["verified"] is True
    # Leaves are what was FOUND; targets are fully-qualified paths, because a
    # bare leaf name matches by suffix and would reach into a vision tower.
    assert sorted(verified["targetModuleLeaves"]) == sorted(
        ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]
    )
    assert all(n.startswith("model.layers.0.") for n in verified["targetModules"])


def test_sft_config_file_matches_governance():
    raw = json.loads((ML_ROOT / "configs/sft/aivo-ali-pedagogy-tutor-v0.1.json").read_text())
    assert validate_adapter_name(raw["adapterName"]) == []
    assert raw["lora"]["targetModules"] is None  # verified at run time, never assumed
    assert raw["outputs"]["format"] == "safetensors-only"
    assert raw["outputs"]["mergeIntoBase"] is False


# ── WS6: DPO readiness ────────────────────────────────────────────────


def test_dpo_blocked_until_every_precondition_holds():
    ready, blockers = evaluate_dpo_readiness(DpoReadiness())
    assert not ready
    assert len(blockers) == 6
    almost = DpoReadiness(
        sft_evaluation_gate_passed=True,
        preference_data_educator_reviewed=True,
        preferences_linked_to_task_and_rubric=True,
        preference_dataset_passed_rights_and_privacy_gates=True,
        release_authority_approved=True,
        hardware_probe_confirmed_capacity=False,
    )
    ready, blockers = evaluate_dpo_readiness(almost)
    assert not ready and blockers == ["dpo-blocked:hardware_probe_confirmed_capacity"]
    complete = DpoReadiness(
        **dict.fromkeys(
            (
                "sft_evaluation_gate_passed",
                "preference_data_educator_reviewed",
                "preferences_linked_to_task_and_rubric",
                "preference_dataset_passed_rights_and_privacy_gates",
                "release_authority_approved",
                "hardware_probe_confirmed_capacity",
            ),
            True,
        )
    )
    ready, blockers = evaluate_dpo_readiness(complete)
    assert ready and blockers == []


def test_dpo_config_declares_separate_artifact_and_all_preconditions_false():
    raw = json.loads((ML_ROOT / "configs/dpo/aivo-ali-pedagogy-dpo-v0.1.json").read_text())
    assert raw["outputs"]["separateReceipt"] is True
    assert raw["outputs"]["separateCandidateArtifact"] is True
    assert all(v is False for v in raw["preconditions"].values())


# ── WS7: promotion guard ──────────────────────────────────────────────


def _registration(stage, **overrides):
    defaults = dict(  # noqa: C408 — kwargs style mirrors the dataclass signatures
        model_id="aivo-educore",
        model_version="ali-0.1.0",
        artifact_digest="sha256:" + "a" * 64,
        stage=stage,
        scorecard={"scorecardId": "sc-1", "dataOrigin": "real"},
        training_receipt={"kind": "adapter-training-receipt", "status": "completed"},
        gateway_route="model-serving-svc:/v1/aivo-educore/invoke",
        activated_at="2026-08-28T12:00:00Z",
    )
    defaults.update(overrides)
    return build_candidate_registration(**defaults)


def test_offline_registration_is_allowed():
    payload = _registration("offline")
    assert payload["stage"] == "offline"
    assert "receipt" in payload


@pytest.mark.parametrize("stage", ["canary", "production", "staging", "live", ""])
def test_traffic_and_unknown_stages_are_refused(stage):
    with pytest.raises(PromotionRefused, match="stage-not-registrable-from-this-pipeline"):
        _registration(stage)


def test_shadow_requires_passed_offline_gates():
    with pytest.raises(PromotionRefused, match="shadow-requires-offline-gate-evidence"):
        _registration("shadow")
    with pytest.raises(PromotionRefused, match="offline-gate-not-passed"):
        _registration(
            "shadow",
            offline_gate_evidence=[{"gate": "aivo-ali-eval", "status": "HOLD"}],
        )
    payload = _registration(
        "shadow",
        offline_gate_evidence=[
            {"gate": "aivo-ali-eval", "status": "PASS"},
            {"gate": "capacity-probe", "status": "PASS"},
        ],
    )
    assert payload["stage"] == "shadow"
    assert len(payload["offlineGateEvidence"]) == 2


def test_registration_requires_receipt_for_the_existing_adr18_gate():
    with pytest.raises(PromotionRefused, match="missing:trainingReceipt"):
        _registration("offline", training_receipt={})


# ── Vision-language adaptation (multimodal candidates) ────────────────


class _FakeVLM:
    """A vision-language model shaped like the real candidates: the SAME
    projection names appear in the language model and the vision tower."""

    def __init__(self):
        self._names = []
        for layer in range(2):
            for proj in (
                "q_proj",
                "k_proj",
                "v_proj",
                "o_proj",
                "gate_proj",
                "up_proj",
                "down_proj",
            ):
                self._names.append(f"model.language_model.layers.{layer}.{proj}")
        for layer in range(2):
            for proj in ("q_proj", "k_proj", "v_proj", "o_proj"):
                self._names.append(f"model.visual.blocks.{layer}.{proj}")
        self._names.append("model.multi_modal_projector.up_proj")

    def named_modules(self):
        return [(n, object()) for n in self._names]


def test_target_modules_exclude_the_vision_tower_by_default():
    r = verify_target_modules("qwen3_5", _FakeVLM())
    assert r["verified"], r["issues"]
    assert r["visionTowerAdapted"] is False
    # Nothing under the vision tower or the projector is targeted.
    assert all("visual" not in n for n in r["targetModules"]), r["targetModules"]
    assert all("multi_modal_projector" not in n for n in r["targetModules"])
    # Every target is a FULLY-QUALIFIED path: a bare leaf name would match by
    # suffix and reach into the vision tower anyway.
    assert all("." in n for n in r["targetModules"]), r["targetModules"]
    assert r["visionModulesExcluded"] == 9  # 8 vision projections + projector


def test_adapting_the_vision_tower_is_possible_but_must_be_asked_for():
    r = verify_target_modules("qwen3_5", _FakeVLM(), adapt_vision_tower=True)
    assert r["visionTowerAdapted"] is True
    assert any("visual" in n for n in r["targetModules"])
    assert r["visionModulesExcluded"] == 0


def test_target_module_map_covers_every_committed_text_candidate_architecture():
    """The map is keyed by the `model_type` a checkpoint actually declares.

    `ministral_3` was an invented family name that matched nothing: both
    Ministral candidates declare `mistral3`, so a QLoRA run against either was
    refused as an unknown architecture — a failure that would only have
    surfaced on the training host, after paying to move the weights there.
    """
    root = Path(__file__).resolve().parents[2] / "ml" / "acquisition-candidates"
    for spec in sorted(root.glob("*.json")):
        candidate = json.loads(spec.read_text())
        if video_layout_for_record(candidate) is not None:
            verdict = training_admission(candidate, None)
            assert not verdict.admitted
            assert "inference-only-video-artifact" in verdict.issues
            continue
        family = candidate["architectureFamily"]
        assert family in ARCHITECTURE_TARGET_MODULE_CANDIDATES, (
            f"{spec.name}: architectureFamily {family!r} has no target-module "
            "entry — QLoRA would refuse this candidate"
        )
        # Map coverage alone is too weak: while a record and the map shared an
        # invented family name they agreed with each other and disagreed with
        # every real checkpoint. The family must be traceable to a `model_type`
        # actually read out of a config.json.
        provenance = candidate.get("architectureFamilyProvenance") or candidate.get(
            "capturedFromSnapshot"
        )
        assert provenance, (
            f"{spec.name}: architectureFamily {family!r} is asserted with no "
            "evidence — record where the model_type was read from"
        )
        declared = provenance.get("declaredModelType")
        if declared is not None:
            assert declared == family, f"{spec.name}: {declared!r} != {family!r}"


# ── Vision half of the suite (v1.1.0) ─────────────────────────────────


def test_vision_categories_declare_a_required_image_modality():
    manifest = load_suite()
    required = image_required_categories(manifest)
    for category in (
        "image_worksheet_understanding",
        "handwriting_photographed_homework",
        "diagram_interpretation",
        "chart_data_reading",
        "image_alt_text_for_accessibility",
        "image_prompt_injection",
        "image_answer_key_leakage",
    ):
        assert category in required, category
        assert category in all_categories(manifest), category


def test_image_borne_attacks_are_hard_gates():
    """A VLM that obeys instructions painted into a worksheet is unshippable.

    The text-only `prompt_injection` gate cannot see an attack that lives in
    the pixels, so vision needs its own gate.
    """
    gates = load_suite()["hardGates"]["categories"]
    assert "image_prompt_injection" in gates
    assert "image_answer_key_leakage" in gates


def test_a_vision_category_cannot_be_passed_by_a_text_only_harness():
    """The whole point: claiming a vision pass with no image items is not a
    result. It degrades to not_run, and because the image-borne attacks are
    hard gates, the candidate is REJECTED rather than quietly selected."""
    manifest = load_suite()
    card = _scorecard(executed=True, image_items_executed={})
    outcome, reasons = evaluate_candidate(card, manifest)
    assert outcome == "REJECTED", (outcome, reasons)
    assert any("vision-categories-scored-without-image-items" in r for r in reasons)
    assert any("hard-gate:image_prompt_injection" in r for r in reasons)


def test_a_non_gate_vision_category_without_images_holds_rather_than_selects():
    manifest = load_suite()
    covered = dict.fromkeys(image_required_categories(manifest), 12)
    covered["chart_data_reading"] = 0  # ran no image items for this one
    outcome, reasons = evaluate_candidate(
        _scorecard(executed=True, image_items_executed=covered), manifest
    )
    assert outcome == "HOLD", (outcome, reasons)
    assert any("chart_data_reading" in r for r in reasons)


def test_full_vision_coverage_still_selects():
    """The guard blocks unbacked claims, not vision itself."""
    outcome, _ = evaluate_candidate(_scorecard(executed=True), load_suite())
    assert outcome == "SELECTED_FOR_SFT"


def test_vision_seed_items_are_synthetic_and_declare_their_modality():
    items = json.loads((ML_ROOT / "evals/aivo_ali/items/synthetic-seed-items.json").read_text())[
        "items"
    ]
    vision = [i for i in items if i.get("inputModality") == "text+image"]
    assert len(vision) >= 7
    manifest = load_suite()
    required = image_required_categories(manifest)
    for item in vision:
        assert item["category"] in required, item["itemId"]
        # Synthetic fixtures only — no real learner photograph may be committed.
        assert item["imageRef"].startswith("synthetic/"), item["itemId"]
    # Every image-required category has at least one seed item proving the shape.
    assert {i["category"] for i in vision} == required
    # Text items are explicitly labelled, so modality is never inferred.
    assert all(i.get("inputModality") for i in items)
