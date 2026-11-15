"""model-serving-svc serves /docs, /redoc and /openapi.json only outside production (X11).

FastAPI serves all three by default with no authentication. The rule is the
one every Fastify service follows (packages/security/src/api-docs.ts).
"""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from model_serving_svc import main
from model_serving_svc.api_docs import (
    ApiDocsConfigError,
    api_docs_enabled,
    api_docs_opt_in_env,
    fastapi_docs_kwargs,
)

OPT_IN = "MODEL_SERVING_SVC_DOCS_ENABLED"
DOC_PATHS = ("/docs", "/redoc", "/openapi.json")


def test_opt_in_name() -> None:
    assert api_docs_opt_in_env() == OPT_IN


@pytest.mark.parametrize(
    ("env", "expected"),
    [
        ({"NODE_ENV": "development"}, True),
        ({"NODE_ENV": "test"}, True),
        ({"NODE_ENV": "staging"}, False),
        ({"NODE_ENV": "staging", OPT_IN: "1"}, True),
        ({"ENV": "staging"}, False),
        ({"NODE_ENV": "production"}, False),
        ({"NODE_ENV": "development", "ENV": "production"}, False),
        ({}, False),
        ({"NODE_ENV": "prod"}, False),
        ({OPT_IN: "1"}, True),
        ({"NODE_ENV": "staging", OPT_IN: "true"}, False),
    ],
)
def test_rule(env: dict[str, str], expected: bool) -> None:
    assert api_docs_enabled(env=env) is expected


def test_opt_in_refused_in_production() -> None:
    with pytest.raises(ApiDocsConfigError):
        api_docs_enabled(env={"NODE_ENV": "production", OPT_IN: "1"})
    with pytest.raises(ApiDocsConfigError):
        fastapi_docs_kwargs(env={"ENV": "production", OPT_IN: "1"})


@pytest.mark.parametrize("env", [{"NODE_ENV": "production"}, {"NODE_ENV": "staging"}, {}])
def test_closed_app_serves_no_doc_route(env: dict[str, str]) -> None:
    app = FastAPI(**fastapi_docs_kwargs(env=env))
    client = TestClient(app)
    for path in DOC_PATHS:
        assert client.get(path).status_code == 404, path
    # The schema is still built in process for tests and tooling.
    assert app.openapi()["openapi"]


def test_open_app_serves_the_doc_routes() -> None:
    client = TestClient(FastAPI(**fastapi_docs_kwargs(env={"NODE_ENV": "development"})))
    for path in DOC_PATHS:
        assert client.get(path).status_code == 200, path


def test_service_app_follows_the_rule() -> None:
    """The service's own app was built through fastapi_docs_kwargs()."""
    expected = fastapi_docs_kwargs()
    for attr in ("docs_url", "redoc_url", "openapi_url"):
        if expected:
            assert getattr(main.app, attr) is None, attr
        else:
            assert getattr(main.app, attr) is not None, attr
