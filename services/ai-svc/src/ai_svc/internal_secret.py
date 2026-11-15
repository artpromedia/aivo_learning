"""Internal service secret a SENDER presents (deferred item X9).

Mirrors ``internalSenderSecret`` / ``isDeployedEnvironment`` in
``packages/security/src/internal-service-token.ts``: the configured env value,
else the PUBLIC dev fallback in local development only, else ``""``. A
deployed service (``NODE_ENV`` or ``ENV`` is ``production`` or ``staging``,
the boot-env contract's production-like set) never presents the public
default, so an unset secret fails the call at the receiver instead of
authenticating with a value anyone can read in the repository. The old
guards checked only ``NODE_ENV == "production"`` (staging sent the dev
token) and some senders had no guard at all.
"""

from __future__ import annotations

import os
from collections.abc import Mapping

_DEPLOYED = frozenset({"production", "staging"})

#: The public dev value each name falls back to in local development.
_DEV_FALLBACK = {
    "INTERNAL_SERVICE_TOKEN": "aivo-internal-dev-token",  # public dev-only value
    "INTERNAL_SERVICE_KEY": "aivo-internal-dev-key",  # public dev-only value
    "INTERNAL_AI_TOKEN": "dev-tutor-svc-internal",  # public dev-only value
}


def is_deployed_environment(env: Mapping[str, str] | None = None) -> bool:
    source = os.environ if env is None else env
    return any(
        (source.get(name) or "").strip().lower() in _DEPLOYED for name in ("NODE_ENV", "ENV")
    )


def internal_sender_secret(name: str, env: Mapping[str, str] | None = None) -> str:
    if name not in _DEV_FALLBACK:
        raise ValueError(f"unknown internal secret name: {name}")
    source = os.environ if env is None else env
    configured = source.get(name) or ""
    if configured:
        return configured
    return "" if is_deployed_environment(source) else _DEV_FALLBACK[name]
