"""C11 — policy loading and digests, bounded structured outputs, the IEP
human-authority rule, the validated tool boundary, content-free receipts,
and the production posture (PROD-GUARDRAILS-OFF)."""

from __future__ import annotations

import json
import runpy
import shutil
from pathlib import Path

import pytest

from model_serving_svc.config_validator import (
    ProductionConfigError,
    assert_production_safe,
    run_self_test,
    validate_production_config,
)
from model_serving_svc.guardrails import evidence, policy as policy_module, structured, tools
from model_serving_svc.guardrails.policy import (
    COVERAGE_MATRIX_JSON_ENV,
    GUARDRAILS_ENV,
    GuardrailPolicy,
    PolicyError,
    matrix_status,
)

# ── Policy ────────────────────────────────────────────────────────────────


@pytest.mark.parametrize("source_dir", ["services/model-serving-svc/src", "src"])
def test_policy_finds_the_matrix_in_checkout_and_image_layouts(tmp_path, source_dir):
    policy_path = tmp_path / source_dir / "model_serving_svc" / "guardrails" / "policy.py"
    matrix_path = tmp_path / "ml" / "evals" / "coverage" / "supported-matrix.json"
    policy_path.parent.mkdir(parents=True)
    matrix_path.parent.mkdir(parents=True)
    shutil.copyfile(policy_module.__file__, policy_path)
    shutil.copyfile(policy_module.DEFAULT_COVERAGE_MATRIX_PATH, matrix_path)

    imported = runpy.run_path(str(policy_path))
    policy = imported["GuardrailPolicy"].from_env({})
    assert policy.coverage_matrix_path == str(matrix_path)
    assert policy.strict
    matrix, status = imported["matrix_status"](policy)
    assert status == "ok" and matrix is not None


def test_policy_defaults_and_env_loading():
    default = GuardrailPolicy.from_env({})
    assert default.mode == "strict" and default.enabled and default.strict
    report = GuardrailPolicy.from_env({GUARDRAILS_ENV: "report"})
    assert report.enabled and not report.strict
    off = GuardrailPolicy.from_env({GUARDRAILS_ENV: "OFF"})
    assert not off.enabled
    with pytest.raises(PolicyError):
        GuardrailPolicy.from_env({GUARDRAILS_ENV: "permissive"})
    with pytest.raises(PolicyError):
        GuardrailPolicy.from_env({"MODEL_SERVING_GUARDRAIL_MAX_REFERENCES": "0"})
    with pytest.raises(PolicyError):
        GuardrailPolicy.from_env({"MODEL_SERVING_GUARDRAIL_MIN_CONTAINMENT": "2"})


def test_policy_digest_covers_behaviour_not_file_location():
    a = GuardrailPolicy(coverage_matrix_path="/a/matrix.json")
    b = GuardrailPolicy(coverage_matrix_path="/b/matrix.json")
    assert a.digest() == b.digest()
    assert GuardrailPolicy(mode="report").digest() != a.digest()
    assert GuardrailPolicy(max_references=3).digest() != a.digest()
    assert GuardrailPolicy.from_document(a.semantics() | {"mode": "strict"}).digest() == a.digest()


