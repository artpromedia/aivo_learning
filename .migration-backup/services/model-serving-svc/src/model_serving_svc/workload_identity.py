"""Workload identity for the model-serving gateway (CC-05).

Replaces the single static ``INTERNAL_SERVICE_TOKEN`` as the production
authorization control with SHORT-LIVED, AUDIENCE-BOUND, ASYMMETRICALLY
SIGNED workload assertions — Kubernetes projected service-account JWTs
(``serviceAccountToken`` volume sources, verified against the cluster's
OIDC JWKS), CI OIDC tokens for the release pipeline, or SPIFFE JWT-SVIDs
where a mesh exists. The gateway never mints identity; it verifies it.

One scope per operation
-----------------------
Every privileged route is guarded by exactly one of the scopes in
:data:`SCOPES`. A scope IS an audience: a projected token minted for
``model-serving:invoke`` cannot register, promote, roll back or kill-switch
anything, because those routes demand a different audience — and the
subject must ALSO be granted that scope in the trust document. Inference
identity therefore cannot mutate deployments, and deployment identity
cannot invoke learner traffic unless it is separately granted ``invoke``.

Verification pipeline (``authorize``)
-------------------------------------
    header/alg allowlist (RS256, ES256 only; ``none``/HS* refused)
    → issuer must be configured → key by kid (JWKS with rotation refresh)
    → signature → exp/nbf/iat with bounded clock skew → ttl ceiling
    → audience must be a model-serving scope (a token for another service
      is a confused deputy and is refused) → subject granted for the
      required scope → revocation (jti, subject, kid) → replay (single-use
      scopes) → principal

Nothing in an UNSIGNED header (``X-Forwarded-*``, ``X-Service-Identity``,
``X-Forwarded-Client-Cert``…) is ever read for authorization.

Human principals (C02)
----------------------
A workload assertion proves WHICH SERVICE is calling, never which human
decided. Governance routes additionally verify a short-lived HUMAN
DELEGATION assertion minted by the platform-admin BFF (issuer
``aivo:platform-admin``, verified by ``human_delegation.py`` against an
issuer entry in the SAME trust document). Direct automation (the release
pipeline) may instead carry an explicit ``automationOperations`` grant —
the operations it may perform as itself — and can never take a human-only
decision. ``WorkloadPrincipal.automation_operations`` carries that grant.

Migration modes (``MODEL_SERVING_AUTH_MODE``)
---------------------------------------------
    static    — legacy shared token only. LOCAL/TEST ONLY: refused at boot
                (config_validator ``PROD-AUTH-STATIC``) and per request in
                production.
    dual      — workload identity preferred; the static token is still
                accepted for callers that present NO bearer token, until
                ``MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC``. In production the
                sunset is mandatory and at most 30 days out. A caller that
                presents an INVALID bearer token is rejected, never silently
                downgraded — the soak window must surface a broken identity
                path, not mask it.
    identity  — workload identity only; the static token is never accepted.

Shared state across replicas
----------------------------
The production gateway runs 3..20 replicas behind one Service. Consumed
single-use ``jti`` values are therefore recorded in the REGISTRY DATABASE
(``model_serving_consumed_jti``, shared_state.py) so a captured
``promote``/``rollback``/``kill-switch``/``binding.register`` token is refused
by every replica after its first use. A process-local cache is only the fast
path in front of it. Without a registry engine (local/test) the cache is
the sole authority and every audit line says ``replayStore: process-local``;
production refuses that posture at boot (``PROD-AUTH-SHARED-STATE``). When
the engine exists but the table is missing or the database fails, single-use
operations are REFUSED (503 ``replay-store-unprovisioned`` /
``replay-store-unavailable``) — never quietly downgraded to per-replica
semantics. A consumed jti stays recorded until ``exp + clockSkewSeconds``,
the last instant the token could still be accepted.

Audit
-----
Every decision is logged as one JSON line on ``model-serving-svc.auth``
with actor subject, issuer, scope, reason and request id. Bearer material
(the token, the static secret) is never logged; the jti appears only as a
truncated digest.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import sys
import threading
import time
import uuid
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, Request
from sqlalchemy import text

from model_serving_svc import shared_state
from model_serving_svc.jws_verify import (
    SUPPORTED_ALGORITHMS,
    JwkKey,
    b64url_decode,
    parse_jwks,
    verify_signature as _verify_jws_signature,
)

logger = logging.getLogger("model-serving-svc.auth")

AUTH_MODES: tuple[str, ...] = ("static", "dual", "identity")
AUTH_MODE_ENV = "MODEL_SERVING_AUTH_MODE"
SUNSET_ENV = "MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC"
TRUST_FILE_ENV = "MODEL_SERVING_WORKLOAD_TRUST_FILE"
TRUST_JSON_ENV = "MODEL_SERVING_WORKLOAD_TRUST_JSON"
#: The legacy shared secret (platform operations) and the narrow runner secret.
STATIC_CREDENTIAL_ENV = "INTERNAL_SERVICE_TOKEN"
RUNNER_CREDENTIAL_ENV = "AIVO_TRAINING_RUNNER_TOKEN"
STATIC_CREDENTIAL_HEADER = "x-service-token"
RUNNER_CREDENTIAL_HEADER = "x-runner-token"
AUTHORIZATION_HEADER = "authorization"
REQUEST_ID_HEADER = "x-request-id"

#: The platform-admin BFF's human-delegation issuer (C02). Configured as an
#: ordinary trust-document issuer entry (jwksFile of the identity-svc /
#: platform-admin signing key); it needs no grant — a delegation is bound to
#: a human, an operation and a request, not to a workload scope.
HUMAN_DELEGATION_ISSUER = "aivo:platform-admin"
#: Longest permitted dual-accept window in production.
MAX_DUAL_WINDOW_DAYS = 30
MAX_TOKEN_BYTES = 8192
MAX_JTI_CHARS = 256
DEFAULT_CLOCK_SKEW_SECONDS = 60
MAX_CLOCK_SKEW_SECONDS = 300
DEFAULT_MAX_TOKEN_TTL_SECONDS = 3600
MAX_TOKEN_TTL_CEILING_SECONDS = 86400
DEFAULT_JWKS_REFRESH_SECONDS = 300
DEFAULT_JWKS_MIN_REFRESH_SECONDS = 30
TRUST_RELOAD_CHECK_SECONDS = 5.0
REPLAY_CACHE_MAX_ENTRIES = 50_000
VERIFIED_CACHE_MAX_ENTRIES = 10_000
JWKS_FETCH_TIMEOUT_SECONDS = 5.0
#: How often the registry replay store deletes rows past their deadline.
REPLAY_PRUNE_INTERVAL_SECONDS = 60.0


@dataclass(frozen=True)
class Scope:
    name: str
    audience: str
    #: A single-use scope consumes the token's ``jti``: a second presentation
    #: of the SAME token is a replay. Reusable scopes (invoke, read,
    #: campaign.run, program.govern) are held by long-running pods whose
    #: projected token is presented on every call until the kubelet rotates
    #: it — single use would break them; their exposure is bounded by ttl.
    single_use: bool
    description: str


SCOPES: dict[str, Scope] = {
    "invoke": Scope(
        "invoke",
        "model-serving:invoke",
        False,
        "learner-traffic inference: POST /v1/{model}/invoke and /shadow-invoke",
    ),
    "binding.register": Scope(
        "binding.register",
        "model-serving:binding.register",
        True,
        "register a deployment binding at a NON-traffic stage (offline/shadow/staging)",
    ),
    "promote": Scope(
        "promote",
        "model-serving:promote",
        True,
        "register a deployment binding at a TRAFFIC stage (canary/production)",
    ),
    "rollback": Scope(
        "rollback",
        "model-serving:rollback",
        True,
        "POST /internal/deployments/{id}/rollback",
    ),
    "kill-switch": Scope(
        "kill-switch",
        "model-serving:kill-switch",
        True,
        "engage/release the gateway kill switch for a model",
    ),
    "campaign.run": Scope(
        "campaign.run",
        "model-serving:campaign.run",
        False,
        "training-runner protocol: claim / heartbeat / suspend / complete / fail",
    ),
    "program.govern": Scope(
        "program.govern",
        "model-serving:program.govern",
        False,
        "human-proxied model-program governance (sources, grants, manifests, "
        "base models, campaign create/transition) — the proxy forwards the human actorId",
    ),
    "read": Scope(
        "read",
        "model-serving:read",
        False,
        "read-only registry, readiness and model-program GET routes",
    ),
    # C11: the ceiling's own re-measure. A subject holding `invoke` AND this
    # scope, whose request declares trafficDataClass=synthetic, is served
    # from the model's newest active EVALUATION binding (shadow admitted,
    # then canary/production) through the same guardrail + identity path;
    # every ledger check still applies. Without the scope, or with any other
    # traffic class, /invoke resolves traffic bindings only.
    "internal-eval": Scope(
        "internal-eval",
        "model-serving:internal-eval",
        False,
        "synthetic-only internal evaluation lane: /invoke may resolve a shadow-capped "
        "pool's newest active shadow binding when the request declares "
        "trafficDataClass=synthetic",
    ),
}
AUDIENCE_TO_SCOPE: dict[str, str] = {s.audience: s.name for s in SCOPES.values()}
#: Scopes the legacy platform static token implies (everything but the
#: runner protocol, which has always had its own narrow credential).
_STATIC_SERVICE_SCOPES: frozenset[str] = frozenset(SCOPES) - {"campaign.run"}
_STATIC_RUNNER_SCOPES: frozenset[str] = frozenset({"campaign.run"})


# ── Errors ─────────────────────────────────────────────────────────────────


class TrustConfigError(ValueError):
    """The trust document is missing, unparsable or unsafe. Carries every
    problem found so an operator fixes them in one pass."""

    def __init__(self, problems: list[str]):
        super().__init__("workload trust document rejected: " + "; ".join(problems))
        self.problems = problems


class AuthRejected(Exception):
    """A fail-closed authorization decision. ``status`` is the HTTP status
    the gateway answers with: 401 = no acceptable credential, 403 = a valid
    credential for this gateway that is not authorized for the operation,
    503 = the gate is closed by configuration."""

    def __init__(self, status: int, reason: str, message: str = ""):
        super().__init__(f"{status} {reason}: {message}" if message else f"{status} {reason}")
        self.status = status
        self.reason = reason
        self.message = message or reason

    def detail(self) -> dict[str, str]:
        kind = {401: "unauthorized", 403: "forbidden"}.get(self.status, "auth_unavailable")
        return {"error": kind, "reason": self.reason, "message": self.message}


# ── Environment helpers ────────────────────────────────────────────────────


def _env(env: Mapping[str, str] | None) -> Mapping[str, str]:
    return os.environ if env is None else env


def auth_mode(env: Mapping[str, str] | None = None) -> str:
    """Configured mode; unset means ``static`` (which production refuses)."""
    return (_env(env).get(AUTH_MODE_ENV, "") or "static").strip().lower()


def is_production(env: Mapping[str, str] | None = None) -> bool:
    from model_serving_svc.config_validator import is_production as _is_production

    return _is_production(dict(_env(env)))


def parse_sunset(raw: str | None) -> datetime | None:
    """``MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC`` as an aware datetime, or
    ``None`` when unset/unparsable/naive (an ambiguous sunset is no sunset)."""
    if raw is None or not raw.strip():
        return None
    try:
        parsed = datetime.fromisoformat(raw.strip())
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return None
    return parsed.astimezone(UTC)


# ── Trust document ─────────────────────────────────────────────────────────


@dataclass(frozen=True)
class IssuerConfig:
    issuer: str
    jwks_file: str | None = None
    jwks_url: str | None = None
    jwks_bearer_token_file: str | None = None
    jwks_ca_file: str | None = None
    algorithms: tuple[str, ...] = SUPPORTED_ALGORITHMS
    max_token_ttl_seconds: int = DEFAULT_MAX_TOKEN_TTL_SECONDS
    refresh_interval_seconds: int = DEFAULT_JWKS_REFRESH_SECONDS
    min_refresh_interval_seconds: int = DEFAULT_JWKS_MIN_REFRESH_SECONDS


@dataclass(frozen=True)
class TrustDocument:
    issuers: dict[str, IssuerConfig]
    #: (issuer, subject) → granted scopes
    grants: dict[tuple[str, str], frozenset[str]]
    #: (issuer, subject) → model-program operation ids the workload may
    #: perform AS ITSELF (C02 ``automationOperations``); never a human-only
    #: decision (parse_trust_document refuses those).
    automation_operations: dict[tuple[str, str], frozenset[str]] = field(default_factory=dict)
    #: (issuer, subject) → the ``users.id`` the automation's rows are
    #: attributed to (``automationActorId``; the FK on every governance row).
    automation_actor_ids: dict[tuple[str, str], str] = field(default_factory=dict)
    revoked_jti: frozenset[str] = frozenset()
    revoked_subjects: frozenset[tuple[str, str]] = frozenset()
    revoked_kids: frozenset[tuple[str, str]] = frozenset()
    clock_skew_seconds: int = DEFAULT_CLOCK_SKEW_SECONDS
    single_use_overrides: dict[str, bool] = field(default_factory=dict)
    digest: str = ""

    def scope_single_use(self, scope: str) -> bool:
        return self.single_use_overrides.get(scope, SCOPES[scope].single_use)

    def summary(self) -> dict[str, Any]:
        """Operator-facing, secret-free description of the trust posture."""
        return {
            "digest": self.digest,
            "issuers": [
                {
                    "issuer": cfg.issuer,
                    "jwksSource": "file" if cfg.jwks_file else "url",
                    "algorithms": list(cfg.algorithms),
                    "maxTokenTtlSeconds": cfg.max_token_ttl_seconds,
                }
                for cfg in self.issuers.values()
            ],
            "grants": [
                {
                    "issuer": iss,
                    "subject": sub,
                    "scopes": sorted(scopes),
                    **(
                        {
                            "automationOperations": sorted(
                                self.automation_operations.get((iss, sub), ())
                            )
                        }
                        if (iss, sub) in self.automation_operations
                        else {}
                    ),
                }
                for (iss, sub), scopes in sorted(self.grants.items())
            ],
            "humanDelegationIssuer": HUMAN_DELEGATION_ISSUER in self.issuers,
            "revocations": {
                "jti": len(self.revoked_jti),
                "subjects": len(self.revoked_subjects),
                "kids": len(self.revoked_kids),
            },
            "clockSkewSeconds": self.clock_skew_seconds,
            "singleUseScopes": sorted(s for s in SCOPES if self.scope_single_use(s)),
        }


def _int_field(
    obj: Mapping[str, Any], key: str, default: int, lo: int, hi: int, problems: list[str], ctx: str
) -> int:
    raw = obj.get(key, default)
    if isinstance(raw, bool) or not isinstance(raw, int):
        problems.append(f"{ctx}.{key} must be an integer")
        return default
    if raw < lo or raw > hi:
        problems.append(f"{ctx}.{key}={raw} outside {lo}..{hi}")
        return default
    return raw


def _parse_issuer(entry: Any, problems: list[str]) -> IssuerConfig | None:
    if not isinstance(entry, dict):
        problems.append("issuers[] entry must be an object")
        return None
    issuer = entry.get("issuer")
    ctx = f"issuer {issuer!r}"
    if not isinstance(issuer, str) or not issuer.strip():
        problems.append("issuers[].issuer must be a non-empty string")
        return None
    jwks_file = entry.get("jwksFile")
    jwks_url = entry.get("jwksUrl")
    if bool(jwks_file) == bool(jwks_url):
        problems.append(f"{ctx} must set exactly one of jwksFile / jwksUrl")
    if jwks_file is not None and (not isinstance(jwks_file, str) or not jwks_file.strip()):
        problems.append(f"{ctx}.jwksFile must be a non-empty path")
    if jwks_url is not None and (
        not isinstance(jwks_url, str) or not jwks_url.lower().startswith("https://")
    ):
        problems.append(f"{ctx}.jwksUrl must be an https:// URL")
    for key in ("jwksBearerTokenFile", "jwksCaFile"):
        value = entry.get(key)
        if value is not None and (not isinstance(value, str) or not value.strip()):
            problems.append(f"{ctx}.{key} must be a non-empty path when set")
    algs_raw = entry.get("algorithms", list(SUPPORTED_ALGORITHMS))
    algorithms: tuple[str, ...] = ()
    if (
        not isinstance(algs_raw, list)
        or not algs_raw
        or not all(isinstance(a, str) for a in algs_raw)
    ):
        problems.append(f"{ctx}.algorithms must be a non-empty list of strings")
    else:
        bad = [a for a in algs_raw if a not in SUPPORTED_ALGORITHMS]
        if bad:
            problems.append(
                f"{ctx}.algorithms contains unsupported {bad} (allowed: {list(SUPPORTED_ALGORITHMS)})"
            )
        algorithms = tuple(a for a in algs_raw if a in SUPPORTED_ALGORITHMS)
    max_ttl = _int_field(
        entry,
        "maxTokenTtlSeconds",
        DEFAULT_MAX_TOKEN_TTL_SECONDS,
        60,
        MAX_TOKEN_TTL_CEILING_SECONDS,
        problems,
        ctx,
    )
    refresh = _int_field(
        entry, "jwksRefreshSeconds", DEFAULT_JWKS_REFRESH_SECONDS, 10, 86400, problems, ctx
    )
    min_refresh = _int_field(
        entry, "jwksMinRefreshSeconds", DEFAULT_JWKS_MIN_REFRESH_SECONDS, 1, 3600, problems, ctx
    )
    return IssuerConfig(
        issuer=issuer.strip(),
        jwks_file=str(jwks_file).strip()
        if isinstance(jwks_file, str) and jwks_file.strip()
        else None,
        jwks_url=str(jwks_url).strip() if isinstance(jwks_url, str) and jwks_url.strip() else None,
        jwks_bearer_token_file=entry.get("jwksBearerTokenFile") or None,
        jwks_ca_file=entry.get("jwksCaFile") or None,
        algorithms=algorithms or SUPPORTED_ALGORITHMS,
        max_token_ttl_seconds=max_ttl,
        refresh_interval_seconds=refresh,
        min_refresh_interval_seconds=min_refresh,
    )


def _parse_automation_grant(
    entry: Mapping[str, Any],
    key: tuple[str, str],
    scopes: list[str],
    automation_ops: dict[tuple[str, str], frozenset[str]],
    automation_actors: dict[tuple[str, str], str],
    problems: list[str],
) -> None:
    """C02 ``automationOperations`` / ``automationActorId`` on a grant: the
    model-program operations a workload may perform AS ITSELF. Human-only
    decisions are refused at parse time (structural: no document can grant
    them), the actor id must be a uuid (the ``users.id`` FK every governance
    row carries) and the grant must hold ``program.govern`` (the scope the
    routes demand before any operation is considered)."""
    from model_serving_svc.human_delegation import OPERATIONS

    raw_ops = entry.get("automationOperations")
    raw_actor = entry.get("automationActorId")
    if raw_ops is None and raw_actor is None:
        return
    ctx = f"grant for {key[1]!r}"
    if (
        not isinstance(raw_ops, list)
        or not raw_ops
        or not all(isinstance(op, str) for op in raw_ops)
    ):
        problems.append(f"{ctx}.automationOperations must be a non-empty list of operation ids")
        return
    unknown = sorted(op for op in raw_ops if op not in OPERATIONS)
    if unknown:
        problems.append(f"{ctx}.automationOperations names unknown operation(s) {unknown}")
        return
    human_only = sorted(op for op in raw_ops if OPERATIONS[op].human_only)
    if human_only:
        problems.append(
            f"{ctx}.automationOperations names human-only decision(s) {human_only}; "
            "automation can never approve, qualify or decide"
        )
        return
    if "program.govern" not in scopes:
        problems.append(f"{ctx}.automationOperations requires the program.govern scope")
        return
    try:
        actor = str(uuid.UUID(str(raw_actor)))
    except (ValueError, TypeError):
        problems.append(f"{ctx}.automationActorId must be the uuid of the automation's users row")
        return
    automation_ops[key] = frozenset(raw_ops)
    automation_actors[key] = actor


def parse_trust_document(document: Any) -> TrustDocument:
    """Parse + validate a trust document. Raises :class:`TrustConfigError`
    listing every problem; a document with zero issuers or zero grants is
    refused (an empty trust document would make every call fail with an
    unhelpful reason — better to refuse boot with a clear one)."""
    problems: list[str] = []
    if not isinstance(document, dict):
        raise TrustConfigError(["trust document must be a JSON object"])
    issuers: dict[str, IssuerConfig] = {}
    raw_issuers = document.get("issuers")
    if not isinstance(raw_issuers, list) or not raw_issuers:
        problems.append("issuers must be a non-empty array")
    else:
        for entry in raw_issuers:
            cfg = _parse_issuer(entry, problems)
            if cfg is None:
                continue
            if cfg.issuer in issuers:
                problems.append(f"duplicate issuer {cfg.issuer!r}")
            issuers[cfg.issuer] = cfg

    grants: dict[tuple[str, str], frozenset[str]] = {}
    automation_ops: dict[tuple[str, str], frozenset[str]] = {}
    automation_actors: dict[tuple[str, str], str] = {}
    raw_grants = document.get("grants")
    if not isinstance(raw_grants, list) or not raw_grants:
        problems.append("grants must be a non-empty array")
    else:
        for entry in raw_grants:
            if not isinstance(entry, dict):
                problems.append("grants[] entry must be an object")
                continue
            issuer = entry.get("issuer")
            subject = entry.get("subject")
            scopes = entry.get("scopes")
            if not isinstance(issuer, str) or issuer not in issuers:
                problems.append(
                    f"grant for subject {subject!r} names an unconfigured issuer {issuer!r}"
                )
                continue
            if not isinstance(subject, str) or not subject.strip():
                problems.append(f"grant under issuer {issuer!r} has an empty subject")
                continue
            if (
                not isinstance(scopes, list)
                or not scopes
                or not all(isinstance(s, str) for s in scopes)
            ):
                problems.append(f"grant for {subject!r} must list at least one scope")
                continue
            unknown = sorted(s for s in scopes if s not in SCOPES)
            if unknown:
                problems.append(
                    f"grant for {subject!r} names unknown scope(s) {unknown}; allowed: {sorted(SCOPES)}"
                )
                continue
            key = (issuer, subject.strip())
            if key in grants:
                problems.append(
                    f"duplicate grant for {subject!r} under {issuer!r} (merge the scopes into one entry)"
                )
                continue
            grants[key] = frozenset(scopes)
            _parse_automation_grant(entry, key, scopes, automation_ops, automation_actors, problems)

    revocations = document.get("revocations", {}) or {}
    revoked_jti: set[str] = set()
    revoked_subjects: set[tuple[str, str]] = set()
    revoked_kids: set[tuple[str, str]] = set()
    if not isinstance(revocations, dict):
        problems.append("revocations must be an object")
    else:
        for value in revocations.get("jti", []) or []:
            if isinstance(value, str) and value.strip():
                revoked_jti.add(value.strip())
            else:
                problems.append("revocations.jti entries must be non-empty strings")
        for entry in revocations.get("subjects", []) or []:
            if (
                isinstance(entry, dict)
                and isinstance(entry.get("issuer"), str)
                and isinstance(entry.get("subject"), str)
            ):
                revoked_subjects.add((entry["issuer"], entry["subject"].strip()))
            else:
                problems.append("revocations.subjects entries must be {issuer, subject} objects")
        for entry in revocations.get("kids", []) or []:
            if (
                isinstance(entry, dict)
                and isinstance(entry.get("issuer"), str)
                and isinstance(entry.get("kid"), str)
            ):
                revoked_kids.add((entry["issuer"], entry["kid"]))
            else:
                problems.append("revocations.kids entries must be {issuer, kid} objects")

    skew = _int_field(
        document,
        "clockSkewSeconds",
        DEFAULT_CLOCK_SKEW_SECONDS,
        0,
        MAX_CLOCK_SKEW_SECONDS,
        problems,
        "trust",
    )

    overrides: dict[str, bool] = {}
    raw_policy = document.get("scopePolicy", {}) or {}
    if not isinstance(raw_policy, dict):
        problems.append("scopePolicy must be an object")
    else:
        for name, policy in raw_policy.items():
            if name not in SCOPES:
                problems.append(f"scopePolicy names unknown scope {name!r}")
                continue
            if not isinstance(policy, dict) or not isinstance(policy.get("singleUse"), bool):
                problems.append(f"scopePolicy.{name}.singleUse must be a boolean")
                continue
            overrides[name] = policy["singleUse"]

    if problems:
        raise TrustConfigError(problems)
    canonical = json.dumps(document, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return TrustDocument(
        issuers=issuers,
        grants=grants,
        automation_operations=automation_ops,
        automation_actor_ids=automation_actors,
        revoked_jti=frozenset(revoked_jti),
        revoked_subjects=frozenset(revoked_subjects),
        revoked_kids=frozenset(revoked_kids),
        clock_skew_seconds=skew,
        single_use_overrides=overrides,
        digest="sha256:" + hashlib.sha256(canonical).hexdigest(),
    )


def trust_configured(env: Mapping[str, str] | None = None) -> bool:
    source = _env(env)
    return bool(source.get(TRUST_FILE_ENV, "").strip() or source.get(TRUST_JSON_ENV, "").strip())


def load_trust_document(env: Mapping[str, str] | None = None) -> TrustDocument | None:
    """Load from ``MODEL_SERVING_WORKLOAD_TRUST_FILE`` (preferred) or the
    inline ``MODEL_SERVING_WORKLOAD_TRUST_JSON``. ``None`` when neither is
    set; :class:`TrustConfigError` when set but unusable."""
    source = _env(env)
    path = source.get(TRUST_FILE_ENV, "").strip()
    inline = source.get(TRUST_JSON_ENV, "").strip()
    if path:
        try:
            with open(path, encoding="utf-8") as handle:
                raw = json.load(handle)
        except OSError as exc:
            raise TrustConfigError(
                [f"{TRUST_FILE_ENV}={path!r} unreadable: {exc.strerror or exc}"]
            ) from None
        except ValueError as exc:
            raise TrustConfigError(
                [f"{TRUST_FILE_ENV}={path!r} is not valid JSON: {exc}"]
            ) from None
        return parse_trust_document(raw)
    if inline:
        try:
            raw = json.loads(inline)
        except ValueError as exc:
            raise TrustConfigError([f"{TRUST_JSON_ENV} is not valid JSON: {exc}"]) from None
        return parse_trust_document(raw)
    return None


# ── JWKS cache with rotation ───────────────────────────────────────────────


JwksFetcher = Callable[[IssuerConfig], Any]


def default_jwks_fetcher(cfg: IssuerConfig) -> Any:
    """Read the JWKS document from the issuer's file or https URL."""
    if cfg.jwks_file:
        with open(cfg.jwks_file, encoding="utf-8") as handle:
            return json.load(handle)
    assert cfg.jwks_url is not None  # enforced by parse_trust_document
    import httpx

    headers: dict[str, str] = {"accept": "application/json"}
    if cfg.jwks_bearer_token_file:
        with open(cfg.jwks_bearer_token_file, encoding="utf-8") as handle:
            bearer = handle.read().strip()
        if bearer:
            headers[AUTHORIZATION_HEADER] = f"Bearer {bearer}"
    verify: str | bool = cfg.jwks_ca_file if cfg.jwks_ca_file else True
    with httpx.Client(timeout=JWKS_FETCH_TIMEOUT_SECONDS, verify=verify) as client:
        response = client.get(cfg.jwks_url, headers=headers)
    response.raise_for_status()
    return response.json()


