"""ADR 0024 — the bounded escalation / fallback flow against a fake plane."""

from __future__ import annotations

import asyncio
import json
import logging

import pytest

from ai_svc.routing import policy
from ai_svc.routing.orchestrator import (
    MAX_TOTAL_ATTEMPTS,
    RoutingContext,
    build_payload,
    run_routed,
)
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.routing.templates import family_for_task

DEFAULTS = {
    "default_model": "aivo-tutor",
    "advanced_model": "aivo-reasoner",
    "threshold": 0.7,
    "share_target": 0.8,
    "experiment_id": "exp-1",
    "repeated_failure_threshold": 2,
}
DIGEST = "sha256:" + "a" * 64


def decision(**signals):
    d = policy.decide(RoutingSignals(**signals), **DEFAULTS)
    return d.model_copy(update={"mode": "active", "rollout_stage": "ga"})


def plane_result(model, text, *, reasoning_tokens=0, stage="production"):
    return {
        "modelId": model,
        "deploymentId": f"dep-{model}-1",
        "modelVersion": "1.0.0",
        "artifactDigest": DIGEST,
        "stage": stage,
        "latencyMs": 5,
        "output": {
            "text": text,
            "finishReason": "stop",
            "reasoningRedacted": reasoning_tokens > 0,
            "usage": {
                "inputTokens": 10,
                "outputTokens": 20,
                "totalTokens": 30,
                "reasoningTokens": reasoning_tokens,
            },
        },
    }


class FakePlane:
    """Scripted answers per model; records every call (model, payload)."""

    def __init__(self, script):
        self.script = {k: list(v) for k, v in script.items()}
        self.calls = []

    async def __call__(self, model, payload, tenant_id=None):
        self.calls.append((model, payload))
        queue = self.script.get(model) or [None]
        answer = queue.pop(0) if len(queue) > 1 else queue[0]
        if callable(answer):
            return await answer()
        return answer


TUTOR_OK = json.dumps(
    {
        "reply": "Great question! What do you notice first?",
        "next_step": None,
        "check_for_understanding": None,
    }
)
HINT_OK = json.dumps({"hint": "Think about groups of ten.", "hint_level": 1, "question_back": None})


async def run(ctx, d, plane, **over):
    kwargs = {
        "ctx": ctx,
        "decision": d,
        "system_prompt": "You are Nova.",
        "turns": [{"role": "user", "content": "What is 6 times 7?"}],
        "temperature": 0.2,
        "tenant_id": "tenant-1",
        "requested_model": None,
        "invoke": plane,
    }
    kwargs.update(over)
    return await run_routed(**kwargs)


def test_served_by_the_default_pool_with_full_attribution(caplog):
    plane = FakePlane({"aivo-tutor": [plane_result("aivo-tutor", TUTOR_OK)]})
    d = decision(task_type="tutor_conversation", tutor_key="nova", subject="math", grade_band="3-5")
    with caplog.at_level(logging.INFO):
        out = asyncio.run(
            run(
                RoutingContext(
                    signals=RoutingSignals(task_type="tutor_conversation", tutor_key="nova")
                ),
                d,
                plane,
            )
        )
    assert out.status == "served" and out.model == "aivo-tutor" and out.pool == "default-tutoring"
    assert out.parsed.reply.startswith("Great question")
    assert (
        out.attribution["modelId"] == "aivo-tutor" and out.attribution["artifactDigest"] == DIGEST
    )
    assert out.attribution["promptTemplate"] == "tutor_conversation"
    assert out.attribution["promptVersion"].startswith("dual-model/tutor-conversation/")
    assert out.serving_stage == "production" and out.receipt_id
    assert [a.outcome for a in out.attempts] == ["served"]
    # the payload carried the pool's contract, budget and thinking mode
    _model, payload = plane.calls[0]
    assert payload["maxNewTokens"] == 1024 and payload["runtimeOptions"] == {
        "thinking": "non_thinking"
    }
    assert payload["responseSchema"] == family_for_task("tutor_conversation").response_schema()
    assert "Response contract" in payload["messages"][0]["content"]
    # receipts + logs: routing / attribution / validation / escalation, never content
    records = [json.loads(r.message) for r in caplog.records if r.message.startswith("{")]
    receipt = next(r for r in records if r.get("event") == "routing_receipt")
    assert receipt["served_pool"] == "default-tutoring"
    assert (
        receipt["routing"]["selectedModel"] == "aivo-tutor"
        and receipt["routing"]["experimentId"] == "exp-1"
    )
    assert receipt["validation"]["verdict"] == "pass"
    assert receipt["escalation"]["finalOutcome"] == "served"
    assert "Great question" not in json.dumps(records)


