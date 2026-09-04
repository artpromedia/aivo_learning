"""CC-07 — ``llm_gateway.generate_completion`` is a fail-closed adapter over
the governed client, not a provider gateway.

History: this file pinned the litellm model-chain construction (Sprint 8:
"do not double-try the preferred model"). That chain no longer exists in
brain-svc — hosted provider selection is a CENTRAL decision inside ai-svc —
so those assertions have no subject any more. What is pinned instead:

  * no provider SDK, model chain, or provider env is reachable from this
    module (static + runtime);
  * a call with NO active ``GenerationScope`` refuses BEFORE any request;
  * a scope established by the route (``generation_scope``) is picked up by
    the historical positional/keyword signature the engine modules use, and
    it is per-task (never leaks across requests);
  * ``preferred_model`` may name an AIVO family only (vendor id → refused,
    no request); ``temperature`` is not forwarded; ``max_tokens`` is clamped;
  * the historical result keys survive, plus the central receipt; ``model``
    is the AIVO family / opaque ``hosted`` label — never a vendor id;
  * CC-12's curriculum engine (unchanged) now flows through this adapter:
    with a scope it generates through the fake ai-svc; without one it gets
    the refusal it already handles as an ``error`` result.
"""

from __future__ import annotations

import ast
import asyncio
import inspect
from pathlib import Path

import pytest

import brain_svc.services.llm_gateway as gateway
from brain_svc.services import curriculum_engine
from brain_svc.services.ai_svc_client import (
    MAX_TOKENS_CEILING,
    PURPOSES,
    GenerationRefused,
    current_generation_scope,
    generation_scope,
)
from brain_svc.services.llm_gateway import generate_completion
from tests._governed_fakes import SERVED_TEXT, VENDOR_MODEL_ID, make_learner_scope

GATEWAY_SOURCE = Path(gateway.__file__)


