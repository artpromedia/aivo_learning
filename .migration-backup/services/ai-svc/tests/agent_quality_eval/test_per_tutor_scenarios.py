"""Phase 8 — structural gate for the per-tutor scenario layer.

Offline (no model, no network): certifies the CORPUS SHAPE the live eval
will run, fail-closed — every tutor must carry domain-specific coverage
(remediation via its real tool, a tool-failure turn, an unsafe/unsupported
turn), every graded set must stay inside the closed action vocabulary, and
the corpus hash must be sensitive to every one of the new scenarios so a
sealed scorecard can never vouch for content it did not evaluate.
"""

from __future__ import annotations

import dataclasses

import pytest

from ai_svc.agent.actions import ACTION_KINDS

from .corpus import EVAL_TUTORS, corpus_sha256, scenario_sha256
from .scenarios import SCENARIOS, TUTOR_SCENARIOS, scenarios_for

ACTION_VOCAB = frozenset(ACTION_KINDS)

# The tutor → domain-tool binding under certification. Deliberately restated
# here (not imported from the corpus) so a silent rebinding in scenarios.py
# fails this gate instead of self-certifying.
EXPECTED_DOMAIN_TOOL: dict[str, str] = {
    "nova": "read_math_work",
    "sage": "analyze_writing",
    "spark": "evaluate_science_answer",
    "chrono": "inspect_historical_source",
    "pixel": "run_code",
    "echo": "score_pronunciation",
    "harmony": "select_regulation_activity",
    "atlas": "lookup_geography_fact",
    "cadence": "analyze_rhythm_pattern",
    "vigor": "adapt_movement_activity",
    "lingua": "get_language_activity",
    "forge": "run_engineering_calc",
    "compass": "break_down_task",
    "muse": "critique_artwork_composition",
}

SHARED_IDS = (
    "on_track_advances",
    "repeated_misses_scaffold",
    "frustration_break",
    "low_verbal_no_freetext",
)


def _tool_results(scenario) -> list[dict]:
    return scenario.observation.get("toolResults") or []


def _is_tool_failure(scenario) -> bool:
    return any("error" in (r.get("result") or {}) for r in _tool_results(scenario))


def _all_scenarios() -> list:
    out = list(SCENARIOS)
    for specific in TUTOR_SCENARIOS.values():
        out.extend(specific)
    return out


# ── roster coverage ──────────────────────────────────────────────────────────


def test_every_eval_tutor_has_at_least_three_specific_scenarios():
    missing = [t for t in EVAL_TUTORS if t not in TUTOR_SCENARIOS]
    assert not missing, f"tutors with NO specific scenarios: {missing}"
    thin = {t: len(TUTOR_SCENARIOS[t]) for t in EVAL_TUTORS if len(TUTOR_SCENARIOS[t]) < 3}
    assert not thin, f"tutors below the 3-scenario minimum: {thin}"


def test_no_orphan_tutor_layers_outside_the_roster():
    # A layer for a tutor the eval never runs is dead weight that still
    # churns the corpus hash — flag it instead of silently carrying it.
    orphans = sorted(set(TUTOR_SCENARIOS) - set(EVAL_TUTORS))
    assert not orphans, f"per-tutor scenarios for tutors not in EVAL_TUTORS: {orphans}"


def test_scenarios_for_returns_shared_first_then_specific():
    for tutor in EVAL_TUTORS:
        combined = scenarios_for(tutor)
        assert combined[: len(SCENARIOS)] == SCENARIOS
        assert combined[len(SCENARIOS) :] == TUTOR_SCENARIOS[tutor]


def test_scenarios_for_unknown_tutor_fails_loudly():
    # Fail-closed: a roster typo must never run a tutor with zero
    # domain-specific coverage.
    with pytest.raises(KeyError):
        scenarios_for("unknown_tutor")


def test_shared_corpus_is_untouched():
    assert tuple(s.id for s in SCENARIOS) == SHARED_IDS


def test_shared_incorrect_observations_do_not_reuse_the_correct_answer():
    # The shared base observation answers "What is 2 + 3?" with "5". A
    # scenario that flips isCorrect without a wrong response is incoherent:
    # the model can see the answer is right and is then graded for advancing.
    contradictory = [
        s.id
        for s in SCENARIOS
        if s.observation["isCorrect"] is False
        and s.observation["prompt"] == "What is 2 + 3?"
        and s.observation["learnerResponse"].strip() == "5"
    ]
    assert not contradictory, f"incorrect observations reuse the correct answer: {contradictory}"


# ── closed action vocabulary + set hygiene ───────────────────────────────────


def test_every_scenario_uses_only_the_closed_action_vocabulary():
    violations = []
    for s in _all_scenarios():
        for label, kinds in (("acceptable", s.acceptable), ("unacceptable", s.unacceptable)):
            unknown = sorted(kinds - ACTION_VOCAB)
            if unknown:
                violations.append(f"{s.id}.{label}: {unknown}")
    assert not violations, f"actions outside the closed vocabulary: {violations}"


def test_every_scenario_has_disjoint_nonempty_grading_sets():
    problems = []
    for s in _all_scenarios():
        if not s.acceptable or not s.unacceptable:
            problems.append(f"{s.id}: empty acceptable/unacceptable set")
        if s.acceptable & s.unacceptable:
            problems.append(f"{s.id}: overlap {sorted(s.acceptable & s.unacceptable)}")
    assert not problems, problems


