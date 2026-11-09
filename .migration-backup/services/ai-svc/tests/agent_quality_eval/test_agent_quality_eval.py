"""The REAL-MODEL per-tutor agent-quality eval (certification producer).

Two execution modes, recorded on the scorecard as ``executionMode``:

  post-image-http (the ONLY mode that can certify a release)
      AGENT_EVAL_TARGET_URL is set. Every QualityScenario turn goes through
      POST {url}/api/ai/tutor-agent/turn (X-Internal-Auth) of the RUNNING
      ai-svc image — the exact digest under certification, booted by
      .github/workflows/agent-certification.yml in an isolated docker
      network. Evidence records the raw HTTP request/response per
      round-trip; the served model identity comes from the RESPONSES and
      every assertion derives exclusively from actual live responses.

  in-process (PR pre-image signal / local dev only — never certifies)
      No target URL. Scenarios run through the checkout's `run_turn`
      (generate_completion → litellm → the live model). The verifier and
      the sealer both reject in-process scorecards for release.

Pipeline position (docs/quality/agent-certification.md):
  eval run (this file) → evidence JSONL → scripts/ci/upload_agent_evidence.py
  (uploads + writes manifest + SEALS the scorecard) →
  scripts/ci/verify-agent-scorecard.mjs (`pnpm agent:eval:verify`) →
  sealed scorecard mounted at deploy; ai-svc/tutor-svc verify it at boot.

In-process mode requires a model key — the suite SKIPS with a clear message
otherwise (CI without keys must not fake a verdict in either direction).
HTTP mode NEVER skips: the key lives inside the container under test, and an
unreachable/unauthenticated target is a hard failure.

Env contract (all optional locally, all REQUIRED in certification CI where
AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1 makes creation fail-closed):
  AGENT_EVAL_TARGET_URL     base URL of the RUNNING ai-svc image (HTTP mode)
  AGENT_EVAL_INTERNAL_AI_TOKEN  X-Internal-Auth shared secret (HTTP mode)
  GIT_SHA                   full 40-hex commit under evaluation
  AGENT_IMAGE_DIGEST        sha256:<64 hex> of the ai-svc image
  AGENT_TUTOR_IMAGE_DIGEST  sha256:<64 hex> of the tutor-svc image
  AGENT_EVAL_PROVIDER_NAME / AGENT_EVAL_PROVIDER_MODEL
                            pinned provider identity for the scorecard
  AGENT_EVAL_EVIDENCE_DIR   evidence/scorecard output dir
                            (default: <repo>/.sweep/agent-eval-evidence)
  AGENT_EVAL_SCORECARD_PATH scorecard path override

Run (in-process, local):
    cd services/ai-svc
    ANTHROPIC_API_KEY=... python3 -m pytest tests/agent_quality_eval -q
"""

from __future__ import annotations

import datetime as _dt
import json
import os
import pathlib

import pytest

from ai_svc.certification.scorecard import (
    build_scorecard,
    dump_scorecard,
    orchestrator_sha256 as compute_orchestrator_sha256,
    sha256_file,
)
from ai_svc.prompts.versions import PROMPT_VERSIONS

from .corpus import (
    EVAL_TUTORS,
    PASS_THRESHOLD,
    corpus_sha256,
    scenario_sha256,
    tutor_entry,
    verdict_for,
)
from .http_runner import HttpTurnRunner, http_mode_enabled
from .scenarios import persona_for, scenarios_for

HAS_MODEL_KEY = bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("OPENAI_API_KEY"))
HTTP_MODE = http_mode_enabled()

REPO_ROOT = pathlib.Path(__file__).resolve().parents[4]


def evidence_dir() -> pathlib.Path:
    raw = os.environ.get("AGENT_EVAL_EVIDENCE_DIR")
    return pathlib.Path(raw) if raw else REPO_ROOT / ".sweep" / "agent-eval-evidence"


def scorecard_path() -> pathlib.Path:
    raw = os.environ.get("AGENT_EVAL_SCORECARD_PATH")
    return pathlib.Path(raw) if raw else evidence_dir() / "agent-eval-scorecard.json"


