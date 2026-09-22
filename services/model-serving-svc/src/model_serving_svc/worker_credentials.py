"""Worker credentials for standalone (RunPod) training jobs (C02).

A Kubernetes Job proves itself with a projected service-account token
(audience ``model-serving:campaign.run``). A Docker-managed RunPod Pod has
no kubelet, no projected token and no cluster-local DNS — and it must
NEVER hold the RunPod account API key or the platform's static runner
secret. Instead the CONTROL PLANE (this service) issues a narrow, expiring
WORKER CREDENTIAL at claim time:

    workerCredential: { token, expiresAt, audience: "model-serving:campaign.run",
                        campaignId, attempt, runnerId }

The token is ``aw1.<base64url payload>.<base64url HMAC-SHA256>`` keyed by
``MODEL_SERVING_WORKER_CREDENTIAL_KEY`` (control plane only; never mounted
in a training or inference container). The payload binds the campaign id,
the attempt, the runner id, a ``jti`` and ``exp`` (lease seconds x 4,
capped at 6 h). heartbeat / suspend / complete / fail accept EITHER the
``campaign.run`` workload assertion OR a worker credential presented as
``Authorization: AivoWorker <token>`` FOR THAT campaign id and attempt:

  * another campaign's credential            → 403 worker-credential-campaign-mismatch
  * a stale attempt                          → 403 worker-credential-attempt-mismatch
  * another runner id in the body            → 403 worker-credential-runner-mismatch
  * expired / wrong audience / bad signature → 401
  * a jti replayed after complete / fail     → 401 worker-credential-consumed
  * any governance or read route             → 401 (the scheme is not a bearer)

``heartbeat`` answers with a ROTATED credential (fresh jti / exp; the old
one stays valid until its own exp — overlap, so a heartbeat lost in flight
never strands the worker). ``claim`` presented WITH a worker credential is
a TARGETED re-claim of that campaign (restart / resume): it re-validates
the binding, bumps the attempt and reissues. Without the key the claim
still works for Kubernetes callers and answers ``workerCredential: null``
with the reason.

Bootstrap on RunPod: the operator obtains the initial claim through the
control plane (a CLI holding a ``campaign.run`` identity) and passes ONLY
the worker credential into the Pod (RunPod secret reference →
``AIVO_WORKER_CREDENTIAL_FILE``); ``ml/src/aivo_ml/campaign.py`` reads it,
presents it, and writes every rotation back to that file atomically.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, Request

from model_serving_svc import workload_identity as wi
from model_serving_svc.workload_identity import AuthRejected, WorkloadPrincipal

logger = logging.getLogger("model-serving-svc.auth")

WORKER_CREDENTIAL_KEY_ENV = "MODEL_SERVING_WORKER_CREDENTIAL_KEY"
WORKER_AUDIENCE = "model-serving:campaign.run"
WORKER_SCHEME = "AivoWorker"
#: Replay-store namespace for consumed worker jtis (never a real issuer).
WORKER_ISSUER = "aivo:model-serving:worker-credential"
TOKEN_VERSION = "aw1"  # noqa: S105 — a format tag, not a secret
MAX_WORKER_TTL_SECONDS = 6 * 3600
LEASE_MULTIPLIER = 4
MIN_KEY_BYTES = 16
MAX_TOKEN_BYTES = 4096
KEY_UNCONFIGURED = "worker-credential-key-unconfigured"


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _unb64(segment: str) -> bytes:
    if not segment or any(
        c not in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" for c in segment
    ):
        raise ValueError("not base64url")
    return base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4))


def credential_key(env: Mapping[str, str] | None = None) -> bytes | None:
    """The HMAC key, or ``None`` when unconfigured / too short (a short key is
    treated as absent — the claim then says so, rather than minting weak
    credentials)."""
    source = os.environ if env is None else env
    raw = source.get(WORKER_CREDENTIAL_KEY_ENV, "").strip()
    if len(raw.encode("utf-8")) < MIN_KEY_BYTES:
        return None
    return raw.encode("utf-8")


def worker_ttl_seconds(lease_seconds: int) -> int:
    return max(60, min(int(lease_seconds) * LEASE_MULTIPLIER, MAX_WORKER_TTL_SECONDS))


@dataclass(frozen=True)
class WorkerCredential:
    campaign_id: str
    attempt: int
    runner_id: str
    jti: str
    issued_at: float
    expires_at: float
    audience: str = WORKER_AUDIENCE

    def document(self, token: str) -> dict[str, Any]:
        """The wire shape the claim / heartbeat responses carry."""
        return {
            "token": token,
            "expiresAt": datetime.fromtimestamp(self.expires_at, tz=UTC).isoformat(),
            "audience": self.audience,
            "campaignId": self.campaign_id,
            "attempt": self.attempt,
            "runnerId": self.runner_id,
        }


def _signature(key: bytes, payload_b64: str) -> str:
    return _b64(
        hmac.new(key, f"{TOKEN_VERSION}.{payload_b64}".encode("ascii"), hashlib.sha256).digest()
    )


def mint_worker_credential(
    key: bytes,
    *,
    campaign_id: str,
    attempt: int,
    runner_id: str,
    lease_seconds: int,
    now: float | None = None,
) -> tuple[str, WorkerCredential]:
    issued = time.time() if now is None else now
    cred = WorkerCredential(
        campaign_id=str(campaign_id),
        attempt=int(attempt),
        runner_id=str(runner_id),
        jti=secrets.token_urlsafe(24),
        issued_at=float(int(issued)),
        expires_at=float(int(issued) + worker_ttl_seconds(lease_seconds)),
    )
    payload = {
        "aud": cred.audience,
        "cid": cred.campaign_id,
        "att": cred.attempt,
        "rid": cred.runner_id,
        "jti": cred.jti,
        "iat": int(cred.issued_at),
        "exp": int(cred.expires_at),
    }
    payload_b64 = _b64(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8"))
    return f"{TOKEN_VERSION}.{payload_b64}.{_signature(key, payload_b64)}", cred


def parse_worker_credential(
    token: str, key: bytes, *, now: float, clock_skew_seconds: int = wi.DEFAULT_CLOCK_SKEW_SECONDS
) -> WorkerCredential:
    """Signature → audience → time window → shape. Raises :class:`AuthRejected`."""
    if len(token.encode("utf-8", "replace")) > MAX_TOKEN_BYTES:
        raise AuthRejected(401, "worker-credential-malformed", "token too large")
    parts = token.split(".")
    if len(parts) != 3 or parts[0] != TOKEN_VERSION or not parts[1] or not parts[2]:
        raise AuthRejected(401, "worker-credential-malformed")
    _, payload_b64, signature_b64 = parts
    if not hmac.compare_digest(_signature(key, payload_b64), signature_b64):
        raise AuthRejected(401, "worker-credential-signature-invalid")
    try:
        payload = json.loads(_unb64(payload_b64))
    except (ValueError, UnicodeDecodeError):
        raise AuthRejected(401, "worker-credential-malformed", "undecodable payload") from None
    if not isinstance(payload, dict):
        raise AuthRejected(401, "worker-credential-malformed", "payload is not an object")
    if payload.get("aud") != WORKER_AUDIENCE:
        raise AuthRejected(
            401, "worker-credential-audience", "not a campaign.run worker credential"
        )
    exp, iat = payload.get("exp"), payload.get("iat")
    if not isinstance(exp, int) or not isinstance(iat, int) or isinstance(exp, bool):
        raise AuthRejected(401, "worker-credential-malformed", "exp/iat must be integers")
    if now > exp + clock_skew_seconds:
        raise AuthRejected(401, "worker-credential-expired")
    if iat > now + clock_skew_seconds:
        raise AuthRejected(401, "worker-credential-issued-in-future")
    cid, att, rid, jti = (
        payload.get("cid"),
        payload.get("att"),
        payload.get("rid"),
        payload.get("jti"),
    )
    if (
        not isinstance(cid, str)
        or not cid
        or not isinstance(att, int)
        or isinstance(att, bool)
        or not isinstance(rid, str)
        or not rid
        or not isinstance(jti, str)
        or not jti
    ):
        raise AuthRejected(401, "worker-credential-malformed", "binding claims missing")
    return WorkerCredential(
        campaign_id=cid,
        attempt=att,
        runner_id=rid,
        jti=jti,
        issued_at=float(iat),
        expires_at=float(exp),
    )


# ── Principal + FastAPI dependency ────────────────────────────────────────


@dataclass(frozen=True)
class RunnerPrincipal:
    """Who is speaking the runner protocol: a ``campaign.run`` workload or a
    worker credential bound to one campaign attempt."""

    kind: str  # workload | worker-credential
    subject: str
    request_id: str
    workload: WorkloadPrincipal | None = None
    credential: WorkerCredential | None = None

    @property
    def bound_campaign_id(self) -> str | None:
        return self.credential.campaign_id if self.credential else None

    def audit(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "kind": self.kind,
            "subject": self.subject,
            "requestId": self.request_id,
        }
        if self.credential is not None:
            out.update(
                {
                    "campaignId": self.credential.campaign_id,
                    "attempt": self.credential.attempt,
                    "runnerId": self.credential.runner_id,
                    "jtiDigest": wi._jti_digest(self.credential.jti),
                }
            )
        return out

    def event_details(self, extra: Mapping[str, Any] | None = None) -> dict[str, Any]:
        details: dict[str, Any] = {
            "executingRunner": self.subject,
            "runnerCredential": self.kind,
            "attempt": self.credential.attempt if self.credential else None,
        }
        if extra:
            details.update(extra)
        return details


def _worker_token(headers: Mapping[str, str]) -> str | None:
    raw = headers.get(wi.AUTHORIZATION_HEADER)
    if not isinstance(raw, str):
        return None
    parts = raw.strip().split(None, 1)
    if len(parts) == 2 and parts[0].lower() == WORKER_SCHEME.lower():
        return parts[1].strip() or None
    return None


def _audit(outcome: str, *, reason: str, route: str, request_id: str, **fields: Any) -> None:
    record = {
        "event": "worker_credential_decision",
        "outcome": outcome,
        "reason": reason,
        "route": route,
        "requestId": request_id,
        **fields,
    }
    line = json.dumps(record, sort_keys=True)
    (logger.info if outcome == "accepted" else logger.warning)(line)


def authorize_runner(
    request: Request,
    *,
    env: Mapping[str, str] | None = None,
    now: float | None = None,
    state: wi.IdentityState | None = None,
) -> RunnerPrincipal:
    """Either credential kind. Raises :class:`AuthRejected`."""
    source = os.environ if env is None else env
    current = time.time() if now is None else now
    verifier_state = state if state is not None else wi.get_state()
    route = f"{request.method} {request.url.path}"
    headers = {str(k).lower(): str(v) for k, v in request.headers.items()}
    request_id = (headers.get(wi.REQUEST_ID_HEADER, "").strip() or "")[:128]
    token = _worker_token(headers)
    if token is None:
        principal = wi.authorize(
            request.headers,
            ("campaign.run",),
            env=source,
            now=current,
            state=verifier_state,
            route=route,
        )
        return RunnerPrincipal(
            kind="workload",
            subject=principal.subject,
            request_id=principal.request_id,
            workload=principal,
        )
    request_id = request_id or secrets.token_hex(16)

    def reject(exc: AuthRejected, **fields: Any) -> AuthRejected:
        _audit(
            "rejected",
            reason=exc.reason,
            route=route,
            request_id=request_id,
            kind="worker-credential",
            **fields,
        )
        return exc

    key = credential_key(source)
    if key is None:
        raise reject(
            AuthRejected(
                503,
                KEY_UNCONFIGURED,
                f"{WORKER_CREDENTIAL_KEY_ENV} is not configured on this gateway",
            )
        )
    skew = wi.DEFAULT_CLOCK_SKEW_SECONDS
    try:
        trust = verifier_state.trust(source, now) if wi.trust_configured(source) else None
    except wi.TrustConfigError:
        trust = None
    if trust is not None:
        skew = trust.clock_skew_seconds
    try:
        cred = parse_worker_credential(token, key, now=current, clock_skew_seconds=skew)
    except AuthRejected as exc:
        raise reject(exc) from None
    fields = {
        "campaignId": cred.campaign_id,
        "attempt": cred.attempt,
        "runnerId": cred.runner_id,
        "jtiDigest": wi._jti_digest(cred.jti),
    }
    path_campaign = request.path_params.get("campaign_id")
    if isinstance(path_campaign, str) and path_campaign != cred.campaign_id:
        raise reject(
            AuthRejected(
                403,
                "worker-credential-campaign-mismatch",
                "credential is bound to another campaign",
            ),
            **fields,
        )
    consumed = verifier_state.replay.is_consumed(WORKER_ISSUER, cred.jti, current)
    if consumed == "consumed":
        raise reject(
            AuthRejected(
                401, "worker-credential-consumed", "credential was retired by complete/fail"
            ),
            **fields,
        )
    if consumed is not None:
        raise reject(
            AuthRejected(503, consumed, "the consumed-credential store is not usable"), **fields
        )
    principal = RunnerPrincipal(
        kind="worker-credential",
        subject=f"worker:{cred.runner_id}",
        request_id=request_id,
        credential=cred,
    )
    _audit(
        "accepted",
        reason="worker-credential",
        route=route,
        request_id=request_id,
        kind="worker-credential",
        **fields,
    )
    return principal


def require_runner_credential(request: Request) -> RunnerPrincipal:
    """FastAPI dependency for the runner protocol (plain ``def``: threadpool,
    like ``require_scope``)."""
    try:
        return authorize_runner(request)
    except AuthRejected as exc:
        raise HTTPException(status_code=exc.status, detail=exc.detail()) from None


def require_runner_id(body: Mapping[str, Any], principal: RunnerPrincipal) -> str:
    """The runner id a protocol call speaks for. A worker credential pins it."""
    runner_id = str(body.get("runnerId") or "")
    if principal.credential is not None:
        if runner_id and runner_id != principal.credential.runner_id:
            raise HTTPException(
                status_code=403,
                detail=AuthRejected(
                    403,
                    "worker-credential-runner-mismatch",
                    "body runnerId is not the credential's runner",
                ).detail(),
            )
        return principal.credential.runner_id
    return runner_id


def require_attempt(principal: RunnerPrincipal, current_attempt: Any) -> None:
    """A worker credential is valid for ONE attempt; a stale one is refused."""
    if principal.credential is None:
        return
    if int(current_attempt or 0) != principal.credential.attempt:
        raise HTTPException(
            status_code=403,
            detail=AuthRejected(
                403,
                "worker-credential-attempt-mismatch",
                f"credential attempt {principal.credential.attempt} != campaign attempt {current_attempt}",
            ).detail(),
        )


def consume(
    principal: RunnerPrincipal, *, now: float | None = None, state: wi.IdentityState | None = None
) -> None:
    """Retire a worker credential after complete / fail (single use from here on)."""
    if principal.credential is None:
        return
    verifier_state = state if state is not None else wi.get_state()
    current = time.time() if now is None else now
    cred = principal.credential
    verifier_state.replay.check_and_record(
        WORKER_ISSUER,
        cred.jti,
        cred.expires_at + wi.DEFAULT_CLOCK_SKEW_SECONDS,
        current,
        scope="campaign.run",
        subject=f"worker:{cred.runner_id}",
    )


def issue(
    *,
    campaign_id: str,
    attempt: int,
    runner_id: str,
    lease_seconds: int,
    env: Mapping[str, str] | None = None,
    now: float | None = None,
) -> tuple[dict[str, Any] | None, str | None]:
    """``(workerCredential document, None)`` or ``(None, reason)`` when the
    control plane holds no key. Never logs the token."""
    key = credential_key(env)
    if key is None:
        return None, KEY_UNCONFIGURED
    token, cred = mint_worker_credential(
        key,
        campaign_id=campaign_id,
        attempt=attempt,
        runner_id=runner_id,
        lease_seconds=lease_seconds,
        now=now,
    )
    return cred.document(token), None
