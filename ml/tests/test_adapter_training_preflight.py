"""CC-30 — preflight refuses real execution unless EVERY prerequisite holds.

An all-green SYNTHETIC fixture proves the PASS path exists; then each
prerequisite is removed or tampered one at a time and the report must name
the precise reason. Finally the REAL environment (the committed CC-02
bundle, no key, no GPU, no approved base, no released dataset) is run
through preflight and through ``run_qlora`` — refused, with the reasons on
the receipt.
"""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

import pytest

from aivo_ml.acquisition.approvals import (
    APPROVAL_STATES,
    REQUIRED_REVIEW_KIND,
    ApprovalRecord,
    apply_approval_governed,
)
from aivo_ml.acquisition.receipts import sign_document
from aivo_ml.receipts import SigningKeyring
from aivo_ml.training.campaign_request import ImmutableCampaignRequest, build_campaign_request
from aivo_ml.training.config import APPROVED_BASE_MODELS
from aivo_ml.training.preflight import (
    PIN_FIELDS,
    PIN_RESOLUTION,
    EnvironmentProbe,
    PreflightInputs,
    PreflightReport,
    RunPins,
    digest_of,
    find_per_entity_dimensions,
    parse_requirement_pins,
    run_preflight,
)
from aivo_ml.training.qlora import GovernedRunInputs, QLoRAConfig, run_qlora
from aivo_ml.training.recipe import TrainingRecipe, build_compatibility_receipt

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
CC02 = (
    REPO_ROOT / "docs" / "aivo-model-program" / "evidence" / "cc-02" / "qualification-summary.json"
)
KEYRING = SigningKeyring(keys={1: "preflight-test-key"}, active_version=1)
WEIGHTS = "sha256:" + "1" * 64
TOKENIZER = "sha256:" + "2" * 64
DATASET_MANIFEST = "sha256:" + "3" * 64
CODE_SHA = "a" * 40
CONTAINER = "sha256:" + "4" * 64
MODEL_REF = "hf:Acme/Tiny"
REVISION = "c" * 40


def _signed(payload: dict, signer: str) -> dict:
    return {**payload, "signature": sign_document(payload, signer, KEYRING)}


def _registry_record() -> dict:
    record = json.loads((ML_ROOT / "acquisition-candidates" / "qwen3.5-9b-base.json").read_text())
    record.update({"candidateSlug": "tiny", "modelRef": MODEL_REF, "revision": REVISION})
    record.pop("upstreamRecheck", None)
    return record


def _snapshot(up_to: str = "approved_for_adaptation") -> dict:
    base = {
        "snapshotId": "snap-tiny-0001",
        "candidateId": "tiny",
        "modelRef": MODEL_REF,
        "immutableRevision": REVISION,
        "weightsDigest": WEIGHTS,
        "tokenizerDigest": TOKENIZER,
        "fileManifest": [],
        "capturedBy": "ml/src/aivo_ml/acquisition/service.py",
        "approvalState": APPROVAL_STATES[0],
        "approvals": [],
    }
    unsigned = {k: v for k, v in base.items() if k != "approvals"}
    doc = {**base, "signature": sign_document(unsigned, base["capturedBy"], KEYRING)}
    reviewers = iter(["alice", "bob", "carol", "dave"])
    for state in APPROVAL_STATES[1:]:
        record = ApprovalRecord(
            snapshot_id=doc["snapshotId"],
            weights_digest=doc["weightsDigest"],
            from_state=doc["approvalState"],
            to_state=state,
            review_kind=REQUIRED_REVIEW_KIND[state],
            reviewer=next(reviewers),
            decided_at="2026-09-02T00:00:00Z",
            rationale="synthetic decision",
        )
        record.sign(KEYRING)
        doc = apply_approval_governed(doc, record, KEYRING)
        if state == up_to:
            break
    return doc


def _dataset_receipt() -> dict:
    return _signed(
        {
            "datasetName": "fx-aivo-educore-sft",
            "datasetVersion": "1.0.0",
            "releasedAt": "2026-09-02T04:26:35Z",
            "outcome": "released",
            "issues": [],
            "artifactDigests": {},
            "datasetManifestDigest": DATASET_MANIFEST,
        },
        "aivo_ml.corpus.release_gates",
    )


def _release(dataset_receipt: dict, family: str = "aivo_educore_sft") -> tuple[dict, dict]:
    manifest = {
        "family": family,
        "manifestKind": "aivo.release.aivo-educore-sft/1",
        "datasetName": "fx-aivo-educore-sft",
        "datasetVersion": "1.0.0",
        "datasetManifestDigest": DATASET_MANIFEST,
        "releaseId": f"{family}/fx-aivo-educore-sft/1.0.0",
        "splits": {"groupFields": ["sourceDocumentId", "templateFamily", "skillFamily"]},
    }
    receipt = _signed(
        {
            "receiptKind": "aivo.release-receipt/1",
            "family": family,
            "outcome": "released",
            "releaseId": manifest["releaseId"],
            "releaseManifestDigest": digest_of(manifest),
            "datasetReceiptDigest": digest_of(
                {k: v for k, v in dataset_receipt.items() if k != "signature"}
            ),
            "releasedAt": "2026-09-02T04:26:35Z",
            "clockSource": "wall-clock",
        },
        "aivo_ml.corpus.release_families",
    )
    return receipt, manifest


