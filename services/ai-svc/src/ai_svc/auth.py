"""JWT-bearer authentication for ai-svc routes.

Mirrors the contract used by `@aivo/security` (RS256, issuer
`aivo:identity-svc`) and the existing pattern in
`services/brain-svc/src/brain_svc/auth.py`. The public key is fetched from
identity-svc on first use and cached for five minutes.
"""

from __future__ import annotations

import hmac
import logging
import os
import re
import time
from dataclasses import dataclass
from typing import Protocol

import httpx
import jwt
from cryptography.hazmat.primitives.serialization import load_pem_public_key
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ai_svc.token_audience import check_audience

logger = logging.getLogger("ai-svc.auth")

IDENTITY_SVC_URL = os.environ.get("IDENTITY_SVC_URL", "http://localhost:3001")
JWT_ISSUER = "aivo:identity-svc"
PUBLIC_KEY_TTL_S = 300

# auto_error=False so we can return our own 401 body shape and message
# instead of FastAPI's default "Not authenticated".
_security = HTTPBearer(auto_error=False)

_cached_public_key = None
_cached_at: float = 0.0


class AuthClaims:
    __slots__ = ("email", "learner_id", "name", "role", "sub", "tenant_id")

    def __init__(
        self,
        sub: str,
        email: str = "",
        role: str = "",
        tenant_id: str = "",
        name: str = "",
        learner_id: str = "",
    ) -> None:
        self.sub = sub
        self.email = email
        self.role = role
        self.tenant_id = tenant_id
        self.name = name
        # identity-svc mints ``learnerId`` for PIN-login learner sessions
        # (sub = users.id, learnerId = learners.id). Empty otherwise.
        self.learner_id = learner_id


def _fetch_public_key():
    global _cached_public_key, _cached_at  # noqa: PLW0603 - deliberate process-wide singleton (module cache)
    now = time.time()
    if _cached_public_key and (now - _cached_at) < PUBLIC_KEY_TTL_S:
        return _cached_public_key
    try:
        resp = httpx.get(f"{IDENTITY_SVC_URL}/api/auth/public-key", timeout=5)
        if resp.status_code == 200:
            pem = resp.json()["publicKey"].encode()
            _cached_public_key = load_pem_public_key(pem)
            _cached_at = now
            return _cached_public_key
    except Exception as exc:
        logger.warning("Failed to fetch JWT public key: %s", exc)
    # Stale cache is better than a hard 503 mid-rollout of identity-svc.
    return _cached_public_key


def require_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(_security),
) -> AuthClaims:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )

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
            issuer=JWT_ISSUER,
            # Audience is checked explicitly below (accept/enforce rollout).
            options={"verify_aud": False},
        )
        check_audience(payload)
    except jwt.ExpiredSignatureError as err:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired",
            headers={"WWW-Authenticate": 'Bearer error="invalid_token"'},
        ) from err
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid token: {exc}",
            headers={"WWW-Authenticate": 'Bearer error="invalid_token"'},
        ) from exc

    sub = payload.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing subject claim",
        )

    return AuthClaims(
        sub=str(sub),
        email=str(payload.get("email", "")),
        role=str(payload.get("role", "")),
        tenant_id=str(payload.get("tenantId", "")),
        name=str(payload.get("name", "")),
        learner_id=str(payload.get("learnerId", "") or ""),
    )


# ── CC-10: verified learner scope (tenant + relationship), never client-asserted ──
#
# Budget-attributed, learner-scoped endpoints (baseline images) must derive
# the tenant and the learner from (a) the verified bearer claims and (b) a
# relationship lookup against the authoritative tables — the same union the
# canonical resolver ``packages/db/src/learner-access.ts`` uses:
#
#   self          ``learners.user_id`` = the token's ``sub`` (or the
#                 ``learnerId`` claim identity-svc mints for PIN-login
#                 learner sessions)
#   parent        ``learners.parent_id`` (primary guardian) OR an
#                 ACCEPTED/ACTIVE ``learner_parents`` seat (co-parents are
#                 guardians in the canonical seat ledger)
#   teacher / caregiver / therapist
#                 an ACCEPTED legacy collaboration link
#   access_grant  an ACCEPTED ``learner_access_grants`` row
#   caseload      an ``active`` ``caseload_assignments`` row
#   platform_admin
#                 the PLATFORM_ADMIN role claim
#
# Every relationship row must carry the LEARNER's ``tenant_id`` (the SQL
# joins each table on it), the learner's tenant comes from
# ``learners.tenant_id`` (never a header/query), and a tenant-bearing caller
# must match it (CM-22: a relationship row never bridges tenants — not even
# a row whose own ``tenant_id`` was written wrongly). Everything fails
# closed: unknown learner, no relationship, lookup outage, non-UUID ids.
# ``RELATIONSHIP_SCHEMA`` names every table/column the SQL depends on so a
# schema-drift test can tie it to ``packages/db/src/schema``.