@dataclass
class _JwksCache:
    keys: dict[str, JwkKey] = field(default_factory=dict)
    loaded_at: float | None = None
    last_attempt_at: float | None = None
    source_mtime: float | None = None
    version: int = 0


class ReplayCache:
    """PROCESS-LOCAL single-use ``jti`` tracking, bounded. An entry lives
    until its ``deadline`` — ``exp + clockSkewSeconds``, the last instant the
    verifier could still accept the token (an entry that lapsed at ``exp``
    would re-open a replay window for the whole skew grace). When the cache
    is FULL after pruning, new single-use tokens are REFUSED
    (``replay-cache-full``) rather than evicting an entry — eviction would
    re-open a replay window too. On its own this is one replica's memory;
    :class:`SharedReplayStore` puts the registry in front of it."""

    def __init__(self, max_entries: int = REPLAY_CACHE_MAX_ENTRIES):
        self.max_entries = max_entries
        self._seen: dict[str, float] = {}

    def _prune(self, now: float) -> None:
        expired = [jti for jti, deadline in self._seen.items() if deadline <= now]
        for jti in expired:
            del self._seen[jti]

    def seen(self, jti: str, now: float) -> bool:
        deadline = self._seen.get(jti)
        return deadline is not None and deadline > now

    def record(self, jti: str, deadline: float, now: float) -> None:
        """Best-effort record (used as the fast path in front of the registry:
        a full cache is not an error there — the registry is the authority)."""
        self._prune(now)
        if len(self._seen) < self.max_entries:
            self._seen[jti] = deadline

    def check_and_record(self, jti: str, deadline: float, now: float) -> str | None:
        """``None`` when fresh (and now recorded); otherwise the rejection reason."""
        if self.seen(jti, now):
            return "replay-detected"
        self._prune(now)
        if jti in self._seen:
            return "replay-detected"
        if len(self._seen) >= self.max_entries:
            return "replay-cache-full"
        self._seen[jti] = deadline
        return None

    def __len__(self) -> int:
        return len(self._seen)


