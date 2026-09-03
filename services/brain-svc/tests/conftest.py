import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import pytest


@pytest.fixture
def fake_ai_svc(monkeypatch):
    """Offline stand-in for ai-svc's governed Brain generation route (CC-07).
    Every request is recorded; every response is programmable; audits are
    captured; no network is ever reached."""
    from brain_svc._observability import reset_metrics_for_test
    from tests._governed_fakes import install_fake_ai_svc

    reset_metrics_for_test()
    return install_fake_ai_svc(monkeypatch)
