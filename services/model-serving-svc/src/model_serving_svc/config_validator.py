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
"""
from __future__ import annotations

import json
import os
import re
import sys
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


# ── Public API ────────────────────────────────────────────────────────────


def validate_production_config(
    env: dict[str, str] | None = None,
    bindings: Iterable[dict] | None = None,
) -> list[Violation]:
    """Return every fail-closed violation in the current configuration.

    `bindings` are the ACTIVE deployment bindings the caller wishes to check
    (each a dict shaped like a `ModelDeploymentBinding`). Passing an empty
    list checks only the environment; passing the live active bindings checks
    the registry state too.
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
    return violations


def assert_production_safe(
    env: dict[str, str] | None = None,
    bindings: Iterable[dict] | None = None,
) -> list[Violation]:
    """Fail closed in production. Returns the (possibly empty) violation list
    so a non-production caller can still surface findings; raises
    `ProductionConfigError` when running in production AND any violation
    exists."""
    env = _env(env)
    violations = validate_production_config(env, bindings)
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

_SELF_TEST_CASES: list[tuple[str, dict[str, Any]]] = [
    ("HOSTED-ENDPOINT", {"env": {"AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL": "https://api.openai.com/v1"}}),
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
            result.problems.append(f"planted {code} violation NOT detected (got {sorted(codes) or 'none'})")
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
