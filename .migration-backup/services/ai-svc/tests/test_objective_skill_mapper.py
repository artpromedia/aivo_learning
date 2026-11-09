"""BX06 contract D — objective → graph skill mapping proposals.

Pins the mapper (``services/objective_skill_mapper.py``) and the route
(``POST /api/ai/curriculum/map-objectives``):

  * a proposed skill outside that objective's candidate list is dropped
    (including a real candidate of a DIFFERENT objective in the same call);
  * at most 3 proposals per objective, highest confidence first;
  * confidence clamped into [0, 1]; non-numeric / NaN / bool dropped;
  * the call is AIVO-only (chain ``["aivo-educore"]``) with the structured
    output schema; a non-AIVO served model is refused;
  * requests are packed by a byte budget (shared candidate pool sent once
    per call, oversize candidate lists split and merged), never over the
    plane's default input / output bounds (the real plane admission runs in
    tests/test_term_syllabus_plane_admission.py);
  * a structurally wrong answer leaves that batch unparsed, never guessed;
  * ``SelfHostedUnavailable`` → typed 503
    ``{"status": "self_hosted_unavailable", "error": <envelope>}`` with zero
    hosted calls (real gateway, plane seam down).
"""

from __future__ import annotations

import asyncio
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
from ai_svc.services import (
    llm_gateway,
    objective_skill_mapper as mapper,
    self_hosted_route,
    term_syllabus_parser as tsp,
)
from ai_svc.services.budget_caps import BudgetExceeded
from ai_svc.services.plane_limits import PLANE_MAX_SCHEMA_DEPTH

from .test_term_syllabus_self_hosted import (
    ALLOWED_SCHEMA_KEYWORDS,
    schema_depth,
    schema_keywords,
)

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

#: An id/ref nothing was offered under.
UNKNOWN = "__unknown__"


def _prompt_json(user_prompt: str, tag: str):
    return json.loads(user_prompt.split(f"<{tag}>\n", 1)[1].split(f"\n</{tag}>", 1)[0])


def _rows_for(batch: mapper.PromptBatch, rows_by_ids) -> str:
    """Answer ``batch`` with ``(objective id, skill id, confidence)`` rows,
    translated into the call's refs. An id the call does not know becomes a
    ref that does not exist (``o99`` / ``s999``)."""
    oref = {v: k for k, v in batch.objective_refs.items()}
    sref = {v: k for k, v in batch.skill_refs.items()}
    rows = []
    for oid, sid, conf in rows_by_ids:
        if oid != UNKNOWN and oid not in oref:
            continue  # this objective travels in another call
        rows.append(
            {
                "objective": oref.get(oid, "o99"),
                "skill": sref.get(sid, "s999"),
                "confidence": conf,
            }
        )
    return json.dumps({"mappings": rows})


def _answering(objectives, candidates, rows_by_ids):
    """A content function that answers whichever planned batch it is sent."""
    batches, _ = mapper.plan_batches(objectives, candidates)
    by_prompt = {b.user_prompt: b for b in batches}

    def content(kwargs):
        return _rows_for(by_prompt[kwargs["user_prompt"]], rows_by_ids)

    return content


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


EMPTY = json.dumps({"mappings": []})


# ── validation against candidates ─────────────────────────────────────────


@pytest.mark.asyncio
async def test_drops_skill_ids_not_in_that_objectives_candidates():
    rows = [
        ("obj-a", "ccss-math.4.NBT.B.5", 0.9),
        ("obj-a", "invented.skill.999", 0.99),
        # A REAL candidate in this call's table — but of the other objective.
        ("obj-a", "ccss-math.4.NF.B.3", 0.95),
        (UNKNOWN, "ccss-math.4.NBT.B.5", 1.0),
    ]
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=[OBJ_A, OBJ_B],
        candidates=CANDS,
        generate=_fake(_answering([OBJ_A, OBJ_B], CANDS, rows)),
    )
    by_id = {m["objective_id"]: m["proposals"] for m in result.mappings}
    assert by_id["obj-a"] == [{"skill_id": "ccss-math.4.NBT.B.5", "confidence": 0.9}]
    assert by_id["obj-b"] == []
    assert [m["objective_id"] for m in result.mappings] == ["obj-a", "obj-b"]
    assert result.model == "aivo-educore"
    assert result.unparsed_objective_ids == []


