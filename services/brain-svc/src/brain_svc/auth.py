import logging
import os
import time

import httpx
import jwt
from cryptography.hazmat.primitives.serialization import load_pem_public_key
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from brain_svc.token_audience import check_audience

logger = logging.getLogger("brain-svc.auth")
# auto_error=False so a service-token-only request (no Bearer header) can still
# authenticate via the shared inter-service token below.
security = HTTPBearer(auto_error=False)

IDENTITY_SVC_URL = os.environ.get("IDENTITY_SVC_URL", "http://localhost:3001")

# Shared secret for trusted inter-service calls (e.g. the web-v2 BFF, which has
# already enforced session + role + learner-scope before proxying here). When
# unset, the service-token path is disabled and only user JWTs are accepted.
INTERNAL_SERVICE_TOKEN = os.environ.get("INTERNAL_SERVICE_TOKEN", "")

# TTL cache for the identity-svc signing key (mutated in place, no globals).
_key_cache: dict = {"key": None, "at": 0.0}
CACHE_TTL = 300

class AuthClaims:
    def __init__(self, sub: str, email: str, role: str, tenant_id: str | None = None):
        self.sub = sub
        self.email = email
        self.role = role
        # Tenant the token was minted for; consulted by access_control's
        # cross-tenant guard (CM-22). None on service tokens/legacy JWTs.
        self.tenant_id = tenant_id

def _fetch_public_key():
    now = time.time()
    if _key_cache["key"] and (now - _key_cache["at"]) < CACHE_TTL:
        return _key_cache["key"]
    try:
        resp = httpx.get(f"{IDENTITY_SVC_URL}/api/auth/public-key", timeout=5)
        if resp.status_code == 200:
            data = resp.json()
            pem = data["publicKey"].encode()
            _key_cache["key"] = load_pem_public_key(pem)
            _key_cache["at"] = now
            return _key_cache["key"]
    except Exception as e:
        logger.warning("Failed to fetch public key: %s", e)
        if _key_cache["key"]:
            return _key_cache["key"]
    return None

def require_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> AuthClaims:
    # Trusted inter-service caller: a valid shared service token stands in for a
    # user. The calling service is responsible for its own authz (web-v2's BFF
    # runs requireSession + requireRole + requireLearnerScope before proxying).
    if INTERNAL_SERVICE_TOKEN and x_service_token == INTERNAL_SERVICE_TOKEN:
        return AuthClaims(sub="service", email="", role="service")

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required"
        )

    token = credentials.credentials
    public_key = _fetch_public_key()
    if not public_key:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Cannot verify tokens: identity service unavailable")

    try:
        payload = jwt.decode(
            token,
            public_key,
            algorithms=["RS256"],
            issuer="aivo:identity-svc",
            # Audience is checked explicitly below (accept/enforce rollout).
            options={"verify_aud": False},
        )
        check_audience(payload)
    except jwt.ExpiredSignatureError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired") from e
    except jwt.InvalidTokenError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=f"Invalid token: {e}") from e

    sub = payload.get("sub")
    if not sub:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing subject")

    return AuthClaims(
        sub=sub,
        email=payload.get("email", ""),
        role=payload.get("role", ""),
        tenant_id=payload.get("tenantId") or None,
    )
