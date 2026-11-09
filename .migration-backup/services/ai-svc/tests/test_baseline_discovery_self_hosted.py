"""Model policy (owner) — generate-baseline and generate-discovery-chapter run
only on AIVO's own models.

Both routes used to call ``generate_completion``. With
AIVO_FEATURE_DUAL_MODEL_ROUTING off (production, feature-flags-configmap.yaml)
that fell straight to ``_generate_completion_legacy``, whose first model is a
hosted vendor (MODEL_PRIORITY). They now call
``generate_completion_self_hosted`` with no ``model_chain`` — the named,
boot-guarded ``lesson_generation_model_chain()`` (aivo-educore → aivo-tutor →
aivo-reasoner).

The plane seam here runs every payload through model-serving-svc's OWN
admission code (imported from its source tree, the
test_term_syllabus_plane_admission.py pattern) and answers only what it
admits — a refused payload is None, exactly what the real seam returns on the
plane's 422. Pinned, through the FastAPI routes with production's hosted keys
present:

  * no self-hosted plane, routing flag unset or "false": both routes answer
    503 with ``detail.error.code == "self_hosted_unavailable"`` (retryable,
    naming the AIVO ladder) and neither ``_generate_completion_legacy`` nor
    ``litellm.acompletion`` is awaited;
  * KNOWN GAP — production's allowlist (aivo-educore) at the plane's DEFAULT
    limits (values-production-model-serving-svc.yaml sets no
    AIVO_GATEWAY_MAX_* override: 8192 prompt-bound bytes, 1024 output
    tokens, 16384 context): the plane refuses both requests (baseline on its
    prompt bytes, maxNewTokens=8000 on both), so both routes fail closed with
    the typed 503 and never a hosted call. Nothing in production serves them
    until the plane's limits or the request shape change; this test moves with
    that fix;
  * a plane whose limits DO admit the payloads (not production's): aivo-educore
    serves both with the "baseline" prompt version;
  * the ladder completes its receipt with the ADR 0024 decision (shadow stage;
    active with the pools failing), as ``generate_completion`` did.
"""

from __future__ import annotations

import dataclasses
import json
import sys
import types
from pathlib import Path
from typing import Any
from unittest.mock import patch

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

_PLANE_SRC = Path(__file__).resolve().parents[2] / "model-serving-svc" / "src"
with patch.object(sys, "path", [str(_PLANE_SRC), *sys.path]):
    from model_serving_svc import admission as plane_admission, request_controls as plane_controls
    from model_serving_svc.guardrails import policy as plane_policy, structured as plane_structured

HEADERS = {"X-Internal-Auth": generate_mod._INTERNAL_TOKEN or ""}

#: model-serving-svc as production runs it: TenantLimits() defaults (the rate
#: limit is lifted only so one test's calls never trip it).
PRODUCTION_PLANE_LIMITS = plane_controls.TenantLimits(requests_per_minute=10_000)
#: A plane sized for these payloads — NOT production's configuration.
ADMITTING_PLANE_LIMITS = dataclasses.replace(
    PRODUCTION_PLANE_LIMITS,
    max_input_tokens=32_768,
    max_output_tokens=8_192,
    max_context_tokens=65_536,
)

EMPTY_GROUNDING = {
    "district": None,
    "gradeBand": None,
    "subjects": {},
    "status": "unavailable",
}
#: What load_curriculum_grounding returns for a resolved district: a few
#: anchors per subject (the realistic-payload cases).
GROUNDED = {
    "district": {"id": "d1", "name": "Springfield Public Schools", "state": "IL"},
    "gradeBand": "3",
    "subjects": {
        subject: [
            {
                "id": f"{subject}.3.{i}",
                "label": f"Grade 3 {subject} anchor {i}",
                "summary": (
                    "Students use place value understanding and properties of "
                    "operations to add and subtract within 1000."
                ),
                "prerequisites": [f"{subject}.2.{i}"],
            }
            for i in range(4)
        ]
        for subject in ("math", "ela", "science")
    },
    "status": "grounded",
    "resolution": {"status": "resolved", "authority": None, "graphVersion": "g1"},
    "curriculumVersion": "g1",
}