@pytest.mark.asyncio
async def test_caps_at_three_highest_confidence_first_and_clamps():
    rows = [
        ("obj-a", "ccss-math.4.NBT.A.1", 0.2),
        ("obj-a", "ccss-math.4.NBT.B.5", 1.7),
        ("obj-a", "ccss-math.4.OA.A.1", 0.6),
        ("obj-a", "ccss-math.3.OA.C.7", 0.4),
        ("obj-a", "ccss-math.4.NBT.B.4", -0.3),
    ]
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=[OBJ_A],
        candidates=CANDS,
        generate=_fake(_answering([OBJ_A], CANDS, rows)),
    )
    props = result.mappings[0]["proposals"]
    assert props == [
        {"skill_id": "ccss-math.4.NBT.B.5", "confidence": 1.0},
        {"skill_id": "ccss-math.4.OA.A.1", "confidence": 0.6},
        {"skill_id": "ccss-math.3.OA.C.7", "confidence": 0.4},
    ]
    assert all(0.0 <= p["confidence"] <= 1.0 for p in props)


def test_parse_drops_non_numeric_confidence_and_keeps_best_duplicate():
    content = (
        '{"mappings": ['
        '{"objective": "o1", "skill": "s1", "confidence": "high"},'
        '{"objective": "o1", "skill": "s2", "confidence": true},'
        '{"objective": "o1", "skill": "s3", "confidence": NaN},'
        '{"objective": "o1", "skill": "s4"},'
        '{"objective": "o1", "skill": "s5", "confidence": 0.3},'
        '{"objective": "o1", "skill": "s5", "confidence": 0.8},'
        '{"objective": "o1", "skill": "s6", "confidence": -2},'
        '{"objective": "o1", "skill": "s7", "confidence": 0.9},'
        '"not a row"'
        "]}"
    )
    out = mapper.parse_model_output(
        content, allowed={"o1": ["s1", "s2", "s3", "s4", "s5", "s6"], "o2": []}
    )
    # s7 is not one of o1's candidates; o2 had nothing.
    assert out == {"o1": {"s5": 0.8, "s6": 0.0}, "o2": {}}


def test_the_previous_nested_answer_shape_yields_nothing():
    """A model answering the old nested shape is not half-read."""
    content = json.dumps(
        {"mappings": [{"objective_id": "o1", "proposals": [{"skill_id": "s1", "confidence": 1}]}]}
    )
    assert mapper.parse_model_output(content, allowed={"o1": ["s1"]}) == {"o1": {}}


@pytest.mark.parametrize(
    "content",
    ["not json", "[]", '{"mapping": []}', '{"mappings": {"o1": []}}', ""],
)
def test_parse_refuses_a_structurally_wrong_answer(content):
    with pytest.raises(mapper.MappingOutputInvalid):
        mapper.parse_model_output(content, allowed={"o1": ["s1"]})


def test_parse_tolerates_code_fences():
    content = '```json\n{"mappings": [{"objective": "o1", "skill": "s1", "confidence": 0.5}]}\n```'
    assert mapper.parse_model_output(content, allowed={"o1": ["s1"]}) == {"o1": {"s1": 0.5}}


# ── the model call itself ─────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_call_is_aivo_only_with_schema_and_candidates_per_objective():
    calls: list[dict] = []
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=[OBJ_A, OBJ_B],
        candidates=CANDS,
        generate=_fake(EMPTY, calls=calls),
    )
    assert len(calls) == 1
    kw = calls[0]
    assert kw["model_chain"] == ["aivo-educore"]
    assert kw["response_format"] is mapper.MAPPING_RESPONSE_SCHEMA
    assert kw["tenant_id"] == TENANT
    assert kw["prompt_version"] == mapper.MAPPING_PROMPT_VERSION
    assert kw["system_prompt"] == mapper.SYSTEM_PROMPT
    assert kw["max_tokens"] <= tsp.PLANE_MAX_OUTPUT_TOKENS
    skills = _prompt_json(kw["user_prompt"], "skills_json")
    objectives = _prompt_json(kw["user_prompt"], "objectives_json")
    titles = {row[0]: row[3] for row in skills}
    assert len(skills) == 6  # one shared table, each skill once
    by_text = {o["text"]: o for o in objectives}
    # Each objective sees ONLY its own candidates.
    b_refs = by_text[OBJ_B.text]["candidates"]
    assert [titles[r] for r in b_refs] == ["Add/subtract fractions"]
    a_refs = by_text[OBJ_A.text]["candidates"]
    assert len(a_refs) == 5 and not set(a_refs) & set(b_refs)
    assert by_text[OBJ_A.text]["standards"] == ["4.NBT.B.5"]
    # The objective ids themselves never reach the model (refs only).
    assert "obj-a" not in kw["user_prompt"]
    assert all(m["proposals"] == [] for m in result.mappings)


