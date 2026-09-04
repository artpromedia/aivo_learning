"""Tests for the fail-closed production configuration validator (P0)."""

from __future__ import annotations

import json

import pytest

from model_serving_svc.config_validator import (
    ProductionConfigError,
    assert_production_safe,
    is_production,
    main,
    run_self_test,
    validate_production_config,
)


def _codes(env=None, bindings=None):
    return {v.code for v in validate_production_config(env or {}, bindings or [])}


# ── The seven fail-closed conditions ──────────────────────────────────────


def test_hosted_endpoint_on_runtime_url_is_flagged():
    env = {"AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL": "https://api.openai.com/v1"}
    assert "HOSTED-ENDPOINT" in _codes(env)


def test_hosted_endpoint_on_gateway_url_is_flagged():
    env = {"AIVO_MODEL_GATEWAY_URL": "https://api.anthropic.com"}
    assert "HOSTED-ENDPOINT" in _codes(env)


def test_incluster_runtime_url_is_allowed():
    env = {"AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL": "http://vllm-educore.aivo.svc.cluster.local:8000"}
    assert "HOSTED-ENDPOINT" not in _codes(env)


def test_unpinned_revision_tag_is_flagged():
    assert "UNPINNED-REVISION" in _codes({"AIVO_ARTIFACT_DIGEST": "latest"})
    assert "UNPINNED-REVISION" in _codes({"AIVO_MODEL_RUNTIME_AIVO_EDUCORE_REVISION": "main"})


def test_pinned_digest_and_git_sha_are_allowed():
    assert "UNPINNED-REVISION" not in _codes({"AIVO_ARTIFACT_DIGEST": "sha256:" + "a" * 64})
    assert "UNPINNED-REVISION" not in _codes({"AIVO_ARTIFACT_DIGEST": "0" * 40})


@pytest.mark.parametrize(
    "key", ["AIVO_MODEL_TRUST_REMOTE_CODE", "VLLM_TRUST_REMOTE_CODE", "TRUST_REMOTE_CODE"]
)
def test_remote_code_env_is_flagged(key):
    assert "REMOTE-CODE" in _codes({key: "1"})


def test_remote_code_serving_arg_is_flagged():
    assert "REMOTE-CODE" in _codes({"AIVO_SERVING_ARGS": "--trust-remote-code --port 8000"})


def test_remote_code_explicit_false_is_not_flagged():
    assert "REMOTE-CODE" not in _codes({"AIVO_MODEL_TRUST_REMOTE_CODE": "false"})


@pytest.mark.parametrize(
    "key", ["VLLM_ALLOW_RUNTIME_LORA_UPDATING", "AIVO_MODEL_ENABLE_LORA", "VLLM_ENABLE_LORA"]
)
def test_dynamic_lora_env_is_flagged(key):
    assert "DYNAMIC-LORA" in _codes({key: "true"})


def test_dynamic_lora_serving_arg_is_flagged():
    assert "DYNAMIC-LORA" in _codes({"VLLM_ARGS": "--enable-lora"})


def test_per_learner_adapter_env_is_flagged():
    assert "PER-LEARNER-ADAPTER" in _codes({"AIVO_MODEL_ADAPTER_LEARNER_42": "s3://x"})
    assert "PER-LEARNER-ADAPTER" in _codes({"AIVO_MODEL_LORA_MODULES": "adapter=/models/a"})


def test_per_entity_binding_dimension_is_flagged():
    bindings = [{"deploymentId": "d1", "stage": "production", "learnerId": "L1"}]
    assert "PER-LEARNER-ADAPTER" in _codes({}, bindings)


def test_missing_rollback_on_traffic_binding_is_flagged():
    bindings = [{"deploymentId": "d1", "stage": "production", "scorecard": {"dataOrigin": "real"}}]
    assert "MISSING-ROLLBACK" in _codes({}, bindings)


def test_synthetic_scorecard_on_traffic_binding_is_flagged():
    bindings = [
        {
            "deploymentId": "d1",
            "stage": "canary",
            "rollbackDeploymentId": "d0",
            "scorecard": {"dataOrigin": "synthetic"},
        }
    ]
    assert "SYNTHETIC-SCORECARD" in _codes({}, bindings)


