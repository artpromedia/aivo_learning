"""BX06 contract D — objective → graph skill mapping proposals.

Pins the mapper (``services/objective_skill_mapper.py``) and the route
(``POST /api/ai/curriculum/map-objectives``):

  * a proposed skill id outside that objective's candidate list is dropped
    (including a real candidate of a DIFFERENT objective);
  * at most 3 proposals per objective, highest confidence first;
  * confidence clamped into [0, 1]; non-numeric / NaN / bool dropped;
  * the call is AIVO-only (chain ``["aivo-educore"]``) with the structured
    output schema; a non-AIVO served model is refused;
  * a structurally wrong answer leaves that batch unparsed, never guessed;
  * ``SelfHostedUnavailable`` → typed 503
    ``{"status": "self_hosted_unavailable", "error": <envelope>}`` with zero
    hosted calls (real gateway, plane seam down).
"""

from __future__ import annotations

import json
import sys
import types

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
from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.services import llm_gateway, objective_skill_mapper as mapper, self_hosted_route
from ai_svc.services.budget_caps import BudgetExceeded

from .test_term_syllabus_self_hosted import ALLOWED_SCHEMA_KEYWORDS, schema_keywords

TENANT = "tenant-bx06-map"

OBJ_A = mapper.ObjectiveInput(
    id="obj-a",
    text="Students will multiply a 4-digit number by a 1-digit number",
    standard_codes=("4.NBT.B.5",),
    subject="math",
    grade="4",
)
OBJ_B = mapper.ObjectiveInput(
    id="obj-b",
    text="Students will add fractions with like denominators",
    standard_codes=("4.NF.B.3",),
    subject="math",
    grade="4",
)

CANDS = {
    "obj-a": [
        mapper.CandidateSkill("ccss-math.4.NBT.B.5", "Multiply multi-digit by one-digit"),
        mapper.CandidateSkill("ccss-math.4.NBT.B.4", "Add and subtract multi-digit numbers"),
        mapper.CandidateSkill("ccss-math.3.OA.C.7", "Multiply within 100"),
        mapper.CandidateSkill("ccss-math.4.OA.A.1", "Interpret multiplication equations"),
        mapper.CandidateSkill("ccss-math.4.NBT.A.1", "Place value"),
    ],
    "obj-b": [
        mapper.CandidateSkill("ccss-math.4.NF.B.3", "Add/subtract fractions"),
    ],
}


def _answer(mappings) -> str:
    return json.dumps({"mappings": mappings})


def _fake(content_or_fn, *, model="aivo-educore", calls=None, refused=False):
    async def fake(**kwargs):
        if calls is not None:
            calls.append(kwargs)
        content = content_or_fn(kwargs) if callable(content_or_fn) else content_or_fn
        out = {"content": content, "model": model}
        if refused:
            out["refused"] = True
        return out

    return fake


# ── validation against candidates ─────────────────────────────────────────


@pytest.mark.asyncio
async def test_drops_skill_ids_not_in_that_objectives_candidates():
    content = _answer(
        [
            {
                "objective_id": "obj-a",
                "proposals": [
                    {"skill_id": "ccss-math.4.NBT.B.5", "confidence": 0.9},
                    {"skill_id": "invented.skill.999", "confidence": 0.99},
                    # A REAL candidate — but of the other objective.
                    {"skill_id": "ccss-math.4.NF.B.3", "confidence": 0.95},
                ],
            },
            {"objective_id": "obj-unknown", "proposals": [{"skill_id": "x", "confidence": 1}]},
        ]
    )
    result = await mapper.map_objectives(
        tenant_id=TENANT, objectives=[OBJ_A, OBJ_B], candidates=CANDS, generate=_fake(content)
    )
    by_id = {m["objective_id"]: m["proposals"] for m in result.mappings}
    assert by_id["obj-a"] == [{"skill_id": "ccss-math.4.NBT.B.5", "confidence": 0.9}]
    assert by_id["obj-b"] == []
    assert [m["objective_id"] for m in result.mappings] == ["obj-a", "obj-b"]
    assert result.model == "aivo-educore"
    assert result.unparsed_objective_ids == []