@pytest.mark.asyncio
async def test_objectives_without_candidates_never_reach_the_model():
    calls: list[dict] = []
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=[OBJ_A],
        candidates={},
        generate=_fake(EMPTY, calls=calls),
    )
    assert calls == []
    assert result.mappings == [{"objective_id": "obj-a", "proposals": []}]
    assert result.model is None


def _pool(n: int = 50, prefix: str = "ccss-math.4") -> list[mapper.CandidateSkill]:
    return [
        mapper.CandidateSkill(
            f"{prefix}.NBT.B.{i}",
            f"Use place value understanding to multiply multi-digit numbers, step {i}",
            f"4.NBT.B.{i}",
            "4",
        )
        for i in range(n)
    ]


@pytest.mark.asyncio
async def test_a_shared_candidate_pool_is_sent_once_per_call_and_packed_by_bytes():
    """family-svc offers every objective of a version the same 50-skill
    subject + grade pool, 40 objectives per request."""
    pool = _pool()
    objectives = [
        mapper.ObjectiveInput(
            id=f"7d0c5e0a-0000-4000-8000-{i:012d}",
            text=f"Students will multiply a four-digit number by a one-digit number ({i})",
            standard_codes=("4.NBT.B.5",),
            subject="math",
            grade="4",
        )
        for i in range(40)
    ]
    cands = {o.id: pool for o in objectives}
    rows = [(o.id, pool[i % 50].skill_id, 0.8) for i, o in enumerate(objectives)]
    calls: list[dict] = []
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=objectives,
        candidates=cands,
        generate=_fake(_answering(objectives, cands, rows), calls=calls),
    )
    assert 1 < len(calls) <= 5  # not one call per objective
    for kw in calls:
        assert mapper.rendered_prompt_bytes(kw["user_prompt"]) <= tsp.PLANE_PROMPT_BUDGET_BYTES
        assert kw["max_tokens"] <= tsp.PLANE_MAX_OUTPUT_TOKENS
        skills = _prompt_json(kw["user_prompt"], "skills_json")
        assert len(skills) == 50
        objs = _prompt_json(kw["user_prompt"], "objectives_json")
        assert len(objs) <= mapper.MAX_OBJECTIVES_PER_CALL
        assert all(o["candidates"] == "all" for o in objs)
    assert [m["objective_id"] for m in result.mappings] == [o.id for o in objectives]
    assert all(
        m["proposals"] == [{"skill_id": pool[i % 50].skill_id, "confidence": 0.8}]
        for i, m in enumerate(result.mappings)
    )
    assert result.unparsed_objective_ids == []


def _wide_pool(oid: str) -> list[mapper.CandidateSkill]:
    # Long non-Latin titles: 50 of them cannot share one call.
    return [
        mapper.CandidateSkill(f"{oid}.skill.{i}", "数学" * 60, f"MATH.{i}", "4") for i in range(50)
    ]


@pytest.mark.asyncio
async def test_an_oversize_candidate_list_is_split_across_calls_and_merged():
    pool = _wide_pool("o")
    cands = {"obj-a": pool}
    batches, oversize = mapper.plan_batches([OBJ_A], cands)
    assert oversize == []
    assert len(batches) > 1, "50 long titles must not fit one call"
    assert sorted(sid for b in batches for sid in b.skill_refs.values()) == sorted(
        c.skill_id for c in pool
    )
    assert all(b.prompt_bytes <= tsp.PLANE_PROMPT_BUDGET_BYTES for b in batches)
    # One strong pick in the first part, two in the last: the merge keeps the
    # global top 3.
    rows = [
        ("obj-a", pool[0].skill_id, 0.5),
        ("obj-a", pool[1].skill_id, 0.4),
        ("obj-a", pool[-1].skill_id, 0.9),
        ("obj-a", pool[-2].skill_id, 0.7),
    ]
    calls: list[dict] = []
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=[OBJ_A],
        candidates=cands,
        generate=_fake(_answering([OBJ_A], cands, rows), calls=calls),
    )
    assert len(calls) == len(batches)
    assert result.mappings[0]["proposals"] == [
        {"skill_id": pool[-1].skill_id, "confidence": 0.9},
        {"skill_id": pool[-2].skill_id, "confidence": 0.7},
        {"skill_id": pool[0].skill_id, "confidence": 0.5},
    ]


