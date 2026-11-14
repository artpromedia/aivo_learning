"""Shared service-token checks compare in constant time (red team 2026-11-04, SEC-2).

brain-svc compared ``x-service-token`` with ``==`` / ``!=`` in its auth
dependency and its three internal-route gates. They now use
``hmac.compare_digest`` over the encoded bytes. Pinned here for each gate:
the correct token is allowed; a wrong token of the same length, a shorter
one, a longer one, a missing one and a non-ASCII one are refused (401, never
a 500); the comparison goes through ``hmac.compare_digest``; and the
unconfigured behaviour is unchanged (internal routes answer 503, the auth
dependency never treats a token as a service credential).

Synthetic values only; no database, no network.
"""
import hmac
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

import brain_svc.auth as auth_module
import brain_svc.routes.brain as brain_module

SECRET = "synthetic-brain-service-token-0123456789"
WRONG_SAME_LENGTH = SECRET[:-1] + "X"
SHORTER = SECRET[:10]
LONGER = SECRET + "-and-more"
# HTTP header values are latin-1 decoded, so a non-ASCII str can reach a gate.
NON_ASCII = "sécret-" + SECRET[7:]
DENIED = [WRONG_SAME_LENGTH, SHORTER, LONGER, NON_ASCII, "", None]
DENIED_IDS = ["same-length", "shorter", "longer", "non-ascii", "empty", "missing"]


async def _run_pass(token):
    return await brain_module.clone_jobs_run_pass(body={}, db=MagicMock(), x_service_token=token)


async def _recheck(token):
    return await brain_module.readiness_recheck(
        body={"learnerId": "synthetic-learner"}, db=MagicMock(), x_service_token=token
    )


@pytest.fixture
def internal_routes(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", SECRET)

    async def _pass(db, batch_limit=10):
        return {"claimed": 0}

    async def _rechecked(db, learner_id):
        return 0

    monkeypatch.setattr(brain_module, "run_worker_pass", _pass)
    monkeypatch.setattr(brain_module, "recheck_learner_jobs", _rechecked)
    return {"clone_jobs_run_pass": _run_pass, "readiness_recheck": _recheck}


@pytest.mark.asyncio
async def test_internal_routes_allow_the_correct_token(internal_routes):
    assert await internal_routes["clone_jobs_run_pass"](SECRET) == {"stats": {"claimed": 0}}
    assert await internal_routes["readiness_recheck"](SECRET) == {"rechecked": 0}
    brain_module._require_internal_token(SECRET)  # does not raise


@pytest.mark.asyncio
@pytest.mark.parametrize("presented", DENIED, ids=DENIED_IDS)
async def test_internal_routes_deny_a_wrong_token_with_401(internal_routes, presented):
    for name, call in internal_routes.items():
        with pytest.raises(HTTPException) as err:
            await call(presented)
        assert err.value.status_code == 401, name
    with pytest.raises(HTTPException) as err:
        brain_module._require_internal_token(presented)
    assert err.value.status_code == 401


@pytest.mark.asyncio
async def test_internal_routes_fail_closed_when_unconfigured(monkeypatch):
    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
    for call in (_run_pass, _recheck):
        for presented in (SECRET, "", None):
            with pytest.raises(HTTPException) as err:
                await call(presented)
            assert err.value.status_code == 503
    with pytest.raises(HTTPException) as err:
        brain_module._require_internal_token(SECRET)
    assert err.value.status_code == 503


def test_auth_dependency_allows_the_correct_service_token(monkeypatch):
    monkeypatch.setattr(auth_module, "INTERNAL_SERVICE_TOKEN", SECRET)
    claims = auth_module.require_auth(credentials=None, x_service_token=SECRET)
    assert (claims.sub, claims.role) == ("service", "service")


@pytest.mark.parametrize("presented", DENIED, ids=DENIED_IDS)
def test_auth_dependency_denies_a_wrong_service_token(monkeypatch, presented):
    monkeypatch.setattr(auth_module, "INTERNAL_SERVICE_TOKEN", SECRET)
    with pytest.raises(HTTPException) as err:
        auth_module.require_auth(credentials=None, x_service_token=presented)
    assert err.value.status_code == 401


def test_auth_dependency_has_no_service_path_when_unconfigured(monkeypatch):
    # Production posture for a pod without INTERNAL_SERVICE_TOKEN: the
    # service-token path is disabled, so no header value (not even an empty
    # one, not the public dev tokens) authenticates.
    monkeypatch.setattr(auth_module, "INTERNAL_SERVICE_TOKEN", "")
    for presented in ("", "aivo-internal-dev-token", "aivo-internal-dev-key", SECRET, None):
        with pytest.raises(HTTPException) as err:
            auth_module.require_auth(credentials=None, x_service_token=presented)
        assert err.value.status_code == 401


def test_every_gate_compares_with_hmac_compare_digest(monkeypatch):
    real = hmac.compare_digest
    calls: list[tuple[bytes, bytes]] = []

    def spy(a, b):
        calls.append((a, b))
        return real(a, b)

    monkeypatch.setattr(hmac, "compare_digest", spy)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", SECRET)
    monkeypatch.setattr(auth_module, "INTERNAL_SERVICE_TOKEN", SECRET)

    with pytest.raises(HTTPException):
        brain_module._require_internal_token(WRONG_SAME_LENGTH)
    brain_module._require_internal_token(SECRET)
    with pytest.raises(HTTPException):
        auth_module.require_auth(credentials=None, x_service_token=WRONG_SAME_LENGTH)
    auth_module.require_auth(credentials=None, x_service_token=SECRET)

    assert calls == [
        (WRONG_SAME_LENGTH.encode(), SECRET.encode()),
        (SECRET.encode(), SECRET.encode()),
        (WRONG_SAME_LENGTH.encode(), SECRET.encode()),
        (SECRET.encode(), SECRET.encode()),
    ]


def test_no_module_compares_the_service_token_with_an_equality_operator():
    src = Path(auth_module.__file__).parent
    offenders = []
    for path in sorted(src.rglob("*.py")):
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            code = line.split("#", 1)[0]
            if any(f"x_service_token {op}" in code for op in ("==", "!=")):
                offenders.append(f"{path.relative_to(src)}:{number}: {line.strip()}")
    assert offenders == []