_CONSUME_JTI = text(
    """INSERT INTO model_serving_consumed_jti (issuer, jti, scope, subject, expires_at)
       VALUES (:issuer, :jti, :scope, :subject, to_timestamp(:deadline))
       ON CONFLICT (issuer, jti) DO NOTHING"""
)
_PRUNE_JTI = text("DELETE FROM model_serving_consumed_jti WHERE expires_at < to_timestamp(:now)")
_SEEN_JTI = text(
    """SELECT 1 FROM model_serving_consumed_jti
       WHERE issuer = :issuer AND jti = :jti AND expires_at > to_timestamp(:now) LIMIT 1"""
)


class SharedReplayStore:
    """Single-use ``jti`` registry shared by EVERY gateway replica.

    Authority is the registry database (``model_serving_consumed_jti``): the
    primary key makes a second INSERT of the same (issuer, jti) a no-op, and
    the no-op IS the replay — on every replica, not only the one that saw the
    token first. A :class:`ReplayCache` sits in front as a fast path. Without
    a registry engine (local/test) the cache is the only authority, reported
    as ``kind == "process-local"`` (every audit line carries it; production
    refuses it at boot). With an engine that fails — table missing, database
    down — single-use operations are refused (``replay-store-unprovisioned``
    / ``replay-store-unavailable``), never downgraded to per-replica memory.
    """

    def __init__(
        self,
        engine_provider: Callable[[], Any] | None = None,
        local: ReplayCache | None = None,
        prune_interval_seconds: float = REPLAY_PRUNE_INTERVAL_SECONDS,
    ):
        self._engine_provider = (
            engine_provider if engine_provider is not None else shared_state.registry_engine
        )
        self.local = local if local is not None else ReplayCache()
        self._prune_interval = prune_interval_seconds
        self._last_prune_at: float | None = None
        self._lock = threading.Lock()

    @classmethod
    def process_local(cls) -> SharedReplayStore:
        """A store with no registry — what a unit test or a local run gets."""
        return cls(engine_provider=lambda: None)

    @property
    def kind(self) -> str:
        return "registry" if self._engine_provider() is not None else "process-local"

    def check_and_record(
        self,
        issuer: str,
        jti: str,
        deadline: float,
        now: float,
        *,
        scope: str,
        subject: str,
    ) -> str | None:
        """``None`` when the token is fresh (and now consumed everywhere);
        otherwise the rejection reason."""
        key = f"{issuer}|{jti}"
        engine = self._engine_provider()
        with self._lock:
            if engine is None:
                return self.local.check_and_record(key, deadline, now)
            if self.local.seen(key, now):
                return "replay-detected"
        verdict = self._consume_in_registry(engine, issuer, jti, deadline, now, scope, subject)
        if verdict is None:
            with self._lock:
                self.local.record(key, deadline, now)
        return verdict

    def is_consumed(self, issuer: str, jti: str, now: float) -> str | None:
        """Read-only probe (C02 worker credentials: retired on complete/fail,
        checked on every later presentation WITHOUT consuming). ``None`` when
        unseen, ``consumed`` when recorded, else the store failure reason."""
        key = f"{issuer}|{jti}"
        engine = self._engine_provider()
        with self._lock:
            if self.local.seen(key, now):
                return "consumed"
            if engine is None:
                return None
        try:
            with engine.connect() as conn:
                row = conn.execute(_SEEN_JTI, {"issuer": issuer, "jti": jti, "now": now}).first()
        except Exception as exc:
            return f"replay-store-{shared_state.classify_db_error(exc)}"
        return "consumed" if row is not None else None

    def _consume_in_registry(
        self,
        engine: Any,
        issuer: str,
        jti: str,
        deadline: float,
        now: float,
        scope: str,
        subject: str,
    ) -> str | None:
        prune = self._last_prune_at is None or now - self._last_prune_at >= self._prune_interval
        try:
            with engine.begin() as conn:
                if prune:
                    conn.execute(_PRUNE_JTI, {"now": now})
                    self._last_prune_at = now
                inserted = conn.execute(
                    _CONSUME_JTI,
                    {
                        "issuer": issuer,
                        "jti": jti,
                        "scope": scope,
                        "subject": subject,
                        "deadline": deadline,
                    },
                ).rowcount
        except Exception as exc:
            status = shared_state.classify_db_error(exc)
            logger.error(
                json.dumps(
                    {
                        "event": "auth_replay_store_failed",
                        "status": status,
                        "error": type(exc).__name__,
                        "scope": scope,
                        "subject": subject,
                        "jtiDigest": _jti_digest(jti),
                    }
                )
            )
            return f"replay-store-{status}"
        return None if inserted == 1 else "replay-detected"


