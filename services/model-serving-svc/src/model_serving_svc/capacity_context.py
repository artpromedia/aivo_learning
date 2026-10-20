"""N6 capacity context verified with the existing workload JWKS/trust mechanism."""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import time
from typing import Any

AUDIENCE = "aivo:model-serving:capacity/v1"


class CapacityContextRejected(ValueError):
    pass


def validate_capacity_claims(
    claims: dict[str, Any],
    *,
    issuer: str,
    principal: Any,
    model_id: str,
    body: dict[str, Any],
    now: float,
) -> tuple[str, str]:
    if (
        principal.auth_mode != "identity"
        or claims.get("sub") != principal.subject
        or claims.get("aud") != AUDIENCE
    ):
        raise CapacityContextRejected("capacity_context_identity_mismatch")
    if (
        issuer != os.environ.get("AIVO_CAPACITY_CONTEXT_ISSUER")
        or claims.get("modelId") != model_id
    ):
        raise CapacityContextRejected("capacity_context_issuer_or_model_mismatch")
    for field in ("iat", "nbf", "exp"):
        value = claims.get(field)
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            raise CapacityContextRejected("capacity_context_time_invalid")
    if not (
        claims["iat"] <= now + 5
        and claims["nbf"] <= now + 5
        and claims["exp"] > now
        and 0 < claims["exp"] - claims["iat"] <= 30
    ):
        raise CapacityContextRejected("capacity_context_expired")
    digest = hashlib.sha256(
        json.dumps(
            body,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=True,
            allow_nan=False,
        ).encode()
    ).hexdigest()
    if claims.get("bodySha256") != digest:
        raise CapacityContextRejected("capacity_context_body_mismatch")
    tenant = claims.get("tenantBoundaryHash")
    work = claims.get("workloadClass")
    if (
        not isinstance(tenant, str)
        or not re.fullmatch(r"[0-9a-f]{64}", tenant)
        or work not in {"interactive", "background"}
    ):
        raise CapacityContextRejected("capacity_context_classification_invalid")
    return tenant, work


def verify_capacity_context(
    token: str, principal: Any, model_id: str, body: dict[str, Any]
) -> tuple[str, str]:
    from model_serving_svc.workload_identity import get_state, verify_signed_claims

    state = get_state()
    now = time.time()
    trust = state.trust(os.environ, now)
    if trust is None:
        raise CapacityContextRejected("capacity_context_trust_unavailable")
    claims, _kid, issuer = verify_signed_claims(
        token, trust=trust, state=state, now=now
    )
    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject:
        raise CapacityContextRejected("capacity_context_subject_invalid")
    # A trusted signing issuer alone is insufficient: the exact caller also
    # needs an invoke grant and must not be revoked in the existing trust map.
    if (
        "invoke" not in trust.grants.get((issuer, subject), ())
        or (issuer, subject) in trust.revoked_subjects
        or claims.get("jti") in trust.revoked_jti
    ):
        raise CapacityContextRejected("capacity_context_subject_not_granted")
    return validate_capacity_claims(
        claims,
        issuer=issuer,
        principal=principal,
        model_id=model_id,
        body=body,
        now=now,
    )
