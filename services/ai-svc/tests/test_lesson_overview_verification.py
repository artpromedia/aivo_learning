"""CX4 verifier, level bounds and fail-closed outcome fixtures."""

import copy
import json

import jsonschema
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_svc.routes import generate, lesson_overview_verification
from ai_svc.services import lesson_overview as writer

from .test_lesson_overview import AUTH, CANDIDATE, REPO, REQUEST, SCHEMA, TOKEN

VERIFY = "/api/ai/lesson-overview/verify"
EVAL = REPO / "services/learning-svc/evals/lesson-overview/unsigned-cases.json"

CHECKS_PASS = {
    "facts_match_lesson": True,
    "level_fit": True,
    "no_lesson_item_revealed": True,
    "objective_aligned": True,
}


@pytest.fixture
def verifier_client(monkeypatch):
    monkeypatch.setattr(generate, "_INTERNAL_TOKEN", TOKEN)
    app = FastAPI()
    app.include_router(lesson_overview_verification.router)
    return TestClient(app)


def request_with_extension():
    return copy.deepcopy(
        {
            **REQUEST,
            "extension": {
                **CANDIDATE,
                "extension_id": "test-overview",
                "lesson_content_hash": REQUEST["lesson_content_hash"],
                "level": REQUEST["level"],
                "locale": REQUEST["locale"],
                "provenance": {
                    "writer_role": "aivo-tutor",
                    "writer_model_ref": "tutor-fixture",
                    "prompt_version": "lesson-overview-extension/1",
                    "verifier_role": "aivo-reasoner",
                    "verifier_model_ref": None,
                },
                "verification": {
                    "status": "not_run",
                    "checks": dict.fromkeys(CHECKS_PASS, False),
                    "verdict_id": None,
                },
            },
        }
    )


def install_verifier(monkeypatch, checks, *, model="aivo-reasoner"):
    calls = []

    async def review(**kwargs):
        calls.append(kwargs)
        if checks is None:
            raise TimeoutError
        return {"content": checks, "model": model, "model_version": "reasoner-fixture"}

    monkeypatch.setattr(writer, "generate_completion", review)
    return calls


def test_all_checks_materialize_a_verified_verdict(verifier_client, monkeypatch):
    calls = install_verifier(monkeypatch, CHECKS_PASS)
    result = verifier_client.post(VERIFY, headers=AUTH, json=request_with_extension())
    assert result.status_code == 200, result.text
    data = result.json()
    jsonschema.Draft7Validator(json.loads(SCHEMA.read_text())).validate(data)
    assert data["verification"]["status"] == "verified"
    assert data["verification"]["checks"] == CHECKS_PASS
    assert data["provenance"]["verifier_model_ref"] == "reasoner-fixture"
    [call] = calls
    assert call["routing"].signals.task_type == "verification"
    assert call["routing"].learner_ref is None
    assert REQUEST["tenant_id"] not in call["user_prompt"]
    assert (
        REQUEST["lesson"]["item_answers"]
        == json.loads(call["user_prompt"])["quoted_lesson"]["item_answers"]
    )


@pytest.mark.parametrize("case", json.loads(EVAL.read_text()), ids=lambda case: case["id"])
def test_unsigned_eval_cases_fail_the_intended_check(verifier_client, monkeypatch, case):
    calls = install_verifier(monkeypatch, case["model_checks"])
    request = request_with_extension()
    request["lesson"].update(case["lesson_patch"])
    request["extension"]["ideas"][0]["chunks"] = case["idea_chunks"]
    result = verifier_client.post(VERIFY, headers=AUTH, json=request)
    assert result.status_code == 200, result.text
    verification = result.json()["verification"]
    assert verification["status"] == "rejected"
    assert verification["checks"][case["expected_failed_check"]] is False
    assert bool(calls) is (case["model_checks"] is not None)


@pytest.mark.parametrize(
    ("checks", "model"),
    [(None, "aivo-reasoner"), ({"level_fit": True}, "aivo-reasoner"), (CHECKS_PASS, "aivo-tutor")],
)
def test_unavailable_invalid_or_wrong_model_is_rejected(
    verifier_client, monkeypatch, checks, model
):
    calls = install_verifier(monkeypatch, checks, model=model)
    result = verifier_client.post(VERIFY, headers=AUTH, json=request_with_extension())
    assert result.status_code == 200, result.text
    assert len(calls) == 1
    assert result.json()["verification"]["status"] == "rejected"
    assert result.json()["provenance"]["verifier_model_ref"] is None


def test_verifier_never_reviews_an_extension_for_another_cell(verifier_client, monkeypatch):
    calls = install_verifier(monkeypatch, CHECKS_PASS)
    request = request_with_extension()
    request["level"] = {**request["level"], "reading_demand": "3"}
    assert verifier_client.post(VERIFY, headers=AUTH, json=request).status_code == 422
    assert not calls


def test_bridge_verification_rejects_without_contacting_a_model(verifier_client, monkeypatch):
    calls = install_verifier(monkeypatch, CHECKS_PASS)
    request = {**request_with_extension(), "lesson_script_mode": "llm_test_bridge"}
    result = verifier_client.post(VERIFY, headers=AUTH, json=request)
    assert result.status_code == 200, result.text
    assert result.json()["verification"]["status"] == "rejected"
    assert not calls
