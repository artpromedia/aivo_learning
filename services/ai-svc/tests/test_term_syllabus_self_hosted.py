"""BX06 — the term-syllabus parser runs on AIVO's own model only.

Pins, at the real gateway (``generate_completion_self_hosted``) with only
the plane seam (``try_self_hosted``) and the hosted entry points stubbed:

  * hosted vendor keys configured in the environment AND the self-hosted
    pool down → the heuristic parser answers (``parse_mode="heuristic"``,
    ``llm_skipped_reason="self_hosted_unavailable"``) with ZERO hosted calls.
    Every hosted entry point raises and counts; every plane attempt is an
    ``aivo-*`` id; no MODEL_PRIORITY (hosted) id is ever reachable. This test
    fails if any hosted model id is reachable from this path.
  * self-hosted up → ``parse_mode="model"`` served by ``aivo-educore``, the
    plane payload carries the structured-output schema;
  * the schema only uses the bounded keyword subset model-serving-svc's
    structured guardrail accepts, and a well-formed answer validates;
  * the route surfaces ``parse_mode`` / ``parse_model`` /
    ``llm_skipped_reason``.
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
from ai_svc.services import llm_gateway, self_hosted_route, term_syllabus_parser as tsp
from ai_svc.services.plane_limits import PLANE_MAX_SCHEMA_DEPTH

TENANT = "tenant-bx06-parse"

HOSTED_ENV = {
    "ANTHROPIC_API_KEY": "sk-ant-test-not-real",
    "OPENAI_API_KEY": "sk-test-not-real",
    "GEMINI_API_KEY": "gm-test-not-real",
    "GOOGLE_API_KEY": "g-test-not-real",
    "GROQ_API_KEY": "gq-test-not-real",
}

#: Mirror of model-serving-svc guardrails/structured.py ALLOWED_SCHEMA_KEYWORDS
#: (Python services share no library; a twin literal pinned here).
ALLOWED_SCHEMA_KEYWORDS = frozenset(
    {
        "type",
        "properties",
        "required",
        "additionalProperties",
        "items",
        "enum",
        "const",
        "minItems",
        "maxItems",
        "minLength",
        "maxLength",
        "minimum",
        "maximum",
        "pattern",
        "description",
        "title",
        "$schema",
    }
)

TERM_DOC = "\n".join(
    f"Week {i}: Topic {i}\n- Students will do thing {i}\nStandards: 4.NBT.B.{i}"
    for i in range(1, 6)
)


def schema_keywords(schema: dict) -> set[str]:
    """Every keyword used anywhere in a JSON schema (property NAMES excluded)."""
    found: set[str] = set()
    for key, value in schema.items():
        found.add(key)
        if key == "properties" and isinstance(value, dict):
            for sub in value.values():
                found |= schema_keywords(sub)
        elif key in ("items", "additionalProperties") and isinstance(value, dict):
            found |= schema_keywords(value)
    return found


def schema_depth(node) -> int:
    """Nesting depth exactly as model-serving-svc counts it
    (guardrails/structured.py ``_depth``; admission measures the same)."""
    if isinstance(node, dict):
        return 1 + max((schema_depth(v) for v in node.values()), default=0)
    if isinstance(node, list):
        return 1 + max((schema_depth(v) for v in node), default=0)
    return 0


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
    # Hosted models ARE configured — the policy must hold anyway.
    for k, v in HOSTED_ENV.items():
        monkeypatch.setenv(k, v)
    # A hosted id smuggled into the lesson ladder env must not matter either:
    # the parser names its own AIVO-only chain.
    monkeypatch.setenv("AIVO_LESSON_GENERATION_MODEL_CHAIN", "aivo-educore,claude-opus-5")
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


@pytest.fixture
def hosted_calls(monkeypatch):
    """Stub EVERY hosted entry point to count and raise. The count is the
    gateway-boundary assertion: it must stay zero."""
    calls: list[str] = []

    def _boom(name):
        async def _async(*_a, **_k):
            calls.append(name)
            raise AssertionError(f"hosted entry point reached: {name}")

        return _async

    for attr in ("acompletion", "atext_completion", "aimage_generation", "aembedding"):
        if hasattr(llm_gateway.litellm, attr):
            monkeypatch.setattr(llm_gateway.litellm, attr, _boom(f"litellm.{attr}"))

    def _sync_boom(*_a, **_k):
        calls.append("litellm.completion")
        raise AssertionError("hosted entry point reached: litellm.completion")

    if hasattr(llm_gateway.litellm, "completion"):
        monkeypatch.setattr(llm_gateway.litellm, "completion", _sync_boom)
    for attr in (
        "_generate_completion_legacy",
        "_generate_chat_completion_legacy",
        "generate_completion",
        "generate_chat_completion",
    ):
        monkeypatch.setattr(llm_gateway, attr, _boom(f"llm_gateway.{attr}"))
    return calls


def _stub_plane(monkeypatch, result_by_model):
    """Plane seam: ``result_by_model[model]`` or None (honestly down)."""
    captured: list[tuple[str, dict]] = []

    async def fake_try(model_id, payload, tenant_id=None):
        captured.append((model_id, payload))
        return result_by_model.get(model_id)

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)
    monkeypatch.setattr(routing_orchestrator, "try_self_hosted", fake_try)
    return captured


def _assert_only_aivo(captured):
    hosted_ids = {m for m in llm_gateway.MODEL_PRIORITY if not m.startswith("aivo-")}
    attempted = [m for m, _ in captured]
    assert all(m.startswith("aivo-") for m in attempted), attempted
    assert not (set(attempted) & hosted_ids), attempted


def _plane_answer(units: list[dict]) -> dict:
    return {
        "output": {"text": json.dumps({"units": units})},
        "deploymentId": "dep_educore",
        "artifactDigest": "sha256:" + "c" * 64,
        "stage": "production",
    }


# ── pool down: heuristic, zero hosted calls ───────────────────────────────


@pytest.mark.asyncio
async def test_pool_down_with_hosted_keys_configured_parses_heuristically_with_zero_hosted_calls(
    monkeypatch, hosted_calls
):
    captured = _stub_plane(monkeypatch, {})  # every self-hosted model down
    scope = await tsp.parse_term_syllabus(TERM_DOC, subject="math", tenant_id=TENANT)

    assert hosted_calls == [], "a hosted model was reachable from the term parser"
    assert scope["parse_mode"] == "heuristic"
    assert scope["parser"] == "heuristic"
    assert scope["llm_skipped_reason"] == "self_hosted_unavailable"
    assert sum(len(t["units"]) for t in scope["terms"]) == 5
    # The plane was honestly tried, on AIVO ids only — and only the parser's
    # own chain, not the (hosted-polluted) lesson ladder env.
    assert captured, "the self-hosted path must actually be tried"
    _assert_only_aivo(captured)
    assert {m for m, _ in captured} == {"aivo-educore"}


@pytest.mark.asyncio
async def test_pool_unconfigured_is_also_heuristic_with_zero_hosted_calls(
    monkeypatch, hosted_calls
):
    monkeypatch.delenv("AIVO_MODEL_GATEWAY_URL", raising=False)
    captured = _stub_plane(monkeypatch, {})
    scope = await tsp.parse_term_syllabus(TERM_DOC, subject="math", tenant_id=TENANT)
    assert hosted_calls == []
    assert captured == []
    assert scope["parse_mode"] == "heuristic"
    assert scope["llm_skipped_reason"] == "self_hosted_unavailable"


def test_route_pool_down_reports_heuristic_and_reason(monkeypatch, hosted_calls):
    _stub_plane(monkeypatch, {})
    app = FastAPI()
    app.include_router(term_route_mod.router)
    res = TestClient(app).post(
        "/api/ai/curriculum/parse-term",
        json={"text": TERM_DOC, "subject": "math", "use_llm": True, "tenant_id": TENANT},
        headers={"X-Internal-Auth": term_route_mod._INTERNAL_TOKEN},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["parse_mode"] == "heuristic"
    assert body["parser"] == "heuristic"
    assert body["llm_skipped_reason"] == "self_hosted_unavailable"
    assert body["parse_model"] is None
    assert body["unit_count"] == 5
    assert hosted_calls == []


# ── pool up: model mode ───────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_pool_up_parses_with_aivo_educore_and_sends_the_schema(monkeypatch, hosted_calls):
    units = [
        {
            "title": "Multi-digit multiplication",
            "duration_weeks": 2,
            "topics": ["area model"],
            "learning_objectives": ["students will multiply a 4-digit by a 1-digit number"],
            "standards_addressed": ["4.NBT.B.5"],
            "key_vocabulary": ["product"],
        }
    ]
    captured = _stub_plane(monkeypatch, {"aivo-educore": _plane_answer(units)})
    scope = await tsp.parse_term_syllabus(TERM_DOC, subject="math", tenant_id=TENANT)

    assert hosted_calls == []
    assert scope["parse_mode"] == "model"
    assert scope["parser"] == "llm"
    assert scope["parse_model"] == "aivo-educore"
    assert "llm_skipped_reason" not in scope
    got = [u for t in scope["terms"] for u in t["units"]]
    assert got[0]["title"] == "Multi-digit multiplication"
    assert got[0]["duration_weeks"] == 2
    _assert_only_aivo(captured)
    _, payload = captured[0]
    assert payload["responseSchema"] == tsp.TERM_PARSE_RESPONSE_SCHEMA
    assert payload["trafficDataClass"] == "real_learner"


def test_route_pool_up_reports_model_mode(monkeypatch, hosted_calls):
    units = [{"title": "Fractions", "duration_weeks": 1}]
    _stub_plane(monkeypatch, {"aivo-educore": _plane_answer(units)})
    app = FastAPI()
    app.include_router(term_route_mod.router)
    res = TestClient(app).post(
        "/api/ai/curriculum/parse-term",
        json={"text": TERM_DOC, "subject": "math", "tenant_id": TENANT},
        headers={"X-Internal-Auth": term_route_mod._INTERNAL_TOKEN},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["parse_mode"] == "model"
    assert body["parse_model"] == "aivo-educore"
    assert body["llm_skipped_reason"] is None
    assert hosted_calls == []


@pytest.mark.asyncio
async def test_unusable_model_answer_falls_back_and_says_so(monkeypatch, hosted_calls):
    _stub_plane(
        monkeypatch,
        {"aivo-educore": {"output": {"text": "not json at all"}, "stage": "production"}},
    )
    scope = await tsp.parse_term_syllabus(TERM_DOC, subject="math", tenant_id=TENANT)
    assert hosted_calls == []
    assert scope["parse_mode"] == "heuristic"
    assert scope["llm_skipped_reason"] == "model_output_unusable"


# ── the injected boundary always gets the AIVO-only chain + schema ───────


@pytest.mark.asyncio
async def test_injected_completion_receives_aivo_chain_schema_and_tenant():
    seen: list[dict] = []

    async def fake(**kwargs):
        seen.append(kwargs)
        return {"content": '{"units": [{"title": "U", "duration_weeks": 1}]}', "model": "aivo-x"}

    scope = await tsp.parse_term_syllabus(
        TERM_DOC, subject="math", generate_completion=fake, tenant_id=TENANT
    )
    assert scope["parse_mode"] == "model"
    assert seen and all(k["model_chain"] == ["aivo-educore"] for k in seen)
    assert all(k["response_format"] is tsp.TERM_PARSE_RESPONSE_SCHEMA for k in seen)
    assert all(k["tenant_id"] == TENANT for k in seen)
    assert all(k["prompt_version"] == tsp.TERM_PARSE_PROMPT_VERSION for k in seen)
    assert tsp.TERM_PARSE_MODEL_CHAIN == ("aivo-educore",)
    # Inside the plane's default admission bounds (a larger ask is a 422 the
    # gateway would misread as "self-hosted unavailable").
    assert all(k["max_tokens"] <= tsp.PLANE_MAX_OUTPUT_TOKENS for k in seen)


@pytest.mark.asyncio
async def test_model_chunks_are_sized_in_bytes_within_the_plane_budget():
    """A non-Latin syllabus is 3 bytes per character: chunks are cut by the
    UTF-8 size the plane counts, no text is dropped, and a caller cannot
    raise the bound."""
    doc = "\n".join(
        f"Week {i}: 分数と小数 {i}\n- Students will 分数を比べる {i}\n" + "授業のメモ。" * 120
        for i in range(1, 13)
    )
    seen: list[str] = []

    async def fake(**kwargs):
        seen.append(kwargs["user_prompt"])
        return {"content": '{"units": [{"title": "U", "duration_weeks": 1}]}', "model": "aivo-x"}

    scope = await tsp.parse_term_syllabus(
        doc, generate_completion=fake, tenant_id=TENANT, max_chars_per_chunk=50_000
    )
    assert scope["parse_mode"] == "model"
    assert len(seen) > 1
    assert all(tsp.utf8_len(c) <= tsp.MODEL_CHUNK_MAX_BYTES for c in seen)
    assert "".join(seen) == tsp._normalize(doc)
    sys_bytes = tsp.utf8_len(tsp._LLM_SYSTEM_PROMPT)
    assert all(sys_bytes + 2 + tsp.utf8_len(c) <= tsp.PLANE_PROMPT_BUDGET_BYTES for c in seen)


@pytest.mark.asyncio
async def test_identical_chunks_are_parsed_once():
    """Repeated boilerplate cut into identical chunks is one request, not a
    burst the plane would refuse as a runaway loop."""
    doc = ("Assessment rubric: " + "x" * 3400 + "\n") * 8
    seen: list[str] = []

    async def fake(**kwargs):
        seen.append(kwargs["user_prompt"])
        return {
            "content": '{"units": [{"title": "Rubric", "duration_weeks": 1}]}',
            "model": "aivo-x",
        }

    scope = await tsp.parse_term_syllabus(doc, generate_completion=fake, tenant_id=TENANT)
    assert len(seen) == len(set(seen)) == 1
    assert sum(len(t["units"]) for t in scope["terms"]) == 8  # every chunk still answered


def test_byte_hard_split_never_drops_or_splits_a_character():
    line = "😀" * 5000  # one 20 KB line, 4 bytes per character, no breaks
    chunks = tsp.split_into_chunks(line, 1000, measure=tsp.utf8_len)
    assert "".join(chunks) == line
    assert all(0 < tsp.utf8_len(c) <= 1000 for c in chunks)


@pytest.mark.asyncio
async def test_no_tenant_never_calls_the_model():
    calls: list = []

    async def fake(**kwargs):
        calls.append(kwargs)
        return {"content": "{}"}

    scope = await tsp.parse_term_syllabus(TERM_DOC, generate_completion=fake)
    assert calls == []
    assert scope["parse_mode"] == "heuristic"
    assert scope["llm_skipped_reason"] == "tenant-budget-required"


# ── structured-output schema ──────────────────────────────────────────────


def test_term_parse_schema_uses_only_bounded_keywords():
    used = schema_keywords(tsp.TERM_PARSE_RESPONSE_SCHEMA)
    assert used <= ALLOWED_SCHEMA_KEYWORDS, used - ALLOWED_SCHEMA_KEYWORDS
    assert "$ref" not in json.dumps(tsp.TERM_PARSE_RESPONSE_SCHEMA)
    assert schema_depth(tsp.TERM_PARSE_RESPONSE_SCHEMA) <= PLANE_MAX_SCHEMA_DEPTH


def test_term_parse_schema_accepts_a_good_answer_and_rejects_a_bad_one():
    jsonschema = pytest.importorskip("jsonschema")
    good = {"units": [{"title": "Fractions", "duration_weeks": 2, "topics": ["halves"]}]}
    jsonschema.validate(good, tsp.TERM_PARSE_RESPONSE_SCHEMA)
    for bad in (
        {"units": [{"title": "", "duration_weeks": 1}]},
        {"units": [{"title": "x", "duration_weeks": 0}]},
        {"units": [{"title": "x", "duration_weeks": 1, "grade_answer": "42"}]},
        {"lessons": []},
    ):
        with pytest.raises(jsonschema.ValidationError):
            jsonschema.validate(bad, tsp.TERM_PARSE_RESPONSE_SCHEMA)


@pytest.mark.asyncio
async def test_the_hosted_detector_bites_when_a_hosted_entry_is_wired(monkeypatch, hosted_calls):
    """Control: if the parser's default boundary were the hosted-capable
    ``generate_completion``, the counter above would catch it — so the zero
    counts in the tests above are meaningful, not vacuous."""
    _stub_plane(monkeypatch, {})
    monkeypatch.setattr(
        tsp, "_default_self_hosted_completion", lambda: llm_gateway.generate_completion
    )
    scope = await tsp.parse_term_syllabus(TERM_DOC, subject="math", tenant_id=TENANT)
    assert hosted_calls, "detector must record a hosted entry-point call"
    assert scope["parse_mode"] == "heuristic"