CHAPTER = {
    "id": "ch-1",
    "domain": "math",
    "title": "Numbers",
    "sceneDescription": "A starry night sky",
    "tutorKey": "nova",
}
BASELINE_BODY = {
    "parent_assessment": {"learnerId": "lrn-1", "gradeLevel": "3"},
    "tenant_id": "t1",
}
DISCOVERY_BODY = {**BASELINE_BODY, "chapter": CHAPTER}
#: A learner with an IEP, a district and interests on file.
REALISTIC_BASELINE_BODY = {
    "parent_assessment": {
        "learnerId": "lrn-1",
        "gradeLevel": "3",
        "strengths": ["reading aloud", "counting objects"],
        "concerns": ["multi-step word problems", "staying focused"],
        "notes": "Loves animals and drawing; gets frustrated with timed work.",
    },
    "iep": {
        "goals": [
            {"area": "math", "goal": "Solves two-step word problems with 80% accuracy"},
            {"area": "ela", "goal": "Retells a short story with beginning, middle and end"},
        ],
        "accommodations": ["extended time", "read aloud", "frequent breaks"],
    },
    "district": {"name": "Springfield Public Schools", "state": "IL", "gradeLevel": "3"},
    "interest_profile": {"interests": ["animals", "space", "drawing"]},
    "tenant_id": "t1",
}
REALISTIC_DISCOVERY_BODY = {**REALISTIC_BASELINE_BODY, "chapter": CHAPTER}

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


SERVED = [
    ("/api/ai/generate-baseline", BASELINE_BODY, _baseline_content()),
    ("/api/ai/generate-baseline", REALISTIC_BASELINE_BODY, _baseline_content()),
    ("/api/ai/generate-discovery-chapter", DISCOVERY_BODY, _discovery_content()),
    ("/api/ai/generate-discovery-chapter", REALISTIC_DISCOVERY_BODY, _discovery_content()),
]
SERVED_IDS = ["baseline", "baseline-realistic", "discovery", "discovery-realistic"]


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
        district = _kwargs.get("district_id") or _kwargs.get("region")
        return dict(GROUNDED if district else EMPTY_GROUNDING)

    monkeypatch.setattr(generate_mod, "load_curriculum_grounding", fake_grounding)
    monkeypatch.setattr(llm_gateway, "get_ledger", _NoSpendLedger)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


def _production_allowlist(monkeypatch: pytest.MonkeyPatch) -> None:
    # values-production-ai-svc.yaml: the gateway is set and only aivo-educore
    # is allowlisted; the routing flag stays off.
    monkeypatch.setenv(flags.FEATURE_ENV, "false")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore")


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


def _plane_refusal(
    model: str,
    payload: dict,
    limits: plane_controls.TenantLimits,
    controller: plane_controls.AdmissionController,
) -> list[str]:
    """Why model-serving-svc would refuse this invoke body at ``limits``
    ([] = admitted)."""
    raw = json.dumps(payload).encode("utf-8")
    measure = plane_admission.measure_body(raw, payload, limits)
    reasons: list[str] = []
    rejected = plane_admission.structural_rejection(measure)
    if rejected is not None:
        reasons.append(f"structural:{rejected}")
    shape = plane_admission.request_shape(measure, payload, limits)
    decision = controller.admit("boundary-test", model, shape)
    if not decision.admitted:
        reasons.append(f"{decision.reason}:{decision.detail}")
    schema = payload.get("responseSchema")
    if schema is not None:
        reasons.extend(plane_structured.schema_issues(schema, plane_policy.GuardrailPolicy()))
    return reasons