def _imports_of(path: Path) -> set[str]:
    tree = ast.parse(path.read_text())
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.update(alias.name.split(".")[0] for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            names.add(node.module.split(".")[0])
    return names


def test_no_provider_sdk_model_chain_or_provider_env_remains():
    imports = _imports_of(GATEWAY_SOURCE)
    assert imports.isdisjoint({"litellm", "anthropic", "openai", "google"})
    assert "httpx" not in imports  # the adapter never opens its own transport
    source = GATEWAY_SOURCE.read_text()
    for banned in (
        "MODEL_PRIORITY",
        "acompletion",
        "ANTHROPIC_API_KEY",
        "OPENAI_API_KEY",
        "GEMINI_API_KEY",
        "os.environ",
        "os.getenv",
    ):
        assert banned not in source, banned
    for gone in ("MODEL_PRIORITY", "build_model_chain", "_upstream_timeout_seconds"):
        assert not hasattr(gateway, gone), gone


def test_signature_keeps_the_historical_positional_contract():
    params = list(inspect.signature(generate_completion).parameters)
    assert params[:5] == [
        "system_prompt",
        "user_prompt",
        "temperature",
        "max_tokens",
        "preferred_model",
    ]
    assert "scope" in params and "governed_context" in params


@pytest.mark.asyncio
async def test_no_scope_refuses_before_any_request(fake_ai_svc):
    assert current_generation_scope() is None
    with pytest.raises(GenerationRefused) as err:
        await generate_completion("sys", "user")
    assert err.value.code == "scope-missing"
    assert fake_ai_svc.requests == []


@pytest.mark.asyncio
async def test_explicit_scope_and_context_scope_both_generate(fake_ai_svc):
    scope = make_learner_scope(purpose="curriculum_scaffold", request_id="req-ctx-1")
    result = await generate_completion("sys", "user", 0.2, 3000, scope=scope)
    assert result["content"] == SERVED_TEXT
    assert fake_ai_svc.last_body["request_id"] == "req-ctx-1"
    assert fake_ai_svc.last_body["prompt_version"] == PURPOSES["curriculum_scaffold"]
    with generation_scope(make_learner_scope(request_id="req-ctx-2")):
        assert current_generation_scope() is not None
        result = await generate_completion(system_prompt="sys", user_prompt="user")
    assert fake_ai_svc.last_body["request_id"] == "req-ctx-2"
    assert current_generation_scope() is None  # reset on exit
    assert result["request_id"] == "req-ctx-2"


def test_generation_scope_validates_on_entry(fake_ai_svc):
    with (
        pytest.raises(GenerationRefused) as err,
        generation_scope(make_learner_scope(consent=False)),
    ):
        raise AssertionError("body must not run")
    assert err.value.code == "consent-missing"
    assert current_generation_scope() is None


@pytest.mark.asyncio
async def test_scope_is_per_task_and_never_leaks(fake_ai_svc):
    seen: dict[str, str | None] = {}

    async def with_scope():
        with generation_scope(make_learner_scope(request_id="req-task-a")):
            await asyncio.sleep(0.01)
            active = current_generation_scope()
            seen["a"] = active.request_id if active else None

    async def without_scope():
        await asyncio.sleep(0.005)
        active = current_generation_scope()
        seen["b"] = active.request_id if active else None
        with pytest.raises(GenerationRefused):
            await generate_completion("sys", "user")

    await asyncio.gather(with_scope(), without_scope())
    assert seen == {"a": "req-task-a", "b": None}


@pytest.mark.asyncio
async def test_vendor_preferred_model_is_refused_aivo_family_is_forwarded(fake_ai_svc):
    scope = make_learner_scope()
    for vendor in (VENDOR_MODEL_ID, "gpt-5.5", "claude-haiku-4-5", "gemini/gemini-3.0-pro"):
        with pytest.raises(GenerationRefused) as err:
            await generate_completion("sys", "user", preferred_model=vendor, scope=scope)
        assert err.value.code == "vendor-model-not-a-caller-decision"
    assert fake_ai_svc.requests == []
    await generate_completion("sys", "user", preferred_model="aivo-educore", scope=scope)
    assert fake_ai_svc.last_body["model_family"] == "aivo-educore"


@pytest.mark.asyncio
async def test_temperature_not_forwarded_and_max_tokens_clamped(fake_ai_svc):
    await generate_completion(
        "sys", "user", temperature=0.9, max_tokens=40_000, scope=make_learner_scope()
    )
    body = fake_ai_svc.last_body
    assert "temperature" not in body
    assert body["max_tokens"] == MAX_TOKENS_CEILING


@pytest.mark.asyncio
async def test_result_shape_keeps_history_and_adds_the_receipt(fake_ai_svc):
    result = await generate_completion("sys", "user", scope=make_learner_scope())
    assert {
        "content",
        "model",
        "prompt_tokens",
        "completion_tokens",
        "total_tokens",
        "latency_ms",
    } <= set(result)
    assert result["model"] == "aivo-educore"
    assert result["total_tokens"] == result["prompt_tokens"] + result["completion_tokens"]
    assert result["receipt_id"] == "rcpt-0001"
    assert result["receipt_hash"].startswith("sha256:")
    assert result["route"] == "self-hosted"
    assert result["attribution"]["schema_version"] == "aivo.brain-generate.v1"
    fake_ai_svc.route, fake_ai_svc.model_family = "hosted-fallback", "hosted"
    fake_ai_svc.fallback_class = "self_hosted_unavailable"
    result = await generate_completion("sys", "user", scope=make_learner_scope())
    assert result["model"] == "hosted"  # opaque label, never a vendor id
    assert VENDOR_MODEL_ID not in str(result)


# ── CC-12's curriculum engine flows through the adapter unchanged ────────


@pytest.mark.asyncio
async def test_curriculum_engine_generates_only_inside_a_scope(fake_ai_svc, monkeypatch):
    import json

    fake_ai_svc.text = json.dumps({"subject": "math", "total_terms": 1, "terms": []})
    # No scope: the engine's own error handling turns the refusal into an
    # error result — and NOTHING reached ai-svc.
    out = await curriculum_engine.generate_scope_sequence(
        framework="CCSS", subject="math", grade_level="3", mastery_levels={"math": 0.4}
    )
    assert "error" in out and fake_ai_svc.requests == []
    topics = await curriculum_engine.generate_topic_sequence_for_path(
        framework="CCSS", subject="math", grade_level="3", current_mastery=0.4
    )
    assert topics == [] and fake_ai_svc.requests == []
    # With the route-established scope the same call generates through ai-svc.
    with generation_scope(
        make_learner_scope(purpose="curriculum_scaffold", request_id="req-cur-1")
    ):
        out = await curriculum_engine.generate_scope_sequence(
            framework="CCSS", subject="math", grade_level="3", mastery_levels={"math": 0.4}
        )
    assert out["subject"] == "math"
    assert fake_ai_svc.last_body["request_id"] == "req-cur-1"
    assert fake_ai_svc.last_body["prompt_version"] == PURPOSES["curriculum_scaffold"]
    assert fake_ai_svc.last_body["surface"] == "brain-svc"