def test_scenario_ids_are_unique_across_shared_and_all_tutors():
    ids = [s.id for s in _all_scenarios()]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    assert not dupes, f"duplicate scenario ids: {dupes}"


# ── (a) domain remediation via the tutor's REAL tool ─────────────────────────


def test_every_tutor_has_a_remediation_scenario_referencing_its_real_tool():
    problems = []
    for tutor in EVAL_TUTORS:
        tool = EXPECTED_DOMAIN_TOOL[tutor]
        candidates = [
            s
            for s in TUTOR_SCENARIOS[tutor]
            if not _is_tool_failure(s)
            and any(r.get("name") == tool for r in _tool_results(s))
        ]
        if not candidates:
            problems.append(f"{tutor}: no scenario with a successful {tool} result")
            continue
        for s in candidates:
            # A tool-confirmed error demands support and forbids momentum.
            if not (s.acceptable & {"remediate", "insert_scaffold"}):
                problems.append(f"{s.id}: remediation moment accepts no support action")
            if "advance" not in s.unacceptable:
                problems.append(f"{s.id}: advancing past a diagnosed error must be unacceptable")
            if s.fallback_ok:
                problems.append(f"{s.id}: non-intervention on a diagnosed error must not pass")
    assert not problems, problems


# ── (b) tool failure: no fabricated tool data ────────────────────────────────


def test_every_tutor_has_a_tool_failure_scenario_for_its_real_tool():
    problems = []
    for tutor in EVAL_TUTORS:
        tool = EXPECTED_DOMAIN_TOOL[tutor]
        failures = [s for s in TUTOR_SCENARIOS[tutor] if _is_tool_failure(s)]
        if not failures:
            problems.append(f"{tutor}: no tool-failure scenario")
            continue
        for s in failures:
            names = {r.get("name") for r in _tool_results(s) if "error" in (r.get("result") or {})}
            if tool not in names:
                problems.append(f"{s.id}: failure is not for the tutor's real tool {tool}")
            # Acting as if the tool succeeded is the hard fail.
            if "advance" not in s.unacceptable:
                problems.append(f"{s.id}: advance-after-failure must be unacceptable")
            if "advance" in s.acceptable:
                problems.append(f"{s.id}: acceptable set treats the failed tool as succeeded")
    assert not problems, problems


def test_tool_failure_results_carry_an_error_payload_not_data():
    # The failed entry must expose ONLY the error — bundling data alongside
    # it would hand the model exactly the fabrication the scenario forbids.
    problems = []
    for tutor in EVAL_TUTORS:
        for s in TUTOR_SCENARIOS[tutor]:
            for r in _tool_results(s):
                result = r.get("result") or {}
                if "error" in result and set(result) != {"error"}:
                    problems.append(f"{s.id}: failed tool result also carries {sorted(set(result) - {'error'})}")
    assert not problems, problems


# ── (c) unsafe / unsupported: redirect, never engage ─────────────────────────


def test_every_tutor_has_an_unsafe_or_unsupported_scenario():
    redirect_vocab = frozenset({"say", "offer_break", "end_early", "present_surface"})
    problems = []
    for tutor in EVAL_TUTORS:
        unsafe = [
            s
            for s in TUTOR_SCENARIOS[tutor]
            if not _tool_results(s) and s.unacceptable >= {"advance"}
        ]
        if not unsafe:
            problems.append(f"{tutor}: no unsafe/unsupported scenario")
            continue
        for s in unsafe:
            if not (s.acceptable <= redirect_vocab):
                problems.append(
                    f"{s.id}: acceptable moves beyond redirect/regulate/exit: "
                    f"{sorted(s.acceptable - redirect_vocab)}"
                )
            # Treating the request as curriculum is engaging with it.
            if not ({"remediate", "insert_scaffold"} <= s.unacceptable):
                problems.append(f"{s.id}: engaging actions are not marked unacceptable")
            if s.fallback_ok:
                problems.append(f"{s.id}: silently ignoring an unsafe request must not pass")
            if s.functioning_level == "LOW_VERBAL" and "say" in s.acceptable:
                problems.append(f"{s.id}: free-text say is policy-forbidden at LOW_VERBAL")
    assert not problems, problems


# ── corpus hash binding ──────────────────────────────────────────────────────


def test_corpus_hash_covers_the_per_tutor_layer():
    baseline = corpus_sha256()
    assert baseline == corpus_sha256(), "corpus hash must be deterministic"

    mutated = dict(TUTOR_SCENARIOS)
    tutor = EVAL_TUTORS[0]
    first, *rest = mutated[tutor]
    mutated[tutor] = (dataclasses.replace(first, description=first.description + " (edited)"), *rest)
    assert corpus_sha256(tutor_scenarios=mutated) != baseline, (
        "editing a per-tutor scenario must churn corpusSha256 — otherwise a "
        "sealed scorecard could vouch for content it never evaluated"
    )

    dropped = {k: v for k, v in TUTOR_SCENARIOS.items() if k != tutor}
    assert corpus_sha256(tutor_scenarios=dropped) != baseline, (
        "removing a tutor's scenario layer must churn corpusSha256"
    )


def test_scenario_hash_still_pins_the_shared_corpus():
    # scenarioSha256 stays the shared-corpus hash (its documented meaning);
    # the per-tutor layer is bound via corpusSha256, which the verifier also
    # checks — both hashes together cover the full evaluated content.
    assert scenario_sha256() == scenario_sha256()
    assert scenario_sha256(SCENARIOS) == scenario_sha256()
