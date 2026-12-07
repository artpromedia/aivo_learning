"""F12-4 — grounded / general / unavailable status persistence at the two
grounding entry points.

Pinned here:
  * BaselineResponse / DiscoveryChapterResponse carry
    ``curriculum_grounding_status`` (default "unavailable") and each route
    propagates the client's status — a general assessment can never claim
    curriculum alignment;
  * the status is recorded onto the routing receipt via
    ``attach_grounding_status`` (closed enum + content-free counts);
  * generate-discovery-chapter now builds a RoutingContext
    (``routing_signals.for_discovery_chapter``) so the validation pipeline
    runs there when routing is active — it used to pass no routing at all;
  * empty grounding still generates (product decision) — but labeled.

Run with:  pytest services/ai-svc/tests/test_curriculum_grounding_status.py -v
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi import HTTPException

from ai_svc.routes import generate as generate_mod
from ai_svc.routing import signals as routing_signals
from ai_svc.routing.orchestrator import RoutingContext

EMPTY_UNAVAILABLE = {
    "district": None,
    "gradeBand": None,
    "subjects": {},
    "status": "unavailable",
}

GROUNDED = {
    "district": {"id": "d1", "name": "D1", "state": "MN"},
    "gradeBand": "3",
    "subjects": {
        "math": [{"id": "m.base", "label": "Base", "summary": "", "prerequisites": []}]
    },
    "status": "grounded",
    "resolution": {"status": "resolved", "authority": None, "graphVersion": "g1"},
    "curriculumVersion": "g1",
}

GENERAL = {
    "district": {"id": "d1", "name": "D1", "state": "MN"},
    "gradeBand": "3",
    "subjects": {},
    "status": "general",
    "resolution": None,
    "curriculumVersion": None,
}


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


DISCOVERY_CONTENT = json.dumps(
    {
        "activities": {
            "easy": [
                {
                    "id": "act-1",
                    "title": "Count the stars",
                    "narration": "Let's count!",
                    "interaction": "choice",
                    "choices": [
                        {"id": "c1", "label": "3", "isCorrect": True},
                        {"id": "c2", "label": "5", "isCorrect": False},
                    ],
                },
                {
                    "id": "act-2",
                    "title": "Count the moons",
                    "narration": "Again!",
                    "interaction": "choice",
                    "choices": [
                        {"id": "c1", "label": "2", "isCorrect": True},
                        {"id": "c2", "label": "4", "isCorrect": False},
                    ],
                },
            ],
            "medium": [],
            "hard": [],
        }
    }
)


def _wire(
    monkeypatch: pytest.MonkeyPatch, *, grounding: dict, content: str
) -> tuple[list[tuple], dict[str, Any]]:
    """Fake the grounding client, the LLM call and the receipt attach;
    returns (attach calls, kwargs captured from generate_completion).
    Both routes enter the owned-first gateway; fallback eligibility (baseline
    is high-impact and stays owned-only) is decided there and tested in
    test_anthropic_fallback.py. The direct self-hosted entry is wired to fail."""
    attached: list[tuple] = []
    llm_kwargs: dict[str, Any] = {}

    async def fake_grounding(**_kwargs: Any) -> dict:
        return dict(grounding)

    async def fake_completion(**kwargs: Any) -> dict:
        llm_kwargs.update(kwargs)
        return {
            "content": content,
            "model": "fake-model",
            "prompt_tokens": 10,
            "completion_tokens": 20,
            "receipt_id": "receipt-123",
        }

    def fake_attach(
        receipt_id: Any, status: str, *, district_known: bool = False, subject_count: int = 0
    ) -> bool:
        attached.append((receipt_id, status, district_known, subject_count))
        return True

    async def direct_self_hosted(**_kwargs: Any) -> dict:
        raise AssertionError("baseline/discovery must go through the owned-first gateway")

    monkeypatch.setattr(generate_mod, "load_curriculum_grounding", fake_grounding)
    monkeypatch.setattr(generate_mod, "generate_completion", fake_completion)
    monkeypatch.setattr(generate_mod, "generate_completion_self_hosted", direct_self_hosted)
    monkeypatch.setattr(generate_mod, "attach_grounding_status", fake_attach)
    return attached, llm_kwargs


@pytest.mark.asyncio
@pytest.mark.parametrize("level", ["NON_VERBAL", "PRE_SYMBOLIC"])
async def test_baseline_resolved_grade_plan_preserves_normal_stems(monkeypatch, level):
    payload = json.loads(_baseline_content())
    stem = ("Read both models and compare the evidence for the two explanations. " * 4).strip()
    for question in payload["questions"]:
        question["questionText"] = stem
        question["options"] += [{"value": label, "label": label} for label in "cd"]
    _, llm_kwargs = _wire(
        monkeypatch, grounding=EMPTY_UNAVAILABLE, content=json.dumps(payload)
    )
    result = await generate_mod.generate_baseline(
        generate_mod.BaselineRequest(
            parent_assessment={"communicationMode": "AAC", "functioningLevel": level},
            functioning_level=level,
            access_plan=generate_mod.BaselineAccessPlan(readingLoad="grade", choiceLoad=4),
        )
    )
    assert "Use grade-appropriate question stems" in llm_kwargs["system_prompt"]
    assert len(result.questions) == 14
    assert all(question["questionText"] == stem for question in result.questions)
    assert all(len(question["options"]) == 4 for question in result.questions)


@pytest.mark.asyncio
async def test_baseline_does_not_return_out_of_plan_questions_when_all_are_rejected(monkeypatch):
    payload = json.loads(_baseline_content())
    for question in payload["questions"]:
        question["questionText"] = "Compare the two explanations and identify the strongest evidence."
    _, llm_kwargs = _wire(
        monkeypatch, grounding=EMPTY_UNAVAILABLE, content=json.dumps(payload)
    )
    with pytest.raises(HTTPException) as rejected:
        await generate_mod.generate_baseline(
            generate_mod.BaselineRequest(
                parent_assessment={},
                access_plan=generate_mod.BaselineAccessPlan(readingLoad="symbols", choiceLoad=2),
            )
        )
    assert rejected.value.status_code == 502
    assert "exactly 2 answer options" in llm_kwargs["system_prompt"]
    assert "60 characters" in llm_kwargs["system_prompt"]


class TestBaselineStatus:
    @pytest.mark.asyncio
    async def test_grounded_status_is_surfaced_and_recorded(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        attached, llm_kwargs = _wire(
            monkeypatch, grounding=GROUNDED, content=_baseline_content()
        )
        res = await generate_mod.generate_baseline(
            generate_mod.BaselineRequest(
                parent_assessment={"learnerId": "lrn-1", "gradeLevel": "3"},
                zip_code="55101",
            )
        )
        assert res.curriculum_grounding_status == "grounded"
        assert attached == [("receipt-123", "grounded", True, 1)]
        # High-impact classification keeps the baseline off the hosted fallback.
        assert llm_kwargs["routing"].signals.task_type == "assessment_generation"

    @pytest.mark.asyncio
    async def test_unavailable_grounding_still_generates_but_is_labeled(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        attached, _ = _wire(
            monkeypatch, grounding=EMPTY_UNAVAILABLE, content=_baseline_content()
        )
        res = await generate_mod.generate_baseline(
            generate_mod.BaselineRequest(
                parent_assessment={"learnerId": "lrn-1", "gradeLevel": "3"},
                zip_code="99999",
            )
        )
        # Generation proceeded (product decision) — but never claims alignment.
        assert len(res.questions) == 14
        assert res.curriculum_grounding_status == "unavailable"
        assert attached == [("receipt-123", "unavailable", False, 0)]

    @pytest.mark.asyncio
    async def test_general_is_never_upgraded_to_grounded(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        attached, _ = _wire(monkeypatch, grounding=GENERAL, content=_baseline_content())
        res = await generate_mod.generate_baseline(
            generate_mod.BaselineRequest(
                parent_assessment={"learnerId": "lrn-1", "gradeLevel": "3"},
                zip_code="55101",
            )
        )
        assert res.curriculum_grounding_status == "general"
        assert attached == [("receipt-123", "general", True, 0)]

    @pytest.mark.asyncio
    async def test_a_status_the_client_never_minted_fails_closed(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        forged = {**GROUNDED, "status": "certified-aligned"}
        attached, _ = _wire(monkeypatch, grounding=forged, content=_baseline_content())
        res = await generate_mod.generate_baseline(
            generate_mod.BaselineRequest(
                parent_assessment={"learnerId": "lrn-1", "gradeLevel": "3"},
                zip_code="55101",
            )
        )
        assert res.curriculum_grounding_status == "unavailable"
        assert attached[0][1] == "unavailable"

    @pytest.mark.asyncio
    async def test_pre_symbolic_short_circuit_defaults_unavailable(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        async def never(**_kwargs: Any) -> dict:
            raise AssertionError("PRE_SYMBOLIC path must not consult the curriculum")

        monkeypatch.setattr(generate_mod, "load_curriculum_grounding", never)
        res = await generate_mod.generate_baseline(
            generate_mod.BaselineRequest(
                parent_assessment={"learnerId": "lrn-1"},
                functioning_level="PRE_SYMBOLIC",
            )
        )
        assert res.model == "pre-symbolic-observation"
        assert res.curriculum_grounding_status == "unavailable"


class TestDiscoveryStatusAndRouting:
    def _request(self) -> generate_mod.DiscoveryChapterRequest:
        return generate_mod.DiscoveryChapterRequest(
            parent_assessment={"learnerId": "lrn-1", "gradeLevel": "3"},
            chapter={"id": "ch-1", "domain": "math", "title": "Numbers"},
            zip_code="55101",
        )

    def _stub_prompt(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from ai_svc.services import baseline_generator

        monkeypatch.setattr(
            baseline_generator,
            "build_discovery_adventure_prompt",
            lambda *_a, **_k: ("system", "user"),
        )

    @pytest.mark.asyncio
    async def test_status_is_surfaced_and_recorded(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        self._stub_prompt(monkeypatch)
        attached, _ = _wire(monkeypatch, grounding=GENERAL, content=DISCOVERY_CONTENT)
        res = await generate_mod.generate_discovery_chapter(self._request())
        assert res.chapter_id == "ch-1"
        assert res.curriculum_grounding_status == "general"
        assert attached == [("receipt-123", "general", True, 0)]

    @pytest.mark.asyncio
    async def test_discovery_now_carries_a_routing_context(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """The entry point used to pass no ``routing`` at all, so validation
        never ran (F12-4). Now it routes as practice_generation with the
        grounding's refs."""
        self._stub_prompt(monkeypatch)
        _, llm_kwargs = _wire(monkeypatch, grounding=GROUNDED, content=DISCOVERY_CONTENT)
        await generate_mod.generate_discovery_chapter(self._request())
        routing = llm_kwargs["routing"]
        assert isinstance(routing, RoutingContext)
        assert routing.signals.task_type == "practice_generation"
        assert routing.curriculum_refs == frozenset({"m.base"})
        assert routing.use_family_contract is False
        # The route owns the payload contract: the validator is real.
        parsed, errors = routing.response_validator(DISCOVERY_CONTENT)
        assert errors == [] and parsed["activities"]["easy"]


