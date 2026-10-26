"""BX06 — the term parse and objective mapping requests are ADMITTED by the
self-hosted plane at its default limits.

model-serving-svc refuses an over-bound request with a 422 that carries no
terminal-refusal envelope; ``try_self_hosted`` reads that as a fall-back, so
an oversized request would surface as "self_hosted_unavailable" while the
plane is up — parse_mode 'model' and a 200 from map-objectives would never
happen. These tests run the payloads the REAL gateway
(``generate_completion_self_hosted``) builds through model-serving-svc's own
code, imported from its source tree (the services share no library; same
pattern as test_capacity_signing.py):

  * ``admission.measure_body`` / ``structural_rejection`` / ``request_shape``
    and ``request_controls.AdmissionController.admit`` at ``TenantLimits()``
    defaults (input bytes, output tokens, context, schema depth/bytes/keys);
  * ``guardrails.structured.schema_issues`` at ``GuardrailPolicy()`` defaults
    and ``validate_output`` on a well-formed answer.

The plane seam answers ONLY when the payload is admitted (otherwise it
returns None, exactly what the real seam does on a 422), so "parse_mode is
model" / "route is 200" here means "the plane would have taken it". Control
tests prove the checks bite (the previous depth-9 schema and a 2500-token
output cap are refused).
"""

from __future__ import annotations

import json
import sys
import types
from pathlib import Path
from unittest.mock import patch

import pytest

try:  # pragma: no cover - depends on the toolchain
    import litellm  # noqa: F401
except BaseException:
    stub = types.ModuleType("litellm")
    stub.set_verbose = False  # type: ignore[attr-defined]
    sys.modules.setdefault("litellm", stub)

from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.term_syllabus as term_route_mod
from ai_svc.routing import orchestrator as routing_orchestrator
from ai_svc.services import (
    llm_gateway,
    objective_skill_mapper as mapper,
    plane_limits,
    self_hosted_route,
    term_syllabus_parser as tsp,
)

_PLANE_SRC = Path(__file__).resolve().parents[2] / "model-serving-svc" / "src"
with patch.object(sys, "path", [str(_PLANE_SRC), *sys.path]):
    from model_serving_svc import admission as plane_admission, request_controls as plane_controls
    from model_serving_svc.guardrails import policy as plane_policy, structured as plane_structured

TENANT = "tenant-bx06-plane"


# ── the plane's own checks ────────────────────────────────────────────────


def plane_refusal(payload: dict, controller=None) -> list[str]:
    """Why model-serving-svc would refuse this invoke body at its default
    limits ([] = admitted)."""
    limits = plane_controls.TenantLimits()
    raw = json.dumps(payload).encode("utf-8")
    measure = plane_admission.measure_body(raw, payload, limits)
    reasons: list[str] = []
    rejected = plane_admission.structural_rejection(measure)
    if rejected is not None:
        reasons.append(f"structural:{rejected}")
    shape = plane_admission.request_shape(measure, payload, limits)
    ctl = controller or plane_controls.AdmissionController(limits)
    decision = ctl.admit("boundary-test", "aivo-educore", shape)
    if not decision.admitted:
        reasons.append(f"{decision.reason}:{decision.detail}")
    schema = payload.get("responseSchema")
    if schema is not None:
        reasons.extend(plane_structured.schema_issues(schema, plane_policy.GuardrailPolicy()))
    return reasons


def test_the_mirrored_limits_are_the_planes_defaults():
    limits = plane_controls.TenantLimits()
    assert limits.max_input_tokens == tsp.PLANE_MAX_INPUT_BYTES
    assert limits.max_output_tokens == tsp.PLANE_MAX_OUTPUT_TOKENS
    assert limits.max_schema_depth == plane_limits.PLANE_MAX_SCHEMA_DEPTH
    assert plane_limits.PLANE_MAX_SCHEMA_DEPTH == plane_policy.DEFAULT_MAX_SCHEMA_DEPTH


