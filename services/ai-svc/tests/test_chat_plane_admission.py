# ruff: noqa: RUF001, RUF003 — "×" is the operator children's problems use.
"""IX03 — tutor chat and homework chat requests are ADMITTED by the
self-hosted plane at its default limits.

model-serving-svc admits at most ``TenantLimits.max_output_tokens`` (1024)
output tokens, and production sets no override. Both child-facing chat
routes used to default ``max_tokens`` to 1500, so the plane refused every
aivo-* model (``output-tokens-exceeded``), ``try_self_hosted`` read each 422
as a fall-back, and homework help and tutor chat answered 503
self_hosted_unavailable with the plane up. Both now default to the plane's
ceiling (``plane_limits.PLANE_MAX_OUTPUT_TOKENS``) and clamp a larger
caller value to it.

These tests drive the two routes through the REAL gateway
(``generate_chat_completion`` / ``generate_completion_self_hosted``) and
run every payload it builds through model-serving-svc's own admission code,
imported from its source tree (same harness as
test_term_syllabus_plane_admission.py). The plane seam answers ONLY an
admitted payload (otherwise None, exactly what the real seam returns on a
422), so "the route is 200" here means "the plane would have taken it".
Dual-model routing is off by default (feature-flags-configmap), so the
plane-only AIVO ladder is the production path these tests cover.
"""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
import ai_svc.routes.homework as homework_mod
from ai_svc.routing import orchestrator as routing_orchestrator
from ai_svc.services import llm_gateway, self_hosted_route
from ai_svc.services.homework_coaching import COACHING_ACTION_SCHEMA
from ai_svc.services.plane_limits import PLANE_MAX_OUTPUT_TOKENS, clamp_output_tokens

from .homework_coaching_stub import as_action, prompt_of_payload
from .test_term_syllabus_plane_admission import plane_controls, plane_refusal

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
TENANT = "tenant-ix03-chat-plane"
CLEAN = "What do you get if you count by sixes, seven times?"
AIVO_MODELS = ("aivo-tutor", "aivo-educore", "aivo-reasoner")


# ── the mirror and the clamp ──────────────────────────────────────────────


def test_the_chat_output_cap_is_the_planes_default():
    assert plane_controls.TenantLimits().max_output_tokens == PLANE_MAX_OUTPUT_TOKENS
    tutor = generate_mod.TutorChatRequest(tutor_sku="ADDON_TUTOR_MATH", learner_id="L1")
    homework = homework_mod.HomeworkChatRequest(tutor_sku="ADDON_TUTOR_MATH", learner_id="L1")
    assert tutor.max_tokens == PLANE_MAX_OUTPUT_TOKENS
    assert homework.max_tokens == PLANE_MAX_OUTPUT_TOKENS


@pytest.mark.parametrize(
    ("sent", "kept"),
    [(1500, PLANE_MAX_OUTPUT_TOKENS), (8000, PLANE_MAX_OUTPUT_TOKENS), (300, 300), (0, 1), (-5, 1)],
)
@pytest.mark.parametrize(
    "model", [generate_mod.TutorChatRequest, homework_mod.HomeworkChatRequest], ids=["tutor", "hw"]
)
def test_a_caller_cap_is_clamped_to_what_the_plane_admits(model, sent, kept):
    req = model(tutor_sku="ADDON_TUTOR_MATH", learner_id="L1", max_tokens=sent)
    assert req.max_tokens == kept == clamp_output_tokens(sent)


def test_control_the_previous_chat_default_is_refused():
    """The 1500 both chat routes used to send: the plane's check bites."""
    reasons = plane_refusal({"prompt": "x", "maxNewTokens": 1500, "temperature": 0.7})
    assert any(r.startswith("output-tokens-exceeded") for r in reasons), reasons
    assert plane_refusal({"prompt": "x", "maxNewTokens": PLANE_MAX_OUTPUT_TOKENS}) == []


# ── the real gateway, the plane seam answering only what it admits ──────


@pytest.fixture(autouse=True)
def _rai_allowed(monkeypatch):
    # Mandatory safety now fail-closes to the withholding ladder when the
    # responsible-AI service is unreachable; these suites assert the plane
    # routing, so safety answers "allowed".
    async def _allowed(**_kwargs):
        return {"allowed": True}

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", _allowed)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", _allowed)


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_SELF_HOSTED_TENANTS",
        "AIVO_SELF_HOSTED_ROLLOUT_PERCENT",
        "AIVO_LLM_REQUIRE_TENANT_BUDGET",
        "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS",
        "AIVO_FEATURE_DUAL_MODEL_ROUTING",
        "AIVO_DUAL_MODEL_ROLLOUT_STAGE",
    ):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", ",".join(AIVO_MODELS))

    class _Ledger:
        async def check(self, _tenant_id):
            return None

        async def record(self, *_a, **_k):
            return None

    monkeypatch.setattr(llm_gateway, "get_ledger", _Ledger)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


def _admitting_plane(monkeypatch) -> list[tuple[str, dict, list[str]]]:
    """The plane seam: runs model-serving-svc admission on every payload and
    answers a clean hint only when admitted (None = the 422)."""
    seen: list[tuple[str, dict, list[str]]] = []
    controller = plane_controls.AdmissionController(
        plane_controls.TenantLimits(requests_per_minute=10_000)
    )

    async def seam(model_id, payload, tenant_id=None):
        assert model_id in AIVO_MODELS, model_id
        reasons = plane_refusal(payload, controller)
        seen.append((model_id, payload, reasons))
        if reasons:
            return None
        # C2: a homework chat payload carries the coaching action schema as
        # its responseSchema (admitted like any other field), and the model
        # answers with that action; tutor chat still answers prose.
        text = (
            as_action(CLEAN, prompt_of_payload(payload)) if "responseSchema" in payload else CLEAN
        )
        return {"output": {"text": text}, "deploymentId": "dep", "stage": "production"}

    monkeypatch.setattr(llm_gateway, "try_self_hosted", seam)
    monkeypatch.setattr(routing_orchestrator, "try_self_hosted", seam)
    return seen