class IdentityState:
    """Process-wide verifier state: trust document (hot-reloaded when its
    file changes), per-issuer JWKS caches, replay cache and a bounded cache
    of signature-verified claims. Tests construct their own."""

    def __init__(
        self,
        fetcher: JwksFetcher | None = None,
        replay_store: SharedReplayStore | None = None,
    ):
        self._lock = threading.Lock()
        self._fetcher: JwksFetcher = fetcher or default_jwks_fetcher
        self._trust: TrustDocument | None = None
        self._trust_error: TrustConfigError | None = None
        self._trust_signature: tuple[str, str, float | None] | None = None
        self._trust_checked_at: float | None = None
        self._jwks: dict[str, _JwksCache] = {}
        self.replay: SharedReplayStore = (
            replay_store if replay_store is not None else SharedReplayStore()
        )
        self._verified: dict[str, tuple[dict[str, Any], str, str, int]] = {}
        self._version = 0

    # ── trust ──────────────────────────────────────────────────────────

    def _trust_signature_now(self, env: Mapping[str, str]) -> tuple[str, str, float | None]:
        path = env.get(TRUST_FILE_ENV, "").strip()
        inline = env.get(TRUST_JSON_ENV, "").strip()
        mtime: float | None = None
        if path:
            try:
                mtime = os.stat(path).st_mtime
            except OSError:
                mtime = None
        return (path, hashlib.sha256(inline.encode("utf-8")).hexdigest() if inline else "", mtime)

    def trust(
        self, env: Mapping[str, str] | None = None, now: float | None = None
    ) -> TrustDocument | None:
        source = _env(env)
        current = time.time() if now is None else now
        with self._lock:
            stale = (
                self._trust_checked_at is None
                or current - self._trust_checked_at >= TRUST_RELOAD_CHECK_SECONDS
                or now is not None  # explicit clock → tests want determinism, always re-check
            )
            if stale:
                signature = self._trust_signature_now(source)
                self._trust_checked_at = current
                if signature != self._trust_signature or (
                    self._trust is None and self._trust_error is None
                ):
                    try:
                        self._trust = load_trust_document(source)
                        self._trust_error = None
                    except TrustConfigError as exc:
                        self._trust = None
                        self._trust_error = exc
                        logger.error(
                            json.dumps(
                                {"event": "auth_trust_reload_failed", "problems": exc.problems}
                            )
                        )
                    self._trust_signature = signature
                    self._version += 1
                    self._verified.clear()
            if self._trust_error is not None:
                raise self._trust_error
            return self._trust

    # ── jwks ───────────────────────────────────────────────────────────

    def _refresh_jwks(self, cfg: IssuerConfig, cache: _JwksCache, now: float) -> None:
        """Fetch + apply one JWKS. Called WITHOUT the lock held: a ``jwksUrl``
        fetch may block for up to ``JWKS_FETCH_TIMEOUT_SECONDS`` and must not
        stall every other request's key lookup. The caller has already
        stamped ``last_attempt_at`` under the lock, so a failed attempt is
        rate-limited exactly like a successful one."""
        try:
            keys = parse_jwks(self._fetcher(cfg))
        except Exception as exc:
            logger.warning(
                json.dumps(
                    {
                        "event": "auth_jwks_refresh_failed",
                        "issuer": cfg.issuer,
                        "error": type(exc).__name__,
                    }
                )
            )
            return
        mtime: float | None = None
        if cfg.jwks_file:
            try:
                mtime = os.stat(cfg.jwks_file).st_mtime
            except OSError:
                mtime = None
        with self._lock:
            if keys != cache.keys:
                self._version += 1
                self._verified.clear()
            cache.keys = keys
            cache.loaded_at = now
            cache.version = self._version
            cache.source_mtime = mtime
        logger.info(
            json.dumps({"event": "auth_jwks_loaded", "issuer": cfg.issuer, "kids": sorted(keys)})
        )

    @staticmethod
    def _attempt_allowed(cfg: IssuerConfig, cache: _JwksCache, now: float) -> bool:
        """One fetch attempt per ``jwksMinRefreshSeconds`` REGARDLESS of
        outcome — an unreachable issuer must not turn every request into a
        fetch (nor an attacker spraying unknown kids)."""
        last = cache.last_attempt_at
        return last is None or now - last >= cfg.min_refresh_interval_seconds

    @staticmethod
    def _file_changed(cfg: IssuerConfig, cache: _JwksCache) -> bool:
        if not cfg.jwks_file or cache.loaded_at is None:
            return False
        try:
            return os.stat(cfg.jwks_file).st_mtime != cache.source_mtime
        except OSError:
            return False

    def key_for(self, cfg: IssuerConfig, kid: str, now: float) -> JwkKey | None:
        with self._lock:
            cache = self._jwks.setdefault(cfg.issuer, _JwksCache())
            # A changed mounted file is re-read immediately (local, cheap —
            # this is how a ConfigMap rotation lands without a restart); the
            # initial load and the periodic refresh are rate-limited.
            due = cache.loaded_at is None or now - cache.loaded_at >= cfg.refresh_interval_seconds
            fetch = self._file_changed(cfg, cache) or (
                due and self._attempt_allowed(cfg, cache, now)
            )
            if fetch:
                cache.last_attempt_at = now
        if fetch:
            self._refresh_jwks(cfg, cache, now)
        with self._lock:
            key = cache.keys.get(kid)
            # Unknown kid: the issuer may have rotated. At most one refresh
            # per min-interval, shared with the periodic path above.
            refetch = key is None and self._attempt_allowed(cfg, cache, now)
            if refetch:
                cache.last_attempt_at = now
        if refetch:
            self._refresh_jwks(cfg, cache, now)
            with self._lock:
                key = cache.keys.get(kid)
        return key

    def jwks_attempts(self, issuer: str) -> float | None:
        """Last fetch attempt time for an issuer (operator/test visibility)."""
        with self._lock:
            return self._jwks.get(issuer, _JwksCache()).last_attempt_at

    def known_kids(self, issuer: str) -> list[str]:
        with self._lock:
            return sorted(self._jwks.get(issuer, _JwksCache()).keys)

    # ── verified-claims cache ──────────────────────────────────────────

    @property
    def version(self) -> int:
        return self._version

    def cached_claims(self, token_digest: str) -> tuple[dict[str, Any], str, str] | None:
        with self._lock:
            entry = self._verified.get(token_digest)
            if entry is None:
                return None
            claims, kid, issuer, version = entry
            if version != self._version:
                del self._verified[token_digest]
                return None
            return claims, kid, issuer

    def remember_claims(
        self, token_digest: str, claims: dict[str, Any], kid: str, issuer: str
    ) -> None:
        with self._lock:
            if len(self._verified) >= VERIFIED_CACHE_MAX_ENTRIES:
                return  # full: verify every time rather than evict
            self._verified[token_digest] = (claims, kid, issuer, self._version)

    def reset(self) -> None:
        with self._lock:
            self._trust = None
            self._trust_error = None
            self._trust_signature = None
            self._trust_checked_at = None
            self._jwks.clear()
            self.replay = SharedReplayStore(engine_provider=self.replay._engine_provider)
            self._verified.clear()
            self._version += 1