def _pod_qualification(decision: str = "PASS", host_role: str = "pod") -> dict:
    return _signed(
        {
            "kind": "runpod-pod-qualification-summary",
            "decision": decision,
            "hostRole": host_role,
            "startedAt": "2026-09-02T00:00:00Z",
            "finishedAt": "2026-09-02T01:00:00Z",
            "gates": [],
        },
        "infra.runpod.qualification",
    )


def _config(dataset_receipt: dict) -> QLoRAConfig:
    return QLoRAConfig(
        adapter_name="aivo-ali-pedagogy-v0.1",
        architecture_family="qwen3_5",
        base_snapshot_dir="/models/tiny",
        base_weights_digest=WEIGHTS,
        base_approval_state="approved_for_adaptation",
        dataset_manifest_digest=DATASET_MANIFEST,
        dataset_receipt=dataset_receipt,
    )


def _deps() -> dict[str, str]:
    return parse_requirement_pins((ML_ROOT / "requirements-adaptation.txt").read_text())


def _pins(config: QLoRAConfig, **overrides) -> RunPins:
    from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1

    raw = {
        "baseSnapshotDigest": WEIGHTS,
        "baseModelRef": MODEL_REF,
        "datasetReleaseId": "aivo_educore_sft/fx-aivo-educore-sft/1.0.0",
        "datasetManifestDigest": DATASET_MANIFEST,
        "tokenizerDigest": TOKENIZER,
        "codeSha": CODE_SHA,
        "containerDigest": CONTAINER,
        "cudaVersion": "12.6",
        "torchVersion": "2.7.1+cu126",
        "dependencies": _deps(),
        "seed": config.seed,
        "hyperparametersDigest": config.digest(),
        "promptVersion": "aivo-ali-pedagogy-prompt/1",
        "schemaVersion": "aivo-ali-tutor-decision/1",
        "releaseAuthorityPrincipal": "dave",
        "evalSuiteVersion": EDU_EVAL_SUITE_V1.version,
        "evalSuiteDigest": EDU_EVAL_SUITE_V1.digest(),
    }
    raw.update(overrides)
    return RunPins.from_dict(raw)


def _environment(pins: RunPins, **overrides) -> EnvironmentProbe:
    raw = dict(  # noqa: C408
        torch_version=pins.torch_version,
        cuda_version=pins.cuda_version,
        cuda_available=True,
        gpu_name="NVIDIA A100 80GB PCIe",
        git_sha=pins.code_sha or "unknown",
        container_digest=pins.container_digest or "not-recorded:bare-host-run",
        installed=dict(pins.dependencies or {}),
    )
    raw.update(overrides)
    return EnvironmentProbe(**raw)


def _authority(
    config: QLoRAConfig,
    approver: str = "dave",
    request: ImmutableCampaignRequest | None = None,
    **overrides,
) -> dict:
    payload = {
        "kind": "adapter-release-authority/1",
        "adapterName": config.adapter_name,
        "configDigest": config.digest(),
        # C06: the authority covers the full effective scope through the
        # immutable campaign request's digest (None = an unbound, legacy
        # document, which preflight refuses)
        "campaignRequestDigest": request.digest() if request is not None else None,
        "approver": approver,
        "decidedAt": "2026-09-02T02:00:00Z",
        "rationale": "synthetic release authority",
    }
    payload.update(overrides)
    return _signed(payload, approver)


# ── C05/C06 scope fixtures (synthetic) ────────────────────────────────

MATERIALIZATION_DIGEST = "sha256:" + "5" * 64
GPU_PROBE = {
    "kind": "runpod-environment-probe",
    "gpu": {
        "status": "measured",
        "count": 1,
        "devices": [
            {"name": "NVIDIA A100 80GB PCIe", "memoryTotalMiB": 81920.0, "driverVersion": "0"}
        ],
    },
}


def _materialization(release_receipt: dict, release_id: str) -> dict:
    """A synthetic sealed-materialization descriptor naming THIS release
    (the materializer itself is proven in test_training_materialize.py)."""
    return {
        "kind": "aivo.materialized-inputs/1",
        "releaseId": release_id,
        "family": "aivo_educore_sft",
        "releaseManifestDigest": release_receipt["releaseManifestDigest"],
        "datasetManifestDigest": DATASET_MANIFEST,
        "materializationSource": "artifact-store",
        "liveSeeding": "verified-from-store",
        "rowCounts": {"train": 4, "validation": 2},
        "transformId": "sft-record-to-adapter-example/1",
        "contentDigest": MATERIALIZATION_DIGEST,
    }


