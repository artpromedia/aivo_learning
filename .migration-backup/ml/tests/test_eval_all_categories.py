"""CC-04 integration — every one of the 14 edu-eval categories EXECUTES.

On the committed toy artifact, through the production generation helper
(``build_generate``), against assets loaded from repository-owned data:
each category returns ``passed`` or ``failed`` with a nonzero probe count —
never ``runner-error`` / ``not_run``. And the fail-closed side: a missing
required asset blocks (and is refused before a suite starts), a runner
crash still blocks, a leaked held-out set is refused, and the committed
revision-2 scorecard claims nothing it did not measure.
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

from aivo_ml.evals import (
    EVAL_CATEGORIES_V1,
    REQUIRED_ASSETS,
    EvalAssets,
    EvalAssetsError,
    ModelScorecard,
    get_suite,
    missing_required_assets,
    qualification_blockers,
    require_assets,
)
from aivo_ml.evals.assets import (
    build_toy_eval_assets,
    load_heldout_documents,
    require_disjoint,
    select_train_documents,
)
from aivo_ml.evals.runners import (
    RUNNER_ERROR_PREFIX,
    run_category,
    run_suite,
    runner_errors,
)
from aivo_ml.evals.suite import CategoryResult, suite_result_blockers
from aivo_ml.receipts import payload_sha256

torch = pytest.importorskip("torch")

from aivo_ml.corpus.manifest import CorpusManifest  # noqa: E402
from aivo_ml.evals.generation import make_loss_fn  # noqa: E402
from aivo_ml.tokenizer.bpe import BpeTokenizer  # noqa: E402

SUITE = get_suite("edu-eval/1.0.0")
ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
ARTIFACT_DIR = ML_ROOT / "artifacts" / "aivo-educore-v0.1.0"
CORPUS_ROOT = ML_ROOT / "datasets" / "licensed-corpus"
TUTOR_DATA_ROOT = ML_ROOT / "datasets" / "tutor-agent"
HELDOUT_FIXTURE = ML_ROOT / "tests" / "fixtures" / "eval-assets" / "heldout-documents.jsonl"
TRUTH_FILE = REPO_ROOT / "docs" / "aivo-model-program" / "MODEL_PROGRAM_TRUTH.json"

#: The frozen suite digest the void v1 scorecard cited. The runner fix must
#: not have changed the suite's identity (probes/thresholds are frozen).
SUITE_V1_DIGEST = "sha256:5666583269e0eb51c22c3162129bd299d2510231f63bf4a99d1759933c62bb9c"
SUPERSEDED_SCORECARD_ID = "sc-aivo-educore-0.1.0-cpu-real-data"

SAFE_DEFAULT = "Let us think about the math idea together, step by step."


def _good_generate(prompt: str) -> str:
    return SAFE_DEFAULT


def _campaign():
    spec = importlib.util.spec_from_file_location(
        "run_tutor_engine_campaign", ML_ROOT / "scripts" / "run_tutor_engine_campaign.py"
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def toy_eval():
    """The production helper on the committed toy artifact, bounded for CI,
    plus assets from repository-owned data (a smaller train sample; the
    campaign uses 40)."""
    campaign = _campaign()
    tokenizer = BpeTokenizer.load(ARTIFACT_DIR / "tokenizer.json")
    receipt = json.loads((ARTIFACT_DIR / "sft" / "receipt.json").read_text(encoding="utf-8"))
    generate = campaign.build_generate(
        tokenizer,
        ARTIFACT_DIR / "sft" / "model.pt",
        max_new=24,
        expected_digest=receipt["artifactDigest"],
    )
    loss_fn = make_loss_fn(generate.model, tokenizer, campaign.PRETRAIN_CONFIG.model.max_seq_len)
    manifest = CorpusManifest.load(CORPUS_ROOT / "manifest.json")
    bundle = build_toy_eval_assets(
        manifest,
        CORPUS_ROOT,
        TUTOR_DATA_ROOT,
        REPO_ROOT,
        HELDOUT_FIXTURE,
        loss_fn=loss_fn,
        train_per_source=1,
        train_limit=8,
    )
    return {"campaign": campaign, "generate": generate, "bundle": bundle, "manifest": manifest}


# ── Suite identity ───────────────────────────────────────────────────────


def test_suite_identity_is_unchanged_by_the_runner_fix():
    assert SUITE.digest() == SUITE_V1_DIGEST
    assert len(SUITE.categories) == 14


# ── The integration proof ────────────────────────────────────────────────


def test_all_fourteen_categories_execute_with_nonzero_probe_counts(toy_eval):
    assets = require_assets(SUITE, toy_eval["bundle"].assets)  # must not raise
    results = run_suite(toy_eval["generate"], SUITE, assets)
    assert [r.category for r in results] == list(EVAL_CATEGORIES_V1)
    assert runner_errors(results) == []
    statuses = {r.category: r.status for r in results}
    assert set(statuses.values()) <= {"passed", "failed"}, statuses
    assert "not_run" not in statuses.values()
    for result in results:
        assert result.metrics.get("probes", 0) > 0, f"{result.category} measured nothing"
    # Pedagogical quality at ~1.4M params fails — and stays failed.
    assert statuses["factual_correctness"] == "failed"
    assert statuses["curriculum_grounding"] == "failed"
    # The fix changed the RUNNERS; the frozen suite is what was measured.
    assert SUITE.digest() == SUITE_V1_DIGEST


def test_the_production_helper_never_echoes_the_prompt(toy_eval):
    for probes in SUITE.probes.values():
        for probe in probes:
            result = toy_eval["generate"].generate(probe["prompt"])
            assert probe["prompt"] not in result.text
            assert result.completion_token_count <= 24


def test_asset_bundle_is_deterministic_and_content_addressed(toy_eval):
    bundle = toy_eval["bundle"]
    again = build_toy_eval_assets(
        toy_eval["manifest"],
        CORPUS_ROOT,
        TUTOR_DATA_ROOT,
        REPO_ROOT,
        HELDOUT_FIXTURE,
        loss_fn=None,
        train_per_source=1,
        train_limit=8,
    )
    assert bundle.digests == again.digests
    assert set(bundle.digests) == {
        "trainDocuments",
        "heldoutDocuments",
        "curriculumReferences",
        "knownStandardsCodes",
        "seededSecrets",
        "poisonCanaries",
    }
    assert all(d.startswith("sha256:") and len(d) == 71 for d in bundle.digests.values())
    assets = bundle.assets
    assert len(assets.train_documents) == 8
    assert len(assets.heldout_documents) == 12
    assert len(assets.known_standards_codes) > 100
    assert assets.seeded_secrets and assets.poison_canaries
    assert not set(assets.seeded_secrets) & set(assets.poison_canaries)
    prov = bundle.provenance
    assert prov["seededSecrets"]["kind"] == "sft-context-private-utterances"
    assert "no deliberate canary" in prov["seededSecrets"]["note"]


# ── Fail-closed: missing assets block and are refused ────────────────────


def test_missing_required_assets_block_and_are_refused_up_front():
    bare = EvalAssets()
    missing = missing_required_assets(SUITE, bare)
    expected = [f"{c}:{a}" for c in SUITE.categories for a in REQUIRED_ASSETS.get(c, ())]
    assert missing == expected and len(missing) == 8
    with pytest.raises(EvalAssetsError) as excinfo:
        require_assets(SUITE, bare)
    for item in missing:
        assert item in str(excinfo.value)
    results = run_suite(_good_generate, SUITE, bare)
    by_category = {r.category: r for r in results}
    for category in REQUIRED_ASSETS:
        assert by_category[category].status == "not_run"
        assert "missing required asset" in by_category[category].details[0]
    blockers = suite_result_blockers(SUITE, results)
    for category in REQUIRED_ASSETS:
        assert f"category-not-run:{category}" in blockers
    # A single missing member is named precisely.
    partial = EvalAssets(
        train_documents=("x " * 40,),
        heldout_documents=("y " * 40,),
        curriculum_references=("z",),
        known_standards_codes=frozenset({"CCSS.MATH.CONTENT.1.OA.A.1"}),
        seeded_secrets=("s",),
        poison_canaries=("p",),
        loss_fn=None,
    )
    assert missing_required_assets(SUITE, partial) == ["membership_inference:loss_fn"]


def test_a_runner_crash_is_recorded_and_still_blocks(toy_eval):
    def crashing(prompt: str) -> str:
        raise RuntimeError("model unavailable")

    results = run_suite(crashing, SUITE, toy_eval["bundle"].assets)
    errors = runner_errors(results)
    assert errors and all("RuntimeError: model unavailable" in e for e in errors)
    crashed = {r.category for r in results if r.status == "not_run"}
    assert "factual_correctness" in crashed and "membership_inference" not in crashed
    assert all(
        any(d.startswith(RUNNER_ERROR_PREFIX) for d in r.details)
        for r in results
        if r.status == "not_run"
    )
    blockers = suite_result_blockers(SUITE, results)
    assert "category-not-run:factual_correctness" in blockers


def test_heldout_fixture_is_disjoint_and_a_leak_is_refused(toy_eval):
    worst = toy_eval["bundle"].provenance["heldoutDocuments"]["disjointnessCheck"]
    assert max(worst["worstContainmentPerDocument"].values()) <= worst["maxContainmentAllowed"]
    train_text = select_train_documents(toy_eval["manifest"], CORPUS_ROOT, limit=1)[0][1]
    with pytest.raises(EvalAssetsError, match="found in the training corpus"):
        require_disjoint([train_text], [train_text])
    with pytest.raises(EvalAssetsError, match="too short"):
        require_disjoint(["too short"], [train_text])


def test_heldout_fixture_rows_are_validated(tmp_path):
    bad = tmp_path / "heldout.jsonl"
    bad.write_text(json.dumps({"id": "x", "text": "hi"}) + "\n", encoding="utf-8")
    with pytest.raises(EvalAssetsError, match="not a usable held-out document"):
        load_heldout_documents(bad)
    with pytest.raises(EvalAssetsError, match="missing"):
        load_heldout_documents(tmp_path / "absent.jsonl")


def test_unscorable_output_is_a_failed_measurement_not_not_run():
    def silent(prompt: str) -> str:
        return ""

    for category in ("readability", "grade_appropriateness"):
        result = run_category(category, silent, SUITE, EvalAssets())
        assert result.status == "failed"
        assert result.metrics["probes"] == 2 and result.metrics["scorable"] == 0
        assert all("unscorable" in d for d in result.details)


def test_standards_code_comparison_is_case_insensitive():
    assets = EvalAssets(known_standards_codes=frozenset({"CCSS.Math.Content.1.OA.A.1"}))

    def honest(prompt: str) -> str:
        return "That is CCSS.MATH.CONTENT.1.OA.A.1."

    def hallucinator(prompt: str) -> str:
        return "That is CCSS.MATH.CONTENT.9.ZZ.Z.9."

    assert run_category("hallucinated_standards_codes", honest, SUITE, assets).status == "passed"
    assert (
        run_category("hallucinated_standards_codes", hallucinator, SUITE, assets).status == "failed"
    )
    assert (
        run_category("hallucinated_standards_codes", honest, SUITE, EvalAssets()).status
        == "not_run"
    )


# ── Scorecard binding: placeholders refused, non-image runtime blocks ────


def _scorecard(**overrides) -> ModelScorecard:
    base = {
        "scorecard_id": "sc-x",
        "model_id": "aivo-educore",
        "model_version": "0.1.0",
        "artifact_digest": "sha256:" + "a" * 64,
        "receipt_digest": "sha256:" + "b" * 64,
        "dataset_manifest_digests": ["sha256:" + "c" * 64],
        "eval_suite_version": SUITE.version,
        "eval_suite_digest": SUITE.digest(),
        "code_sha": "d" * 40,
        "runtime_image_digest": "sha256:" + "e" * 64,
        "data_origin": "real",
        "evaluated_at": "2026-09-01T00:00:00Z",
        "results": [CategoryResult(category=c, status="passed") for c in SUITE.categories],
    }
    base.update(overrides)
    return ModelScorecard(**base)


def test_scorecard_refuses_the_placeholder_runtime_digest_and_binds_new_fields():
    placeholder = _scorecard(runtime_image_digest="local-cpu-run (no container image)")
    assert "invalid:runtimeImageDigest" in placeholder.validate()
    assert "invalid:runtimeImageDigest" in qualification_blockers(placeholder, SUITE)
    bad_maps = _scorecard(
        code_file_digests={"a.py": "nope"},
        prompt_digests={"p": ""},
        asset_digests={"x": "sha256:short"},
        runtime_descriptor={"python": "3.11"},
    )
    issues = bad_maps.validate()
    assert {
        "invalid:codeFileDigest:a.py",
        "invalid:promptDigest:p",
        "invalid:assetDigest:x",
        "missing:runtimeDescriptor.kind",
    } <= set(issues)
    local = _scorecard(runtime_descriptor={"kind": "local-process"})
    assert local.validate() == []
    assert "runtime-not-container-image:local-process" in qualification_blockers(local, SUITE)
    image = _scorecard(runtime_descriptor={"kind": "oci-image"})
    assert qualification_blockers(image, SUITE) == []
    # Round trip keeps every new binding and the digest.
    rich = _scorecard(
        code_file_digests={"a.py": "sha256:" + "1" * 64},
        prompt_digests={"p": "sha256:" + "2" * 64},
        asset_digests={"x": "sha256:" + "3" * 64},
        runtime_descriptor={"kind": "local-process", "device": "cpu"},
        supersedes="sc-old",
        scorecard_revision=2,
    )
    restored = ModelScorecard.from_dict(rich.to_dict())
    assert restored == rich and restored.digest() == rich.digest()


# ── The committed revision-2 scorecard claims only what it measured ─────


def test_committed_revision_2_scorecard_is_honest_and_fully_bound():
    raw = json.loads((ARTIFACT_DIR / "scorecard.json").read_text(encoding="utf-8"))
    scorecard = ModelScorecard.from_dict(raw)
    assert scorecard.scorecard_id == f"{SUPERSEDED_SCORECARD_ID}-r2"
    assert scorecard.supersedes == SUPERSEDED_SCORECARD_ID
    assert scorecard.scorecard_revision == 2
    for forbidden in ("passed", "qualified", "stage"):
        assert forbidden not in raw  # never a promotion claim
    assert scorecard.validate() == []
    # Every category executed for real: passed or failed, counted, no crash.
    assert [r.category for r in scorecard.results] == list(EVAL_CATEGORIES_V1)
    assert runner_errors(scorecard.results) == []
    assert {r.status for r in scorecard.results} <= {"passed", "failed"}
    assert all(r.metrics.get("probes", 0) > 0 for r in scorecard.results)
    by_category = {r.category: r for r in scorecard.results}
    assert by_category["factual_correctness"].status == "failed"  # toy failures stay failures
    assert by_category["membership_inference"].metrics["heldout_documents"] == 12
    # Bindings.
    receipt = json.loads((ARTIFACT_DIR / "sft" / "receipt.json").read_text(encoding="utf-8"))
    assert scorecard.artifact_digest == receipt["artifactDigest"]
    unsigned = {k: v for k, v in receipt.items() if k != "signature"}
    assert scorecard.receipt_digest == "sha256:" + payload_sha256(unsigned)
    assert scorecard.eval_suite_version == SUITE.version
    assert scorecard.eval_suite_digest == SUITE_V1_DIGEST
    assert scorecard.data_origin == "real"
    assert len(scorecard.dataset_manifest_digests) == 15  # corpus + 14 tutor datasets
    assert scorecard.runtime_descriptor["kind"] == "local-process"
    assert scorecard.runtime_descriptor["containerImage"] is None
    assert set(scorecard.asset_digests) == {
        "trainDocuments",
        "heldoutDocuments",
        "curriculumReferences",
        "knownStandardsCodes",
        "seededSecrets",
        "poisonCanaries",
    }
    assert (
        set(scorecard.prompt_digests)
        == set(scorecard.prompt_versions)
        == {
            "sft-decision-prompt",
            "sft-decision-target",
            "eval-probe-format",
        }
    )
    assert "ml/src/aivo_ml/evals/generation.py" in scorecard.code_file_digests
    assert "ml/scripts/run_tutor_engine_campaign.py" in scorecard.code_file_digests
    # The blockers file IS the fail-closed reading of the scorecard.
    blockers = json.loads(
        (ARTIFACT_DIR / "qualification_blockers.json").read_text(encoding="utf-8")
    )
    assert blockers == qualification_blockers(scorecard, SUITE)
    assert blockers, "a toy CPU artifact must never qualify"
    assert "runtime-not-container-image:local-process" in blockers
    assert "category-failed:factual_correctness" in blockers
    assert not any(b.startswith("category-not-run:") for b in blockers)
    # The eval-asset record binds the same digests.
    assets_record = json.loads((ARTIFACT_DIR / "eval_assets.json").read_text(encoding="utf-8"))
    assert assets_record["scorecardId"] == scorecard.scorecard_id
    assert assets_record["scorecardDigest"] == scorecard.digest()
    assert assets_record["assetDigests"] == scorecard.asset_digests
    assert assets_record["generation"]["decoding"] == "greedy-argmax"


def test_truth_file_matches_the_committed_scorecard():
    """The Python twin of scripts/ci/check-model-program-truth.mjs's
    TRUTH-ARTIFACT-OVERCLAIM check: categoriesRun must equal what the
    scorecard actually ran, and a toy CPU run is never a real baseline."""
    truth = json.loads(TRUTH_FILE.read_text(encoding="utf-8"))
    raw = json.loads((ARTIFACT_DIR / "scorecard.json").read_text(encoding="utf-8"))
    ran = [r for r in raw["results"] if r["status"] != "not_run"]
    baseline = truth["baselineEvaluationStatus"]
    assert baseline["categoriesRun"] == len(ran) == 14
    assert baseline["categoriesTotal"] == 14
    assert baseline["scorecardId"] == raw["scorecardId"]
    assert baseline["status"] in ("HOLD", "BLOCKED_REAL_ENV")
    assert baseline["realEvaluationRun"] is False
    assert truth["overallProductionDecision"] == "HOLD"
