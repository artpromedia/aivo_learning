"""B24 — the eval-only reference lane: a qualification run for a NEW cell
gets references while the matrix still says ``unsupported``, behind an
explicit env gate (plus a production fence), with ``coverage`` still
reported honestly — and the serving path never sends the flag."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from curriculum_svc import grounding_references as gr
from curriculum_svc.main import app

REPO_ROOT = Path(__file__).resolve().parents[3]
ROUTE = "/internal/grounding/references"
TOKEN = {"X-Service-Token": "aivo-internal-dev-token"}
#: math K-2 has registered CCSS sources but its matrix cell is `unsupported`
#: ("no K-2 serving probe set was executed") — exactly the new-cell case.
MATH_K2 = {
    "subject": "math",
    "gradeBand": "K-2",
    "language": "en",
    "jurisdiction": "US",
    "curriculum": "us-ccss",
    "query": "counting and adding small numbers",
}
ELA_35 = {
    "subject": "ela",
    "gradeBand": "3-5",
    "language": "en",
    "jurisdiction": "US",
    "curriculum": "us-ccss",
    "query": "finding the main idea of a text",
}

client = TestClient(app)


@pytest.fixture(autouse=True)
def _fresh_provider():
    gr.reset_for_tests()
    yield
    gr.reset_for_tests()


def post(body: dict, headers: dict | None = None):
    return client.post(ROUTE, json=body, headers=TOKEN if headers is None else headers)


def test_serving_path_unchanged_unsupported_cell_gets_no_references():
    r = post(MATH_K2)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["references"] == []
    assert body["coverage"] == "unsupported"


def test_eval_lane_refused_while_disabled(monkeypatch):
    monkeypatch.delenv(gr.EVAL_LANE_ENV, raising=False)
    r = post({**MATH_K2, "evalLane": True})
    assert r.status_code == 403, r.text
    detail = r.json()["error"]
    assert detail["code"] == "forbidden"
    assert gr.EVAL_LANE_ENV in detail["details"]["reason"]


def test_eval_lane_serves_an_unsupported_cell_with_honest_coverage(monkeypatch):
    monkeypatch.setenv(gr.EVAL_LANE_ENV, "1")
    r = post({**MATH_K2, "evalLane": True})
    assert r.status_code == 200, r.text
    body = r.json()
    assert len(body["references"]) > 0, "the eval lane must supply references for the new cell"
    assert body["coverage"] == "unsupported", "coverage is still the matrix's honest verdict"
    for item in body["references"]:
        assert item["passageDigest"] == gr.passage_digest(item["passage"])

    # ELA 3-5: registered sources, no evaluated cell — same lane behaviour.
    ela = post({**ELA_35, "evalLane": True}).json()
    assert len(ela["references"]) > 0
    assert ela["coverage"] == "unsupported"

    # A scope with NO registered source still answers nothing — the lane
    # serves registered sources early, it never invents references.
    none = post(
        {
            "subject": "science",
            "gradeBand": "3-5",
            "language": "en",
            "jurisdiction": "US",
            "curriculum": "us-ngss",
            "query": "what plants need",
            "evalLane": True,
        }
    )
    assert none.status_code == 200
    assert none.json()["references"] == []


def test_eval_lane_without_flag_is_still_serving_behaviour(monkeypatch):
    monkeypatch.setenv(gr.EVAL_LANE_ENV, "1")
    r = post(MATH_K2)
    assert r.status_code == 200
    assert r.json()["references"] == [], "enabling the env alone must not widen serving"


def test_eval_lane_refused_in_production_without_eval_environment(monkeypatch):
    monkeypatch.setenv(gr.EVAL_LANE_ENV, "1")
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "prod-test-token")
    monkeypatch.delenv(gr.EVAL_ENVIRONMENT_ENV, raising=False)
    headers = {"X-Service-Token": "prod-test-token"}
    r = post({**MATH_K2, "evalLane": True}, headers=headers)
    assert r.status_code == 403, r.text
    assert gr.EVAL_ENVIRONMENT_ENV in r.json()["error"]["details"]["reason"]

    monkeypatch.setenv(gr.EVAL_ENVIRONMENT_ENV, "1")
    allowed = post({**MATH_K2, "evalLane": True}, headers=headers)
    assert allowed.status_code == 200, allowed.text
    assert len(allowed.json()["references"]) > 0


def test_eval_lane_still_requires_the_service_token(monkeypatch):
    monkeypatch.setenv(gr.EVAL_LANE_ENV, "1")
    r = post({**MATH_K2, "evalLane": True}, headers={})
    assert r.status_code == 401


def test_serving_client_path_never_sends_the_flag():
    """ai-svc (B08's serving client) must never set evalLane. This scan is
    the mechanical pin: if a serving caller grows the flag, this fails."""
    ai_svc_src = REPO_ROOT / "services" / "ai-svc" / "src"
    offenders = [
        path
        for path in ai_svc_src.rglob("*.py")
        if "evalLane" in path.read_text(encoding="utf-8")
        or "eval_lane" in path.read_text(encoding="utf-8")
    ]
    assert offenders == [], f"serving client must never send evalLane: {offenders}"
