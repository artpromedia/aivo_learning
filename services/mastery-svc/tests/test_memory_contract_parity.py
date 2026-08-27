"""Workstream 3 — Python side of the LearnerSkillMemoryState codec parity.

Same mechanism as test_codecs_parity.py (ADR 0042 twin-literal pattern):
pins ``mastery_svc.codecs`` — the PRODUCER of the memory wire form — against
the frozen contract artifact
``packages/aivo-intelligence-contracts/schemas/LearnerSkillMemoryState.schema.json``.

The TS contract lands in a parallel workstream; until its generated schema
artifact exists, these tests SKIP with the artifact named so the gap is
visible, never silently green.
"""
import json
from datetime import datetime
from pathlib import Path

import pytest

from mastery_svc.codecs import (
    RETENTION_STATUSES,
    SUBJECT_IDS,
    learner_skill_memory_state_wire,
)
from mastery_svc.services import retention

SCHEMA_PATH = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "aivo-intelligence-contracts"
    / "schemas"
    / "LearnerSkillMemoryState.schema.json"
)


def _contract() -> dict:
    if not SCHEMA_PATH.exists():
        pytest.skip(
            "contract artifact not generated yet: "
            "packages/aivo-intelligence-contracts/schemas/"
            "LearnerSkillMemoryState.schema.json "
            "(landing with the parallel contracts workstream; run its "
            "schemas:generate once the TS contract merges)"
        )
    doc = json.loads(SCHEMA_PATH.read_text())
    return doc["definitions"]["LearnerSkillMemoryState"]


# The EXACT fixture the TS side round-trips (fixtures.ts
# learnerSkillMemoryStateFixture) — twin literal, kept in lockstep by this
# test. Its version strings are fixture VALUES (a sample instance), not the
# versions this engine stamps at runtime.
TS_MEMORY_FIXTURE = {
    "tenantId": "ten_district_0114",
    "learnerId": "lrn_01hzy2xq77",
    "subjectId": "math",
    "skillId": "ccss.math.4.nf.a.1",
    "pMastery": 0.71,
    "pCorrectNext": 0.68,
    "pRetention": {"horizonDays": 7, "probability": 0.62},
    "uncertainty": 0.2138,
    "memoryStabilityDays": 4.5,
    "forgettingRate": 0.11,
    "retentionStatus": "scheduled",
    "lastIndependentRetrievalAt": "2026-07-14T09:32:41Z",
    "lastSupportedRetrievalAt": "2026-07-10T15:04:22Z",
    "lastDelayedProbeAt": None,
    "nextReviewAt": "2026-07-18T09:00:00Z",
    "reviewPriority": 0.74,
    "independentObs": 14,
    "supportedObs": 3,
    "barrierCount": 1,
    "modelVersion": "bkt-v1",
    "calibrationVersion": "bkt-v1-cal-2026-07",
    "policyVersion": "review-scheduler/1",
    "observedStateVersion": 42,
    "computedAt": "2026-07-14T09:32:45Z",
}


def _example_state() -> dict:
    """A representative encoder output (retained skill, full estimates)."""
    state = learner_skill_memory_state_wire(
        tenant_id="ten_district_0114",
        learner_id="lrn_01hzy2xq77",
        skill_id="ccss.math.4.nf.a.1",
        subject="math",
        p_mastery=0.71,
        p_correct_next=0.6832,
        p_retention={"horizonDays": 7, "probability": 0.4066},
        uncertainty=0.2138,
        memory_stability_days=3.0,
        forgetting_rate=0.3333,
        retention_status="retained",
        last_independent_retrieval_at=datetime(2026, 7, 14, 9, 32, 41),
        last_supported_retrieval_at=datetime(2026, 7, 10, 15, 4, 22),
        last_delayed_probe_at=datetime(2026, 7, 14, 9, 32, 41),
        next_review_at=datetime(2026, 7, 21, 21, 32, 41),
        review_priority=0.312,
        independent_obs=14,
        supported_obs=3,
        barrier_count=1,
        model_version=retention.MEMORY_MODEL_VERSION,
        calibration_version=retention.MEMORY_CALIBRATION_VERSION,
        policy_version=retention.POLICY_VERSION,
        observed_state_version=42,
        computed_at=datetime(2026, 7, 14, 9, 32, 45),
    )
    assert state is not None
    return state


def _honest_nulls_state() -> dict:
    """The insufficient-evidence shape — every estimate honestly null."""
    state = learner_skill_memory_state_wire(
        tenant_id="ten_district_0114",
        learner_id="lrn_01hzy2xq77",
        skill_id="ccss.math.4.nf.a.1",
        subject="math",
        p_mastery=0.31,
        p_correct_next=None,
        p_retention=None,
        uncertainty=None,
        memory_stability_days=None,
        forgetting_rate=None,
        retention_status="insufficient-evidence",
        model_version=retention.MEMORY_MODEL_VERSION,
        calibration_version=None,
        policy_version=retention.POLICY_VERSION,
        observed_state_version=0,
        computed_at="2026-07-14T09:32:45Z",
    )
    assert state is not None
    return state


class TestVocabularyParity:
    def test_retention_statuses_match_schema_enum(self):
        enum = _contract()["properties"]["retentionStatus"]["enum"]
        assert list(RETENTION_STATUSES) == enum

    def test_subject_ids_match_schema_enum(self):
        enum = _contract()["properties"]["subjectId"]["enum"]
        assert list(SUBJECT_IDS) == enum


