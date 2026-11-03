"""GL-A6-1 remainder — Python side of the LearnerSkillState codec parity.

Pins ``mastery_svc.codecs`` against BOTH truth sources:

  1. the frozen contract artifact
     (``packages/aivo-intelligence-contracts/schemas/LearnerSkillState.schema.json``):
     decoded states must satisfy required/enum/additionalProperties, and the
     twin subject/trend vocabularies must equal the schema's enums exactly;
  2. the exact fixture values the TS codec test uses
     (``learnerSkillStateFixture`` in fixtures.ts) so the two languages'
     round-trips can never drift apart silently.

Plus the producing-side pin: the live wire route now encodes via
``mastery_wire_from_row``, so the encoder's shape is asserted here too.
"""
import json
import math
from pathlib import Path
from types import SimpleNamespace
from typing import ClassVar

from mastery_svc.codecs import (
    KNOWN_TRENDS,
    SUBJECT_IDS,
    canonicalize_subject,
    checkpoint_from_learner_skill_state,
    checkpoint_has_independent_estimate,
    learner_skill_state_from_checkpoint,
    learner_skill_state_from_mastery_wire,
    mastery_wire_from_row,
)

SCHEMAS = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "aivo-intelligence-contracts"
    / "schemas"
)


def _contract() -> dict:
    doc = json.loads((SCHEMAS / "LearnerSkillState.schema.json").read_text())
    return doc["definitions"]["LearnerSkillState"]


def _assert_contract_valid(state: dict) -> None:
    contract = _contract()
    # additionalProperties: false — no keys beyond the contract's.
    assert set(state) <= set(contract["properties"]), set(state) - set(contract["properties"])
    assert set(contract["required"]) <= set(state), set(contract["required"]) - set(state)
    assert state["subjectId"] in contract["properties"]["subjectId"]["enum"]
    assert state["trend"] in contract["properties"]["trend"]["enum"]
    assert 0.0 <= state["pMastery"] <= 1.0
    for key in ("nObs", "independentObs", "supportedObs", "accessBarrierCount"):
        assert isinstance(state[key], int) and state[key] >= 0


# The EXACT fixture the TS codec test round-trips (fixtures.ts
# learnerSkillStateFixture) — twin literal, kept in lockstep by this test.
TS_FIXTURE = {
    "tenantId": "ten_district_0114",
    "learnerId": "lrn_01hzy2xq77",
    "subjectId": "math",
    "skillId": "ccss.math.4.nf.a.1",
    "pMastery": 0.71,
    "theta": 0.8954,
    "pInit": 0.35,
    "nObs": 17,
    "independentObs": 14,
    "supportedObs": 3,
    "accessBarrierCount": 1,
    "lastIndependentAt": "2026-07-14T09:32:41Z",
    "lastSupportedAt": "2026-07-10T15:04:22Z",
    "uncertainty": 0.2138,
    "masteredIndependently": False,
    "masteredWithSupport": True,
    "trend": "rising",
    "recentP": [0.58, 0.62, 0.66, 0.69, 0.71],
    "modelVersion": "bkt-v1",
    "calibrationVersion": "bkt-v1-cal-2026-07",
    "observedStateVersion": 42,
    "computedAt": "2026-07-14T09:32:45Z",
}


class TestVocabularyParity:
    def test_subject_ids_match_schema_enum(self):
        enum = _contract()["properties"]["subjectId"]["enum"]
        assert list(SUBJECT_IDS) == enum

    def test_trends_match_schema_enum(self):
        enum = _contract()["properties"]["trend"]["enum"]
        assert list(KNOWN_TRENDS) == enum

    def test_fixture_is_schema_valid_as_written(self):
        _assert_contract_valid(TS_FIXTURE)


class TestMasteryWireCodec:
    def test_decodes_live_wire_into_contract_valid_state(self):
        state = learner_skill_state_from_mastery_wire(
            learner_id="lrn_1",
            skill_id="ccss.math.4.nf.a.1",
            wire={
                "p": 0.7,
                "theta": 0.85,
                "trend": "rising",
                "n_obs": 12,
                "subject": "math",
                "recent_p": [0.6, 0.7],
            },
            tenant_id="ten_1",
            computed_at="2026-07-14T09:00:00Z",
        )
        assert state is not None
        _assert_contract_valid(state)
        assert state["trend"] == "rising"

    def test_canonicalizes_legacy_subjects_and_refuses_unknown(self):
        ela = learner_skill_state_from_mastery_wire(
            learner_id="l",
            skill_id="s",
            wire={"p": 0.5, "theta": 0, "trend": "stable", "n_obs": 1, "subject": "ela"},
            computed_at="2026-07-14T09:00:00Z",
        )
        assert ela is not None and ela["subjectId"] == "reading"
        unknown = learner_skill_state_from_mastery_wire(
            learner_id="l",
            skill_id="s",
            wire={"p": 0.5, "theta": 0, "trend": "stable", "n_obs": 1, "subject": "basket-weaving"},
            computed_at="2026-07-14T09:00:00Z",
        )
        assert unknown is None

    def test_never_invents_an_unknown_trend(self):
        state = learner_skill_state_from_mastery_wire(
            learner_id="l",
            skill_id="s",
            wire={"p": 0.5, "theta": 0, "trend": "sideways", "n_obs": 1, "subject": "math"},
            computed_at="2026-07-14T09:00:00Z",
        )
        assert state is not None and state["trend"] == "unknown"

    def test_wire_encoder_shape_matches_the_ts_decoders_expectation(self):
        row = SimpleNamespace(
            p_mastery=0.71239,
            theta=0.89544,
            last_trend="rising",
            n_obs=17,
            subject="math",
            recent_p=[0.58, 0.62],
        )
        wire = mastery_wire_from_row(row)
        assert wire == {
            "p": 0.7124,
            "theta": 0.8954,
            "trend": "rising",
            "n_obs": 17,
            "subject": "math",
            "recent_p": [0.58, 0.62],
        }
        # Encode → decode is contract-valid end to end.
        state = learner_skill_state_from_mastery_wire(
            learner_id="l", skill_id="s", wire=wire, computed_at="2026-07-14T09:00:00Z"
        )
        assert state is not None
        _assert_contract_valid(state)


