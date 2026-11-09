"""ApiErrorEnvelope adoption (GL-A9-3): twin-literal parity with the frozen
contract artifact, plus the behavior of the installed handlers — string
HTTPExceptions and validation failures leave as envelopes; structured dict
details pass through unchanged."""
import json
from pathlib import Path

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel

from curriculum_svc.error_envelopes import (
    API_ERROR_CODES,
    api_error,
    code_for_status,
    install_error_envelope_handlers,
)

SCHEMAS = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "aivo-intelligence-contracts"
    / "schemas"
)


def _contract() -> dict:
    doc = json.loads((SCHEMAS / "ApiErrorEnvelope.schema.json").read_text())
    return doc["definitions"]["ApiErrorEnvelope"]


def test_codes_match_frozen_contract():
    contract = _contract()
    frozen = contract["properties"]["error"]["properties"]["code"]["enum"]
    assert tuple(frozen) == API_ERROR_CODES


def test_api_error_is_contract_valid():
    error_contract = _contract()["properties"]["error"]
    env = api_error("not-found", "no such learner", correlation_id="c-1", details={"id": "x"})
    err = env["error"]
    # additionalProperties: false — no keys beyond the contract's.
    assert set(err) <= set(error_contract["properties"])
    assert set(error_contract["required"]) <= set(err)
    assert err["code"] in API_ERROR_CODES
    assert isinstance(err["retryable"], bool)


def test_api_error_rejects_unknown_codes_and_empty_messages():
    with pytest.raises(ValueError):
        api_error("teapot", "nope")
    with pytest.raises(ValueError):
        api_error("not-found", "")


def _client() -> TestClient:
    app = FastAPI()
    install_error_envelope_handlers(app)

    class Body(BaseModel):
        n: int

    @app.get("/boom")
    async def boom():
        raise HTTPException(status_code=404, detail="no such thing")

    @app.get("/structured")
    async def structured():
        raise HTTPException(status_code=503, detail={"unavailable": {"state": "unavailable"}})

    @app.get("/issue-list")
    async def issue_list():
        raise HTTPException(
            status_code=422,
            detail=[{"field": "skillIds", "error": "unknown skill id"}],
        )

    @app.post("/typed")
    async def typed(body: Body):
        return {"ok": body.n}

    return TestClient(app)


def test_string_http_exceptions_become_envelopes():
    res = _client().get("/boom")
    assert res.status_code == 404
    body = res.json()
    assert body["error"]["code"] == "not-found"
    assert body["error"]["message"] == "no such thing"
    assert body["error"]["retryable"] is False
    assert "detail" not in body


def test_structured_dict_details_pass_through_unchanged():
    res = _client().get("/structured")
    assert res.status_code == 503
    assert res.json() == {"unavailable": {"state": "unavailable"}}


def test_issue_list_details_normalize_into_the_envelope():
    res = _client().get("/issue-list")
    assert res.status_code == 422
    body = res.json()
    assert body["error"]["code"] == "validation-failed"
    assert body["error"]["details"]["errors"] == [
        {"field": "skillIds", "error": "unknown skill id"}
    ]


def test_validation_failures_are_envelopes_with_details():
    res = _client().post("/typed", json={"n": "not-a-number"})
    assert res.status_code == 422
    body = res.json()
    assert body["error"]["code"] == "validation-failed"
    assert body["error"]["details"]["errors"]


def test_correlation_id_echoes_from_request_header():
    res = _client().get("/boom", headers={"x-correlation-id": "corr-7"})
    assert res.json()["error"]["correlationId"] == "corr-7"


def test_status_mapping_and_retryability():
    assert code_for_status(500) == "internal"
    assert code_for_status(418) == "validation-failed"
    assert code_for_status(412) == "version-conflict"
    assert api_error(code_for_status(503), "db down")["error"]["retryable"] is True
    assert api_error(code_for_status(404), "gone")["error"]["retryable"] is False
