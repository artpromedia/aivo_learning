"""Model policy (owner) — generate-baseline and generate-discovery-chapter run
only on AIVO's own models.

Both routes used to call ``generate_completion``. With
AIVO_FEATURE_DUAL_MODEL_ROUTING off (production, feature-flags-configmap.yaml)
that fell straight to ``_generate_completion_legacy``, whose first model is a
hosted vendor (MODEL_PRIORITY). They now call
``generate_completion_self_hosted`` with no ``model_chain`` — the named,
boot-guarded ``lesson_generation_model_chain()`` (aivo-educore → aivo-tutor →
aivo-reasoner).

Pinned here, through the FastAPI routes with production's hosted keys present:

  * no self-hosted plane, routing flag unset or "false": both routes answer
    503 with ``detail.error.code == "self_hosted_unavailable"`` (retryable,
    naming the AIVO ladder) and neither ``_generate_completion_legacy`` nor
    ``litellm.acompletion`` is awaited;
  * the production plane allowlist (aivo-educore only): both routes are
    served by aivo-educore with the "baseline" prompt version, and the
    hosted SDK is never reached.
"""

from __future__ import annotations

import json
import sys
import types
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

try:  # pragma: no cover - depends on the toolchain
    import litellm  # noqa: F401
except BaseException:
    stub = types.ModuleType("litellm")
    stub.set_verbose = False
    sys.modules.setdefault("litellm", stub)

from ai_svc.prompts.versions import prompt_version
from ai_svc.routes import generate as generate_mod
from ai_svc.routing import flags, orchestrator
from ai_svc.services import llm_gateway, self_hosted_route
from ai_svc.services.self_hosted_route import DEFAULT_LESSON_GENERATION_CHAIN

HEADERS = {"X-Internal-Auth": generate_mod._INTERNAL_TOKEN or ""}

EMPTY_GROUNDING = {
    "district": None,
    "gradeBand": None,
    "subjects": {},
    "status": "unavailable",
}

BASELINE_BODY = {
    "parent_assessment": {"learnerId": "lrn-1", "gradeLevel": "3"},
    "tenant_id": "t1",
}
DISCOVERY_BODY = {
    "parent_assessment": {"learnerId": "lrn-1", "gradeLevel": "3"},
    "chapter": {
        "id": "ch-1",
        "domain": "math",
        "title": "Numbers",
        "sceneDescription": "A starry night sky",
        "tutorKey": "nova",
    },
    "tenant_id": "t1",
}

ROUTES = [
    ("/api/ai/generate-baseline", BASELINE_BODY, "assessment_generation"),
    ("/api/ai/generate-discovery-chapter", DISCOVERY_BODY, "practice_generation"),
]


def _baseline_content() -> str:
    questions = [
        {
            "id": f"q-{i}",
            "subject": "math",
            "questionText": f"What is {i} + {i}?",
            "options": [
                {"value": "a", "label": str(2 * i)},
                {"value": "b", "label": str(2 * i + 1)},
            ],
            "correctAnswer": "a",
        }
        for i in range(1, 15)
    ]
    return json.dumps({"questions": questions})


def _discovery_content() -> str:
    activity = {
        "title": "Count the stars",
        "narration": "Let's count!",
        "interaction": "choice",
        "choices": [
            {"id": "c1", "label": "3", "isCorrect": True},
            {"id": "c2", "label": "5", "isCorrect": False},
        ],
    }
    return json.dumps(
        {
            "activities": {
                "easy": [{**activity, "id": "act-1"}, {**activity, "id": "act-2"}],
                "medium": [],
                "hard": [],
            }
        }
    )


class _NoSpendLedger:
    async def check(self, _tenant_id: str) -> None:
        return None

    async def record(self, _tenant_id: str, _cents: int) -> None:
        return None


@pytest.fixture(autouse=True)
def _env(monkeypatch: pytest.MonkeyPatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_MODELS",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_MODEL_GATEWAY_URL",
        "AIVO_LESSON_GENERATION_MODEL_CHAIN",
        "AIVO_LLM_REQUIRE_TENANT_BUDGET",
        "DATABASE_URL",
        flags.FEATURE_ENV,
        flags.KILL_ENV,
        flags.STAGE_ENV,
    ):
        monkeypatch.delenv(var, raising=False)
    # Production carries hosted keys (ai-common-secrets); they must not matter.
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-test")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")

    async def fake_grounding(**_kwargs: Any) -> dict:
        return dict(EMPTY_GROUNDING)

    monkeypatch.setattr(generate_mod, "load_curriculum_grounding", fake_grounding)
    monkeypatch.setattr(llm_gateway, "get_ledger", _NoSpendLedger)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


