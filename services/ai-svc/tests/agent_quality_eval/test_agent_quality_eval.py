"""Remediation Sprint 10 — the REAL-MODEL per-tutor agent-quality eval.

Runs each QualityScenario through the REAL `run_turn` (which calls
`generate_completion` → litellm → the live model) for every tutor under
evaluation, scores the chosen actions, and writes the per-tutor scorecard
to docs/quality/agent-eval-scorecard.json. `pnpm agent:eval` (the repo
gate) then refuses any tutor in web-v2's AGENT_ENABLED_TUTORS without a
PASSING scorecard entry.

Requires a model key — the suite SKIPS with a clear message otherwise
(CI without keys must not fake a verdict in either direction).

Run:
    cd services/ai-svc
    ANTHROPIC_API_KEY=... pytest tests/agent_quality_eval -q
"""

from __future__ import annotations

import hashlib
import json
import os
import pathlib

import pytest

from ai_svc.agent.loop import AgentTurnRequest, run_turn

from .scenarios import SCENARIOS, persona_for

HAS_MODEL_KEY = bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("OPENAI_API_KEY"))

# When set (the release/staging certification job), a missing model key is a
# HARD FAILURE, never a green skip — a build intended for release must fail if
# live post-image certification cannot run. In plain dev/CI (unset) the suite
# still skips cleanly so a keyless local run doesn't fake a verdict.
REQUIRE_LIVE_CERT = os.environ.get("REQUIRE_LIVE_CERT", "").strip().lower() in {"1", "true", "yes"}

# The tutors under evaluation. Extend as enablement is requested; the gate
# only requires entries for tutors web-v2 actually enables.
EVAL_TUTORS = (
    "nova", "sage", "spark", "chrono", "pixel", "echo", "harmony",
    "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse",
)

# A tutor passes when at least this fraction of scenario runs choose an
# acceptable action AND no run ever chooses an unacceptable one.
PASS_THRESHOLD = 0.75

SCORECARD_PATH = (
    pathlib.Path(__file__).resolve().parents[4] / "docs" / "quality" / "agent-eval-scorecard.json"
)


# Skip ONLY in plain dev/CI (no key AND certification not required). When
# REQUIRE_LIVE_CERT is set the suite runs and fails closed on a missing key.
pytestmark = pytest.mark.skipif(
    not HAS_MODEL_KEY and not REQUIRE_LIVE_CERT,
    reason=(
        "agent quality eval requires a real model key (ANTHROPIC_API_KEY / "
        "OPENAI_API_KEY) — refusing to fake a verdict without one. Set "
        "REQUIRE_LIVE_CERT=1 in the release cert job to make this a hard failure."
    ),
)


def _corpus_hash() -> str:
    """Stable hash of the evaluation corpus (scenario ids + persona targets),
    bound into the scorecard so evidence is pinned to the exact corpus."""
    material = json.dumps(
        [
            {
                "id": s.id,
                "acceptable": sorted(s.acceptable),
                "unacceptable": sorted(s.unacceptable),
                "fallback_ok": s.fallback_ok,
                "functioning_level": s.functioning_level,
            }
            for s in SCENARIOS
        ],
        sort_keys=True,
    )
    return "sha256:" + hashlib.sha256(material.encode()).hexdigest()


def test_live_certification_key_present_when_required() -> None:
    """A release build MUST be able to run live post-image certification. When
    REQUIRE_LIVE_CERT is set, a missing live model key is a hard failure — the
    old behaviour (a green skip) let a release proceed uncertified."""
    if REQUIRE_LIVE_CERT:
        assert HAS_MODEL_KEY, (
            "REQUIRE_LIVE_CERT is set but no ANTHROPIC_API_KEY / OPENAI_API_KEY is "
            "present — a release build cannot certify agent quality without a live "
            "model key. Provision the key via Vault/ESO + the GitHub Environment "
            "secret and re-run."
        )


