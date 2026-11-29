"""Read the same active third_party_ai scope used by the web brain gate.

No positive caching: revocation must affect the next fallback. An unavailable
or incompatible consent store denies egress without blocking owned inference.
"""

import asyncio
import logging
import os
from functools import lru_cache
from urllib.parse import urlsplit, urlunsplit

from ..auth import LOOKUP_CONNECT_TIMEOUT_S, _lookup_engine_url

logger = logging.getLogger("ai-svc.third_party_ai_permission")


@lru_cache(maxsize=1)
def _engine(database_url: str):
    from sqlalchemy import create_engine

    url, options = _lookup_engine_url(database_url)
    return create_engine(
        url,
        pool_pre_ping=True,
        connect_args={
            "connect_timeout": LOOKUP_CONNECT_TIMEOUT_S,
            "options": options,
        },
    )


THIRD_PARTY_AI_SCOPE = "third_party_ai"


def scope_grants_third_party_ai(scope: str | None) -> bool:
    """True when a consent row's comma-separated ``scope`` names third-party AI.

    The one reading of the scope column: the per-request gate below and the
    operator check (``ai_svc.ops.hosted_tenant_consent_check``) both use it.
    """
    return THIRD_PARTY_AI_SCOPE in {s.strip() for s in (scope or "").split(",")}


def _has_scope(database_url: str, tenant_id: str, learner_id: str) -> bool:
    from sqlalchemy import text

    with _engine(database_url).connect() as conn:
        rows = conn.execute(
            text(
                "SELECT scope FROM consents WHERE tenant_id = :tid AND learner_id = :lid "
                "AND status = 'active' AND revoked_at IS NULL"
            ),
            {"tid": tenant_id, "lid": learner_id},
        )
        return any(scope_grants_third_party_ai(row[0]) for row in rows)


def _consent_database_url() -> str:
    """The web consent store the guardian grant is written to.

    Guardian consent lives in the web app's database (``aivo_web`` /
    ``aivo_web_staging``), not ai-svc's own. ``AIVO_CONSENT_DATABASE_NAME``
    swaps the database name of ``DATABASE_URL`` (same host and credentials);
    unset keeps ``DATABASE_URL`` unchanged.
    """
    database_url = os.environ.get("DATABASE_URL", "").strip()
    name = os.environ.get("AIVO_CONSENT_DATABASE_NAME", "").strip()
    if not database_url or not name:
        return database_url
    if not all(ch.isalnum() or ch == "_" for ch in name):
        return ""  # malformed setting fails closed (no consent read, no egress)
    parts = urlsplit(database_url)
    return urlunsplit(parts._replace(path=f"/{name}"))


async def has_third_party_ai_permission(tenant_id: str, learner_id: str) -> bool:
    database_url = _consent_database_url()
    if not database_url:
        return False
    try:
        async with asyncio.timeout(6):
            return await asyncio.to_thread(_has_scope, database_url, tenant_id, learner_id)
    except Exception as exc:
        logger.warning("third_party_ai_permission_unavailable error_type=%s", type(exc).__name__)
        return False