def test_malformed_contract_gets_one_retry_with_feedback():
    plane = FakePlane(
        {
            "aivo-tutor": [
                plane_result("aivo-tutor", "not json at all"),
                plane_result("aivo-tutor", TUTOR_OK),
            ]
        }
    )
    d = decision(task_type="tutor_conversation")
    out = asyncio.run(
        run(RoutingContext(signals=RoutingSignals(task_type="tutor_conversation")), d, plane)
    )
    assert out.status == "served" and out.retry_count == 1
    assert [a.outcome for a in out.attempts] == ["malformed_output", "served"]
    assert "retry_malformed_output" in out.escalation_codes
    retry_messages = plane.calls[1][1]["messages"]
    assert (
        "did not satisfy the tutor_conversation response contract" in retry_messages[-1]["content"]
    )


def test_validation_failure_escalates_once_to_the_advanced_pool_in_thinking_mode():
    leaking = json.dumps({"hint": "The answer is 42.", "hint_level": 3, "question_back": None})
    plane = FakePlane(
        {
            "aivo-tutor": [plane_result("aivo-tutor", leaking)],
            "aivo-reasoner": [plane_result("aivo-reasoner", HINT_OK, reasoning_tokens=80)],
        }
    )
    d = decision(task_type="hint")
    ctx = RoutingContext(signals=RoutingSignals(task_type="hint"), expected_answer="42")
    out = asyncio.run(run(ctx, d, plane))
    assert (
        out.status == "served" and out.model == "aivo-reasoner" and out.pool == "advanced-reasoning"
    )
    assert [a.outcome for a in out.attempts] == ["validation_failed", "served"]
    assert out.attempts[0].stage == "answer_leakage"
    assert "escalated:answer_leakage" in out.escalation_codes
    assert [m for m, _ in plane.calls] == ["aivo-tutor", "aivo-reasoner"]
    # a hint is not a thinking task on the default pool, but the escalation
    # runs the advanced pool in its default mode for the task (non_thinking for hint)
    assert plane.calls[1][1]["runtimeOptions"] == {"thinking": "non_thinking"}
    assert out.usage["reasoning_tokens"] == 80


def test_unavailable_default_pool_escalates_and_thinking_tasks_think():
    plane = FakePlane(
        {
            "aivo-tutor": [None],
            "aivo-reasoner": [
                plane_result(
                    "aivo-reasoner",
                    json.dumps(
                        {
                            "proposed_next_skills": [{"skill_id": "s1", "rationale": "next"}],
                            "evidence": ["e"],
                            "requires_human_review": True,
                        }
                    ),
                )
            ],
        }
    )
    d = decision(task_type="multi_step_reasoning")  # default pool; thinking task on escalation
    assert d.pool == "default-tutoring"
    out = asyncio.run(
        run(RoutingContext(signals=RoutingSignals(task_type="multi_step_reasoning")), d, plane)
    )
    assert out.status == "served" and out.model == "aivo-reasoner"
    assert "escalated:unavailable" in out.escalation_codes
    assert plane.calls[1][1]["runtimeOptions"] == {"thinking": "thinking"}


def test_ordinary_task_falls_back_when_both_pools_fail():
    plane = FakePlane({"aivo-tutor": [None], "aivo-reasoner": [None]})
    d = decision(task_type="tutor_conversation")
    out = asyncio.run(
        run(RoutingContext(signals=RoutingSignals(task_type="tutor_conversation")), d, plane)
    )
    assert out.status == "fallback" and out.model is None
    assert "fallback_hosted" in out.escalation_codes and out.receipt_id
    assert out.route_entries() == [
        {"model": "aivo-tutor", "outcome": "dual_model_unavailable"},
        {"model": "aivo-reasoner", "outcome": "dual_model_unavailable"},
    ]


