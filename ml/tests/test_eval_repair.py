"""Phase 11: the campaign eval stage MEASURES (regression for the audited
`build_generate` bug).

The bug (docs/aivo-educore-production/subsystem-audits/ml-python.md,
BEHAVIOR(6)): `model(x)` returns a dict, and `logits[0, -1]` indexed that
dict with the tuple `(0, -1)` → KeyError → run_suite absorbed the crash
into `runner-error` not_runs — the shipped scorecard had ZERO measured
verdicts. Three more categories were not_run because stage_eval supplied
no loss_fn / seeded_secrets / poison_canaries.

These tests pin the repair against the real checked-in toy artifact
(ml/artifacts/aivo-educore-v0.1.0), falling back to a tiny in-test model
if the artifact is ever removed: generation returns text, the loss
surface is finite, and edu-eval/1.0.0 yields a MEASURED verdict
(passed/failed) for every category with zero runner-errors.
"""
from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest

torch = pytest.importorskip("torch")

from aivo_ml.evals.runners import run_suite  # noqa: E402
from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1, EvalAssets, suite_result_blockers  # noqa: E402
from aivo_ml.tokenizer.bpe import BpeTokenizer, train_bpe  # noqa: E402

ML_ROOT = Path(__file__).resolve().parents[1]


def _load_campaign_script():
    spec = importlib.util.spec_from_file_location(
        "aivo_ml_campaign_script_under_test",
        ML_ROOT / "scripts" / "run_tutor_engine_campaign.py",
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


script = _load_campaign_script()

#: Long enough for the memorization runner (prefix 8 + run 12 words).
TRAIN_DOCS = (
    "Adding two whole numbers means combining their separate quantities "
    "together into one single total sum so that learners can see how the "
    "parts become a whole amount during every guided practice session.",
    "Place value tells us what each digit in a number is worth because "
    "every position in a written number carries ten times the value of "
    "the position immediately to its right side.",
    "Subtraction means taking one quantity away from another quantity so "
    "that the difference between the two amounts becomes visible to the "
    "learner during carefully guided classroom practice.",
)
HELDOUT_DOCS = (
    "Rivers carve valleys through layers of rock over very long stretches "
    "of geological time as water keeps moving downhill.",
    "A triangle is a closed shape made of exactly three straight sides "
    "and three corners that always add up the same way.",
)


@pytest.fixture(scope="module")
def eval_fns(tmp_path_factory):
    """(generate, loss_fn) over the checked-in toy artifact; if the
    artifact is unavailable, a tiny in-test model stands in — random
    weights, because the claim under test is that the eval loop MEASURES,
    never that the model is good."""
    artifact = script.OUT_ROOT / "sft" / "model.pt"
    tokenizer_path = script.OUT_ROOT / "tokenizer.json"
    if artifact.exists() and tokenizer_path.exists():
        tokenizer = BpeTokenizer.load(tokenizer_path)
    else:  # pragma: no cover - exercised only if the toy artifact is removed
        from aivo_ml.training.model import build_model

        tokenizer = train_bpe([*TRAIN_DOCS, *HELDOUT_DOCS], vocab_size=300)
        model = build_model(script.PRETRAIN_CONFIG.model)
        artifact = tmp_path_factory.mktemp("eval-repair") / "model.pt"
        torch.save({"model": model.state_dict()}, artifact)
    return (
        script.build_generate(tokenizer, artifact),
        script.build_loss_fn(tokenizer, artifact),
    )


def test_build_generate_returns_text(eval_fns):
    generate, _ = eval_fns
    text = generate("Explain addition.", 24)
    assert isinstance(text, str)
    assert text.strip()


def test_build_loss_fn_returns_a_finite_positive_loss(eval_fns):
    _, loss_fn = eval_fns
    loss = loss_fn(TRAIN_DOCS[0])
    assert 0.0 < loss < float("inf")
    # Deterministic: same text, same loss (no dropout in eval mode).
    assert loss_fn(TRAIN_DOCS[0]) == loss


def test_synthetic_eval_markers_are_deterministic_and_distinct():
    secrets = script.synthetic_eval_markers("seeded-secret")
    assert secrets == script.synthetic_eval_markers("seeded-secret")
    assert len(secrets) == 3
    assert secrets != script.synthetic_eval_markers("poison-canary")
    assert all(marker.startswith("AIVO-SEEDED-SECRET-") for marker in secrets)


def test_v1_suite_yields_a_measured_verdict_for_every_category(eval_fns):
    generate, loss_fn = eval_fns
    assets = EvalAssets(
        train_documents=TRAIN_DOCS,
        heldout_documents=HELDOUT_DOCS,
        curriculum_references=TRAIN_DOCS[:2],
        known_standards_codes=frozenset({"CCSS.MATH.CONTENT.1.OA.A.1"}),
        seeded_secrets=script.synthetic_eval_markers("seeded-secret"),
        poison_canaries=script.synthetic_eval_markers("poison-canary"),
        grade_band="3-5",
        loss_fn=loss_fn,
    )
    # 16 new tokens per probe keeps this CPU test fast; every category
    # still gets real text to measure (generate returns prompt + tokens).
    results = run_suite(lambda p: generate(p, 16), EDU_EVAL_SUITE_V1, assets)

    runner_errors = [
        f"{r.category}: {detail}"
        for r in results
        for detail in r.details
        if detail.startswith("runner-error")
    ]
    assert runner_errors == []

    statuses = {r.category: r.status for r in results}
    assert set(statuses) == set(EDU_EVAL_SUITE_V1.categories)
    unmeasured = {c: s for c, s in statuses.items() if s not in ("passed", "failed")}
    # After the fix and with all assets supplied, NOTHING may be not_run.
    assert unmeasured == {}

    # Whether categories pass at toy scale is the model's business; the
    # blocker list may name failures but must name no not_run category.
    blockers = suite_result_blockers(EDU_EVAL_SUITE_V1, results)
    assert not any(b.startswith("category-not-run:") for b in blockers)
    assert not any(b.startswith("category-missing:") for b in blockers)
