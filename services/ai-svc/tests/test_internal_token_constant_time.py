"""Internal shared-token checks compare in constant time (red team 2026-11-04, SEC-2).

Seven ai-svc routes compared the presented internal token with ``!=``, which
returns at the first differing byte. They now use ``hmac.compare_digest``
over the encoded bytes, like the rest of the service. These tests pin, for
every gate: the correct token is allowed; a wrong token of the same length, a
shorter one, a longer one, a missing one and a non-ASCII one are refused with
401 (never a 500); the comparison goes through ``hmac.compare_digest``; and
the production-mode behaviour of each gate is unchanged.

Synthetic values only; no network, no model calls.
"""

import asyncio
import os
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from ai_svc.routes import (
    budget_admin,
    curriculum,
    planning_assistant,
    speech_buddy,
    speech_buddy_dsar,
    term_syllabus,
    tutor_agent,
)

SECRET = "synthetic-internal-secret-0123456789"
WRONG_SAME_LENGTH = SECRET[:-1] + "X"
SHORTER = SECRET[:10]
LONGER = SECRET + "-and-more"
# HTTP header values are latin-1 decoded, so a non-ASCII str can reach a gate.
NON_ASCII = "sécret-" + SECRET[7:]
DENIED = [WRONG_SAME_LENGTH, SHORTER, LONGER, NON_ASCII, "", None]


class _PassedAuth(Exception):
    """Raised by a stub placed immediately after a route's auth check."""


def _status(call) -> int | None:
    """401/503/... raised by the gate, or None when the gate let the call through."""
    try:
        result = call()
        if asyncio.iscoroutine(result):
            asyncio.run(result)
    except HTTPException as exc:
        return exc.status_code
    except _PassedAuth:
        return None
    return None


def _module_token_gates(monkeypatch):
    """Gates that compare X-Internal-Auth against a module-level token."""
    for module in (curriculum, planning_assistant, term_syllabus, tutor_agent):
        monkeypatch.setattr(module, "_INTERNAL_TOKEN", SECRET)

    async def _stop(*_args, **_kwargs):
        raise _PassedAuth

    monkeypatch.setattr(term_syllabus, "parse_term_syllabus", _stop)

    class _Objectives:
        @property
        def objectives(self):
            raise _PassedAuth

    def parse(token):
        # A body with neither text nor image fails validation AFTER the gate.
        try:
            asyncio.run(curriculum.parse_curriculum(curriculum.ParseRequest(), x_internal_auth=token))
        except HTTPException as exc:
            if exc.status_code == 400:
                raise _PassedAuth from exc
            raise

    return {
        "curriculum.parse": parse,
        "planning_assistant": planning_assistant._require_internal,
        "tutor_agent": tutor_agent._require_internal,
        "term_syllabus.parse_term": lambda token: term_syllabus.parse_term(
            term_syllabus.ParseTermRequest(text="synthetic syllabus"), x_internal_auth=token
        ),
        "term_syllabus.map_objectives": lambda token: term_syllabus.map_objectives(
            _Objectives(), x_internal_auth=token
        ),
    }


def _env_key_gates(monkeypatch):
    """Gates that resolve the expected value from the environment per call."""
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv("INTERNAL_SERVICE_KEY", SECRET)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", SECRET)
    return {
        "speech_buddy": speech_buddy._check_internal,
        "speech_buddy_dsar": speech_buddy_dsar._check_internal,
        "budget_admin": budget_admin._check_internal_token,
    }


@pytest.fixture
def gates(monkeypatch):
    return {**_module_token_gates(monkeypatch), **_env_key_gates(monkeypatch)}


def test_every_gate_allows_the_correct_token(gates):
    for name, gate in gates.items():
        assert _status(lambda gate=gate: gate(SECRET)) is None, name


@pytest.mark.parametrize("presented", DENIED, ids=["same-length", "shorter", "longer", "non-ascii", "empty", "missing"])
def test_every_gate_denies_a_wrong_token_with_401(gates, presented):
    for name, gate in gates.items():
        assert _status(lambda gate=gate: gate(presented)) == 401, name