def _recipe(**overrides) -> TrainingRecipe:
    raw = {
        "kind": "aivo.training-recipe/1",
        "recipeId": "qwen3_5/bf16/a100-80gb",
        "version": "1.0.0",
        "architectureFamily": "qwen3_5",
        "baseWeightsPrecision": "bf16",
        "hardwareProfile": "a100-80gb",
        "runtimePinsRef": "ml/requirements-adaptation.txt",
        "quantization": "nf4",
        "computeDtype": "bfloat16",
        "gradientCheckpointing": True,
        "gradientCheckpointingUseReentrant": False,
        "prepareForKbit": True,
        "enableInputRequireGrads": True,
        "attentionBackend": "sdpa",
        "deviceMap": "cuda:0",
        "useCache": False,
        "freezeVisionTower": True,
        "freezeMultimodalProjector": True,
        "compatibility": {
            "status": "verified",
            "receiptRef": "ml/approvals/adaptation-compatibility/synthetic.json",
        },
    }
    raw.update(overrides)
    return TrainingRecipe.from_dict(raw)


def _compatibility_receipt(recipe: TrainingRecipe, weights_digest: str = WEIGHTS) -> dict:
    """A SYNTHETIC probe receipt signed under the test keyring; the real
    one is produced only by probe_adaptation_compatibility.py on a GPU."""
    return build_compatibility_receipt(
        recipe,
        weights_digest=weights_digest,
        tokenizer_digest=TOKENIZER,
        host_role="gpu",
        outcome="compatible",
        measurements={
            "forwardBackwardOk": True,
            "checkpointReloadOk": True,
            "frozenBaseUnchanged": True,
            "peakVramBytes": 1,
        },
        environment={"fixture": "synthetic"},
        gpu={"name": "NVIDIA A100 80GB PCIe"},
        signer="ml/scripts/probe_adaptation_compatibility.py",
        keyring=KEYRING,
    )


def _campaign_request(
    config: QLoRAConfig,
    plan: dict,
    release_receipt: dict,
    materialization: dict,
    recipe: TrainingRecipe,
) -> ImmutableCampaignRequest:
    return build_campaign_request(
        plan=plan,
        config_digest=config.digest(),
        base_weights_digest=WEIGHTS,
        base_tokenizer_digest=TOKENIZER,
        base_snapshot_id="snap-tiny-0001",
        dataset_release_id=release_receipt["releaseId"],
        dataset_manifest_digest=DATASET_MANIFEST,
        release_manifest_digest=release_receipt["releaseManifestDigest"],
        materialization_digest=materialization["contentDigest"],
        container_digest=CONTAINER,
        recipe_id=recipe.recipe_id,
        recipe_version=recipe.version,
        pod_qualification=_pod_qualification(),
        environment_probe=GPU_PROBE,
        source_sha=CODE_SHA,
    )


@pytest.fixture
def green(monkeypatch):
    """Every prerequisite present and consistent — on SYNTHETIC fixtures."""
    monkeypatch.setitem(APPROVED_BASE_MODELS, MODEL_REF, "apache-2.0")
    dataset_receipt = _dataset_receipt()
    config = _config(dataset_receipt)
    release_receipt, manifest = _release(dataset_receipt)
    pins = _pins(config)
    plan = _bounded_plan(config).to_dict()
    materialization = _materialization(release_receipt, release_receipt["releaseId"])
    recipe = _recipe()
    request = _campaign_request(config, plan, release_receipt, materialization, recipe)
    inputs = PreflightInputs(
        pins=pins,
        adapter_config=config.to_dict(),
        adapter_config_digest=config.digest(),
        adapter_name=config.adapter_name,
        pod_qualification=_pod_qualification(),
        release_receipt=release_receipt,
        release_manifest=manifest,
        dataset_receipt=dataset_receipt,
        snapshot_document=_snapshot(),
        registry_record=_registry_record(),
        release_authority=_authority(config, request=request),
        keyring=KEYRING,
        environment=_environment(pins),
        requirements_file=ML_ROOT / "requirements-adaptation.txt",
        experiment_plan=plan,
        campaign_request=request.to_dict(),
        materialization=materialization,
        recipe=recipe.to_dict(),
        compatibility_receipt=_compatibility_receipt(recipe),
    )
    return config, inputs


def _statuses(report: PreflightReport) -> dict[str, str]:
    return {c.check: c.status for c in report.checks}


def _reasons(report: PreflightReport, check: str) -> list[str]:
    return [r for c in report.checks if c.check == check for r in c.reasons]