@pytest.mark.asyncio
async def test_a_split_objective_with_one_unusable_part_stays_unmapped():
    pool = _wide_pool("o")
    cands = {"obj-a": pool}
    batches, _ = mapper.plan_batches([OBJ_A], cands)
    first = batches[0].user_prompt

    def content(kwargs):
        if kwargs["user_prompt"] == first:
            return "no json here"
        return _rows_for(
            next(b for b in batches if b.user_prompt == kwargs["user_prompt"]),
            [("obj-a", pool[-1].skill_id, 0.9)],
        )

    result = await mapper.map_objectives(
        tenant_id=TENANT, objectives=[OBJ_A], candidates=cands, generate=_fake(content)
    )
    assert result.mappings == [{"objective_id": "obj-a", "proposals": []}]
    assert result.unparsed_objective_ids == ["obj-a"]


def test_a_single_worst_case_pair_always_fits():
    """Every field at the route's maximum, in 4-byte characters: one
    objective with one candidate still fits one call."""
    wide = "\U0001f9ee"  # 4 UTF-8 bytes
    obj = mapper.ObjectiveInput(
        id="x" * 128,
        text=wide * 2000,
        standard_codes=tuple(wide * 64 for _ in range(24)),
        subject=wide * 64,
        grade=wide * 16,
    )
    cand = mapper.CandidateSkill(wide * 200, wide * 300, wide * 64, wide * 16)
    batches, oversize = mapper.plan_batches([obj], {obj.id: [cand]})
    assert oversize == []
    assert len(batches) == 1
    assert batches[0].prompt_bytes <= tsp.PLANE_PROMPT_BUDGET_BYTES


@pytest.mark.asyncio
async def test_calls_run_with_bounded_concurrency():
    objectives = [mapper.ObjectiveInput(id=f"o{i}", text=f"Students will {i}") for i in range(12)]
    cands = {o.id: _wide_pool(o.id)[:20] for o in objectives}
    in_flight = 0
    peak = 0

    async def slow(**_kw):
        nonlocal in_flight, peak
        in_flight += 1
        peak = max(peak, in_flight)
        await asyncio.sleep(0.01)
        in_flight -= 1
        return {"content": EMPTY, "model": "aivo-educore"}

    await mapper.map_objectives(
        tenant_id=TENANT, objectives=objectives, candidates=cands, generate=slow
    )
    assert peak == mapper.MAPPING_CALL_CONCURRENCY


@pytest.mark.asyncio
async def test_identical_calls_are_sent_once_and_answered_per_objective():
    """Objectives with the same text and candidates in different batches make
    byte-identical prompts: one request, each objective still answered."""
    pool = [mapper.CandidateSkill("ccss-math.4.NF.A.2", "Compare two fractions")]
    objectives = [
        mapper.ObjectiveInput(id=f"dup-{i}", text="Students will compare fractions")
        for i in range(2 * mapper.MAX_OBJECTIVES_PER_CALL)
    ]
    cands = {o.id: pool for o in objectives}
    batches, _ = mapper.plan_batches(objectives, cands)
    assert len(batches) > 1 and len({b.user_prompt for b in batches}) < len(batches)
    rows = [(o.id, pool[0].skill_id, 0.6) for o in objectives]
    calls: list[dict] = []
    result = await mapper.map_objectives(
        tenant_id=TENANT,
        objectives=objectives,
        candidates=cands,
        generate=_fake(_answering(objectives, cands, rows), calls=calls),
    )
    assert len(calls) == len({b.user_prompt for b in batches})
    assert all(
        m["proposals"] == [{"skill_id": pool[0].skill_id, "confidence": 0.6}]
        for m in result.mappings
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
        generate=_fake(EMPTY, refused=True),
    )
    assert refused.unparsed_objective_ids == ["obj-a"]