_STATE = IdentityState()


def get_state() -> IdentityState:
    return _STATE


def reset_state_for_tests(fetcher: JwksFetcher | None = None) -> IdentityState:
    """Tests: drop every cache, re-resolve the replay store from the registry
    engine (``db.get_engine`` at call time) and (optionally) install a JWKS
    fetcher."""
    _STATE.reset()
    _STATE.replay = SharedReplayStore()
    if fetcher is not None:
        _STATE._fetcher = fetcher  # test seam on the module singleton
    else:
        _STATE._fetcher = default_jwks_fetcher
    return _STATE


# ── Principal ──────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class WorkloadPrincipal:
    """The verified caller. Carries NO bearer material."""

    auth_mode: str  # identity | static | static-runner | anonymous-legacy
    subject: str
    issuer: str | None
    scopes: frozenset[str]
    scope: str  # the scope this request was authorized under
    request_id: str
    jti_digest: str | None = None
    kid: str | None = None
    expires_at: float | None = None
    #: Which store consumed the jti for a single-use scope (``registry`` /
    #: ``process-local``); ``None`` for reusable scopes and static credentials.
    replay_store: str | None = None
    #: C02: model-program operations this workload may perform AS ITSELF
    #: (trust-document ``automationOperations``); empty for every other caller.
    automation_operations: frozenset[str] = frozenset()
    #: The ``users.id`` the automation's governance rows are attributed to.
    automation_actor_id: str | None = None

    def has_scope(self, scope: str) -> bool:
        return scope in self.scopes

    def may_automate(self, operation: str) -> bool:
        return operation in self.automation_operations and self.automation_actor_id is not None

    def audit(self) -> dict[str, Any]:
        return {
            "authMode": self.auth_mode,
            "subject": self.subject,
            "issuer": self.issuer,
            "scope": self.scope,
            "scopes": sorted(self.scopes),
            "requestId": self.request_id,
            "jtiDigest": self.jti_digest,
            "kid": self.kid,
            "replayStore": self.replay_store,
        }


