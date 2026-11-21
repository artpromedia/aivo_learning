"""Tests for Model-Stack 2026-11 RunPod deployment structure, multi-vendor hardware
profiles (RunPod A100/H100 + AMD ROCm/HIP & llama.cpp), vendor-aware training preflight,
candidate intake rules, and 0-to-8 unit AMD AI GPU server rack readiness."""

from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
ML_SRC = REPO_ROOT / "ml" / "src"
AMD_RACK_DIR = REPO_ROOT / "infra" / "amd-rack"
RUNPOD_SCRIPTS_DIR = REPO_ROOT / "infra" / "runpod" / "scripts"
for p in (str(ML_SRC), str(AMD_RACK_DIR), str(RUNPOD_SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from rack_inventory import (  # noqa: E402
    add_unit,
    compute_fleet_rps,
    qualify_unit,
    remove_unit,
    summarize_capacity,
    validate_rack_inventory,
    validate_rack_plan,
)
from validate_model_stack_runpod import validate_runpod_model_stack  # noqa: E402

from aivo_ml.acquisition.hardware_profiles import (  # noqa: E402
    hardware_record_from_nvidia_smi,
    hardware_record_from_rocm_smi,
    validate_hardware_record_against_profile,
    verify_receipt_matches_target_profile,
)
from aivo_ml.acquisition.model_stack_intake import (  # noqa: E402
    validate_candidate_directory,
    validate_candidate_record,
)
from aivo_ml.training.preflight import (  # noqa: E402
    AMD_HOST_QUALIFICATION_KIND,
    EnvironmentProbe,
    PreflightInputs,
    RunPins,
    _check_gpu,
    _check_pod_qualification,
    _check_runtime_stack,
)

CANDIDATES_DIR = REPO_ROOT / "ml" / "model-stack-candidates"
RUNPOD_MODEL_STACK_DIR = REPO_ROOT / "infra" / "runpod" / "model-stack-2026-11"
DIGEST_A = "sha256:" + "a" * 64
DIGEST_B = "sha256:" + "b" * 64


# ── 1. Candidate intake & multi-format artifact governance ────────────────────


def test_committed_model_stack_candidates_validate_and_separate_controls_from_unacquired():
    report = validate_candidate_directory(CANDIDATES_DIR, require_pinned_for_execution=False)
    assert report["valid"] is True, report["issues"]
    assert report["count"] == 5

    # Approved controls carry real SHA-256 digests and pass pinned validation.
    for ctrl in ("qwen3.5-35b-a3b-fp8-control.json", "qwen3.8-27b-control.json"):
        doc = json.loads((CANDIDATES_DIR / ctrl).read_text(encoding="utf-8"))
        assert validate_candidate_record(doc, require_pinned_for_execution=True) == []

    # Unacquired challengers and eval-only Gemma fail closed under require_pinned_for_execution.
    for pending in ("omni-edu-27b.json", "gemma-4-26b-a4b-it.json"):
        doc = json.loads((CANDIDATES_DIR / pending).read_text(encoding="utf-8"))
        pinned_issues = validate_candidate_record(doc, require_pinned_for_execution=True)
        assert any("unpinned-sourceRevision" in i for i in pinned_issues)
        assert any("weightLicenseRecord-not-reviewed" in i for i in pinned_issues)

    # OmniEdu 9B has its BF16 artifact pinned, yet still fails closed while FP8/GGUF are unpinned.
    omni9 = json.loads((CANDIDATES_DIR / "omni-edu-9b.json").read_text(encoding="utf-8"))
    omni9_issues = validate_candidate_record(omni9, require_pinned_for_execution=True)
    assert not any(i.startswith("artifact[omni-edu-9b-bf16-safetensors]") for i in omni9_issues)
    assert any(i.startswith("artifact[omni-edu-9b-fp8-safetensors]:") for i in omni9_issues)
    assert any(i.startswith("artifact[omni-edu-9b-gguf-q8_0]:") for i in omni9_issues)


def test_gguf_is_never_a_training_base_and_requires_scale_matched_vision_projector():
    omni9 = json.loads((CANDIDATES_DIR / "omni-edu-9b.json").read_text(encoding="utf-8"))
    # Even if trainingAllowed is flipped, GGUF artifact must fail training validation.
    training_try = copy.deepcopy(omni9)
    training_try["trainingAllowed"] = True
    training_try["admissionClass"] = "training_approved"
    issues = validate_candidate_record(training_try, for_training=True)
    assert any("gguf-inference-file-is-not-an-adaptation-base" in i for i in issues)

    # Mismatched GGUF vision projector scale (27b projector paired with 9b weights) is refused.
    bad_proj = copy.deepcopy(omni9)
    gguf_art = next(a for a in bad_proj["artifacts"] if a["artifactFormat"] == "gguf")
    gguf_art["visionProjectorScale"] = "27b"
    proj_issues = validate_candidate_record(bad_proj)
    assert any("gguf-vision-projector-scale-mismatch" in i for i in proj_issues)


def test_gemma_4_remains_strictly_eval_only_with_separate_speech_route():
    gemma = json.loads((CANDIDATES_DIR / "gemma-4-26b-a4b-it.json").read_text(encoding="utf-8"))
    assert validate_candidate_record(gemma, for_training=True)

    bad_alias = copy.deepcopy(gemma)
    bad_alias["learnerServingAliases"] = ["aivo-tutor"]
    assert any(
        "eval-only-candidate-cannot-bind-learnerServingAliases" in i
        for i in validate_candidate_record(bad_alias)
    )

    bad_speech = copy.deepcopy(gemma)
    bad_speech["modalities"]["audioOutput"] = True
    assert any(
        "gemma-4-26b-a4b-does-not-produce-audio-output" in i
        for i in validate_candidate_record(bad_speech)
    )


# ── 2. Multi-vendor hardware profiles & cross-vendor certification firewall ──


def test_cuda_receipt_never_certifies_amd_and_a100_never_certifies_h100():
    nvidia_a100 = hardware_record_from_nvidia_smi(
        "NVIDIA A100 80GB PCIe, 81920, 550.90.07\n",
        cuda_version="12.6",
    )
    assert validate_hardware_record_against_profile(
        nvidia_a100, "runpod-a100-pcie-80gb-vllm-cuda"
    ) == []

    a100_receipt = {
        "hardwareProfileId": "runpod-a100-pcie-80gb-vllm-cuda",
        "vendor": "nvidia",
        "precision": "bf16",
        "artifactFormat": "safetensors",
        "runtimeImageDigest": DIGEST_A,
        "hardwareRecord": nvidia_a100,
    }
    assert (
        verify_receipt_matches_target_profile(
            a100_receipt,
            target_profile_id="runpod-a100-pcie-80gb-vllm-cuda",
            target_precision="bf16",
        )
        == []
    )

    # CUDA receipt refused for AMD target.
    amd_issues = verify_receipt_matches_target_profile(
        a100_receipt,
        target_profile_id="amd-ryzen-ai-max-395-128gb-vllm-rocm",
        target_precision="bf16",
    )
    assert any("cross-vendor-certification-refused:nvidia!=amd" in i for i in amd_issues)

    # A100 receipt refused for H100 target.
    h100_issues = verify_receipt_matches_target_profile(
        a100_receipt,
        target_profile_id="runpod-h100-pcie-80gb-vllm-cuda",
        target_precision="bf16",
    )
    assert any("cross-gpu-family-certification-refused" in i for i in h100_issues)


def test_amd_rocm_capture_and_llamacpp_rpc_restriction():
    rocm_json = json.dumps(
        {
            "card0": {
                "Card Series": "AMD Radeon 8060S (Strix Halo)",
                "VRAM Total Memory (MiB)": 98304,
                "Driver version": "rocm-6.3.2",
            }
        }
    )
    amd_hw = hardware_record_from_rocm_smi(
        rocm_json,
        sku="AMD-Ryzen-AI-Max-395-128GB",
        system_ram_mib=131072,
        storage_summary="4TB NVMe PCIe4",
        network_summary="10GbE private VLAN",
        rocm_version="6.3.2",
        hip_version="6.3.42131-abcd1234",
    )
    assert (
        validate_hardware_record_against_profile(amd_hw, "amd-ryzen-ai-max-395-128gb-vllm-rocm")
        == []
    )

    amd_gguf_receipt = {
        "hardwareProfileId": "amd-ryzen-ai-max-395-128gb-llamacpp-hip",
        "vendor": "amd",
        "precision": "gguf_q8_0",
        "artifactFormat": "gguf",
        "runtimeImageDigest": DIGEST_B,
        "hardwareRecord": amd_hw,
    }
    # llama.cpp/HIP receipt cannot certify vLLM/ROCm.
    vllm_issues = verify_receipt_matches_target_profile(
        amd_gguf_receipt,
        target_profile_id="amd-ryzen-ai-max-395-128gb-vllm-rocm",
        target_precision="bf16",
        target_artifact_format="safetensors",
    )
    assert any("cross-runtime-engine-certification-refused:llama.cpp!=vllm" in i for i in vllm_issues)

    # llama.cpp RPC is refused in production/real_learner and permitted ONLY in isolated_synthetic.
    rpc_prod = verify_receipt_matches_target_profile(
        amd_gguf_receipt,
        target_profile_id="amd-ryzen-ai-max-395-128gb-llamacpp-hip",
        target_precision="gguf_q8_0",
        target_artifact_format="gguf",
        rpc_enabled=True,
        environment="production",
        traffic_data_class="real_learner",
    )
    assert any("llamacpp-rpc-restricted-to-isolated-synthetic" in i for i in rpc_prod)

    rpc_isolated = verify_receipt_matches_target_profile(
        amd_gguf_receipt,
        target_profile_id="amd-ryzen-ai-max-395-128gb-llamacpp-hip",
        target_precision="gguf_q8_0",
        target_artifact_format="gguf",
        rpc_enabled=True,
        environment="isolated_synthetic",
        traffic_data_class="synthetic",
    )
    assert rpc_isolated == []


# ── 3. Vendor-aware training preflight (CUDA retained + AMD ROCm/HIP added) ──


def test_training_preflight_validates_amd_rocm_hip_and_blocks_cross_vendor():
    amd_pins = RunPins(
        torch_version="2.8.0+rocm6.3",
        cuda_version=None,
        accelerator_vendor="amd",
        hip_version="6.3.42131",
        dependencies={"peft": "0.17.1"},
    )
    amd_env = EnvironmentProbe(
        torch_version="2.8.0+rocm6.3",
        cuda_version=None,
        cuda_available=True,
        gpu_name="AMD Radeon 8060S",
        git_sha="a" * 40,
        container_digest=DIGEST_A,
        installed={"peft": "0.17.1"},
        hip_version="6.3.42131",
        rocm_version="6.3.2",
        accelerator_vendor="amd",
        hip_kernel_self_test_passed=True,
        usable_gpu_memory_mib=98304,
    )
    inputs = PreflightInputs(
        adapter_config={},
        adapter_config_digest=DIGEST_A,
        adapter_name="aivo-omniedu-amd-test",
        pins=amd_pins,
        environment=amd_env,
    )
    assert _check_runtime_stack(inputs, amd_env).status == "PASS"
    assert _check_gpu(amd_env, amd_pins).status == "PASS"

    # Failed HIP kernel self-test fails closed.
    broken_hip = EnvironmentProbe(
        torch_version="2.8.0+rocm6.3",
        cuda_version=None,
        cuda_available=True,
        gpu_name="AMD Radeon 8060S",
        git_sha="a" * 40,
        container_digest=DIGEST_A,
        installed={"peft": "0.17.1"},
        hip_version="6.3.42131",
        accelerator_vendor="amd",
        hip_kernel_self_test_passed=False,
    )
    gpu_res = _check_gpu(broken_hip, amd_pins)
    assert gpu_res.status == "FAIL"
    assert any("rocm-hip-kernel-self-test-failed" in r for r in gpu_res.reasons)

    # NVIDIA host cannot pass AMD target; AMD host cannot pass NVIDIA target.
    nv_env = EnvironmentProbe(
        torch_version="2.8.0+cu126",
        cuda_version="12.6",
        cuda_available=True,
        gpu_name="NVIDIA A100 80GB PCIe",
        git_sha="a" * 40,
        container_digest=DIGEST_A,
        installed={"peft": "0.17.1"},
    )
    assert _check_gpu(nv_env, amd_pins).status == "FAIL"
    assert _check_runtime_stack(inputs, nv_env).status == "FAIL"

    nv_pins = RunPins(
        torch_version="2.8.0+cu126",
        cuda_version="12.6",
        dependencies={"peft": "0.17.1"},
    )
    assert _check_gpu(amd_env, nv_pins).status == "FAIL"

    # RunPod NVIDIA pod qualification receipt cannot qualify an AMD host.
    wrong_pod_qual = PreflightInputs(
        adapter_config={},
        adapter_config_digest=DIGEST_A,
        adapter_name="aivo-omniedu-amd-test",
        pins=amd_pins,
        pod_qualification={
            "kind": "runpod-pod-qualification-summary",
            "decision": "PASS",
            "hostRole": "pod",
            "signature": None,
        },
    )
    pod_res = _check_pod_qualification(wrong_pod_qual)
    assert pod_res.status == "FAIL"
    assert any(AMD_HOST_QUALIFICATION_KIND not in r and "pod-qualification-kind" in r for r in pod_res.reasons)


# ── 4. RunPod Model-Stack 2026-11 manifests & trial plan ─────────────────────


def test_runpod_model_stack_manifests_pass_schema_and_fail_closed_when_unpinned():
    res = validate_runpod_model_stack(RUNPOD_MODEL_STACK_DIR, require_executable_pins=False)
    assert res["valid"] is True, res["issues"]
    assert res["podManifestCount"] == 6

    exec_res = validate_runpod_model_stack(RUNPOD_MODEL_STACK_DIR, require_executable_pins=True)
    assert exec_res["valid"] is False
    assert any("model-snapshot-digest-not-pinned" in i for i in exec_res["issues"])


# ── 5. 0-to-8 unit AMD AI GPU server rack readiness, failover & fleet RPS ────


def _sample_amd_hw(sku: str = "AMD-Ryzen-AI-Max-395-128GB") -> dict:
    return {
        "vendor": "amd",
        "sku": sku,
        "systemRamGb": 128,
        "usableGpuMemoryGb": 96,
        "unifiedMemory": True,
        "storageSummary": "4TB NVMe",
        "networkSummary": "10GbE private VLAN",
        "measuredPowerWatts": 165,
    }


def _sample_amd_receipt(backend: str = "vllm_rocm", vendor: str = "amd") -> dict:
    return {
        "vendor": vendor,
        "backend": backend,
        "hardwareProfileId": "amd-ryzen-ai-max-395-128gb-vllm-rocm",
        "rpcEnabled": False,
        "thermalAndRestartVerified": True,
        "pathAlignmentReplayPassed": True,
        "receiptDigest": DIGEST_A,
        "runtimeBuildDigest": DIGEST_B,
    }


def test_amd_rack_0_to_8_units_lifecycle_failover_and_1m_formula():
    plan = json.loads((AMD_RACK_DIR / "rack-provision-plan.v1.json").read_text(encoding="utf-8"))
    inv0 = json.loads((AMD_RACK_DIR / "inventory.v1.json").read_text(encoding="utf-8"))
    assert validate_rack_plan(plan) == []
    assert validate_rack_inventory(inv0) == []

    # 0 installed units: RunPod trial stage, $0 paid, 0 local RPS, no auto-purchase.
    cap0 = summarize_capacity(inv0, cold_overflow_rps_ignored=500.0)
    assert cap0["physicallyInstalledUnits"] == 0
    assert cap0["reservedEmptySlots"] == 8
    assert cap0["grossLocalServingRps"] == 0.0
    assert cap0["coldOverflowWarmRps"] == 0.0
    assert cap0["autoPurchaseTriggered"] is False

    # Add 1st unit -> physically_installed (unqualified): STILL 0 serving RPS!
    inv1 = add_unit(inv0, slot_id="slot-01", hardware=_sample_amd_hw(), paid_hardware_usd=2199.0)
    cap1_unq = summarize_capacity(inv1)
    assert cap1_unq["physicallyInstalledUnits"] == 1
    assert cap1_unq["qualifiedHealthyUnits"] == 0
    assert cap1_unq["grossLocalServingRps"] == 0.0
    assert cap1_unq["actualPaidHardwareSpendUsd"] == 2199.0

    # CUDA receipt is refused for qualifying an AMD slot.
    with pytest.raises(ValueError, match="cross-vendor-certification-refused"):
        qualify_unit(
            inv1,
            slot_id="slot-01",
            role="routine_tutor",
            qualification_receipt=_sample_amd_receipt(vendor="nvidia"),
            measured_successful_rps=12.0,
        )

    # Qualify 1st unit with real AMD receipt -> still 0 N-1 failover RPS ("one unit cannot cover itself").
    inv1_q = qualify_unit(
        inv1,
        slot_id="slot-01",
        role="routine_tutor",
        qualification_receipt=_sample_amd_receipt(),
        measured_successful_rps=12.0,
    )
    cap1_q = summarize_capacity(inv1_q)
    assert cap1_q["grossLocalServingRps"] == 12.0
    assert cap1_q["nMinusOneLocalServingRps"] == 0.0
    assert cap1_q["productionTwoFailureDomainEligible"] is False

    # Add & qualify 2nd unit for a DIFFERENT role (deeper_teaching) + dedicated training unit.
    # Because routine_tutor and deeper_teaching serve distinct models, neither covers the other's N-1!
    inv2 = add_unit(inv1_q, slot_id="slot-02", hardware=_sample_amd_hw(), paid_hardware_usd=2199.0)
    inv2_q = qualify_unit(
        inv2,
        slot_id="slot-02",
        role="deeper_teaching",
        qualification_receipt=_sample_amd_receipt(),
        measured_successful_rps=10.0,
    )
    inv3 = add_unit(inv2_q, slot_id="slot-03", hardware=_sample_amd_hw(), paid_hardware_usd=2199.0)
    inv3_q = qualify_unit(
        inv3,
        slot_id="slot-03",
        role="dedicated_training",
        qualification_receipt=_sample_amd_receipt(),
        measured_successful_rps=None,
    )
    cap3_local_only = summarize_capacity(inv3_q, headroom_fraction=0.25)
    assert cap3_local_only["grossLocalServingRps"] == 22.0
    assert cap3_local_only["nMinusOneLocalServingRps"] == 0.0
    assert cap3_local_only["perRoleCapacity"]["routine_tutor"]["nMinusOneLocalServingRps"] == 0.0
    assert cap3_local_only["perRoleCapacity"]["deeper_teaching"]["nMinusOneLocalServingRps"] == 0.0
    assert cap3_local_only["sustainableRpsAfterFailoverAndHeadroom"] == 0.0
    assert cap3_local_only["failureDomainsAvailable"] == 1
    assert cap3_local_only["productionTwoFailureDomainEligible"] is False
    assert cap3_local_only["rollbackCapacityPreserved"] is False
    assert cap3_local_only["separateTrainingAndEvaluationWindows"]["dedicatedTrainingUnits"] == 1
    assert cap3_local_only["separateTrainingAndEvaluationWindows"]["evaluationUnits"] == 0
    assert cap3_local_only["separateTrainingAndEvaluationWindows"]["separateBudgetedWindowRequired"] is True

    # Adding a 2nd routine_tutor unit yields N-1 local RPS ONLY for routine_tutor (min of its units),
    # while deeper_teaching remains at 0.0 N-1 until it has its own second unit.
    inv4 = add_unit(inv3_q, slot_id="slot-04", hardware=_sample_amd_hw(), paid_hardware_usd=2199.0)
    inv4_q = qualify_unit(
        inv4,
        slot_id="slot-04",
        role="routine_tutor",
        qualification_receipt=_sample_amd_receipt(),
        measured_successful_rps=11.0,
    )
    cap4_local = summarize_capacity(inv4_q, headroom_fraction=0.25)
    assert cap4_local["perRoleCapacity"]["routine_tutor"]["nMinusOneLocalServingRps"] == 11.0
    assert cap4_local["perRoleCapacity"]["deeper_teaching"]["nMinusOneLocalServingRps"] == 0.0
    assert cap4_local["nMinusOneLocalServingRps"] == 11.0
    assert cap4_local["sustainableRpsAfterFailoverAndHeadroom"] == 8.25

    # Aggregate-only cloud RPS across 2 local roles is NOT sufficient for two-domain eligibility;
    # and failover NEVER sums local + cloud (loss of either failure domain = min(local, cloud)).
    cap3_aggregate_cloud = summarize_capacity(
        inv3_q,
        headroom_fraction=0.25,
        cloud_warm_replica_policy_permitted=True,
        cloud_warm_replica_proven_rps=10.0,
    )
    assert cap3_aggregate_cloud["failureDomainsAvailable"] == 2
    assert cap3_aggregate_cloud["productionTwoFailureDomainEligible"] is False
    assert "cloud-warm-rps-must-be-proven-per-model-role" in cap3_aggregate_cloud["capacityReviewTriggers"]
    assert cap3_aggregate_cloud["lossOfLocalRackDomainRps"] == 10.0
    assert cap3_aggregate_cloud["lossOfCloudDomainRps"] == 22.0
    assert cap3_aggregate_cloud["worstFailureDomainLossRps"] == 10.0
    assert cap3_aggregate_cloud["sustainableRpsAfterFailoverAndHeadroom"] == 7.5

    # Per-role proven warm cloud replicas + warm_recovery unit satisfy two-domain & rollback preservation.
    inv5 = add_unit(inv3_q, slot_id="slot-05", hardware=_sample_amd_hw(), paid_hardware_usd=2199.0)
    inv5_q = qualify_unit(
        inv5,
        slot_id="slot-05",
        role="warm_recovery",
        qualification_receipt=_sample_amd_receipt(),
        measured_successful_rps=None,
    )
    cap5_two_fd = summarize_capacity(
        inv5_q,
        headroom_fraction=0.25,
        cloud_warm_replica_policy_permitted=True,
        cloud_warm_replica_proven_rps_by_role={
            "routine_tutor": 10.0,
            "deeper_teaching": 8.0,
        },
    )
    assert cap5_two_fd["failureDomainsAvailable"] == 2
    assert cap5_two_fd["productionTwoFailureDomainEligible"] is True
    assert cap5_two_fd["rollbackCapacityPreserved"] is True
    # routine_tutor survives min(12, 10)=10; deeper_teaching survives min(10, 8)=8 -> total 18 * 0.75 = 13.5
    assert cap5_two_fd["perRoleCapacity"]["routine_tutor"]["worstFailureDomainLossRps"] == 10.0
    assert cap5_two_fd["perRoleCapacity"]["deeper_teaching"]["worstFailureDomainLossRps"] == 8.0
    assert cap5_two_fd["sustainableRpsAfterFailoverAndHeadroom"] == 13.5

    # Single-unit removal cleanly restores slot-02 to reserved without disturbing slot-01 or slot-03.
    inv_after_rm = remove_unit(inv3_q, slot_id="slot-02")
    assert summarize_capacity(inv_after_rm)["physicallyInstalledUnits"] == 2
    assert summarize_capacity(inv_after_rm)["actualPaidHardwareSpendUsd"] == 4398.0

    # 1M registered learner exact formula verification.
    fleet = compute_fleet_rps(
        registered_learners=1_000_000,
        simultaneous_active_fraction=0.05,
        turns_per_active_learner_per_min=1.0,
        routed_share=0.70,
        escalation_rate=0.15,
    )
    assert fleet["simultaneousActiveLearners"] == 50000.0
    assert fleet["baseModelRps"] == pytest.approx(583.333333, rel=1e-6)
    assert fleet["totalModelRps"] == pytest.approx(670.833333, rel=1e-6)
