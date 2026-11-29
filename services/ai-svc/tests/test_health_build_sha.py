"""N-10a: /health names the running build as `sha`.

docker/Dockerfile.python-service sets GIT_SHA from the GIT_COMMIT build arg;
scripts/e2e/staging-release-verify.mjs compares `sha` with the candidate
commit. Both health paths are hit through the real health routers, mounted
the way ai_svc/main.py mounts them. The test does not import ai_svc.main:
that import installs the process-wide log redaction filter, which then
rewrites ids in other suites' captured logs
(tests/test_lesson_studio_v1.py::test_the_receipt_block_is_content_free).
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_svc.routes.health import root_router, router

SHA = "0123456789abcdef0123456789abcdef01234567"
PATHS = ("/health", "/api/ai/health")


@pytest.fixture()
def client():
    app = FastAPI()
    app.include_router(router)
    app.include_router(root_router)
    return TestClient(app)


def test_main_mounts_both_health_routers():
    source = (Path(__file__).resolve().parents[1] / "src" / "ai_svc" / "main.py").read_text()
    assert "app.include_router(health_router)" in source
    assert "app.include_router(health_root_router)" in source


@pytest.mark.parametrize("path", PATHS)
def test_health_reports_the_build_sha(client, monkeypatch, path):
    monkeypatch.setenv("GIT_SHA", SHA)
    monkeypatch.setenv("GIT_COMMIT", "ignored-when-git-sha-is-set")
    response = client.get(path)
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "ai-svc", "sha": SHA}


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
