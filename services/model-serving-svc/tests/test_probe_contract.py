"""P03 — the chart's probes are bound to what each route proves.

Staging audit run 35845416553: 2/2 replicas Ready on the shallow health
route while operator and binding readiness answered 500. Both committed
model-serving values files (staging AND production) must therefore probe:

* liveness + startup → ``/livez`` — served, and free of any registry I/O
  (test_dependency_readiness.py proves it touches no engine);
* readiness → ``/readyz`` — the bounded dependency check, with a probe
  timeout that leaves room for its typed answer (statement bound + 1 s).

A values edit that points a probe back at ``/api/model-serving/health``, at a
path the app does not serve, or at the serving gate (which would take a
healthy management plane out of the Service whenever no model is qualified)
fails here.
"""

from __future__ import annotations

import math
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import db as db_module, dependency_readiness, kill_switch

REPO_ROOT = next(p for p in Path(__file__).resolve().parents if (p / "infra" / "helm").is_dir())
VALUES = REPO_ROOT / "infra" / "helm" / "aivo-service"
ENVIRONMENTS = ("staging", "production")


def probes(environment: str) -> dict[str, dict[str, str]]:
    """``{probeName: {path, timeoutSeconds}}`` from the top-level probe blocks."""
    text = (VALUES / f"values-{environment}-model-serving-svc.yaml").read_text(encoding="utf-8")
    found: dict[str, dict[str, str]] = {}
    for name in ("livenessProbe", "readinessProbe", "startupProbe"):
        block = re.search(rf"^{name}:\n((?:  .*\n)+)", text, re.M)
        assert block, f"{environment}: {name} missing"
        body = block.group(1)
        path = re.search(r"^    path: (\S+)$", body, re.M)
        timeout = re.search(r"^  timeoutSeconds: (\d+)$", body, re.M)
        assert path and timeout, f"{environment}: {name} lacks httpGet.path or timeoutSeconds"
        assert "tcpSocket" not in body and "exec:" not in body
        found[name] = {"path": path.group(1), "timeoutSeconds": timeout.group(1)}
    return found


@pytest.mark.parametrize("environment", ENVIRONMENTS)
def test_probes_split_liveness_from_dependency_readiness(environment):
    found = probes(environment)
    assert found["livenessProbe"]["path"] == "/livez"
    assert found["startupProbe"]["path"] == "/livez"
    assert found["readinessProbe"]["path"] == "/readyz"
    # Never the shallow health route, never the serving gate.
    for probe in found.values():
        assert probe["path"] not in ("/api/model-serving/health", "/health", "/healthz")
        assert "serving-gate" not in probe["path"]
    bound = math.ceil(dependency_readiness.DEFAULT_STATEMENT_TIMEOUT_MS / 1000) + 1
    assert int(found["readinessProbe"]["timeoutSeconds"]) >= bound


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    db_module.reset_for_tests()
    kill_switch.reset_for_tests()
    dependency_readiness.reset_for_tests()
    from model_serving_svc.main import app

    with TestClient(app) as test_client:
        yield test_client
    dependency_readiness.reset_for_tests()


@pytest.mark.parametrize("environment", ENVIRONMENTS)
def test_every_probe_path_is_served_by_the_gateway(environment, client):
    for name, probe in probes(environment).items():
        response = client.get(probe["path"])
        if name == "readinessProbe":
            # No registry here: served, typed, NOT ready.
            assert response.status_code == 503
            assert response.json()["kind"] == dependency_readiness.READINESS_KIND
        else:
            assert response.status_code == 200
            assert response.json()["status"] == "alive"