@pytest.mark.asyncio
async def test_caps_at_three_highest_confidence_first_and_clamps():
    content = _answer(
        [
            {
                "objective_id": "obj-a",
                "proposals": [
                    {"skill_id": "ccss-math.4.NBT.A.1", "confidence": 0.2},
                    {"skill_id": "ccss-math.4.NBT.B.5", "confidence": 1.7},
                    {"skill_id": "ccss-math.4.OA.A.1", "confidence": 0.6},
                    {"skill_id": "ccss-math.3.OA.C.7", "confidence": 0.4},
                    {"skill_id": "ccss-math.4.NBT.B.4", "confidence": -0.3},
                ],
            },
        ]
    )
    result = await mapper.map_objectives(
        tenant_id=TENANT, objectives=[OBJ_A], candidates=CANDS, generate=_fake(content)
    )
    props = result.mappings[0]["proposals"]
    assert len(props) == 3
    assert props == [
        {"skill_id": "ccss-math.4.NBT.B.5", "confidence": 1.0},
        {"skill_id": "ccss-math.4.OA.A.1", "confidence": 0.6},
        {"skill_id": "ccss-math.3.OA.C.7", "confidence": 0.4},
    ]
    assert all(0.0 <= p["confidence"] <= 1.0 for p in props)


def test_parse_drops_non_numeric_confidence_and_keeps_best_duplicate():
    content = (
        '{"mappings": [{"objective_id": "obj-a", "proposals": ['
        '{"skill_id": "s1", "confidence": "high"},'
        '{"skill_id": "s2", "confidence": true},'
        '{"skill_id": "s3", "confidence": NaN},'
        '{"skill_id": "s4"},'
        '{"skill_id": "s5", "confidence": 0.3},'
        '{"skill_id": "s5", "confidence": 0.8},'
        '{"skill_id": "s6", "confidence": -2}'
        "]}]}"
    )
    out = mapper.parse_model_output(
        content, allowed={"obj-a": ["s1", "s2", "s3", "s4", "s5", "s6"]}
    )
    assert out == {
        "obj-a": [
            {"skill_id": "s5", "confidence": 0.8},
            {"skill_id": "s6", "confidence": 0.0},
        ]
    }


@pytest.mark.parametrize(
    "content",
    ["not json", "[]", '{"mapping": []}', '{"mappings": {"obj-a": []}}', ""],
)
def test_parse_refuses_a_structurally_wrong_answer(content):
    with pytest.raises(mapper.MappingOutputInvalid):
        mapper.parse_model_output(content, allowed={"obj-a": ["s1"]})


def test_parse_tolerates_code_fences():
    content = '```json\n{"mappings": [{"objective_id": "o", "proposals": []}]}\n```'
    assert mapper.parse_model_output(content, allowed={"o": ["s"]}) == {"o": []}


# ── the model call itself ─────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_call_is_aivo_only_with_schema_and_candidates_per_objective():
    calls: list[dict] = []
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=[OBJ_A, OBJ_B],
        candidates=CANDS,
        generate=_fake(_answer([]), calls=calls),
    )
    assert len(calls) == 1
    kw = calls[0]
    assert kw["model_chain"] == ["aivo-educore"]
    assert kw["response_format"] is mapper.MAPPING_RESPONSE_SCHEMA
    assert kw["tenant_id"] == TENANT
    assert kw["prompt_version"] == mapper.MAPPING_PROMPT_VERSION
    payload = json.loads(
        kw["user_prompt"].split("<objectives_json>\n", 1)[1].split("\n</objectives_json>")[0]
    )
    by_id = {p["objective_id"]: p for p in payload}
    # Each objective sees ONLY its own candidates.
    assert [c["skill_id"] for c in by_id["obj-b"]["candidates"]] == ["ccss-math.4.NF.B.3"]
    assert "ccss-math.4.NF.B.3" not in [c["skill_id"] for c in by_id["obj-a"]["candidates"]]
    assert all(m["proposals"] == [] for m in result.mappings)


@pytest.mark.asyncio
async def test_objectives_without_candidates_never_reach_the_model():
    calls: list[dict] = []
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=[OBJ_A],
        candidates={},
        generate=_fake(_answer([]), calls=calls),
    )
    assert calls == []
    assert result.mappings == [{"objective_id": "obj-a", "proposals": []}]
    assert result.model is None


@pytest.mark.asyncio
async def test_batches_large_requests():
    objectives = [
        mapper.ObjectiveInput(id=f"o{i}", text=f"Students will do {i}") for i in range(11)
    ]
    cands = {o.id: [mapper.CandidateSkill(f"skill-{o.id}", "t")] for o in objectives}
    calls: list[dict] = []

    def answer(kwargs):
        ids = [
            p["objective_id"]
            for p in json.loads(
                kwargs["user_prompt"].split("<objectives_json>\n", 1)[1].split("\n</")[0]
            )
        ]
        return _answer(
            [
                {"objective_id": i, "proposals": [{"skill_id": f"skill-{i}", "confidence": 0.7}]}
                for i in ids
            ]
        )

    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=objectives,
        candidates=cands,
        generate=_fake(answer, calls=calls),
    )
    assert len(calls) == 2  # 8 + 3
    assert all(
        m["proposals"][0]["skill_id"] == f"skill-{m['objective_id']}" for m in result.mappings
    )


