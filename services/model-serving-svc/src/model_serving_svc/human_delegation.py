"""Human delegation for model-program governance (C02).

A workload assertion (``workload_identity.py``) proves WHICH SERVICE is
calling. It never proves which HUMAN decided. Before C02 the governance
routes trusted ``body.actorId`` — any uuid the caller chose — and the
two-person rules compared those values. This module replaces that with a
verified, short-lived HUMAN DELEGATION ASSERTION the platform-admin BFF
mints per request from its validated session:

    header  x-aivo-human-delegation: <compact JWS, RS256, kid>
    claims  iss   "aivo:platform-admin"
            sub   <platform user id — a uuid; the row actor>
            aud   "model-serving:human-delegation"
            act   <operation id, e.g. model_program.manifest.decide>
            htm   <METHOD>            htu  <upstream path, no query>
            bh    "sha256:<hex of the forwarded body bytes>"
            role  <session role>      sid  <login session id, when known>
            sut   "sha256:<hex of x-step-up-token>"  (step-up operations)
            jti / iat / exp (60 s)

Verification (``verify_delegation``): signature via the trust document's
``aivo:platform-admin`` issuer entry (same JWKS machinery, rotation and
revocation as workload tokens) → audience → time window with bounded skew
and a ttl ceiling → ``sub`` is a uuid → ``act`` equals the operation the
ROUTE says it is performing → ``htm``/``htu`` equal the request → ``bh``
equals the digest of the RAW body bytes this process received → ``jti``
single-use through the SAME replay store as single-use workload scopes →
role holds the operation's capability (the role x capability matrix
mirrored from ``@aivo/security``; ``tests/test_bff_governance_separation.py``
pins the mirror against the TypeScript sources) → for step-up operations,
``sut`` matches the presented ``x-step-up-token`` AND identity-svc's
``/api/auth/step-up/verify-internal`` (the fleet's single step-up
authority: purpose, scope, subject, session and single-use jti) accepts it.

Why the RAW body bytes: the BFF forwards the canonical JSON it hashed
(sorted keys, compact separators), so hashing the bytes as received is
exact. Re-serialising the parsed ``dict`` in Python would re-open
cross-language differences (``1e-7`` vs ``1e-07``, key order for astral
code points) and is deliberately NOT done.

Modes (``MODEL_SERVING_HUMAN_DELEGATION_MODE``)
------------------------------------------------
    required  — every governance call carries a delegation (or the workload
                holds an explicit ``automationOperations`` grant for the
                operation). Default in auth modes ``dual`` and ``identity``.
    optional  — a call WITHOUT a delegation may still name ``body.actorId``;
                the actor is recorded as ``user-unverified:<id>``. LOCAL/TEST
                ONLY: the default in auth mode ``static``, refused per request
                in ``dual``/``identity`` and at boot in production
                (config_validator ``PROD-HUMAN-DELEGATION-OPTIONAL``).
When a delegation IS present it is verified in every mode, and a body
``actorId`` that disagrees with its ``sub`` is refused (``actor-substitution``).
Plain headers (``x-aivo-user``, ``x-aivo-active-role``) are recorded for
diagnostics only and never authorize anything.

Automation
----------
Direct automation (the release pipeline) carries its workload identity plus
a trust-document grant ``automationOperations: [...]`` /
``automationActorId: <users.id>``. It acts as ``service:<subject>`` and can
never take a human-only decision: the parser refuses such grants
structurally, ``require_human`` refuses them again, and
``transition_campaign`` refuses any ``HUMAN_ONLY_TRANSITIONS`` edge for an
automation principal.

Audit: one JSON line per decision on ``model-serving-svc.auth``
(``human_delegation_decision``) naming the requesting human, the executing
service, the operation and digests only — never a token.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import time
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

from fastapi import HTTPException, Request

from model_serving_svc import workload_identity as wi
from model_serving_svc.workload_identity import (
    HUMAN_DELEGATION_ISSUER,
    AuthRejected,
    IdentityState,
    TrustDocument,
    WorkloadPrincipal,
)

logger = logging.getLogger("model-serving-svc.auth")

DELEGATION_HEADER = "x-aivo-human-delegation"
DELEGATION_AUDIENCE = "model-serving:human-delegation"
DELEGATION_MODE_ENV = "MODEL_SERVING_HUMAN_DELEGATION_MODE"
DELEGATION_MODES: tuple[str, ...] = ("required", "optional")
STEP_UP_HEADER = "x-step-up-token"
#: The step-up scope every model-program decision is gated by (an EXISTING
#: identity-svc scope; HIGH_RISK_OPERATIONS in @aivo/security names the same).
STEP_UP_SCOPE = "config:update"
#: The BFF mints 60 s delegations; the verifier tolerates a little more so a
#: slow upstream hop never turns a legitimate decision into a replayable one.
MAX_DELEGATION_TTL_SECONDS = 120
IDENTITY_URL_ENV = "IDENTITY_SVC_URL"
INTERNAL_KEY_ENV = "INTERNAL_SERVICE_KEY"
STEP_UP_VERIFY_TIMEOUT_SECONDS = 5.0
REPLAY_SCOPE = "human-delegation"

EMPTY_BODY_DIGEST = "sha256:" + hashlib.sha256(b"").hexdigest()
_UUID_ERROR = "actorId must be the authenticated user's uuid"


# ── Operation catalogue (mirrored by apps/platform-admin model-program-operations.ts) ──


@dataclass(frozen=True)
class Operation:
    operation_id: str
    capability: str
    #: A dated human decision: needs a fresh step-up grant on top of the
    #: capability (HIGH_RISK_OPERATIONS pairing).
    step_up: bool
    #: Never performable by automation, whatever its grant says.
    human_only: bool
    description: str


def _op(operation_id: str, capability: str, description: str, *, step_up: bool = False,
        human_only: bool = False) -> Operation:  # fmt: skip
    return Operation(operation_id, capability, step_up, human_only, description)


OPERATIONS: dict[str, Operation] = {
    o.operation_id: o
    for o in (
        _op("model_program.source.register", "model_program.author", "register a training source"),
        _op("model_program.source.grant", "model_program.author", "record a training-use grant"),
        _op("model_program.source.revoke", "model_program.revoke", "revoke a source", step_up=True),
        _op("model_program.manifest.create", "model_program.author", "create a manifest draft"),
        _op("model_program.manifest.build", "model_program.author", "freeze a manifest version"),
        _op("model_program.manifest.report", "model_program.author", "submit a manifest report"),
        _op(
            "model_program.manifest.decide",
            "model_program.approve",
            "manifest approval decision",
            step_up=True,
            human_only=True,
        ),
        _op("model_program.base_model.register", "model_program.author", "register a base model"),
        _op("model_program.base_model.evaluate", "model_program.author", "record an evaluation"),
        _op(
            "model_program.base_model.decide",
            "model_program.approve",
            "base-model approval decision",
            step_up=True,
            human_only=True,
        ),
        _op("model_program.campaign.create", "model_program.author", "draft a campaign"),
        _op(
            "model_program.campaign.transition.approved",
            "model_program.approve",
            "campaign draft -> approved",
            step_up=True,
            human_only=True,
        ),
        _op(
            "model_program.campaign.transition.qualified",
            "model_program.qualify",
            "campaign evaluating -> qualified",
            step_up=True,
            human_only=True,
        ),
        _op(
            "model_program.campaign.transition.rejected",
            "model_program.qualify",
            "campaign evaluating -> rejected",
            step_up=True,
            human_only=True,
        ),
        _op(
            "model_program.campaign.transition.queued", "model_program.operate", "queue a campaign"
        ),
        _op(
            "model_program.campaign.transition.cancelled",
            "model_program.operate",
            "cancel a campaign",
        ),
        _op(
            "model_program.campaign.transition.evaluating",
            "model_program.operate",
            "start evaluation",
        ),
        _op(
            "model_program.campaign.transition.staging",
            "model_program.operate",
            "move to staging (promotion needs a binding; demotion needs a reason)",
        ),
        _op(
            "model_program.campaign.transition.canary",
            "model_program.operate",
            "move to canary (promotion needs a binding; demotion needs a reason)",
        ),
        _op(
            "model_program.campaign.transition.registered",
            "model_program.approve",
            "ladder: qualified -> registered",
            step_up=True,
            human_only=True,
        ),
        _op(
            "model_program.campaign.transition.shadow",
            "model_program.approve",
            "ladder: registered -> shadow",
            step_up=True,
            human_only=True,
        ),
        _op(
            "model_program.campaign.transition.production",
            "model_program.approve",
            "ladder: canary -> production",
            step_up=True,
            human_only=True,
        ),
        _op("model_program.source_card.import", "model_program.author", "import source cards"),
        _op(
            "model_program.source_card.decide",
            "model_program.approve",
            "rights classification decision",
            step_up=True,
            human_only=True,
        ),
        _op(
            "model_program.source_card.revoke",
            "model_program.revoke",
            "revoke a source card",
            step_up=True,
        ),
        _op("model_program.source_card.refresh", "model_program.operate", "re-derive card state"),
        _op("model_program.dataset_release.seed", "model_program.author", "seed a release"),
        _op(
            "model_program.dataset_release.approve",
            "model_program.approve",
            "record a release approval",
            step_up=True,
            human_only=True,
        ),
        _op(
            "model_program.dataset_release.activate", "model_program.operate", "activate a release"
        ),
        _op(
            "model_program.dataset_release.rollback", "model_program.operate", "roll a release back"
        ),
        _op(
            "model_program.dataset_release.tombstone_source",
            "model_program.revoke",
            "tombstone releases resting on a card",
            step_up=True,
        ),
        _op(
            "model_program.dataset_release.deletions",
            "model_program.revoke",
            "propagate record deletions",
            step_up=True,
        ),
        _op("model_program.dataset_release.consumer", "model_program.author", "record a consumer"),
    )
}

#: Campaign transition targets that are GOVERNANCE operations. Runner edges
#: (running / checkpointed / completed / failed) are the runner protocol's
#: alone and have no governance operation — the transition route refuses them.
TRANSITION_OPERATIONS: dict[str, str] = {
    to_status: f"model_program.campaign.transition.{to_status}"
    for to_status in (
        "approved",
        "qualified",
        "rejected",
        "queued",
        "cancelled",
        "evaluating",
        "staging",
        "canary",
        "registered",
        "shadow",
        "production",
    )
}


def transition_operation(to_status: Any) -> str | None:
    return TRANSITION_OPERATIONS.get(to_status) if isinstance(to_status, str) else None


#: Role x capability (baseline, no permission bag) — the mirror of
#: packages/security rolePermissions + PLATFORM_CAPABILITIES for the
#: model_program.* capabilities. PLATFORM_ADMIN holds `*`; SALES / SUPPORT /
#: MARKETING / CUSTOMER_CARE / FINANCE hold NO mutation. Pinned against the
#: TypeScript sources by tests/test_bff_governance_separation.py.
CAPABILITY_ROLES: dict[str, frozenset[str]] = {
    "model_program.read": frozenset(
        {"PLATFORM_ADMIN", "DEVOPS", "ENGINEERING", "SECURITY", "MARKETING"}
    ),
    "model_program.author": frozenset({"PLATFORM_ADMIN", "DEVOPS"}),
    "model_program.approve": frozenset({"PLATFORM_ADMIN"}),
    "model_program.qualify": frozenset({"PLATFORM_ADMIN"}),
    "model_program.operate": frozenset({"PLATFORM_ADMIN", "DEVOPS"}),
    "model_program.revoke": frozenset({"PLATFORM_ADMIN", "SECURITY"}),
}


def role_holds(role: Any, capability: str) -> bool:
    return isinstance(role, str) and role in CAPABILITY_ROLES.get(capability, frozenset())


# ── Principal ──────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class HumanPrincipal:
    """The verified requesting principal for one governance call.

    ``kind``: ``human`` (verified delegation), ``human-unverified`` (optional
    mode, body actorId) or ``automation`` (workload grant). ``subject`` is
    the uuid every governance row records; ``executing_service`` the
    workload that carried the call. Carries NO bearer material."""

    kind: str
    subject: str
    role: str | None
    operation: str
    capability: str
    executing_service: str
    delegation_jti_digest: str | None = None
    step_up_digest: str | None = None
    issuer: str | None = None
    replay_store: str | None = None
    session_id: str | None = None

    @property
    def verified(self) -> bool:
        return self.kind == "human"

    def actor_label(self) -> str:
        """The audit actor string every governance row/event carries."""
        if self.kind == "human":
            return f"user:{self.subject}"
        if self.kind == "automation":
            return f"service:{self.executing_service}"
        return f"user-unverified:{self.subject}"

    def event_details(self, extra: Mapping[str, Any] | None = None) -> dict[str, Any]:
        """Event ``details`` that separate the requesting human from the
        executing service and the evidence (callers add digests via ``extra``)."""
        details: dict[str, Any] = {
            "requestingHuman": self.subject if self.kind != "automation" else None,
            "requestingHumanVerification": (
                "delegation"
                if self.kind == "human"
                else ("none" if self.kind == "human-unverified" else "automation-grant")
            ),
            "requestingRole": self.role,
            "executingService": f"service:{self.executing_service}",
            "operation": self.operation,
            "delegationJtiDigest": self.delegation_jti_digest,
            "stepUpTokenDigest": self.step_up_digest,
        }
        if extra:
            details.update(extra)
        return details

    def audit(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "subject": self.subject,
            "role": self.role,
            "operation": self.operation,
            "capability": self.capability,
            "executingService": self.executing_service,
            "delegationJtiDigest": self.delegation_jti_digest,
            "stepUpTokenDigest": self.step_up_digest,
            "replayStore": self.replay_store,
        }


# ── Helpers ────────────────────────────────────────────────────────────────


def _env(env: Mapping[str, str] | None) -> Mapping[str, str]:
    return os.environ if env is None else env


def delegation_mode(env: Mapping[str, str] | None = None) -> str:
    """Configured mode, or the auth-mode default: ``optional`` in ``static``
    (local/test), ``required`` in ``dual`` / ``identity``."""
    source = _env(env)
    raw = source.get(DELEGATION_MODE_ENV, "").strip().lower()
    if raw:
        return raw
    return "optional" if wi.auth_mode(source) == "static" else "required"


def body_digest(raw: bytes) -> str:
    return "sha256:" + hashlib.sha256(raw).hexdigest()


def token_digest(token: str) -> str:
    return "sha256:" + hashlib.sha256(token.encode("utf-8", "replace")).hexdigest()


def _short(digest: str | None) -> str | None:
    if not digest:
        return None
    return digest.removeprefix("sha256:")[:16]


def _uuid_or_none(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        return str(uuid.UUID(value.strip()))
    except ValueError:
        return None


def _numeric(claims: Mapping[str, Any], name: str) -> float | None:
    value = claims.get(name)
    if value is None or isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return float(value)


def raw_request_body(request: Request) -> bytes:
    """The body bytes FastAPI already read for the route's ``Body()``
    parameter (Starlette caches them on the request). Read once, hashed
    once — never re-serialised."""
    cached = getattr(request, "_body", None)
    if isinstance(cached, bytes):
        return cached
    stashed = getattr(request.state, "raw_body", None)
    if isinstance(stashed, bytes):
        return stashed
    raise AuthRejected(
        503,
        "request-body-unavailable",
        "the request body was not read before authorization; cannot bind the delegation",
    )


# ── Step-up verification (identity-svc is the single authority) ───────────

#: ``(token, scope, subject, role, sid) -> None | rejection reason``.
StepUpVerifier = Callable[[str, str, str, str | None, str | None], str | None]

_STEP_UP_VERIFIER: StepUpVerifier | None = None


def set_step_up_verifier_for_tests(verifier: StepUpVerifier | None) -> None:
    global _STEP_UP_VERIFIER  # noqa: PLW0603 — test seam on the module singleton
    _STEP_UP_VERIFIER = verifier


def identity_step_up_verifier(
    token: str, scope: str, subject: str, role: str | None, sid: str | None
) -> str | None:
    """POST identity-svc ``/api/auth/step-up/verify-internal`` — the SAME call
    admin-svc's high-risk routes make. It consumes the grant's jti fleet-wide
    and binds it to the subject, role context and login session. Fail closed
    on every error; never logs the token."""
    env = os.environ
    base = env.get(IDENTITY_URL_ENV, "").strip().rstrip("/")
    key = env.get(INTERNAL_KEY_ENV, "").strip()
    if not base or not key:
        return "step-up-verifier-unconfigured"
    import httpx

    try:
        with httpx.Client(timeout=STEP_UP_VERIFY_TIMEOUT_SECONDS) as client:
            response = client.post(
                f"{base}/api/auth/step-up/verify-internal",
                headers={"content-type": "application/json", "x-internal-key": key},
                json={
                    "token": token,
                    "scope": scope,
                    "callerSub": subject,
                    "callerTenantId": None,
                    "callerRole": role,
                    "callerSid": sid,
                },
            )
    except Exception:  # any transport failure is a closed gate
        return "step-up-verifier-unreachable"
    try:
        body = response.json()
    except ValueError:
        body = {}
    if response.status_code == 200 and isinstance(body, dict) and body.get("valid") is True:
        return None
    reason = body.get("reason") if isinstance(body, dict) else None
    return (
        f"step-up-rejected:{reason}" if isinstance(reason, str) and reason else ("step-up-rejected")
    )


def _verify_step_up(token: str, subject: str, role: str | None, sid: str | None) -> None:
    verifier = _STEP_UP_VERIFIER or identity_step_up_verifier
    verdict = verifier(token, STEP_UP_SCOPE, subject, role, sid)
    if verdict is None:
        return
    status = 503 if verdict.startswith("step-up-verifier-") else 403
    raise AuthRejected(status, verdict, "the step-up grant could not be verified")


# ── Delegation verification ────────────────────────────────────────────────


def verify_delegation(
    token: str,
    *,
    method: str,
    path: str,
    raw_body: bytes,
    step_up_token: str | None,
    operation: str,
    trust: TrustDocument,
    state: IdentityState,
    now: float,
) -> dict[str, Any]:
    """The full pipeline for one delegation assertion. Returns the verified
    binding (``sub``, ``role``, ``sid``, ``jti_digest``, ``step_up_digest``,
    ``replay_store``, ``issuer``); raises :class:`AuthRejected`."""
    op = OPERATIONS.get(operation)
    if op is None:
        raise AuthRejected(403, "operation-unknown", f"{operation} is not a governance operation")
    if HUMAN_DELEGATION_ISSUER not in trust.issuers:
        raise AuthRejected(
            503,
            "delegation-issuer-untrusted",
            f"the trust document has no issuer entry for {HUMAN_DELEGATION_ISSUER}",
        )
    claims, kid, issuer = wi.verify_signed_claims(token, trust=trust, state=state, now=now)
    if issuer != HUMAN_DELEGATION_ISSUER:
        raise AuthRejected(401, "delegation-issuer-mismatch")
    cfg = trust.issuers[issuer]
    skew = trust.clock_skew_seconds

    aud_raw = claims.get("aud")
    audiences = [aud_raw] if isinstance(aud_raw, str) else aud_raw
    if not isinstance(audiences, list) or audiences != [DELEGATION_AUDIENCE]:
        raise AuthRejected(401, "delegation-audience", "not a model-serving human delegation")

    exp = _numeric(claims, "exp")
    iat = _numeric(claims, "iat")
    nbf = _numeric(claims, "nbf")
    if exp is None or iat is None:
        raise AuthRejected(401, "delegation-time-claims-required")
    if now > exp + skew:
        raise AuthRejected(401, "delegation-expired")
    if nbf is not None and nbf > now + skew:
        raise AuthRejected(401, "delegation-not-yet-valid")
    if iat > now + skew:
        raise AuthRejected(401, "delegation-issued-in-future")
    ttl_ceiling = min(MAX_DELEGATION_TTL_SECONDS, cfg.max_token_ttl_seconds)
    if exp - iat > ttl_ceiling:
        raise AuthRejected(401, "delegation-ttl-too-long", f"{int(exp - iat)}s > {ttl_ceiling}s")

    subject = _uuid_or_none(claims.get("sub"))
    if subject is None:
        raise AuthRejected(403, "delegation-subject-invalid", "sub must be the human's uuid")
    if claims.get("act") != operation:
        raise AuthRejected(
            403,
            "delegation-operation-mismatch",
            f"delegation is for {claims.get('act')!r}, route performs {operation}",
        )
    if claims.get("htm") != method.upper():
        raise AuthRejected(403, "delegation-method-mismatch")
    if claims.get("htu") != path:
        raise AuthRejected(403, "delegation-path-mismatch")
    expected_bh = body_digest(raw_body)
    presented_bh = claims.get("bh")
    if not isinstance(presented_bh, str) or not hmac.compare_digest(
        presented_bh.encode("utf-8", "replace"), expected_bh.encode("utf-8")
    ):
        raise AuthRejected(
            403, "delegation-body-mismatch", "request body differs from the one delegated"
        )
    role = claims.get("role")
    if not isinstance(role, str) or not role.strip():
        raise AuthRejected(403, "delegation-role-required")
    role = role.strip()
    jti = claims.get("jti")
    if not isinstance(jti, str) or not jti.strip() or len(jti) > wi.MAX_JTI_CHARS:
        raise AuthRejected(401, "delegation-jti-required")
    jti = jti.strip()
    if jti in trust.revoked_jti:
        raise AuthRejected(401, "delegation-revoked")
    sid = claims.get("sid") if isinstance(claims.get("sid"), str) else None

    step_up_digest: str | None = None
    if op.step_up:
        sut = claims.get("sut")
        if not isinstance(sut, str) or not sut.startswith("sha256:"):
            raise AuthRejected(403, "step-up-required", f"{operation} needs a step-up grant")
        if not step_up_token:
            raise AuthRejected(403, "step-up-required", f"{operation} needs a step-up grant")
        presented = token_digest(step_up_token)
        if not hmac.compare_digest(presented.encode("utf-8"), sut.encode("utf-8", "replace")):
            raise AuthRejected(
                403, "step-up-token-mismatch", "x-step-up-token is not the delegated grant"
            )
        step_up_digest = presented
    # Single use: consumed on every replica through the shared store; the
    # deadline is the last instant the delegation could still be accepted.
    replay_store = state.replay.kind
    verdict = state.replay.check_and_record(
        issuer, jti, exp + skew, now, scope=REPLAY_SCOPE, subject=subject
    )
    if verdict == "replay-detected":
        raise AuthRejected(401, "delegation-replayed", "this delegation was already used")
    if verdict is not None:
        raise AuthRejected(503, verdict, "the single-use assertion store is not usable")
    if op.step_up and step_up_token:
        _verify_step_up(step_up_token, subject, role, sid)
    return {
        "sub": subject,
        "role": role,
        "sid": sid,
        "jti_digest": wi._jti_digest(jti),
        "step_up_digest": step_up_digest,
        "replay_store": replay_store,
        "issuer": issuer,
        "kid": kid,
    }


# ── The request-level decision ─────────────────────────────────────────────


def _audit(
    outcome: str,
    *,
    reason: str,
    route: str,
    request_id: str,
    operation: str,
    kind: str | None = None,
    subject: str | None = None,
    role: str | None = None,
    executing_service: str | None = None,
    jti_digest: str | None = None,
    step_up_digest: str | None = None,
    header_user: str | None = None,
    header_user_agrees: bool | None = None,
) -> None:
    record = {
        "event": "human_delegation_decision",
        "outcome": outcome,
        "reason": reason,
        "route": route,
        "requestId": request_id,
        "operation": operation,
        "kind": kind,
        "subject": subject,
        "role": role,
        "executingService": executing_service,
        "delegationJtiDigest": jti_digest,
        "stepUpTokenDigest": _short(step_up_digest),
        "headerUser": header_user,
        "headerUserAgrees": header_user_agrees,
    }
    line = json.dumps(record, sort_keys=True)
    if outcome == "accepted":
        logger.info(line)
    else:
        logger.warning(line)


def require_human(
    request: Request,
    body: Mapping[str, Any],
    operation: str,
    *,
    env: Mapping[str, str] | None = None,
    now: float | None = None,
    state: IdentityState | None = None,
) -> HumanPrincipal:
    """Resolve the requesting principal for ``operation`` on this request.
    Raises :class:`AuthRejected` (the route helper turns it into HTTP)."""
    source = _env(env)
    current = time.time() if now is None else now
    verifier_state = state if state is not None else wi.get_state()
    workload: WorkloadPrincipal | None = getattr(request.state, "workload_principal", None)
    if workload is None:
        raise AuthRejected(503, "workload-principal-missing", "route is not scope-guarded")
    route = f"{request.method} {request.url.path}"
    request_id = workload.request_id
    op = OPERATIONS.get(operation)
    header_user = request.headers.get("x-aivo-user")
    header_user = header_user.strip()[:128] if isinstance(header_user, str) else None

    def reject(exc: AuthRejected, **fields: Any) -> AuthRejected:
        _audit(
            "rejected",
            reason=exc.reason,
            route=route,
            request_id=request_id,
            operation=operation,
            executing_service=workload.subject,
            header_user=header_user,
            **fields,
        )
        return exc

    if op is None:
        raise reject(AuthRejected(403, "operation-unknown"))
    mode = delegation_mode(source)
    auth_mode = wi.auth_mode(source)
    if mode not in DELEGATION_MODES:
        raise reject(
            AuthRejected(503, "human-delegation-mode-invalid", f"{DELEGATION_MODE_ENV}={mode!r}")
        )
    if mode == "optional" and auth_mode != "static":
        raise reject(
            AuthRejected(
                503,
                "human-delegation-optional-refused",
                f"{DELEGATION_MODE_ENV}=optional is local/test only (auth mode {auth_mode})",
            )
        )

    body_actor_raw = body.get("actorId")
    body_actor = _uuid_or_none(body_actor_raw)
    token = request.headers.get(DELEGATION_HEADER)
    token = token.strip() if isinstance(token, str) and token.strip() else None

    if token is not None:
        try:
            trust = verifier_state.trust(source, now)
        except wi.TrustConfigError:
            raise reject(AuthRejected(503, "trust-document-invalid")) from None
        if trust is None:
            raise reject(AuthRejected(503, "trust-unconfigured"))
        step_up_token = request.headers.get(STEP_UP_HEADER)
        step_up_token = step_up_token.strip() if isinstance(step_up_token, str) else None
        try:
            verified = verify_delegation(
                token,
                method=request.method,
                path=request.url.path,
                raw_body=raw_request_body(request),
                step_up_token=step_up_token or None,
                operation=operation,
                trust=trust,
                state=verifier_state,
                now=current,
            )
        except AuthRejected as exc:
            raise reject(exc, kind="human") from None
        subject, role = verified["sub"], verified["role"]
        if body_actor_raw is not None and body_actor != subject:
            raise reject(
                AuthRejected(
                    403,
                    "actor-substitution",
                    "body actorId is not the delegated human; the verified subject decides",
                ),
                kind="human",
                subject=subject,
                role=role,
                jti_digest=verified["jti_digest"],
            )
        if not role_holds(role, op.capability):
            raise reject(
                AuthRejected(
                    403,
                    "capability-not-held",
                    f"role {role} does not hold {op.capability} for {operation}",
                ),
                kind="human",
                subject=subject,
                role=role,
                jti_digest=verified["jti_digest"],
            )
        principal = HumanPrincipal(
            kind="human",
            subject=subject,
            role=role,
            operation=operation,
            capability=op.capability,
            executing_service=workload.subject,
            delegation_jti_digest=verified["jti_digest"],
            step_up_digest=verified["step_up_digest"],
            issuer=verified["issuer"],
            replay_store=verified["replay_store"],
            session_id=verified["sid"],
        )
        _audit(
            "accepted",
            reason="human-delegation",
            route=route,
            request_id=request_id,
            operation=operation,
            kind="human",
            subject=subject,
            role=role,
            executing_service=workload.subject,
            jti_digest=verified["jti_digest"],
            step_up_digest=verified["step_up_digest"],
            header_user=header_user,
            header_user_agrees=(header_user == subject) if header_user else None,
        )
        return principal

    # No delegation presented.
    if workload.may_automate(operation):
        if op.human_only:
            raise reject(
                AuthRejected(
                    403,
                    "automation-cannot-decide",
                    f"{operation} is a human-only decision; automation may not take it",
                ),
                kind="automation",
                subject=workload.automation_actor_id,
            )
        principal = HumanPrincipal(
            kind="automation",
            subject=str(workload.automation_actor_id),
            role=None,
            operation=operation,
            capability=op.capability,
            executing_service=workload.subject,
            issuer=workload.issuer,
        )
        _audit(
            "accepted",
            reason="automation-grant",
            route=route,
            request_id=request_id,
            operation=operation,
            kind="automation",
            subject=principal.subject,
            executing_service=workload.subject,
            header_user=header_user,
        )
        return principal
    if mode == "required":
        raise reject(
            AuthRejected(
                401,
                "human-delegation-required",
                f"{DELEGATION_HEADER} is required for {operation}",
            )
        )
    # optional (static auth mode only): the legacy body actor, recorded as unverified.
    if body_actor is None:
        raise reject(AuthRejected(422, "actor-id-required", _UUID_ERROR))
    header_role = request.headers.get("x-aivo-active-role")
    principal = HumanPrincipal(
        kind="human-unverified",
        subject=body_actor,
        role=header_role.strip() if isinstance(header_role, str) and header_role.strip() else None,
        operation=operation,
        capability=op.capability,
        executing_service=workload.subject,
    )
    _audit(
        "accepted",
        reason="body-actor-unverified",
        route=route,
        request_id=request_id,
        operation=operation,
        kind="human-unverified",
        subject=body_actor,
        role=principal.role,
        executing_service=workload.subject,
        header_user=header_user,
        header_user_agrees=(header_user == body_actor) if header_user else None,
    )
    return principal


def http_human_actor(request: Request, body: Mapping[str, Any], operation: str) -> HumanPrincipal:
    """``require_human`` for route bodies: :class:`AuthRejected` → HTTP.
    A 422 (missing/invalid body actorId in optional mode) keeps the legacy
    plain-string detail the existing callers pin."""
    try:
        return require_human(request, body, operation)
    except AuthRejected as exc:
        if exc.status == 422:
            raise HTTPException(status_code=422, detail=_UUID_ERROR) from None
        raise HTTPException(status_code=exc.status, detail=exc.detail()) from None