_UUID_RE = re.compile(
    r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
)

RELATIONSHIP_KINDS: tuple[str, ...] = (
    "platform_admin",
    "self",
    "parent",
    "teacher",
    "caregiver",
    "therapist",
    "access_grant",
    "caseload",
)


def is_uuid(value: str | None) -> bool:
    return bool(value) and bool(_UUID_RE.match(str(value)))


@dataclass(frozen=True)
class LearnerScope:
    """A verified (tenant, learner, actor, relationship) tuple."""

    tenant_id: str
    learner_id: str
    actor_sub: str
    actor_role: str
    relationship: str


class RelationshipLookup(Protocol):
    """The two authoritative reads the scope resolution needs."""

    def learner_tenant(self, learner_id: str) -> str | None:
        """``learners.tenant_id`` for the learner, or None when unknown."""
        ...

    def relationship(self, learner_id: str, user_sub: str) -> str | None:
        """The relationship kind granting ``user_sub`` access, or None."""
        ...


class RelationshipLookupUnavailable(RuntimeError):
    """The authoritative store could not be consulted — refuse, never guess."""


#: ``(kind, table, user column, status column, granting statuses)`` for
#: every relationship table the lookup consults. Each table also carries
#: ``learner_id`` and ``tenant_id`` (joined against the learner's own row).
RELATIONSHIP_TABLES: tuple[tuple[str, str, str, str, tuple[str, ...]], ...] = (
    ("parent", "learner_parents", "user_id", "status", ("ACCEPTED", "ACTIVE")),
    ("teacher", "learner_teachers", "teacher_user_id", "status", ("ACCEPTED",)),
    ("caregiver", "learner_caregivers", "caregiver_user_id", "status", ("ACCEPTED",)),
    ("therapist", "learner_therapists", "therapist_user_id", "status", ("ACCEPTED",)),
    ("access_grant", "learner_access_grants", "user_id", "status", ("ACCEPTED",)),
    ("caseload", "caseload_assignments", "therapist_user_id", "status", ("active",)),
)

#: Every table → columns the relationship SQL reads (schema-drift tripwire).
RELATIONSHIP_SCHEMA: dict[str, tuple[str, ...]] = {
    "learners": ("id", "tenant_id", "user_id", "parent_id"),
    **{
        table: ("learner_id", "tenant_id", user_column, status_column)
        for _kind, table, user_column, status_column, _statuses in RELATIONSHIP_TABLES
    },
}


def _build_relationship_sql() -> str:
    """The relationship union, generated from ``RELATIONSHIP_TABLES``.

    Only identifiers and status literals from the constants above are
    interpolated (never request data — ``:lid``/``:uid`` are bound
    parameters). Each relationship branch joins the learner's own row so a
    row whose ``tenant_id`` differs from the learner's tenant grants nothing.
    """
    branches = [
        "SELECT 'self' AS kind, 0 AS rank FROM target WHERE user_id = :uid",
        "SELECT 'parent', 1 FROM target WHERE parent_id = :uid",
    ]
    for rank, (kind, table, user_column, status_column, statuses) in enumerate(
        RELATIONSHIP_TABLES, start=2
    ):
        accepted = ", ".join(f"'{status}'" for status in statuses)
        # S608: identifiers and status literals come from the module constants
        # above; request data only ever travels through the bound parameters.
        branches.append(
            f"SELECT '{kind}', {rank} FROM {table} rel"  # noqa: S608
            " JOIN target t ON rel.learner_id = t.id AND rel.tenant_id = t.tenant_id"
            f" WHERE rel.{user_column} = :uid AND rel.{status_column} IN ({accepted})"
        )
    return (
        "WITH target AS ("  # noqa: S608
        "SELECT id, tenant_id, user_id, parent_id FROM learners WHERE id = :lid"
        ") SELECT kind FROM (" + " UNION ALL ".join(branches) + ") rel ORDER BY rank LIMIT 1"
    )


