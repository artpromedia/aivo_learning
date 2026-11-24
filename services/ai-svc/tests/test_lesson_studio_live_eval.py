"""LESSON_STUDIO_V1 — LIVE-MODEL check (opt-in, skipped by default).

The stub suite (tests/test_lesson_studio_v1.py) proves what this service does
with a model's reply. It cannot show how a REAL configured model answers the
canonical aivo.lesson.v1 prompt. This file is that check, run deliberately in
an authorized evaluation environment and never in ordinary CI:

    AIVO_LIVE_MODEL_EVAL=1 pytest tests/test_lesson_studio_live_eval.py -v -s

It posts the kit's seven public example requests to POST /api/ai/generate with
NO model stub, so the environment's real serving chain answers. The requests
are the kit's authored fixtures (no learner data) and are declared
``traffic_data_class: "synthetic"``. For each request it makes the first
attempt and, when the outcome is repairable, the ONE repair a caller is
allowed, with the issue codes the first answer carried. It checks:

  1. NOTHING UNACCEPTED IS RETURNED — a 200 is an accepted lesson that passes
     the kit's validator and the request's grants again, here; every other
     answer is a typed outcome with no content.
  2. ONE CALL PER REQUEST — ``model_calls`` is never above 1.
  3. SOMETHING WAS SERVED — at least one request is accepted within its two
     attempts. A run in which no deployment may serve (for example under the
     signed serving ceiling, or at the plane's default admission limits, which
     do not admit this prompt) FAILS here and prints why; it is not a pass.

With ``-s`` it prints one content-free receipt per attempt: outcome, issue
codes, model id and version, digests. Record the deployment and artifact
digest from the routing receipts of the run alongside that output; a model id
alone does not identify a snapshot.

Status in a checkout without a serving plane: NOT RUN (skipped).
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
from ai_svc.services import lesson_studio as studio, lesson_studio_protocol as protocol

LIVE = os.getenv("AIVO_LIVE_MODEL_EVAL", "").strip() == "1"

live_only = pytest.mark.skipif(
    not LIVE,
    reason=(
        "live model check is opt-in: set AIVO_LIVE_MODEL_EVAL=1 in an authorized evaluation "
        "environment with real model-serving credentials (no live model is reachable in CI)"
    ),
)

HEADERS = {"X-Internal-Auth": os.getenv("INTERNAL_AI_TOKEN", "dev-tutor-svc-internal")}
TENANT = os.getenv("AIVO_LIVE_EVAL_TENANT_ID", "synthetic-eval-tenant")
EXAMPLES = Path(__file__).resolve().parents[3] / "packages" / "lesson-studio" / "kit" / "examples"
STEMS = sorted(p.name[: -len(".request.json")] for p in EXAMPLES.glob("*.request.json"))


def _envelope(stem: str) -> dict:
    return json.loads((EXAMPLES / f"{stem}.request.json").read_text(encoding="utf-8"))


def _body(envelope: dict) -> dict:
    grade = envelope["context"]["targetGrade"]
    return {
        "subject": envelope["context"]["subject"],
        "topic": "aivo.lesson.v1 live evaluation",
        "grade_target": grade,
        "delivery_level": grade,
        "content_type": studio.CONTENT_TYPE,
        "traffic_data_class": "synthetic",
        "brain_context": {"tenant_id": TENANT},
        "studio_request": envelope,
    }


def test_the_live_requests_are_valid_public_envelopes():
    """Runs without the opt-in: the requests this file would send are the
    kit's seven examples and each is a valid, sendable envelope."""
    assert len(STEMS) == 7
    for stem in STEMS:
        request, problems = studio.validate_studio_request(_envelope(stem))
        assert problems == [] and request is not None, stem
        body = _body(_envelope(stem))
        assert (
            body["traffic_data_class"] == "synthetic" and "learner_id" not in body["brain_context"]
        )


def _attempt(client: TestClient, envelope: dict) -> tuple[dict, str | None]:
    """One request. Returns the studio block and, for a 200, the content."""
    res = client.post("/api/ai/generate", json=_body(envelope))
    payload = res.json()
    if res.status_code == 200:
        return payload["serving"]["studio"], payload["content"]
    assert res.status_code in (429, 502, 503), (res.status_code, res.text[:300])
    assert "content" not in payload, "a non-200 answer never carries content"
    detail = payload["detail"]
    block = detail["error"].get("studio") if isinstance(detail, dict) else None
    assert block is not None or res.status_code == 429, (
        "every model outcome is typed",
        res.text[:300],
    )
    return block or {"outcome": "unavailable", "issues": [], "model_calls": 0}, None


@live_only
def test_live_models_answer_the_canonical_prompt_with_typed_outcomes():
    app = FastAPI()
    app.include_router(generate_mod.router)
    client = TestClient(app, headers=HEADERS)
    accepted = 0
    receipts = []
    for stem in STEMS:
        envelope = _envelope(stem)
        for attempt in (1, 2):
            block, content = _attempt(client, envelope)
            assert block.get("model_calls", 0) <= 1
            receipts.append(
                {
                    "request": stem,
                    "attempt": attempt,
                    "outcome": block["outcome"],
                    "issues": block.get("issues"),
                    "model": block.get("model"),
                    "model_version": block.get("model_version"),
                    "provider_request_id": block.get("provider_request_id"),
                    "system_sha256": (block.get("prompt") or {}).get("system_sha256"),
                    "content_sha256": block.get("content_sha256"),
                }
            )
            if content is not None:
                # Validated again here, independently of the route.
                assert block["outcome"] == studio.OUTCOME_ACCEPTED
                lesson = protocol.parse_lesson(content)
                assert studio.check_context(lesson, envelope["context"]) == []
                assert block["prompt"]["system_sha256"] == protocol.SYSTEM_MESSAGE_SHA256
                accepted += 1
                break
            if block["outcome"] not in studio.REPAIRABLE_OUTCOMES or not block.get("issues"):
                break
            # The caller's one repair, with the codes the first answer gave.
            envelope = {**_envelope(stem), "repair": {"issues": block["issues"]}}
    for receipt in receipts:
        print(json.dumps(receipt))
    print(json.dumps({"requests": len(STEMS), "accepted_within_two_attempts": accepted}))
    assert accepted >= 1, (
        "no request was served: check the serving ceiling, the plane's admission limits for "
        "this prompt, and the receipts above"
    )