def test_high_impact_task_is_never_downgraded_without_a_durable_review(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    plane = FakePlane(
        {
            "aivo-reasoner": [
                plane_result("aivo-reasoner", "garbage"),
                plane_result("aivo-reasoner", "still garbage"),
            ]
        }
    )
    d = decision(task_type="assessment_generation")
    assert not d.escalation_eligible and not d.fallback_eligible
    out = asyncio.run(
        run(RoutingContext(signals=RoutingSignals(task_type="assessment_generation")), d, plane)
    )
    # no database → the review cannot be recorded → still NOT served
    assert out.status == "unavailable" and out.review_id is None
    assert "review_unrecordable" in out.escalation_codes
    assert [a.outcome for a in out.attempts] == ["malformed_output", "validation_failed"]
    assert len(plane.calls) == 2  # one bounded retry, no lesser model


def test_attempt_cap_and_deadline_bound_the_flow():
    async def slow():
        await asyncio.sleep(0.05)
        return plane_result("aivo-tutor", "junk")

    plane = FakePlane(
        {"aivo-tutor": [slow], "aivo-reasoner": [plane_result("aivo-reasoner", "junk")]}
    )
    d = decision(task_type="tutor_conversation").model_copy(update={"latency_budget_ms": 30})
    out = asyncio.run(
        run(RoutingContext(signals=RoutingSignals(task_type="tutor_conversation")), d, plane)
    )
    assert "deadline_exceeded" in out.escalation_codes
    assert len(plane.calls) <= MAX_TOTAL_ATTEMPTS
    assert out.status == "fallback"


def test_private_reasoning_never_reaches_the_outcome(caplog):
    text = "<think>secret chain</think>" + TUTOR_OK
    plane = FakePlane({"aivo-tutor": [plane_result("aivo-tutor", text, reasoning_tokens=12)]})
    d = decision(task_type="tutor_conversation")
    with caplog.at_level(logging.INFO):
        out = asyncio.run(
            run(RoutingContext(signals=RoutingSignals(task_type="tutor_conversation")), d, plane)
        )
    assert (
        out.status == "served"
        and "secret chain" not in out.content
        and "<think>" not in out.content
    )
    assert "secret chain" not in caplog.text
    assert out.usage["reasoning_tokens"] == 12


def test_caller_owned_contract_skips_the_family_block():
    family = family_for_task("assessment_generation")
    payload = build_payload(
        family=family,
        system_prompt="S",
        turns=[{"role": "user", "content": "U"}],
        images=[],
        token_budget=100,
        temperature=0.1,
        thinking_mode="thinking",
        response_schema={"type": "object"},
        feedback=None,
        use_family_contract=False,
    )
    assert payload["messages"][0]["content"] == "S" and payload["responseSchema"] == {
        "type": "object"
    }
    with_family = build_payload(
        family=family,
        system_prompt="S",
        turns=[],
        images=["data:image/png;base64,AAAA"],
        token_budget=100,
        temperature=0.1,
        thinking_mode="non_thinking",
        response_schema=None,
        feedback="fix it",
    )
    assert "Response contract" in with_family["messages"][0]["content"]
    assert with_family["images"] == ["data:image/png;base64,AAAA"]
    assert with_family["messages"][-1] == {"role": "user", "content": "fix it"}


@pytest.mark.skipif(
    not __import__("os").environ.get("DATABASE_URL"),
    reason="DATABASE_URL required (review queue rows)",
)
def test_high_impact_failure_is_queued_for_a_human_and_stays_tenant_scoped():
    from ai_svc.routing import review_queue

    plane = FakePlane({"aivo-reasoner": [plane_result("aivo-reasoner", "garbage")]})
    d = decision(task_type="assessment_generation")
    ctx = RoutingContext(
        signals=RoutingSignals(task_type="assessment_generation"), learner_ref="lrn-1"
    )
    out = asyncio.run(run(ctx, d, plane, tenant_id="tenant-A"))
    assert out.status == "review_queued" and out.review_id
    pending = {r["review_id"] for r in review_queue.list_reviews("tenant-A")}
    assert out.review_id in pending
    assert out.review_id not in {r["review_id"] for r in review_queue.list_reviews("tenant-B")}
    # another tenant can never resolve it; the owner can, exactly once
    assert (
        review_queue.resolve_review(
            tenant_id="tenant-B", review_id=out.review_id, decision="approved", resolved_by="r"
        )
        is False
    )
    assert (
        review_queue.resolve_review(
            tenant_id="tenant-A",
            review_id=out.review_id,
            decision="rejected",
            resolved_by="reviewer-1",
            resolution="not usable",
        )
        is True
    )
    assert (
        review_queue.resolve_review(
            tenant_id="tenant-A", review_id=out.review_id, decision="approved", resolved_by="r"
        )
        is False
    )