def test_all_green_synthetic_inputs_may_execute(green):
    _config, inputs = green
    report = run_preflight(inputs)
    assert report.status == "PASS" and report.may_execute, report.reasons()
    doc = report.to_dict()
    assert doc["kind"] == "adapter-preflight-report/1" and doc["digest"].startswith("sha256:")
    assert set(doc["pins"]) == set(PIN_FIELDS)
    assert {check["check"] for check in doc["checks"]} == {
        "adapter-policy",
        "pins",
        "pod-qualification",
        "eval-generation",
        "dataset-release",
        "base-snapshot",
        "code-and-container",
        "runtime-stack",
        "gpu",
        "hyperparameters",
        "release-authority",
        "materialized-inputs",
        "recipe",
    }


def test_every_pin_field_is_declared_with_a_resolver():
    assert set(PIN_RESOLUTION.values()) == {"process", "environment"}
    empty = RunPins()
    assert set(empty.unresolved()) == set(PIN_FIELDS)
    assert RunPins.from_dict({"codeSha": "zz", "seed": -1, "dependencies": {}}).shape_issues() == [
        "pin-malformed:codeSha",
        "pin-malformed:seed",
        "pin-malformed:dependencies",
    ]


def test_pod_qualification_missing_blocked_and_not_a_pod_are_each_refused(green):
    _c, inputs = green
    inputs.pod_qualification = None
    report = run_preflight(inputs)
    assert not report.may_execute and _statuses(report)["pod-qualification"] == "HOLD"
    assert any(
        "pod-qualification-bundle-missing" in r for r in _reasons(report, "pod-qualification")
    )

    # What a no-key local rehearsal of the driver writes: decision
    # BLOCKED_REAL_ENV, host-role local-rehearsal, unsigned. Built here rather
    # than read from docs/.../cc-02: the Pod driver rewrites that summary
    # in-tree (hostRole pod, signed with the rotated key) the moment it runs,
    # and the committed copy changes the day real Pod evidence is committed.
    rehearsal = dict(_pod_qualification(decision="BLOCKED_REAL_ENV", host_role="local-rehearsal"))
    rehearsal["signature"] = None
    inputs.pod_qualification = rehearsal
    report = run_preflight(inputs)
    assert _statuses(report)["pod-qualification"] == "BLOCKED_REAL_ENV"
    reasons = _reasons(report, "pod-qualification")
    assert "pod-qualification-decision:BLOCKED_REAL_ENV" in reasons
    assert "pod-qualification-host-role:'local-rehearsal': only a real Pod counts" in reasons
    assert "pod-qualification-unsigned" in reasons

    inputs.pod_qualification = _pod_qualification(host_role="local-rehearsal")
    assert "pod-qualification-host-role:'local-rehearsal': only a real Pod counts" in _reasons(
        run_preflight(inputs), "pod-qualification"
    )
    forged = dict(_pod_qualification(decision="FAIL"))
    forged["decision"] = "PASS"  # edited after signing
    inputs.pod_qualification = forged
    report = run_preflight(inputs)
    assert _statuses(report)["pod-qualification"] == "FAIL"
    assert "pod-qualification-signature:payload-digest-mismatch" in _reasons(
        report, "pod-qualification"
    )


def test_eval_generation_pin_must_resolve_to_the_frozen_suite(green):
    config, inputs = green
    inputs.pins = _pins(config, evalSuiteDigest="sha256:" + "9" * 64)
    report = run_preflight(inputs)
    assert _statuses(report)["eval-generation"] == "FAIL"
    assert any(r.startswith("eval-suite-digest-drift") for r in _reasons(report, "eval-generation"))
    inputs.pins = _pins(config, evalSuiteVersion=None, evalSuiteDigest=None)
    report = run_preflight(inputs)
    assert _statuses(report)["eval-generation"] == "HOLD"
    assert "eval-suite-pin-missing" in _reasons(report, "eval-generation")


def test_dataset_release_refusals_name_the_exact_defect(green):
    _config, inputs = green
    inputs.release_receipt = None
    report = run_preflight(inputs)
    assert _statuses(report)["dataset-release"] == "HOLD"
    assert any("release-receipt-missing" in r for r in _reasons(report, "dataset-release"))

    # a reference-graph release is NOT training data
    ref_receipt, ref_manifest = _release(
        inputs.dataset_receipt, family="aivo_curriculum_reference_graph"
    )
    inputs.release_receipt, inputs.release_manifest = ref_receipt, ref_manifest
    report = run_preflight(inputs)
    assert _statuses(report)["dataset-release"] == "FAIL"
    reasons = _reasons(report, "dataset-release")
    assert any(
        r.startswith("release-family-not-sft:'aivo_curriculum_reference_graph'") for r in reasons
    )
    assert any(r.startswith("release-id-not-pinned") for r in reasons)

    good_receipt, good_manifest = _release(inputs.dataset_receipt)
    tampered_manifest = {**good_manifest, "datasetManifestDigest": "sha256:" + "8" * 64}
    inputs.release_receipt, inputs.release_manifest = good_receipt, tampered_manifest
    reasons = _reasons(run_preflight(inputs), "dataset-release")
    assert "release-manifest-digest-mismatch: the manifest is not the one signed" in reasons
    assert "dataset-manifest-digest-not-pinned" in reasons

    unsigned = {**good_receipt, "signature": None}
    inputs.release_receipt, inputs.release_manifest = unsigned, good_manifest
    assert "release-receipt-unsigned" in _reasons(run_preflight(inputs), "dataset-release")

    not_released = {**good_receipt, "outcome": "refused"}
    inputs.release_receipt = not_released
    reasons = _reasons(run_preflight(inputs), "dataset-release")
    assert "release-outcome:'refused'" in reasons
    assert "release-receipt-signature:payload-digest-mismatch" in reasons

    inputs.release_receipt = good_receipt
    other_dataset = _dataset_receipt()
    other_dataset["datasetManifestDigest"] = "sha256:" + "7" * 64
    inputs.dataset_receipt = other_dataset
    reasons = _reasons(run_preflight(inputs), "dataset-release")
    assert "dataset-receipt-signature:payload-digest-mismatch" in reasons
    assert "dataset-receipt-manifest-digest-not-pinned" in reasons
    assert "dataset-receipt-not-the-one-the-release-bound" in reasons


