"""The serving guardrail layer (C11): privacy/refusal, curriculum
grounding, bounded structured outputs, validated tools, receipts.

Pure functions plus a small frozen policy. No network, no model calls,
no cross-request state keyed by any identity. The ONE integration point
is ``model_serving_svc.guardrail_hook`` (``pre_invoke`` / ``post_invoke``)
called by the invoke route of the single gateway every application call
goes through.
"""

from model_serving_svc.guardrails.evidence import guardrail_receipt, qualification_binding_issues
from model_serving_svc.guardrails.policy import (
    COVERAGE_MATRIX_ENV,
    GUARDRAIL_MODES,
    GUARDRAILS_ENV,
    CoverageMatrix,
    GuardrailPolicy,
    PolicyError,
    load_coverage_matrix,
    load_policy,
    matrix_status,
)
from model_serving_svc.guardrails.tools import TOOL_SCHEMA_DIGEST

__all__ = [
    "COVERAGE_MATRIX_ENV",
    "GUARDRAILS_ENV",
    "GUARDRAIL_MODES",
    "TOOL_SCHEMA_DIGEST",
    "CoverageMatrix",
    "GuardrailPolicy",
    "PolicyError",
    "guardrail_receipt",
    "load_coverage_matrix",
    "load_policy",
    "matrix_status",
    "qualification_binding_issues",
]