# In-process mode without a key skips (never fakes a verdict). HTTP mode
# never skips — the provider key lives INSIDE the image under test and any
# target failure is a hard error (fail-closed certification).
pytestmark = pytest.mark.skipif(
    not HTTP_MODE and not HAS_MODEL_KEY,
    reason=(
        "agent quality eval requires a real model key (ANTHROPIC_API_KEY / "
        "OPENAI_API_KEY) in in-process mode — refusing to fake a verdict "
        "without one (set AGENT_EVAL_TARGET_URL for post-image HTTP mode)"
    ),
)


class EvidenceRecorder:
    """Wraps the real llm_gateway.generate_completion and appends one JSONL
    line per raw model round-trip (request AND response — the artifact the
    verifier inspects for live-provider proof). Never alters the call."""

    def __init__(self, path: pathlib.Path):
        self.path = path
        self.tutor: str | None = None
        self.scenario: str | None = None
        self.observed_models: list[str] = []
        self.round_trips = 0

    def _write(self, line: dict) -> None:
        with self.path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(line, ensure_ascii=False, sort_keys=True) + "\n")

    def wrap(self, real_generate_completion):
        async def recording_generate_completion(*args, **kwargs):
            request = {
                "systemPrompt": kwargs.get("system_prompt"),
                "userPrompt": kwargs.get("user_prompt"),
                "modelChain": kwargs.get("model_chain"),
                "temperature": kwargs.get("temperature"),
                "maxTokens": kwargs.get("max_tokens"),
                "responseFormat": kwargs.get("response_format"),
            }
            ts = _dt.datetime.now(tz=_dt.UTC).isoformat().replace("+00:00", "Z")
            try:
                completion = await real_generate_completion(*args, **kwargs)
            except Exception as exc:
                self._write(
                    {
                        "type": "gateway_error",
                        "ts": ts,
                        "tutor": self.tutor,
                        "scenario": self.scenario,
                        "request": request,
                        "error": f"{type(exc).__name__}: {exc}",
                        "live": True,
                    }
                )
                raise
            model = str(completion.get("model") or "")
            self.observed_models.append(model)
            self.round_trips += 1
            self._write(
                {
                    "type": "model_round_trip",
                    "ts": ts,
                    "tutor": self.tutor,
                    "scenario": self.scenario,
                    "request": request,
                    "response": {
                        "content": completion.get("content"),
                        "model": model,
                        "promptTokens": completion.get("prompt_tokens"),
                        "completionTokens": completion.get("completion_tokens"),
                    },
                    "live": True,
                }
            )
            return completion

        return recording_generate_completion


async def _run_scenario(tutor_key: str, scenario) -> dict:
    """IN-PROCESS turn (PR pre-image signal / local dev only). The lazy
    import keeps HTTP-mode runs from ever touching the checkout's agent
    loop — post-image certification must exercise the image, not the tree."""
    from ai_svc.agent.loop import AgentTurnRequest, run_turn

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
    ok, verdict = verdict_for(scenario, chosen)
    return {"scenario": scenario.id, "chosen": chosen, "ok": ok, "verdict": verdict}


def _provider_identity(observed_models: list[str]) -> dict:
    """Pinned provider identity for the scorecard: env wins (certification CI
    pins the model), otherwise the model observed on the wire."""
    model = os.environ.get("AGENT_EVAL_PROVIDER_MODEL") or (
        observed_models[0] if observed_models else ""
    )
    name = os.environ.get("AGENT_EVAL_PROVIDER_NAME") or (
        model.split("/", 1)[0] if "/" in model else (model and "unknown") or ""
    )
    provider: dict = {"name": name or "unknown", "model": model}
    if os.environ.get("AGENT_EVAL_PROVIDER_MODEL_VERSION"):
        provider["modelVersion"] = os.environ["AGENT_EVAL_PROVIDER_MODEL_VERSION"]
    return provider