def test_base_snapshot_refusals(green, monkeypatch):
    config, inputs = green
    inputs.snapshot_document = _snapshot(up_to="license_reviewed")
    report = run_preflight(inputs)
    assert _statuses(report)["base-snapshot"] == "HOLD"
    assert "admission:approval-insufficient:license_reviewed<approved_for_adaptation" in _reasons(
        report, "base-snapshot"
    )

    forged = dict(_snapshot(up_to="license_reviewed"))
    forged["approvalState"] = "approved_for_adaptation"
    inputs.snapshot_document = forged
    report = run_preflight(inputs)
    assert _statuses(report)["base-snapshot"] == "HOLD"
    assert any(
        "declared-state-not-supported-by-chain" in r for r in _reasons(report, "base-snapshot")
    )

    inputs.snapshot_document = _snapshot()
    monkeypatch.delitem(APPROVED_BASE_MODELS, MODEL_REF)
    report = run_preflight(inputs)
    assert _statuses(report)["base-snapshot"] == "HOLD"
    assert any(
        r.startswith("base-model-not-in-approved-registry:'hf:Acme/Tiny'")
        for r in _reasons(report, "base-snapshot")
    )
    monkeypatch.setitem(APPROVED_BASE_MODELS, MODEL_REF, "apache-2.0")

    inputs.pins = _pins(
        config, baseSnapshotDigest="sha256:" + "5" * 64, tokenizerDigest="sha256:" + "6" * 64
    )
    report = run_preflight(inputs)
    assert _statuses(report)["base-snapshot"] == "FAIL"
    assert {"base-weights-digest-not-pinned", "tokenizer-digest-not-pinned"} <= set(
        _reasons(report, "base-snapshot")
    )

    inputs.pins = _pins(config)
    inputs.snapshot_document = None
    inputs.registry_record = None
    report = run_preflight(inputs)
    assert _statuses(report)["base-snapshot"] == "HOLD"
    assert any("snapshot-document-missing" in r for r in _reasons(report, "base-snapshot"))

    inputs.snapshot_document = _snapshot()
    inputs.registry_record = {**_registry_record(), "approvalState": "rejected"}
    report = run_preflight(inputs)
    assert _statuses(report)["base-snapshot"] == "FAIL"
    assert any("candidate-rejected-in-registry" in r for r in _reasons(report, "base-snapshot"))


def test_code_container_and_runtime_pins_must_agree_with_the_host(green):
    config, inputs = green
    pins = inputs.pins
    inputs.environment = _environment(pins, git_sha="b" * 40)
    report = run_preflight(inputs)
    assert _statuses(report)["code-and-container"] == "FAIL"
    assert any(r.startswith("code-sha-drift") for r in _reasons(report, "code-and-container"))

    inputs.environment = _environment(pins, container_digest="not-recorded:bare-host-run")
    report = run_preflight(inputs)
    assert _statuses(report)["code-and-container"] == "BLOCKED_REAL_ENV"
    assert any("container-digest-not-recorded" in r for r in _reasons(report, "code-and-container"))

    inputs.environment = _environment(pins, torch_version="2.14.0+cpu", cuda_version=None)
    report = run_preflight(inputs)
    assert _statuses(report)["runtime-stack"] == "FAIL"
    reasons = _reasons(report, "runtime-stack")
    assert any(r.startswith("torch-version-drift:2.14.0+cpu") for r in reasons)
    assert any("cuda-unavailable-on-host" in r for r in reasons)

    installed = dict(pins.dependencies or {})
    installed["peft"] = "0.0.1"
    installed["transformers"] = None
    inputs.environment = _environment(pins, installed=installed)
    reasons = _reasons(run_preflight(inputs), "runtime-stack")
    assert "dependency-version-drift:peft:0.0.1!=" + (pins.dependencies or {})["peft"] in reasons
    assert any(r.startswith("dependency-not-installed:transformers==") for r in reasons)

    inputs.environment = _environment(pins)
    inputs.pins = _pins(
        config, dependencies={**(pins.dependencies or {}), "peft": "9.9.9", "notapin": "1"}
    )
    inputs.environment = _environment(inputs.pins)
    reasons = _reasons(run_preflight(inputs), "runtime-stack")
    assert any(
        r.startswith("dependency-pin-disagrees-with-requirements:peft:9.9.9") for r in reasons
    )
    assert "dependency-pin-not-in-requirements:notapin" in reasons

    inputs.pins = pins
    inputs.environment = _environment(pins, cuda_available=False, gpu_name=None)
    report = run_preflight(inputs)
    assert _statuses(report)["gpu"] == "BLOCKED_REAL_ENV"


