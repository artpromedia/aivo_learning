import asyncio
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))


def pytest_configure(config):
    config.addinivalue_line(
        "markers",
        "real_consent: run the B08 consent gate for real (no ledger stub, header required)",
    )


@pytest.fixture(autouse=True)
def _ledger_consent_granted(request, monkeypatch):
    """B08: learner-bound routes read ai_personalization consent from the
    data-governance ledger and require ``x-aivo-learner-id``. Route suites
    written before the gate exercise everything AFTER it, so by default the
    ledger answers "granted" and a missing header falls back to the body's
    learner id. ``@pytest.mark.real_consent`` (test_learner_consent_gate.py
    and friends) runs the real gate."""
    from ai_svc.services import consent_client

    consent_client.clear_cache_for_tests()
    if request.node.get_closest_marker("real_consent"):
        yield
        return

    async def _granted(_learner_id: str) -> bool:
        return True

    real_resolve = consent_client.resolve_learner_id

    def _resolve(header_value, *body_values):
        if header_value:
            return real_resolve(header_value, *body_values)
        body = next((str(v) for v in body_values if v), None)
        return body or "00000000-0000-4000-8000-000000000001"

    monkeypatch.setattr(consent_client, "has_ai_consent", _granted)
    monkeypatch.setattr(consent_client, "resolve_learner_id", _resolve)
    yield


@pytest.fixture
def hybrid_local(monkeypatch):
    """The local-developer ``hybrid`` inference mode (B08): self-hosted first
    with the hosted cascade behind it. Only suites that pin that machinery
    itself use this; production behaviour is ``self_hosted_only``."""
    monkeypatch.setenv("AIVO_INFERENCE_MODE", "hybrid")
    monkeypatch.setenv("AIVO_ENV", "local")
    yield


@pytest.fixture(autouse=True)
def _event_loop_guard():
    """Keep legacy sync tests independent of module ordering.

    Several modules drive coroutines via ``asyncio.get_event_loop().
    run_until_complete(...)`` while others use ``@pytest.mark.asyncio``;
    pytest-asyncio's teardown can leave the main-thread loop unset or
    closed, poisoning whichever legacy module happens to run next. Restore
    an open loop before each test so outcomes don't depend on file order.
    """
    try:
        loop = asyncio.get_event_loop_policy().get_event_loop()
        needs_fresh_loop = loop.is_closed()
    except RuntimeError:
        needs_fresh_loop = True
    if needs_fresh_loop:
        asyncio.set_event_loop(asyncio.new_event_loop())
    yield
