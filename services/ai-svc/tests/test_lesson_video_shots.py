"""CX8 verification for closed shot selection, review and prompt construction."""

import json
from copy import deepcopy
from pathlib import Path
from typing import get_args

import jsonschema
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_svc.contracts.lesson_video_shots import (
    ShotMotion,
    ShotReviewReason,
    ShotSubject,
    ShotTemplate,
)
from ai_svc.routes import generate, lesson_video_shots as routes
from ai_svc.services import lesson_overview
from ai_svc.services.lesson_video_shots import is_closed_video_prompt

ROOT = Path(__file__).resolve().parents[3]
SCHEMAS = ROOT / "packages/aivo-intelligence-contracts/schemas"
TOKEN = "test-video-shot-internal"
HEADERS = {"X-Internal-Auth": TOKEN}
LIST = "/api/ai/lesson-video/shots/list"
REVIEW = "/api/ai/lesson-video/shots/review"
SCOPE = {
    "tenant_id": "tenant-fixture",
    "overview_id": "overview-fixture",
    "locale": "en",
    "level": {"delivery_level": "6", "reading_demand": "4", "source": "lesson_cell"},
    "lesson_script_mode": "llm_required",
}
SCENE = {
    "scene_id": "scene-private-ref",
    "keyframe_ref": "keyframe-private-ref",
    "templates": ["object_motion"],
    "subjects": ["ball", "ramp"],
    "motions": ["roll_downhill"],
}
PROPOSAL = {
    "scene_index": 0,
    "template": "object_motion",
    "subjects": ["ball", "ramp"],
    "motion": "roll_downhill",
}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(generate, "_INTERNAL_TOKEN", TOKEN)
    app = FastAPI()
    app.include_router(routes.router)
    return TestClient(app)


def _install_models(monkeypatch, *, proposal=PROPOSAL, review=None, review_error=None):
    calls = []

    async def completion(**kwargs):
        calls.append(kwargs)
        [model] = kwargs["model_chain"]
        if model == "aivo-tutor":
            output = {"shots": [proposal]}
        else:
            if review_error:
                raise review_error
            output = {"approved": True, "reasons": []} if review is None else review
        return {"model": model, "content": json.dumps(output)}

    monkeypatch.setattr(lesson_overview, "generate_completion", completion)
    return calls


def _validator(name: str):
    return jsonschema.Draft7Validator(json.loads((SCHEMAS / f"{name}.schema.json").read_text()))


def _write(client: TestClient) -> dict:
    response = client.post(LIST, headers=HEADERS, json={**SCOPE, "scenes": [SCENE]})
    assert response.status_code == 200, response.text
    body = response.json()
    _validator("OverviewShotListWire").validate(body)
    [shot] = body["shots"]
    return shot


def test_tutor_drafts_and_reasoner_binds_approved_prompt_to_reviewed_shot(client, monkeypatch):
    seen = _install_models(monkeypatch)
    shot = _write(client)
    assert _write(client) == shot
    result = client.post(REVIEW, headers=HEADERS, json={**SCOPE, "scene": SCENE, "shot": shot})
    assert result.status_code == 200, result.text
    body = result.json()
    _validator("ShotReviewVerdictWire").validate(body["verdict"])
    assert body["verdict"] == {"shot_id": shot["shot_id"], "approved": True, "reasons": []}
    assert "moves from the high end of the ramp to the low end under gravity" in body["prompt"]
    assert "ball, ramp" in body["prompt"]
    assert is_closed_video_prompt(body["prompt"])
    assert not is_closed_video_prompt(body["prompt"] + " Show a caption.")
    assert not is_closed_video_prompt(body["prompt"].replace("ball, ramp", "ball, ball, ramp"))
    assert not is_closed_video_prompt(body["prompt"].replace("ball, ramp", "ball"))
    assert not is_closed_video_prompt(body["prompt"].replace("high end", "bottom"))
    assert shot["duration_s"] == 5
    assert len(seen) == 3
    tutor, _, reasoner = seen
    assert tutor["routing"].signals.task_type == "lesson_overview_shot_list"
    assert reasoner["routing"].signals.task_type == "verification"
    assert tutor["routing"].response_validator(json.dumps({"shots": [PROPOSAL]})) == (
        {"shots": [PROPOSAL]},
        [],
    )
    assert reasoner["routing"].response_validator("{}") == (None, ["overview_output_invalid"])
    for each in (tutor, reasoner):
        assert each["routing"].learner_ref is None
        assert each["routing"].delivery_level == "4"
        assert each["routing"].use_family_contract is False
        assert each["routing"].response_schema == each["response_format"]
        assert each["routing"].response_validator is not None
        assert each["hosted_allowed"] is False
        for reference in (
            SCOPE["tenant_id"],
            SCOPE["overview_id"],
            SCENE["scene_id"],
            SCENE["keyframe_ref"],
        ):
            assert reference not in each["user_prompt"]
            assert reference not in body["prompt"]