def test_unresolved_pins_are_hold_or_blocked_by_who_resolves_them(green):
    config, inputs = green
    inputs.pins = _pins(
        config, codeSha=None, containerDigest=None, cudaVersion=None, torchVersion=None
    )
    report = run_preflight(inputs)
    assert _statuses(report)["pins"] == "BLOCKED_REAL_ENV"
    assert set(_reasons(report, "pins")) == {
        "pin-unresolved:codeSha:environment",
        "pin-unresolved:containerDigest:environment",
        "pin-unresolved:cudaVersion:environment",
        "pin-unresolved:torchVersion:environment",
    }
    inputs.pins = _pins(config, baseSnapshotDigest=None, codeSha=None)
    report = run_preflight(inputs)
    assert _statuses(report)["pins"] == "HOLD"
    assert "pin-unresolved:baseSnapshotDigest:process" in _reasons(report, "pins")


def test_hyperparameters_seed_and_release_authority_are_bound_to_this_config(green):
    config, inputs = green
    inputs.pins = _pins(config, hyperparametersDigest="sha256:" + "0" * 64, seed=1)
    report = run_preflight(inputs)
    assert _statuses(report)["hyperparameters"] == "FAIL"
    reasons = _reasons(report, "hyperparameters")
    assert any(r.startswith("hyperparameters-digest-drift") for r in reasons)
    assert f"seed-drift:{config.seed}!=1" in reasons
    inputs.pins = _pins(config)

    inputs.release_authority = None
    report = run_preflight(inputs)
    assert _statuses(report)["release-authority"] == "HOLD"

    inputs.release_authority = _authority(config, approver="cli:train_qlora")
    reasons = _reasons(run_preflight(inputs), "release-authority")
    assert "release-authority-approver-is-a-tool:cli:train_qlora" in reasons
    assert "release-authority-principal-not-pinned:cli:train_qlora!=dave" in reasons

    inputs.release_authority = _authority(config, configDigest="sha256:" + "0" * 64)
    assert (
        "release-authority-config-digest-mismatch: authority was given for another config"
        in _reasons(run_preflight(inputs), "release-authority")
    )
    edited = dict(_authority(config))
    edited["adapterName"] = "aivo-ali-stem-v0.1"
    inputs.release_authority = edited
    reasons = _reasons(run_preflight(inputs), "release-authority")
    assert "release-authority-adapter-mismatch" in reasons
    assert "release-authority-signature:payload-digest-mismatch" in reasons


def test_without_a_keyring_nothing_signed_can_be_trusted(green):
    _c, inputs = green
    inputs.keyring = None
    report = run_preflight(inputs)
    assert not report.may_execute and report.status == "BLOCKED_REAL_ENV"
    statuses = _statuses(report)
    assert statuses["pod-qualification"] == "BLOCKED_REAL_ENV"
    assert statuses["dataset-release"] == "BLOCKED_REAL_ENV"
    assert statuses["release-authority"] == "BLOCKED_REAL_ENV"
    assert statuses["base-snapshot"] == "BLOCKED_REAL_ENV"
    assert any("ladder-signatures-unverifiable" in r for r in _reasons(report, "base-snapshot"))


def test_per_entity_dimensions_anywhere_in_the_config_are_refused(green):
    config, inputs = green
    inputs.adapter_config = {**config.to_dict(), "datasetName": "aivo-ali-sft-tenant-acme"}
    report = run_preflight(inputs)
    assert _statuses(report)["adapter-policy"] == "FAIL"
    assert "per-entity-dimension:$.datasetName:tenant" in _reasons(report, "adapter-policy")
    inputs.adapter_config = {**config.to_dict(), "binding": {"learnerId": "L-1"}}
    assert "per-entity-dimension:$.binding.learnerId:learner" in _reasons(
        run_preflight(inputs), "adapter-policy"
    )
    inputs.adapter_config = config.to_dict()
    inputs.adapter_name = "aivo-ali-student-7-v0.1"
    assert any(
        "per-entity-adapter-refused" in r for r in _reasons(run_preflight(inputs), "adapter-policy")
    )
    # the plan the loop will run is scanned too (run id, campaign id, ...)
    inputs.adapter_name = config.adapter_name
    inputs.experiment_plan = {**_bounded_plan(config).to_dict(), "runId": "school-42-run"}
    assert "per-entity-dimension:$.plan.runId:school" in _reasons(
        run_preflight(inputs), "adapter-policy"
    )