@pytest.mark.asyncio
async def test_a_non_aivo_served_model_is_refused():
    with pytest.raises(SelfHostedUnavailable) as err:
        await mapper.map_objectives(
            tenant_id=TENANT,
            objectives=[OBJ_A],
            candidates=CANDS,
            generate=_fake(EMPTY, model="claude-opus-5"),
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


@pytest.mark.asyncio
async def test_one_unavailable_call_fails_the_whole_request():
    """No partial mapping when the plane drops out mid-request."""
    pool = _wide_pool("o")
    batches, _ = mapper.plan_batches([OBJ_A], {"obj-a": pool})
    assert len(batches) > 1
    last = batches[-1].user_prompt

    async def flaky(**kw):
        if kw["user_prompt"] == last:
            raise SelfHostedUnavailable(attempted=[{"model": "aivo-educore", "outcome": "x"}])
        return {"content": EMPTY, "model": "aivo-educore"}

    with pytest.raises(SelfHostedUnavailable):
        await mapper.map_objectives(
            tenant_id=TENANT, objectives=[OBJ_A], candidates={"obj-a": pool}, generate=flaky
        )


# ── structured-output schema ──────────────────────────────────────────────


def test_mapping_schema_is_flat_bounded_and_caps_rows():
    schema = mapper.MAPPING_RESPONSE_SCHEMA
    used = schema_keywords(schema)
    assert used <= ALLOWED_SCHEMA_KEYWORDS, used - ALLOWED_SCHEMA_KEYWORDS
    # model-serving-svc refuses a schema nested deeper than 8 (admission and
    # the structured guardrail); the real check runs in
    # test_term_syllabus_plane_admission.py.
    assert schema_depth(schema) <= PLANE_MAX_SCHEMA_DEPTH
    rows = schema["properties"]["mappings"]
    assert rows["maxItems"] == 3 * mapper.MAX_OBJECTIVES_PER_CALL
    conf = rows["items"]["properties"]["confidence"]
    assert (conf["minimum"], conf["maximum"]) == (0, 1)
    assert mapper.output_token_budget(mapper.MAX_OBJECTIVES_PER_CALL) <= tsp.PLANE_MAX_OUTPUT_TOKENS


def test_mapping_schema_enforces_shape():
    jsonschema = pytest.importorskip("jsonschema")
    good = {"mappings": [{"objective": "o1", "skill": "s12", "confidence": 0.5}]}
    jsonschema.validate(good, mapper.MAPPING_RESPONSE_SCHEMA)
    jsonschema.validate({"mappings": []}, mapper.MAPPING_RESPONSE_SCHEMA)
    too_many = [{"objective": "o1", "skill": "s1", "confidence": 0.5}] * (
        3 * mapper.MAX_OBJECTIVES_PER_CALL + 1
    )
    for bad in (
        {"mappings": too_many},
        {"mappings": [{"objective": "o1", "skill": "s1", "confidence": 1.5}]},
        {"mappings": [{"objective": "o1", "skill": "s1"}]},
        {"mappings": [{"objective": "o1", "skill": "ccss-math.4.NBT.B.5", "confidence": 0.5}]},
        {"mappings": [{"objective": "obj-a", "skill": "s1", "confidence": 0.5}]},
        {"mappings": [{"objective": "o1", "skill": "s1", "confidence": 0.5, "why": "x"}]},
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


def _route_answer(kwargs, rows):
    skills = _prompt_json(kwargs["user_prompt"], "skills_json")
    by_title = {row[3]: row[0] for row in skills}
    return json.dumps(
        {
            "mappings": [
                {"objective": "o1", "skill": by_title.get(title, "s999"), "confidence": c}
                for title, c in rows
            ]
        }
    )


def test_route_requires_internal_auth():
    res = _client().post("/api/ai/curriculum/map-objectives", json=BODY)
    assert res.status_code == 401


def test_route_returns_validated_proposals(monkeypatch):
    calls: list[dict] = []
    monkeypatch.setattr(
        mapper,
        "_default_completion",
        lambda: _fake(
            lambda kw: _route_answer(kw, [("Multiply", 0.93), ("not-a-candidate", 0.99)]),
            calls=calls,
        ),
    )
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
    assert body["unparsed_objective_ids"] == []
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
