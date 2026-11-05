"""Access-token audience check (red team 2026-11-04, SEC-2).

Mirrors the ``audience`` option of ``@aivo/security`` ``verifyJWT``. User
access tokens carry one PLANE audience (``aivo:customer``, or
``aivo:platform`` for platform operators); a token minted for one service
carries ``aivo:<service>``. This service accepts ``ACCEPTED_AUDIENCES`` (the
same list ``bearerAudiences("ai-svc")`` returns in
``packages/security/src/audience.ts``; a test there keeps the two in step),
and a token passes when its ``aud`` contains any of them. Rollout is chosen by
``AIVO_JWT_AUDIENCE_MODE``:

- ``accept`` (the default): a token whose ``aud`` is present and contains none
  of the accepted audiences is refused; a token without ``aud`` is accepted.
- ``enforce``: a token without ``aud`` is refused as well.

Any other value is treated as ``enforce`` (fail closed).

PyJWT refuses every token that carries ``aud`` when ``decode`` is given no
audience, and every token without ``aud`` when it is given one, so neither
matches the accept-mode rollout. Callers decode with
``options={"verify_aud": False}`` and then call :func:`check_audience`.
"""

from __future__ import annotations

import os
from collections.abc import Iterable, Mapping

import jwt

SERVICE_AUDIENCE = "aivo:ai-svc"
CUSTOMER_PLANE_AUDIENCE = "aivo:customer"
PLATFORM_PLANE_AUDIENCE = "aivo:platform"
ACCEPTED_AUDIENCES: tuple[str, ...] = (SERVICE_AUDIENCE, CUSTOMER_PLANE_AUDIENCE, PLATFORM_PLANE_AUDIENCE)
AUDIENCE_MODE_ENV = "AIVO_JWT_AUDIENCE_MODE"


def audience_mode(env: Mapping[str, str] | None = None) -> str:
    """``"accept"`` (unset, empty or ``accept``) or ``"enforce"`` (anything else)."""
    source = os.environ if env is None else env
    raw = str(source.get(AUDIENCE_MODE_ENV, "") or "").strip().lower()
    if raw in ("", "accept"):
        return "accept"
    return "enforce"


def check_audience(
    payload: Mapping[str, object],
    accepted: Iterable[str] = ACCEPTED_AUDIENCES,
    mode: str | None = None,
) -> None:
    """Raise :class:`jwt.InvalidAudienceError` unless ``payload`` may be used here."""
    wanted = tuple(accepted)
    resolved = mode or audience_mode()
    if "aud" not in payload:
        if resolved == "enforce":
            raise jwt.InvalidAudienceError(
                f"token has no audience; one of {wanted!r} is required ({AUDIENCE_MODE_ENV}=enforce)"
            )
        return
    aud = payload["aud"]
    values = [aud] if isinstance(aud, str) else aud
    if not isinstance(values, list) or not all(isinstance(v, str) for v in values):
        raise jwt.InvalidAudienceError("token audience claim is malformed")
    if not any(a in values for a in wanted):
        raise jwt.InvalidAudienceError(f"token audience includes none of {wanted!r}")