def _bounded_plan(config: QLoRAConfig, **overrides):
    """The committed bounded experiment, agreeing with ``config`` on every
    bound hyperparameter."""
    from dataclasses import replace

    from aivo_ml.training.adapter_run import ExperimentPlan

    run_config = json.loads(
        (ML_ROOT / "configs" / "adapter-runs" / "aivo-ali-pedagogy-tutor-v0.1.run.json").read_text()
    )
    plan = ExperimentPlan.from_dict(
        {
            **run_config["boundedExperiment"],
            "adapterName": config.adapter_name,
            "campaignId": run_config["campaignId"],
        }
    )
    values = dict(  # noqa: C408
        seed=config.seed,
        learning_rate=config.learning_rate,
        batch_size=config.batch_size,
        grad_accum_steps=config.gradient_accumulation,
        sequence_length=config.sequence_length,
        lora_r=config.lora_r,
        lora_alpha=config.lora_alpha,
        lora_dropout=config.lora_dropout,
    )
    values.update(overrides)
    return replace(plan, **values)


def test_output_dir_is_a_host_location_not_a_training_dimension(green):
    """Reviewer P2: ``/home/user/...`` on a Pod is not a per-entity
    dimension, and the release authority must not be bound to where the
    run happens to write."""
    from dataclasses import replace

    config, inputs = green
    for output_dir in ("/home/user/adapters", "/users/parent/out", "/workspace/family/x"):
        inputs.adapter_config = replace(config, output_dir=output_dir).to_dict()
        assert _statuses(run_preflight(inputs))["adapter-policy"] == "PASS", output_dir
    # the digest the hyperparameters pin and the authority are bound to is path-free
    digests = {replace(config, output_dir=d).digest() for d in ("a", "/home/user/b", "c/d")}
    assert digests == {config.digest()}
    assert "outputDir" in config.to_dict() and "outputDir" not in config.pinned_dict()
    assert set(config.pinned_dict()) == set(config.to_dict()) - {"outputDir"}
    # ... while a real hyperparameter still moves it
    assert replace(config, gradient_accumulation=4).digest() != config.digest()
    # the hyperparameters check and the authority still PASS from another output dir
    inputs.adapter_config = replace(config, output_dir="/somewhere/else").to_dict()
    statuses = _statuses(run_preflight(inputs))
    assert statuses["hyperparameters"] == "PASS" and statuses["release-authority"] == "PASS"
    # but a non-path field is still scanned; ``outputDir`` is the ONLY exemption
    from aivo_ml.training.qlora import CONFIG_NON_PINNED_KEYS

    assert frozenset({"outputDir"}) == CONFIG_NON_PINNED_KEYS


def test_a_plan_that_disagrees_with_the_pinned_config_is_refused(green):
    """Reviewer P1: ``gradientAccumulation`` (and every other hyperparameter
    both declare) must be the same in the plan the loop runs and in the
    config the receipt / hyperparameters pin / release authority bind."""
    from aivo_ml.training.adapter_run import HeldOutGroups
    from aivo_ml.training.preflight import PLAN_CONFIG_BOUND_FIELDS, plan_config_drift_issues

    config, inputs = green
    inputs.experiment_plan = _bounded_plan(config).to_dict()
    report = run_preflight(inputs)
    assert report.may_execute, [c.to_dict() for c in report.failing()]

    drifted = _bounded_plan(config, grad_accum_steps=1, lora_r=8)
    inputs.experiment_plan = drifted.to_dict()
    report = run_preflight(inputs)
    assert _statuses(report)["hyperparameters"] == "FAIL"
    reasons = _reasons(report, "hyperparameters")
    assert f"plan-config-drift:gradientAccumulation:1!={config.gradient_accumulation}" in reasons
    assert f"plan-config-drift:loraR:8!={config.lora_r}" in reasons
    assert not report.may_execute
    assert {c for c, _ in PLAN_CONFIG_BOUND_FIELDS} == {
        "gradientAccumulation",
        "batchSize",
        "sequenceLength",
        "loraR",
        "loraAlpha",
        "loraDropout",
        "seed",
        "learningRate",
    }
    assert plan_config_drift_issues(config.to_dict(), None) == []
    assert plan_config_drift_issues({"seed": 1}, {"seed": 1.0}) == []
    # and the envelope refuses independently of preflight, on the receipt
    run_inputs = GovernedRunInputs(
        plan=drifted,
        preflight=report,
        train_examples=[],
        validation_examples=[],
        heldout=HeldOutGroups(),
    )
    dry = run_qlora(config, keyring=KEYRING, run_inputs=run_inputs)
    assert dry["status"] == "dry_run"
    assert (
        f"plan-config-drift:gradientAccumulation:1!={config.gradient_accumulation}" in dry["issues"]
    )
    real = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert real["status"] == "refused"
    assert any(i.startswith("plan-config-drift:gradientAccumulation") for i in real["issues"])


