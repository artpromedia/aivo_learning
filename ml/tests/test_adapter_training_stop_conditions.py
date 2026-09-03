"""CC-30 — every stop / rollback condition as a pure, unit-tested decision."""

from __future__ import annotations

import math

import pytest

from aivo_ml.checkpoints import CheckpointDigestMismatch
from aivo_ml.training.stop_conditions import (
    ACTION_FOR_KIND,
    QUARANTINE_KINDS,
    STOP_KINDS,
    ExternalSignals,
    StopDecision,
    StopMonitor,
    StopPolicy,
    estimate_cost_usd,
)


def _monitor(**policy) -> StopMonitor:
    return StopMonitor(StopPolicy(**policy))


def test_every_kind_has_a_prescribed_action_and_quarantine_is_not_downgradable():
    assert set(ACTION_FOR_KIND) == set(STOP_KINDS)
    for kind in STOP_KINDS:
        decision = StopDecision(kind=kind, reason="r", step=1)
        assert decision.action == ACTION_FOR_KIND[kind]
        assert decision.quarantine == (kind in QUARANTINE_KINDS)
    assert StopDecision("contamination_discovered", "r", 1).quarantine
    assert StopDecision("rights_revoked", "r", 1).quarantine
    with pytest.raises(ValueError, match="unknown stop kind"):
        StopDecision("meteor", "r", 1)
    with pytest.raises(ValueError, match="unknown stop action"):
        StopDecision("oom", "r", 1, action="carry-on")


def test_policy_validation_refuses_unenforceable_ceilings():
    assert StopPolicy().validate() == []
    bad = StopPolicy(divergence_factor=1.0, divergence_patience=0, spend_ceiling_usd=10.0)
    issues = bad.validate()
    assert "divergence_factor must be > 1" in issues
    assert "divergence_patience must be positive" in issues
    assert any("needs a positive hourly_rate_usd" in i for i in issues)
    with pytest.raises(ValueError, match="invalid stop policy"):
        StopMonitor(bad)
    round_trip = StopPolicy.from_dict(
        StopPolicy(spend_ceiling_usd=5, hourly_rate_usd=2.5).to_dict()
    )
    assert round_trip.spend_ceiling_usd == 5 and round_trip.hourly_rate_usd == 2.5


def test_nan_and_inf_loss_or_gradient_stop_with_rollback():
    monitor = _monitor()
    decision = monitor.observe_train_step(3, float("nan"), 1.0)
    assert decision and decision.kind == "nan_inf"
    assert decision.action == "rollback_to_last_verified_checkpoint"
    assert _monitor().observe_train_step(0, 1.0, math.inf).kind == "nan_inf"
    assert _monitor().observe_validation(4, float("inf")).kind == "nan_inf"


def test_divergence_by_factor_patience_and_ceilings():
    factor = _monitor(divergence_factor=2.0, warmup_steps=0)
    assert factor.observe_train_step(0, 1.0, 0.1) is None
    assert factor.observe_train_step(1, 1.5, 0.1) is None
    decision = factor.observe_train_step(2, 2.5, 0.1)
    assert decision and decision.kind == "divergence" and "2.0x the best" in decision.reason

    patience = _monitor(divergence_patience=3, divergence_factor=100.0, warmup_steps=0)
    assert patience.observe_train_step(0, 1.0) is None
    assert patience.observe_train_step(1, 1.1) is None
    assert patience.observe_train_step(2, 1.2) is None
    decision = patience.observe_train_step(3, 1.3)
    assert decision and "3 consecutive steps" in decision.reason
    assert _monitor(loss_ceiling=5.0).observe_train_step(0, 9.0).kind == "divergence"
    assert _monitor(grad_norm_ceiling=2.0).observe_train_step(0, 1.0, 3.0).kind == "divergence"
    # Warmup steps are not judged for factor/patience (the loss is noisy early).
    warm = _monitor(divergence_factor=2.0, warmup_steps=5)
    assert warm.observe_train_step(0, 1.0) is None
    assert warm.observe_train_step(1, 9.0) is None


def test_quality_collapse_on_validation_loss_and_quality_floor():
    monitor = _monitor(quality_collapse_factor=1.5)
    assert monitor.observe_validation(5, 2.0) is None
    assert monitor.observe_validation(10, 2.5) is None
    decision = monitor.observe_validation(15, 3.5)
    assert decision and decision.kind == "quality_collapse"
    assert decision.action == "rollback_to_last_verified_checkpoint"
    floor = _monitor(quality_floor=0.6)
    assert floor.observe_validation(5, 1.0, quality_score=0.7) is None
    assert floor.observe_validation(10, 1.0, quality_score=0.5).kind == "quality_collapse"


def test_external_contamination_and_rights_signals_quarantine():
    flags = {"contamination": None, "rights": None}
    monitor = StopMonitor(
        StopPolicy(),
        ExternalSignals(
            contamination=lambda: flags["contamination"], rights_revocation=lambda: flags["rights"]
        ),
    )
    assert monitor.poll_external(1) is None
    flags["contamination"] = "holdout item h-12 found in shard train-00003"
    decision = monitor.poll_external(2)
    assert decision and decision.kind == "contamination_discovered" and decision.quarantine
    assert decision.action == "stop_and_quarantine"
    flags["contamination"] = None
    flags["rights"] = "source src-9 revoked 2026-09-02"
    decision = monitor.poll_external(3)
    assert decision and decision.kind == "rights_revoked" and decision.quarantine
    assert monitor.to_dict()["signals"] == {
        "contaminationSignalWired": True,
        "rightsRevocationSignalWired": True,
    }


def test_spend_and_wall_time_ceilings():
    assert estimate_cost_usd(3600, 2.5) == 2.5
    assert estimate_cost_usd(-1, 2.5) == 0.0
    monitor = _monitor(spend_ceiling_usd=1.0, hourly_rate_usd=2.5)
    assert monitor.observe_resources(1, 600) is None  # 0.4167 USD
    decision = monitor.observe_resources(2, 1500)  # 1.04 USD
    assert (
        decision and decision.kind == "spend_ceiling" and decision.action == "stop_and_checkpoint"
    )
    wall = _monitor(max_wall_seconds=100)
    assert wall.observe_resources(1, 99) is None
    assert wall.observe_resources(2, 100).kind == "wall_time_ceiling"


def test_oom_and_checkpoint_corruption_are_classified_everything_else_is_a_failure():
    torch = pytest.importorskip("torch")
    monitor = _monitor()
    oom = monitor.classify_exception(torch.cuda.OutOfMemoryError("CUDA out of memory"), 4)
    assert oom and oom.kind == "oom" and oom.action == "stop_and_checkpoint"
    assert monitor.classify_exception(RuntimeError("CUDA error: out of memory"), 4).kind == "oom"
    assert monitor.classify_exception(MemoryError(), 4).kind == "oom"
    corrupt = monitor.classify_exception(CheckpointDigestMismatch("checkpoint-digest-mismatch"), 5)
    assert corrupt and corrupt.kind == "checkpoint_corruption"
    assert corrupt.action == "rollback_to_last_verified_checkpoint"
    assert monitor.classify_exception(ValueError("bad batch"), 6) is None
    assert monitor.checkpoint_corrupt(7, "write-back drift").kind == "checkpoint_corruption"
    assert [d.kind for d in monitor.decisions] == [
        "oom",
        "oom",
        "oom",
        "checkpoint_corruption",
        "checkpoint_corruption",
    ]