_RELATIONSHIP_SQL = _build_relationship_sql()


#: Bounds on the authoritative lookup: a stalled database must become the
#: documented 503 quickly, not a hung request (the route runs the lookup off
#: the event loop, so the process keeps serving meanwhile).
LOOKUP_CONNECT_TIMEOUT_S = 5
LOOKUP_STATEMENT_TIMEOUT_MS = 5000


def _lookup_engine_url(database_url: str) -> tuple[str, str]:
    """``(sqlalchemy url without its libpq options, merged libpq options)``.

    ``DATABASE_URL`` may itself carry ``?options=-csearch_path=…``; those are
    kept and the statement timeout is appended, so neither overrides the
    other.
    """
    from sqlalchemy.engine import make_url

    url = database_url
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    parsed = make_url(url)
    query = dict(parsed.query)
    given = query.pop("options", "")
    given_text = " ".join(given) if isinstance(given, tuple) else str(given or "")
    options = f"{given_text} -c statement_timeout={LOOKUP_STATEMENT_TIMEOUT_MS}".strip()
    return parsed.set(query=query).render_as_string(hide_password=False), options


class SqlRelationshipLookup:
    """DATABASE_URL-backed lookup over the shared schema (sqlalchemy core)."""

    def __init__(self, database_url: str) -> None:
        from sqlalchemy import create_engine

        url, options = _lookup_engine_url(database_url)
        self._engine = create_engine(
            url,
            pool_pre_ping=True,
            connect_args={"connect_timeout": LOOKUP_CONNECT_TIMEOUT_S, "options": options},
        )

    def learner_tenant(self, learner_id: str) -> str | None:
        from sqlalchemy import text as sql_text

        try:
            with self._engine.connect() as conn:
                row = conn.execute(
                    sql_text("SELECT tenant_id FROM learners WHERE id = :lid"),
                    {"lid": learner_id},
                ).first()
        except Exception as exc:
            raise RelationshipLookupUnavailable(type(exc).__name__) from exc
        if row is None or row[0] is None:
            return None
        return str(row[0])

    def relationship(self, learner_id: str, user_sub: str) -> str | None:
        from sqlalchemy import text as sql_text

        try:
            with self._engine.connect() as conn:
                row = conn.execute(
                    sql_text(_RELATIONSHIP_SQL), {"lid": learner_id, "uid": user_sub}
                ).first()
        except Exception as exc:
            raise RelationshipLookupUnavailable(type(exc).__name__) from exc
        return str(row[0]) if row is not None else None


_lookup_state: dict[str, RelationshipLookup | None] = {"lookup": None}


def get_relationship_lookup() -> RelationshipLookup:
    """FastAPI dependency: the process-wide lookup, or a 503 when none can exist.

    Tests override this dependency with an in-memory fake; production
    requires ``DATABASE_URL``. There is no "trust the caller" fallback.
    """
    lookup = _lookup_state["lookup"]
    if lookup is None:
        url = os.environ.get("DATABASE_URL", "")
        if not url:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "relationship-lookup-unavailable",
                    "message": "DATABASE_URL not configured; learner scope cannot be verified",
                    "retryable": True,
                },
            )
        lookup = SqlRelationshipLookup(url)
        _lookup_state["lookup"] = lookup
    return lookup


def reset_relationship_lookup() -> None:
    """Drop the cached lookup (tests / credential rotation)."""
    _lookup_state["lookup"] = None


def _denied(code: str, message: str, http_status: int = status.HTTP_403_FORBIDDEN) -> HTTPException:
    return HTTPException(
        status_code=http_status,
        detail={"code": code, "message": message, "retryable": False},
    )