def test_find_per_entity_dimensions_matches_tokens_not_substrings():
    assert find_per_entity_dimensions({"outputDir": "artifacts/focused/confused"}) == []
    assert find_per_entity_dimensions({"path": "adapters/per-user/x"}) == ["$.path:user"]
    assert find_per_entity_dimensions({"parent-id": 1}) == ["$.parent-id:parent-id"]
    assert find_per_entity_dimensions(["school_x"]) == ["$[0]:school"]
    assert find_per_entity_dimensions({"note": "the parent id of the tenant"}) == [
        "$.note:parent-id",
        "$.note:tenant",
    ]
    # taxonomy "family" words are not households; a household is
    assert (
        find_per_entity_dimensions(
            {"templateFamily": "t", "skillFamily": "k", "architectureFamily": "qwen3_5"}
        )
        == []
    )
    assert find_per_entity_dimensions({"familyId": "F-1"}) == ["$.familyId:family"]
    assert find_per_entity_dimensions({"runId": "family-smith"}) == ["$.runId:family"]
    assert find_per_entity_dimensions({"binding": {"learnerId": "L-1"}}) == [
        "$.binding.learnerId:learner"
    ]


def test_the_real_environment_is_refused_before_any_weight_is_touched():
    """No key, no GPU, the committed BLOCKED_REAL_ENV Pod bundle, no released
    dataset, no admitted snapshot: preflight cannot pass and run_qlora refuses
    a real run with the reasons on the receipt."""
    from aivo_ml.training.adapter_run import ExperimentPlan, HeldOutGroups

    dataset_receipt = _dataset_receipt()
    config = _config(dataset_receipt)
    run_config = json.loads(
        (ML_ROOT / "configs" / "adapter-runs" / "aivo-ali-pedagogy-tutor-v0.1.run.json").read_text()
    )
    pins = RunPins.from_dict({k: v.get("value") for k, v in run_config["pins"].items()})
    inputs = PreflightInputs(
        pins=pins,
        adapter_config=config.to_dict(),
        adapter_config_digest=config.digest(),
        adapter_name=config.adapter_name,
        pod_qualification=json.loads(CC02.read_text()),
        release_receipt=None,
        release_manifest=None,
        dataset_receipt=dataset_receipt,
        snapshot_document=json.loads(
            (ML_ROOT / "approvals" / "qwen3.5-9b-base" / "00-snapshot.json").read_text()
        ),
        registry_record=json.loads(
            (ML_ROOT / "acquisition-candidates" / "qwen3.5-9b-base.json").read_text()
        ),
        release_authority=None,
        keyring=None,
        # The REAL toolchain (torch/CUDA build, installed pins, build sha,
        # container digest) with the accelerator pinned absent: the
        # qualification Pod runs this suite beside a real A100, and a measured
        # GPU would turn the "no GPU" half of this refusal into a different
        # test rather than a failed one.
        environment=replace(
            EnvironmentProbe.read(tuple((pins.dependencies or {}).keys())),
            cuda_available=False,
            gpu_name=None,
        ),
        requirements_file=ML_ROOT / "requirements-adaptation.txt",
    )
    report = run_preflight(inputs)
    assert not report.may_execute
    assert report.status in ("BLOCKED_REAL_ENV", "HOLD", "FAIL")
    statuses = _statuses(report)
    assert statuses["gpu"] == "BLOCKED_REAL_ENV"
    assert statuses["pod-qualification"] == "BLOCKED_REAL_ENV"
    assert statuses["dataset-release"] == "HOLD"
    assert statuses["release-authority"] == "HOLD"
    assert statuses["pins"] in ("HOLD", "BLOCKED_REAL_ENV")

    plan = ExperimentPlan.from_dict(
        {
            **run_config["boundedExperiment"],
            "adapterName": config.adapter_name,
            "campaignId": run_config["campaignId"],
        }
    )
    run_inputs = GovernedRunInputs(
        plan=plan,
        preflight=report,
        train_examples=[],
        validation_examples=[],
        heldout=HeldOutGroups(),
    )
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "refused"
    assert any(i.startswith("preflight:gpu:no-cuda-device") for i in receipt["issues"])
    assert any(i.startswith("preflight:pod-qualification:") for i in receipt["issues"])
    assert receipt["preflightMayExecute"] is False and receipt["planDigest"] == plan.digest()
    assert receipt["adapterDigest"] is None
    # and the dry run carries the same preflight, signed
    dry = run_qlora(config, keyring=KEYRING, run_inputs=run_inputs)
    assert dry["status"] == "dry_run" and dry["preflight"]["status"] == report.status
    assert dry["signature"] is not None
