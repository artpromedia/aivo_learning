"""Whether model-serving-svc serves FastAPI's interactive API docs (deferred item X11).

FastAPI serves ``/docs`` (Swagger UI), ``/redoc`` and ``/openapi.json`` by
default, with no authentication: the full route map of the service, which
is reconnaissance material. This module applies the rule every Fastify
service follows (``packages/security/src/api-docs.ts``, tutor-svc's rule):

    NODE_ENV development / test   served
    staging                       not served unless <SERVICE>_DOCS_ENABLED=1
    production                    never served; <SERVICE>_DOCS_ENABLED=1 is refused
                                  (raises at boot) so it cannot look like it worked
    anything else                 (NODE_ENV unset, empty or unknown) not served
                                  unless <SERVICE>_DOCS_ENABLED=1: an environment that does
                                  not say what it is fails closed, like staging

NODE_ENV and ENV are read the way boot-env reads them and the stricter answer
wins: a pod that says "production" under either name is production.

Only the HTTP routes are switched off. ``app.openapi()`` still builds the
document in process, so tests and tooling that read the schema keep working.
This file is vendored identically into every FastAPI service under
``services/`` apart from ``SERVICE``; packages/security/tests/api-docs.test.ts
checks that.
"""

from __future__ import annotations

import os
import re
from collections.abc import Mapping
from typing import Any

SERVICE = "model-serving-svc"


class ApiDocsConfigError(RuntimeError):
    """The one contradictory configuration: the docs opt-in set in production."""


def _tier(env: Mapping[str, str]) -> str:
    node_env = (env.get("NODE_ENV") or "").strip().lower()
    env_name = (env.get("ENV") or "").strip().lower()
    if "production" in (node_env, env_name):
        return "production"
    if "staging" in (node_env, env_name):
        return "staging"
    if node_env in ("development", "test"):
        return "local"
    return "unknown"


def api_docs_opt_in_env(service: str = SERVICE) -> str:
    """The opt-in variable, e.g. ``ai-svc`` -> ``AI_SVC_DOCS_ENABLED``."""
    name = re.sub(r"[^A-Z0-9]+", "_", service.strip().upper())
    if not name:
        raise ApiDocsConfigError("api_docs_opt_in_env: a service name is required")
    return f"{name}_DOCS_ENABLED"


def api_docs_enabled(service: str = SERVICE, env: Mapping[str, str] | None = None) -> bool:
    """True when ``service`` may serve its docs over HTTP. Raises
    :class:`ApiDocsConfigError` when the opt-in is set in production."""
    source: Mapping[str, str] = os.environ if env is None else env
    opt_in_env = api_docs_opt_in_env(service)
    opt_in = (source.get(opt_in_env) or "").strip() == "1"
    tier = _tier(source)
    if tier == "production":
        if opt_in:
            raise ApiDocsConfigError(
                f"{opt_in_env}=1 is refused in production: {service} never serves its API docs there"
            )
        return False
    if tier == "local":
        return True
    return opt_in


def fastapi_docs_kwargs(
    service: str = SERVICE, env: Mapping[str, str] | None = None
) -> dict[str, Any]:
    """Keyword arguments for ``FastAPI(...)``: FastAPI's defaults when the docs
    are served, otherwise ``None`` for ``docs_url``, ``redoc_url`` and
    ``openapi_url`` so none of the three routes exists."""
    if api_docs_enabled(service, env):
        return {}
    return {"docs_url": None, "redoc_url": None, "openapi_url": None}
