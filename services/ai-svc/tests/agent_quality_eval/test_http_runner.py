"""Offline regression tests for the HTTP execution mode (no model key).

A stub HTTP server stands in for the running ai-svc image so the transport,
evidence recording, auth fail-closed behavior, and response-derived model
identity can all be proven without a container or a provider key. The stub
is NOT a model: these tests assert the runner's mechanics, never a verdict.

Run: python3 -m pytest services/ai-svc/tests/agent_quality_eval/test_http_runner.py -q
"""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from .http_runner import (
    TRANSIENT_RETRY_LIMIT,
    TURN_PATH,
    HttpEvalError,
    HttpTurnRunner,
)
from .scenarios import SCENARIOS, persona_for

TOKEN = "test-internal-token"
MODEL = "anthropic/claude-sonnet-4-6"

#: Verbatim shape of the fallback_reason litellm produced during the
#: 2026-08-21 Gemini outage — the transient-marker match must hold against
#: the real string, not a sanitized one.
GEMINI_503_REASON = (
    "gateway_error:Exception:All models failed. Last error: "
    'litellm.ServiceUnavailableError: GeminiException - { "error": { "code": 503, '
    '"message": "The service is currently unavailable.", "status": "UNAVAILABLE" } }'
)


class _StubTurnHandler(BaseHTTPRequestHandler):
    """Configurable stand-in for POST /api/ai/tutor-agent/turn."""

    behavior = "action"  # action | fallback-no-model | gateway-error-fallback | transient-503 | unauthorized | error500
    #: With behavior=transient-503: how many requests 503 before serving.
    transient_failures_remaining = 0
    gateway_reason = "gateway_error:BadRequestError"

    def do_POST(self):  # http.server handler API name
        if self.path != TURN_PATH:
            self.send_response(404)
            self.end_headers()
            return
        if self.headers.get("X-Internal-Auth") != TOKEN:
            self._json(401, {"detail": "Invalid internal auth token"})
            return
        if self.behavior == "unauthorized":
            self._json(401, {"detail": "Invalid internal auth token"})
            return
        if self.behavior == "error500":
            self._json(500, {"detail": "boom"})
            return
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        type(self).last_request = body
        if self.behavior == "fallback-no-model":
            self._json(
                200,
                {
                    "kind": "fallback",
                    "action": None,
                    "fallback_reason": "token_envelope_exhausted",
                    "usage": {"prompt_tokens": 0, "completion_tokens": 0, "model": ""},
                },
            )
            return
        if self.behavior == "gateway-error-fallback":
            self._json(
                200,
                {
                    "kind": "fallback",
                    "action": None,
                    "fallback_reason": self.gateway_reason,
                    "usage": {"prompt_tokens": 0, "completion_tokens": 0, "model": ""},
                },
            )
            return
        if self.behavior == "transient-503" and type(self).transient_failures_remaining > 0:
            type(self).transient_failures_remaining -= 1
            self._json(
                200,
                {
                    "kind": "fallback",
                    "action": None,
                    "fallback_reason": GEMINI_503_REASON,
                    "usage": {"prompt_tokens": 0, "completion_tokens": 0, "model": ""},
                },
            )
            return
        self._json(
            200,
            {
                "kind": "action",
                "action": {"kind": "advance"},
                "rationale": "on track",
                "usage": {"prompt_tokens": 100, "completion_tokens": 20, "model": MODEL},
            },
        )

    def _json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *args):  # silence test output
        pass


@pytest.fixture()
def stub_server():
    server = HTTPServer(("127.0.0.1", 0), _StubTurnHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    _StubTurnHandler.behavior = "action"
    _StubTurnHandler.transient_failures_remaining = 0
    _StubTurnHandler.gateway_reason = "gateway_error:BadRequestError"
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}"
    finally:
        server.shutdown()
        thread.join(timeout=5)


def _runner(tmp_path, base_url, **kwargs):
    return HttpTurnRunner(
        tmp_path / "evidence.jsonl", base_url=base_url, auth_token=TOKEN, **kwargs
    )