@pytest.mark.parametrize(
    "schema",
    [tsp.TERM_PARSE_RESPONSE_SCHEMA, mapper.MAPPING_RESPONSE_SCHEMA],
    ids=["term-parse", "objective-mapping"],
)
def test_both_schemas_pass_the_planes_schema_checks(schema):
    assert plane_structured.schema_issues(schema, plane_policy.GuardrailPolicy()) == []
    measured = plane_admission._SchemaMeasure(issues=[])
    plane_admission._measure_schema(schema, measured)
    limits = plane_controls.TenantLimits()
    assert measured.depth <= limits.max_schema_depth
    assert measured.bytes <= limits.max_schema_bytes
    assert measured.keys <= limits.max_schema_keys
    assert not measured.issues


def test_control_the_previous_nested_mapping_schema_is_refused():
    """The depth-9 nested shape this module used to send: the check bites."""
    nested = {
        "type": "object",
        "properties": {
            "mappings": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "proposals": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {"skill_id": {"type": "string"}},
                            },
                        }
                    },
                },
            }
        },
    }
    payload = {"prompt": "x", "maxNewTokens": 100, "responseSchema": nested}
    reasons = plane_refusal(payload)
    assert any(r.startswith("schema-depth-exceeded") for r in reasons), reasons
    assert "schema-depth:9>8" in reasons


def test_control_an_output_cap_over_the_default_is_refused():
    reasons = plane_refusal({"prompt": "x", "maxNewTokens": 2500, "temperature": 0.1})
    assert any(r.startswith("output-tokens-exceeded") for r in reasons), reasons


def test_control_an_oversized_prompt_is_refused():
    reasons = plane_refusal({"prompt": "x" * 9000, "maxNewTokens": 100})
    assert any(r.startswith("input-tokens-exceeded") for r in reasons), reasons


# ── the real gateway, the plane seam answering only what it admits ──────


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_SELF_HOSTED_TENANTS",
        "AIVO_SELF_HOSTED_ROLLOUT_PERCENT",
        "AIVO_LLM_REQUIRE_TENANT_BUDGET",
    ):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore,aivo-tutor,aivo-reasoner")

    class _Ledger:
        async def check(self, _tenant_id):
            return None

        async def record(self, *_a, **_k):
            return None

    monkeypatch.setattr(llm_gateway, "get_ledger", _Ledger)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


def _admitting_plane(monkeypatch, answer):
    """The plane seam: runs model-serving-svc admission on every payload and
    answers ``answer(payload)`` only when admitted (None = the 422)."""
    seen: list[tuple[dict, list[str]]] = []
    controller = plane_controls.AdmissionController(
        plane_controls.TenantLimits(requests_per_minute=10_000)
    )

    async def seam(model_id, payload, tenant_id=None):
        assert model_id == "aivo-educore"
        reasons = plane_refusal(payload, controller)
        seen.append((payload, reasons))
        if reasons:
            return None
        text = answer(payload)
        _, issues, _ = plane_structured.validate_output(text, payload["responseSchema"])
        assert issues == [], issues  # a well-formed answer passes the plane's validator
        return {"output": {"text": text}, "deploymentId": "dep", "stage": "production"}

    monkeypatch.setattr(llm_gateway, "try_self_hosted", seam)
    monkeypatch.setattr(routing_orchestrator, "try_self_hosted", seam)
    return seen


def _units_answer(_payload) -> str:
    return json.dumps({"units": [{"title": "Unit", "duration_weeks": 1, "topics": ["t"]}]})


def _english_term(weeks: int = 36) -> str:
    return "\n".join(
        f"Week {i}: Multi-digit multiplication and division, part {i}\n"
        f"- Students will multiply a four-digit number by a one-digit number ({i})\n"
        f"- Students will explain the calculation using equations and area models\n"
        f"Standards: 4.NBT.B.5, 4.NBT.B.6\nVocabulary: product, factor, partial products\n"
        + "Teacher notes: small-group practice, exit ticket, homework review. "
        * 12
        for i in range(1, weeks + 1)
    )