class TestEncoderContractValidity:
    def _assert_contract_valid(self, state: dict) -> None:
        contract = _contract()
        # additionalProperties: false — no keys beyond the contract's.
        assert set(state) <= set(contract["properties"]), (
            set(state) - set(contract["properties"])
        )
        assert set(contract["required"]) <= set(state), (
            set(contract["required"]) - set(state)
        )
        assert state["subjectId"] in contract["properties"]["subjectId"]["enum"]
        assert state["retentionStatus"] in contract["properties"]["retentionStatus"]["enum"]
        assert 0.0 <= state["pMastery"] <= 1.0
        for key in ("independentObs", "supportedObs", "barrierCount"):
            assert isinstance(state[key], int) and state[key] >= 0
        if state["pRetention"] is not None:
            assert set(state["pRetention"]) == {"horizonDays", "probability"}
            assert 0.0 <= state["pRetention"]["probability"] <= 1.0

    def test_full_state_is_contract_valid(self):
        self._assert_contract_valid(_example_state())

    def test_honest_nulls_state_is_contract_valid(self):
        self._assert_contract_valid(_honest_nulls_state())

    def test_ts_fixture_is_schema_valid_as_written(self):
        self._assert_contract_valid(TS_MEMORY_FIXTURE)

    def test_encoder_reproduces_the_ts_fixture_exactly(self):
        # Byte-for-byte round trip of the shared fixture through the Python
        # encoder — the lockstep pin between the two languages.
        state = learner_skill_memory_state_wire(
            tenant_id=TS_MEMORY_FIXTURE["tenantId"],
            learner_id=TS_MEMORY_FIXTURE["learnerId"],
            skill_id=TS_MEMORY_FIXTURE["skillId"],
            subject=TS_MEMORY_FIXTURE["subjectId"],
            p_mastery=TS_MEMORY_FIXTURE["pMastery"],
            p_correct_next=TS_MEMORY_FIXTURE["pCorrectNext"],
            p_retention=TS_MEMORY_FIXTURE["pRetention"],
            uncertainty=TS_MEMORY_FIXTURE["uncertainty"],
            memory_stability_days=TS_MEMORY_FIXTURE["memoryStabilityDays"],
            forgetting_rate=TS_MEMORY_FIXTURE["forgettingRate"],
            retention_status=TS_MEMORY_FIXTURE["retentionStatus"],
            last_independent_retrieval_at=TS_MEMORY_FIXTURE["lastIndependentRetrievalAt"],
            last_supported_retrieval_at=TS_MEMORY_FIXTURE["lastSupportedRetrievalAt"],
            last_delayed_probe_at=TS_MEMORY_FIXTURE["lastDelayedProbeAt"],
            next_review_at=TS_MEMORY_FIXTURE["nextReviewAt"],
            review_priority=TS_MEMORY_FIXTURE["reviewPriority"],
            independent_obs=TS_MEMORY_FIXTURE["independentObs"],
            supported_obs=TS_MEMORY_FIXTURE["supportedObs"],
            barrier_count=TS_MEMORY_FIXTURE["barrierCount"],
            model_version=TS_MEMORY_FIXTURE["modelVersion"],
            calibration_version=TS_MEMORY_FIXTURE["calibrationVersion"],
            policy_version=TS_MEMORY_FIXTURE["policyVersion"],
            observed_state_version=TS_MEMORY_FIXTURE["observedStateVersion"],
            computed_at=TS_MEMORY_FIXTURE["computedAt"],
        )
        assert state == TS_MEMORY_FIXTURE


class TestCodecHonesty:
    """These do NOT need the artifact — the encoder's own honesty rules."""

    def test_unknown_subject_returns_none_never_guessed(self):
        state = learner_skill_memory_state_wire(
            learner_id="l",
            skill_id="s",
            subject="basket-weaving",
            p_mastery=0.5,
            p_correct_next=None,
            p_retention=None,
            uncertainty=None,
            memory_stability_days=None,
            forgetting_rate=None,
            retention_status="unverified",
            model_version="deterministic-curve-v1",
            calibration_version=None,
            policy_version="mastery-retention-v1",
            observed_state_version=0,
            computed_at="2026-07-14T09:00:00Z",
        )
        assert state is None

    def test_unknown_retention_status_raises_closed_vocabulary(self):
        with pytest.raises(ValueError):
            learner_skill_memory_state_wire(
                learner_id="l",
                skill_id="s",
                subject="math",
                p_mastery=0.5,
                p_correct_next=None,
                p_retention=None,
                uncertainty=None,
                memory_stability_days=None,
                forgetting_rate=None,
                retention_status="definitely-remembered",
                model_version="deterministic-curve-v1",
                calibration_version=None,
                policy_version="mastery-retention-v1",
                observed_state_version=0,
                computed_at="2026-07-14T09:00:00Z",
            )

    def test_timestamps_encode_rfc3339_z(self):
        state = _example_state()
        assert state["computedAt"] == "2026-07-14T09:32:45Z"
        assert state["lastIndependentRetrievalAt"] == "2026-07-14T09:32:41Z"
        assert state["nextReviewAt"] == "2026-07-21T21:32:41Z"

    def test_mastery_and_next_correct_stay_separate_fields(self):
        state = _example_state()
        assert state["pMastery"] == 0.71
        assert state["pCorrectNext"] == 0.6832
        assert state["pMastery"] != state["pCorrectNext"]