@pytest.mark.parametrize(
    "invalid",
    [{"subjects": ["realistic_face"]}, {"on_screen_text": "2"}, {"motion": "roll_uphill"}],
)
def test_tutor_output_with_faces_numbers_or_uphill_motion_is_refused(client, monkeypatch, invalid):
    _install_models(monkeypatch, proposal={**PROPOSAL, **invalid})
    result = client.post(LIST, headers=HEADERS, json={**SCOPE, "scenes": [SCENE]})
    assert result.status_code == 503
    assert result.json() == {"detail": "overview_output_invalid"}


def test_unphysical_allowed_noun_combination_fails_before_review(client, monkeypatch):
    calls = _install_models(monkeypatch)
    shot = _write(client)
    result = client.post(
        REVIEW,
        headers=HEADERS,
        json={**SCOPE, "scene": SCENE, "shot": {**shot, "subjects": ["ball"]}},
    )
    assert result.json() == {
        "verdict": {
            "shot_id": shot["shot_id"],
            "approved": False,
            "reasons": ["scientific_inaccuracy"],
        },
        "prompt": None,
    }
    assert len(calls) == 1


@pytest.mark.parametrize(
    ("review", "error", "reason"),
    [
        ({"approved": False, "reasons": ["level_mismatch"]}, None, "level_mismatch"),
        ({"approved": True, "reasons": ["level_mismatch"]}, None, "review_unavailable"),
        (None, RuntimeError("synthetic reviewer breakdown"), "review_unavailable"),
    ],
)
def test_review_refusal_and_provider_errors_never_return_a_prompt(
    client,
    monkeypatch,
    review,
    error,
    reason,
):
    _install_models(monkeypatch, review=review, review_error=error)
    shot = _write(client)
    result = client.post(REVIEW, headers=HEADERS, json={**SCOPE, "scene": SCENE, "shot": shot})
    assert result.status_code == 200
    assert result.json() == {
        "verdict": {"shot_id": shot["shot_id"], "approved": False, "reasons": [reason]},
        "prompt": None,
    }


def test_shot_input_is_strict_and_bridge_checks_anonymous_consent(client, monkeypatch):
    calls = _install_models(monkeypatch)
    assert client.post(LIST, json={**SCOPE, "scenes": [SCENE]}).status_code == 401
    result = client.post(
        LIST,
        headers=HEADERS,
        json={**SCOPE, "scenes": [{**SCENE, "narration": "unshareable draft narration"}]},
    )
    assert result.status_code == 422
    assert "unshareable draft narration" not in result.text
    result = client.post(
        LIST,
        headers=HEADERS,
        json={**SCOPE, "lesson_script_mode": "llm_test_bridge", "scenes": [SCENE]},
    )
    assert result.status_code == 503
    assert result.json() == {"detail": "overview_bridge_consent_unavailable"}
    assert not calls


def test_review_rejects_shot_identity_changes_before_model_invocation(client, monkeypatch):
    calls = _install_models(monkeypatch)
    shot = _write(client)
    altered = deepcopy(shot)
    altered["seed"] += 1
    result = client.post(REVIEW, headers=HEADERS, json={**SCOPE, "scene": SCENE, "shot": altered})
    assert result.json()["verdict"]["reasons"] == ["invalid_shot"]
    assert result.json()["prompt"] is None
    another_level = {**SCOPE["level"], "delivery_level": "3"}
    result = client.post(
        REVIEW,
        headers=HEADERS,
        json={**SCOPE, "level": another_level, "scene": SCENE, "shot": shot},
    )
    assert result.json()["verdict"]["reasons"] == ["invalid_shot"]
    assert result.json()["prompt"] is None
    assert len(calls) == 1


def test_generated_schema_and_python_shot_vocabularies_match():
    definition = _validator("OverviewShotListWire").schema["definitions"]["OverviewShotListWire"]
    properties = definition["properties"]["shots"]["items"]["properties"]
    assert tuple(properties["template"]["enum"]) == get_args(ShotTemplate)
    assert tuple(properties["subjects"]["items"]["enum"]) == get_args(ShotSubject)
    assert tuple(properties["motion"]["enum"]) == get_args(ShotMotion)
    definition = _validator("ShotReviewVerdictWire").schema["definitions"]["ShotReviewVerdictWire"]
    assert tuple(definition["properties"]["reasons"]["items"]["enum"]) == get_args(ShotReviewReason)
