"""CC-07 — the operator playground is an access-controlled, budget-isolated
call through the governed plane (no provider SDK, no vendor selection).

Pins: admin-only + kill switch; a vendor model id is refused BEFORE any
request; ``governed-default`` / an AIVO family go to ai-svc with the ISOLATED
operator budget tenant (never the admin's own district tenant), no learner
id, the transcript flattened into the single-turn contract; the answer
carries the central receipt and never a vendor id; budget refusal /
unavailability map to 429 / 503 / 502; each call is audited with the actor.
"""

from __future__ import annotations

import json
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from brain_svc.routes.playground import (
    DEFAULT_SYSTEM_PROMPT,
    GOVERNED_DEFAULT,
    PlaygroundMessage,
    PlaygroundRequest,
    flatten_transcript,
    playground_complete,
    resolve_model_family,
)
from brain_svc.services.ai_svc_client import PURPOSES
from tests._governed_fakes import SERVED_TEXT, VENDOR_MODEL_ID

PLATFORM_ADMIN = SimpleNamespace(sub="admin_1", role="PLATFORM_ADMIN", tenant_id=None)
DISTRICT_ADMIN = SimpleNamespace(sub="admin_9", role="DISTRICT_ADMIN", tenant_id="district-9")


def _body(**over) -> PlaygroundRequest:
    base = {
        "model": GOVERNED_DEFAULT,
        "tutorKey": "nova",
        "systemPrompt": "You are Nova, a warm math tutor.",
        "messages": [{"role": "user", "content": "What is a quarter?"}],
        "maxTokens": 120,
    }
    base.update(over)
    return PlaygroundRequest(**base)


# ── access control + kill switch ─────────────────────────────────────────


@pytest.mark.parametrize("role", ["PARENT", "TEACHER", "LEARNER", "service", "admin", ""])
@pytest.mark.asyncio
async def test_non_admin_roles_are_refused_before_any_request(fake_ai_svc, role):
    with pytest.raises(HTTPException) as err:
        await playground_complete(_body(), auth=SimpleNamespace(sub="u", role=role, tenant_id="t"))
    assert err.value.status_code == 403
    assert fake_ai_svc.requests == []


@pytest.mark.asyncio
async def test_kill_switch_disables_the_playground(fake_ai_svc, monkeypatch):
    monkeypatch.setenv("AIVO_BRAIN_PLAYGROUND_ENABLED", "false")
    with pytest.raises(HTTPException) as err:
        await playground_complete(_body(), auth=PLATFORM_ADMIN)
    assert err.value.status_code == 403
    assert err.value.detail["code"] == "playground_disabled"
    assert fake_ai_svc.requests == []


# ── vendor selection is not a caller decision ────────────────────────────


@pytest.mark.parametrize(
    "vendor",
    [
        "gpt-5.5",
        "gpt-5.5-mini",
        "claude-opus-4-7",
        "claude-sonnet-4-6",
        "claude-haiku-4-5",
        "gemini-3.0-pro",
        "gemini-3.0-flash",
        VENDOR_MODEL_ID,
        "openai/gpt-5.5",
    ],
)
@pytest.mark.asyncio
async def test_every_former_ui_vendor_id_is_refused(fake_ai_svc, vendor):
    with pytest.raises(HTTPException) as err:
        await playground_complete(_body(model=vendor), auth=PLATFORM_ADMIN)
    assert err.value.status_code == 400
    assert err.value.detail["code"] == "vendor-model-not-a-caller-decision"
    assert fake_ai_svc.requests == []


def test_resolve_model_family():
    assert resolve_model_family(None) is None
    assert resolve_model_family("") is None
    assert resolve_model_family(GOVERNED_DEFAULT) is None
    assert resolve_model_family("aivo-educore") == "aivo-educore"
    with pytest.raises(HTTPException):
        resolve_model_family("claude-haiku-4-5")


# ── governed call shape ──────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_governed_default_call_is_budget_isolated_and_learner_free(fake_ai_svc, monkeypatch):
    monkeypatch.setenv("AIVO_PLAYGROUND_BUDGET_TENANT", "ops-playground")
    out = await playground_complete(_body(), auth=DISTRICT_ADMIN)
    (req,) = fake_ai_svc.requests
    body = req["body"]
    # The admin's OWN tenant is never charged: the isolated operator tenant is.
    assert body["tenant_id"] == "ops-playground" != DISTRICT_ADMIN.tenant_id
    assert req["headers"]["x-tenant-id"] == "ops-playground"
    assert body["learner_id"] is None
    assert body["model_family"] is None  # central routing decides
    assert body["surface"] == "brain-svc" and body["purpose"] == "brain_generic"
    assert body["prompt_version"] == PURPOSES["operator_playground"]
    assert body["system"] == "You are Nova, a warm math tutor."
    assert body["prompt"] == "What is a quarter?"
    assert body["max_tokens"] == 120
    assert out["response"] == SERVED_TEXT
    assert out["model"] == "aivo-educore" and out["route"] == "self-hosted"
    assert out["requestedModel"] == GOVERNED_DEFAULT
    assert out["budgetTenant"] == "ops-playground"
    assert out["tutorKey"] == "nova"
    assert out["receipt"]["receiptId"] == "rcpt-0001"
    assert out["receipt"]["receiptHash"].startswith("sha256:")
    assert out["usage"] == {
        "promptTokens": 120,
        "completionTokens": 30,
        "totalTokens": 150,
        "costCents": 3,
    }
    assert VENDOR_MODEL_ID not in json.dumps(out)
    (audit,) = [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]
    assert audit["actor_user_id"] == "admin_9" and audit["actor_role"] == "DISTRICT_ADMIN"
    assert audit["learner_id"] is None and audit["tenant_id"] == "ops-playground"


