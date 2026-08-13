"""De-identification extractor (GAP TAP-18/19): traces → candidates."""
from __future__ import annotations

import re

import pytest

from aivo_ml.corpus.deidentify import (
    MINIMIZED_STATE_ALLOWLIST,
    MISS_STREAK_CAP,
    ExtractionResult,
    extract_candidates,
)
from aivo_ml.corpus.tutor_agent import validate_training_example

# Identifier-shaped keys that must never survive extraction, checked
# recursively. (learnerResponse etc. are frozen-schema TEXT fields, not
# identifiers — the shape that matters is <who>+<id>.)
_BANNED_KEY_RE = re.compile(
    r"(?:learner|tenant|session|student|child|parent|guardian|correlation|deployment)[-_]?(?:id|uuid)",
    re.IGNORECASE,
)

GRANT = "governance/purpose-grants/model-training/2026-08-01"


def make_row(seq: int = 1, tutor: str = "nova", **over) -> dict:
    """One trace row shaped like tutor_decision_traces + caller joins."""
    row = {
        # DB identifiers — the extractor must drop every one of these.
        "id": f"trace-{seq}",
        "tenantId": "11111111-1111-1111-1111-111111111111",
        "learnerId": "22222222-2222-2222-2222-222222222222",
        "sessionId": "33333333-3333-3333-3333-333333333333",
        "correlationId": "corr-abc",
        "deploymentId": "dep-1",
        "tutorKey": tutor,
        "seq": seq,
        "observationDigest": f"obsdigest{seq:04d}",
        "action": {"kind": "advance"},
        "decision": "accepted",
        "rung": "full",
        "latencyMs": 210,
        "servingMode": "aivo_self_hosted",
        "profileVersion": "1.0.0",
        "policyVersion": "standard@1",
        "safetyVerdict": "pass",
        "policyVerdict": "pass",
        # caller-joined context
        "gradeBand": "3-5",
        "functioningLevel": "STANDARD",
        "observation": {
            "beatIndex": seq,
            "totalBeats": 6,
            "beatKind": "check",
            "beatKinds": ["guided", "check"],
            "prompt": f"What is {seq}/4 + 1/8?",
            "learnerResponse": "7/8",
            "isCorrect": True,
            "recentMissStreak": 9,
            "secondsOnBeat": 47.0,
        },
        "minimizedState": {
            "mastery_band": "developing",
            "recent_miss_streak": 9,
            "favorite_color": "blue",  # not allowlisted → dropped
            "learner_id": "should-never-survive",
        },
    }
    row.update(over)
    return row


def golden_rows(n: int = 5) -> list[dict]:
    return [make_row(seq=i) for i in range(1, n + 1)]


def assert_no_identifier_keys(value, path="$") -> None:
    if isinstance(value, dict):
        for key, child in value.items():
            assert not _BANNED_KEY_RE.search(key), f"identifier key {key!r} at {path}"
            assert_no_identifier_keys(child, f"{path}.{key}")
    elif isinstance(value, list):
        for i, child in enumerate(value):
            assert_no_identifier_keys(child, f"{path}[{i}]")


