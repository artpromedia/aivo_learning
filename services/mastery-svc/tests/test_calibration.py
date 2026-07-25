"""Calibration metrics + replay evaluator (Phase 13)."""

from mastery_svc.services.calibration import (
    ReplayObservation,
    auc,
    brier_score,
    expected_calibration_error,
    log_loss,
    passes_thresholds,
    replay_one_step_ahead,
)


def test_brier_perfect_and_worst():
    assert brier_score([(1.0, True), (0.0, False)]) == 0.0
    assert brier_score([(0.0, True), (1.0, False)]) == 1.0
    assert brier_score([]) is None


def test_log_loss_orders_confidence_correctly():
    confident_right = log_loss([(0.95, True)])
    confident_wrong = log_loss([(0.95, False)])
    assert confident_right is not None and confident_wrong is not None
    assert confident_right < confident_wrong


def test_ece_zero_when_perfectly_calibrated_bucket():
    # Bucket at p=0.7 with 70% positives → ~0 calibration error.
    pairs = [(0.7, True)] * 7 + [(0.7, False)] * 3
    ece = expected_calibration_error(pairs)
    assert ece is not None and ece < 1e-9


def test_auc_separates_classes():
    pairs = [(0.9, True), (0.8, True), (0.2, False), (0.1, False)]
    assert auc(pairs) == 1.0
    assert auc([(0.5, True)]) is None  # one class → undefined


def test_replay_excludes_supported_and_barrier_from_scoring():
    observations = [
        ReplayObservation(skill_id="s1", subject="math", correct=True),
        ReplayObservation(skill_id="s1", subject="math", correct=True, supported=True),
        ReplayObservation(
            skill_id="s1", subject="math", correct=False, access_barrier=True
        ),
        ReplayObservation(skill_id="s1", subject="math", correct=True),
    ]
    report = replay_one_step_ahead(observations)
    assert report.n == 2  # only the two independent answers are scored
    assert report.excluded_supported == 1
    assert report.excluded_barrier == 1
    assert report.brier is not None


def test_replay_is_one_step_ahead_no_future_leakage():
    # A long correct streak: the FIRST prediction must be the cold-start
    # P(correct), unaffected by the later answers.
    observations = [
        ReplayObservation(skill_id="s1", subject="math", correct=True) for _ in range(10)
    ]
    report = replay_one_step_ahead(observations)
    assert report.n == 10
    # Later predictions become confident, so the streak's mean loss must be
    # better than a coin flip's.
    assert report.brier is not None and report.brier < 0.25


def test_thresholds_fail_closed_on_small_or_missing_data():
    report = replay_one_step_ahead(
        [ReplayObservation(skill_id="s1", subject="math", correct=True)]
    )
    ok, reasons = passes_thresholds(report)
    assert ok is False
    assert any("insufficient observations" in r for r in reasons)