def _trap_hosted(monkeypatch: pytest.MonkeyPatch) -> dict[str, list]:
    """Record (and refuse) every path that could reach a hosted vendor."""
    calls: dict[str, list] = {"legacy": [], "acompletion": []}

    async def fake_legacy(*args: Any, **kwargs: Any) -> dict:
        calls["legacy"].append(kwargs)
        raise AssertionError("the hosted-cascading legacy chain must never be awaited")

    async def fake_acompletion(**kwargs: Any) -> Any:
        calls["acompletion"].append(kwargs.get("model"))
        raise AssertionError("the hosted SDK must never be awaited")

    monkeypatch.setattr(llm_gateway, "_generate_completion_legacy", fake_legacy)
    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)
    return calls


def _stub_plane(monkeypatch: pytest.MonkeyPatch, answers: dict[str, str]) -> list[tuple]:
    """Both plane seams (routed pools + the ladder); ``answers[model]`` is the
    served text, a missing model is the plane's honest unavailable."""
    calls: list[tuple] = []

    async def fake_try(model: str, payload: dict, tenant_id: str | None = None):
        calls.append((model, payload, tenant_id))
        text = answers.get(model)
        if text is None:
            return None
        return {
            "modelId": model,
            "deploymentId": f"dep-{model}",
            "artifactDigest": "sha256:" + "d" * 64,
            "stage": "production",
            "output": {"text": text, "usage": {"inputTokens": 5, "outputTokens": 9}},
        }

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)
    monkeypatch.setattr(orchestrator, "try_self_hosted", fake_try)
    return calls


def _client() -> TestClient:
    app = FastAPI()
    app.include_router(generate_mod.router)
    return TestClient(app)


@pytest.mark.parametrize("flag", [None, "false"], ids=["flag-unset", "flag-false"])
@pytest.mark.parametrize(("path", "body", "task_type"), ROUTES, ids=["baseline", "discovery"])
def test_no_self_hosted_plane_is_a_typed_503_and_never_a_hosted_call(
    monkeypatch: pytest.MonkeyPatch, flag: str | None, path: str, body: dict, task_type: str
) -> None:
    if flag is not None:
        monkeypatch.setenv(flags.FEATURE_ENV, flag)
    hosted = _trap_hosted(monkeypatch)
    plane = _stub_plane(monkeypatch, {})

    res = _client().post(path, json=body, headers=HEADERS)

    assert res.status_code == 503, res.text
    error = res.json()["detail"]["error"]
    assert error["code"] == "self_hosted_unavailable"
    assert error["retryable"] is True
    assert error["details"]["taskType"] == task_type
    # The whole AIVO ladder was named and skipped (no plane configured);
    # nothing was sent anywhere.
    attempted = error["details"]["attempted"]
    assert [e["model"] for e in attempted] == list(DEFAULT_LESSON_GENERATION_CHAIN)
    assert {e["outcome"] for e in attempted} == {"skipped_self_hosted_unconfigured"}
    assert hosted == {"legacy": [], "acompletion": []}
    assert plane == []


@pytest.mark.parametrize(
    ("path", "body", "content"),
    [
        ("/api/ai/generate-baseline", BASELINE_BODY, _baseline_content()),
        ("/api/ai/generate-discovery-chapter", DISCOVERY_BODY, _discovery_content()),
    ],
    ids=["baseline", "discovery"],
)
def test_production_allowlist_serves_from_aivo_educore(
    monkeypatch: pytest.MonkeyPatch, path: str, body: dict, content: str
) -> None:
    # values-production-ai-svc.yaml: the gateway is set and only aivo-educore
    # is allowlisted; the routing flag stays off.
    monkeypatch.setenv(flags.FEATURE_ENV, "false")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore")
    hosted = _trap_hosted(monkeypatch)
    plane = _stub_plane(monkeypatch, {"aivo-educore": content})
    emitted: list[dict] = []

    def fake_receipt(**kwargs: Any) -> str:
        emitted.append(kwargs)
        return "receipt-1"

    monkeypatch.setattr(llm_gateway, "emit_routing_receipt", fake_receipt)

    res = _client().post(path, json=body, headers=HEADERS)

    assert res.status_code == 200, res.text
    assert res.json()["model"] == "aivo-educore"
    assert hosted == {"legacy": [], "acompletion": []}
    assert [m for m, _, _ in plane] == ["aivo-educore"]
    _model, payload, tenant = plane[0]
    assert tenant == "t1" and payload["trafficDataClass"] == "real_learner"
    assert emitted and emitted[0]["prompt_version"] == prompt_version("baseline")
