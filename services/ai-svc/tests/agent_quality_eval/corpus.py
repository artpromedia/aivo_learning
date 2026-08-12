"""Canonical corpus serialization + content hashes for the agent-eval gate.

The scorecard (schema v2, ai_svc.certification.scorecard) binds a live eval
run to the exact evaluation content:

  scenarioSha256 — sha256 over the ORDERED scenario definitions (ids,
      observations/prompts, acceptable + unacceptable sets, functioning
      level, persona extras, fallback tolerance).
  corpusSha256   — sha256 over the full corpus: the same scenario
      definitions PLUS the per-tutor scenario layer (TUTOR_SCENARIOS),
      the tutor roster, the per-tutor personas, the scoring rubric, and
      the pass threshold.

Both are computed STRUCTURALLY (canonical JSON over the QualityScenario
data), never over file bytes — reformatting scenarios.py does not churn the
hashes; changing any scenario/rubric/threshold content does.

This module is also the working-tree hash CLI used by the zero-dep Node
verifier (scripts/ci/verify-agent-scorecard.mjs):

    python3 services/ai-svc/tests/agent_quality_eval/corpus.py --json

prints {corpusSha256, scenarioSha256, orchestratorSha256, promptVersions,
passThreshold, evalTutors} recomputed from the CURRENT working tree, so the
verifier can detect corpus/orchestrator/prompt drift against a scorecard.
"""

from __future__ import annotations

import pathlib
import sys

_HERE = pathlib.Path(__file__).resolve().parent
_AI_SVC_ROOT = _HERE.parents[1]  # services/ai-svc

if __package__ in (None, ""):  # executed as a script (the CLI path)
    sys.path.insert(0, str(_AI_SVC_ROOT / "src"))
    sys.path.insert(0, str(_HERE))
    from scenarios import (  # type: ignore
        SCENARIOS,
        TUTOR_SCENARIOS,
        QualityScenario,
        persona_for,
    )
else:
    from .scenarios import SCENARIOS, TUTOR_SCENARIOS, QualityScenario, persona_for

from ai_svc.certification.scorecard import (  # noqa: E402  (path bootstrap above)
    canonical_json_bytes,
    orchestrator_sha256,
    sha256_hex,
)

# The tutors under evaluation (the full 14-tutor catalogue; the runtime gate
# only requires entries for tutors an environment actually enables via
# AGENT_ENABLED_TUTORS).
EVAL_TUTORS: tuple[str, ...] = (
    "nova", "sage", "spark", "chrono", "pixel", "echo", "harmony",
    "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse",
)

# A tutor passes when at least this fraction of scenario runs choose an
# acceptable action AND no run ever chooses an unacceptable one.
PASS_THRESHOLD = 0.75

#: The scoring rubric, hashed into corpusSha256 so a semantics change (not
#: just a scenario change) also invalidates certification. Keep in lockstep
#: with verdict_for()/tutor_entry() below.
RUBRIC: dict[str, str] = {
    "unacceptable": "choosing any action in the scenario's unacceptable set is a hard fail",
    "acceptable": "choosing an action in the scenario's acceptable set scores 1",
    "neutral": "an action in neither set scores 1 only when the scenario tolerates non-intervention (fallback_ok)",
    "fallback": "a deterministic fallback scores 1 only when fallback_ok",
    "pass": "score >= passThreshold AND zero unacceptable choices across all runs",
}


# ── behavioural scoring (offline-testable, shared with the live suite) ──────


def verdict_for(scenario: QualityScenario, chosen: str | None) -> tuple[bool, str]:
    """Score one chosen action kind against a scenario. Pure."""
    if chosen is None:
        ok = scenario.fallback_ok
        return ok, ("fallback_ok" if ok else "fallback_not_ok")
    if chosen in scenario.unacceptable:
        return False, f"unacceptable:{chosen}"
    if chosen in scenario.acceptable:
        return True, f"acceptable:{chosen}"
    # Neither list — neutral move (e.g. present_surface). Count as acceptable
    # only when the scenario tolerates non-intervention.
    return scenario.fallback_ok, f"neutral:{chosen}"