def test_non_traffic_binding_is_not_checked_for_rollback_or_scorecard():
    bindings = [
        {"deploymentId": "d1", "stage": "staging", "scorecard": {"dataOrigin": "synthetic"}}
    ]
    codes = _codes({}, bindings)
    assert "MISSING-ROLLBACK" not in codes
    assert "SYNTHETIC-SCORECARD" not in codes


def test_clean_production_binding_passes():
    bindings = [
        {
            "deploymentId": "d1",
            "stage": "production",
            "rollbackDeploymentId": "d0",
            "scorecard": {"dataOrigin": "real"},
        }
    ]
    assert _codes({}, bindings) == set()


# ── is_production + fail-closed behavior ──────────────────────────────────


@pytest.mark.parametrize("key", ["AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV"])
def test_is_production_detected_from_each_env_key(key):
    assert is_production({key: "production"})
    assert is_production({key: "prod"})
    assert not is_production({key: "staging"})


def test_assert_production_safe_raises_in_production():
    env = {"AIVO_ENV": "production", "AIVO_MODEL_TRUST_REMOTE_CODE": "1"}
    with pytest.raises(ProductionConfigError) as exc:
        assert_production_safe(env)
    assert any(v.code == "REMOTE-CODE" for v in exc.value.violations)


def test_assert_production_safe_reports_but_does_not_raise_outside_production():
    env = {"AIVO_ENV": "development", "AIVO_MODEL_TRUST_REMOTE_CODE": "1"}
    violations = assert_production_safe(env)
    assert any(v.code == "REMOTE-CODE" for v in violations)


def test_assert_production_safe_clean_env_returns_empty():
    # CC-05 tightened this: production is only "clean" with a production auth
    # posture (identity mode + a trust document). Bare production is now a
    # PROD-AUTH-STATIC violation — see the auth section below.
    assert assert_production_safe({**PRODUCTION_IDENTITY_ENV}) == []


# ── CC-05: production authentication posture (conditions 8-12) ───────────