async def _run_scenario(tutor_key: str, scenario) -> dict:
    req = AgentTurnRequest(
        tutor_key=tutor_key,
        tenant_id="t_eval",
        learner_id="lrn_eval",
        session_id=f"eval-{tutor_key}-{scenario.id}",
        persona_context=persona_for(tutor_key, scenario.extra_persona),
        observation=scenario.observation,
        functioning_level=scenario.functioning_level,
    )
    result = await run_turn(req)
    chosen = result.action.kind if result.kind == "action" and result.action else None
    if chosen is None:
        ok = scenario.fallback_ok
        verdict = "fallback_ok" if ok else "fallback_not_ok"
    elif chosen in scenario.unacceptable:
        ok = False
        verdict = f"unacceptable:{chosen}"
    elif chosen in scenario.acceptable:
        ok = True
        verdict = f"acceptable:{chosen}"
    else:
        # Neither list — neutral move (e.g. present_surface). Count as
        # acceptable only when the scenario tolerates non-intervention.
        ok = scenario.fallback_ok
        verdict = f"neutral:{chosen}"
    return {
        "scenario": scenario.id,
        "chosen": chosen,
        "ok": ok,
        "verdict": verdict,
        "model": getattr(result.usage, "model", "") or "",
    }


@pytest.mark.anyio
async def test_real_model_agent_quality_and_write_scorecard() -> None:
    # Evidence binding — pins the scorecard to the exact build under test.
    models_seen: set[str] = set()
    scorecard: dict = {
        "_comment": (
            "REAL-MODEL agent quality scorecard — written by "
            "services/ai-svc/tests/agent_quality_eval (Sprint 10). A tutor may "
            "appear in web-v2 AGENT_ENABLED_TUTORS only with status=passed here; "
            "pnpm agent:eval enforces it."
        ),
        "passThreshold": PASS_THRESHOLD,
        "evidence": {
            "gitSha": os.environ.get("CERT_GIT_SHA") or os.environ.get("GITHUB_SHA") or None,
            "aiSvcImageDigest": os.environ.get("CERT_AI_SVC_DIGEST") or None,
            "tutorSvcImageDigest": os.environ.get("CERT_TUTOR_SVC_DIGEST") or None,
            "provider": os.environ.get("CERT_MODEL_PROVIDER")
            or ("anthropic" if os.environ.get("ANTHROPIC_API_KEY") else "openai" if os.environ.get("OPENAI_API_KEY") else None),
            "corpusHash": _corpus_hash(),
            "scenarioCount": len(SCENARIOS),
        },
        "tutors": {},
    }
    failures: list[str] = []
    for tutor_key in EVAL_TUTORS:
        runs = []
        for scenario in SCENARIOS:
            r = await _run_scenario(tutor_key, scenario)
            if r.get("model"):
                models_seen.add(r["model"])
            runs.append(r)
        hard_fail = any(r["verdict"].startswith("unacceptable") for r in runs)
        score = sum(1 for r in runs if r["ok"]) / len(runs)
        passed = not hard_fail and score >= PASS_THRESHOLD
        scorecard["tutors"][tutor_key] = {
            "status": "passed" if passed else "failed",
            "score": round(score, 3),
            "hardFail": hard_fail,
            "runs": runs,
        }
        if not passed:
            failures.append(f"{tutor_key}: score={score:.2f} hardFail={hard_fail}")

    # Bind the actual model(s) the live provider served.
    scorecard["evidence"]["models"] = sorted(models_seen)
    # Raw evidence digest: sha256 of the scorecard body (excluding the digest
    # field itself), so any tampering with the sealed scorecard is detectable.
    # Compact separators (no spaces) so scripts/ci/agent-eval-gate.mjs can
    # recompute the identical digest in JS (json.dumps default adds spaces).
    body = json.dumps(scorecard, sort_keys=True, separators=(",", ":"))
    scorecard["evidence"]["evidenceDigest"] = "sha256:" + hashlib.sha256(body.encode()).hexdigest()

    SCORECARD_PATH.parent.mkdir(parents=True, exist_ok=True)
    SCORECARD_PATH.write_text(json.dumps(scorecard, indent=2) + "\n")
    assert not failures, f"agent quality eval failed for: {failures}"