def _plane(
    monkeypatch: pytest.MonkeyPatch,
    answers: dict[str, str],
    limits: plane_controls.TenantLimits = PRODUCTION_PLANE_LIMITS,
    *,
    pools_fail: bool = False,
) -> list[tuple[str, dict, str | None, list[str]]]:
    """Both plane seams (routed pools + the ladder). Every payload runs
    through the plane's admission at ``limits``; a refused one is None (the
    real seam on the 422), an admitted one is ``answers[model]`` (a missing
    model is the plane's honest unavailable). ``pools_fail`` makes the routed
    pools unavailable while the ladder seam keeps answering."""
    calls: list[tuple[str, dict, str | None, list[str]]] = []
    controller = plane_controls.AdmissionController(limits)

    async def fake_try(model: str, payload: dict, tenant_id: str | None = None):
        reasons = _plane_refusal(model, payload, limits, controller)
        calls.append((model, payload, tenant_id, reasons))
        text = answers.get(model)
        if reasons or text is None:
            return None
        return {
            "modelId": model,
            "deploymentId": f"dep-{model}",
            "artifactDigest": "sha256:" + "d" * 64,
            "stage": "production",
            "output": {"text": text, "usage": {"inputTokens": 5, "outputTokens": 9}},
        }

    async def failing_pools(model: str, payload: dict, tenant_id: str | None = None):
        calls.append((model, payload, tenant_id, ["pool-unavailable"]))
        return None

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)
    monkeypatch.setattr(orchestrator, "try_self_hosted", failing_pools if pools_fail else fake_try)
    return calls


def _capture_receipts(monkeypatch: pytest.MonkeyPatch) -> tuple[list[dict], list[dict]]:
    emitted: list[dict] = []
    attached: list[dict] = []

    def fake_receipt(**kwargs: Any) -> str:
        emitted.append(kwargs)
        return "receipt-1"

    def fake_attach(receipt_id: str | None, **kwargs: Any) -> bool:
        attached.append({"receipt_id": receipt_id, **kwargs})
        return True

    monkeypatch.setattr(llm_gateway, "emit_routing_receipt", fake_receipt)
    monkeypatch.setattr(llm_gateway, "attach_routing_outcome", fake_attach)
    return emitted, attached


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
    plane = _plane(monkeypatch, {})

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
    ("path", "body", "refused_on"),
    [
        ("/api/ai/generate-baseline", BASELINE_BODY, "input-tokens-exceeded"),
        ("/api/ai/generate-baseline", REALISTIC_BASELINE_BODY, "input-tokens-exceeded"),
        ("/api/ai/generate-discovery-chapter", DISCOVERY_BODY, "output-tokens-exceeded"),
        ("/api/ai/generate-discovery-chapter", REALISTIC_DISCOVERY_BODY, "output-tokens-exceeded"),
    ],
    ids=SERVED_IDS,
)
def test_known_gap_production_plane_limits_refuse_both_requests_and_they_fail_closed(
    monkeypatch: pytest.MonkeyPatch, path: str, body: dict, refused_on: str
) -> None:
    """Production today: aivo-educore is up and allowlisted, and the plane
    still refuses the request at its default limits — so the route answers
    the typed 503 every time, and nothing reaches a vendor. The fix is the
    plane's limits (values-production-model-serving-svc.yaml) or a request
    shape inside them; until then no test may claim these routes are served
    in production."""
    _production_allowlist(monkeypatch)
    hosted = _trap_hosted(monkeypatch)
    plane = _plane(monkeypatch, {"aivo-educore": _baseline_content()})

    res = _client().post(path, json=body, headers=HEADERS)

    assert res.status_code == 503, res.text
    error = res.json()["detail"]["error"]
    assert error["code"] == "self_hosted_unavailable"
    assert error["details"]["attempted"] == [
        {"model": "aivo-educore", "outcome": "self_hosted_fell_back"},
        {"model": "aivo-tutor", "outcome": "skipped_self_hosted_unconfigured"},
        {"model": "aivo-reasoner", "outcome": "skipped_self_hosted_unconfigured"},
    ]
    assert len(plane) == 1
    model, payload, _tenant, reasons = plane[0]
    assert model == "aivo-educore"
    assert payload["maxNewTokens"] == 8000
    assert any(r.startswith(refused_on) for r in reasons), reasons
    assert hosted == {"legacy": [], "acompletion": []}