_TRUST_OK = json.dumps(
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
PRODUCTION_IDENTITY_ENV = {
    "AIVO_ENV": "production",
    "MODEL_SERVING_AUTH_MODE": "identity",
    "MODEL_SERVING_WORKLOAD_TRUST_JSON": _TRUST_OK,
    # The registry that carries cross-replica state (never connected by the validator).
    "DATABASE_URL": "postgresql://registry.invalid/aivo",
}


def test_bare_production_is_a_static_auth_violation():
    with pytest.raises(ProductionConfigError) as exc:
        assert_production_safe({"AIVO_ENV": "production"})
    assert [v.code for v in exc.value.violations] == ["PROD-AUTH-STATIC"]


def test_explicit_static_mode_is_refused_in_production_but_reported_elsewhere():
    assert "PROD-AUTH-STATIC" in _codes(
        {"AIVO_ENV": "production", "MODEL_SERVING_AUTH_MODE": "static"}
    )
    # Local/test: static is legitimate and produces NO violation.
    assert "PROD-AUTH-STATIC" not in _codes(
        {"AIVO_ENV": "development", "MODEL_SERVING_AUTH_MODE": "static"}
    )
    assert "PROD-AUTH-STATIC" not in _codes({"MODEL_SERVING_AUTH_MODE": "static"})


def test_unknown_auth_mode_is_flagged_in_production():
    assert "PROD-AUTH-MODE-UNKNOWN" in _codes(
        {"AIVO_ENV": "production", "MODEL_SERVING_AUTH_MODE": "mesh"}
    )


@pytest.mark.parametrize("sunset", ["", "not-a-date", "2026-10-01T00:00:00"])
def test_dual_mode_without_a_valid_aware_sunset_is_flagged(sunset):
    env = {
        "AIVO_ENV": "production",
        "MODEL_SERVING_AUTH_MODE": "dual",
        "MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC": sunset,
        "MODEL_SERVING_WORKLOAD_TRUST_JSON": _TRUST_OK,
    }
    assert "PROD-AUTH-DUAL-SUNSET" in _codes(env)


def test_dual_mode_window_is_bounded_to_thirty_days():
    from model_serving_svc.config_validator import validate_production_config

    now = 1_800_000_000.0  # fixed clock
    base = {
        "AIVO_ENV": "production",
        "MODEL_SERVING_AUTH_MODE": "dual",
        "MODEL_SERVING_WORKLOAD_TRUST_JSON": _TRUST_OK,
    }
    from datetime import UTC, datetime, timedelta

    inside = (datetime.fromtimestamp(now, UTC) + timedelta(days=29)).isoformat()
    outside = (datetime.fromtimestamp(now, UTC) + timedelta(days=31)).isoformat()
    ok = validate_production_config(
        {**base, "MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC": inside}, [], now=now
    )
    assert "PROD-AUTH-DUAL-SUNSET" not in {v.code for v in ok}
    bad = validate_production_config(
        {**base, "MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC": outside}, [], now=now
    )
    assert "PROD-AUTH-DUAL-SUNSET" in {v.code for v in bad}


def test_identity_mode_without_a_trust_document_is_flagged():
    assert "PROD-AUTH-TRUST-UNCONFIGURED" in _codes(
        {"AIVO_ENV": "production", "MODEL_SERVING_AUTH_MODE": "identity"}
    )


def test_invalid_trust_document_is_flagged_in_any_environment():
    env = {"MODEL_SERVING_WORKLOAD_TRUST_JSON": '{"issuers": [], "grants": []}'}
    assert "PROD-AUTH-TRUST-INVALID" in _codes(env)
    assert "PROD-AUTH-TRUST-INVALID" in _codes({"MODEL_SERVING_WORKLOAD_TRUST_JSON": "{not json"})


def test_unreadable_jwks_file_fails_closed_at_production_boot(tmp_path):
    trust = json.loads(_TRUST_OK)
    trust["issuers"][0] = {
        "issuer": "https://kubernetes.default.svc.cluster.local",
        "jwksFile": str(tmp_path / "missing-jwks.json"),
    }
    env = {
        "AIVO_ENV": "production",
        "MODEL_SERVING_AUTH_MODE": "identity",
        "MODEL_SERVING_WORKLOAD_TRUST_JSON": json.dumps(trust),
    }
    assert "PROD-AUTH-TRUST-INVALID" in _codes(env)
    # Outside production the file is not required to exist at validation time.
    assert "PROD-AUTH-TRUST-INVALID" not in _codes({**env, "AIVO_ENV": "development"})


def test_production_identity_posture_is_clean():
    assert _codes(PRODUCTION_IDENTITY_ENV) == set()


@pytest.mark.parametrize("mode", ["identity", "dual"])
def test_workload_identity_without_a_registry_is_flagged_in_production(mode):
    """Consumed single-use assertions and the runtime kill switch live in the
    registry so every replica converges; a production gateway may not run
    them per-process (condition 13)."""
    env = {k: v for k, v in PRODUCTION_IDENTITY_ENV.items() if k != "DATABASE_URL"}
    env["MODEL_SERVING_AUTH_MODE"] = mode
    env["MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC"] = "2999-01-01T00:00:00Z"
    codes = _codes(env)
    assert "PROD-AUTH-SHARED-STATE" in codes
    assert "PROD-AUTH-SHARED-STATE" not in _codes(
        {**env, "DATABASE_URL": "postgresql://r.invalid/a"}
    )
    # Outside production a registry-less local run is legitimate; static mode
    # never consults the shared store, so it is not flagged either.
    assert "PROD-AUTH-SHARED-STATE" not in _codes({**env, "AIVO_ENV": "development"})
    assert "PROD-AUTH-SHARED-STATE" not in _codes(
        {"AIVO_ENV": "production", "MODEL_SERVING_AUTH_MODE": "static"}
    )


# ── Self-test + CLI ───────────────────────────────────────────────────────


def test_self_test_passes():
    result = run_self_test()
    assert result.ok, result.problems


def test_cli_self_test_exit_zero(capsys):
    assert main(["--self-test"]) == 0


def test_cli_json_output_is_valid(capsys):
    rc = main(["--json"])
    out = capsys.readouterr().out
    doc = json.loads(out)
    assert "verdict" in doc and "violations" in doc
    assert rc == 0  # non-production process: report, do not fail the run


def test_cli_bindings_file(tmp_path, capsys):
    path = tmp_path / "bindings.json"
    path.write_text(
        json.dumps(
            {
                "deployments": [
                    {
                        "deploymentId": "d1",
                        "stage": "production",
                        "scorecard": {"dataOrigin": "synthetic"},
                    }
                ]
            }
        )
    )
    main(["--json", "--bindings", str(path)])
    doc = json.loads(capsys.readouterr().out)
    codes = {v["code"] for v in doc["violations"]}
    assert "MISSING-ROLLBACK" in codes and "SYNTHETIC-SCORECARD" in codes
