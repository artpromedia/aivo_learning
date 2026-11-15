"""X17: a non-ASCII value in a shared-secret header is a 401, never a 500.

Starlette decodes header bytes as latin-1, so a header such as
``X-Internal-Auth: s\xe9cret`` reaches the gate as a ``str`` holding a
non-ASCII character. ``hmac.compare_digest`` raises ``TypeError`` when given
two ``str`` values that are not both ASCII, which surfaced as a 500. Every
gate below now compares the UTF-8 encoded bytes. These tests fail on the old
code (TypeError escapes instead of an HTTPException).

Synthetic values only; no network, no model calls.
"""

import asyncio

import pytest
from fastapi import HTTPException

from ai_svc import auth
from ai_svc.routes import brain_generate, generate, homework, iep_agent, routing_admin

SECRET = "synthetic-internal-secret-0123456789"
NON_ASCII = ["sécret-" + SECRET[7:], "ÿ" * len(SECRET), "é"]


def _run(coro_or_value):
    if asyncio.iscoroutine(coro_or_value):
        return asyncio.run(coro_or_value)
    return coro_or_value


@pytest.mark.parametrize("token", NON_ASCII)
def test_require_internal_service_non_ascii_is_401(monkeypatch, token):
    monkeypatch.setenv("INTERNAL_AI_TOKEN", SECRET)
    with pytest.raises(HTTPException) as exc:
        _run(auth.require_internal_service(x_internal_auth=token, x_internal_service="test"))
    assert exc.value.status_code == 401


def test_require_internal_service_still_accepts_the_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_TOKEN", SECRET)
    assert _run(auth.require_internal_service(x_internal_auth=SECRET, x_internal_service="test"))


@pytest.mark.parametrize("module", [homework, iep_agent, routing_admin, generate])
@pytest.mark.parametrize("token", NON_ASCII)
def test_module_gate_non_ascii_is_401(monkeypatch, module, token):
    monkeypatch.setattr(module, "_INTERNAL_TOKEN", SECRET)
    with pytest.raises(HTTPException) as exc:
        _run(module._require_internal(x_internal_auth=token))
    assert exc.value.status_code == 401


@pytest.mark.parametrize("module", [homework, iep_agent, routing_admin, generate])
def test_module_gate_still_accepts_the_token(monkeypatch, module):
    monkeypatch.setattr(module, "_INTERNAL_TOKEN", SECRET)
    assert _run(module._require_internal(x_internal_auth=SECRET)) is None


def _brain_request(tenant_id: str) -> brain_generate.BrainGenerateRequest:
    return brain_generate.BrainGenerateRequest(
        schema_version=brain_generate.SCHEMA_VERSION,
        request_id="req-x17",
        purpose="brain_generic",
        surface="brain-svc",
        tenant_id=tenant_id,
        system="s",
        prompt="p",
    )


@pytest.mark.parametrize(
    ("header", "body"),
    [
        ("ténant", "tenant"),
        ("tenant", "ténant"),
        ("ténant", "tènant"),
    ],
)
def test_brain_generate_tenant_mismatch_non_ascii_is_403(header, body):
    with pytest.raises(HTTPException) as exc:
        _run(
            brain_generate.brain_generate(
                _brain_request(body),
                x_tenant_id=header,
                x_request_id=None,
                caller="test",
                lookup=None,
            )
        )
    assert exc.value.status_code == 403
