"""Authenticated trial/canary roster context verification (R20).

Mirrors ``capacity_context.py``: verifies a short-lived signed workload
context header (``x-aivo-canary-context``) issued under the existing
workload JWKS/trust map before admitting ANY request to a canary deployment.

No unauthenticated client body field can ever assert trial roster membership
or spoof a student/tenant boundary hash.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import time
from dataclasses import dataclass
from typing import Any

AUDIENCE = "aivo:model-serving:canary/v1"
HEADER_NAME = "x-aivo-canary-context"
_OPAQUE_HASH_RE = re.compile(r"^[0-9a-f]{16,64}$")


class CanaryContextRejected(ValueError):
    pass


@dataclass(frozen=True)
class VerifiedCanaryContext:
    tenant_boundary: str
    student_boundary: str
    roster_member: bool
    synthetic_account: bool


def validate_canary_claims(
    claims: dict[str, Any],
    *,
    issuer: str,
    principal: Any,
    model_id: str,
    body: dict[str, Any],
    now: float,
) -> VerifiedCanaryContext:
    if (
        principal.auth_mode != "identity"
        or claims.get("sub") != principal.subject
        or claims.get("aud") != AUDIENCE
    ):
        raise CanaryContextRejected("canary_context_identity_mismatch")
    expected_issuer = os.environ.get("AIVO_CANARY_CONTEXT_ISSUER") or os.environ.get(
        "AIVO_CAPACITY_CONTEXT_ISSUER"
    )
    if not expected_issuer or issuer != expected_issuer or claims.get("modelId") != model_id:
        raise CanaryContextRejected("canary_context_issuer_or_model_mismatch")
    for field in ("iat", "nbf", "exp"):
        value = claims.get(field)
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            raise CanaryContextRejected("canary_context_time_invalid")
    if not (
        claims["iat"] <= now + 5
        and claims["nbf"] <= now + 5
        and claims["exp"] > now
        and 0 < claims["exp"] - claims["iat"] <= 30
    ):
        raise CanaryContextRejected("canary_context_expired")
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
        raise CanaryContextRejected("canary_context_body_mismatch")

    tenant = claims.get("tenantBoundaryHash")
    student = claims.get("studentBoundaryHash")
    roster_member = claims.get("rosterMember")
    synthetic = claims.get("syntheticAccount", False)
    if (
        not isinstance(tenant, str)
        or not _OPAQUE_HASH_RE.fullmatch(tenant)
        or not isinstance(student, str)
        or not _OPAQUE_HASH_RE.fullmatch(student)
        or not isinstance(roster_member, bool)
        or not isinstance(synthetic, bool)
    ):
        raise CanaryContextRejected("canary_context_claims_invalid")
    return VerifiedCanaryContext(
        tenant_boundary=tenant,
        student_boundary=student,
        roster_member=roster_member,
        synthetic_account=synthetic,
    )


def verify_canary_context(
    token: str, principal: Any, model_id: str, body: dict[str, Any]
) -> VerifiedCanaryContext:
    """Verify a signed ``x-aivo-canary-context`` JWT against the workload trust map."""
    if not isinstance(token, str) or not token.strip():
        raise CanaryContextRejected("canary_context_missing")
    from model_serving_svc.workload_identity import get_state, verify_signed_claims

    state = get_state()
    now = time.time()
    trust = state.trust(os.environ, now)
    if trust is None:
        raise CanaryContextRejected("canary_context_trust_unavailable")
    claims, _kid, issuer = verify_signed_claims(token, trust=trust, state=state, now=now)
    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject:
        raise CanaryContextRejected("canary_context_subject_invalid")
    if (
        "invoke" not in trust.grants.get((issuer, subject), ())
        or (issuer, subject) in trust.revoked_subjects
        or claims.get("jti") in trust.revoked_jti
    ):
        raise CanaryContextRejected("canary_context_subject_not_granted")
    return validate_canary_claims(
        claims,
        issuer=issuer,
        principal=principal,
        model_id=model_id,
        body=body,
        now=now,
    )
