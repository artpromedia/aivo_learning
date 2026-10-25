"""ApiErrorEnvelope adoption (Workstream A9, GL-A9-3).

Twin literal of the frozen ``ApiErrorEnvelope`` contract
(packages/aivo-intelligence-contracts/schemas/ApiErrorEnvelope.schema.json —
pinned equal by the parity test). ``install_error_envelope_handlers`` wraps
the ad-hoc error paths so plain-string ``HTTPException``s and request
validation failures leave the service as contract-shaped envelopes:

    {"error": {"code": ..., "message": ..., "retryable": ...}}

Structured ``dict`` details pass through UNCHANGED — routes that already
answer contracted bodies (unavailable-state envelopes, retirement notices,
gate diagnostics) keep their shape; this is adoption for the ad-hoc paths,
not a rewrite of existing structured contracts.
"""
from __future__ import annotations

from http import HTTPStatus
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .services.ai_errors import AiTypedError, find_typed_error

# Frozen contract vocabulary — parity-tested against the JSON Schema artifact.
API_ERROR_CODES = (
    "validation-failed",
    "not-found",
    "conflict",
    "version-conflict",
    "unauthorized",
    "forbidden",
    "tenant-scope-violation",
    "rate-limited",
    "quota-exhausted",
    "dependency-unavailable",
    "internal",
)

_STATUS_TO_CODE = {
    400: "validation-failed",
    401: "unauthorized",
    403: "forbidden",
    404: "not-found",
    409: "conflict",
    412: "version-conflict",
    422: "validation-failed",
    429: "rate-limited",
    503: "dependency-unavailable",
}

# Codes where the SAME request may succeed on retry.
_RETRYABLE_CODES = frozenset({"rate-limited", "dependency-unavailable", "internal"})


def code_for_status(status: int) -> str:
    """Nearest machine code for an HTTP status. Unmapped 5xx are ``internal``;
    unmapped 4xx report ``validation-failed`` (the message carries the truth —
    the closed enum has no generic client-error code by design)."""
    mapped = _STATUS_TO_CODE.get(status)
    if mapped is not None:
        return mapped
    return "internal" if status >= 500 else "validation-failed"


def api_error(
    code: str,
    message: str,
    *,
    retryable: bool | None = None,
    correlation_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build a contract-valid ApiErrorEnvelope. Unknown codes raise —
    the vocabulary is closed; never invent codes at call sites."""
    if code not in API_ERROR_CODES:
        raise ValueError(f"unknown api error code: {code}")
    if not message:
        raise ValueError("api_error requires a non-empty message")
    error: dict[str, Any] = {
        "code": code,
        "message": message,
        "retryable": retryable if retryable is not None else code in _RETRYABLE_CODES,
    }
    if correlation_id:
        error["correlationId"] = correlation_id
    if details is not None:
        error["details"] = details
    return {"error": error}


def install_error_envelope_handlers(app: FastAPI) -> None:
    """Register handlers that emit ApiErrorEnvelope for ad-hoc error paths."""

    @app.exception_handler(AiTypedError)
    async def _ai_typed(request: Request, exc: AiTypedError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=exc.body())

    @app.exception_handler(StarletteHTTPException)
    async def _http_exception(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        # B08: most routes wrap the gateway call in `except Exception` and
        # re-raise their own 5xx. A typed AI outcome in the chain is the
        # frontend contract, so it wins over the route's generic wrapper.
        typed = find_typed_error(exc)
        if typed is not None:
            return JSONResponse(status_code=typed.status_code, content=typed.body())
        if isinstance(exc.detail, dict):
            # Already-structured contract body — pass through untouched.
            return JSONResponse(
                status_code=exc.status_code,
                content=jsonable_encoder(exc.detail),
                headers=exc.headers,
            )
        code = code_for_status(exc.status_code)
        correlation_id = request.headers.get("x-correlation-id")
        if isinstance(exc.detail, list):
            # Ad-hoc issue lists (e.g. field-error arrays) normalize into the
            # envelope's structured details instead of being stringified.
            envelope = api_error(
                code,
                "request validation failed"
                if code == "validation-failed"
                else HTTPStatus(exc.status_code).phrase,
                correlation_id=correlation_id,
                details={"errors": jsonable_encoder(exc.detail)},
            )
        else:
            message = str(exc.detail) if exc.detail else HTTPStatus(exc.status_code).phrase
            envelope = api_error(code, message, correlation_id=correlation_id)
        return JSONResponse(status_code=exc.status_code, content=envelope, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validation_exception(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        envelope = api_error(
            "validation-failed",
            "request validation failed",
            correlation_id=request.headers.get("x-correlation-id"),
            details={"errors": jsonable_encoder(exc.errors())},
        )
        return JSONResponse(status_code=422, content=envelope)
