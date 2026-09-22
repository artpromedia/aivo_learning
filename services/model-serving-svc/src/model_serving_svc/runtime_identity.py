"""Runtime identity verification (Workstream 12C — the runtime identity
guard).

A serving binding's registration-time claim (`artifact_digest`) says what
SHOULD be running behind `AIVO_MODEL_RUNTIME_<MODEL_ID>_URL`. Whether that
is what IS actually running is a separate, independently-checkable fact —
every runtime this repo builds already reports it: `ml/src/aivo_ml/runtime.py`
documents "every response carries the model identity and artifact digest,
so version attribution survives all the way to the caller" and serves
`GET /healthz` -> `{"artifactDigest": ..., "modelId": ..., "modelVersion": ...}`
for exactly this purpose. Both `/invoke` and the capability-registry read
model (`routes/readiness.py`) had that guarantee available but never
checked it. This module is the ONE place that performs the check, so both
call sites render the same verdict for the same fact rather than each
re-deriving their own comparison.

Fails closed by construction: an unreachable runtime, a non-200 response,
a malformed body, or a body missing `artifactDigest` is
"identity-unverified" and is NEVER treated as a match. A probe never
raises — a failure is data the caller renders honestly, not an exception.

serving-ceiling-exempt: no caller-supplied prompt content — this module's
only runtime request is the bare ``GET /healthz`` identity probe, so the
F01 serving ceiling's traffic-class rule (serving_ceiling.py) has nothing
to classify here. test_serving_ceiling.py enforces the pairing: every
module that resolves a runtime URL either consults
``serving_ceiling.invocation_issues`` or carries this exemption AND never
POSTs a request body to a runtime.
"""

from __future__ import annotations

import os
from typing import Any

import httpx

from model_serving_svc.egress import EgressDenied, check_egress


def runtime_url_for(model_id: str) -> str | None:
    """`AIVO_MODEL_RUNTIME_<MODEL-ID>_URL`, matching invoke.py's naming."""
    env_key = "AIVO_MODEL_RUNTIME_" + model_id.upper().replace("-", "_") + "_URL"
    return os.environ.get(env_key) or None


def runtime_timeout_seconds() -> float:
    raw = os.environ.get("AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS", "").strip()
    try:
        parsed = float(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 30.0


def digest_matches(declared_digest: str, reported_digest: Any) -> bool:
    """Pure comparison — the one fact a mismatch check reduces to. A
    reported value that is not a non-empty string never matches (absence
    of a claim is not agreement with one)."""
    return (
        isinstance(reported_digest, str)
        and bool(reported_digest)
        and reported_digest == declared_digest
    )


async def probe_runtime_identity(
    runtime_url: str, timeout_seconds: float | None = None
) -> tuple[dict[str, Any] | None, str | None]:
    """Best-effort `GET {runtime_url}/healthz`. Returns
    `(identity_body, errorReason)` — exactly one is non-None. Egress policy
    (invariant 13) is enforced here too, before any request is attempted."""
    try:
        check_egress(runtime_url)
    except EgressDenied as exc:
        return None, f"egress-policy-denied:{exc.reason}"
    try:
        async with httpx.AsyncClient(
            timeout=timeout_seconds if timeout_seconds is not None else runtime_timeout_seconds()
        ) as client:
            resp = await client.get(f"{runtime_url.rstrip('/')}/healthz")
    except httpx.HTTPError as exc:
        return None, f"runtime-identity-unreachable:{type(exc).__name__}"
    if resp.status_code != 200:
        return None, f"runtime-identity-unreachable:http_{resp.status_code}"
    try:
        body = resp.json()
    except ValueError:
        return None, "runtime-identity-unreachable:invalid_json"
    if not isinstance(body, dict) or not isinstance(body.get("artifactDigest"), str):
        return None, "runtime-identity-unreachable:missing_artifact_digest"
    return body, None
