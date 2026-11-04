"""
Auth for mastery-svc — identical policy to brain-svc: a trusted inter-service
caller may present the shared ``x-service-token`` (learning-svc, brain-svc),
otherwise a user RS256 JWT verified against identity-svc's public key.

Learner-keyed reads and writes are service-token only (``require_learner_read``
/ ``require_service_caller``): mastery-svc has no browser caller (it is not in
the web BFF registry), every in-repo caller presents ``x-service-token``, and
this service has no relationship tables to decide a user's access to a child.
"""
import hmac
import logging
import os
import time

import httpx
import jwt
from cryptography.hazmat.primitives.serialization import load_pem_public_key
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from mastery_svc.error_envelopes import api_error
from mastery_svc.token_audience import check_audience

logger = logging.getLogger("mastery-svc.auth")
security = HTTPBearer(auto_error=False)

IDENTITY_SVC_URL = os.environ.get("IDENTITY_SVC_URL", "http://localhost:3001")
INTERNAL_SERVICE_TOKEN = os.environ.get("INTERNAL_SERVICE_TOKEN", "")

_cached_public_key = None
_cached_at = 0.0
CACHE_TTL = 300


class AuthClaims:
    def __init__(self, sub: str, email: str, role: str, tenant_id: str | None = None):
        self.sub = sub
        self.email = email
        self.role = role
        # Tenant claim when the JWT carries one (same key brain-svc reads).
        # Service-token callers have none — they assert tenant per request
        # as trusted internal senders.
        self.tenant_id = tenant_id


def _fetch_public_key():
    global _cached_public_key, _cached_at  # noqa: PLW0603 - deliberate process-wide singleton (module cache)
    now = time.time()
    if _cached_public_key and (now - _cached_at) < CACHE_TTL:
        return _cached_public_key
    try:
        resp = httpx.get(f"{IDENTITY_SVC_URL}/api/auth/public-key", timeout=5)
        if resp.status_code == 200:
            pem = resp.json()["publicKey"].encode()
            _cached_public_key = load_pem_public_key(pem)
            _cached_at = now
            return _cached_public_key
    except Exception as e:  # pragma: no cover - network failure path
        logger.warning("Failed to fetch public key: %s", e)
        if _cached_public_key:
            return _cached_public_key
    return None


def _service_token_matches(presented: str | None) -> bool:
    if not INTERNAL_SERVICE_TOKEN or not presented:
        return False
    return hmac.compare_digest(presented.encode(), INTERNAL_SERVICE_TOKEN.encode())


def require_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> AuthClaims:
    if _service_token_matches(x_service_token):
        return AuthClaims(sub="service", email="", role="service")

    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    public_key = _fetch_public_key()
    if not public_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cannot verify tokens: identity service unavailable",
        )
    try:
        payload = jwt.decode(
            credentials.credentials,
            public_key,
            algorithms=["RS256"],
            issuer="aivo:identity-svc",
            # Audience is checked explicitly below (accept/enforce rollout).
            options={"verify_aud": False},
        )
        check_audience(payload)
    except jwt.ExpiredSignatureError as err:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired") from err
    except jwt.InvalidTokenError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=f"Invalid token: {e}") from e

    sub = payload.get("sub")
    if not sub:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing subject")
    role = payload.get("role", "")
    # Service identity comes only from the x-service-token path above; a user
    # JWT claiming it would otherwise pass every role == "service" gate.
    if isinstance(role, str) and role.strip().lower() == "service":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=api_error("forbidden", "service identity requires the service token"),
        )
    return AuthClaims(
        sub=sub,
        email=payload.get("email", ""),
        role=role,
        tenant_id=payload.get("tenantId") or None,
    )


def is_service_caller(claims: AuthClaims) -> bool:
    return getattr(claims, "role", None) == "service"


def require_service_caller(claims: AuthClaims, message: str) -> None:
    """403 (contract envelope) unless the caller presented the service token."""
    if not is_service_caller(claims):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=api_error("forbidden", message))


def require_learner_read(claims: AuthClaims, learner_id: str) -> None:
    """Gate for every learner-keyed mastery read.

    Service-token callers pass. A user JWT is refused (403) whatever its tenant
    or relationship: no browser or service in the repo calls mastery-svc with
    a forwarded user token, and same-tenant membership is never a relationship
    (ADR 0011). If a user-facing caller is ever added, it must go through a
    service that resolves the relationship (learning-svc, family-svc) first.
    """
    if not is_service_caller(claims):
        logger.warning(
            "mastery-svc: user JWT refused on learner read (sub=%s role=%s learner=%s)",
            getattr(claims, "sub", None),
            getattr(claims, "role", None),
            learner_id,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=api_error("forbidden", "learner mastery reads are internal (service token required)"),
        )
