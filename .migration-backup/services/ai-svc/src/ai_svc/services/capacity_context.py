"""N6: request-bound tenant classification from the governed gateway, never payload labels."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import time
import uuid
from contextvars import ContextVar
from pathlib import Path
from typing import Any

VERIFIED_CAPACITY_TENANT: ContextVar[str | None] = ContextVar(
    "verified_capacity_tenant", default=None
)

VERIFIED_CAPACITY_CLASS: ContextVar[str] = ContextVar(
    "verified_capacity_class", default="background"
)

#: SG-3: the routing layer's TASK-derived class for the current request
#: (taxonomy.capacity_class_for_task, set by the orchestrator around its
#: plane calls). It refines the role-derived default — homework and
#: verification on the reasoner stay interactive, generation pipelines
#: stay background — and it can only ever hold the same closed vocabulary.
TASK_CAPACITY_CLASS: ContextVar[str | None] = ContextVar("task_capacity_class", default=None)

AUDIENCE = "aivo:model-serving:capacity/v1"


def canonical_body(body: dict[str, Any]) -> bytes:
    return json.dumps(
        body, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False
    ).encode()


def capacity_headers(
    model_id: str,
    body: dict[str, Any],
    tenant_id: str | None,
    headers: dict[str, str],
    *,
    workload_class: str | None = None,
) -> dict[str, str]:
    """Opt-in rollout. The tenant argument is the existing governed routing
    context; the body's tenantId/workloadClass fields are deliberately ignored.
    Keys are mounted files, independently rotatable from workload assertions.
    """
    if os.environ.get("AIVO_SHARED_CAPACITY", "off").lower() != "on":
        return headers
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding, rsa

    bearer = headers.get("authorization", "").removeprefix("Bearer ")
    try:
        parent = json.loads(base64.urlsafe_b64decode(bearer.split(".")[1] + "===")).get("sub")
    except (ValueError, IndexError, TypeError):
        raise ValueError("capacity_workload_identity_required") from None
    if (
        not tenant_id
        or tenant_id != VERIFIED_CAPACITY_TENANT.get()
        or not parent
        or (workload_class is not None and workload_class not in {"interactive", "background"})
    ):
        raise ValueError("capacity_verified_context_required")
    # Explicit caller choice, else the task-derived class (SG-3: classify
    # by task, not by pool or role alone), else the verified role default.
    workload_class = workload_class or TASK_CAPACITY_CLASS.get() or VERIFIED_CAPACITY_CLASS.get()
    issuer = os.environ["AIVO_CAPACITY_CONTEXT_ISSUER"]
    kid = os.environ["AIVO_CAPACITY_CONTEXT_KID"]
    tenant_key = Path(os.environ["AIVO_CAPACITY_TENANT_KEY_FILE"]).read_bytes()
    if len(tenant_key) < 32:
        raise ValueError("capacity_tenant_key_too_short")
    key = serialization.load_pem_private_key(
        Path(os.environ["AIVO_CAPACITY_CONTEXT_KEY_FILE"]).read_bytes(), password=None
    )
    if not isinstance(key, rsa.RSAPrivateKey):
        raise ValueError("capacity_rsa_signing_key_required")
    now = int(time.time())
    claims = {
        "iss": issuer,
        "sub": parent,
        "aud": AUDIENCE,
        "iat": now,
        "nbf": now,
        "exp": now + 30,
        "jti": str(uuid.uuid4()),
        "modelId": model_id,
        "bodySha256": hashlib.sha256(canonical_body(body)).hexdigest(),
        "tenantBoundaryHash": hmac.new(
            tenant_key,
            ("aivo-capacity-tenant/v1/" + tenant_id).encode(),
            hashlib.sha256,
        ).hexdigest(),
        "workloadClass": workload_class,
    }

    def encode(value: bytes) -> bytes:
        return base64.urlsafe_b64encode(value).rstrip(b"=")

    signing = (
        encode(
            json.dumps({"alg": "RS256", "kid": kid, "typ": "JWT"}, separators=(",", ":")).encode()
        )
        + b"."
        + encode(canonical_body(claims))
    )
    signature = key.sign(signing, padding.PKCS1v15(), hashes.SHA256())
    return {
        **headers,
        "x-aivo-capacity-context": (signing + b"." + encode(signature)).decode(),
    }


class VerifiedCapacityContextMiddleware:
    """Uses the existing identity JWT verifier. Internal callers must forward
    the learner bearer; an internal key plus an asserted tenant is insufficient.
    Context is request-local and disposed on cancellation as well as completion.
    """

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if scope["type"] != "http" or os.environ.get("AIVO_SHARED_CAPACITY", "off").lower() != "on":
            await self.app(scope, receive, send)
            return
        from fastapi import HTTPException
        from fastapi.security import HTTPAuthorizationCredentials
        from starlette.datastructures import Headers

        from ai_svc.auth import require_auth

        headers = Headers(scope=scope)
        forwarded = headers.get("x-aivo-learner-authorization")
        bearer = forwarded or headers.get("authorization", "")
        tenant = None
        work_class = "background"
        if bearer.startswith("Bearer "):
            try:
                claims = await asyncio.to_thread(
                    require_auth,
                    HTTPAuthorizationCredentials(scheme="Bearer", credentials=bearer[7:]),
                )
                tenant = claims.tenant_id or None
                work_class = "interactive" if claims.role.upper() == "LEARNER" else "background"
            except HTTPException:
                pass  # Existing route auth still decides access; shared serving refuses.
        token = VERIFIED_CAPACITY_TENANT.set(tenant)
        class_token = VERIFIED_CAPACITY_CLASS.set(work_class)
        try:
            await self.app(scope, receive, send)
        finally:
            VERIFIED_CAPACITY_TENANT.reset(token)
            VERIFIED_CAPACITY_CLASS.reset(class_token)