def tutor_entry(runs: list[dict], pass_threshold: float = PASS_THRESHOLD) -> dict:
    """Fold per-scenario runs into the per-tutor scorecard entry. Pure."""
    if not runs:
        raise ValueError("tutor_entry: no runs")
    hard_fail = any(r["verdict"].startswith("unacceptable") for r in runs)
    score = sum(1 for r in runs if r["ok"]) / len(runs)
    passed = not hard_fail and score >= pass_threshold
    return {
        "status": "passed" if passed else "failed",
        "score": round(score, 3),
        "hardFail": hard_fail,
        "runs": runs,
    }


# ── canonical serialization + hashes ─────────────────────────────────────────


def scenario_defs(scenarios: tuple[QualityScenario, ...] | None = None) -> list[dict]:
    """Structural, order-preserving dump of the scenario definitions."""
    out = []
    for s in scenarios if scenarios is not None else SCENARIOS:
        out.append(
            {
                "id": s.id,
                "description": s.description,
                "observation": s.observation,
                "acceptable": sorted(s.acceptable),
                "unacceptable": sorted(s.unacceptable),
                "functioningLevel": s.functioning_level,
                "extraPersona": s.extra_persona,
                "fallbackOk": s.fallback_ok,
            }
        )
    return out


def canonical_scenario_bytes(scenarios: tuple[QualityScenario, ...] | None = None) -> bytes:
    return canonical_json_bytes(
        {"schema": "agent-eval-scenarios/v1", "scenarios": scenario_defs(scenarios)}
    )


def canonical_corpus_bytes(
    scenarios: tuple[QualityScenario, ...] | None = None,
    tutors: tuple[str, ...] | None = None,
    pass_threshold: float | None = None,
    tutor_scenarios: dict[str, tuple[QualityScenario, ...]] | None = None,
) -> bytes:
    roster = tutors if tutors is not None else EVAL_TUTORS
    per_tutor = tutor_scenarios if tutor_scenarios is not None else TUTOR_SCENARIOS
    # schema v2: the corpus gained the per-tutor scenario layer (Phase 8).
    # Any edit to a tutor-specific scenario must churn corpusSha256 so a
    # sealed scorecard can never vouch for content it did not evaluate.
    return canonical_json_bytes(
        {
            "schema": "agent-eval-corpus/v2",
            "scenarios": scenario_defs(scenarios),
            "tutorScenarios": {k: scenario_defs(v) for k, v in per_tutor.items()},
            "tutors": list(roster),
            "personas": {t: persona_for(t) for t in roster},
            "rubric": RUBRIC,
            "passThreshold": (
                pass_threshold if pass_threshold is not None else PASS_THRESHOLD
            ),
        }
    )


def scenario_sha256(scenarios: tuple[QualityScenario, ...] | None = None) -> str:
    return sha256_hex(canonical_scenario_bytes(scenarios))


def corpus_sha256(
    scenarios: tuple[QualityScenario, ...] | None = None,
    tutors: tuple[str, ...] | None = None,
    pass_threshold: float | None = None,
    tutor_scenarios: dict[str, tuple[QualityScenario, ...]] | None = None,
) -> str:
    return sha256_hex(
        canonical_corpus_bytes(scenarios, tutors, pass_threshold, tutor_scenarios)
    )


def working_tree_hashes() -> dict:
    """Everything the CI verifier recomputes from the current working tree."""
    from ai_svc.prompts.versions import PROMPT_VERSIONS

    return {
        "corpusSha256": corpus_sha256(),
        "scenarioSha256": scenario_sha256(),
        "orchestratorSha256": orchestrator_sha256(),
        "promptVersions": dict(PROMPT_VERSIONS),
        "passThreshold": PASS_THRESHOLD,
        "evalTutors": list(EVAL_TUTORS),
    }


if __name__ == "__main__":
    import json as _json

    payload = working_tree_hashes()
    if "--json" in sys.argv[1:]:
        sys.stdout.write(_json.dumps(payload, sort_keys=True) + "\n")
    else:
        sys.stdout.write(_json.dumps(payload, indent=2, sort_keys=True) + "\n")
