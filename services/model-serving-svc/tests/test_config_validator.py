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
    bindings = [{"deploymentId": "d1", "stage": "staging", "scorecard": {"dataOrigin": "synthetic"}}]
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
    assert assert_production_safe({"AIVO_ENV": "production"}) == []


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
                    {"deploymentId": "d1", "stage": "production", "scorecard": {"dataOrigin": "synthetic"}}
                ]
            }
        )
    )
    main(["--json", "--bindings", str(path)])
    doc = json.loads(capsys.readouterr().out)
    codes = {v["code"] for v in doc["violations"]}
    assert "MISSING-ROLLBACK" in codes and "SYNTHETIC-SCORECARD" in codes
