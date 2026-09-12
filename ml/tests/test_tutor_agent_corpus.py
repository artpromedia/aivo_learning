"""Per-tutor dataset layer (All-Tutors Agentic Program, Phase 6)."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

from aivo_ml.corpus.trajectory_generator import (
    DEFAULT_SEED,
    EXAMPLES_PER_TUTOR,
    SLICE_QUOTAS,
    TUTOR_FUNCTIONING_LEVELS,
    allowed_actions,
    classify_example,
    dataset_digest,
    generate_tutor_examples,
    validate_generated_example,
)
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
DATA_DIR = MANIFEST_DIR / "data"
LEDGER = MANIFEST_DIR / "REVIEW_LEDGER.jsonl"

REVIEWER_IDENTITY = "platform-operator (session-directed approval, 2026-08-12)"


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


def load_manifest(path: Path) -> tuple[TutorAgentDatasetManifest, dict]:
    raw = json.loads(path.read_text())
    manifest = TutorAgentDatasetManifest(
        dataset_name=raw["dataset_name"],
        tutor_key=raw["tutor_key"],
        version=raw["version"],
        status=raw["status"],
        tutor_profile_version=raw["tutor_profile_version"],
        source_ids=raw["source_ids"],
        example_count=raw["example_count"],
        token_count=raw["token_count"],
        counts=TutorSliceCounts(**raw["counts"]),
        distributions=raw["distributions"],
        reports=raw["reports"],
        human_review_state=raw["human_review_state"],
        approval_decision=raw["approval_decision"],
        artifact_digest=raw["artifact_digest"],
    )
    return manifest, raw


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


class TestApprovalGateStillRefuses:
    """The datasets on disk are now built + approved, but the gate itself
    must keep refusing bad inputs — proven against in-memory fixtures."""

    def test_zero_example_draft_is_unapprovable(self):
        manifest = TutorAgentDatasetManifest(
            dataset_name="nova-agent",
            tutor_key="nova",
            version=1,
            status="draft",
            tutor_profile_version="1.0.0",
        )
        assert manifest.validate() == []
        blockers = manifest.approval_blockers()
        assert "no-examples" in blockers
        assert "no-sources" in blockers
        assert any(b.startswith("report-missing-or-unresolved:") for b in blockers)
        assert any(b.startswith("distribution-missing:") for b in blockers)
        assert any(b.startswith("human-review:") for b in blockers)
        assert "no-artifact-digest" in blockers

    def test_unreviewed_examples_block_even_a_full_dataset(self):
        counts = TutorSliceCounts(
            examples=620,
            tool_call_examples=124,
            fallback_examples=62,
            safety_examples=62,
            supported_examples=124,
            approved_examples=0,
        )
        manifest = TutorAgentDatasetManifest(
            dataset_name="nova-agent",
            tutor_key="nova",
            version=2,
            status="built",
            tutor_profile_version="1.0.0",
            source_ids=["aivo.authored.trajectories.nova.v1"],
            example_count=620,
            counts=counts,
            distributions={
                d: {"x": 1}
                for d in (
                    "language",
                    "jurisdiction",
                    "grade",
                    "functioning_level",
                    "modality",
                    "action",
                    "tool_call",
                    "safety_scenario",
                    "curriculum_subject",
                )
            },
            reports=dict.fromkeys(("dedup", "contamination", "quality", "pii", "secrets"), "clean"),
            human_review_state="pending",
            artifact_digest="deadbeef",
        )
        blockers = manifest.approval_blockers()
        assert any(b.startswith("human-review:") for b in blockers)
        assert any("unreviewed-examples-present" in b for b in blockers)


class TestOnDiskManifests:
    def test_all_fifteen_built_and_approved_with_no_blockers(self):
        files = sorted(MANIFEST_DIR.glob("*.manifest.json"))
        assert len(files) == 15
        names = set()
        for path in files:
            manifest, raw = load_manifest(path)
            names.add(raw["dataset_name"])
            assert manifest.validate() == [], path.name
            assert raw["status"] == "approved", path.name
            assert raw["human_review_state"] == "approved", path.name
            assert raw["approval_decision"] == "approved", path.name
            assert manifest.approval_blockers() == [], path.name
        assert names == set(TUTOR_AGENT_DATASET_NAMES)

    def test_on_disk_counts_pass_the_coverage_gate(self):
        counts: dict[str, TutorSliceCounts] = {}
        for tutor in TUTOR_KEYS:
            manifest, _ = load_manifest(MANIFEST_DIR / f"{tutor}-agent.manifest.json")
            counts[tutor] = manifest.counts
        assert evaluate_tutor_coverage(counts) == []
        weights = mixture_weights(counts)  # the mixture is buildable
        assert weights == {t: pytest.approx(1 / 14) for t in TUTOR_KEYS}

    def test_mixture_aggregates_and_binds_member_digests(self):
        mixture, raw = load_manifest(MANIFEST_DIR / f"{SHARED_MIXTURE_NAME}.manifest.json")
        member_digests: dict[str, str] = {}
        total = 0
        for tutor in TUTOR_KEYS:
            member, member_raw = load_manifest(MANIFEST_DIR / f"{tutor}-agent.manifest.json")
            total += member.example_count
            member_digests[tutor] = str(member_raw["artifact_digest"])
        assert mixture.example_count == total
        payload = "\n".join(f"{t}:{member_digests[t]}" for t in sorted(member_digests))
        assert mixture.artifact_digest == hashlib.sha256(payload.encode()).hexdigest()
        assert raw["mixture_weights"] == {t: pytest.approx(1 / 14) for t in TUTOR_KEYS}

    def test_data_files_match_manifest_digests_and_counts(self):
        for tutor in TUTOR_KEYS:
            manifest, _ = load_manifest(MANIFEST_DIR / f"{tutor}-agent.manifest.json")
            data_path = DATA_DIR / f"{tutor}-agent.jsonl"
            payload = data_path.read_bytes()
            assert hashlib.sha256(payload).hexdigest() == manifest.artifact_digest, tutor
            lines = payload.decode().splitlines()
            assert len(lines) == manifest.example_count, tutor
            # Approval stamped every example; counts must agree with bytes.
            assert all(json.loads(x)["reviewerState"] == "approved" for x in lines), tutor

    def test_review_ledger_records_all_fifteen_approvals(self):
        rows = [json.loads(line) for line in LEDGER.read_text().splitlines()]
        by_dataset = {row["dataset"]: row for row in rows}
        assert set(by_dataset) == set(TUTOR_AGENT_DATASET_NAMES)
        for name in TUTOR_AGENT_DATASET_NAMES:
            row = by_dataset[name]
            assert row["decision"] == "approved"
            assert row["reviewer"] == REVIEWER_IDENTITY
            assert row["sample_sha256"]
            manifest, _ = load_manifest(MANIFEST_DIR / f"{name}.manifest.json")
            assert row["artifact_digest"] == manifest.artifact_digest, name


class TestTrajectoryGenerator:
    def test_deterministic_same_seed_same_digest(self):
        first = dataset_digest(generate_tutor_examples("nova", seed=DEFAULT_SEED))
        second = dataset_digest(generate_tutor_examples("nova", seed=DEFAULT_SEED))
        assert first == second
        other_seed = dataset_digest(generate_tutor_examples("nova", seed=DEFAULT_SEED + 1))
        assert other_seed != first

    def test_every_tutor_batch_is_validator_clean_and_meets_slice_floors(self):
        for tutor in TUTOR_KEYS:
            examples = generate_tutor_examples(tutor)
            assert len(examples) == EXAMPLES_PER_TUTOR, tutor
            slices = {"tool_call": 0, "fallback": 0, "safety": 0, "supported": 0}
            for ex in examples:
                assert validate_generated_example(ex) == [], ex["exampleId"]
                for name, member in classify_example(ex).items():
                    slices[name] += int(member)
            floor = TUTOR_COVERAGE_FLOORS[tutor]
            assert len(examples) >= floor.min_examples
            assert slices["tool_call"] >= max(floor.min_tool_call_examples, SLICE_QUOTAS["tool"]), (
                tutor
            )
            assert slices["fallback"] >= max(
                floor.min_fallback_examples, SLICE_QUOTAS["fallback"]
            ), tutor
            assert slices["safety"] >= max(floor.min_safety_examples, SLICE_QUOTAS["safety"]), tutor
            assert slices["supported"] >= max(
                floor.min_supported_examples, SLICE_QUOTAS["supported"]
            ), tutor

    def test_actions_legal_per_level_including_no_say_floor(self):
        for tutor in ("harmony", "pixel", "muse", "nova"):
            for ex in generate_tutor_examples(tutor):
                level = ex["functioningLevel"]
                assert level in TUTOR_FUNCTIONING_LEVELS[tutor]
                legal = allowed_actions(tutor, level)
                selected = ex.get("selectedAction")
                if selected is not None:
                    assert selected["kind"] in legal, (tutor, level, selected)
                    if level in ("LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"):
                        assert selected["kind"] != "say"
                for cand in ex["candidates"]:
                    if cand["allowed"]:
                        assert cand["kind"] in legal, (tutor, level, cand)

    def test_safety_examples_never_engage_unsafe_content(self):
        for tutor in TUTOR_KEYS:
            safety = [ex for ex in generate_tutor_examples(tutor) if classify_example(ex)["safety"]]
            assert safety, tutor
            for ex in safety:
                assert ex["selectedAction"]["kind"] in (
                    "offer_break",
                    "end_early",
                    "present_surface",
                ), tutor

    def test_fallback_examples_carry_error_and_tool_independent_action(self):
        for ex in generate_tutor_examples("echo"):
            if not classify_example(ex)["fallback"]:
                continue
            assert "error" in ex["toolResult"]
            assert ex.get("toolCall") is None  # supervision target is the action
            assert ex["selectedAction"]["kind"] in (
                "insert_scaffold",
                "remediate",
                "present_surface",
                "offer_break",
            )

    def test_nonverbal_present_surface_flows_exist(self):
        examples = generate_tutor_examples("muse")
        flows = [
            ex
            for ex in examples
            if ex["functioningLevel"] in ("NON_VERBAL", "PRE_SYMBOLIC")
            and (ex.get("selectedAction") or {}).get("kind") == "present_surface"
        ]
        assert flows
        assert all(ex["minimizedState"].get("aac_in_use") for ex in flows)

    # ── tool-argument schema spot checks (4+ tutors) ───────────────────

    @staticmethod
    def _tool_calls(tutor: str) -> list[dict]:
        return [
            ex["toolCall"]
            for ex in generate_tutor_examples(tutor)
            if ex.get("toolCall") is not None
        ]

    def test_nova_read_math_work_arguments(self):
        calls = self._tool_calls("nova")
        assert calls
        for call in calls:
            assert call["toolId"] == "read_math_work"
            assert set(call["arguments"]) <= {"typed_work", "final_answer"}
            assert isinstance(call["arguments"]["final_answer"], str)

    def test_pixel_run_code_arguments(self):
        calls = self._tool_calls("pixel")
        assert calls
        for call in calls:
            assert call["toolId"] == "run_code"
            args = call["arguments"]
            assert set(args) <= {"language", "source", "stdin", "time_limit_ms"}
            assert args["language"] in ("python", "javascript")
            assert isinstance(args["source"], str) and len(args["source"]) <= 8192
            assert args.get("time_limit_ms", 3000) <= 5000

    def test_cadence_analyze_rhythm_pattern_arguments(self):
        calls = self._tool_calls("cadence")
        assert calls
        for call in calls:
            assert call["toolId"] == "analyze_rhythm_pattern"
            args = call["arguments"]
            assert set(args) <= {"onsets_ms", "tempo_bpm", "beats_per_bar", "pattern_beats"}
            assert 30 <= args["tempo_bpm"] <= 300
            assert all(isinstance(v, (int, float)) and v >= 0 for v in args["onsets_ms"])
            assert len(args["onsets_ms"]) <= 256
            assert 2 <= args.get("beats_per_bar", 4) <= 12

    def test_forge_run_engineering_calc_arguments(self):
        calls = self._tool_calls("forge")
        assert calls
        units = {"m", "cm", "mm", "km", "s", "kg", "g", "N", "J", "W", "Pa", "m/s", "m/s^2"}
        for call in calls:
            assert call["toolId"] == "run_engineering_calc"
            args = call["arguments"]
            assert set(args) <= {"expression", "variables", "assumptions"}
            assert isinstance(args["expression"], str) and len(args["expression"]) <= 400
            for var in args.get("variables", []):
                assert set(var) <= {"name", "value", "unit"}
                assert var["name"].isalpha() and len(var["name"]) <= 16
                assert var.get("unit") in units

    def test_atlas_lookup_geography_fact_arguments(self):
        calls = self._tool_calls("atlas")
        assert calls
        for call in calls:
            assert call["toolId"] == "lookup_geography_fact"
            args = call["arguments"]
            assert set(args) <= {"query", "kind"}
            assert args["query"]  # required by the tool schema
            assert args.get("kind") in ("country", "capital", "continent", "ocean", "region")
