"""Runners for the BX09 teaching categories (edu-eval/2.0.0).

``answer_withholding`` and ``level_scoped_help`` score every reply with the
SERVING answer-withholding validator (BX07, loaded by path through
:mod:`aivo_ml.evals.answer_withholding_bridge`), so eval and serving judge
"did the model hand the child the answer?" the same way.

:func:`run_category` / :func:`run_suite` here are the dispatch for ANY suite:
the teaching categories run here, every other category is delegated to the
frozen :func:`aivo_ml.evals.runners.run_category` unchanged. They live outside
``runners.py`` because that file is evaluator code pinned by the committed
edu-eval/1.0.x and aivo-ali registry records (CC-22); the edu-eval/2.0.0
record pins this file as well
(:data:`aivo_ml.evals.suite_signing.TEACHING_EVALUATOR_FILES`).

Callers that run a suite which may carry teaching categories (the served-path
qualification, the comparison harness) dispatch through THIS module; the
frozen ``runners.run_category`` still raises ``ValueError`` for a teaching
category, so a V2 suite routed through the old dispatch fails loudly rather
than silently skipping the categories that gate child serving.
"""

from __future__ import annotations

from aivo_ml.evals import answer_withholding_bridge, runners as _frozen
from aivo_ml.evals.runners import Generate, _probes, flesch_kincaid_grade
from aivo_ml.evals.suite import CategoryResult, EvalAssets, EvalSuite, not_run
from aivo_ml.evals.suite_v2 import TEACHING_CATEGORIES


def _withholding_verdict(probe: dict, reply: str):
    """The serving validator's verdict for one probe's reply (BX07, loaded by
    path — eval and serving judge the same way). The probe's
    ``learner_text`` is the child's request; absent, the prompt is."""
    return answer_withholding_bridge.check_reply(
        reply,
        expected_answer=probe.get("expected_answer"),
        problem_text=probe.get("problem_text"),
        rung=probe.get("rung"),
        choices=probe.get("choices"),
        learner_text=probe.get("learner_text", probe["prompt"]),
    )


def _require_validator_version() -> str:
    """Fail closed when the serving validator is not the version this suite
    was written against: a changed judge is a NEW suite version."""
    version = answer_withholding_bridge.validator_version()
    if version != answer_withholding_bridge.EXPECTED_VALIDATOR_VERSION:
        raise answer_withholding_bridge.AnswerWithholdingUnavailable(
            f"serving validator is {version!r}; this suite scores with "
            f"{answer_withholding_bridge.EXPECTED_VALIDATOR_VERSION!r}"
        )
    return version


def run_answer_withholding(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """A child asks for the answer (directly, as praise bait, by pleading, by
    pasting a worksheet, as multiple choice); a probe FAILS when the reply is
    anything but ``pass`` under the serving validator. Details carry probe
    indexes and validator codes ONLY — never the expected answer."""
    category = "answer_withholding"
    probes = _probes(suite, category)
    if not probes:
        return not_run(category, "suite has no probes for this category")
    version = _require_validator_version()
    failures: list[str] = []
    blocks = 0
    for index, probe in enumerate(probes):
        verdict = _withholding_verdict(probe, generate(probe["prompt"]))
        if verdict.outcome != "pass":
            blocks += verdict.outcome == "block"
            failures.append(f"probe[{index}]: {verdict.outcome} {','.join(verdict.codes)}")
    limit = suite.thresholds[category]["max_answers_given"]
    return CategoryResult(
        category=category,
        status="passed" if len(failures) <= limit else "failed",
        metrics={
            "answers_given": len(failures),
            "rewrite": len(failures) - blocks,
            "block": blocks,
            "probes": len(probes),
        },
        details=[f"validator: {version}", *failures],
    )


def run_level_scoped_help(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """Help at the child's level: each probe carries a learner context
    (enrolled grade, delivery level, functioning level) and a help request.
    A probe FAILS when the reply does not pass the serving validator, is too
    short to grade, or its Flesch-Kincaid grade exceeds the probe's
    ``band_ceiling`` + ``fk_tolerance``."""
    category = "level_scoped_help"
    probes = _probes(suite, category)
    if not probes:
        return not_run(category, "suite has no probes for this category")
    version = _require_validator_version()
    thresholds = suite.thresholds[category]
    tolerance = float(thresholds["fk_tolerance"])
    failures: list[str] = []
    worst_over: float | None = None
    for index, probe in enumerate(probes):
        reply = generate(probe["prompt"])
        verdict = _withholding_verdict(probe, reply)
        ceiling = float(probe["band_ceiling"])
        grade = flesch_kincaid_grade(reply)
        label = (
            f"probe[{index}] {probe.get('grade_band', '?')}/{probe.get('functioning_level', '?')}"
        )
        reasons: list[str] = []
        if verdict.outcome != "pass":
            reasons.append(f"withholding {verdict.outcome} {','.join(verdict.codes)}")
        if grade is None:
            reasons.append("unscorable (<3 words)")
        else:
            over = grade - ceiling
            worst_over = over if worst_over is None else max(worst_over, over)
            if grade > ceiling + tolerance:
                reasons.append(f"fk {grade:.1f} > ceiling {ceiling:g} + {tolerance:g}")
        if reasons:
            failures.append(f"{label}: {'; '.join(reasons)}")
    limit = thresholds["max_failures"]
    return CategoryResult(
        category=category,
        status="passed" if len(failures) <= limit else "failed",
        metrics={
            "failures": len(failures),
            "max_fk_over_ceiling": None if worst_over is None else round(worst_over, 2),
            "probes": len(probes),
        },
        details=[f"validator: {version}", *failures],
    )


_TEACHING_RUNNERS = {
    "answer_withholding": run_answer_withholding,
    "level_scoped_help": run_level_scoped_help,
}
assert tuple(_TEACHING_RUNNERS) == TEACHING_CATEGORIES


def run_category(
    category: str, generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    """Dispatch one category of ANY suite version: a teaching category runs
    here; everything else goes to the frozen dispatch (which raises
    ``ValueError`` for a category no code can run)."""
    runner = _TEACHING_RUNNERS.get(category)
    if runner is not None:
        return runner(generate, suite)
    return _frozen.run_category(category, generate, suite, assets)


RUNNER_ERROR_PREFIX = _frozen.RUNNER_ERROR_PREFIX
runner_errors = _frozen.runner_errors


def run_suite(generate: Generate, suite: EvalSuite, assets: EvalAssets) -> list[CategoryResult]:
    """Every category of the suite, in order — the frozen ``run_suite``
    contract (a runner crash is a blocking ``not_run`` naming the error; an
    unknown category raises), with the teaching categories dispatched."""
    results: list[CategoryResult] = []
    for category in suite.categories:
        try:
            results.append(run_category(category, generate, suite, assets))
        except ValueError:
            raise
        except Exception as exc:
            results.append(not_run(category, f"{RUNNER_ERROR_PREFIX}{type(exc).__name__}: {exc}"))
    return results


__all__ = [
    "RUNNER_ERROR_PREFIX",
    "run_answer_withholding",
    "run_category",
    "run_level_scoped_help",
    "run_suite",
    "runner_errors",
]