def _non_latin_term(weeks: int = 24) -> str:
    return "\n".join(
        f"Week {i}: الكسور والأعداد العشرية {i}\n- Students will قارن بين الكسور {i}\n"
        + "ملاحظات المعلم حول الدرس والتمارين. " * 40
        + "\n"
        + "🧮📐" * 200
        for i in range(1, weeks + 1)
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("doc", [_english_term(), _non_latin_term()], ids=["english", "non-latin"])
async def test_every_term_parse_request_is_admitted_and_the_parse_is_model_served(monkeypatch, doc):
    assert len(doc.encode("utf-8")) > 32 * 1024  # a whole-term document
    seen = _admitting_plane(monkeypatch, _units_answer)
    scope = await tsp.parse_term_syllabus(doc, subject="math", tenant_id=TENANT)
    refused = [r for _, r in seen if r]
    assert refused == [], refused[:3]
    assert len(seen) > 1
    assert scope["parse_mode"] == "model", scope.get("llm_skipped_reason")
    assert scope["parse_model"] == "aivo-educore"
    assert all(p["maxNewTokens"] <= tsp.PLANE_MAX_OUTPUT_TOKENS for p, _ in seen)


def _route_client() -> TestClient:
    app = FastAPI()
    app.include_router(term_route_mod.router)
    return TestClient(app)


def _first_candidate_rows(payload) -> str:
    """Pick each objective's first candidate (a valid answer for any call)."""
    prompt = payload["prompt"]
    skills = json.loads(prompt.split("<skills_json>\n", 1)[1].split("\n</skills_json>", 1)[0])
    objs = json.loads(prompt.split("<objectives_json>\n", 1)[1].split("\n</objectives_json>")[0])
    rows = []
    for o in objs:
        refs = [s[0] for s in skills] if o["candidates"] == "all" else o["candidates"]
        rows.append({"objective": o["ref"], "skill": refs[0], "confidence": 0.75})
    return json.dumps({"mappings": rows})


def _family_svc_body(n_objectives: int, *, shared_pool: bool, wide: bool) -> dict:
    """What family-svc sends: up to 40 objectives, up to 50 candidates each
    (the same subject + grade pool for every objective, or distinct pools)."""
    title = ("مهارة الضرب " * 25)[:290] if wide else "Multiply multi-digit numbers"

    def pool(prefix: str) -> list[dict]:
        return [
            {
                "skill_id": f"{prefix}.4.NBT.B.{i}",
                "title": f"{title} {i}",
                "standard_code": f"4.NBT.B.{i}",
                "grade": "4",
            }
            for i in range(mapper.MAX_CANDIDATES_PER_OBJECTIVE)
        ]

    objectives = [
        {
            "id": f"6b1f2c3d-0000-4000-8000-{i:012d}",
            "text": (
                ("يقارن الطلاب بين الكسور ذات المقامات المختلفة " * 25)[:1000]
                if wide
                else f"Students will multiply a four-digit number by a one-digit number ({i})"
            ),
            "standard_codes": [f"4.NBT.B.{j}" for j in range(10)],
            "subject": "math",
            "grade": "4",
        }
        for i in range(n_objectives)
    ]
    candidates = {
        o["id"]: pool("ccss-math" if shared_pool else f"g{k}") for k, o in enumerate(objectives)
    }
    return {"tenant_id": TENANT, "objectives": objectives, "candidates": candidates}


@pytest.mark.parametrize(
    ("n", "shared", "wide"),
    [(40, True, False), (40, True, True), (12, False, True), (1, False, True)],
    ids=["40-shared", "40-shared-wide", "12-distinct-wide", "1-wide"],
)
def test_every_mapping_request_is_admitted_and_the_route_answers_200(monkeypatch, n, shared, wide):
    seen = _admitting_plane(monkeypatch, _first_candidate_rows)
    body = _family_svc_body(n, shared_pool=shared, wide=wide)
    res = _route_client().post(
        "/api/ai/curriculum/map-objectives",
        json=body,
        headers={"X-Internal-Auth": term_route_mod._INTERNAL_TOKEN},
    )
    refused = [r for _, r in seen if r]
    assert refused == [], refused[:3]
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["status"] == "ok"
    assert out["unparsed_objective_ids"] == []
    assert [m["objective_id"] for m in out["mappings"]] == [o["id"] for o in body["objectives"]]
    assert all(len(m["proposals"]) >= 1 for m in out["mappings"])
    for m in out["mappings"]:
        offered = {c["skill_id"] for c in body["candidates"][m["objective_id"]]}
        assert {p["skill_id"] for p in m["proposals"]} <= offered
    assert all(p["maxNewTokens"] <= tsp.PLANE_MAX_OUTPUT_TOKENS for p, _ in seen)
    if shared and not wide:
        assert len(seen) <= 5  # the shared pool is not repeated per objective