@pytest.mark.parametrize(("path", "body", "content"), SERVED, ids=SERVED_IDS)
def test_a_plane_that_admits_the_request_serves_it_from_aivo_educore(
    monkeypatch: pytest.MonkeyPatch, path: str, body: dict, content: str
) -> None:
    """The ai-svc side once the plane's limits admit these payloads (NOT
    production's limits — see the known-gap test)."""
    _production_allowlist(monkeypatch)
    hosted = _trap_hosted(monkeypatch)
    plane = _plane(monkeypatch, {"aivo-educore": content}, ADMITTING_PLANE_LIMITS)
    emitted, attached = _capture_receipts(monkeypatch)

    res = _client().post(path, json=body, headers=HEADERS)

    assert res.status_code == 200, res.text
    assert res.json()["model"] == "aivo-educore"
    assert hosted == {"legacy": [], "acompletion": []}
    assert [(m, r) for m, _, _, r in plane] == [("aivo-educore", [])]
    _model, payload, tenant, _reasons = plane[0]
    assert tenant == "t1" and payload["trafficDataClass"] == "real_learner"
    assert emitted and emitted[0]["prompt_version"] == prompt_version("baseline")
    # Routing off: no ADR 0024 decision to attach.
    assert attached == []


@pytest.mark.parametrize(("path", "body", "content"), SERVED[::2], ids=["baseline", "discovery"])
def test_shadow_stage_ladder_receipt_records_the_routing_decision(
    monkeypatch: pytest.MonkeyPatch, path: str, body: dict, content: str
) -> None:
    _production_allowlist(monkeypatch)
    monkeypatch.setenv(flags.FEATURE_ENV, "true")
    monkeypatch.setenv(flags.STAGE_ENV, "shadow")
    hosted = _trap_hosted(monkeypatch)
    plane = _plane(monkeypatch, {"aivo-educore": content}, ADMITTING_PLANE_LIMITS)
    _emitted, attached = _capture_receipts(monkeypatch)

    res = _client().post(path, json=body, headers=HEADERS)

    assert res.status_code == 200, res.text
    assert [m for m, _, _, _ in plane] == ["aivo-educore"]
    assert hosted == {"legacy": [], "acompletion": []}
    assert len(attached) == 1
    receipt = attached[0]
    assert receipt["receipt_id"] == "receipt-1"
    assert receipt["routing"]["shadow"] is True
    assert receipt["served_pool"] is None  # served self-hosted, never hosted-fallback
    assert receipt["escalation"]["finalOutcome"] == "shadow"


@pytest.mark.parametrize(
    ("limits", "served"),
    [(ADMITTING_PLANE_LIMITS, True), (PRODUCTION_PLANE_LIMITS, False)],
    ids=["ladder-serves", "ladder-refused"],
)
def test_discovery_active_routing_with_failing_pools_uses_the_aivo_ladder(
    monkeypatch: pytest.MonkeyPatch, limits: plane_controls.TenantLimits, served: bool
) -> None:
    """practice_generation is fallback-eligible: when the routed pools cannot
    serve, the AIVO-only ladder is tried — and nothing self-hosted serving is
    the typed 503, never a vendor."""
    _production_allowlist(monkeypatch)
    monkeypatch.setenv(flags.FEATURE_ENV, "true")
    monkeypatch.setenv(flags.STAGE_ENV, "ga")
    hosted = _trap_hosted(monkeypatch)
    plane = _plane(monkeypatch, {"aivo-educore": _discovery_content()}, limits, pools_fail=True)
    _emitted, attached = _capture_receipts(monkeypatch)

    res = _client().post("/api/ai/generate-discovery-chapter", json=DISCOVERY_BODY, headers=HEADERS)

    assert hosted == {"legacy": [], "acompletion": []}
    pool_calls = [r for _, _, _, r in plane if r == ["pool-unavailable"]]
    assert pool_calls, "the routed pools were tried first"
    assert plane[-1][0] == "aivo-educore"
    if served:
        assert res.status_code == 200, res.text
        assert res.json()["model"] == "aivo-educore"
        assert len(attached) == 1
        assert attached[0]["routing"]["shadow"] is False
        assert attached[0]["served_pool"] is None
        assert attached[0]["escalation"]["attempts"], "the failed pool attempts are recorded"
    else:
        assert res.status_code == 503, res.text
        error = res.json()["detail"]["error"]
        assert error["code"] == "self_hosted_unavailable"
        outcomes = [e["outcome"] for e in error["details"]["attempted"]]
        assert "self_hosted_fell_back" in outcomes
        assert any(o.startswith("dual_model_") for o in outcomes)
        assert attached == []
