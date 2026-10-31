"""P02 — the COMMITTED production values must let the gateway boot in production.

model-serving-svc has never been installed in aivo-prod (Deploy — Production
35136952736 held it on the missing trust ConfigMap). Rehearsing that first
install locally against the committed ``values-production.yaml`` +
``values-production-model-serving-svc.yaml`` env found a second, silent
blocker: the runtime URLs name the in-namespace balancers
(``aivo-runtime-balancer*.aivo-prod.svc.cluster.local:9090``) while
``AIVO_MODEL_EGRESS_ALLOWLIST`` listed only the inference replicas. An explicit
allowlist admits only its own hosts, so ``config_validator`` found six
HOSTED-ENDPOINT violations and — ``NODE_ENV=production`` — the lifespan would
have refused to boot: a CrashLoopBackOff, an atomic Helm rollback, and the same
NotFound again after the operator had published the ConfigMap. Staging never
showed it because the validator only warns outside production.

These tests render the env the chart would give the pod (both values files'
``env`` maps, the service file winning; empty values skipped as the chart
skips them), supply ONLY the operator-provided inputs synthetically (a trust
document + JWKS shaped like PRODUCTION_AUTH_MIGRATION.md §6.2, a DATABASE_URL
placeholder that is never dialled), and require zero violations — through the
same ``assert_production_safe`` the lifespan calls.
"""

from __future__ import annotations

import json
import os
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

import pytest

from model_serving_svc import config_validator
from model_serving_svc.egress import check_egress
from tests.workload_identity_testkit import K8S_ISSUER, jwks, rsa_key, trust_document

REPO_ROOT = Path(__file__).resolve().parents[3]
VALUES = REPO_ROOT / "infra" / "helm" / "aivo-service"
_ENV_LINE = re.compile(r'^  ([A-Z][A-Z0-9_]*):\s*"?([^"]*?)"?\s*$')


def _env_block(path: Path) -> dict[str, str]:
    """The flat top-level ``env:`` map of a values file (the only shape the
    chart's env block uses: ``KEY: value`` / ``KEY: "value"``)."""
    lines = path.read_text(encoding="utf-8").splitlines()
    start = lines.index("env:")
    env: dict[str, str] = {}
    for line in lines[start + 1 :]:
        if line and not line.startswith(" "):
            break
        match = _ENV_LINE.match(line)
        if match:
            env[match.group(1)] = match.group(2)
    return env


def rendered_production_env() -> dict[str, str]:
    env = _env_block(VALUES / "values-production.yaml")
    env.update(_env_block(VALUES / "values-production-model-serving-svc.yaml"))
    return {key: value for key, value in env.items() if value != ""}  # the chart skips empties


@pytest.fixture()
def production_env(tmp_path, monkeypatch) -> dict[str, str]:
    env = rendered_production_env()
    key = rsa_key("p02-production-boot")
    (tmp_path / "jwks.json").write_text(json.dumps(jwks(key)), encoding="utf-8")
    trust = trust_document(
        K8S_ISSUER,
        str(tmp_path / "jwks.json"),
        [("system:serviceaccount:aivo-prod:ai-svc", ["invoke"])],
    )
    (tmp_path / "trust.json").write_text(json.dumps(trust), encoding="utf-8")
    # Operator-provided at runtime (ConfigMap mount / aivo-common-env):
    env["MODEL_SERVING_WORKLOAD_TRUST_FILE"] = str(tmp_path / "trust.json")
    env["DATABASE_URL"] = "postgresql://registry.invalid:5432/placeholder"
    # The image path of the packaged matrix, resolved in this checkout.
    assert env["MODEL_SERVING_COVERAGE_MATRIX"] == "/app/ml/evals/coverage/supported-matrix.json"
    env["MODEL_SERVING_COVERAGE_MATRIX"] = str(
        REPO_ROOT / "ml" / "evals" / "coverage" / "supported-matrix.json"
    )
    for name in list(os.environ):
        monkeypatch.delenv(name, raising=False)
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    return env


def _within_sunset_window(env: dict[str, str]) -> float:
    """A clock one day before the committed sunset: inside the validator's
    30-day bound whatever today's date is (the date itself is a reviewed
    operator decision, not something this test may move)."""
    sunset = datetime.fromisoformat(env["MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC"])
    return sunset.timestamp() - 86400


def test_the_committed_production_env_boots_in_production(production_env):
    assert config_validator.is_production(production_env)
    now = _within_sunset_window(production_env)
    violations = config_validator.validate_production_config(production_env, now=now)
    assert [f"{v.code}: {v.detail}" for v in violations] == []
    # The lifespan's own call: raises ProductionConfigError on any violation.
    assert config_validator.assert_production_safe(production_env, now=now) == []


def test_every_production_runtime_url_is_inside_the_code_half_allowlist(production_env):
    runtime = {
        key: value
        for key, value in production_env.items()
        if re.fullmatch(r"AIVO_MODEL_(?:SHADOW_)?RUNTIME_[A-Z0-9_]+_URL", key)
    }
    assert runtime, "production routes no runtime at all?"
    for key, url in runtime.items():
        check_egress(url)  # raises EgressDenied
        host = urlparse(url).hostname or ""
        assert host.endswith(".aivo-prod.svc.cluster.local"), (key, host)


def test_the_rehearsal_detects_the_crash_loop_it_fixed(production_env, monkeypatch):
    """Mutation proof: the pre-fix allowlist (inference replicas only) makes
    the same committed env refuse production boot."""
    broken = dict(production_env)
    broken["AIVO_MODEL_EGRESS_ALLOWLIST"] = ",".join(
        entry
        for entry in production_env["AIVO_MODEL_EGRESS_ALLOWLIST"].split(",")
        if "aivo-runtime-balancer" not in entry
    )
    # egress.py reads the allowlist from the process environment, as in the pod.
    monkeypatch.setenv("AIVO_MODEL_EGRESS_ALLOWLIST", broken["AIVO_MODEL_EGRESS_ALLOWLIST"])
    now = _within_sunset_window(production_env)
    codes = {v.code for v in config_validator.validate_production_config(broken, now=now)}
    assert codes == {"HOSTED-ENDPOINT"}
    with pytest.raises(config_validator.ProductionConfigError):
        config_validator.assert_production_safe(broken, now=now)


def rendered_staging_env() -> dict[str, str]:
    env = _env_block(VALUES / "values-staging.yaml")
    env.update(_env_block(VALUES / "values-staging-model-serving-svc.yaml"))
    return {key: value for key, value in env.items() if value != ""}


def test_every_staging_runtime_url_is_inside_the_code_half_allowlist(monkeypatch):
    """Staging carries the same explicit allowlist, so the balancer hosts its
    runtime URLs name must be listed too — otherwise every self-hosted invoke
    fails ``egress-policy-denied`` (the validator only warns outside prod)."""
    env = rendered_staging_env()
    monkeypatch.setenv("AIVO_MODEL_EGRESS_ALLOWLIST", env["AIVO_MODEL_EGRESS_ALLOWLIST"])
    runtime = {
        key: value
        for key, value in env.items()
        if re.fullmatch(r"AIVO_MODEL_(?:SHADOW_)?RUNTIME_[A-Z0-9_]+_URL", key)
    }
    assert runtime, "staging routes no runtime at all?"
    for key, url in runtime.items():
        check_egress(url)  # raises EgressDenied
        host = urlparse(url).hostname or ""
        assert host.endswith(".aivo-staging.svc.cluster.local"), (key, host)