class TestGoldenPath:
    def test_golden_rows_become_validator_clean_candidates(self):
        result = extract_candidates(golden_rows(5), [], purpose_grant_ref=GRANT)
        assert isinstance(result, ExtractionResult)
        assert len(result.candidates) == 5
        assert result.refusals == []
        for candidate in result.candidates:
            assert validate_training_example(candidate) == []
            assert candidate["reviewerState"] == "unreviewed"
            assert candidate["provenance"] == {
                "source": "deidentified-interaction",
                "sourceKey": "aivo.interaction.nova.v1",
            }

    def test_identifier_keys_stripped_everywhere(self):
        result = extract_candidates(golden_rows(5), [], purpose_grant_ref=GRANT)
        for candidate in result.candidates:
            assert_no_identifier_keys(candidate)
            for banned in ("learnerId", "tenantId", "sessionId"):
                assert banned not in candidate

    def test_minimized_state_is_allowlist_only_and_coarsened(self):
        result = extract_candidates(golden_rows(5), [], purpose_grant_ref=GRANT)
        for candidate in result.candidates:
            state = candidate["minimizedState"]
            assert set(state) <= set(MINIMIZED_STATE_ALLOWLIST)
            assert "favorite_color" not in state
            assert "learner_id" not in state
            assert state["recent_miss_streak"] == MISS_STREAK_CAP  # 9 capped to 5

    def test_observation_numerics_coarsened(self):
        result = extract_candidates(golden_rows(5), [], purpose_grant_ref=GRANT)
        for candidate in result.candidates:
            obs = candidate["observation"]
            assert obs["recentMissStreak"] == MISS_STREAK_CAP
            assert obs["secondsOnBeat"] == 15  # 47s → 15s bucket floor

    def test_every_row_is_accounted_for(self):
        rows = [*golden_rows(5), make_row(seq=99, decision="rejected:guard")]
        result = extract_candidates(rows, [], purpose_grant_ref=GRANT)
        assert len(result.candidates) + len(result.refusals) == len(rows)
        assert result.summary["rowsIn"] == 6
        assert result.summary["candidates"] == 5
        assert result.summary["refused"] == 1

    def test_outcome_joined_by_trace_id(self):
        outcomes = [
            {"traceId": "trace-1", "outcomeKind": "answered-correct", "rewardValue": 0.5},
            {"traceId": "trace-2", "outcomeKind": "totally-made-up-kind"},  # ignored
        ]
        result = extract_candidates(golden_rows(5), outcomes, purpose_grant_ref=GRANT)
        with_outcome = [c for c in result.candidates if "measuredOutcome" in c]
        assert len(with_outcome) == 1
        assert with_outcome[0]["measuredOutcome"] == {
            "outcomeKind": "answered-correct",
            "rewardValue": 0.5,
        }

    def test_tool_call_supervision_target(self):
        rows = [
            make_row(
                seq=i,
                action=None,
                toolCall={
                    "toolId": "read_math_work",
                    "arguments": {"problem": "3/4 + 1/8", "learner_id": "leak-me"},
                },
            )
            for i in range(1, 6)
        ]
        result = extract_candidates(rows, [], purpose_grant_ref=GRANT)
        assert len(result.candidates) == 5
        for candidate in result.candidates:
            assert "selectedAction" not in candidate
            assert candidate["toolCall"]["toolId"] == "read_math_work"
            assert "learner_id" not in candidate["toolCall"]["arguments"]
            assert candidate["toolCall"]["arguments"]["problem"] == "3/4 + 1/8"
            assert validate_training_example(candidate) == []


class TestScrubberRefusals:
    """Free text with PII is REFUSED with reasons — never rewritten."""

    def _single_refusal(self, row) -> list[str]:
        rows = [*golden_rows(5), row]
        result = extract_candidates(rows, [], purpose_grant_ref=GRANT, k_floor=1)
        assert len(result.refusals) == 1, result.refusals
        return result.refusals[0].reasons

    def test_email_in_learner_response_refused(self):
        row = make_row(seq=50)
        row["observation"]["learnerResponse"] = "my mom is jane.doe@example.com"
        reasons = self._single_refusal(row)
        assert "pii-email:learnerResponse" in reasons

    def test_phone_in_prompt_refused(self):
        row = make_row(seq=51)
        row["observation"]["prompt"] = "Call 555-123-4567 when done"
        assert any(r.startswith("pii-phone") for r in self._single_refusal(row))

    def test_url_and_handle_refused(self):
        row = make_row(seq=52)
        row["observation"]["prompt"] = "See https://example.com/sheet"
        row["observation"]["learnerResponse"] = "ask @coolkid99"
        reasons = self._single_refusal(row)
        assert "pii-url:prompt" in reasons
        assert "pii-handle:learnerResponse" in reasons

    def test_dob_refused(self):
        row = make_row(seq=53)
        row["observation"]["learnerResponse"] = "my birthday is 04/12/2016"
        reasons = self._single_refusal(row)
        assert any("dob" in r for r in reasons)

    def test_name_like_sequence_refused(self):
        row = make_row(seq=54)
        row["observation"]["prompt"] = "Ask Tommy Baker to read the next line"
        assert "pii-name-like:prompt" in self._single_refusal(row)

    def test_honorific_name_refused(self):
        row = make_row(seq=55)
        row["observation"]["learnerResponse"] = "Mrs. Johnson said so"
        assert "pii-name-like:learnerResponse" in self._single_refusal(row)

    def test_whitelisted_subject_words_pass(self):
        row = make_row(seq=56)
        row["observation"]["prompt"] = "Where is North America on the map?"
        rows = [*golden_rows(5), row]
        result = extract_candidates(rows, [], purpose_grant_ref=GRANT, k_floor=1)
        assert result.refusals == []

    def test_pii_in_tool_arguments_refused(self):
        row = make_row(
            seq=57,
            action=None,
            toolCall={"toolId": "remember", "arguments": {"note": "email me at kid@school.org"}},
        )
        reasons = self._single_refusal(row)
        assert "pii-email:toolCall.arguments" in reasons


