"""GL-A7-5 remainder (WS6) — the ranker PROMOTION workflow.

Invariants under test: the scorecard pins the exact outcome dataset and
re-derives every claim (split, tenants, agreement) itself; single-tenant
or thin datasets HOLD; a no-uplift artifact HOLDs; the verdict tops out at
promote_to_canary (never "serve"); the scorecard is deterministic and
content-addressed.
"""

import json

from aivo_ml.policy import (
    PolicyCandidate,
    PolicyEvent,
    PromotionThresholds,
    dataset_digest,
    evaluate_promotion,
    train_policy_ranker,
)

# Thresholds sized for compact test logs; every value still recorded on
# the scorecard, so the bar a verdict cleared stays auditable.
TEST_BAR = PromotionThresholds(
    min_eval_events=10,
    min_train_events=100,
    min_snips_uplift=0.02,
    max_ece=0.35,
    min_agreement=0.30,
    min_tenants=3,
    max_single_tenant_share=0.60,
)


def _event(i, tenant, learner, chosen, reward, informativeness_by_skill, propensity=0.5):
    candidates = tuple(
        PolicyCandidate(
            skill_id=skill,
            features={"informativeness": info, "recency": 0.0, "barriers": 0.0},
        )
        for skill, info in informativeness_by_skill.items()
    )
    return PolicyEvent(
        decision_id=f"d-{i:05d}",
        tenant_key=tenant,
        learner_key=learner,
        decided_at=f"2026-07-{(i // 1440) + 1:02d}T{(i // 60) % 24:02d}:{i % 60:02d}:00Z",
        candidates=candidates,
        chosen_skill_id=chosen,
        propensity=propensity,
        reward=reward,
    )


def _log(n=600, tenants=("t-1", "t-2", "t-3")):
    """Choosing the informative skill yields reward; behavior is right half
    the time; learners consecutive; tenants round-robin (balanced)."""
    events = []
    for i in range(n):
        skills = {"skill-a": 0.9 if i % 2 == 0 else 0.1, "skill-b": 0.1 if i % 2 == 0 else 0.9}
        best = max(skills, key=lambda s: skills[s])
        worst = min(skills, key=lambda s: skills[s])
        chosen = best if i % 2 == 0 else worst
        reward = 1.0 if chosen == best else 0.0
        events.append(
            _event(i, tenants[(i // 4) % len(tenants)], f"learner-{i // 4}", chosen, reward, skills)
        )
    return events


def test_healthy_artifact_promotes_to_canary_and_never_beyond():
    events = _log()
    artifact = train_policy_ranker(events)
    card = evaluate_promotion(artifact, events, TEST_BAR)
    failed = [c.check_id for c in card.checks if not c.passed]
    assert card.verdict == "promote_to_canary", failed
    # The workflow's ceiling: canary eligibility, never serving authority.
    assert card.verdict != "serve"
    assert card.agreement is not None
    assert card.agreement["holdoutEvents"] > 0
    assert 0.0 <= card.agreement["agreementRate"] <= 1.0
    # Exact dataset pin.
    assert card.dataset_digest == dataset_digest(events)
    assert card.dataset_events == len(events)


def test_single_tenant_dataset_holds():
    events = _log(tenants=("t-only",))
    artifact = train_policy_ranker(events)
    card = evaluate_promotion(artifact, events, TEST_BAR)
    assert card.verdict == "hold"
    failed = {c.check_id for c in card.checks if not c.passed}
    assert "tenant_diversity" in failed


def test_thin_dataset_holds_on_volume():
    events = _log(n=120)
    artifact = train_policy_ranker(events)
    card = evaluate_promotion(artifact, events, TEST_BAR)
    assert card.verdict == "hold"
    failed = {c.check_id for c in card.checks if not c.passed}
    assert "train_volume" in failed


def test_no_uplift_artifact_holds():
    events = _log()
    # A vanishing learning rate leaves the weights ~zero: the "trained"
    # policy is the uniform tiebreak and SNIPS cannot beat behavior by the
    # margin.
    from aivo_ml.policy import RankerTrainingConfig

    flat = train_policy_ranker(events, RankerTrainingConfig(learning_rate=1e-12))
    card = evaluate_promotion(flat, events, TEST_BAR)
    assert card.verdict == "hold"
    failed = {c.check_id for c in card.checks if not c.passed}
    assert "snips_uplift" in failed


def test_dataset_swap_is_visible_and_fails_split_reproduction():
    events = _log()
    artifact = train_policy_ranker(events)
    other = _log(n=480)
    card = evaluate_promotion(artifact, other, TEST_BAR)
    assert card.dataset_digest != dataset_digest(events)
    failed = {c.check_id for c in card.checks if not c.passed}
    assert "temporal_holdout_reproducible" in failed
    assert card.verdict == "hold"


def test_constant_reward_column_is_refused_as_broken_extract():
    events = [
        _event(
            i,
            f"t-{i % 3 + 1}",
            f"learner-{i // 4}",
            "skill-a",
            0.5,
            {"skill-a": 0.9, "skill-b": 0.1},
        )
        for i in range(600)
    ]
    artifact = train_policy_ranker(events)
    card = evaluate_promotion(artifact, events, TEST_BAR)
    assert card.verdict == "hold"
    failed = {c.check_id for c in card.checks if not c.passed}
    assert "reward_signal_varies" in failed


def test_scorecard_is_deterministic_content_addressed_and_saves(tmp_path):
    events = _log()
    artifact = train_policy_ranker(events)
    a = evaluate_promotion(artifact, events, TEST_BAR)
    b = evaluate_promotion(artifact, events, TEST_BAR)
    assert a.to_dict() == b.to_dict()
    assert a.digest == b.digest

    out = tmp_path / "scorecard.json"
    a.save(out)
    saved = json.loads(out.read_text())
    assert saved["kind"] == "aivo-policy-ranker-promotion/1.0.0"
    assert saved["scorecardDigest"] == a.digest
    assert saved["verdict"] in ("promote_to_canary", "hold")
    # Every check carries its observed value and the bar it was held to.
    assert all({"check_id", "passed", "observed", "threshold"} <= set(c) for c in saved["checks"])
