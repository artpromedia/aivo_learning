"""MTO Phase 9 — the aivo-policy ranker trainer.

The invariants under test: sensitive attributes cannot enter (allowlist +
denylist, fail closed), splits are temporally leakage-safe and
learner-disjoint, training actually learns a reward-driving signal, OPE
compares against the logged behavior honestly, and the artifact is
content-addressed and tamper-refusing.
"""

import json

import pytest

from aivo_ml.policy import (
    PolicyCandidate,
    PolicyEvent,
    RankerTrainingConfig,
    TrainedPolicyRanker,
    load_policy_events,
    temporal_split,
    train_policy_ranker,
    validate_event,
)
from aivo_ml.policy.dataset import PolicyDatasetRejected


def _event(i, learner, chosen, reward, informativeness_by_skill, propensity=0.5):
    candidates = tuple(
        PolicyCandidate(
            skill_id=skill,
            features={"informativeness": info, "recency": 0.0, "barriers": 0.0},
        )
        for skill, info in informativeness_by_skill.items()
    )
    # Monotonic in i, so the temporal split's ordering matches event order.
    return PolicyEvent(
        decision_id=f"d-{i:04d}",
        tenant_key="t-1",
        learner_key=learner,
        decided_at=f"2026-07-{(i // 1440) + 1:02d}T{(i // 60) % 24:02d}:{i % 60:02d}:00Z",
        candidates=candidates,
        chosen_skill_id=chosen,
        propensity=propensity,
        reward=reward,
    )


def _synthetic_log(n=200):
    """Choosing the more informative skill yields reward; the behavior
    policy picks it only half the time — so learning informativeness beats
    the log. Learners have 4 CONSECUTIVE events each, so a temporal cutoff
    splits learners cleanly (with a straddler at the boundary)."""
    events = []
    for i in range(n):
        skills = {"skill-a": 0.9 if i % 2 == 0 else 0.1, "skill-b": 0.1 if i % 2 == 0 else 0.9}
        best = max(skills, key=lambda s: skills[s])
        worst = min(skills, key=lambda s: skills[s])
        chosen = best if i % 2 == 0 else worst  # behavior is right half the time
        reward = 1.0 if chosen == best else 0.0
        events.append(_event(i, f"learner-{i // 4}", chosen, reward, skills))
    return events


# ── Sensitive attributes fail closed ─────────────────────────────────


def test_sensitive_feature_names_are_refused():
    event = _event(1, "l-1", "skill-a", 1.0, {"skill-a": 0.5, "skill-b": 0.2})
    poisoned = PolicyEvent(
        **{
            **event.__dict__,
            "candidates": (
                PolicyCandidate("skill-a", {"informativeness": 0.5, "iep_status": 1.0}),
                PolicyCandidate("skill-b", {"informativeness": 0.2}),
            ),
        }
    )
    issues = validate_event(poisoned)
    assert any("sensitive-feature-refused:iep_status" in i for i in issues)


def test_unallowlisted_features_are_refused_not_ignored():
    event = _event(1, "l-1", "skill-a", 1.0, {"skill-a": 0.5, "skill-b": 0.2})
    widened = PolicyEvent(
        **{
            **event.__dict__,
            "candidates": (
                PolicyCandidate("skill-a", {"informativeness": 0.5, "clickiness": 3.0}),
                PolicyCandidate("skill-b", {"informativeness": 0.2}),
            ),
        }
    )
    issues = validate_event(widened)
    assert any("feature-not-allowlisted:clickiness" in i for i in issues)


def test_loading_rejects_the_whole_file_on_any_bad_event(tmp_path):
    good = {
        "decisionId": "d-1",
        "tenantKey": "t-1",
        "learnerKey": "l-1",
        "decidedAt": "2026-07-01T00:00:00Z",
        "candidates": [
            {"skillId": "s-a", "features": {"informativeness": 0.5}},
            {"skillId": "s-b", "features": {"informativeness": 0.1}},
        ],
        "chosenSkillId": "s-a",
        "propensity": 1.0,
        "reward": 1.0,
    }
    bad = dict(good, decisionId="d-2", propensity=0.0)
    path = tmp_path / "log.jsonl"
    path.write_text(json.dumps(good) + "\n" + json.dumps(bad) + "\n", encoding="utf-8")
    with pytest.raises(PolicyDatasetRejected):
        load_policy_events(path)
    path.write_text(json.dumps(good) + "\n", encoding="utf-8")
    assert len(load_policy_events(path)) == 1


# ── Splits ───────────────────────────────────────────────────────────


def test_temporal_split_is_leakage_safe_and_learner_disjoint():
    events = _synthetic_log(200)
    # eval_fraction 0.25 puts the cutoff mid-learner (event 150, learner-37
    # spans 148-151), so the learner-disjoint filter has a straddler to drop.
    train, eval_events, report = temporal_split(events, eval_fraction=0.25)
    assert max(e.decided_at for e in train) <= min(e.decided_at for e in eval_events)
    train_learners = {e.learner_key for e in train}
    assert all(e.learner_key not in train_learners for e in eval_events)
    assert report.train_events == len(train)
    assert report.eval_events == len(eval_events)
    assert report.leakage_dropped > 0  # the synthetic log reuses learners


def test_split_refuses_empty_or_degenerate_inputs():
    with pytest.raises(ValueError):
        temporal_split([], 0.2)
    with pytest.raises(ValueError):
        temporal_split(_synthetic_log(10), 1.5)


# ── Training + OPE ───────────────────────────────────────────────────


def test_training_learns_the_reward_driving_feature_and_beats_the_log():
    events = _synthetic_log(400)
    artifact = train_policy_ranker(events, RankerTrainingConfig(epochs=60))
    # The reward-driving feature got a positive weight.
    assert artifact.weights["informativeness"] > 0.1
    # OPE: the learned policy's estimated value beats the logged behavior.
    assert artifact.metrics["snipsValue"] > artifact.metrics["behaviorValue"]
    # Calibration is measured and finite.
    assert 0.0 <= artifact.metrics["ece"] <= 1.0
    # Determinism: same log, same bytes.
    again = train_policy_ranker(events, RankerTrainingConfig(epochs=60))
    assert again.digest() == artifact.digest()
    assert again.version == artifact.version


def test_ranker_ranks_by_learned_score():
    events = _synthetic_log(400)
    artifact = train_policy_ranker(events, RankerTrainingConfig(epochs=60))
    order = artifact.rank(
        [
            {"informativeness": 0.1},
            {"informativeness": 0.9},
        ]
    )
    assert order[0] == 1  # the informative candidate ranks first


# ── Artifact integrity ───────────────────────────────────────────────


def test_artifact_round_trips_and_refuses_tampering(tmp_path):
    artifact = train_policy_ranker(_synthetic_log(120), RankerTrainingConfig(epochs=10))
    path = tmp_path / "ranker.json"
    artifact.save(path)
    loaded = TrainedPolicyRanker.load(path)
    assert loaded.digest() == artifact.digest()
    assert loaded.version.startswith("aivo-policy-ranker/1.0.0+")

    raw = json.loads(path.read_text())
    raw["weights"]["informativeness"] = 99.0  # tamper
    path.write_text(json.dumps(raw), encoding="utf-8")
    with pytest.raises(ValueError, match="digest mismatch"):
        TrainedPolicyRanker.load(path)