@pytest.mark.asyncio
async def test_aivo_family_preference_is_forwarded(fake_ai_svc):
    await playground_complete(_body(model="aivo-educore"), auth=PLATFORM_ADMIN)
    assert fake_ai_svc.last_body["model_family"] == "aivo-educore"


@pytest.mark.asyncio
async def test_hosted_fallback_answer_shows_the_opaque_label(fake_ai_svc):
    fake_ai_svc.route, fake_ai_svc.model_family = "hosted-fallback", "hosted"
    fake_ai_svc.fallback_class = "self_hosted_unavailable"
    out = await playground_complete(_body(), auth=PLATFORM_ADMIN)
    assert out["model"] == "hosted" and out["route"] == "hosted-fallback"
    assert out["receipt"]["fallbackClass"] == "self_hosted_unavailable"


@pytest.mark.asyncio
async def test_multi_turn_transcript_is_flattened_and_bounded(fake_ai_svc):
    messages = [
        {"role": "system", "content": "Keep answers short."},
        {"role": "user", "content": "Hi"},
        {"role": "assistant", "content": "Hello! What shall we learn?"},
        {"role": "user", "content": "Fractions please"},
    ]
    await playground_complete(
        _body(messages=messages, systemPrompt="", maxTokens=4000), auth=PLATFORM_ADMIN
    )
    body = fake_ai_svc.last_body
    assert body["system"] == "Keep answers short."
    assert (
        body["prompt"] == "USER: Hi\nASSISTANT: Hello! What shall we learn?\nUSER: Fractions please"
    )
    assert body["max_tokens"] == 4000
    await playground_complete(
        _body(messages=[{"role": "user", "content": "x"}], systemPrompt="   "), auth=PLATFORM_ADMIN
    )
    assert fake_ai_svc.last_body["system"] == DEFAULT_SYSTEM_PROMPT


def test_flatten_transcript_and_request_bounds():
    system, prompt = flatten_transcript(
        [PlaygroundMessage(role="system", content="A"), PlaygroundMessage(role="user", content="Q")]
    )
    assert (system, prompt) == ("A", "Q")
    with pytest.raises(ValueError):
        PlaygroundRequest(messages=[{"role": "user", "content": "x"}], maxTokens=4001)
    with pytest.raises(ValueError):
        PlaygroundRequest(messages=[{"role": "user", "content": "x"} for _ in range(41)])


@pytest.mark.asyncio
async def test_requires_a_user_message(fake_ai_svc):
    with pytest.raises(HTTPException) as err:
        await playground_complete(
            _body(messages=[{"role": "assistant", "content": "hello"}]), auth=PLATFORM_ADMIN
        )
    assert err.value.status_code == 400
    assert fake_ai_svc.requests == []


# ── failure envelopes ────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("responder", "status", "code"),
    [
        ("budget_refusal", 429, "quota-exhausted"),
        ("server_error", 503, "dependency-unavailable"),
        ("socket_timeout", 503, "dependency-unavailable"),
        ("partial_stream", 503, "dependency-unavailable"),
        ("malformed_json", 502, "dependency-unavailable"),
        ("contract_rejected", 502, "dependency-unavailable"),
        ("bad_token", 502, "dependency-unavailable"),
        ("tenant_refused", 403, "tenant-scope-violation"),
    ],
)
@pytest.mark.asyncio
async def test_failures_map_to_stable_envelopes_without_retry(fake_ai_svc, responder, status, code):
    fake_ai_svc.responder = getattr(fake_ai_svc, responder)
    with pytest.raises(HTTPException) as err:
        await playground_complete(_body(), auth=PLATFORM_ADMIN)
    assert err.value.status_code == status
    assert err.value.detail["code"] == code
    assert err.value.detail["requestId"]
    assert len(fake_ai_svc.requests) == 1
    assert not [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]


def test_no_provider_sdk_in_the_playground_source():
    from pathlib import Path

    import brain_svc.routes.playground as module

    source = Path(module.__file__).read_text()
    for banned in ("litellm", "acompletion", "MODEL_MAP", "gemini/", "openai/", "GOOGLE_API_KEY"):
        assert banned not in source, banned