def _jti_digest(jti: str | None) -> str | None:
    if not jti:
        return None
    return hashlib.sha256(jti.encode("utf-8")).hexdigest()[:16]


def _audit(
    outcome: str,
    *,
    reason: str,
    route: str,
    request_id: str,
    auth_mode: str,
    scope: str,
    subject: str | None = None,
    issuer: str | None = None,
    jti_digest: str | None = None,
    kid: str | None = None,
    replay_store: str | None = None,
) -> None:
    record = {
        "event": "auth_decision",
        "outcome": outcome,
        "reason": reason,
        "route": route,
        "requestId": request_id,
        "authMode": auth_mode,
        "scope": scope,
        "subject": subject,
        "issuer": issuer,
        "jtiDigest": jti_digest,
        "kid": kid,
        "replayStore": replay_store,
    }
    line = json.dumps(record, sort_keys=True)
    if outcome == "accepted":
        logger.info(line)
    else:
        logger.warning(line)


# ── Token verification ─────────────────────────────────────────────────────


def _decode_segment(segment: str, what: str) -> dict[str, Any]:
    try:
        decoded = json.loads(b64url_decode(segment))
    except (ValueError, UnicodeDecodeError):
        raise AuthRejected(401, "malformed-token", f"undecodable {what}") from None
    if not isinstance(decoded, dict):
        raise AuthRejected(401, "malformed-token", f"{what} is not a JSON object")
    return decoded


def _numeric(claims: Mapping[str, Any], name: str) -> float | None:
    value = claims.get(name)
    if value is None or isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return float(value)


def _verify_signature_and_header(
    token: str, trust: TrustDocument, state: IdentityState, now: float
) -> tuple[dict[str, Any], str, str]:
    """Header allowlist + issuer + key + signature. Returns (claims, kid, issuer)."""
    if len(token.encode("utf-8", "replace")) > MAX_TOKEN_BYTES:
        raise AuthRejected(401, "token-too-large")
    parts = token.split(".")
    # The signature segment MAY be empty here so an `alg: none` token is named
    # for what it is (algorithm-not-allowed) instead of a generic parse error.
    if len(parts) != 3 or not parts[0] or not parts[1]:
        raise AuthRejected(401, "malformed-token", "expected header.payload.signature")
    header_b64, payload_b64, signature_b64 = parts
    header = _decode_segment(header_b64, "header")
    alg = header.get("alg")
    if not isinstance(alg, str) or alg not in SUPPORTED_ALGORITHMS:
        raise AuthRejected(
            401, "algorithm-not-allowed", f"alg {alg!r} is not one of {list(SUPPORTED_ALGORITHMS)}"
        )
    typ = header.get("typ")
    if typ is not None and (not isinstance(typ, str) or typ.upper() != "JWT"):
        raise AuthRejected(401, "token-type-not-allowed")
    if "crit" in header:
        raise AuthRejected(401, "critical-extension-unsupported")
    kid = header.get("kid")
    if not isinstance(kid, str) or not kid.strip():
        raise AuthRejected(401, "kid-required")
    claims = _decode_segment(payload_b64, "payload")
    issuer = claims.get("iss")
    if not isinstance(issuer, str) or issuer not in trust.issuers:
        raise AuthRejected(401, "issuer-not-trusted")
    cfg = trust.issuers[issuer]
    if alg not in cfg.algorithms:
        raise AuthRejected(401, "algorithm-not-allowed", f"issuer does not permit {alg}")
    if (issuer, kid) in trust.revoked_kids:
        raise AuthRejected(401, "key-revoked")
    key = state.key_for(cfg, kid, now)
    if key is None:
        raise AuthRejected(401, "unknown-kid")
    try:
        signature = b64url_decode(signature_b64)
    except ValueError:
        raise AuthRejected(401, "malformed-token", "signature is not base64url") from None
    if not _verify_jws_signature(
        key, alg, f"{header_b64}.{payload_b64}".encode("ascii"), signature
    ):
        raise AuthRejected(401, "signature-invalid")
    return claims, kid, issuer


def _validate_claims(
    claims: Mapping[str, Any], cfg: IssuerConfig, skew: int, now: float
) -> tuple[str, float, str | None, frozenset[str]]:
    """Time window, subject, audience and jti shape. Returns
    (subject, expires_at, jti, audience-derived scopes)."""
    exp = _numeric(claims, "exp")
    if exp is None:
        raise AuthRejected(401, "exp-required")
    iat = _numeric(claims, "iat")
    if iat is None:
        raise AuthRejected(401, "iat-required")
    nbf = _numeric(claims, "nbf")
    if "nbf" in claims and nbf is None:
        raise AuthRejected(401, "malformed-token", "nbf is not numeric")
    if now > exp + skew:
        raise AuthRejected(401, "token-expired")
    if nbf is not None and nbf > now + skew:
        raise AuthRejected(401, "token-not-yet-valid")
    if iat > now + skew:
        raise AuthRejected(401, "token-issued-in-future")
    if exp - iat > cfg.max_token_ttl_seconds:
        raise AuthRejected(
            401, "token-ttl-too-long", f"{int(exp - iat)}s > {cfg.max_token_ttl_seconds}s"
        )
    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject.strip():
        raise AuthRejected(401, "sub-required")
    subject = subject.strip()
    k8s = claims.get("kubernetes.io")
    if isinstance(k8s, dict):
        namespace = k8s.get("namespace")
        account = (
            k8s.get("serviceaccount", {}) if isinstance(k8s.get("serviceaccount"), dict) else {}
        )
        name = account.get("name")
        if (
            isinstance(namespace, str)
            and isinstance(name, str)
            and subject != f"system:serviceaccount:{namespace}:{name}"
        ):
            raise AuthRejected(401, "k8s-claims-inconsistent")
    aud_raw = claims.get("aud")
    audiences: list[str]
    if isinstance(aud_raw, str):
        audiences = [aud_raw]
    elif isinstance(aud_raw, list) and aud_raw and all(isinstance(a, str) for a in aud_raw):
        audiences = list(aud_raw)
    else:
        raise AuthRejected(401, "aud-required")
    foreign = [a for a in audiences if a not in AUDIENCE_TO_SCOPE]
    if foreign:
        # A token also (or only) valid for another service is a confused
        # deputy: whoever holds it could relay it here. Refuse outright.
        raise AuthRejected(401, "audience-foreign", "token audience is not a model-serving scope")
    jti = claims.get("jti")
    if jti is not None and (
        not isinstance(jti, str) or not jti.strip() or len(jti) > MAX_JTI_CHARS
    ):
        raise AuthRejected(401, "malformed-token", "jti must be a short non-empty string")
    return (
        subject,
        exp,
        (jti.strip() if isinstance(jti, str) else None),
        frozenset(AUDIENCE_TO_SCOPE[a] for a in audiences),
    )