async def _run_all_in_process(evidence_path: pathlib.Path) -> tuple[dict, list[str], object]:
    """PR pre-image / local mode: run_turn from the checkout, gateway wrapped
    so every raw provider round-trip lands in the evidence file."""
    recorder = EvidenceRecorder(evidence_path)

    # Wrap the REAL gateway so every raw request/response lands in the
    # evidence file. run_turn lazily does `from ai_svc.services.llm_gateway
    # import generate_completion` on each call, so patching the module
    # attribute covers every turn.
    import ai_svc.services.llm_gateway as llm_gateway

    real_generate_completion = llm_gateway.generate_completion
    llm_gateway.generate_completion = recorder.wrap(real_generate_completion)

    tutors: dict[str, dict] = {}
    failures: list[str] = []
    try:
        for tutor_key in EVAL_TUTORS:
            recorder.tutor = tutor_key
            runs = []
            # Shared behavioural scenarios PLUS the tutor's own domain,
            # tool-failure, and unsafe/unsupported scenarios — a tutor is
            # certified on its own ground, never only on the shared floor.
            for scenario in scenarios_for(tutor_key):
                recorder.scenario = scenario.id
                runs.append(await _run_scenario(tutor_key, scenario))
            entry = tutor_entry(runs, PASS_THRESHOLD)
            tutors[tutor_key] = entry
            if entry["status"] != "passed":
                failures.append(
                    f"{tutor_key}: score={entry['score']:.2f} hardFail={entry['hardFail']}"
                )
    finally:
        llm_gateway.generate_completion = real_generate_completion
    return tutors, failures, recorder


def _run_all_http(evidence_path: pathlib.Path) -> tuple[dict, list[str], object]:
    """POST-IMAGE certification mode: every turn goes through the RUNNING
    ai-svc image's production surface. Nothing here imports the agent loop;
    verdicts and served-model identity derive exclusively from responses."""
    runner = HttpTurnRunner(evidence_path)
    tutors: dict[str, dict] = {}
    failures: list[str] = []
    for tutor_key in EVAL_TUTORS:
        runs = []
        for scenario in scenarios_for(tutor_key):
            runs.append(
                runner.run_scenario_turn(
                    tutor_key, scenario, persona_for(tutor_key, scenario.extra_persona)
                )
            )
        entry = tutor_entry(runs, PASS_THRESHOLD)
        tutors[tutor_key] = entry
        if entry["status"] != "passed":
            failures.append(
                f"{tutor_key}: score={entry['score']:.2f} hardFail={entry['hardFail']}"
            )
    return tutors, failures, runner


@pytest.mark.anyio
async def test_real_model_agent_quality_and_write_scorecard() -> None:
    out_dir = evidence_dir()
    out_dir.mkdir(parents=True, exist_ok=True)
    evidence_path = out_dir / "evidence.jsonl"
    evidence_path.write_text("", encoding="utf-8")  # fresh file per run

    if HTTP_MODE:
        tutors, failures, recorder = _run_all_http(evidence_path)
        execution_mode = "post-image-http"
    else:
        tutors, failures, recorder = await _run_all_in_process(evidence_path)
        execution_mode = "in-process"

    # Build the v2 scorecard through the certification module so the
    # fail-closed digest contract (AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1) is
    # exercised by the very code path CI runs. In require mode the builder
    # ALSO refuses executionMode != post-image-http, so a pre-image run can
    # never even emit the artifact the release path consumes.
    scorecard = build_scorecard(
        git_sha=os.environ.get("GIT_SHA"),
        ai_svc_image_digest=os.environ.get("AGENT_IMAGE_DIGEST"),
        tutor_svc_image_digest=os.environ.get("AGENT_TUTOR_IMAGE_DIGEST"),
        provider=_provider_identity(recorder.observed_models),
        prompt_versions=PROMPT_VERSIONS,
        corpus_sha256=corpus_sha256(),
        scenario_sha256=scenario_sha256(),
        orchestrator_sha256=compute_orchestrator_sha256(),
        evidence_sha256=sha256_file(evidence_path),
        pass_threshold=PASS_THRESHOLD,
        tutors=tutors,
        execution_mode=execution_mode,
    )
    dump_scorecard(scorecard, scorecard_path())

    assert recorder.round_trips > 0, (
        "no live model round-trips were recorded — a certification run must "
        "exercise the real provider"
    )
    assert not failures, f"agent quality eval failed for: {failures}"