@pytest.mark.asyncio
async def test_unusable_or_refused_answer_leaves_objectives_unparsed_not_guessed():
    result = await mapper.map_objectives(
        tenant_id=TENANT, objectives=[OBJ_A], candidates=CANDS, generate=_fake("I think 4.NBT.B.5")
    )
    assert result.mappings == [{"objective_id": "obj-a", "proposals": []}]
    assert result.unparsed_objective_ids == ["obj-a"]

    refused = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=[OBJ_A],
        candidates=CANDS,
        generate=_fake(_answer([]), refused=True),
    )
    assert refused.unparsed_objective_ids == ["obj-a"]


@pytest.mark.asyncio
async def test_a_non_aivo_served_model_is_refused():
    with pytest.raises(SelfHostedUnavailable) as err:
        await mapper.map_objectives(
            tenant_id=TENANT,
            objectives=[OBJ_A],
            candidates=CANDS,
            generate=_fake(_answer([]), model="claude-opus-5"),
        )
    assert err.value.envelope()["code"] == "self_hosted_unavailable"
    assert err.value.attempted == [{"model": "claude-opus-5", "outcome": "refused_hosted_entry"}]


@pytest.mark.asyncio
async def test_self_hosted_unavailable_propagates_with_task_type():
    async def down(**_kw):
        raise SelfHostedUnavailable(attempted=[{"model": "aivo-educore", "outcome": "x"}])

    with pytest.raises(SelfHostedUnavailable) as err:
        await mapper.map_objectives(
            tenant_id=TENANT, objectives=[OBJ_A], candidates=CANDS, generate=down
        )
    assert err.value.task_type == mapper.MAPPING_TASK_TYPE


# ── structured-output schema ──────────────────────────────────────────────


def test_mapping_schema_uses_only_bounded_keywords_and_caps_proposals():
    used = schema_keywords(mapper.MAPPING_RESPONSE_SCHEMA)
    assert used <= ALLOWED_SCHEMA_KEYWORDS, used - ALLOWED_SCHEMA_KEYWORDS
    item = mapper.MAPPING_RESPONSE_SCHEMA["properties"]["mappings"]["items"]
    proposals = item["properties"]["proposals"]
    assert proposals["maxItems"] == 3
    conf = proposals["items"]["properties"]["confidence"]
    assert (conf["minimum"], conf["maximum"]) == (0, 1)


def test_mapping_schema_enforces_shape():
    jsonschema = pytest.importorskip("jsonschema")
    good = {
        "mappings": [{"objective_id": "o", "proposals": [{"skill_id": "s", "confidence": 0.5}]}]
    }
    jsonschema.validate(good, mapper.MAPPING_RESPONSE_SCHEMA)
    four = [{"skill_id": f"s{i}", "confidence": 0.5} for i in range(4)]
    for bad in (
        {"mappings": [{"objective_id": "o", "proposals": four}]},
        {"mappings": [{"objective_id": "o", "proposals": [{"skill_id": "s", "confidence": 1.5}]}]},
        {"mappings": [{"objective_id": "o", "proposals": [{"skill_id": "s"}]}]},
        {"mappings": [{"objective_id": "o", "proposals": [], "explanation": "x"}]},
        {"answers": []},
    ):
        with pytest.raises(jsonschema.ValidationError):
            jsonschema.validate(bad, mapper.MAPPING_RESPONSE_SCHEMA)


# ── route ─────────────────────────────────────────────────────────────────


def _client() -> TestClient:
    app = FastAPI()
    app.include_router(term_route_mod.router)
    return TestClient(app)


HEADERS = {"X-Internal-Auth": term_route_mod._INTERNAL_TOKEN}
BODY = {
    "tenant_id": TENANT,
    "objectives": [
        {
            "id": "obj-a",
            "text": OBJ_A.text,
            "standard_codes": ["4.NBT.B.5"],
            "subject": "math",
            "grade": 4,
        }
    ],
    "candidates": {
        "obj-a": [
            {"skill_id": "ccss-math.4.NBT.B.5", "title": "Multiply", "standard_code": "4.NBT.B.5"},
            {"skill_id": "ccss-math.4.NBT.B.4", "title": "Add", "grade": "4"},
        ]
    },
}