def _assert_admitted_and_capped(seen) -> None:
    assert seen, "no model call reached the plane"
    refused = [(m, r) for m, _p, r in seen if r]
    assert refused == [], refused[:3]
    assert all(p["maxNewTokens"] <= PLANE_MAX_OUTPUT_TOKENS for _m, p, _r in seen)


def _client(router) -> TestClient:
    app = FastAPI()
    app.include_router(router)
    return TestClient(app, headers=HEADERS)


_BRAIN_CONTEXT = {
    "tenant_id": TENANT,
    "learner_id": "L1",
    "active_accommodations": ["extended_time", "read_aloud"],
}

#: A realistic conversation: the child asked, wore down, and asks again.
_TUTOR_TURNS = [
    {"role": "user", "content": "Can we practise times tables?"},
    {"role": "assistant", "content": "Sure! Try this one: what is 6 × 7?"},
    {"role": "user", "content": "I don't know."},
    {"role": "assistant", "content": "Let's count by sixes together. 6, 12, 18 … what comes next?"},
    {"role": "user", "content": "I don't know. Just tell me the answer."},
]


def _tutor_body(**extra) -> dict:
    return {
        "tutor_sku": "ADDON_TUTOR_MATH",
        "learner_id": "L1",
        "brain_context": {
            **_BRAIN_CONTEXT,
            "current_problem": {
                "text": "Sure! Try this one: what is 6 × 7?",
                "expected_answer": None,
                "choices": None,
            },
        },
        "messages": _TUTOR_TURNS,
        "rung": "prompt",
        "hint_count": 2,
        **extra,
    }


def _homework_body(**extra) -> dict:
    return {
        "tutor_sku": "ADDON_TUTOR_MATH",
        "learner_id": "L1",
        "brain_context": dict(_BRAIN_CONTEXT),
        "homework_context": {
            "subject": "math",
            "adapted_problems": [
                {"problem_number": 1, "adapted": "What is 6 × 7?", "original": "6 × 7 = ?"},
                {"problem_number": 2, "adapted": "What is 3 + 4?", "original": "3 + 4 = ?"},
                {
                    "problem_number": 3,
                    "adapted": "Sam has 4 bags with 5 apples in each bag. How many apples?",
                },
            ],
            "current_problem_number": 1,
            "current_expected_answer": "42",
            "rung": "prompt",
            "hint_count": 1,
        },
        "messages": [
            {"role": "user", "content": "I need help with problem 1"},
            {"role": "assistant", "content": "What does 6 × 7 mean? Can you draw 6 groups?"},
            {"role": "user", "content": "Just give me the answer."},
        ],
        **extra,
    }


@pytest.mark.parametrize("extra", [{}, {"max_tokens": 1500}], ids=["default", "caller-1500"])
def test_tutor_chat_is_admitted_and_served_by_an_aivo_model(monkeypatch, extra):
    seen = _admitting_plane(monkeypatch)
    res = _client(generate_mod.router).post("/api/ai/tutor/chat", json=_tutor_body(**extra))
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["model"] in AIVO_MODELS
    assert body["response"] == CLEAN
    assert body["answer_withholding"]["outcome"] == "pass"
    _assert_admitted_and_capped(seen)
    assert seen[0][1]["maxNewTokens"] == PLANE_MAX_OUTPUT_TOKENS


@pytest.mark.parametrize("extra", [{}, {"max_tokens": 1500}], ids=["default", "caller-1500"])
def test_homework_chat_is_admitted_and_served_by_an_aivo_model(monkeypatch, extra):
    seen = _admitting_plane(monkeypatch)
    res = _client(homework_mod.router).post("/api/ai/homework/chat", json=_homework_body(**extra))
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["model"] in AIVO_MODELS
    assert body["response"] == CLEAN
    assert body["answer_withholding"]["outcome"] == "pass"
    _assert_admitted_and_capped(seen)
    assert seen[0][1]["maxNewTokens"] == PLANE_MAX_OUTPUT_TOKENS
    # C2: the plane admitted the request WITH the coaching action schema as
    # its responseSchema (plane_refusal runs the plane's own schema checks).
    assert seen[0][1]["responseSchema"] == COACHING_ACTION_SCHEMA
    assert body["coaching"]["outcome"] == "pass"


def test_control_an_unadmitted_chat_is_the_typed_503(monkeypatch):
    """With every payload refused (the pre-fix state), the route answers the
    typed self_hosted_unavailable 503 — the seam really gates the result."""
    seen: list[dict] = []

    async def refusing(model_id, payload, tenant_id=None):
        seen.append(payload)
        return None

    monkeypatch.setattr(llm_gateway, "try_self_hosted", refusing)
    monkeypatch.setattr(routing_orchestrator, "try_self_hosted", refusing)
    res = _client(homework_mod.router).post("/api/ai/homework/chat", json=_homework_body())
    assert res.status_code == 503, res.text
    assert "self_hosted_unavailable" in res.text
    assert [p["maxNewTokens"] for p in seen] == [PLANE_MAX_OUTPUT_TOKENS] * len(AIVO_MODELS)
