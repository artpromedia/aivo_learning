"""Read the same active third_party_ai scope used by the web brain gate.

No positive caching: revocation must affect the next fallback. An unavailable
or incompatible consent store denies egress without blocking owned inference.
"""

import asyncio
import logging
import os
from functools import lru_cache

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
        return any(
            "third_party_ai" in {s.strip() for s in (row[0] or "").split(",")} for row in rows
        )


async def has_third_party_ai_permission(tenant_id: str, learner_id: str) -> bool:
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if not database_url:
        return False
    try:
        async with asyncio.timeout(6):
            return await asyncio.to_thread(_has_scope, database_url, tenant_id, learner_id)
    except Exception as exc:
        logger.warning("third_party_ai_permission_unavailable error_type=%s", type(exc).__name__)
        return False