def test_every_gate_compares_with_hmac_compare_digest(gates, monkeypatch):
    import hmac

    real = hmac.compare_digest
    calls: list[tuple[bytes, bytes]] = []

    def spy(a, b):
        calls.append((a, b))
        return real(a, b)

    monkeypatch.setattr(hmac, "compare_digest", spy)
    for name, gate in gates.items():
        calls.clear()
        assert _status(lambda gate=gate: gate(WRONG_SAME_LENGTH)) == 401, name
        assert calls == [(WRONG_SAME_LENGTH.encode(), SECRET.encode())], name
        calls.clear()
        assert _status(lambda gate=gate: gate(SECRET)) is None, name
        assert calls == [(SECRET.encode(), SECRET.encode())], name


class TestProductionMode:
    def test_speech_buddy_refuses_the_public_dev_key_in_production(self, monkeypatch):
        monkeypatch.setenv("NODE_ENV", "production")
        monkeypatch.delenv("INTERNAL_SERVICE_KEY", raising=False)
        for module in (speech_buddy, speech_buddy_dsar):
            assert _status(lambda m=module: m._check_internal("aivo-internal-dev-key")) == 401
            assert _status(lambda m=module: m._check_internal(None)) == 401

    def test_speech_buddy_keeps_the_dev_key_outside_production(self, monkeypatch):
        monkeypatch.setenv("NODE_ENV", "development")
        monkeypatch.delenv("INTERNAL_SERVICE_KEY", raising=False)
        for module in (speech_buddy, speech_buddy_dsar):
            assert _status(lambda m=module: m._check_internal("aivo-internal-dev-key")) is None
            assert _status(lambda m=module: m._check_internal("aivo-internal-dev-keY")) == 401

    def test_budget_admin_is_disabled_when_no_token_is_configured(self, monkeypatch):
        monkeypatch.setenv("NODE_ENV", "production")
        monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
        monkeypatch.delenv("INTERNAL_SERVICE_KEY", raising=False)
        assert _status(lambda: budget_admin._check_internal_token("anything")) == 503
        assert _status(lambda: budget_admin._check_internal_token(None)) == 503

    def test_budget_admin_accepts_either_configured_name_and_nothing_else(self, monkeypatch):
        monkeypatch.setenv("NODE_ENV", "production")
        monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
        monkeypatch.setenv("INTERNAL_SERVICE_KEY", SECRET)
        assert _status(lambda: budget_admin._check_internal_token(SECRET)) is None
        assert _status(lambda: budget_admin._check_internal_token("aivo-internal-dev-token")) == 401

    @pytest.mark.parametrize("module_name", ["curriculum", "planning_assistant", "term_syllabus", "tutor_agent"])
    def test_module_token_gates_refuse_to_load_in_production_without_a_token(self, module_name):
        # A fresh interpreter, so no module in this test session is reloaded.
        env = {k: v for k, v in os.environ.items() if k != "INTERNAL_AI_TOKEN"}
        env["NODE_ENV"] = "production"
        env["PYTHONPATH"] = str(Path(budget_admin.__file__).resolve().parents[2])
        proc = subprocess.run(
            [sys.executable, "-c", f"import ai_svc.routes.{module_name}"],
            env=env,
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
        assert proc.returncode != 0
        assert "INTERNAL_AI_TOKEN must be set in production" in proc.stderr

    def test_module_token_gates_refuse_the_public_dev_token_once_a_real_one_is_set(self, monkeypatch):
        for module in (curriculum, planning_assistant, term_syllabus, tutor_agent):
            monkeypatch.setattr(module, "_INTERNAL_TOKEN", SECRET)
        assert _status(lambda: planning_assistant._require_internal("dev-tutor-svc-internal")) == 401
        assert _status(lambda: tutor_agent._require_internal("dev-tutor-svc-internal")) == 401


def test_no_route_compares_an_internal_token_with_an_equality_operator():
    routes = Path(budget_admin.__file__).parent
    offenders = []
    for path in sorted(routes.glob("*.py")):
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            code = line.split("#", 1)[0]
            for name in ("x_internal_auth", "x_internal_key", "_INTERNAL_TOKEN"):
                if f"{name} !=" in code or f"{name} ==" in code or f"!= {name}" in code or f"== {name}" in code:
                    offenders.append(f"{path.name}:{number}: {line.strip()}")
    assert offenders == []


def test_a_route_refuses_before_it_reads_the_request():
    # The stand-in request objects above only stop a handler right after its
    # auth check; an unauthenticated call never gets as far as the body.
    assert _status(lambda: term_syllabus.map_objectives(SimpleNamespace(), x_internal_auth=None)) == 401
