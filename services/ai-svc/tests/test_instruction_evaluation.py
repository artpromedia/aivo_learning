"""Synthetic gateway proofs: evaluates machinery, not a real model or qualified serving."""

import hashlib
import json

import pytest

from ai_svc.services import instruction_evaluation as evaluator
from ai_svc.services.prompt_builder import build_content_generation_prompt


def context():
    return {
        "instructionKey": "sha256:fixture",
        "target": {"objective": "Find unit rates", "skillId": "rates", "standardCode": "6.RP.A.2"},
        "instructionLanguage": "es",
        "targetLanguage": "fr",
        "access": {"responseModes": ["aac"], "readingDemand": "2"},
        "objectives": [
            {"role": "bridge", "skillId": "divide"},
            {"role": "target", "skillId": "rates"},
        ],
        "bundle": {
            "chunks": [
                {
                    "sourceId": "published:1",
                    "text": "Actual extracted source text",
                    "contentHash": "sha256:real-fixture",
                }
            ]
        },
        "execution": {"model": "sha256:model-fixture", "evaluator": "sha256:evaluator-fixture"},
    }


@pytest.mark.asyncio
async def test_independent_review_binds_original_content_and_context(monkeypatch):
    seen = []

    async def completion(**kwargs):
        seen.append(kwargs)
        return {
            "content": json.dumps(
                {
                    "verdicts": dict.fromkeys(evaluator.CHECKS, "pass"),
                    "rationale": dict.fromkeys(evaluator.CHECKS, "synthetic fixture only"),
                }
            ),
            "artifact_digest": "sha256:evaluator-fixture",
            "receipt_id": "synthetic-review",
        }

    monkeypatch.setattr(evaluator, "generate_completion", completion)
    generated = {
        "content": '{"skillCode":"rates","objective":"Find unit rates"}',
        "artifact_digest": "sha256:model-fixture",
        "receipt_id": "synthetic-generation",
    }
    c = context()
    proof = await evaluator.evaluate_instruction(c, generated, "fixture-tenant")
    assert all(proof["verdicts"][k] == "pass" for k in evaluator.CHECKS)
    assert proof["generationReceiptId"] == "synthetic-generation"
    assert proof["evaluationReceiptId"] == "synthetic-review"
    assert (
        proof["artifactHash"]
        == "sha256:"
        + hashlib.sha256(
            json.dumps(
                json.loads(generated["content"]), sort_keys=True, separators=(",", ":")
            ).encode()
        ).hexdigest()
    )
    sent = json.loads(seen[0]["user_prompt"])
    assert sent["contract"] == c
    assert "Objective declarations alone are not factual evidence" in seen[0]["system_prompt"]
    assert await evaluator.evaluate_instruction(
        c, {**generated, "artifact_digest": "different"}, "t"
    ) == {
        "version": evaluator.VERSION,
        "state": "unresolved",
        "reason": "immutable_model_pin_unavailable_or_mismatched",
    }


@pytest.mark.asyncio
async def test_unrun_failed_unpinned_and_invalid_reviews_never_pass(monkeypatch):
    c = context()
    generated = {
        "content": "{}",
        "artifact_digest": "sha256:model-fixture",
        "receipt_id": "synthetic-generation",
    }
    for response in ["{}", '{"verdicts":{"subject":"fail"}}', "not json"]:

        async def completion(content=response, **_kwargs):
            return {
                "content": content,
                "artifact_digest": "sha256:evaluator-fixture",
                "receipt_id": "synthetic-review",
            }

        monkeypatch.setattr(evaluator, "generate_completion", completion)
        proof = await evaluator.evaluate_instruction(c, generated, "t")
        assert not all(proof.get("verdicts", {}).get(k) == "pass" for k in evaluator.CHECKS)

    async def wrong_pin(**_kwargs):
        return {"content": '{"verdicts":{}}', "artifact_digest": "wrong"}

    monkeypatch.setattr(evaluator, "generate_completion", wrong_pin)
    assert (await evaluator.evaluate_instruction(c, generated, "t"))["state"] == "unresolved"


def test_prompt_forwards_sources_objectives_language_pair_and_access_without_relabeling():
    _, prompt = build_content_generation_prompt(
        subject="Math",
        topic="Rates",
        grade_target="6",
        delivery_level="2",
        functioning_level="STANDARD",
        content_type="LESSON_SHELL",
        brain_context={},
        curriculum_context=context(),
    )
    for text in [
        "Find unit rates",
        "Actual extracted source text",
        '"instructionLanguage": "es"',
        '"targetLanguage": "fr"',
        '"responseModes": ["aac"]',
        '"role": "bridge"',
        "instructionKey",
        "sourceChunks",
    ]:
        assert text in prompt