class TestCheckpointCodec:
    def test_round_trips_channel_tallies_and_barrier_count(self):
        # Same assertions the TS test makes over the shared fixture.
        compact = checkpoint_from_learner_skill_state(TS_FIXTURE)
        assert compact == {
            "p": TS_FIXTURE["pMastery"],
            "n": TS_FIXTURE["nObs"],
            "independent": TS_FIXTURE["independentObs"],
            "supported": TS_FIXTURE["supportedObs"],
            "trend": TS_FIXTURE["trend"],
            "barrier": TS_FIXTURE["accessBarrierCount"],
            "uncertainty": TS_FIXTURE["uncertainty"],
        }
        back = learner_skill_state_from_checkpoint(
            learner_id=TS_FIXTURE["learnerId"],
            subject_id=TS_FIXTURE["subjectId"],
            skill_id=TS_FIXTURE["skillId"],
            compact=compact,
            observed_state_version=42,
            computed_at=TS_FIXTURE["computedAt"],
        )
        _assert_contract_valid(back)
        assert back["pMastery"] == TS_FIXTURE["pMastery"]
        assert back["independentObs"] == TS_FIXTURE["independentObs"]
        assert back["accessBarrierCount"] == TS_FIXTURE["accessBarrierCount"]
        assert back["observedStateVersion"] == 42

    def test_logit_matches_the_ts_clamp_exactly(self):
        # Twin of codecs.ts logit(): clamp to [1e-6, 1-1e-6] then log-odds.
        for p in (0.0, 1e-9, 0.25, 0.5, 0.9, 1.0):
            clamped = min(1 - 1e-6, max(1e-6, p))
            expected = math.log(clamped / (1 - clamped))
            back = learner_skill_state_from_checkpoint(
                learner_id="l",
                subject_id="math",
                skill_id="s",
                compact={
                    "p": p,
                    "n": 1,
                    "independent": 1,
                    "supported": 0,
                    "trend": "stable",
                    "barrier": 0,
                },
                observed_state_version=1,
                computed_at="2026-07-14T09:00:00Z",
            )
            assert back["theta"] == expected
            assert math.isfinite(back["theta"])


class TestCheckpointNoIndependentEstimate:
    """E4 — the Main Brain monitor writes ``p: None`` for a lesson-evidence
    skill with no independent session (supported / barrier-only evidence is
    not an ability of zero). Twin of the TS codec test: the decoder accepts
    it, never crashes, and never coerces it into a zero posterior."""

    BASE: ClassVar[dict[str, object]] = {
        "n": 4,
        "independent": 0,
        "supported": 3,
        "trend": "stable",
        "barrier": 1,
        "uncertainty": None,
    }

    def _decode(self, p):
        return learner_skill_state_from_checkpoint(
            learner_id="lrn_1",
            subject_id="math",
            skill_id="ccss.math.4.nf.a.1",
            compact={**self.BASE, "p": p},
            observed_state_version=7,
            computed_at="2026-11-03T09:00:00Z",
        )

    def test_null_p_decodes_to_no_canonical_posterior(self):
        assert self._decode(None) is None

    def test_a_real_zero_estimate_stays_zero(self):
        zero = self._decode(0.0)
        assert zero is not None
        assert zero["pMastery"] == 0.0
        _assert_contract_valid(zero)

    def test_has_independent_estimate(self):
        assert checkpoint_has_independent_estimate({**self.BASE, "p": None}) is False
        assert checkpoint_has_independent_estimate({**self.BASE, "p": 0.0}) is True
        assert checkpoint_has_independent_estimate({**self.BASE, "p": 0.62}) is True


class TestSubjectCanonicalization:
    def test_all_ts_aliases_resolve_identically(self):
        # Twin literal of vocabulary.ts LEGACY_SUBJECT_ALIASES.
        expectations = {
            "ela": "reading",
            "english": "reading",
            "sel": "social",
            "social_studies": "social-studies",
            "life-skills": "life",
            "life_skills": "life",
            "executive_function": "executive-function",
            "pe_health": "physical-education",
            "pe": "physical-education",
            "world_languages": "world-languages",
            "stem_engineering": "engineering",
            "creative_arts": "art",
            "mathematics": "math",
        }
        for raw, canonical in expectations.items():
            assert canonicalize_subject(raw) == canonical, raw
        # Canonical ids pass through; case/whitespace are normalized;
        # kebab-case variants of snake aliases resolve too (TS parity).
        assert canonicalize_subject("math") == "math"
        assert canonicalize_subject("  Math ") == "math"
        assert canonicalize_subject("social-studies") == "social-studies"
        assert canonicalize_subject("pe-health") == "physical-education"
        assert canonicalize_subject("") is None
        assert canonicalize_subject(None) is None
        assert canonicalize_subject("underwater-basket-weaving") is None