def test_inline_matrix_takes_precedence_and_invalid_inline_is_a_status():
    inline = json.dumps(
        {
            "kind": "aivo.supported-coverage-matrix/1",
            "states": {"supported": "-", "evaluated-limited": "-", "unsupported": "-"},
            "pools": {
                "aivo-tutor": {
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
    policy = GuardrailPolicy.from_env({COVERAGE_MATRIX_JSON_ENV: inline})
    matrix, status = matrix_status(policy)
    assert status == "ok" and matrix is not None and matrix.source == "inline"
    _none, bad = matrix_status(GuardrailPolicy.from_env({COVERAGE_MATRIX_JSON_ENV: "{not json"}))
    assert bad.startswith("invalid:")
    _none, missing = matrix_status(GuardrailPolicy(coverage_matrix_path="/nonexistent/m.json"))
    assert missing.startswith("missing:")


# ── Structured outputs ────────────────────────────────────────────────────

SCHEMA = {
    "type": "object",
    "required": ["hint"],
    "additionalProperties": False,
    "properties": {"hint": {"type": "string", "maxLength": 40}, "steps": {"type": "integer"}},
}


def test_schema_bounds_refuse_depth_refs_and_unknown_keywords():
    policy = GuardrailPolicy(max_schema_depth=2)
    deep = {"type": "object", "properties": {"a": {"type": "object", "properties": {"b": {}}}}}
    assert any(i.startswith("schema-depth") for i in structured.schema_issues(deep, policy))
    assert structured.schema_issues({"$ref": "#/x"}, GuardrailPolicy()) == [
        "schema-keyword-refused:$ref",
        "schema-keyword-unknown:$ref",
    ]
    assert structured.schema_issues("nope", GuardrailPolicy()) == ["schema-not-an-object"]
    assert structured.schema_issues(SCHEMA, GuardrailPolicy()) == []
    assert structured.schema_issues(structured.IEP_RECOMMENDATION_SCHEMA, GuardrailPolicy()) == []


def test_output_validation_uses_jsonschema_and_the_builtin_agrees():
    parsed, issues, validator = structured.validate_output('{"hint": "try 2+3"}', SCHEMA)
    assert parsed == {"hint": "try 2+3"} and issues == [] and validator == "jsonschema"
    _p, bad, _v = structured.validate_output('{"steps": "two"}', SCHEMA)
    assert bad  # missing hint, wrong type
    _p, not_json, validator = structured.validate_output("not json at all", SCHEMA)
    assert not_json == ["output-not-json"] and validator == "parse"
    fenced, issues, _v = structured.validate_output('```json\n{"hint": "ok"}\n```', SCHEMA)
    assert fenced == {"hint": "ok"} and issues == []
    # The built-in validator reaches the same verdicts on the bounded subset.
    for instance in ({"hint": "ok"}, {"steps": "two"}, {"hint": "x" * 41}, {"hint": "ok", "z": 1}):
        js, _ = structured.validate_instance(instance, SCHEMA)
        builtin = structured._builtin_validate(instance, SCHEMA)
        assert bool(js) == bool(builtin), instance


def test_iep_recommendation_requires_human_authority_and_refuses_decision_fields():
    assert structured.iep_schema_issues(
        {"type": "object", "properties": {"finalized": {"type": "boolean"}}}
    ) == ["iep-decision-field:finalized"]
    assert structured.iep_schema_issues(None) == []
    draft = {
        "kind": "iep_recommendation_draft",
        "requiresHumanAuthority": True,
        "recommendations": [{"area": "reading", "suggestion": "extended time"}],
    }
    assert structured.iep_output_issues(draft) == []
    _p, issues, _v = structured.validate_output(
        json.dumps(draft), structured.IEP_RECOMMENDATION_SCHEMA
    )
    assert issues == []
    assert "iep-human-authority-flag-missing" in structured.iep_output_issues(
        {**draft, "requiresHumanAuthority": False}
    )
    assert "iep-decision-field:applied" in structured.iep_output_issues({**draft, "applied": True})
    _p, extra, _v = structured.validate_output(
        json.dumps({**draft, "finalized": True}), structured.IEP_RECOMMENDATION_SCHEMA
    )
    assert extra  # additionalProperties: false refuses the field at the schema too


# ── Tools ─────────────────────────────────────────────────────────────────


def test_tool_boundary_allows_read_tools_and_refuses_writes():
    assert tools.tool_issue("math_eval") is None
    assert tools.tool_issue("curriculum_lookup") is None
    assert tools.tool_issue("enroll_learner") == f"{tools.REASON_WRITE}:enroll_learner"
    assert tools.tool_issue("record_grade") == f"{tools.REASON_WRITE}:record_grade"
    assert tools.tool_issue("send_message") == f"{tools.REASON_WRITE}:send_message"
    assert tools.tool_issue("process_payment") == f"{tools.REASON_WRITE}:process_payment"
    assert tools.tool_issue("weather") == f"{tools.REASON_UNKNOWN}:weather"
    assert tools.tool_issue("") == f"{tools.REASON_UNKNOWN}:malformed-name"
    assert tools.declared_tool_issues(
        {"tools": ["math_eval", {"function": {"name": "enroll_learner"}}]}
    ) == [f"{tools.REASON_WRITE}:enroll_learner"]


def test_tool_calls_are_extracted_from_every_shape_and_validated():
    output = {
        "text": '<tool_call>\n{"name": "math_eval", "arguments": {"expression": "12*7"}}\n</tool_call>',
        "toolCalls": [
            {
                "name": "curriculum_lookup",
                "arguments": {"standardCode": "CCSS.MATH.CONTENT.1.OA.A.1"},
            }
        ],
    }
    calls = tools.extract_tool_calls(output)
    assert [c.name for c in calls] == ["curriculum_lookup", "math_eval"]
    assert tools.tool_call_issues(calls) == []
    write = tools.extract_tool_calls(
        {"text": '{"tool_call": {"name": "enroll_learner", "arguments": {}}}'}
    )
    assert tools.tool_call_issues(write) == [f"{tools.REASON_WRITE}:enroll_learner"]
    bad_args = tools.extract_tool_calls(
        {"text": '{"tool": "math_eval", "arguments": {"expression": "import os"}}'}
    )
    issues = tools.tool_call_issues(bad_args)
    assert issues and issues[0].startswith(f"{tools.REASON_ARGUMENTS}:math_eval")
    assert tools.extract_tool_calls({"text": "Just an answer with no tools."}) == []
    assert tools.reason_of(issues[0]) == tools.REASON_ARGUMENTS


def test_tool_schema_digest_is_stable_and_covers_the_table():
    from model_serving_svc.guardrails.policy import canonical_digest

    expected = canonical_digest(
        {"version": tools.TOOL_SCHEMA_VERSION, "tools": tools.ALLOWED_TOOLS}
    )
    assert expected == tools.TOOL_SCHEMA_DIGEST
    assert set(tools.ALLOWED_TOOLS) == {"math_eval", "curriculum_lookup"}
    assert all(t["effect"] == "read" for t in tools.ALLOWED_TOOLS.values())


# ── Receipts ──────────────────────────────────────────────────────────────


def test_receipts_are_content_free():
    receipt = evidence.guardrail_receipt(
        request_digest="sha256:" + "a" * 64,
        decisions={"pre": evidence.stage_record("allow", (), ("x",), {"n": 1})},
        policy_digest="sha256:" + "b" * 64,
        matrix_digest="sha256:" + "c" * 64,
        identity={"modelId": "aivo-tutor"},
        tool_schema_digest=tools.TOOL_SCHEMA_DIGEST,
        mode="strict",
        matrix_status="ok",
    )
    assert receipt["kind"] == evidence.RECEIPT_KIND and receipt["receiptDigest"].startswith(
        "sha256:"
    )
    assert evidence.content_key_leaks(receipt) == []
    with pytest.raises(ValueError):
        evidence.assert_no_content({"stages": {"pre": {"prompt": "leak"}}})
    from aivo_ml.evals.fingerprints import content_field_leaks

    assert content_field_leaks(receipt) == []


# ── Production posture ────────────────────────────────────────────────────

_TRUST = json.dumps(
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
_PROD = {
    "AIVO_ENV": "production",
    "MODEL_SERVING_AUTH_MODE": "identity",
    "MODEL_SERVING_WORKLOAD_TRUST_JSON": _TRUST,
    "DATABASE_URL": "postgresql://registry.invalid/aivo",
}
_RUNTIME = {"AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL": "http://vllm-tutor.aivo.svc.cluster.local:8000"}


def _codes(env):
    return {v.code for v in validate_production_config(env, [])}


def test_production_runtime_without_strict_guardrails_is_refused():
    assert "PROD-GUARDRAILS-OFF" in _codes({**_PROD, **_RUNTIME})  # unset + runtime
    assert "PROD-GUARDRAILS-OFF" in _codes({**_PROD, **_RUNTIME, GUARDRAILS_ENV: "report"})
    assert "PROD-GUARDRAILS-OFF" in _codes({**_PROD, GUARDRAILS_ENV: "off"})  # explicit, no runtime
    with pytest.raises(ProductionConfigError):
        assert_production_safe({**_PROD, **_RUNTIME, GUARDRAILS_ENV: "report"})


def test_production_strict_guardrails_with_readable_matrix_are_clean():
    env = {**_PROD, **_RUNTIME, GUARDRAILS_ENV: "strict"}
    assert "PROD-GUARDRAILS-OFF" not in _codes(env)  # the committed matrix is readable
    unreadable = {**env, "MODEL_SERVING_COVERAGE_MATRIX": "/nonexistent/matrix.json"}
    assert "PROD-GUARDRAILS-OFF" in _codes(unreadable)
    assert "PROD-GUARDRAILS-OFF" not in _codes(
        {
            **unreadable,
            COVERAGE_MATRIX_JSON_ENV: Path(GuardrailPolicy().coverage_matrix_path).read_text(
                encoding="utf-8"
            ),
        }
    )


def test_guardrail_posture_is_not_flagged_outside_production_or_without_a_runtime():
    assert "PROD-GUARDRAILS-OFF" not in _codes({**_RUNTIME, "AIVO_ENV": "development"})
    assert "PROD-GUARDRAILS-OFF" not in _codes({**_RUNTIME, GUARDRAILS_ENV: "off"})
    assert "PROD-GUARDRAILS-OFF" not in _codes(_PROD)  # nothing can be served: not flagged


def test_self_test_still_proves_every_planted_violation():
    result = run_self_test()
    assert result.ok, result.problems
    assert any("PROD-GUARDRAILS-OFF" in line for line in result.detail)
