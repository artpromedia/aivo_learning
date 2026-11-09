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

C09 aligns the probe with the canonical ingress / balancer DTO
(ml/runtime/ingress.py, infra/runpod/balancer/balancer.py): the top-level
`artifactDigest` is the VERIFIED served digest, `readiness.ready` says
whether the replica set is qualified for traffic (a 200 with `ready:
false` is not an identity), and the hop carries the runtime token
`AIVO_MODEL_RUNTIME_<MODEL-ID>_TOKEN` (`x-aivo-runtime-token`) when the
operator configured one — resolved by the URL the caller is about to dial,
so the shadow URL's own token (`AIVO_MODEL_SHADOW_RUNTIME_<ID>_TOKEN`) is
used on the shadow hop.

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

#: The C09 hop headers (twin of ml/runtime/smoke.py).
RUNTIME_TOKEN_HEADER = "x-aivo-runtime-token"  # noqa: S105 — a header NAME
REQUEST_ID_HEADER = "x-aivo-request-id"
DEADLINE_HEADER = "x-aivo-deadline-ms"
#: Deployment stages in rank order (twin of contracts.DEPLOYMENT_STAGES,
#: repeated so this module keeps its single dependency on egress).
STAGE_ORDER: tuple[str, ...] = ("offline", "shadow", "staging", "canary", "production")


def _env_id(model_id: str) -> str:
    return model_id.upper().replace("-", "_")


def runtime_url_for(model_id: str) -> str | None:
    """`AIVO_MODEL_RUNTIME_<MODEL-ID>_URL`, matching invoke.py's naming."""
    env_key = "AIVO_MODEL_RUNTIME_" + _env_id(model_id) + "_URL"
    return os.environ.get(env_key) or None


def runtime_token_for(model_id: str, *, shadow: bool = False) -> str | None:
    """`AIVO_MODEL_RUNTIME_<MODEL-ID>_TOKEN` (or the shadow twin, falling
    back to the primary) — the value is sent, never logged."""
    prefix = "AIVO_MODEL_SHADOW_RUNTIME_" if shadow else "AIVO_MODEL_RUNTIME_"
    token = os.environ.get(prefix + _env_id(model_id) + "_TOKEN", "").strip()
    if not token and shadow:
        token = os.environ.get("AIVO_MODEL_RUNTIME_" + _env_id(model_id) + "_TOKEN", "").strip()
    return token or None


def runtime_token_for_url(runtime_url: str) -> str | None:
    """The token configured for the runtime URL the caller is about to
    dial: the `_URL` entry whose value equals the URL names the model (and
    whether it is the shadow lane); its `_TOKEN` twin is the credential."""
    wanted = runtime_url.rstrip("/")
    for name, value in os.environ.items():
        if not name.endswith("_URL") or value.rstrip("/") != wanted:
            continue
        for prefix, shadow in (
            ("AIVO_MODEL_SHADOW_RUNTIME_", True),
            ("AIVO_MODEL_RUNTIME_", False),
        ):
            if name.startswith(prefix):
                model_key = name[len(prefix) : -len("_URL")]
                return runtime_token_for(model_key.lower().replace("_", "-"), shadow=shadow)
    return None


def runtime_headers(runtime_url: str, *, timeout_seconds: float | None = None) -> dict[str, str]:
    """Every hop leaving the gateway: correlation id, the remaining budget,
    and the runtime token when one is configured for this URL."""
    import uuid

    headers = {REQUEST_ID_HEADER: uuid.uuid4().hex}
    if timeout_seconds is not None and timeout_seconds > 0:
        headers[DEADLINE_HEADER] = str(max(1, int(timeout_seconds * 1000)))
    token = runtime_token_for_url(runtime_url)
    if token:
        headers[RUNTIME_TOKEN_HEADER] = token
    return headers


def stage_rank(stage: Any) -> int | None:
    return STAGE_ORDER.index(stage) if isinstance(stage, str) and stage in STAGE_ORDER else None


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
    timeout = timeout_seconds if timeout_seconds is not None else runtime_timeout_seconds()
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get(
                f"{runtime_url.rstrip('/')}/healthz",
                headers=runtime_headers(runtime_url, timeout_seconds=timeout),
            )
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
    readiness = body.get("readiness")
    if isinstance(readiness, dict) and readiness.get("ready") is False:
        # C09: the aligned DTO says the replica set is not qualified for
        # traffic — a 200 that says so is not an identity to attest.
        return None, "runtime-not-ready"
    return body, None