def verify_workload_token(
    token: str,
    required: Iterable[str],
    *,
    trust: TrustDocument,
    state: IdentityState,
    now: float,
    request_id: str,
) -> WorkloadPrincipal:
    """Full pipeline for one bearer token. Raises :class:`AuthRejected`."""
    required_scopes = tuple(required)
    digest = hashlib.sha256(token.encode("utf-8", "replace")).hexdigest()
    cached = state.cached_claims(digest)
    if cached is None:
        claims, kid, issuer = _verify_signature_and_header(token, trust, state, now)
        state.remember_claims(digest, claims, kid, issuer)
    else:
        claims, kid, issuer = cached
        cfg_cached = trust.issuers.get(issuer)
        if cfg_cached is None:
            raise AuthRejected(401, "issuer-not-trusted")
        # A cache hit still consults the key set: this is what retires a
        # rotated-out kid (file change / periodic refresh) without a restart.
        if state.key_for(cfg_cached, kid, now) is None:
            raise AuthRejected(401, "unknown-kid")
    cfg = trust.issuers[issuer]
    if (issuer, kid) in trust.revoked_kids:
        raise AuthRejected(401, "key-revoked")
    subject, expires_at, jti, token_scopes = _validate_claims(
        claims, cfg, trust.clock_skew_seconds, now
    )
    if jti is not None and jti in trust.revoked_jti:
        raise AuthRejected(401, "token-revoked")
    if (issuer, subject) in trust.revoked_subjects:
        raise AuthRejected(403, "subject-revoked")
    granted = trust.grants.get((issuer, subject))
    if granted is None:
        raise AuthRejected(403, "subject-not-granted", "subject has no grant in the trust document")
    effective = token_scopes & granted
    authorized = [s for s in required_scopes if s in effective]
    if not authorized:
        raise AuthRejected(
            403,
            "scope-not-granted",
            f"operation requires one of {list(required_scopes)}; token carries {sorted(token_scopes)} "
            f"and the subject is granted {sorted(granted)}",
        )
    scope = authorized[0]
    replay_store: str | None = None
    if trust.scope_single_use(scope):
        if jti is None:
            raise AuthRejected(401, "jti-required", f"scope {scope} is single-use and needs a jti")
        # The jti stays consumed until the LAST instant the verifier could
        # still accept the token — exp plus the clock-skew grace — so a
        # replay inside the grace is refused like any other.
        replay_store = state.replay.kind
        verdict = state.replay.check_and_record(
            issuer,
            jti,
            expires_at + trust.clock_skew_seconds,
            now,
            scope=scope,
            subject=subject,
        )
        if verdict == "replay-detected":
            raise AuthRejected(
                401, "replay-detected", "this token was already used for a single-use operation"
            )
        if verdict is not None:
            raise AuthRejected(
                503,
                verdict,
                "the single-use assertion store is not usable; refusing single-use operations",
            )
    return WorkloadPrincipal(
        auth_mode="identity",
        subject=subject,
        issuer=issuer,
        scopes=frozenset(effective),
        scope=scope,
        request_id=request_id,
        jti_digest=_jti_digest(jti),
        kid=kid,
        expires_at=expires_at,
        replay_store=replay_store,
        automation_operations=trust.automation_operations.get((issuer, subject), frozenset()),
        automation_actor_id=trust.automation_actor_ids.get((issuer, subject)),
    )


def verify_signed_claims(
    token: str, *, trust: TrustDocument, state: IdentityState, now: float
) -> tuple[dict[str, Any], str, str]:
    """Header allowlist + configured issuer + key lookup (JWKS rotation) +
    signature + revoked-kid check, WITHOUT the workload claim policy — the
    shared front half of the pipeline, reused by ``human_delegation.py`` for
    the platform-admin delegation assertion (whose audience, subject and
    binding claims follow a different policy). Returns (claims, kid, issuer);
    raises :class:`AuthRejected`."""
    claims, kid, issuer = _verify_signature_and_header(token, trust, state, now)
    if (issuer, kid) in trust.revoked_kids:
        raise AuthRejected(401, "key-revoked")
    return claims, kid, issuer


# ── Static (legacy) credentials ────────────────────────────────────────────


def _static_credential_for(required: tuple[str, ...]) -> tuple[str, str, frozenset[str], str]:
    """Which legacy credential a route accepts: the runner protocol keeps its
    own narrow secret; everything else uses the platform token."""
    if "campaign.run" in required:
        return (
            RUNNER_CREDENTIAL_ENV,
            RUNNER_CREDENTIAL_HEADER,
            _STATIC_RUNNER_SCOPES,
            "static-runner",
        )
    return STATIC_CREDENTIAL_ENV, STATIC_CREDENTIAL_HEADER, _STATIC_SERVICE_SCOPES, "static"


def static_window_open(env: Mapping[str, str], now: float, production: bool) -> str | None:
    """``None`` when the static token may still be accepted in dual mode;
    otherwise the rejection reason."""
    sunset = parse_sunset(env.get(SUNSET_ENV))
    if sunset is None:
        if production:
            return "dual-mode-sunset-unconfigured"
        return None  # local/test dual mode may run without a sunset
    if now >= sunset.timestamp():
        return "static-token-sunset"
    return None


def _authorize_static(
    headers: Mapping[str, str],
    required: tuple[str, ...],
    *,
    env: Mapping[str, str],
    mode: str,
    production: bool,
    now: float,
    request_id: str,
) -> WorkloadPrincipal:
    env_name, header_name, scopes, principal_mode = _static_credential_for(required)
    if mode == "dual":
        blocker = static_window_open(env, now, production)
        if blocker == "dual-mode-sunset-unconfigured":
            raise AuthRejected(
                503, blocker, f"{SUNSET_ENV} is required for dual mode in production"
            )
        if blocker is not None:
            raise AuthRejected(
                401, blocker, "the static-token window has closed; present a workload assertion"
            )
    expected = env.get(env_name, "")
    if not expected:
        raise AuthRejected(
            503,
            "static-credential-unconfigured",
            f"{env_name} is not configured; the gateway is closed",
        )
    presented = headers.get(header_name)
    if not isinstance(presented, str) or not hmac.compare_digest(
        presented.encode("utf-8", "replace"), expected.encode("utf-8")
    ):
        label = (
            "runner token required"
            if principal_mode == "static-runner"
            else "service token required"
        )
        raise AuthRejected(401, "missing-credentials", label)
    authorized = [s for s in required if s in scopes]
    if not authorized:
        raise AuthRejected(
            403,
            "scope-not-granted",
            f"the {header_name} credential does not authorize {list(required)}",
        )
    return WorkloadPrincipal(
        auth_mode=principal_mode,
        subject=f"static:{header_name}",
        issuer=None,
        scopes=scopes,
        scope=authorized[0],
        request_id=request_id,
    )


# ── The decision ───────────────────────────────────────────────────────────


def _bearer_token(headers: Mapping[str, str]) -> str | None:
    raw = headers.get(AUTHORIZATION_HEADER)
    if raw is None:
        return None
    parts = raw.strip().split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise AuthRejected(
            401, "malformed-authorization", "expected 'Authorization: Bearer <token>'"
        )
    return parts[1].strip()


