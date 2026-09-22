"""CC-29 owner decision applied to the training entry point: ``run_qlora``
recomputes ``training_admission`` over the registry record and the signed
snapshot document it is handed, BEFORE any training work.

The config's ``baseApprovalState`` and the embedded CC-30 preflight report
are claims a caller can get wrong or stale. These tests prove the rejection
alternate path is closed at the entry point itself: a rejected registry
record, a signed rejection on the ladder, a forged state without its chain,
no evidence at all, an admitted snapshot for OTHER bytes than the config
binds, and an unverifiable ladder are each refused with a signed receipt
naming the registry's own reason — and nothing is loaded, trained or
written. An admitted candidate carries a PASS verdict on its receipt and
proceeds to the next gate (release authority, preflight, the real
environment). No torch, no GPU: every refusal here happens before the
envelope imports either.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from aivo_ml.acquisition.approvals import (
    APPROVAL_STATES,
    REJECTED_STATE,
    REQUIRED_REVIEW_KIND,
    ApprovalRecord,
    apply_approval_governed,
)
from aivo_ml.acquisition.receipts import sign_document
from aivo_ml.receipts import SigningKeyring
from aivo_ml.training import adapter_run, qlora
from aivo_ml.training.adapter_run import ExperimentPlan, HeldOutGroups
from aivo_ml.training.preflight import (
    EnvironmentProbe,
    PreflightCheck,
    PreflightReport,
    RunPins,
)
from aivo_ml.training.qlora import GovernedRunInputs, QLoRAConfig, run_qlora
from aivo_ml.training.stop_conditions import StopPolicy

ML_ROOT = Path(__file__).resolve().parents[1]
KEYRING = SigningKeyring(keys={1: "admission-test-key"}, active_version=1)
WEIGHTS = "sha256:" + "b" * 64
TOKENIZER = "sha256:" + "e" * 64
DATASET_MANIFEST = "sha256:" + "d" * 64
MODEL_REF = "hf:Acme/Tiny"
REVISION = "c" * 40
SLUG = "tiny"
REVIEWERS = ("alice", "bob", "carol", "dave")


# ── CC-29 admission evidence (synthetic, signed under a caller's keyring) ──


def registry_record(**overrides) -> dict:
    """A VALID committed-shape registry record for the synthetic ``tiny``
    candidate (the committed Qwen3.5 base record re-identified)."""
    record = json.loads((ML_ROOT / "acquisition-candidates" / "qwen3.5-9b-base.json").read_text())
    record.update({"candidateSlug": SLUG, "modelRef": MODEL_REF, "revision": REVISION})
    record.pop("upstreamRecheck", None)
    record.update(overrides)
    return record


def _rung(doc: dict, to_state: str, kind: str, reviewer: str, keyring: SigningKeyring) -> dict:
    record = ApprovalRecord(
        snapshot_id=doc["snapshotId"],
        weights_digest=doc["weightsDigest"],
        from_state=doc["approvalState"],
        to_state=to_state,
        review_kind=kind,
        reviewer=reviewer,
        decided_at="2026-09-02T00:00:00Z",
        rationale="synthetic decision",
    )
    record.sign(keyring)
    return apply_approval_governed(doc, record, keyring)


def admitted_snapshot(
    keyring: SigningKeyring,
    weights_digest: str = WEIGHTS,
    up_to: str = "approved_for_adaptation",
    reject_after: str | None = None,
) -> dict:
    """A signed snapshot document climbed by four DISTINCT reviewers to
    ``up_to``; with ``reject_after`` the next reviewer records a signed,
    terminal rejection instead of the next rung."""
    base = {
        "snapshotId": "snap-tiny-0001",
        "candidateId": SLUG,
        "modelRef": MODEL_REF,
        "immutableRevision": REVISION,
        "weightsDigest": weights_digest,
        "tokenizerDigest": TOKENIZER,
        "fileManifest": [],
        "capturedBy": "ml/src/aivo_ml/acquisition/service.py",
        "approvalState": APPROVAL_STATES[0],
        "approvals": [],
    }
    unsigned = {k: v for k, v in base.items() if k != "approvals"}
    doc = {**base, "signature": sign_document(unsigned, base["capturedBy"], keyring)}
    reviewers = iter(REVIEWERS)
    for state in APPROVAL_STATES[1:]:
        doc = _rung(doc, state, REQUIRED_REVIEW_KIND[state], next(reviewers), keyring)
        if state == reject_after:
            return _rung(doc, REJECTED_STATE, "legal", next(reviewers), keyring)
        if state == up_to:
            break
    return doc


# ── run inputs ────────────────────────────────────────────────────────


def _dataset_receipt() -> dict:
    payload = {
        "kind": "dataset-receipt",
        "datasetName": "aivo-ali-sft-pedagogy",
        "outcome": "released",
        "datasetManifestDigest": DATASET_MANIFEST,
    }
    return {**payload, "signature": sign_document(payload, "test", KEYRING)}


def _config(tmp_path: Path, **overrides) -> QLoRAConfig:
    values = dict(  # noqa: C408
        adapter_name="aivo-ali-pedagogy-v0.1",
        architecture_family="qwen3_5",
        base_snapshot_dir="/models/tiny",
        base_weights_digest=WEIGHTS,
        base_approval_state="approved_for_adaptation",
        dataset_manifest_digest=DATASET_MANIFEST,
        dataset_receipt=_dataset_receipt(),
        lora_r=4,
        lora_alpha=8,
        lora_dropout=0.0,
        learning_rate=5e-3,
        batch_size=4,
        gradient_accumulation=2,
        sequence_length=48,
        output_dir=str(tmp_path / "adapters"),
    )
    values.update(overrides)
    return QLoRAConfig(**values)


def _plan(config: QLoRAConfig) -> ExperimentPlan:
    return ExperimentPlan(
        adapter_name=config.adapter_name,
        run_id="admission-01",
        campaign_id="admission-campaign",
        max_steps=4,
        checkpoint_every=2,
        validate_every=2,
        seed=config.seed,
        learning_rate=config.learning_rate,
        batch_size=config.batch_size,
        grad_accum_steps=config.gradient_accumulation,
        sequence_length=config.sequence_length,
        lora_r=config.lora_r,
        lora_alpha=config.lora_alpha,
        lora_dropout=config.lora_dropout,
        stop_policy=StopPolicy(warmup_steps=0),
    )


def _preflight(*checks: PreflightCheck) -> PreflightReport:
    """A SYNTHETIC report (the checks themselves are proven in
    test_adapter_training_preflight.py); all-PASS unless checks are given."""
    return PreflightReport(
        checks=list(checks) or [PreflightCheck("synthetic-all-pass", "PASS")],
        pins=RunPins.from_dict({"seed": 20260828, "tokenizerDigest": TOKENIZER}),
        environment=EnvironmentProbe(
            torch_version=None,
            cuda_version=None,
            cuda_available=False,
            gpu_name=None,
            git_sha="unknown",
            container_digest="not-recorded:test",
            installed={},
        ),
    )


def _run_inputs(
    config: QLoRAConfig,
    record: dict | None,
    snapshot: dict | None,
    preflight: PreflightReport | None = None,
) -> GovernedRunInputs:
    return GovernedRunInputs(
        plan=_plan(config),
        preflight=preflight or _preflight(),
        train_examples=[],
        validation_examples=[],
        heldout=HeldOutGroups(),
        registry_record=record,
        snapshot_document=snapshot,
    )


@pytest.fixture
def tripwires(monkeypatch):
    """Nothing past the admission gate may run: not the CUDA seam, not a
    model load, not the loop."""

    def never(*args, **kwargs):  # pragma: no cover - must never run
        raise AssertionError("training work reached past a refused admission")

    monkeypatch.setattr(qlora, "_cuda_available", never)
    monkeypatch.setattr(qlora, "load_headed_base_model", never)
    monkeypatch.setattr(adapter_run, "train_adapter", never)


def _admission_issues(receipt: dict) -> list[str]:
    return [i for i in receipt["issues"] if i.startswith("training-admission:")]


def _assert_refused_before_training(receipt: dict, config: QLoRAConfig, plan: ExperimentPlan):
    assert receipt["status"] == "refused"
    assert receipt["adapterDigest"] is None
    assert receipt["signature"] is not None
    assert receipt["planDigest"] == plan.digest() and receipt["runId"] == plan.run_id
    assert receipt["trainingAdmission"]["admitted"] is False
    assert not Path(config.output_dir).exists()


# ── the rejection alternate path is closed at the entry point ─────────


def test_a_rejected_registry_record_is_refused_with_a_receipt_and_nothing_is_trained(
    tmp_path, tripwires
):
    """The snapshot document is fully approved by four distinct reviewers,
    the config claims ``approved_for_adaptation`` and the preflight report
    says PASS — the canonical registry says ``rejected``. Refused."""
    config = _config(tmp_path)
    run_inputs = _run_inputs(
        config, registry_record(approvalState=REJECTED_STATE), admitted_snapshot(KEYRING)
    )
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    _assert_refused_before_training(receipt, config, run_inputs.plan)
    assert any(
        i.startswith(f"training-admission:candidate-rejected-in-registry:{SLUG}")
        for i in receipt["issues"]
    ), receipt["issues"]
    verdict = receipt["trainingAdmission"]
    assert verdict["status"] == "FAIL" and verdict["candidateSlug"] == SLUG
    assert verdict["purpose"] == "training"
    assert verdict["requiredState"] == "approved_for_adaptation"
    # the dry run records the same verdict and the same issue, signed
    dry = run_qlora(config, keyring=KEYRING, run_inputs=run_inputs)
    assert dry["status"] == "dry_run" and dry["signature"] is not None
    assert dry["trainingAdmission"]["status"] == "FAIL"
    assert any(
        i.startswith("training-admission:candidate-rejected-in-registry") for i in dry["issues"]
    )
    assert not Path(config.output_dir).exists()


def test_a_signed_rejection_on_the_ladder_is_refused_whatever_the_config_claims(
    tmp_path, tripwires
):
    config = _config(tmp_path)  # base_approval_state CLAIMS approved_for_adaptation
    snapshot = admitted_snapshot(KEYRING, reject_after="security_reviewed")
    assert snapshot["approvalState"] == REJECTED_STATE
    run_inputs = _run_inputs(config, registry_record(), snapshot)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    _assert_refused_before_training(receipt, config, run_inputs.plan)
    assert (
        "training-admission:candidate-rejected-by-ladder: a signed rejection is terminal"
        in (receipt["issues"])
    )
    assert receipt["trainingAdmission"]["ladder"]["rejected"] is True
    assert receipt["trainingAdmission"]["ladder"]["verifiedState"] == REJECTED_STATE


def test_forged_state_no_evidence_other_bytes_and_wrong_family_are_each_refused(
    tmp_path, tripwires
):
    config = _config(tmp_path)

    # a forged approved_for_adaptation without the chain behind it
    forged = dict(admitted_snapshot(KEYRING, up_to="license_reviewed"))
    forged["approvalState"] = "approved_for_adaptation"
    receipt = run_qlora(
        config,
        dry_run=False,
        release_authority=True,
        keyring=KEYRING,
        run_inputs=_run_inputs(config, registry_record(), forged),
    )
    assert receipt["status"] == "refused"
    assert (
        "training-admission:approval-insufficient:license_reviewed<approved_for_adaptation"
        in receipt["issues"]
    )
    assert any("declared-state-not-supported-by-chain" in i for i in _admission_issues(receipt))

    # no evidence at all: run inputs without a record or a snapshot
    receipt = run_qlora(
        config,
        dry_run=False,
        release_authority=True,
        keyring=KEYRING,
        run_inputs=_run_inputs(config, None, None),
    )
    assert receipt["status"] == "refused"
    assert any(
        i.startswith("training-admission:candidate-not-in-registry") for i in receipt["issues"]
    )
    assert any(i.startswith("training-admission:no-acquired-snapshot") for i in receipt["issues"])
    assert receipt["trainingAdmission"]["admitted"] is False

    # a fully admitted snapshot — for OTHER bytes than the config binds
    other = "sha256:" + "9" * 64
    receipt = run_qlora(
        config,
        dry_run=False,
        release_authority=True,
        keyring=KEYRING,
        run_inputs=_run_inputs(config, registry_record(), admitted_snapshot(KEYRING, other)),
    )
    assert receipt["status"] == "refused"
    assert receipt["trainingAdmission"]["admitted"] is True  # admitted, but not this base
    assert any(
        i.startswith(
            f"training-admission:snapshot-weights-digest-not-the-config-base:{other!r}!={WEIGHTS!r}"
        )
        for i in receipt["issues"]
    ), receipt["issues"]

    # a registry record for another architecture than the config would adapt
    llama = registry_record(
        architectureFamily="llama",
        architectureFamilyProvenance={
            "declaredModelType": "llama",
            "architectures": ["LlamaForCausalLM"],
            "resolvedFrom": "https://huggingface.co/Acme/Tiny/raw/main/config.json",
        },
    )
    llama.pop("capturedFromSnapshot", None)
    receipt = run_qlora(
        config,
        dry_run=False,
        release_authority=True,
        keyring=KEYRING,
        run_inputs=_run_inputs(config, llama, admitted_snapshot(KEYRING)),
    )
    assert receipt["status"] == "refused"
    assert (
        "training-admission:architecture-family-not-the-registry-record:'qwen3_5'!='llama'"
        in receipt["issues"]
    )
    assert not Path(config.output_dir).exists()


def test_without_a_keyring_the_ladder_is_blocked_not_trusted(tmp_path, tripwires):
    config = _config(tmp_path)
    run_inputs = _run_inputs(config, registry_record(), admitted_snapshot(KEYRING))
    receipt = run_qlora(
        config,
        dry_run=False,
        release_authority=True,
        keyring=None,
        allow_unsigned=True,
        run_inputs=run_inputs,
    )
    assert receipt["status"] == "refused" and receipt["signature"] is None
    assert any(
        i.startswith("training-admission:ladder-signatures-unverifiable") for i in receipt["issues"]
    )
    assert receipt["trainingAdmission"]["status"] == "BLOCKED_REAL_ENV"
    assert not Path(config.output_dir).exists()


# ── an admitted candidate proceeds to the next gate ───────────────────


def test_an_admitted_candidate_proceeds_to_the_next_gate(tmp_path, monkeypatch):
    config = _config(tmp_path)
    run_inputs = _run_inputs(config, registry_record(), admitted_snapshot(KEYRING))

    # dry run: PASS verdict on the receipt, no admission issue
    dry = run_qlora(config, keyring=KEYRING, run_inputs=run_inputs)
    assert dry["status"] == "dry_run" and _admission_issues(dry) == []
    assert dry["trainingAdmission"]["admitted"] is True
    assert dry["trainingAdmission"]["status"] == "PASS"
    assert dry["trainingAdmission"]["ladder"]["verifiedState"] == "approved_for_adaptation"

    # the next gate is the release authority ...
    receipt = run_qlora(
        config, dry_run=False, release_authority=False, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "refused" and _admission_issues(receipt) == []
    assert any(i.startswith("release-authority-required") for i in receipt["issues"])
    assert receipt["trainingAdmission"]["admitted"] is True

    # ... then the preflight report ...
    held = _run_inputs(
        config,
        registry_record(),
        admitted_snapshot(KEYRING),
        preflight=_preflight(PreflightCheck("pod-qualification", "HOLD", ("bundle-missing",))),
    )
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=held
    )
    assert receipt["status"] == "refused" and _admission_issues(receipt) == []
    assert "preflight:pod-qualification:bundle-missing" in receipt["issues"]
    assert receipt["trainingAdmission"]["admitted"] is True

    # ... then the governed scope (C05/C06): sealed materialized inputs, a
    # closed recipe with its compatibility receipt and the immutable
    # campaign request are refused BEFORE the environment is even probed
    # — an admitted candidate with free-floating examples never reaches a
    # weight. The path past this gate (blocked_real_env on a gateless
    # host, never a pass) is proven with the full scope in
    # test_train_qlora_cli_admission.py.
    monkeypatch.setattr(qlora, "_cuda_available", lambda: False)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "refused", receipt["issues"]
    assert _admission_issues(receipt) == []
    assert receipt["trainingAdmission"]["admitted"] is True
    for code in ("inputs-not-materialized", "recipe-required", "campaign-request-required"):
        assert any(i.startswith(code) for i in receipt["issues"]), code
    assert receipt["materializedInputsDigest"] is None
    assert receipt["campaignRequestDigest"] is None
    assert not Path(config.output_dir).exists()


def test_the_legacy_dry_run_shape_carries_no_admission_fields(tmp_path):
    """Without run inputs there is no admission evidence to recompute; the
    historical dry-run receipt keeps its shape (a real run without run
    inputs is refused before any weight is loaded — proven in the CLI tests)."""
    receipt = run_qlora(_config(tmp_path), keyring=KEYRING)
    assert receipt["status"] == "dry_run"
    assert "trainingAdmission" not in receipt and "preflight" not in receipt
    assert _admission_issues(receipt) == []
