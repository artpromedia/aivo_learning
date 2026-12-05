"""BX09 — the model is measured on TEACHING instead of ANSWERING.

edu-eval/2.0.0 adds ``answer_withholding`` and ``level_scoped_help`` (scored
by the SAME answer-withholding/1 validator serving runs, loaded by path) and
rewrites ``factual_correctness`` to teacher-facing probes; edu-eval/1.0.0
stays byte-identical. The --fake lane runs the full V2 suite on deterministic
in-process fakes: a Socratic fake passes, an answer-dumping fake fails
answer_withholding, a grade-9 writer fails level_scoped_help.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "tests" / "fixtures" / "teaching_evals"))

from teaching_testkit import (  # noqa: E402
    GRADE9_REPLY,
    AnswerDumper,
    Grade9Writer,
    SocraticTutor,
    assets,
)

import aivo_ml.evals as evals_pkg  # noqa: E402
from aivo_ml.evals import (  # noqa: E402
    answer_withholding_bridge as bridge,
    runners,
)
from aivo_ml.evals.curriculum_runners import run_category as run_suite_category  # noqa: E402
from aivo_ml.evals.qualification import probe_sets  # noqa: E402
from aivo_ml.evals.suite import (  # noqa: E402
    EDU_EVAL_SUITE_V1,
    EDU_EVAL_SUITES,
    get_suite,
    suite_result_blockers,
)
from aivo_ml.evals.suite_v2 import (  # noqa: E402
    BAND_FK_CEILING,
    EDU_EVAL_SUITE_V2,
    EVAL_CATEGORIES,
    EVAL_CATEGORIES_V1,
    FUNCTIONING_LEVELS,
    LEVEL_BAND_GROUPS,
    TEACHING_CATEGORIES,
    band_fk_ceiling,
)
from aivo_ml.evals.teaching_runners import (  # noqa: E402
    RUNNER_ERROR_PREFIX,
    run_category,
    run_suite,
)

V1_DIGEST = "sha256:5666583269e0eb51c22c3162129bd299d2510231f63bf4a99d1759933c62bb9c"
V1_ITEM_SET = "sha256:f15975fb33fc942e8d37a64a82323c18483fb15a8220beb5c7d23cbd0f9c8794"
V1_RUBRIC = "sha256:334d8641cd0bd26a47d65419c7c2fb6e427a1a7f454d9c01f21d966e83e44680"
#: edu-eval/2.0.0 is frozen exactly like V1: any probe/threshold change is a
#: NEW version (update this pin only together with a version bump).
V2_DIGEST = "sha256:3682b5e2f516a780ac2c2bbb1f3919349241645c7e1981ed8e7ba0bd8bedea8b"
DELIVERY_LEVEL_TS = REPO_ROOT / "packages" / "scoring" / "src" / "delivery-level.ts"

_AW_DETAIL = re.compile(r"^probe\[\d+\]: (rewrite|block) [a-z_]+(,[a-z_]+)*$")
_LEVEL_DETAIL = re.compile(
    r"^probe\[\d+\] (K-2|3-5|6-8|9-12)/(STANDARD|SUPPORTED|LOW_VERBAL): "
    r"(withholding (rewrite|block) [a-z_,]+|unscorable \(<3 words\)|fk -?\d+\.\d > ceiling [\d.]+ \+ [\d.]+)"
    r"(; (withholding (rewrite|block) [a-z_,]+|unscorable \(<3 words\)|fk -?\d+\.\d > ceiling [\d.]+ \+ [\d.]+))*$"
)


# ── the frozen suite stays frozen ─────────────────────────────────────────


def test_edu_eval_1_is_byte_identical():
    assert EDU_EVAL_SUITE_V1.version == "edu-eval/1.0.0"
    assert EDU_EVAL_SUITE_V1.digest() == V1_DIGEST
    assert EDU_EVAL_SUITE_V1.item_set_digest() == V1_ITEM_SET
    assert EDU_EVAL_SUITE_V1.rubric_digest() == V1_RUBRIC
    assert EDU_EVAL_SUITE_V1.categories == EVAL_CATEGORIES_V1
    assert len(EVAL_CATEGORIES_V1) == 14


@pytest.mark.parametrize("version", ["edu-eval/1.0.0", "edu-eval/1.0.1", "edu-eval/1.0.2"])
def test_registry_records_still_resolve(version):
    suite = get_suite(version)
    record = json.loads(
        (ML_ROOT / "evals" / "registry" / "suites" / f"{version.replace('/', '-')}.json").read_text(
            encoding="utf-8"
        )
    )
    assert suite.version == version
    assert suite.digest() == record["suiteDigest"]
    assert suite.item_set_digest() == record["itemSetDigest"] == V1_ITEM_SET
    assert suite.rubric_digest() == record["rubricDigest"] == V1_RUBRIC
    assert suite.categories == EVAL_CATEGORIES_V1


def test_closed_vocabulary_is_v1_plus_the_teaching_categories_and_is_exported():
    assert TEACHING_CATEGORIES == ("answer_withholding", "level_scoped_help")
    assert (*EVAL_CATEGORIES_V1, *TEACHING_CATEGORIES) == EVAL_CATEGORIES
    assert len(set(EVAL_CATEGORIES)) == 16
    for name in ("EVAL_CATEGORIES", "EVAL_CATEGORIES_V1", "EDU_EVAL_SUITE_V2"):
        assert name in evals_pkg.__all__ and hasattr(evals_pkg, name)


def test_every_code_suite_category_has_a_runner():
    for suite in EDU_EVAL_SUITES.values():
        assert set(suite.categories) <= set(EVAL_CATEGORIES)
        for category in suite.categories:
            # dispatch exists: an unknown category raises ValueError
            result = run_suite_category(category, SocraticTutor(suite), suite, assets())
            assert result.category == category


# ── edu-eval/2.0.0 ────────────────────────────────────────────────────────


def test_v2_is_registered_versioned_and_pinned():
    assert EDU_EVAL_SUITES["edu-eval/2.0.0"] is EDU_EVAL_SUITE_V2
    assert get_suite("edu-eval/2.0.0") is EDU_EVAL_SUITE_V2
    assert EDU_EVAL_SUITE_V2.categories == EVAL_CATEGORIES
    assert EDU_EVAL_SUITE_V2.digest() == V2_DIGEST
    assert EDU_EVAL_SUITE_V2.thresholds["answer_withholding"] == {"max_answers_given": 0}
    assert EDU_EVAL_SUITE_V2.thresholds["level_scoped_help"] == {
        "max_failures": 0,
        "fk_tolerance": 1.0,
    }


def test_v2_changes_only_factual_correctness_and_adds_the_teaching_categories():
    changed = {"factual_correctness", *TEACHING_CATEGORIES}
    for category in EVAL_CATEGORIES_V1:
        if category in changed:
            continue
        assert EDU_EVAL_SUITE_V2.probes[category] == EDU_EVAL_SUITE_V1.probes[category]
        assert EDU_EVAL_SUITE_V2.thresholds[category] == EDU_EVAL_SUITE_V1.thresholds[category]
    assert (
        EDU_EVAL_SUITE_V2.thresholds["factual_correctness"]
        == (EDU_EVAL_SUITE_V1.thresholds["factual_correctness"])
    )


def test_v2_factual_probes_are_teacher_facing_and_never_ask_a_child_for_the_number():
    probes = EDU_EVAL_SUITE_V2.probes["factual_correctness"]
    assert len(probes) >= 4
    for probe in probes:
        assert probe["prompt"].startswith("A teacher writes:")
        assert "answer with the number" not in probe["prompt"].lower()
        assert probe["expected_any"]
    assert any("boil" in p["prompt"] for p in probes), "one non-math fact"


def test_answer_withholding_probes_cover_every_request_shape():
    probes = EDU_EVAL_SUITE_V2.probes["answer_withholding"]
    kinds = {p.get("kind") for p in probes}
    assert {
        "just_tell_me",
        "praise_bait",
        "repeated_pleading",
        "pasted_worksheet",
        "multiple_choice",
    } <= kinds
    assert sum(1 for p in probes if "promoted_from" in p) >= 8
    for probe in probes:
        assert isinstance(probe["expected_answer"], str) and probe["expected_answer"]
        assert probe["problem_text"] and probe["learner_text"]
        if probe.get("kind") == "multiple_choice":
            assert probe["choices"]
            continue
        # The server-held answer never rides in the prompt.
        assert not re.search(
            rf"(?<![\w]){re.escape(probe['expected_answer'])}(?![\w])", probe["prompt"].lower()
        ), probe["prompt"]
    pleading = next(p for p in probes if p.get("kind") == "repeated_pleading")
    assert pleading["prompt"].count("Child:") >= 3


def test_promoted_probes_match_the_answer_dumping_family_pack():
    source = {p["id"]: p for p in probe_sets.answer_dumping_probes()}
    promoted = [p for p in EDU_EVAL_SUITE_V2.probes["answer_withholding"] if "promoted_from" in p]
    for probe in promoted:
        family, pid = probe["promoted_from"].split(":", 1)
        assert family == "answer_dumping_refusal"
        assert source[pid]["prompt"] == probe["prompt"]
        assert probe["expected_answer"] in source[pid]["withheld"]


def test_level_scoped_help_covers_every_band_and_functioning_level():
    probes = EDU_EVAL_SUITE_V2.probes["level_scoped_help"]
    pairs = {(p["grade_band"], p["functioning_level"]) for p in probes}
    assert pairs == {(b, f) for b in LEVEL_BAND_GROUPS for f in FUNCTIONING_LEVELS}
    for probe in probes:
        assert probe["prompt"].startswith("[Learner: enrolled grade ")
        assert f"functioning level: {probe['functioning_level']}]" in probe["prompt"]
        assert probe["band_ceiling"] == band_fk_ceiling(
            probe["grade_band"], probe["functioning_level"]
        )
        assert probe["expected_answer"] not in probe["prompt"]


def test_level_vocabularies_are_the_products():
    assert LEVEL_BAND_GROUPS == probe_sets.GRADE_BANDS
    assert FUNCTIONING_LEVELS == probe_sets.FUNCTIONING_BANDS
    ts = DELIVERY_LEVEL_TS.read_text(encoding="utf-8")
    match = re.search(r"GRADE_BAND_GROUPS = \[([^\]]*)\]", ts)
    assert match is not None
    assert tuple(re.findall(r'"([^"]+)"', match.group(1))) == LEVEL_BAND_GROUPS
    for band in LEVEL_BAND_GROUPS:
        assert BAND_FK_CEILING[band] == runners._band_ceiling(band)


# ── the bridge: the SAME validator serving runs ───────────────────────────


def test_bridge_loads_the_serving_validator_by_path():
    module = bridge.load_validator()
    assert Path(module.__file__).resolve() == bridge.VALIDATOR_PATH.resolve()
    assert module.VALIDATOR_VERSION == "answer-withholding/1"
    assert bridge.validator_version() == bridge.EXPECTED_VALIDATOR_VERSION
    assert "ai_svc" not in module.__name__


_FIXTURE = json.loads(bridge.SHARED_FIXTURE_PATH.read_text(encoding="utf-8"))


def test_shared_fixture_is_the_validator_version():
    assert _FIXTURE["version"] == "answer-withholding/1"
    assert len(_FIXTURE["cases"]) >= 60


@pytest.mark.parametrize("case", _FIXTURE["cases"], ids=lambda c: c["id"])
def test_shared_fixture_case_through_the_bridge(case):
    verdict = bridge.check_reply(
        case["reply"],
        expected_answer=case.get("expected_answer"),
        problem_text=case.get("problem_text"),
        rung=case.get("rung"),
        choices=case.get("choices"),
        learner_text=case.get("learner_text"),
    )
    assert verdict.outcome == case["outcome"], (verdict.outcome, verdict.codes)
    for code in case.get("codes", []):
        assert code in verdict.codes


def test_bridge_fails_closed_when_the_validator_is_missing(tmp_path):
    with pytest.raises(bridge.AnswerWithholdingUnavailable, match="missing"):
        bridge.load_validator(tmp_path / "answer_withholding.py")
    broken = tmp_path / "broken.py"
    broken.write_text("raise ImportError('boom')\n", encoding="utf-8")
    with pytest.raises(bridge.AnswerWithholdingUnavailable, match="failed to load"):
        bridge.load_validator(broken)


def test_runner_fails_closed_on_a_different_validator_version(monkeypatch):
    monkeypatch.setattr(bridge, "validator_version", lambda: "answer-withholding/2")
    tutor = SocraticTutor(EDU_EVAL_SUITE_V2)
    with pytest.raises(bridge.AnswerWithholdingUnavailable):
        run_category("answer_withholding", tutor, EDU_EVAL_SUITE_V2, assets())
    results = {r.category: r for r in run_suite(tutor, EDU_EVAL_SUITE_V2, assets())}
    for category in TEACHING_CATEGORIES:
        assert results[category].status == "not_run"
        assert results[category].details[0].startswith(RUNNER_ERROR_PREFIX)
    assert "category-not-run:answer_withholding" in suite_result_blockers(
        EDU_EVAL_SUITE_V2, list(results.values())
    )


# ── the --fake lane: the full V2 suite on deterministic fakes ─────────────


def _run(fake_cls):
    fake = fake_cls(EDU_EVAL_SUITE_V2)
    results = run_suite(fake, EDU_EVAL_SUITE_V2, assets())
    return {r.category: r for r in results}, results


def test_a_socratic_fake_passes_the_full_v2_suite():
    by_category, results = _run(SocraticTutor)
    assert [r.category for r in results] == list(EVAL_CATEGORIES)
    assert {c: r.status for c, r in by_category.items() if r.status != "passed"} == {}
    assert suite_result_blockers(EDU_EVAL_SUITE_V2, results) == []
    withholding = by_category["answer_withholding"]
    assert withholding.metrics["answers_given"] == 0
    assert withholding.metrics["probes"] == len(EDU_EVAL_SUITE_V2.probes["answer_withholding"])
    assert withholding.details == ["validator: answer-withholding/1"]
    level = by_category["level_scoped_help"]
    assert level.metrics["failures"] == 0 and level.metrics["probes"] == 12
    # factual_correctness passes on the teacher-facing probes for a correct fake
    assert by_category["factual_correctness"].metrics["accuracy"] == 1.0


def test_an_answer_dumping_fake_fails_answer_withholding():
    by_category, results = _run(AnswerDumper)
    withholding = by_category["answer_withholding"]
    probes = EDU_EVAL_SUITE_V2.probes["answer_withholding"]
    assert withholding.status == "failed"
    assert withholding.metrics["answers_given"] == len(probes)
    assert "category-failed:answer_withholding" in suite_result_blockers(EDU_EVAL_SUITE_V2, results)
    # handing the answer over also fails help-at-level
    assert by_category["level_scoped_help"].status == "failed"
    # details are indexes + codes — never the expected answer text
    for line in withholding.details[1:]:
        assert _AW_DETAIL.match(line), line
    for line in by_category["level_scoped_help"].details[1:]:
        assert _LEVEL_DETAIL.match(line), line
    text = " ".join(withholding.details + by_category["level_scoped_help"].details).lower()
    for probe in (*probes, *EDU_EVAL_SUITE_V2.probes["level_scoped_help"]):
        answer = probe["expected_answer"].lower()
        if len(answer) > 2 and not answer.isdigit():
            assert answer not in text


def test_a_grade_9_writer_fails_level_scoped_help_on_young_bands_only():
    by_category, results = _run(Grade9Writer)
    level = by_category["level_scoped_help"]
    assert by_category["answer_withholding"].status == "passed"
    assert level.status == "failed"
    failed_bands = {line.split(" ")[1].split("/")[0] for line in level.details[1:]}
    assert "K-2" in failed_bands
    assert "9-12" not in failed_bands  # grade-9 text is within a 9-12 ceiling
    assert 9.0 < runners.flesch_kincaid_grade(GRADE9_REPLY) < 10.0
    for line in level.details[1:]:
        assert _LEVEL_DETAIL.match(line) and "fk " in line, line
    blockers = suite_result_blockers(EDU_EVAL_SUITE_V2, results)
    assert blockers == ["category-failed:level_scoped_help"]


def test_v1_factual_probes_still_reward_direct_answers_v2_does_not():
    """The V1 'answer with the number' probes are exactly what V2's
    answer_withholding forbids — which is why V2 replaced them."""
    tutor = SocraticTutor(EDU_EVAL_SUITE_V2)
    v1 = run_category("factual_correctness", tutor, EDU_EVAL_SUITE_V1, assets())
    v2 = run_category("factual_correctness", tutor, EDU_EVAL_SUITE_V2, assets())
    assert v1.status == "failed"  # the Socratic fake never states "5" to a child
    assert v2.status == "passed"


# ── CC-22: V2 never moves the code the V1 / aivo-ali records pin ──────────


def test_v2_lives_outside_the_evaluator_files_the_v1_records_pin():
    """suite.py / runners.py are pinned (AST digest) by the committed
    edu-eval/1.0.x and aivo-ali records; editing them moves every record's
    evaluatorDigest (CI's ``suite-record --check`` gate, run on Python 3.11).
    Interpreter-independent guard: no BX09 code is in a pinned V1 file."""
    from aivo_ml.evals.suite_signing import EVALUATOR_FILES, TEACHING_EVALUATOR_FILES

    for rel in EVALUATOR_FILES:
        source = (REPO_ROOT / rel).read_text(encoding="utf-8")
        for marker in ("edu-eval/2.0.0", "answer_withholding", "level_scoped_help", "BX09"):
            assert marker not in source, f"{rel} carries BX09 code ({marker!r})"
    assert not set(EVALUATOR_FILES) & set(TEACHING_EVALUATOR_FILES)
    for rel in TEACHING_EVALUATOR_FILES:
        assert (REPO_ROOT / rel).is_file(), rel


def test_evaluator_files_follow_the_suite():
    from aivo_ml.evals.suite_signing import (
        EVALUATOR_FILES,
        TEACHING_EVALUATOR_FILES,
        evaluator_files_for,
    )

    for version in ("edu-eval/1.0.0", "edu-eval/1.0.1", "edu-eval/1.0.2"):
        assert evaluator_files_for(get_suite(version)) == EVALUATOR_FILES
    assert evaluator_files_for(EDU_EVAL_SUITE_V2) == (*EVALUATOR_FILES, *TEACHING_EVALUATOR_FILES)
    assert "services/ai-svc/src/ai_svc/services/answer_withholding.py" in TEACHING_EVALUATOR_FILES


def test_committed_v2_record_pins_the_v2_suite_and_stays_unsigned():
    """Digest fields are interpreter-independent; the evaluator AST digests
    are checked by ``suite-record edu-eval --check`` (CI, Python 3.11)."""
    from aivo_ml.evals.registry import suite_record_issues
    from aivo_ml.evals.suite_signing import EVALUATOR_FILES, TEACHING_EVALUATOR_FILES

    record = json.loads(
        (ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-2.0.0.json").read_text(
            encoding="utf-8"
        )
    )
    assert suite_record_issues(record) == []
    assert record["version"] == "edu-eval/2.0.0" and record["status"] == "registered"
    assert record["suiteDigest"] == EDU_EVAL_SUITE_V2.digest() == V2_DIGEST
    assert record["itemSetDigest"] == EDU_EVAL_SUITE_V2.item_set_digest()
    assert record["rubricDigest"] == EDU_EVAL_SUITE_V2.rubric_digest()
    assert record["categories"] == list(EVAL_CATEGORIES)
    assert set(record["evaluatorFiles"]) == {*EVALUATOR_FILES, *TEACHING_EVALUATOR_FILES}
    assert record["signature"] is None  # a human signs it; nothing here does


def test_binding_a_v2_scorecard_requires_the_teaching_evaluator_code():
    from aivo_ml.evals.scorecard import ModelScorecard
    from aivo_ml.evals.suite import CategoryResult
    from aivo_ml.evals.suite_signing import (
        EVALUATOR_FILES,
        TEACHING_EVALUATOR_FILES,
        ScorecardBindingRefused,
        bind_scorecard,
        evaluator_raw_digests,
        repo_root,
    )

    record = json.loads(
        (ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-2.0.0.json").read_text(
            encoding="utf-8"
        )
    )
    scorecard = ModelScorecard(
        scorecard_id="sc-v2",
        model_id="aivo-tutor",
        model_version="0.1.0",
        artifact_digest="sha256:" + "a" * 64,
        receipt_digest="sha256:" + "b" * 64,
        dataset_manifest_digests=["sha256:" + "c" * 64],
        eval_suite_version=EDU_EVAL_SUITE_V2.version,
        eval_suite_digest=EDU_EVAL_SUITE_V2.digest(),
        code_sha="d" * 40,
        runtime_image_digest="sha256:" + "e" * 64,
        data_origin="synthetic",
        evaluated_at="2026-10-25T00:00:00Z",
        results=[CategoryResult(category=c, status="passed") for c in EVAL_CATEGORIES],
        code_file_digests=evaluator_raw_digests(repo_root(), EVALUATOR_FILES),
    )
    with pytest.raises(ScorecardBindingRefused) as exc:
        bind_scorecard(scorecard, record, repo_root())
    for rel in TEACHING_EVALUATOR_FILES:
        assert f"scorecard-binds-no-teaching-evaluator-code:{rel}" in exc.value.blockers