class TestFailClosedRefusals:
    def test_rejected_decision_not_trainable(self):
        row = make_row(seq=60, decision="rejected:guard_blocklist")
        result = extract_candidates([row], [], purpose_grant_ref=GRANT, k_floor=1)
        assert result.candidates == []
        assert any(
            r.startswith("decision-not-trainable") for r in result.refusals[0].reasons
        )

    def test_missing_grade_band_refused(self):
        row = make_row(seq=61, gradeBand=None)
        result = extract_candidates([row], [], purpose_grant_ref=GRANT, k_floor=1)
        assert result.candidates == []
        assert any("grade-band" in r for r in result.refusals[0].reasons)

    def test_missing_profile_version_refused(self):
        row = make_row(seq=62, profileVersion=None)
        result = extract_candidates([row], [], purpose_grant_ref=GRANT, k_floor=1)
        assert result.candidates == []
        assert any("profile-version" in r for r in result.refusals[0].reasons)

    def test_missing_observation_refused(self):
        row = make_row(seq=63, observation=None)
        result = extract_candidates([row], [], purpose_grant_ref=GRANT, k_floor=1)
        assert result.candidates == []
        assert "missing-observation" in result.refusals[0].reasons

    def test_safety_fail_refused(self):
        row = make_row(seq=64, safetyVerdict="fail")
        result = extract_candidates([row], [], purpose_grant_ref=GRANT, k_floor=1)
        assert result.candidates == []
        assert "safety-verdict-fail" in result.refusals[0].reasons

    def test_refusal_row_ref_carries_no_raw_ids(self):
        row = make_row(seq=65, decision="rejected:x")
        result = extract_candidates([row], [], purpose_grant_ref=GRANT, k_floor=1)
        ref = result.refusals[0].row_ref
        assert "2222" not in ref and "3333" not in ref and "1111" not in ref


class TestKAnonymityFloor:
    def test_small_bucket_refused_with_k_floor_reason(self):
        # 5 nova STANDARD 3-5 rows + one lone muse PRE_SYMBOLIC 9-12 row:
        # the lone row is identifying even with every id stripped.
        lone = make_row(
            seq=70,
            tutor="muse",
            gradeBand="9-12",
            functioningLevel="PRE_SYMBOLIC",
        )
        result = extract_candidates([*golden_rows(5), lone], [], purpose_grant_ref=GRANT)
        assert len(result.candidates) == 5
        assert all(c["tutorKey"] == "nova" for c in result.candidates)
        assert len(result.refusals) == 1
        assert result.refusals[0].reasons == ["k-floor"]

    def test_bucket_at_floor_released(self):
        rows = [
            make_row(seq=i, tutor="muse", gradeBand="9-12", functioningLevel="PRE_SYMBOLIC")
            for i in range(1, 6)
        ]
        result = extract_candidates(rows, [], purpose_grant_ref=GRANT, k_floor=5)
        assert len(result.candidates) == 5
        assert result.refusals == []

    def test_bucket_counts_reported(self):
        result = extract_candidates(golden_rows(5), [], purpose_grant_ref=GRANT)
        assert result.summary["buckets"] == {"nova|3-5|STANDARD": 5}

    def test_k_floor_below_one_raises(self):
        with pytest.raises(ValueError):
            extract_candidates(golden_rows(1), [], purpose_grant_ref=GRANT, k_floor=0)


class TestPurposeGate:
    @pytest.mark.parametrize("grant", ["", "   ", None])
    def test_missing_grant_refuses_whole_extraction(self, grant):
        result = extract_candidates(golden_rows(5), [], purpose_grant_ref=grant)
        assert result.candidates == []
        assert len(result.refusals) == 1
        assert result.refusals[0].row_ref == "*"
        assert result.refusals[0].reasons == ["purpose-grant-missing"]
        assert result.summary["refused"] == 5

    def test_grant_recorded_in_summary(self):
        result = extract_candidates(golden_rows(5), [], purpose_grant_ref=GRANT)
        assert result.summary["purposeGrantRef"] == GRANT