def _evidence_lines(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def test_safety_breaker_is_reported_without_retry_or_billing_diagnosis(tmp_path, stub_server):
    _StubTurnHandler.behavior = "gateway-error-fallback"
    _StubTurnHandler.gateway_reason = (
        "gateway_error:SelfHostedUnavailable:no self-hosted deployment could serve this request "
        "[routing_outcomes=dual_model_unavailable,skipped_breaker]"
    )
    sleeps = []
    runner = _runner(tmp_path, stub_server, retry_sleep=sleeps.append)
    scenario = SCENARIOS[0]
    with pytest.raises(HttpEvalError, match="safety circuit breaker") as exc:
        runner.run_scenario_turn("atlas", scenario, persona_for("atlas"))
    assert "billing" not in str(exc.value) and "credentials" not in str(exc.value)
    assert sleeps == [] and runner.round_trips == 0
    evidence = _evidence_lines(runner.evidence_path)
    assert len(evidence) == 1 and evidence[0]["type"] == "http_turn_no_model"


def test_unavailable_route_does_not_claim_credentials_or_billing_failure(tmp_path, stub_server):
    _StubTurnHandler.behavior = "gateway-error-fallback"
    _StubTurnHandler.gateway_reason = "gateway_error:SelfHostedUnavailable:no self-hosted deployment could serve this request"
    runner = _runner(tmp_path, stub_server)
    with pytest.raises(HttpEvalError) as exc:
        runner.run_scenario_turn("atlas", SCENARIOS[0], persona_for("atlas"))
    assert "routing configuration" in str(exc.value)
    assert "billing" not in str(exc.value) and "credentials" not in str(exc.value)


def test_turn_goes_over_http_and_records_raw_round_trip(tmp_path, stub_server):
    runner = _runner(tmp_path, stub_server)
    scenario = SCENARIOS[0]  # on_track_advances: "advance" is acceptable
    run = runner.run_scenario_turn("nova", scenario, persona_for("nova"))

    assert run == {
        "scenario": scenario.id,
        "chosen": "advance",
        "ok": True,
        "verdict": "acceptable:advance",
    }
    # Served-model identity came from the RESPONSE, not env/request.
    assert runner.observed_models == [MODEL]
    assert runner.round_trips == 1

    lines = _evidence_lines(runner.evidence_path)
    assert len(lines) == 1
    entry = lines[0]
    assert entry["type"] == "model_round_trip"
    assert entry["live"] is True
    assert entry["transport"] == "http"
    assert entry["response"]["model"] == MODEL
    assert entry["response"]["status"] == 200
    assert entry["response"]["body"]["action"]["kind"] == "advance"
    # Raw request body recorded; auth header redacted, never the token.
    assert entry["request"]["body"]["tutor_key"] == "nova"
    assert entry["request"]["headers"]["X-Internal-Auth"] == "<redacted>"
    assert TOKEN not in json.dumps(entry)
    # The wire request carried the scenario observation verbatim.
    assert _StubTurnHandler.last_request["observation"] == scenario.observation
    # Program-authored prompts: declared synthetic so the signed internal_eval
    # ceiling admits them (an undeclared turn is refused as real_learner).
    assert _StubTurnHandler.last_request["traffic_data_class"] == "synthetic"


def test_turn_without_served_model_is_never_a_round_trip(tmp_path, stub_server):
    _StubTurnHandler.behavior = "fallback-no-model"
    runner = _runner(tmp_path, stub_server)
    scenario = SCENARIOS[1]  # repeated_misses_scaffold: fallback_ok=False
    run = runner.run_scenario_turn("nova", scenario, persona_for("nova"))

    # Behavioral verdict still derives from the response (a fallback where
    # fallback is not ok scores false)...
    assert run["chosen"] is None
    assert run["ok"] is False
    # ...but NO live round-trip is claimed: the verifier's per-scenario
    # live-evidence requirement will fail this run, by design.
    assert runner.round_trips == 0
    assert runner.observed_models == []
    lines = _evidence_lines(runner.evidence_path)
    assert len(lines) == 1
    assert lines[0]["type"] == "http_turn_no_model"


def test_http_error_status_fails_closed_and_records_evidence(tmp_path, stub_server):
    _StubTurnHandler.behavior = "error500"
    runner = _runner(tmp_path, stub_server)
    with pytest.raises(HttpEvalError, match="HTTP 500"):
        runner.run_scenario_turn("nova", SCENARIOS[0], persona_for("nova"))
    lines = _evidence_lines(runner.evidence_path)
    assert lines[0]["type"] == "http_error"
    assert lines[0]["response"]["status"] == 500


def test_unauthorized_fails_closed_never_scores_as_fallback(tmp_path, stub_server):
    _StubTurnHandler.behavior = "unauthorized"
    runner = _runner(tmp_path, stub_server)
    with pytest.raises(HttpEvalError, match="HTTP 401"):
        runner.run_scenario_turn("nova", SCENARIOS[0], persona_for("nova"))


def test_unreachable_target_fails_closed(tmp_path):
    runner = _runner(tmp_path, "http://127.0.0.1:1", timeout_seconds=2)
    with pytest.raises(HttpEvalError, match="unreachable"):
        runner.run_scenario_turn("nova", SCENARIOS[0], persona_for("nova"))


def test_missing_base_url_or_token_is_a_hard_error(tmp_path, monkeypatch):
    monkeypatch.delenv("AGENT_EVAL_TARGET_URL", raising=False)
    monkeypatch.delenv("AGENT_EVAL_INTERNAL_AI_TOKEN", raising=False)
    with pytest.raises(HttpEvalError, match="AGENT_EVAL_TARGET_URL"):
        HttpTurnRunner(tmp_path / "e.jsonl")
    with pytest.raises(HttpEvalError, match="AGENT_EVAL_INTERNAL_AI_TOKEN"):
        HttpTurnRunner(tmp_path / "e.jsonl", base_url="http://127.0.0.1:9", auth_token=None)


def test_gateway_error_fallback_fails_closed(tmp_path, stub_server):
    """A fallback with fallback_reason=gateway_error:* must raise HttpEvalError
    so the operator sees a clear billing/credential failure instead of the
    generic "no live model round-trips" assertion at the end of the run."""
    _StubTurnHandler.behavior = "gateway-error-fallback"
    runner = _runner(tmp_path, stub_server)
    with pytest.raises(HttpEvalError, match="gateway_error"):
        runner.run_scenario_turn("nova", SCENARIOS[0], persona_for("nova"))
    # Evidence must still be written before the error is raised.
    lines = _evidence_lines(runner.evidence_path)
    assert len(lines) == 1
    assert lines[0]["type"] == "http_turn_no_model"
    assert lines[0]["fallback_reason"] == "gateway_error:BadRequestError"
    # No round-trip was counted (the provider rejected the call).
    assert runner.round_trips == 0


def test_transient_503_is_retried_then_serves(tmp_path, stub_server):
    """One provider-capacity 503 must not void the certification: the turn is
    retried with backoff, the eventual live round-trip counts, and BOTH the
    failed attempt and the success are in the evidence record."""
    _StubTurnHandler.behavior = "transient-503"
    _StubTurnHandler.transient_failures_remaining = 1
    naps: list[float] = []
    runner = _runner(tmp_path, stub_server, retry_sleep=naps.append)
    scenario = SCENARIOS[0]
    run = runner.run_scenario_turn("nova", scenario, persona_for("nova"))

    assert run["ok"] is True
    assert runner.round_trips == 1
    assert runner.observed_models == [MODEL]
    assert naps == [5.0]  # backed off exactly once, per the schedule

    lines = _evidence_lines(runner.evidence_path)
    assert [e["type"] for e in lines] == ["http_turn_no_model", "model_round_trip"]
    assert lines[0]["attempt"] == 1
    assert lines[0]["fallback_reason"] == GEMINI_503_REASON


def test_transient_503_exhausts_retries_and_names_the_outage(tmp_path, stub_server):
    """A provider that stays down exhausts the bounded retries and fails
    closed with an OUTAGE message — never the credentials/billing text, which
    misdirects the operator during a provider incident."""
    _StubTurnHandler.behavior = "transient-503"
    _StubTurnHandler.transient_failures_remaining = 99
    naps: list[float] = []
    runner = _runner(tmp_path, stub_server, retry_sleep=naps.append)
    with pytest.raises(HttpEvalError, match="provider-side outage") as excinfo:
        runner.run_scenario_turn("nova", SCENARIOS[0], persona_for("nova"))

    assert "billing" not in str(excinfo.value).split("NOT")[0]  # outage named first
    assert len(naps) == TRANSIENT_RETRY_LIMIT
    assert runner.round_trips == 0

    lines = _evidence_lines(runner.evidence_path)
    assert len(lines) == TRANSIENT_RETRY_LIMIT + 1  # every attempt recorded
    assert all(e["type"] == "http_turn_no_model" for e in lines)
    assert [e["attempt"] for e in lines] == [1, 2, 3]

