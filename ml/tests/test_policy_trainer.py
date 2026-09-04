"""CC-33 — the trainer: an APPROVED multi-objective reward config (banned
proxies and engagement-only objectives refused structurally, no-harm cap),
interpretable baselines + the proposed CPU MLP on a verified synthetic
release, reproducible by seed, receipt written by the loop (planted crash
→ failed + unsigned; no key → unsigned), leakage probes, tamper-proof run
directory."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "policy"))

from policy_testkit import (
    KEYRING,
    PLANNER_VERSION,
    approved_reward_config,
    fast_config,
    load_fixture_log,
    release_policy_log,
    synthetic_policy_rows,
    synthetic_reward_config,
    train_fixture,
)

from aivo_ml.policy.dataset import PolicyLog, PolicyLogContract, event_from_dict
from aivo_ml.policy.features import FEATURE_SCHEMA_VERSION, feature_schema_digest
from aivo_ml.policy.trainer import (
    BASELINE_MODELS,
    MODEL_NAMES,
    MODELS_FILE,
    PROPOSED_MODEL,
    RECEIPT_FILE,
    LinearPolicy,
    MLPPolicy,
    NoHarmConstraints,
    PolicyTrainingConfig,
    RewardApproval,
    RewardConfig,
    TrainingRefused,
    compose_events,
    future_feature_probe,
    load_run,
    reward_config_template,
    split_log,
    train_policy,
)
from aivo_ml.receipts import verify_receipt


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    root = tmp_path_factory.mktemp("policy-trainer")
    fx = release_policy_log(root / "release")
    log, result = train_fixture(root, fx)
    return {"root": root, "fx": fx, "log": log, "result": result}


# ── Reward configuration ─────────────────────────────────────────────


def _config(weights: dict[str, float], **over) -> RewardConfig:
    base = synthetic_reward_config()
    return RewardConfig(version=base.version, weights=weights, approval=base.approval, **over)


def test_reward_config_refuses_banned_proxies_unknown_kinds_and_bad_weights():
    issues = _config({"mastery-gain": 0.5, "seat-time": 0.5}).validate()
    assert issues == ["banned-reward-proxy:seat-time"]
    assert _config({"mastery-gain": 0.5, "clicks": 0.5}).validate() == [
        "reward-kind-unknown:clicks"
    ]
    assert _config({"mastery-gain": 2.0}).validate()[0] == "reward-weight-out-of-range:mastery-gain"
    assert _config({}).validate() == ["reward-weights-empty"]
    assert (
        "reward-config-version-invalid"
        in (RewardConfig(version="no slash", weights={"mastery-gain": 1.0}).validate()[0])
    )


def test_engagement_only_optimisation_is_refused_structurally():
    only = _config({"productive-engagement": 1.0}).validate()
    assert len(only) == 1 and only[0].startswith("engagement-only-optimisation-refused")
    mostly = _config({"productive-engagement": 0.6, "mastery-gain": 0.4}).validate()
    assert mostly and mostly[0].startswith("engagement-only-optimisation-refused")
    negative_learning = _config({"productive-engagement": 0.2, "mastery-gain": -0.8}).validate()
    assert negative_learning and "no positive learning-outcome weight" in negative_learning[0]
    assert synthetic_reward_config().validate() == []
    assert reward_config_template().validate() == []
    assert reward_config_template().approval.status == "PENDING_HUMAN_REVIEW"
    assert not reward_config_template().approved_for_training


def test_approval_block_is_validated_and_approved_needs_a_person_date_and_reference():
    pending = RewardConfig(version="a/b", weights={"mastery-gain": 1.0})
    assert pending.validate() == [] and not pending.approved_for_training
    incomplete = RewardConfig(
        version="a/b", weights={"mastery-gain": 1.0}, approval=RewardApproval(status="APPROVED")
    )
    assert incomplete.validate() == [
        "approval-incomplete: APPROVED needs approver, approvedAt and reference"
    ]
    unknown = RewardConfig(
        version="a/b", weights={"mastery-gain": 1.0}, approval=RewardApproval(status="YES")
    )
    assert unknown.validate() == ["approval-status-unknown:YES"]
    assert approved_reward_config().validate() == []
    assert approved_reward_config().approved_for_training
    assert NoHarmConstraints(harmful_outcome_kinds=("melted",)).validate() == [
        "no-harm-outcome-kind-unknown:melted"
    ]
    assert NoHarmConstraints(frustration_kind="seat-time").validate() == [
        "no-harm-frustration-kind-unknown:seat-time"
    ]


def test_no_harm_constraints_cap_the_reward_regardless_of_mastery_gain():
    config = synthetic_reward_config()
    rows = synthetic_policy_rows(n=4, seed=1)
    base = event_from_dict(rows[0])
    happy = event_from_dict(
        {
            **rows[0],
            "outcomeKind": "completed",
            "rewardSignals": [{"kind": "mastery-gain", "value": 1.0}],
        }
    )
    assert config.compose(happy) == pytest.approx(0.4)
    harmed = event_from_dict(
        {
            **rows[0],
            "outcomeKind": "barrier-interrupted",
            "rewardSignals": [{"kind": "mastery-gain", "value": 1.0}],
        }
    )
    assert config.compose(harmed) <= config.no_harm.harm_reward_ceiling == 0.0
    frustrated = event_from_dict(
        {
            **rows[0],
            "outcomeKind": "completed",
            "rewardSignals": [
                {"kind": "mastery-gain", "value": 1.0},
                {"kind": "regulation-recovery", "value": -0.9},
            ],
        }
    )
    assert config.compose(frustrated) <= 0.0
    assert -1.0 <= config.compose(base) <= 1.0
    doc = config.to_dict()
    assert doc["kind"] == "aivo-policy-reward-config/1"
    assert RewardConfig.from_dict(doc).digest() == config.digest()
    with pytest.raises(TrainingRefused, match="reward-config-kind-unknown"):
        RewardConfig.from_dict({**doc, "kind": "other"})


# ── Training ─────────────────────────────────────────────────────────


def test_training_completes_records_everything_and_signs_the_receipt(world):
    result = world["result"]
    log: PolicyLog = world["log"]
    assert result.receipt.run.status == "completed"
    assert result.receipt.signature is not None
    assert verify_receipt(result.receipt, KEYRING) == []
    assert result.model_set is not None
    assert set(result.model_set.models) == set(MODEL_NAMES)
    assert result.model_set.proposed == PROPOSED_MODEL == "mlp"
    assert set(BASELINE_MODELS) == {"linear", "logistic", "pairwise"}
    assert isinstance(result.model_set.models["mlp"], MLPPolicy)
    for name in BASELINE_MODELS:
        assert isinstance(result.model_set.models[name], LinearPolicy)
    assert result.receipt.artifact_digest == result.model_set.digest()
    assert result.receipt.inputs.corpus_manifest_digest == log.dataset_manifest_digest
    assert result.receipt.inputs.tokenizer_digest == feature_schema_digest()
    assert result.receipt.inputs.data_origin == "synthetic"
    assert result.receipt.track == "track-b"
    assert "SYNTHETIC_TEST" in result.receipt.notes
    run = result.run_dir
    for name in (
        MODELS_FILE,
        RECEIPT_FILE,
        "split.json",
        "training-telemetry.json",
        "reward-config.json",
    ):
        assert (run / name).exists()
    telemetry = json.loads((run / "training-telemetry.json").read_text())
    assert telemetry["status"] == "completed"
    assert telemetry["device"] == "cpu" and telemetry["torchThreads"] == 1
    assert telemetry["environment"] == "cpu-fixture"
    assert telemetry["epochsCompleted"] == telemetry["epochsPlanned"] == fast_config().epochs
    assert telemetry["cost"]["usd"] is None
    assert telemetry["rewardConfigApproval"] == "SYNTHETIC_TEST"
    split_doc = json.loads((run / "split.json").read_text())
    assert split_doc["split"]["leakageDropped"] == 0
    assert split_doc["split"]["outcomeClosureDropped"] > 0  # closure rule did work
    assert split_doc["futureFeatureProbe"]["flagged"] == []
    assert split_doc["releaseSplitsHonoured"]["available"] is True
    assert result.split.train_events + result.split.eval_events <= len(log.events)
    assert result.split.train_learners > 0 and result.split.eval_learners > 0


def test_the_same_seed_reproduces_the_models_digest_and_another_seed_does_not(world, tmp_path):
    fx = world["fx"]
    _log, again = train_fixture(tmp_path / "same", fx)
    assert again.model_set is not None and world["result"].model_set is not None
    assert again.model_set.digest() == world["result"].model_set.digest()
    _log, other = train_fixture(tmp_path / "other", fx, config=fast_config(seed=11))
    assert other.model_set is not None
    assert other.model_set.digest() != world["result"].model_set.digest()
    assert other.model_set.model_version != world["result"].model_set.model_version


def test_a_planted_crash_yields_a_failed_unsigned_receipt_never_a_completed_one(world, tmp_path):
    _log, crashed = train_fixture(tmp_path, world["fx"], crash_after_epoch=1)
    assert crashed.model_set is None
    assert crashed.receipt.run.status == "failed"
    assert crashed.receipt.signature is None
    assert "planted crash" in (crashed.receipt.run.failure_reason or "")
    assert crashed.telemetry["status"] == "failed"
    assert crashed.telemetry["epochsCompleted"] == 2
    assert not (crashed.run_dir / MODELS_FILE).exists()
    assert verify_receipt(crashed.receipt, KEYRING)  # non-empty issue list


def test_without_a_key_the_receipt_stays_unsigned_and_cannot_pass_verification(world, tmp_path):
    _log, unsigned = train_fixture(tmp_path, world["fx"], keyring=None)
    assert unsigned.receipt.run.status == "completed"
    assert unsigned.receipt.signature is None
    assert verify_receipt(unsigned.receipt, KEYRING)


def test_run_directory_tamper_is_refused_on_load(world, tmp_path):
    model_set, receipt, split, reward_config = load_run(world["result"].run_dir)
    assert model_set.digest() == receipt.artifact_digest
    assert split.train_events == world["result"].split.train_events
    assert reward_config["version"] == synthetic_reward_config().version
    _log, copy = train_fixture(tmp_path, world["fx"])
    models_path = copy.run_dir / MODELS_FILE
    doc = json.loads(models_path.read_text())
    doc["models"]["mlp"]["outputBias"] = 9.0
    models_path.write_text(json.dumps(doc, indent=2, sort_keys=True))
    with pytest.raises(TrainingRefused, match="models-digest-mismatch"):
        load_run(copy.run_dir)


def test_training_refuses_a_foreign_feature_schema_and_bad_configs(world, tmp_path):
    log: PolicyLog = world["log"]
    foreign = PolicyLog(
        events=log.events,
        contract=PolicyLogContract(feature_version="aivo-policy-features/1.0.0"),
        release_id=log.release_id,
        dataset_manifest_digest=log.dataset_manifest_digest,
        release_manifest_digest=log.release_manifest_digest,
        data_origin=log.data_origin,
    )
    with pytest.raises(TrainingRefused, match="feature-schema-mismatch"):
        train_policy(
            foreign, synthetic_reward_config(), fast_config(), tmp_path / "a", keyring=KEYRING
        )
    with pytest.raises(TrainingRefused, match="hidden must be in"):
        train_policy(
            log, synthetic_reward_config(), fast_config(hidden=500), tmp_path / "b", keyring=KEYRING
        )
    with pytest.raises(TrainingRefused, match="banned-reward-proxy"):
        train_policy(
            log,
            _config({"mastery-gain": 0.5, "compliance": 0.5}),
            fast_config(),
            tmp_path / "c",
            keyring=KEYRING,
        )
    assert PolicyTrainingConfig.from_dict(fast_config().to_dict()) == fast_config()
    assert log.contract.feature_version == FEATURE_SCHEMA_VERSION


def test_a_future_feature_is_detected_and_training_refused(tmp_path):
    """Plant a post-outcome leak: the chosen candidate's ``mastery`` carries
    the outcome itself. The probe flags it and the run never starts."""
    rows = synthetic_policy_rows(n=120, seed=5)
    for row in rows:
        chosen = next(c for c in row["candidates"] if c["skillId"] == row["chosenSkillId"])
        value = round(0.1 + 0.8 * ((int(row["decisionId"][-4:]) % 7) / 6), 4)
        chosen["features"]["mastery"] = value
        chosen["features"]["informativeness"] = 0.5
        row["outcomeKind"] = "completed"
        row["rewardSignals"] = [
            {"kind": k, "value": round(value - 0.5, 4)}
            for k in (
                "mastery-gain",
                "goal-progress",
                "retention",
                "productive-engagement",
                "learner-agency",
                "regulation-recovery",
            )
        ]
    fx = release_policy_log(tmp_path / "leak", rows=rows)
    log = load_fixture_log(fx)
    composed = compose_events(log.events, synthetic_reward_config())
    probe = future_feature_probe(composed, [e.reward for e in composed])
    assert "mastery" in probe["flagged"]
    with pytest.raises(TrainingRefused, match="future-feature-suspected:mastery"):
        train_policy(
            log, synthetic_reward_config(), fast_config(), tmp_path / "run", keyring=KEYRING
        )


def test_split_refuses_a_log_without_a_behaviour_policy(world):
    log: PolicyLog = world["log"]
    rows = [{**r, "selectionMethod": "learner-choice"} for r in synthetic_policy_rows(n=20)]
    descriptive = PolicyLog(
        events=[event_from_dict(r) for r in rows],
        contract=log.contract,
        release_id="x",
        dataset_manifest_digest=log.dataset_manifest_digest,
        release_manifest_digest=log.release_manifest_digest,
        data_origin="synthetic",
    )
    assert descriptive.ope_admissible_events == []
    with pytest.raises(TrainingRefused, match="no-ope-admissible-rows"):
        split_log(descriptive, fast_config())
    train, eval_events, report = split_log(log, fast_config())
    assert {e.learner_key for e in train}.isdisjoint({e.learner_key for e in eval_events})
    assert max(e.decided_at for e in train) < min(e.decided_at for e in eval_events)
    assert report.train_events == len(train) and report.eval_events == len(eval_events)
    assert all(e.planner_version == PLANNER_VERSION for e in train)
