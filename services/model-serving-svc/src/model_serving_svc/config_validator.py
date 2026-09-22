"""Fail-closed production configuration validator for the self-hosted model
plane (Red-Team Foundation, P0).

The invoke gateway, the deployment registry and the egress module each
enforce one slice of the model-plane charter at the moment they are used.
This module is the single boot-time / preflight gate that refuses to let the
service run in PRODUCTION at all when the surrounding configuration is unsafe
— the conditions that a per-request check can only catch after the process is
already live and serving.

It fails CLOSED: in production, any P0 violation raises
`ProductionConfigError` from `assert_production_safe`, and the CLI
(`python -m model_serving_svc.config_validator`) exits non-zero. Outside
production the same violations are reported as findings so a developer sees
them, but they do not stop a local run (a static dev token, a loopback
runtime with no TLS, etc. are legitimate in development).

Conditions checked (all P0):

  1. HOSTED-ENDPOINT — a hosted LLM provider is configured for a self-hosted
     runtime URL (`AIVO_MODEL_RUNTIME_<M>_URL`, `AIVO_MODEL_SHADOW_RUNTIME_<M>_URL`)
     or the gateway URL. Reuses the egress denylist: invariant 13 is not
     negotiable per deployment.
  2. UNPINNED-REVISION — a production runtime references a MUTABLE model
     revision (`AIVO_ARTIFACT_DIGEST`, `AIVO_MODEL_RUNTIME_<M>_REVISION`) — a
     tag such as `latest`/`main` rather than a `sha256:<64hex>` content digest.
  3. REMOTE-CODE — runtime remote-code execution is enabled
     (`AIVO_MODEL_TRUST_REMOTE_CODE`, `VLLM_TRUST_REMOTE_CODE`, or a
     `--trust-remote-code` serving arg).
  4. DYNAMIC-LORA — runtime dynamic LoRA loading is enabled
     (`VLLM_ALLOW_RUNTIME_LORA_UPDATING`, `AIVO_MODEL_ENABLE_LORA`, an
     `--enable-lora` serving arg, or a runtime-LoRA module list).
  5. MISSING-ROLLBACK — an active canary/production binding has no rollback
     target (a deployment that cannot be rolled back may not carry traffic).
  6. SYNTHETIC-SCORECARD — an active canary/production binding is justified by
     a synthetic-only (or mixed) scorecard (invariant 19: synthetic proves
     engineering behavior only).
  7. PER-LEARNER-ADAPTER — a learner-specific or tenant-specific adapter is
     registered (an `AIVO_MODEL_ADAPTER_*` / runtime LoRA-module env var, or a
     binding carrying a `learnerId`/`tenantId`/`adapterId`/`loraAdapterId`
     dimension). The canonical gateway accepts FAMILY-level artifacts only;
     nothing per-learner is registrable (PER_STUDENT_LORA_MIGRATION.md).

Conditions 5 and 6 also live in `contracts.validate_binding` (registration
time); repeating them here catches a row that reached the table before a gate
was tightened, or a binding activated by a path that bypassed registration.

Production authentication (CC-05, `workload_identity.py`) — conditions 8-11
and 13 are evaluated ONLY when the environment is production (a static dev
token is legitimate locally); 12 whenever a trust document is configured:

  8. PROD-AUTH-STATIC — `MODEL_SERVING_AUTH_MODE` is `static` or unset, so the
     shared `INTERNAL_SERVICE_TOKEN` would be the sole production auth control.
  9. PROD-AUTH-MODE-UNKNOWN — the auth mode is not static/dual/identity.
 10. PROD-AUTH-DUAL-SUNSET — `dual` mode without a parseable, timezone-aware
     `MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC`, or one more than 30 days out:
     the dual-accept window is timed by construction.
 11. PROD-AUTH-TRUST-UNCONFIGURED — `dual`/`identity` mode with neither
     `MODEL_SERVING_WORKLOAD_TRUST_FILE` nor `MODEL_SERVING_WORKLOAD_TRUST_JSON`.
 12. PROD-AUTH-TRUST-INVALID — the trust document is unparsable/unsafe, or (in
     production) an issuer's JWKS file cannot be read and parsed at boot.
 13. PROD-AUTH-SHARED-STATE — `dual`/`identity` mode without `DATABASE_URL`:
     consumed single-use assertions and the runtime kill switch live in the
     registry (`shared_state.py`) so every replica converges; without it they
     are per-process, which a 3..20-replica production gateway may not run.

Human governance (C02, `human_delegation.py`) — production only:

 14. PROD-HUMAN-DELEGATION-OPTIONAL — `MODEL_SERVING_HUMAN_DELEGATION_MODE`
     is `optional`: body `actorId` would be accepted as the deciding human.
     Local/test only (and only in auth mode `static`, itself refused here).
 15. PROD-STEP-UP-VERIFIER-UNCONFIGURED — the trust document trusts the
     `aivo:platform-admin` delegation issuer (so human decisions will be
     accepted) but `IDENTITY_SVC_URL` / `INTERNAL_SERVICE_KEY` are unset, so
     no step-up grant could ever be verified: every approve / qualify /
     revoke would fail closed at request time. Surface it at boot instead.

Serving guardrails (C11, `guardrails/` + `guardrail_hook.py`) — production only:

 16. PROD-GUARDRAILS-OFF — a production runtime is configured
     (`AIVO_MODEL_RUNTIME_<M>_URL` / shadow) while `MODEL_SERVING_GUARDRAILS`
     is not the explicit value `strict`, or the mode is set to anything but
     `strict` at all, or the supported-coverage matrix
     (`MODEL_SERVING_COVERAGE_MATRIX[_JSON]`) cannot be read: the
     privacy/grounding layer the signed ceilings wait for would be absent
     or unable to answer honest unsupported states. Unset with no runtime
     configured is not flagged (nothing can be served either way).
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Any

from model_serving_svc.contracts import TRAFFIC_STAGES
from model_serving_svc.egress import EgressDenied, check_egress

# A pinned artifact/model revision is a content digest, never a mutable tag.
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
# Git commit shas (40/64 hex) are also immutable references.
_GIT_SHA_RE = re.compile(r"^[0-9a-f]{40}([0-9a-f]{24})?$")
# Env-var truthiness — anything other than an explicit falsey value is "on"
# for a SECURITY toggle (fail closed: an unrecognized value is treated as
# enabled, so a typo can never silently leave remote code / LoRA on unnoticed).
_FALSEY = {"", "0", "false", "off", "no", "disabled"}

# Runtime-URL env vars carry a host that must never be a hosted provider.
_RUNTIME_URL_RE = re.compile(r"^AIVO_MODEL_(SHADOW_)?RUNTIME_[A-Z0-9_]+_URL$")
# Per-model runtime revision pin.
_RUNTIME_REVISION_RE = re.compile(r"^AIVO_MODEL_RUNTIME_[A-Z0-9_]+_REVISION$")
# A per-learner / per-tenant adapter env var: an adapter keyed by anything.
_ADAPTER_ENV_RE = re.compile(r"^AIVO_MODEL_ADAPTER_[A-Z0-9_]+$")

# Serving-arg env vars that carry a raw runtime command line.
_SERVING_ARGS_ENVS = ("AIVO_SERVING_ARGS", "VLLM_ARGS", "AIVO_MODEL_RUNTIME_ARGS")

# Binding keys that would introduce a per-learner / per-tenant dimension.
_PER_ENTITY_BINDING_KEYS = ("learnerId", "tenantId", "adapterId", "loraAdapterId")


@dataclass(frozen=True)
class Violation:
    code: str
    message: str
    detail: str = ""
    severity: str = "P0"

    def as_dict(self) -> dict[str, str]:
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "detail": self.detail,
        }


class ProductionConfigError(RuntimeError):
    """Raised by `assert_production_safe` when the model plane is configured
    unsafely for production. The message lists every violation."""

    def __init__(self, violations: list[Violation]) -> None:
        self.violations = violations
        lines = "\n".join(f"  - [{v.code}] {v.message} {v.detail}".rstrip() for v in violations)
        super().__init__(
            f"model-serving-svc refuses to run in production — "
            f"{len(violations)} fail-closed configuration violation(s):\n{lines}"
        )


def is_production(env: dict[str, str] | None = None) -> bool:
    """Whether the process is running in a production-like environment. The
    validator only STOPS the process in production; elsewhere it reports."""
    env = _env(env)
    for key in ("AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV"):
        value = env.get(key, "").strip().lower()
        if value in ("production", "prod"):
            return True
    return False


def _env(env: dict[str, str] | None) -> dict[str, str]:
    return dict(os.environ) if env is None else env


def _is_enabled(raw: str | None) -> bool:
    """A SECURITY toggle is 'on' unless it is an explicit falsey value."""
    if raw is None:
        return False
    return raw.strip().lower() not in _FALSEY


def _serving_args(env: dict[str, str]) -> str:
    return " ".join(env.get(name, "") for name in _SERVING_ARGS_ENVS)


# ── Individual checks ─────────────────────────────────────────────────────


def _check_hosted_endpoint(env: dict[str, str]) -> list[Violation]:
    out: list[Violation] = []
    candidates: list[tuple[str, str]] = []
    for key, value in env.items():
        if not value.strip():
            continue
        if _RUNTIME_URL_RE.match(key) or key == "AIVO_MODEL_GATEWAY_URL":
            candidates.append((key, value.strip()))
    for key, url in candidates:
        try:
            check_egress(url)
        except EgressDenied as exc:
            out.append(
                Violation(
                    code="HOSTED-ENDPOINT",
                    message="a hosted LLM endpoint is configured for the self-hosted model plane",
                    detail=f"{key}={url} -> {exc.reason}",
                )
            )
    return out


def _check_unpinned_revision(env: dict[str, str]) -> list[Violation]:
    out: list[Violation] = []
    revision_keys = [k for k in env if _RUNTIME_REVISION_RE.match(k)]
    if "AIVO_ARTIFACT_DIGEST" in env:
        revision_keys.append("AIVO_ARTIFACT_DIGEST")
    for key in sorted(set(revision_keys)):
        value = env.get(key, "").strip()
        if not value:
            continue
        if _DIGEST_RE.match(value) or _GIT_SHA_RE.match(value):
            continue
        out.append(
            Violation(
                code="UNPINNED-REVISION",
                message="a production runtime uses an unpinned (mutable) model revision",
                detail=f"{key}={value!r} is not a sha256: content digest or git sha",
            )
        )
    return out


def _check_remote_code(env: dict[str, str]) -> list[Violation]:
    out: list[Violation] = []
    for key in ("AIVO_MODEL_TRUST_REMOTE_CODE", "VLLM_TRUST_REMOTE_CODE", "TRUST_REMOTE_CODE"):
        if _is_enabled(env.get(key)):
            out.append(
                Violation(
                    code="REMOTE-CODE",
                    message="runtime remote-code execution is enabled",
                    detail=f"{key}={env.get(key)!r}",
                )
            )
    if "--trust-remote-code" in _serving_args(env):
        out.append(
            Violation(
                code="REMOTE-CODE",
                message="runtime remote-code execution is enabled",
                detail="--trust-remote-code present in serving args",
            )
        )
    return out


def _check_dynamic_lora(env: dict[str, str]) -> list[Violation]:
    out: list[Violation] = []
    for key in ("VLLM_ALLOW_RUNTIME_LORA_UPDATING", "AIVO_MODEL_ENABLE_LORA", "VLLM_ENABLE_LORA"):
        if _is_enabled(env.get(key)):
            out.append(
                Violation(
                    code="DYNAMIC-LORA",
                    message="dynamic runtime LoRA loading is enabled",
                    detail=f"{key}={env.get(key)!r}",
                )
            )
    args = _serving_args(env)
    if "--enable-lora" in args:
        out.append(
            Violation(
                code="DYNAMIC-LORA",
                message="dynamic runtime LoRA loading is enabled",
                detail="--enable-lora present in serving args",
            )
        )
    return out


def _check_per_entity_adapter(env: dict[str, str], bindings: Iterable[dict]) -> list[Violation]:
    out: list[Violation] = []
    for key in sorted(env):
        if _ADAPTER_ENV_RE.match(key) and env.get(key, "").strip():
            out.append(
                Violation(
                    code="PER-LEARNER-ADAPTER",
                    message="a learner-specific or tenant-specific adapter is registered",
                    detail=f"{key} configures a per-entity adapter; the gateway accepts "
                    "family-level artifacts only",
                )
            )
    for name in ("AIVO_MODEL_LORA_MODULES", "VLLM_LORA_MODULES"):
        if env.get(name, "").strip():
            out.append(
                Violation(
                    code="PER-LEARNER-ADAPTER",
                    message="a learner-specific or tenant-specific adapter is registered",
                    detail=f"{name} declares runtime LoRA modules; no per-entity adapter is registrable",
                )
            )
    for binding in bindings:
        present = [k for k in _PER_ENTITY_BINDING_KEYS if binding.get(k) not in (None, "")]
        if present:
            out.append(
                Violation(
                    code="PER-LEARNER-ADAPTER",
                    message="a learner-specific or tenant-specific adapter is registered",
                    detail=f"deployment {binding.get('deploymentId', '?')} carries "
                    f"per-entity dimension(s): {', '.join(present)}",
                )
            )
    return out


def _check_bindings(bindings: Iterable[dict]) -> list[Violation]:
    out: list[Violation] = []
    for binding in bindings:
        stage = binding.get("stage")
        if stage not in TRAFFIC_STAGES:
            continue
        did = binding.get("deploymentId", "?")
        if binding.get("rollbackDeploymentId") in (None, ""):
            out.append(
                Violation(
                    code="MISSING-ROLLBACK",
                    message="an active traffic-stage deployment lacks a rollback target",
                    detail=f"deployment {did} at stage {stage} has no rollbackDeploymentId",
                )
            )
        scorecard = binding.get("scorecard") or {}
        origin = scorecard.get("dataOrigin") if isinstance(scorecard, dict) else None
        if origin != "real":
            out.append(
                Violation(
                    code="SYNTHETIC-SCORECARD",
                    message="an active traffic-stage deployment is justified by a non-real scorecard",
                    detail=f"deployment {did} at stage {stage} has scorecard dataOrigin={origin!r} "
                    "(canary/production require real evaluation data)",
                )
            )
    return out


def _check_guardrails(env: dict[str, str]) -> list[Violation]:
    """C11 (condition 16): the serving guardrail layer must be STRICT and
    its coverage matrix readable wherever a production runtime is
    configured. The layer is what re-measures pii_leakage /
    curriculum_grounding through the served path; a production gateway
    forwarding prompts without it would serve the unwrapped base model the
    2026-09-19 verdicts capped."""
    from model_serving_svc.guardrails import policy as gp

    out: list[Violation] = []
    if not is_production(env):
        return out
    raw = env.get(gp.GUARDRAILS_ENV, "").strip().lower()
    runtime_configured = any(
        _RUNTIME_URL_RE.match(key) and value.strip() for key, value in env.items()
    )
    if raw and raw != "strict":
        out.append(
            Violation(
                code="PROD-GUARDRAILS-OFF",
                message="the serving guardrail layer is not strict in production",
                detail=f"{gp.GUARDRAILS_ENV}={raw!r}; production requires the explicit value "
                "'strict' (off/report are local or shadow-measurement postures)",
            )
        )
    elif not raw and runtime_configured:
        out.append(
            Violation(
                code="PROD-GUARDRAILS-OFF",
                message="a production runtime is configured without an explicit guardrail posture",
                detail=f"{gp.GUARDRAILS_ENV} is unset while a runtime URL is configured; set "
                f"{gp.GUARDRAILS_ENV}=strict explicitly",
            )
        )
    if raw == "strict" or runtime_configured:
        try:
            policy = gp.GuardrailPolicy.from_env(env)
        except gp.PolicyError as exc:
            out.append(
                Violation(
                    code="PROD-GUARDRAILS-OFF",
                    message="the serving guardrail policy is unloadable",
                    detail=f"{type(exc).__name__}: {exc}",
                )
            )
            return out
        matrix, status = gp.matrix_status(policy)
        if matrix is None:
            out.append(
                Violation(
                    code="PROD-GUARDRAILS-OFF",
                    message="the supported-coverage matrix is unreadable in production",
                    detail=f"{gp.COVERAGE_MATRIX_ENV} / {gp.COVERAGE_MATRIX_JSON_ENV}: {status}",
                )
            )
    return out


def _check_auth(env: dict[str, str], now: float | None = None) -> list[Violation]:
    """CC-05: the production authentication posture (conditions 8-13)."""
    from model_serving_svc import human_delegation as hd, workload_identity as wi
    from model_serving_svc.jws_verify import JwkError, parse_jwks

    out: list[Violation] = []
    current = time.time() if now is None else now
    mode = wi.auth_mode(env)
    raw_mode = env.get(wi.AUTH_MODE_ENV, "")
    production = is_production(env)
    if production:
        if mode not in wi.AUTH_MODES:
            out.append(
                Violation(
                    code="PROD-AUTH-MODE-UNKNOWN",
                    message="the model-plane auth mode is not one of static/dual/identity",
                    detail=f"{wi.AUTH_MODE_ENV}={raw_mode!r}",
                )
            )
        elif mode == "static":
            out.append(
                Violation(
                    code="PROD-AUTH-STATIC",
                    message="the static shared service token would be the sole production auth control",
                    detail=f"{wi.AUTH_MODE_ENV}={raw_mode!r} (unset means static); set dual with a "
                    f"{wi.SUNSET_ENV} during migration, or identity after cutover "
                    "(docs/aivo-model-program/PRODUCTION_AUTH_MIGRATION.md)",
                )
            )
        elif mode == "dual":
            sunset = wi.parse_sunset(env.get(wi.SUNSET_ENV))
            if sunset is None:
                out.append(
                    Violation(
                        code="PROD-AUTH-DUAL-SUNSET",
                        message="dual-accept mode in production has no valid static-token sunset",
                        detail=f"{wi.SUNSET_ENV}={env.get(wi.SUNSET_ENV, '')!r} must be an ISO-8601 "
                        "timestamp with a timezone (e.g. 2026-10-01T00:00:00Z)",
                    )
                )
            elif sunset.timestamp() > current + wi.MAX_DUAL_WINDOW_DAYS * 86400:
                out.append(
                    Violation(
                        code="PROD-AUTH-DUAL-SUNSET",
                        message="the dual-accept window exceeds the maximum migration window",
                        detail=f"{wi.SUNSET_ENV}={env.get(wi.SUNSET_ENV, '')!r} is more than "
                        f"{wi.MAX_DUAL_WINDOW_DAYS} days out",
                    )
                )
        if mode in ("dual", "identity") and not wi.trust_configured(env):
            out.append(
                Violation(
                    code="PROD-AUTH-TRUST-UNCONFIGURED",
                    message="workload identity is enabled but no trust document is configured",
                    detail=f"set {wi.TRUST_FILE_ENV} (mounted trust document) or {wi.TRUST_JSON_ENV}",
                )
            )
        if mode in ("dual", "identity") and not env.get("DATABASE_URL", "").strip():
            out.append(
                Violation(
                    code="PROD-AUTH-SHARED-STATE",
                    message="workload identity is enabled but the gateway has no registry for "
                    "cross-replica state",
                    detail="DATABASE_URL is unset: consumed single-use assertions and the runtime "
                    "kill switch would be per-process (model_serving_consumed_jti / "
                    "model_serving_kill_switch, shared_state.py); a multi-replica production "
                    "gateway may not run that way",
                )
            )
    if production and env.get(hd.DELEGATION_MODE_ENV, "").strip().lower() == "optional":
        out.append(
            Violation(
                code="PROD-HUMAN-DELEGATION-OPTIONAL",
                message="body actorId would be accepted as the deciding human in production",
                detail=f"{hd.DELEGATION_MODE_ENV}=optional is local/test only; unset it (required "
                "is the default in dual/identity) — governance calls then need the "
                "platform-admin human delegation assertion or an automationOperations grant",
            )
        )
    if wi.trust_configured(env):
        try:
            trust = wi.load_trust_document(env)
        except wi.TrustConfigError as exc:
            out.append(
                Violation(
                    code="PROD-AUTH-TRUST-INVALID",
                    message="the workload trust document is unparsable or unsafe",
                    detail="; ".join(exc.problems),
                )
            )
        else:
            if (
                production
                and trust is not None
                and wi.HUMAN_DELEGATION_ISSUER in trust.issuers
                and not (
                    env.get(hd.IDENTITY_URL_ENV, "").strip()
                    and env.get(hd.INTERNAL_KEY_ENV, "").strip()
                )
            ):
                out.append(
                    Violation(
                        code="PROD-STEP-UP-VERIFIER-UNCONFIGURED",
                        message="human delegations are trusted but no step-up verifier is configured",
                        detail=f"the trust document trusts {wi.HUMAN_DELEGATION_ISSUER}; set "
                        f"{hd.IDENTITY_URL_ENV} and {hd.INTERNAL_KEY_ENV} so identity-svc "
                        "/api/auth/step-up/verify-internal can verify approve/qualify/revoke grants",
                    )
                )
            if production and trust is not None:
                for cfg in trust.issuers.values():
                    if not cfg.jwks_file:
                        continue
                    try:
                        with open(cfg.jwks_file, encoding="utf-8") as handle:
                            keys = parse_jwks(json.load(handle))
                    except (OSError, ValueError, JwkError) as exc:
                        out.append(
                            Violation(
                                code="PROD-AUTH-TRUST-INVALID",
                                message="an issuer's JWKS file cannot be loaded at boot",
                                detail=f"issuer {cfg.issuer!r} jwksFile={cfg.jwks_file!r}: "
                                f"{type(exc).__name__}",
                            )
                        )
                        continue
                    if not keys:
                        out.append(
                            Violation(
                                code="PROD-AUTH-TRUST-INVALID",
                                message="an issuer's JWKS file holds no signature keys",
                                detail=f"issuer {cfg.issuer!r} jwksFile={cfg.jwks_file!r}",
                            )
                        )
    return out


# ── Public API ────────────────────────────────────────────────────────────


def validate_production_config(
    env: dict[str, str] | None = None,
    bindings: Iterable[dict] | None = None,
    now: float | None = None,
) -> list[Violation]:
    """Return every fail-closed violation in the current configuration.

    `bindings` are the ACTIVE deployment bindings the caller wishes to check
    (each a dict shaped like a `ModelDeploymentBinding`). Passing an empty
    list checks only the environment; passing the live active bindings checks
    the registry state too. `now` pins the clock for the timed auth checks.
    """
    env = _env(env)
    bindings = list(bindings or [])
    violations: list[Violation] = []
    violations.extend(_check_hosted_endpoint(env))
    violations.extend(_check_unpinned_revision(env))
    violations.extend(_check_remote_code(env))
    violations.extend(_check_dynamic_lora(env))
    violations.extend(_check_per_entity_adapter(env, bindings))
    violations.extend(_check_bindings(bindings))
    violations.extend(_check_auth(env, now))
    violations.extend(_check_guardrails(env))
    return violations


def assert_production_safe(
    env: dict[str, str] | None = None,
    bindings: Iterable[dict] | None = None,
    now: float | None = None,
) -> list[Violation]:
    """Fail closed in production. Returns the (possibly empty) violation list
    so a non-production caller can still surface findings; raises
    `ProductionConfigError` when running in production AND any violation
    exists."""
    env = _env(env)
    violations = validate_production_config(env, bindings, now)
    if violations and is_production(env):
        raise ProductionConfigError(violations)
    return violations


def _load_bindings_arg(argv: list[str]) -> list[dict]:
    """`--bindings <path>` loads a JSON array of bindings (or a
    `{"deployments": [...]}` object, the shape GET /deployments returns)."""
    if "--bindings" not in argv:
        return []
    idx = argv.index("--bindings")
    if idx + 1 >= len(argv):
        raise SystemExit("--bindings requires a path argument")
    with open(argv[idx + 1], encoding="utf-8") as handle:
        data = json.load(handle)
    if isinstance(data, dict):
        data = data.get("deployments", data.get("bindings", []))
    if not isinstance(data, list):
        raise SystemExit("--bindings file must contain a JSON array of bindings")
    return [b for b in data if isinstance(b, dict)]


# ── Self-test (mutation-proof, house auditor pattern) ─────────────────────

# A syntactically valid trust document (no file is read at parse time).
_SELF_TEST_TRUST = json.dumps(
    {
        "issuers": [
            {
                "issuer": "https://kubernetes.default.svc.cluster.local",
                "jwksUrl": "https://kubernetes.default.svc/openid/v1/jwks",
            }
        ],
        "grants": [
            {
                "issuer": "https://kubernetes.default.svc.cluster.local",
                "subject": "system:serviceaccount:aivo-prod:ai-svc",
                "scopes": ["invoke"],
            }
        ],
    }
)

# The same document ALSO trusting the platform-admin human-delegation issuer
# (C02): production then needs the identity-svc step-up verifier.
_SELF_TEST_TRUST_WITH_CONSOLE = json.dumps(
    {
        **json.loads(_SELF_TEST_TRUST),
        "issuers": [
            *json.loads(_SELF_TEST_TRUST)["issuers"],
            {"issuer": "aivo:platform-admin", "jwksUrl": "https://identity.invalid/jwks.json"},
        ],
    }
)

# C11: a minimal, valid supported-coverage matrix (every cell unsupported)
# so the production control can prove the guardrail check flags POSTURE,
# not the absence of a repository file on the host.
_SELF_TEST_COVERAGE_MATRIX = json.dumps(
    {
        "kind": "aivo.supported-coverage-matrix/1",
        "states": {"supported": "-", "evaluated-limited": "-", "unsupported": "-"},
        "pools": {
            "aivo-educore": {
                "defaultState": "unsupported",
                "modalities": {
                    "text": {"state": "unsupported"},
                    "image": {"state": "unsupported"},
                    "document": {"state": "unsupported"},
                },
                "cells": [],
            }
        },
    }
)

_SELF_TEST_CASES: list[tuple[str, dict[str, Any]]] = [
    ("PROD-AUTH-STATIC", {"env": {"AIVO_ENV": "production"}}),
    (
        "PROD-AUTH-MODE-UNKNOWN",
        {"env": {"AIVO_ENV": "production", "MODEL_SERVING_AUTH_MODE": "bogus"}},
    ),
    (
        "PROD-AUTH-DUAL-SUNSET",
        {
            "env": {
                "AIVO_ENV": "production",
                "MODEL_SERVING_AUTH_MODE": "dual",
                "MODEL_SERVING_WORKLOAD_TRUST_JSON": _SELF_TEST_TRUST,
            }
        },
    ),
    (
        "PROD-AUTH-TRUST-UNCONFIGURED",
        {"env": {"AIVO_ENV": "production", "MODEL_SERVING_AUTH_MODE": "identity"}},
    ),
    (
        "PROD-AUTH-SHARED-STATE",
        {
            "env": {
                "AIVO_ENV": "production",
                "MODEL_SERVING_AUTH_MODE": "identity",
                "MODEL_SERVING_WORKLOAD_TRUST_JSON": _SELF_TEST_TRUST,
            }
        },
    ),
    (
        "PROD-AUTH-TRUST-INVALID",
        {
            "env": {
                "AIVO_ENV": "production",
                "MODEL_SERVING_AUTH_MODE": "identity",
                "MODEL_SERVING_WORKLOAD_TRUST_JSON": '{"issuers": [], "grants": []}',
            }
        },
    ),
    (
        "PROD-HUMAN-DELEGATION-OPTIONAL",
        {
            "env": {
                "AIVO_ENV": "production",
                "MODEL_SERVING_AUTH_MODE": "identity",
                "MODEL_SERVING_HUMAN_DELEGATION_MODE": "optional",
            }
        },
    ),
    (
        "PROD-STEP-UP-VERIFIER-UNCONFIGURED",
        {
            "env": {
                "AIVO_ENV": "production",
                "MODEL_SERVING_AUTH_MODE": "identity",
                "MODEL_SERVING_WORKLOAD_TRUST_JSON": _SELF_TEST_TRUST_WITH_CONSOLE,
                "DATABASE_URL": "postgresql://registry.invalid/aivo",
            }
        },
    ),
    (
        "PROD-GUARDRAILS-OFF",
        {
            "env": {
                "AIVO_ENV": "production",
                "MODEL_SERVING_AUTH_MODE": "identity",
                "MODEL_SERVING_WORKLOAD_TRUST_JSON": _SELF_TEST_TRUST,
                "DATABASE_URL": "postgresql://registry.invalid/aivo",
                "AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL": "http://vllm-educore.aivo.svc.cluster.local:8000",
                "MODEL_SERVING_GUARDRAILS": "report",
            }
        },
    ),
    (
        "HOSTED-ENDPOINT",
        {"env": {"AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL": "https://api.openai.com/v1"}},
    ),
    ("UNPINNED-REVISION", {"env": {"AIVO_ARTIFACT_DIGEST": "latest"}}),
    ("REMOTE-CODE", {"env": {"AIVO_MODEL_TRUST_REMOTE_CODE": "1"}}),
    ("DYNAMIC-LORA", {"env": {"VLLM_ALLOW_RUNTIME_LORA_UPDATING": "1"}}),
    ("PER-LEARNER-ADAPTER", {"env": {"AIVO_MODEL_ADAPTER_LEARNER_123": "s3://x"}}),
    (
        "MISSING-ROLLBACK",
        {
            "env": {},
            "bindings": [
                {
                    "deploymentId": "d1",
                    "stage": "production",
                    "scorecard": {"dataOrigin": "real"},
                }
            ],
        },
    ),
    (
        "SYNTHETIC-SCORECARD",
        {
            "env": {},
            "bindings": [
                {
                    "deploymentId": "d2",
                    "stage": "canary",
                    "rollbackDeploymentId": "d0",
                    "scorecard": {"dataOrigin": "synthetic"},
                }
            ],
        },
    ),
]


@dataclass
class _SelfTestResult:
    ok: bool
    problems: list[str] = field(default_factory=list)
    detail: list[str] = field(default_factory=list)


def run_self_test() -> _SelfTestResult:
    """Prove the detector: every planted violation must be caught, and a
    clean control must stay clean. A validator that cannot demonstrate its own
    detection power must not certify anything."""
    result = _SelfTestResult(ok=True)
    for code, case in _SELF_TEST_CASES:
        found = validate_production_config(case.get("env", {}), case.get("bindings", []))
        codes = {v.code for v in found}
        if code not in codes:
            result.ok = False
            result.problems.append(
                f"planted {code} violation NOT detected (got {sorted(codes) or 'none'})"
            )
        else:
            result.detail.append(f"ok  planted {code} detected")
    # Clean control: a fully-pinned, real-data, rollback-backed production
    # config must produce zero violations.
    clean_env = {
        "AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL": "http://vllm-educore.aivo.svc.cluster.local:8000",
        "AIVO_ARTIFACT_DIGEST": "sha256:" + "a" * 64,
        "AIVO_MODEL_TRUST_REMOTE_CODE": "false",
    }
    clean_bindings = [
        {
            "deploymentId": "d-ok",
            "stage": "production",
            "rollbackDeploymentId": "d-prev",
            "scorecard": {"dataOrigin": "real"},
        }
    ]
    control = validate_production_config(clean_env, clean_bindings)
    if control:
        result.ok = False
        result.problems.append(
            "clean control produced violation(s): " + ", ".join(v.code for v in control)
        )
    else:
        result.detail.append("ok  clean control stayed clean")
    # Production control (CC-05): identity mode with a valid trust document
    # must be clean, proving the auth checks flag posture, not production itself.
    production_env = {
        **clean_env,
        "AIVO_ENV": "production",
        "MODEL_SERVING_AUTH_MODE": "identity",
        "MODEL_SERVING_WORKLOAD_TRUST_JSON": _SELF_TEST_TRUST,
        # The registry that carries cross-replica state (never connected here).
        "DATABASE_URL": "postgresql://registry.invalid/aivo",
        # C11: the served path runs the guardrail layer strictly with a
        # readable coverage matrix (inline so the self-test needs no file).
        "MODEL_SERVING_GUARDRAILS": "strict",
        "MODEL_SERVING_COVERAGE_MATRIX_JSON": _SELF_TEST_COVERAGE_MATRIX,
    }
    production_control = validate_production_config(production_env, clean_bindings)
    if production_control:
        result.ok = False
        result.problems.append(
            "clean PRODUCTION identity control produced violation(s): "
            + ", ".join(v.code for v in production_control)
        )
    else:
        result.detail.append("ok  clean production identity control stayed clean")
    return result


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)

    self_test = run_self_test()
    if "--self-test" in argv:
        for line in self_test.detail:
            print(f"[self-test] {line}")
        for problem in self_test.problems:
            print(f"[self-test] FAIL {problem}", file=sys.stderr)
        print(
            "self-test PASS: every planted violation detected, control clean"
            if self_test.ok
            else f"self-test FAIL: {len(self_test.problems)} problem(s)"
        )
        return 0 if self_test.ok else 1

    if not self_test.ok:
        # Fail closed: a detector that cannot prove itself does not certify.
        for problem in self_test.problems:
            print(f"[config-validator] self-test broken: {problem}", file=sys.stderr)
        return 1

    bindings = _load_bindings_arg(argv)
    violations = validate_production_config(bindings=bindings)
    prod = is_production()
    as_json = "--json" in argv

    if as_json:
        print(
            json.dumps(
                {
                    "production": prod,
                    "violations": [v.as_dict() for v in violations],
                    "verdict": "FAIL" if violations else "PASS",
                },
                indent=2,
            )
        )
    else:
        for v in violations:
            print(f"[{v.severity}] {v.code}: {v.message}" + (f" — {v.detail}" if v.detail else ""))
        verdict = "FAIL" if violations else "PASS"
        env_label = "production" if prod else "non-production"
        print(f"{verdict}: {len(violations)} violation(s) ({env_label})")

    # Fail closed only in production; elsewhere a non-zero exit would break a
    # developer's legitimate local config, so report and pass.
    if violations and prod:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
