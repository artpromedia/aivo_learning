"""N-10a: /health names the running build as `sha`.

docker/Dockerfile.python-service sets GIT_SHA from the GIT_COMMIT build arg;
scripts/e2e/staging-release-verify.mjs compares `sha` with the candidate
commit. Each path the service mounts is hit through the real app.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

SHA = "0123456789abcdef0123456789abcdef01234567"
PATHS = ("/health", "/healthz", "/api/curriculum/health")


@pytest.fixture()
def client():
    from curriculum_svc.main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.mark.parametrize("path", PATHS)
def test_health_reports_the_build_sha(client, monkeypatch, path):
    monkeypatch.setenv("GIT_SHA", SHA)
    monkeypatch.setenv("GIT_COMMIT", "ignored-when-git-sha-is-set")
    response = client.get(path)
    assert response.status_code == 200
    assert response.json()["sha"] == SHA
    assert response.json()["service"] == "curriculum-svc"


@pytest.mark.parametrize("path", PATHS)
def test_health_falls_back_to_git_commit(client, monkeypatch, path):
    monkeypatch.delenv("GIT_SHA", raising=False)
    monkeypatch.setenv("GIT_COMMIT", SHA)
    assert client.get(path).json()["sha"] == SHA


@pytest.mark.parametrize("path", PATHS)
def test_health_sha_is_null_outside_an_image(client, monkeypatch, path):
    monkeypatch.delenv("GIT_SHA", raising=False)
    monkeypatch.delenv("GIT_COMMIT", raising=False)
    body = client.get(path).json()
    assert "sha" in body and body["sha"] is None