def resolve_learner_scope(
    claims: AuthClaims, learner_id: str | None, lookup: RelationshipLookup
) -> LearnerScope:
    """Verify the caller may act for ``learner_id`` and return the scope.

    The tenant in the returned scope is the LEARNER's tenant from the
    authoritative table — the only value budget attribution and cache
    scoping may use.
    """
    target = (learner_id or "").strip() or claims.learner_id or ""
    if not target:
        raise _denied("learner-required", "a learner id is required", status.HTTP_400_BAD_REQUEST)
    if not is_uuid(target):
        raise _denied("learner-invalid", "learner id is not a UUID", status.HTTP_400_BAD_REQUEST)

    try:
        learner_tenant = lookup.learner_tenant(target)
    except RelationshipLookupUnavailable as exc:
        raise _denied(
            "relationship-lookup-unavailable",
            f"learner scope cannot be verified: {exc}",
            status.HTTP_503_SERVICE_UNAVAILABLE,
        ) from exc
    if not learner_tenant:
        # Unknown learner or a learner without a tenant: identical refusal —
        # the response must not distinguish "no such learner" from "not yours".
        raise _denied("learner-access-denied", "not authorized for this learner")
    if claims.tenant_id and claims.tenant_id != learner_tenant:
        raise _denied("tenant-scope-violation", "not authorized for this learner")

    relationship: str | None
    if claims.role == "PLATFORM_ADMIN":
        relationship = "platform_admin"
    elif claims.learner_id and claims.learner_id == target:
        relationship = "self"  # identity-svc-minted PIN-login claim
    elif not is_uuid(claims.sub):
        relationship = None
    else:
        # ``self`` for a learner's own user account (``learners.user_id``),
        # every other kind from the relationship tables. A ``sub`` that merely
        # equals the learner id is NOT a relationship (users.id ≠ learners.id).
        try:
            relationship = lookup.relationship(target, claims.sub)
        except RelationshipLookupUnavailable as exc:
            raise _denied(
                "relationship-lookup-unavailable",
                f"learner scope cannot be verified: {exc}",
                status.HTTP_503_SERVICE_UNAVAILABLE,
            ) from exc
    if relationship not in RELATIONSHIP_KINDS:
        raise _denied("learner-access-denied", "not authorized for this learner")
    return LearnerScope(
        tenant_id=learner_tenant,
        learner_id=target,
        actor_sub=claims.sub,
        actor_role=claims.role,
        relationship=relationship,
    )


def resolve_service_learner_scope(
    tenant_id: str | None, learner_id: str | None, lookup: RelationshipLookup, caller: str
) -> LearnerScope:
    """Internal-service path: the calling service asserts (tenant, learner)
    under the shared service credential; the learner∈tenant fact is STILL
    verified against the authoritative table. Fails closed on mismatch."""
    tenant = (tenant_id or "").strip()
    learner = (learner_id or "").strip()
    if not tenant or not learner:
        raise _denied(
            "scope-required",
            "x-tenant-id and x-learner-id are required",
            status.HTTP_400_BAD_REQUEST,
        )
    if not is_uuid(learner):
        raise _denied("learner-invalid", "learner id is not a UUID", status.HTTP_400_BAD_REQUEST)
    try:
        learner_tenant = lookup.learner_tenant(learner)
    except RelationshipLookupUnavailable as exc:
        raise _denied(
            "relationship-lookup-unavailable",
            f"learner scope cannot be verified: {exc}",
            status.HTTP_503_SERVICE_UNAVAILABLE,
        ) from exc
    if not learner_tenant or learner_tenant != tenant:
        raise _denied("tenant-scope-violation", "learner does not belong to the asserted tenant")
    return LearnerScope(
        tenant_id=learner_tenant,
        learner_id=learner,
        actor_sub=f"service:{caller}",
        actor_role="service",
        relationship="service",
    )


def _internal_service_token() -> str | None:
    """``INTERNAL_AI_TOKEN`` (the X-Internal-Auth secret shared with the BFFs).

    Fail-closed in production: unset means every internal request is
    refused rather than accepting the predictable development default.
    """
    token = os.environ.get("INTERNAL_AI_TOKEN")
    if token:
        return token
    if os.environ.get("NODE_ENV", "development") == "production":
        return None
    return "dev-tutor-svc-internal"


def require_internal_service(
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
    x_internal_service: str | None = Header(default=None, alias="X-Internal-Service"),
) -> str:
    """FastAPI dependency for service-to-service routes; returns the caller label."""
    expected = _internal_service_token()
    if (
        expected is None
        or x_internal_auth is None
        or not hmac.compare_digest(x_internal_auth, expected)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid internal auth token"
        )
    caller = (x_internal_service or "internal").strip()[:40]
    return re.sub(r"[^A-Za-z0-9_-]", "", caller) or "internal"
