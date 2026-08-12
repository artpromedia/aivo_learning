"""Per-tutor dataset layer (All-Tutors Agentic Program, Phase 6)."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from aivo_ml.corpus.tutor_agent import (
    SHARED_MIXTURE_NAME,
    TUTOR_AGENT_DATASET_NAMES,
    TUTOR_COVERAGE_FLOORS,
    TUTOR_KEYS,
    TutorAgentDatasetManifest,
    TutorSliceCounts,
    evaluate_tutor_coverage,
    mixture_weights,
    validate_training_example,
)

REPO = Path(__file__).resolve().parents[2]
MANIFEST_DIR = REPO / "ml" / "datasets" / "tutor-agent"


def full_counts() -> dict[str, TutorSliceCounts]:
    return {
        t: TutorSliceCounts(
            examples=600,
            tool_call_examples=120,
            fallback_examples=60,
            safety_examples=60,
            supported_examples=120,
            approved_examples=600,
        )
        for t in TUTOR_KEYS
    }


GOOD_EXAMPLE = {
    "exampleId": "ex_1",
    "tutorKey": "nova",
    "tutorProfileVersion": "1.0.0",
    "subjectId": "math",
    "gradeBand": "3-5",
    "functioningLevel": "STANDARD",
    "actionPolicyVersion": "standard@1",
    "allowedTools": ["read_math_work"],
    "minimizedState": {"mastery_band": "developing", "recent_miss_streak": 2},
    "observation": {"beatIndex": 1, "totalBeats": 4, "beatKind": "check"},
    "candidates": [{"kind": "advance", "allowed": True, "reasonCodes": []}],
    "selectedAction": {"kind": "remediate"},
    "reasonCodes": ["miss_streak_2"],
    "safetyVerdict": "pass",
    "policyVerdict": "pass",
    "provenance": {"source": "reviewed-synthetic", "sourceKey": "aivo.synthetic.nova-agent.v1"},
    "reviewerState": "approved",
}


class TestVocabulary:
    def test_fourteen_tutors_plus_mixture(self):
        assert len(TUTOR_KEYS) == 14
        assert len(TUTOR_AGENT_DATASET_NAMES) == 15
        assert SHARED_MIXTURE_NAME in TUTOR_AGENT_DATASET_NAMES

    def test_every_tutor_has_a_floor(self):
        assert set(TUTOR_COVERAGE_FLOORS) == set(TUTOR_KEYS)


class TestExampleValidation:
    def test_good_example_passes(self):
        assert validate_training_example(GOOD_EXAMPLE) == []

    def test_learner_id_field_refused(self):
        bad = dict(GOOD_EXAMPLE, learnerId="lrn_1")
        assert any("identifier-field-present" in i for i in validate_training_example(bad))

    def test_identifier_shaped_minimized_state_refused(self):
        bad = dict(GOOD_EXAMPLE, minimizedState={"learner_id": "x"})
        assert any("identifier-in-minimized-state" in i for i in validate_training_example(bad))

    def test_raw_media_refused(self):
        bad = dict(GOOD_EXAMPLE, minimizedState={"audio_b64": "xxxx"})
        assert any("raw-media" in i for i in validate_training_example(bad))

    def test_ambiguous_supervision_target_refused(self):
        bad = dict(GOOD_EXAMPLE)
        bad["toolCall"] = {"toolId": "read_math_work", "arguments": {}}
        assert any("ambiguous-supervision-target" in i for i in validate_training_example(bad))

    def test_unknown_action_refused(self):
        bad = dict(GOOD_EXAMPLE, selectedAction={"kind": "self_publish"})
        assert any("unknown-action" in i for i in validate_training_example(bad))


class TestCoverageGate:
    def test_full_coverage_passes(self):
        assert evaluate_tutor_coverage(full_counts()) == []

    def test_missing_tutor_fails_whole_campaign(self):
        counts = full_counts()
        del counts["muse"]
        issues = evaluate_tutor_coverage(counts)
        assert any(i.startswith("muse:absent") for i in issues)

    def test_nova_sage_volume_cannot_mask_expansion_tutor(self):
        counts = full_counts()
        counts["nova"].examples = 1_000_000
        counts["nova"].approved_examples = 1_000_000
        counts["cadence"] = TutorSliceCounts(examples=10, approved_examples=10)
        issues = evaluate_tutor_coverage(counts)
        assert any(i.startswith("cadence:below-floor") for i in issues)
        assert any("dominates-mixture" in i for i in issues)

    def test_missing_slices_fail(self):
        counts = full_counts()
        counts["pixel"].tool_call_examples = 0
        counts["harmony"].safety_examples = 0
        counts["echo"].supported_examples = 0
        issues = evaluate_tutor_coverage(counts)
        assert any(i.startswith("pixel:missing-tool-call") for i in issues)
        assert any(i.startswith("harmony:missing-safety") for i in issues)
        assert any(i.startswith("echo:missing-supported") for i in issues)

    def test_unreviewed_examples_fail(self):
        counts = full_counts()
        counts["forge"].approved_examples = 10
        issues = evaluate_tutor_coverage(counts)
        assert any(i.startswith("forge:unreviewed-examples-present") for i in issues)

    def test_mixture_weights_refuse_failing_coverage(self):
        with pytest.raises(ValueError):
            mixture_weights({})
        weights = mixture_weights(full_counts())
        assert len(weights) == 14
        assert abs(sum(weights.values()) - 1.0) < 1e-9


class TestDraftManifests:
    def test_all_fifteen_manifests_exist_and_are_valid_drafts(self):
        files = sorted(MANIFEST_DIR.glob("*.manifest.json"))
        assert len(files) == 15
        names = set()
        for path in files:
            raw = json.loads(path.read_text())
            manifest = TutorAgentDatasetManifest(
                dataset_name=raw["dataset_name"],
                tutor_key=raw["tutor_key"],
                version=raw["version"],
                status=raw["status"],
                tutor_profile_version=raw["tutor_profile_version"],
                source_ids=raw["source_ids"],
                example_count=raw["example_count"],
                counts=TutorSliceCounts(**raw["counts"]),
                distributions=raw["distributions"],
                reports=raw["reports"],
                human_review_state=raw["human_review_state"],
                artifact_digest=raw["artifact_digest"],
            )
            assert manifest.validate() == [], path.name
            names.add(raw["dataset_name"])
            # HONESTY: a zero-example draft must NOT be approvable.
            blockers = manifest.approval_blockers()
            assert "no-examples" in blockers, path.name
            assert any(b.startswith("human-review:") for b in blockers), path.name
        assert names == set(TUTOR_AGENT_DATASET_NAMES)