class TestForDiscoveryChapterSignals:
    def test_shape_mirrors_for_baseline_but_stays_practice(self) -> None:
        ctx = routing_signals.for_discovery_chapter(
            functioning_level="STANDARD",
            grade_level="3",
            tenant_id="t1",
            learner_id="lrn-1",
            curriculum_grounding=GROUNDED,
            response_validator=generate_mod._discovery_validator,
        )
        assert ctx.signals.task_type == "practice_generation"
        assert ctx.signals.formal_assessment is False
        assert ctx.signals.grade_band == "3-5"
        assert ctx.curriculum_refs == frozenset({"m.base"})
        assert ctx.learner_ref == "lrn-1"
        assert ctx.use_family_contract is False


class TestDiscoveryValidator:
    def test_valid_payload_parses(self) -> None:
        parsed, errors = generate_mod._discovery_validator(
            "```json\n" + DISCOVERY_CONTENT + "\n```"
        )
        assert errors == []
        assert len(parsed["activities"]["easy"]) == 2

    def test_rejections_are_specific(self) -> None:
        assert generate_mod._discovery_validator("not json")[1] == [
            "payload: response was not valid JSON"
        ]
        assert generate_mod._discovery_validator("[1, 2]")[1] == [
            "payload: response was not a JSON object"
        ]
        assert generate_mod._discovery_validator(json.dumps({"activities": "x"}))[1] == [
            "payload: activities missing"
        ]
        thin = json.dumps(
            {
                "activities": {
                    "easy": [
                        {
                            "id": "a1",
                            "title": "T",
                            "narration": "N",
                            "interaction": "choice",
                            "choices": [
                                {"id": "c1", "isCorrect": True},
                                {"id": "c2", "isCorrect": False},
                            ],
                        }
                    ],
                    "medium": [],
                    "hard": [],
                }
            }
        )
        parsed, errors = generate_mod._discovery_validator(thin)
        assert parsed is None and errors == ["payload: only 1 valid activities"]

    def test_filter_drops_malformed_and_keyless_activities(self) -> None:
        activities = {
            "easy": [
                {"id": "a1", "title": "T", "narration": "N", "interaction": "i"},  # no choices
                "not a dict",
                {
                    "id": "a2",
                    "title": "T",
                    "narration": "N",
                    "interaction": "i",
                    "choices": [{"id": "c1", "isCorrect": False}, {"id": "c2"}],  # none correct
                },
                {
                    "id": "a3",
                    "title": "T",
                    "narration": "N",
                    "interaction": "i",
                    "choices": [{"id": "c1", "isCorrect": True}, {"id": "c2"}],
                },
            ],
            "medium": "garbage",
            "hard": [],
        }
        out, total = generate_mod._filter_discovery_activities(activities)
        assert total == 1
        assert [a["id"] for a in out["easy"]] == ["a3"]
        assert out["medium"] == []