def authorize(
    headers: Mapping[str, str],
    required: Iterable[str],
    *,
    env: Mapping[str, str] | None = None,
    now: float | None = None,
    state: IdentityState | None = None,
    route: str = "",
    open_in_legacy_modes: bool = False,
) -> WorkloadPrincipal:
    """Authorize one request for one of ``required`` scopes.

    ``headers`` must be a case-insensitive mapping (Starlette's
    ``request.headers`` is; tests pass lower-cased dicts). Raises
    :class:`AuthRejected`; returns the verified principal. Every decision
    is audited.
    """
    source = _env(env)
    current = time.time() if now is None else now
    verifier_state = state if state is not None else _STATE
    required_scopes = tuple(required)
    unknown = [s for s in required_scopes if s not in SCOPES]
    if not required_scopes or unknown:
        raise ValueError(f"require_scope: unknown scope(s) {unknown or required_scopes}")
    scope_label = "|".join(required_scopes)
    normalized = {str(k).lower(): str(v) for k, v in headers.items()}
    request_id_raw = normalized.get(REQUEST_ID_HEADER, "").strip()
    request_id = request_id_raw[:128] if request_id_raw else uuid.uuid4().hex
    mode = auth_mode(source)
    production = is_production(source)

    def reject(
        exc: AuthRejected,
        *,
        auth_mode_label: str,
        subject: str | None = None,
        issuer: str | None = None,
    ) -> AuthRejected:
        _audit(
            "rejected",
            reason=exc.reason,
            route=route,
            request_id=request_id,
            auth_mode=auth_mode_label,
            scope=scope_label,
            subject=subject,
            issuer=issuer,
        )
        return exc

    if mode not in AUTH_MODES:
        raise reject(
            AuthRejected(503, "unknown-auth-mode", f"{AUTH_MODE_ENV}={mode!r}"),
            auth_mode_label=mode,
        )
    if mode == "static" and production:
        raise reject(
            AuthRejected(
                503,
                "static-mode-refused-in-production",
                f"{AUTH_MODE_ENV}=static is local/test only; set dual (with a sunset) or identity",
            ),
            auth_mode_label=mode,
        )

    try:
        bearer = _bearer_token(normalized)
    except AuthRejected as exc:
        raise reject(exc, auth_mode_label=mode) from None

    if bearer is not None and mode in ("dual", "identity"):
        try:
            trust = verifier_state.trust(source, now)
        except TrustConfigError:
            # The operator-facing problem list (file paths, parse errors) is
            # logged by IdentityState.trust() — an UNAUTHENTICATED caller
            # gets only the reason code.
            raise reject(
                AuthRejected(
                    503,
                    "trust-document-invalid",
                    "the gateway's workload trust document is unusable; see the gateway log",
                ),
                auth_mode_label="identity",
            ) from None
        if trust is None:
            raise reject(
                AuthRejected(
                    503, "trust-unconfigured", f"set {TRUST_FILE_ENV} or {TRUST_JSON_ENV}"
                ),
                auth_mode_label="identity",
            )
        try:
            principal = verify_workload_token(
                bearer,
                required_scopes,
                trust=trust,
                state=verifier_state,
                now=current,
                request_id=request_id,
            )
        except AuthRejected as exc:
            raise reject(exc, auth_mode_label="identity") from None
        _audit(
            "accepted",
            reason="workload-assertion",
            route=route,
            request_id=request_id,
            auth_mode="identity",
            scope=principal.scope,
            subject=principal.subject,
            issuer=principal.issuer,
            jti_digest=principal.jti_digest,
            kid=principal.kid,
            replay_store=principal.replay_store,
        )
        return principal

    if mode == "identity":
        # identity mode: a bearer token is mandatory on EVERY guarded route,
        # read routes included — the static header and open reads are gone.
        raise reject(
            AuthRejected(
                401,
                "missing-credentials",
                "a workload assertion (Authorization: Bearer) is required",
            ),
            auth_mode_label="identity",
        )

    # static, or dual without a bearer token.
    if open_in_legacy_modes:
        if mode == "dual":
            # Anonymous reads are a LEGACY courtesy that ends with the static
            # window: after the sunset (or without one in production) a read
            # needs a `read` assertion like everything else.
            blocker = static_window_open(source, current, production)
            if blocker == "dual-mode-sunset-unconfigured":
                raise reject(
                    AuthRejected(
                        503, blocker, f"{SUNSET_ENV} is required for dual mode in production"
                    ),
                    auth_mode_label="anonymous-legacy",
                )
            if blocker is not None:
                raise reject(
                    AuthRejected(
                        401,
                        blocker,
                        "the static-token window has closed; present a read assertion",
                    ),
                    auth_mode_label="anonymous-legacy",
                )
        principal = WorkloadPrincipal(
            auth_mode="anonymous-legacy",
            subject="anonymous",
            issuer=None,
            scopes=frozenset({"read"}),
            scope="read",
            request_id=request_id,
        )
        _audit(
            "accepted",
            reason="open-read-in-legacy-mode",
            route=route,
            request_id=request_id,
            auth_mode="anonymous-legacy",
            scope="read",
            subject="anonymous",
        )
        return principal
    try:
        principal = _authorize_static(
            normalized,
            required_scopes,
            env=source,
            mode=mode,
            production=production,
            now=current,
            request_id=request_id,
        )
    except AuthRejected as exc:
        raise reject(exc, auth_mode_label=mode) from None
    _audit(
        "accepted",
        reason="static-credential" if mode == "static" else "static-credential-during-dual-window",
        route=route,
        request_id=request_id,
        auth_mode=principal.auth_mode,
        scope=principal.scope,
        subject=principal.subject,
    )
    return principal


# ── FastAPI dependencies ───────────────────────────────────────────────────


def require_scope(*scopes: str, open_in_legacy_modes: bool = False) -> Callable[..., Any]:
    """Dependency factory: ``Depends(require_scope("invoke"))``. The scope
    names are validated at import time so a typo cannot silently create an
    unguarded route."""
    unknown = [s for s in scopes if s not in SCOPES]
    if not scopes or unknown:
        raise ValueError(f"require_scope: unknown scope(s) {unknown or list(scopes)}")

    def dependency(request: Request) -> WorkloadPrincipal:
        # Deliberately a plain `def`: Starlette runs sync dependencies in its
        # threadpool, so a blocking JWKS fetch (https, up to
        # JWKS_FETCH_TIMEOUT_SECONDS) or a registry round-trip for a
        # single-use jti never stalls the event loop that serves every
        # other request (invoke included).
        route = f"{request.method} {request.url.path}"
        try:
            principal = authorize(
                request.headers, scopes, route=route, open_in_legacy_modes=open_in_legacy_modes
            )
        except AuthRejected as exc:
            raise HTTPException(status_code=exc.status, detail=exc.detail()) from None
        # C02: the executing-service identity travels with the request so the
        # human-delegation check (human_delegation.require_human) can bind
        # the requesting human to the workload that carried the call and
        # honour the workload's automationOperations grant.
        request.state.workload_principal = principal
        return principal

    return dependency


#: Route dependencies — module-level singletons, one verifier per scope set
#: (``Depends(require_invoke)``). Read routes are open in static/dual mode
#: (legacy behavior; a presented bearer token is still verified) and require
#: the ``read`` scope in identity mode.
require_invoke = require_scope("invoke")
require_register_or_promote = require_scope("binding.register", "promote")
require_rollback = require_scope("rollback")
require_kill_switch = require_scope("kill-switch")
require_campaign_run = require_scope("campaign.run")
require_program_govern = require_scope("program.govern")
require_read = require_scope("read", open_in_legacy_modes=True)


# ── Operator preflight ─────────────────────────────────────────────────────


def trust_check(
    env: Mapping[str, str] | None = None, state: IdentityState | None = None
) -> dict[str, Any]:
    """Load the trust document and every issuer's JWKS; report what the
    gateway can see. Secret-free. Used by ``--trust-check``."""
    source = _env(env)
    verifier_state = state if state is not None else IdentityState()
    report: dict[str, Any] = {
        "authMode": auth_mode(source),
        "production": is_production(source),
        "staticSunsetUtc": source.get(SUNSET_ENV) or None,
        "trust": None,
        "issuers": [],
        "ok": False,
        "problems": [],
    }
    try:
        trust = verifier_state.trust(source, time.time())
    except TrustConfigError as exc:
        report["problems"].extend(exc.problems)
        return report
    if trust is None:
        report["problems"].append(f"neither {TRUST_FILE_ENV} nor {TRUST_JSON_ENV} is set")
        return report
    report["trust"] = trust.summary()
    report["humanDelegationIssuer"] = (
        "configured" if HUMAN_DELEGATION_ISSUER in trust.issuers else "absent"
    )
    ok = True
    for cfg in trust.issuers.values():
        verifier_state.key_for(cfg, "__preflight__", time.time())
        kids = verifier_state.known_kids(cfg.issuer)
        entry = {"issuer": cfg.issuer, "kids": kids, "keysLoaded": len(kids)}
        if not kids:
            ok = False
            entry["problem"] = (
                "no verification keys could be loaded (see auth_jwks_refresh_failed log line)"
            )
        report["issuers"].append(entry)
    if report["authMode"] == "static" and report["production"]:
        ok = False
        report["problems"].append("static mode is refused in production")
    if report["authMode"] == "dual" and report["production"]:
        blocker = static_window_open(source, time.time(), True)
        if blocker == "dual-mode-sunset-unconfigured":
            ok = False
            report["problems"].append(f"{SUNSET_ENV} is required for dual mode in production")
    shared = shared_state.probe(verifier_state.replay._engine_provider())
    report["sharedState"] = shared
    if shared["status"] != "ok":
        # Process-local or unprovisioned/unreadable shared state is a
        # production blocker (single-use replay + kill switch are per-replica
        # or refused); outside production it is reported, not failed.
        report["problems"].extend(shared["problems"])
        if report["production"]:
            ok = False
    report["ok"] = ok
    return report


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if "--scopes" in args:
        print(
            json.dumps(
                {
                    name: {
                        "audience": s.audience,
                        "singleUse": s.single_use,
                        "description": s.description,
                    }
                    for name, s in SCOPES.items()
                },
                indent=2,
            )
        )
        return 0
    if "--trust-check" in args:
        report = trust_check()
        print(json.dumps(report, indent=2))
        return 0 if report["ok"] else 1
    print(
        "usage: python -m model_serving_svc.workload_identity (--trust-check | --scopes)",
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