def test_route_requires_internal_auth():
    res = _client().post("/api/ai/curriculum/map-objectives", json=BODY)
    assert res.status_code == 401


def test_route_returns_validated_proposals(monkeypatch):
    content = _answer(
        [
            {
                "objective_id": "obj-a",
                "proposals": [
                    {"skill_id": "ccss-math.4.NBT.B.5", "confidence": 0.93},
                    {"skill_id": "not-a-candidate", "confidence": 0.99},
                ],
            }
        ]
    )
    calls: list[dict] = []
    monkeypatch.setattr(mapper, "_default_completion", lambda: _fake(content, calls=calls))
    res = _client().post("/api/ai/curriculum/map-objectives", json=BODY, headers=HEADERS)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "ok"
    assert body["mappings"] == [
        {
            "objective_id": "obj-a",
            "proposals": [{"skill_id": "ccss-math.4.NBT.B.5", "confidence": 0.93}],
        }
    ]
    assert body["model"] == "aivo-educore"
    assert calls[0]["tenant_id"] == TENANT


def test_route_rejects_duplicate_ids_and_oversized_candidate_lists():
    dup = {**BODY, "objectives": BODY["objectives"] * 2}
    assert (
        _client().post("/api/ai/curriculum/map-objectives", json=dup, headers=HEADERS).status_code
        == 422
    )
    big = {
        **BODY,
        "candidates": {
            "obj-a": [{"skill_id": f"s{i}"} for i in range(mapper.MAX_CANDIDATES_PER_OBJECTIVE + 1)]
        },
    }
    assert (
        _client().post("/api/ai/curriculum/map-objectives", json=big, headers=HEADERS).status_code
        == 422
    )
    no_tenant = {k: v for k, v in BODY.items() if k != "tenant_id"}
    assert (
        _client()
        .post("/api/ai/curriculum/map-objectives", json=no_tenant, headers=HEADERS)
        .status_code
        == 422
    )


def test_route_budget_exceeded_is_429(monkeypatch):
    async def over(**_kw):
        raise BudgetExceeded(TENANT, 1000, 1000)

    monkeypatch.setattr(mapper, "_default_completion", lambda: over)
    res = _client().post("/api/ai/curriculum/map-objectives", json=BODY, headers=HEADERS)
    assert res.status_code == 429, res.text


def test_route_pool_down_is_typed_503_with_zero_hosted_calls(monkeypatch):
    """Real gateway path: hosted keys configured, plane down → typed 503."""
    for k in ("ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY"):
        monkeypatch.setenv(k, "not-a-real-key")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore,aivo-tutor,aivo-reasoner")
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_TENANTS",
        "AIVO_SELF_HOSTED_ROLLOUT_PERCENT",
    ):
        monkeypatch.delenv(var, raising=False)
    self_hosted_route._reset_counters_for_tests()

    class _Ledger:
        async def check(self, _tenant_id):
            return None

    monkeypatch.setattr(llm_gateway, "get_ledger", _Ledger)

    hosted: list[str] = []

    def boom(name):
        async def f(*_a, **_k):
            hosted.append(name)
            raise AssertionError(name)

        return f

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", boom("litellm.acompletion"))
    for attr in ("_generate_completion_legacy", "generate_completion", "generate_chat_completion"):
        monkeypatch.setattr(llm_gateway, attr, boom(attr))

    attempted: list[str] = []

    async def plane_down(model_id, payload, tenant_id=None):
        attempted.append(model_id)
        assert payload.get("responseSchema") == mapper.MAPPING_RESPONSE_SCHEMA
        return None

    monkeypatch.setattr(llm_gateway, "try_self_hosted", plane_down)
    monkeypatch.setattr(routing_orchestrator, "try_self_hosted", plane_down)

    res = _client().post("/api/ai/curriculum/map-objectives", json=BODY, headers=HEADERS)
    assert res.status_code == 503, res.text
    body = res.json()
    assert body["status"] == "self_hosted_unavailable"
    assert body["error"]["code"] == "self_hosted_unavailable"
    assert body["error"]["retryable"] is True
    assert body["error"]["details"]["taskType"] == mapper.MAPPING_TASK_TYPE
    assert hosted == []
    assert attempted == ["aivo-educore"]
    self_hosted_route._reset_counters_for_tests()
