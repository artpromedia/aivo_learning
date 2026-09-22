"""C06 — the immutable campaign request and the signed scope.

The request digests the FULL effective scope (plan, steps, caps, stage,
campaign, optimizer, recipe, base / tokenizer / dataset / materialization
digests, container, Pod profile, output targets) and records the source
SHA beside the digest — never inside it (no commit pins its own SHA). The
release authority carries the request digest beside the config digest:
a changed scope changes the digest and needs a new signature; an
unchanged scope keeps the prior approval valid. The exact probe that
changed ``maxSteps`` 1,000 → 10,000,000 plus every cap with no drift
issue now fails in preflight, and matrix mode validates the bounded
lineage — stale, forged and wrong-hardware receipts are refused, as is
a direct ``run_qlora(..., stage="matrix")`` without one.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from test_adapter_training_preflight import (
    CODE_SHA,
    CONTAINER,
    DATASET_MANIFEST,
    GPU_PROBE,
    KEYRING,
    MODEL_REF,
    TOKENIZER,
    WEIGHTS,
    _authority,
    _bounded_plan,
    _campaign_request,
    _compatibility_receipt,
    _config,
    _dataset_receipt,
    _environment,
    _materialization,
    _pins,
    _pod_qualification,
    _reasons,
    _recipe,
    _registry_record,
    _release,
    _snapshot,
    _statuses,
)
from test_qlora_training_admission import admitted_snapshot

from aivo_ml.acquisition.receipts import sign_document
from aivo_ml.training import qlora
from aivo_ml.training.adapter_run import (
    ExperimentPlan,
    HeldOutGroups,
    hardware_profile_matches,
    matrix_lineage_issues,
)
from aivo_ml.training.campaign_request import (
    CAMPAIGN_REQUEST_KIND,
    CAP_KEYS,
    OPTIMIZER_KEYS,
    ImmutableCampaignRequest,
    bind_to_release_authority,
    build_campaign_request,
    campaign_request_drift_issues,
    output_targets_for,
    pod_profile_from,
    release_authority_binding_issues,
)
from aivo_ml.training.config import APPROVED_BASE_MODELS
from aivo_ml.training.preflight import PreflightInputs, run_preflight
from aivo_ml.training.qlora import GovernedRunInputs, run_qlora
from aivo_ml.training.stop_conditions import StopPolicy

ML_ROOT = Path(__file__).resolve().parents[1]
DRAFTS = sorted((ML_ROOT / "configs" / "adapter-runs").glob("*.release-authority.DRAFT.json"))
RUN_CONFIGS = sorted((ML_ROOT / "configs" / "adapter-runs").glob("*.run.json"))


def _plan(**overrides) -> ExperimentPlan:
    base = dict(  # noqa: C408
        adapter_name="aivo-ali-pedagogy-v0.1",
        run_id="bounded-01",
        campaign_id="campaign-c01",
        max_steps=200,
        checkpoint_every=25,
        validate_every=25,
        learning_rate=2e-4,
        warmup_steps=10,
        stop_policy=StopPolicy(
            spend_ceiling_usd=60.0, hourly_rate_usd=2.5, max_wall_seconds=86400.0
        ),
    )
    base.update(overrides)
    return ExperimentPlan(**base)


def _request(plan: ExperimentPlan | None = None, **overrides) -> ImmutableCampaignRequest:
    plan = plan or _plan()
    fields = dict(  # noqa: C408
        plan=plan.to_dict(),
        config_digest="sha256:" + "c" * 64,
        base_weights_digest=WEIGHTS,
        base_tokenizer_digest=TOKENIZER,
        base_snapshot_id="snap-tiny-0001",
        dataset_release_id="aivo_educore_sft/fx/1.0.0",
        dataset_manifest_digest=DATASET_MANIFEST,
        release_manifest_digest="sha256:" + "a" * 64,
        materialization_digest="sha256:" + "5" * 64,
        container_digest=CONTAINER,
        recipe_id="qwen3_5/bf16/a100-80gb",
        recipe_version="1.0.0",
        pod_qualification=_pod_qualification(),
        environment_probe=GPU_PROBE,
        source_sha=CODE_SHA,
    )
    fields.update(overrides)
    return build_campaign_request(**fields)


@pytest.fixture
def green(monkeypatch):
    """The all-green synthetic preflight inputs (the same shape as
    test_adapter_training_preflight's fixture, built from its helpers)."""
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


# ── the request ───────────────────────────────────────────────────────


def test_the_request_digests_the_full_scope_and_records_the_source_sha_beside_it():
    request = _request()
    assert request.validate() == []
    doc = request.to_dict()
    assert doc["kind"] == CAMPAIGN_REQUEST_KIND
    assert doc["sourceSha"] == CODE_SHA and "sourceSha" not in request.scope()
    assert doc["digest"] == request.digest()
    assert set(request.caps) == set(CAP_KEYS) and set(request.optimizer) == set(OPTIMIZER_KEYS)
    assert request.caps == {
        "maxSteps": 200,
        "maxWallSeconds": 86400.0,
        "spendCeilingUsd": 60.0,
        "hourlyRateUsd": 2.5,
        "checkpointEvery": 25,
    }
    assert request.optimizer["learningRate"] == 2e-4 and request.optimizer["warmupSteps"] == 10
    assert request.output_targets == output_targets_for(
        "aivo-ali-pedagogy-v0.1", "campaign-c01", "bounded-01"
    )
    assert request.pod_profile["measured"] is True
    assert request.pod_profile["gpuName"] == "NVIDIA A100 80GB PCIe"
    assert request.pod_profile["vramMiB"] == 81920.0
    assert request.experiment_plan == _plan().to_dict()
    # the circular pin is avoided: another source SHA, the same digest
    assert _request(source_sha="b" * 40).digest() == request.digest()
    assert _request(source_sha="unknown").source_sha is None
    # the document round-trips
    assert ImmutableCampaignRequest.from_dict(doc).digest() == request.digest()
    with pytest.raises(ValueError, match="kind"):
        ImmutableCampaignRequest.from_dict({**doc, "kind": "other"})


@pytest.mark.parametrize(
    ("label", "change"),
    [
        ("maxSteps", {"plan": _plan(max_steps=10_000_000)}),
        (
            "spendCeilingUsd",
            {
                "plan": _plan(
                    stop_policy=StopPolicy(
                        spend_ceiling_usd=6000.0, hourly_rate_usd=2.5, max_wall_seconds=86400.0
                    )
                )
            },
        ),
        (
            "maxWallSeconds",
            {
                "plan": _plan(
                    stop_policy=StopPolicy(
                        spend_ceiling_usd=60.0, hourly_rate_usd=2.5, max_wall_seconds=1.0e9
                    )
                )
            },
        ),
        ("stage", {"plan": _plan(stage="matrix", matrix_id="m01")}),
        ("campaignId", {"plan": _plan(campaign_id="campaign-c02")}),
        ("learningRate", {"plan": _plan(learning_rate=1e-4)}),
        ("recipeVersion", {"recipe_version": "1.0.1"}),
        ("recipeId", {"recipe_id": "qwen3_5_moe/fp8/a100-80gb"}),
        ("materializationDigest", {"materialization_digest": "sha256:" + "6" * 64}),
        ("containerDigest", {"container_digest": "sha256:" + "7" * 64}),
        ("baseWeightsDigest", {"base_weights_digest": "sha256:" + "8" * 64}),
    ],
)
def test_every_scope_change_changes_the_digest(label, change):
    assert _request(**change).digest() != _request().digest(), label


def test_an_incomplete_request_names_what_is_unresolved():
    request = _request(materialization_digest=None, container_digest=None, recipe_id=None)
    issues = request.validate()
    assert "campaign-request-incomplete:materializationDigest" in issues
    assert "campaign-request-incomplete:containerDigest" in issues
    assert "campaign-request-incomplete:recipeId" in issues
    unmeasured = _request(environment_probe=None)
    assert unmeasured.pod_profile["measured"] is False
    assert "campaign-request-pod-profile-unmeasured" in unmeasured.validate()
    assert "campaign-request-malformed:configDigest" in _request(config_digest="nope").validate()
    profile = pod_profile_from(None, {"gpu": {"status": "BLOCKED_REAL_ENV", "devices": []}})
    assert profile["measured"] is False and profile["gpuName"] is None


def test_drift_between_the_run_and_the_request_names_every_field():
    request = _request()
    drifted = _plan(
        max_steps=10_000_000,
        stop_policy=StopPolicy(spend_ceiling_usd=1e9, hourly_rate_usd=2.5, max_wall_seconds=1e9),
    )
    issues = campaign_request_drift_issues(
        request,
        plan=drifted.to_dict(),
        config_digest="sha256:" + "d" * 64,
        recipe_version="2.0.0",
    )
    assert "campaign-request-drift:maxSteps:10000000!=200" in issues
    assert "campaign-request-drift:spendCeilingUsd:1000000000.0!=60.0" in issues
    assert "campaign-request-drift:maxWallSeconds:1000000000.0!=86400.0" in issues
    assert (
        f"campaign-request-drift:configDigest:{'sha256:' + 'd' * 64}!={'sha256:' + 'c' * 64}"
        in issues
    )
    assert "campaign-request-drift:recipeVersion:2.0.0!=1.0.0" in issues
    assert any(i.startswith("campaign-request-drift:experimentPlan:") for i in issues)
    assert campaign_request_drift_issues(request, plan=_plan().to_dict()) == []
    assert campaign_request_drift_issues(request) == []  # None = not checked, never "matches"


# ── the release authority binding ────────────────────────────────────


def test_bind_to_release_authority_keeps_null_signatures_null():
    request = _request()
    for draft in DRAFTS:
        doc = json.loads(draft.read_text())
        assert doc["signature"] is None and doc["campaignRequestDigest"] is None
        assert release_authority_binding_issues(doc, request.digest()) == [
            "release-authority-campaign-request-unbound: the authority carries no "
            "campaignRequestDigest (bind_to_release_authority, then sign)"
        ]
        bound = bind_to_release_authority(request, doc)
        assert bound["campaignRequestDigest"] == request.digest()
        assert bound["configDigest"] == request.config_digest  # filled from the request when null
        assert bound["signature"] is None  # never signed by a tool
        assert doc["campaignRequestDigest"] is None  # the input is not mutated
        assert release_authority_binding_issues(bound, request.digest()) == []
        assert release_authority_binding_issues(
            bound, _request(plan=_plan(max_steps=201)).digest()
        ) == [
            "release-authority-campaign-request-digest-mismatch: the signed scope is another "
            "campaign request (steps, caps, stage, campaign, optimizer, recipe or inputs changed)"
        ]
        assert release_authority_binding_issues(bound, None) == [
            "release-authority-campaign-request-unverifiable:no-campaign-request"
        ]
    for run_config in RUN_CONFIGS:
        scope = json.loads(run_config.read_text())["scope"]
        assert scope["campaignRequestDigest"] is None
        assert scope["recipe"]["version"] == "1.0.0"


def test_preflight_refuses_the_probe_that_changed_steps_and_caps_without_drift(green):
    """The exact red-team probe: ``maxSteps`` 1,000 → 10,000,000 plus every
    cap, unchanged elsewhere — no drift issue before, FAIL now."""
    _config_, inputs = green
    report = run_preflight(inputs)
    assert _statuses(report)["hyperparameters"] == "PASS", _reasons(report, "hyperparameters")
    assert _statuses(report)["release-authority"] == "PASS", _reasons(report, "release-authority")
    plan = dict(inputs.experiment_plan)
    plan["maxSteps"] = 10_000_000
    plan["stopPolicy"] = {
        **plan["stopPolicy"],
        "spendCeilingUsd": 1.0e9,
        "maxWallSeconds": 1.0e9,
        "hourlyRateUsd": 0.01,
    }
    plan["checkpointEvery"] = 1_000_000
    inputs.experiment_plan = plan
    report = run_preflight(inputs)
    assert _statuses(report)["hyperparameters"] == "FAIL"
    reasons = _reasons(report, "hyperparameters")
    assert "campaign-request-drift:maxSteps:10000000!=200" in reasons
    assert "campaign-request-drift:spendCeilingUsd:1000000000.0!=60.0" in reasons
    assert "campaign-request-drift:maxWallSeconds:1000000000.0!=86400.0" in reasons
    assert "campaign-request-drift:hourlyRateUsd:0.01!=2.5" in reasons
    assert "campaign-request-drift:checkpointEvery:1000000!=25" in reasons
    assert not report.may_execute


@pytest.mark.parametrize(
    ("field", "value", "expected"),
    [
        ("stage", "matrix", "campaign-request-drift:stage:'matrix'!='bounded'"),
        ("campaignId", "aivo-ali-pedagogy-tutor-v0.1-c99", "campaign-request-drift:campaignId:"),
        ("warmupSteps", 999, "campaign-request-drift:warmupSteps:999!=10"),
        ("weightDecay", 0.5, "campaign-request-drift:weightDecay:0.5!=0.0"),
    ],
)
def test_stage_campaign_and_optimizer_changes_fail_the_signed_scope(green, field, value, expected):
    _config, inputs = green
    plan = dict(inputs.experiment_plan)
    plan[field] = value
    inputs.experiment_plan = plan
    report = run_preflight(inputs)
    assert _statuses(report)["hyperparameters"] == "FAIL"
    assert any(r.startswith(expected) for r in _reasons(report, "hyperparameters")), _reasons(
        report, "hyperparameters"
    )


def test_a_changed_recipe_or_a_rebound_authority_needs_a_new_signature(green):
    config, inputs = green
    inputs.recipe = _recipe(version="1.0.1").to_dict()
    report = run_preflight(inputs)
    assert "campaign-request-drift:recipeVersion:1.0.1!=1.0.0" in _reasons(
        report, "hyperparameters"
    )
    inputs.recipe = _recipe().to_dict()
    # the authority signed over ANOTHER request (steps changed) does not cover this one ...
    other_plan = _bounded_plan(config, max_steps=201).to_dict()
    other = ImmutableCampaignRequest.from_dict(
        {
            **inputs.campaign_request,
            "experimentPlan": other_plan,
            "caps": {**inputs.campaign_request["caps"], "maxSteps": 201},
        }
    )
    inputs.release_authority = _authority(config, request=other)
    report = run_preflight(inputs)
    assert _statuses(report)["release-authority"] == "FAIL"
    assert any(
        r.startswith("release-authority-campaign-request-digest-mismatch")
        for r in _reasons(report, "release-authority")
    )
    # ... an unbound (legacy) authority is refused ...
    inputs.release_authority = _authority(config)
    assert any(
        r.startswith("release-authority-campaign-request-unbound")
        for r in _reasons(run_preflight(inputs), "release-authority")
    )
    # ... and the authority bound to the unchanged scope stays valid
    same = ImmutableCampaignRequest.from_dict(inputs.campaign_request)
    inputs.release_authority = _authority(config, request=same)
    assert _statuses(run_preflight(inputs))["release-authority"] == "PASS"
    inputs.campaign_request = None
    report = run_preflight(inputs)
    assert _statuses(report)["hyperparameters"] == "HOLD"
    assert any(
        r.startswith("campaign-request-missing") for r in _reasons(report, "hyperparameters")
    )
    assert _statuses(report)["release-authority"] == "HOLD"


# ── matrix admission ──────────────────────────────────────────────────


def _bounded_receipt(plan: ExperimentPlan, **overrides) -> dict:
    payload = {
        "kind": "adapter-run-receipt/1",
        "adapterName": plan.adapter_name,
        "runId": plan.run_id,
        "campaignId": plan.campaign_id,
        "stage": "bounded",
        "status": "completed",
        "plan": plan.to_dict(),
        "baseWeightsDigest": WEIGHTS,
        "datasetManifestDigest": DATASET_MANIFEST,
        "recipeId": "qwen3_5/bf16/a100-80gb",
        "quarantine": False,
        "adapterArtifact": {"sha256": "1" * 64},
        "gpuEvidence": {"status": "measured", "name": "NVIDIA A100-SXM4-80GB"},
        "finishedAt": "2026-09-15T00:00:00Z",
    }
    payload.update(overrides)
    return {**payload, "signature": sign_document(payload, "aivo_ml.training.adapter_run", KEYRING)}


GRID = {"learning_rate": [1e-4, 2e-4], "lora_r": [8, 16]}


def test_matrix_lineage_authorizes_only_the_grid_on_the_same_lineage():
    bounded = _plan()
    matrix = ExperimentPlan(
        **{
            **bounded.__dict__,
            "stage": "matrix",
            "matrix_id": "m01",
            "run_id": "bounded-01-m00",
            "lora_r": 8,
        }
    )
    kwargs = dict(  # noqa: C408
        base_weights_digest=WEIGHTS,
        dataset_manifest_digest=DATASET_MANIFEST,
        recipe_id="qwen3_5/bf16/a100-80gb",
        grid=GRID,
        base_approved_at="2026-09-14T16:39:43Z",
        hardware_profile="a100-80gb",
    )
    assert matrix_lineage_issues(_bounded_receipt(bounded), matrix, **kwargs) == []
    unauthorized = ExperimentPlan(**{**matrix.__dict__, "lora_r": 64})
    assert matrix_lineage_issues(_bounded_receipt(bounded), unauthorized, **kwargs) == [
        "matrix-change-not-authorized:loraR:64"
    ]
    off_grid = ExperimentPlan(**{**matrix.__dict__, "max_steps": 400})
    assert "matrix-change-not-authorized:maxSteps:400" in matrix_lineage_issues(
        _bounded_receipt(bounded), off_grid, **kwargs
    )
    stale = _bounded_receipt(bounded, finishedAt="2026-09-01T00:00:00Z")
    assert any(
        i.startswith("bounded-receipt-stale:2026-09-01T00:00:00Z<2026-09-14T16:39:43Z")
        for i in matrix_lineage_issues(stale, matrix, **kwargs)
    )
    wrong_hw = _bounded_receipt(
        bounded, gpuEvidence={"status": "measured", "name": "NVIDIA H100 80GB HBM3"}
    )
    assert (
        "bounded-receipt-hardware-mismatch:'NVIDIA H100 80GB HBM3'!=a100-80gb"
        in matrix_lineage_issues(wrong_hw, matrix, **kwargs)
    )
    other_base = _bounded_receipt(bounded, baseWeightsDigest="sha256:" + "9" * 64)
    assert (
        "bounded-receipt-base-weights-mismatch: another base was bounded"
        in matrix_lineage_issues(other_base, matrix, **kwargs)
    )
    other_recipe = _bounded_receipt(bounded, recipeId="qwen3_5_moe/fp8/a100-80gb")
    assert any(
        i.startswith("bounded-receipt-recipe-mismatch")
        for i in matrix_lineage_issues(other_recipe, matrix, **kwargs)
    )
    assert "matrix-grid-key-not-a-hyperparameter:max_steps" in matrix_lineage_issues(
        _bounded_receipt(bounded), matrix, **{**kwargs, "grid": {"max_steps": [1]}}
    )
    assert hardware_profile_matches("a100-80gb", "NVIDIA A100 80GB PCIe")
    assert not hardware_profile_matches("a100-80gb", "NVIDIA A100-SXM4-40GB")
    assert hardware_profile_matches("cpu-fixture", None) and not hardware_profile_matches(
        "cpu-fixture", "A100"
    )


def test_direct_matrix_runs_cannot_skip_admission(green, tmp_path):
    config, inputs = green
    bounded = _bounded_plan(config)
    matrix = ExperimentPlan(
        **{
            **bounded.__dict__,
            "stage": "matrix",
            "matrix_id": "m01",
            "run_id": "bounded-01-m00",
            "lora_r": 8,
        }
    )
    snapshot = admitted_snapshot(KEYRING, WEIGHTS)

    def run_inputs(**over):
        fields = dict(  # noqa: C408
            plan=matrix,
            preflight=run_preflight(inputs),
            train_examples=[],
            validation_examples=[],
            heldout=HeldOutGroups(),
            snapshot_document=snapshot,
            bounded_receipt=None,
            matrix_grid=GRID,
        )
        fields.update(over)
        return GovernedRunInputs(**fields)

    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs()
    )
    assert receipt["status"] == "refused"
    assert any(i.startswith("bounded-receipt-required") for i in receipt["issues"])
    assert not (tmp_path / "adapters").exists()

    good = _bounded_receipt(bounded, campaignId=matrix.campaign_id, adapterName=config.adapter_name)
    issues = qlora._matrix_issues(
        config, run_inputs(bounded_receipt=good, recipe=_recipe()), KEYRING
    )
    assert issues == [], issues
    forged = json.loads(json.dumps(good))
    forged["status"] = "completed"
    forged["adapterArtifact"] = {"sha256": "2" * 64}
    issues = qlora._matrix_issues(
        config, run_inputs(bounded_receipt=forged, recipe=_recipe()), KEYRING
    )
    assert "matrix-admission:receipt-signature:payload-digest-mismatch" in issues
    quarantined = _bounded_receipt(
        bounded,
        campaignId=matrix.campaign_id,
        adapterName=config.adapter_name,
        quarantine=True,
        status="stopped",
    )
    issues = qlora._matrix_issues(
        config, run_inputs(bounded_receipt=quarantined, recipe=_recipe()), KEYRING
    )
    assert "matrix-admission:bounded-run-quarantined" in issues
    assert "matrix-admission:bounded-run-not-completed:stopped" in issues
    stale = _bounded_receipt(
        bounded,
        campaignId=matrix.campaign_id,
        adapterName=config.adapter_name,
        finishedAt="2026-09-01T00:00:00Z",
    )
    issues = qlora._matrix_issues(
        config, run_inputs(bounded_receipt=stale, recipe=_recipe()), KEYRING
    )
    assert any(i.startswith("matrix-admission:bounded-receipt-stale:") for i in issues)
    wrong_hw = _bounded_receipt(
        bounded,
        campaignId=matrix.campaign_id,
        adapterName=config.adapter_name,
        gpuEvidence={"status": "measured", "name": "NVIDIA H100"},
    )
    issues = qlora._matrix_issues(
        config, run_inputs(bounded_receipt=wrong_hw, recipe=_recipe()), KEYRING
    )
    assert any(i.startswith("matrix-admission:bounded-receipt-hardware-mismatch") for i in issues)
    assert "matrix-admission:matrix-grid-missing" in qlora._matrix_issues(
        config, run_inputs(bounded_receipt=good, recipe=_recipe(), matrix_grid=None), KEYRING
    )
    # and the envelope carries the matrix refusals on its receipt
    receipt = run_qlora(
        config,
        dry_run=False,
        release_authority=True,
        keyring=KEYRING,
        run_inputs=run_inputs(bounded_receipt=forged, recipe=_recipe()),
    )
    assert receipt["status"] == "refused" and receipt["stage"] == "matrix"
    assert "matrix-admission:receipt-signature:payload-digest-mismatch" in receipt["issues"]
