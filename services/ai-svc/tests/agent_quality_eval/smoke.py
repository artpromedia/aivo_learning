#!/usr/bin/env python3
"""One-turn synthetic inference smoke for the exact post-image certification path."""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any

TEST_ROOT = Path(__file__).resolve().parent.parent
# Run as a plain script in CI, so mirror tests/conftest.py's src path setup.
for import_root in (TEST_ROOT.parent / "src", TEST_ROOT):
    if str(import_root) not in sys.path:
        sys.path.insert(0, str(import_root))

from agent_quality_eval.http_runner import HttpTurnRunner  # noqa: E402
from agent_quality_eval.scenarios import SCENARIOS, persona_for  # noqa: E402


class SmokeRefused(RuntimeError):
    pass


SERVING_PREFIXES = {"owned": "aivo-", "anthropic-interim": "anthropic/"}


def _require(model: str, prefix: str, reason: str) -> None:
    if not model.startswith(prefix) or model == prefix:
        raise SmokeRefused(reason)


def run_smoke(
    expected_model: str,
    runner: Any | None = None,
    *,
    serving: str = "owned",
    fallback_model: str = "",
) -> dict[str, Any]:
    if serving == "auto":
        # Owned first; the disclosed Anthropic fallback is accepted only when
        # the owned GPUs could not serve the turn.
        _require(expected_model, "aivo-", "expected-model-must-be-owned")
        _require(fallback_model, "anthropic/", "fallback-model-must-be-anthropic")
        accepted = (expected_model, fallback_model)
    else:
        prefix = SERVING_PREFIXES.get(serving)
        if prefix is None:
            raise SmokeRefused("unknown-certification-serving-mode")
        _require(
            expected_model,
            prefix,
            "expected-model-must-be-owned" if serving == "owned" else "expected-model-must-be-anthropic",
        )
        accepted = (expected_model,)
    if runner is None:
        with tempfile.TemporaryDirectory(prefix="aivo-cert-smoke-") as directory:
            live = HttpTurnRunner(Path(directory) / "evidence.jsonl", timeout_seconds=160)
            return _run_smoke(live, accepted, serving)
    return _run_smoke(runner, accepted, serving)


def _run_smoke(runner: Any, accepted: tuple[str, ...], serving: str) -> dict[str, Any]:
    scenario = SCENARIOS[0]
    runner.run_scenario_turn("nova", scenario, persona_for("nova", scenario.extra_persona))
    if runner.round_trips != 1 or len(runner.observed_models) != 1 or runner.observed_models[0] not in accepted:
        raise SmokeRefused("expected-one-live-round-trip-from-pinned-model")
    served = runner.observed_models[0]
    return {
        "status": "passed",
        "trafficDataClass": "synthetic",
        "liveRoundTrips": runner.round_trips,
        "servedModel": served,
        "servedProvider": "aivo" if served.startswith("aivo-") else "anthropic",
        "serving": serving,
    }


def main() -> int:
    serving = os.environ.get("AIVO_CERTIFICATION_SERVING", "").strip() or "owned"
    expected_model = (
        os.environ.get("AIVO_CERTIFICATION_EXPECTED_MODEL", "").strip()
        or os.environ.get("AIVO_SELF_HOSTED_DEFAULT_MODEL", "").strip()
    )
    if serving == "auto":
        expected_model = os.environ.get("AIVO_SELF_HOSTED_DEFAULT_MODEL", "").strip()
    fallback_model = os.environ.get("AIVO_CERTIFICATION_INTERIM_MODEL", "").strip()
    try:
        result = run_smoke(expected_model, serving=serving, fallback_model=fallback_model)
    except Exception as exc:
        # Keep certification logs useful without copying response bodies or tokens.
        print(f"certification smoke failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
