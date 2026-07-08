"""Auth gate for the /api/ai content-generation and homework routers.

These routers carry IEP content and burn LLM budget, so — like their sibling
routers (tutor_agent, curriculum, term_syllabus) — they require the shared
INTERNAL_AI_TOKEN via the X-Internal-Auth header. A request with no token or a
wrong token must be rejected with 401 before any handler logic runs, even
in-cluster. See services/ai-svc/src/ai_svc/routes/generate.py + homework.py.
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
import ai_svc.routes.homework as homework_mod

# The module non-prod default (NODE_ENV != "production").
DEV_TOKEN = "dev-tutor-svc-internal"

GENERATE_BODY = {
    "subject": "math",
    "topic": "fractions",
    "grade_target": "THIRD",
    "delivery_level": "STANDARD",
    "functioning_level": "STANDARD",
}
HOMEWORK_OCR_BODY = {"text_input": "2 + 2 = ?"}


def _app() -> FastAPI:
    app = FastAPI()
    app.include_router(generate_mod.router)
    app.include_router(homework_mod.router)
    return app


def test_generate_rejects_missing_token():
    client = TestClient(_app())
    res = client.post("/api/ai/generate", json=GENERATE_BODY)
    assert res.status_code == 401


def test_generate_rejects_wrong_token():
    client = TestClient(_app(), headers={"X-Internal-Auth": "not-the-token"})
    res = client.post("/api/ai/generate", json=GENERATE_BODY)
    assert res.status_code == 401


def test_homework_ocr_rejects_missing_token():
    client = TestClient(_app())
    res = client.post("/api/ai/homework/ocr", json=HOMEWORK_OCR_BODY)
    assert res.status_code == 401


def test_valid_token_passes_the_auth_gate():
    """A correct token must clear auth — i.e. NOT 401. Downstream may still
    error (no LLM configured in the unit env), which proves the gate let it
    through rather than short-circuiting at 401."""
    client = TestClient(_app(), headers={"X-Internal-Auth": DEV_TOKEN})
    res = client.post("/api/ai/generate", json=GENERATE_BODY)
    assert res.status_code != 401
