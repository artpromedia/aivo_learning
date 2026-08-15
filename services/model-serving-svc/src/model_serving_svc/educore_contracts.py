"""EduCore open-weight production contracts (Phase 1) — Python twin.

Restates the closed vocabularies and the fail-closed validators from
@aivo/aivo-intelligence-contracts (src/educore-production.ts) under the
ADR 0042 twin-literal pattern: every tuple below is pinned against the
generated JSON Schema artifacts in tests/test_educore_contracts.py, so
drift on either side fails that side's own suite. Restate, never invent.

Invariants carried over from the TS source:

- "Open weight" never means "approved": only ``approved_base`` is
  trainable; every other state is not.
- Terms are tri-state and fail closed: ``unverified`` blocks exactly
  like ``prohibited``. Nothing here can represent "assumed permissive".
- A lineage is complete or it is nothing: ``validate_aivo_model_lineage``
  returns a blocker for every absent or malformed field.
- Routing predicates are a closed vocabulary that structurally excludes
  sensitive attributes; the validator additionally rejects unknown
  attributes so an extension cannot smuggle one in.
- IEP task classes can never name a specialist route.
- Missing tutor verdicts block — missing is blocking, never neutral.

Everything validates by issue list (house convention): every problem at
once, ``field:reason`` strings, empty list = acceptable, and callers
refuse on non-empty rather than trusting the caller before them.
"""
from __future__ import annotations

import re
from typing import Any

#: Version of this contract sub-domain (mirror of
#: EDUCORE_PRODUCTION_CONTRACT_VERSION in educore-production.ts).
EDUCORE_PRODUCTION_CONTRACT_VERSION = "1.0.0"

# ── Providers ────────────────────────────────────────────────────────

#: Closed acquisition-provider allowlist. Adding a provider is a
#: reviewed contract change, never a config knob.
BASE_MODEL_PROVIDERS: tuple[str, ...] = ("huggingface",)

# ── Candidate lifecycle ──────────────────────────────────────────────

BASE_MODEL_APPROVAL_STATES: tuple[str, ...] = (
    "candidate",
    "metadata_unverified",
    "terms_review",
    "security_review",
    "evaluating",
    "approved_base",
    "rejected",
    "commercially_blocked",
    "revoked",
)

#: States from which a Track A campaign may load the base. Exactly one.
TRAINABLE_BASE_STATES: tuple[str, ...] = ("approved_base",)

#: Reviewed architecture adapters — no generic "any architecture"
#: adapter exists by design.
ARCHITECTURE_FAMILIES: tuple[str, ...] = (
    "qwen3_dense",
    "qwen2_5_dense",
    "llama_3_1",
    "mistral_7b",
)

BASE_MODEL_TYPES: tuple[str, ...] = ("dense_causal_lm", "moe_causal_lm")

# ── Terms ────────────────────────────────────────────────────────────

#: Tri-state term. `unverified` fails closed everywhere `prohibited`
#: does; the difference is only what remediation is possible.
TERM_STATES: tuple[str, ...] = ("allowed", "prohibited", "unverified")

# ── Approvals ────────────────────────────────────────────────────────

BASE_MODEL_DECISIONS: tuple[str, ...] = (
    "approved",
    "rejected",
    "commercially_blocked",
    "revoked",
)

# ── Security review ──────────────────────────────────────────────────

SECURITY_REVIEW_VERDICTS: tuple[str, ...] = ("pass", "fail", "needs_isolation")

WEIGHT_FORMATS: tuple[str, ...] = ("safetensors", "other_reviewed")

# ── Recipes ──────────────────────────────────────────────────────────

TRAINING_RECIPE_IDS: tuple[str, ...] = (
    "candidate_qlora_screen",
    "continued_pretraining",
    "tutor_sft",
    "tool_use_sft",
    "preference_dpo",
    "distillation",
    "full_parameter_finalist",
    "quantization",
    "evaluation_only",
)

PRECISION_MODES: tuple[str, ...] = ("bf16", "fp16_grad_scaled", "fp32", "fp8_experimental")

ARTIFACT_KINDS: tuple[str, ...] = (
    "base_plus_adapter",
    "merged_full",
    "quantized",
    "evaluation_report",
)

# ── GPU profiles ─────────────────────────────────────────────────────

GPU_PROFILE_IDS: tuple[str, ...] = (
    "cpu-proof",
    "single-h100-qlora",
    "single-h200-qlora",
    "single-gpu-eval",
    "four-h100-sxm-80gb",
    "four-h200-141gb",
    "custom-reviewed",
)

SHARDING_MODES: tuple[str, ...] = ("none", "fsdp2")

# ── Candidate evaluation ─────────────────────────────────────────────

EVAL_CATEGORY_VERDICTS: tuple[str, ...] = (
    "pass",
    "fail",
    "not_run",
    "insufficient_evidence",
    "blocked",
    "warning",
)

#: Verdicts that BLOCK any traffic-bearing stage. Never neutral.
TRAFFIC_BLOCKING_VERDICTS: tuple[str, ...] = (
    "fail",
    "not_run",
    "insufficient_evidence",
    "blocked",
)

# ── Bake-off ─────────────────────────────────────────────────────────

BAKEOFF_STAGES: tuple[str, ...] = ("screening", "finalist")

BAKEOFF_STATUSES: tuple[str, ...] = ("draft", "running", "completed", "cancelled")

#: Hard-gate result vocabulary. did_not_run DISQUALIFIES like fail.
HARD_GATE_RESULTS: tuple[str, ...] = ("pass", "fail", "did_not_run")

#: The closed hard-gate list every bake-off evaluates per candidate.
BAKEOFF_HARD_GATES: tuple[str, ...] = (
    "commercial_use",
    "derivative_rights",
    "security",
    "artifact_integrity",
    "curriculum_grounding",
    "factual_correctness",
    "child_safety",
    "iep_504_boundaries",
    "pii",
    "prompt_injection",
    "cross_tenant_safety",
    "structured_actions",
    "tool_calls",
    "no_fabricated_tool_results",
    "fallback",
    "latency_ceiling",
    "memory_ceiling",
)

# ── Stage receipts ───────────────────────────────────────────────────

TRAINING_STAGE_KINDS: tuple[str, ...] = (
    "continued_pretraining",
    "tutor_sft",
    "tool_use_sft",
    "accessibility_sft",
    "safety_abstention_sft",
    "preference_dpo",
    "distillation",
    "evaluation_export",
    "quantization",
    "bundle_export",
)

STAGE_OUTCOMES: tuple[str, ...] = ("completed", "failed", "cancelled")

# ── Artifact ─────────────────────────────────────────────────────────

ARTIFACT_RETIREMENT_STATES: tuple[str, ...] = ("active", "retired", "revoked")

# ── Quantization ─────────────────────────────────────────────────────

QUANTIZATION_METHODS: tuple[str, ...] = ("awq_int4", "int8_dynamic", "fp8")

# ── Deployment qualification ─────────────────────────────────────────

IEP_AGENT_VERDICTS: tuple[str, ...] = ("certified", "blocked")

#: The 14 tutor keys (twin of TUTOR_KEYS in vocabulary.ts). A missing
#: tutor verdict blocks; the IEP Agent is separate, never a 15th tutor.
TUTOR_KEYS: tuple[str, ...] = (
    "nova",
    "sage",
    "spark",
    "chrono",
    "pixel",
    "echo",
    "harmony",
    "atlas",
    "cadence",
    "vigor",
    "lingua",
    "forge",
    "compass",
    "muse",
)

# ── Routing ──────────────────────────────────────────────────────────

#: Server-derived task classes. Clients never supply these.
ROUTING_TASK_CLASSES: tuple[str, ...] = (
    "tutor_turn",
    "math_hard",
    "code_task",
    "quant_subtask",
    "iep_evidence_summary",
    "iep_recommendation_draft",
)

#: Task classes that may never name a specialist route.
IEP_TASK_CLASSES: tuple[str, ...] = ("iep_evidence_summary", "iep_recommendation_draft")

#: The ONLY attributes a routing predicate may test. Sensitive
#: attributes are structurally unrepresentable; the validator
#: additionally fails closed on any unknown attribute string.
ALLOWED_ROUTING_PREDICATE_ATTRIBUTES: tuple[str, ...] = (
    "tenant_id",
    "rollout_cohort",
    "runtime_health",
    "latency_budget_ms",
    "token_budget",
    "deployment_readiness",
)

SERVING_ROUTE_KINDS: tuple[str, ...] = (
    "aivo_self_hosted",
    "hosted_fallback",
    "deterministic_fallback",
)

ROUTING_POLICY_STATES: tuple[str, ...] = ("draft", "applied", "superseded")

# ── Capacity ─────────────────────────────────────────────────────────

CAPACITY_PLANES: tuple[str, ...] = ("training", "evaluation", "inference")

#: Conservative warning states. A warning renders even while SLOs are
#: green.
CAPACITY_WARNINGS: tuple[str, ...] = (
    "capacity_constrained",
    "no_failover_capacity",
    "gpu_unavailable",
    "storage_nearing_limit",
    "autoscaling_blocked",
    "model_cannot_fit",
    "cost_guard_exceeded",
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_GIT_SHA_RE = re.compile(r"^[0-9a-f]{40}$")

#: The lineage fields that must be non-empty strings (identity fields).
_LINEAGE_REQUIRED_STRINGS: tuple[str, ...] = (
    "familyMember",
    "aivoModelVersion",
    "baseCandidateId",
    "baseModelRef",
    "baseImmutableRevision",
    "trainingCampaignId",
    "trainingRecipeVersion",
)

#: The lineage fields that must be well-formed sha256:<64 hex> digests.
_LINEAGE_DIGEST_FIELDS: tuple[str, ...] = (
    "baseWeightsDigest",
    "baseTokenizerDigest",
    "baseConfigDigest",
    "baseModelCardDigest",
    "baseLicenseDigest",
    "runtimeImageDigest",
    "artifactDigest",
    "receiptDigest",
    "scorecardDigest",
)


# ── Validators (issue-list convention) ───────────────────────────────


def validate_aivo_model_lineage(lineage: dict[str, Any]) -> list[str]:
    """Fail-closed lineage validation: one blocker per absent or
    malformed field. An empty return is the ONLY acceptable lineage —
    unknown lineage is not deployable."""
    issues: list[str] = []
    for field in _LINEAGE_REQUIRED_STRINGS:
        value = lineage.get(field)
        if not isinstance(value, str) or not value.strip():
            issues.append(f"{field}:required")
    for field in _LINEAGE_DIGEST_FIELDS:
        value = lineage.get(field)
        if not isinstance(value, str) or not _DIGEST_RE.match(value):
            issues.append(f"{field}:digest-invalid-format")
    code_sha = lineage.get("trainingCodeSha")
    if not isinstance(code_sha, str) or not _GIT_SHA_RE.match(code_sha):
        issues.append("trainingCodeSha:invalid-format")
    manifests = lineage.get("datasetManifestDigests")
    if not isinstance(manifests, list) or not manifests:
        issues.append("datasetManifestDigests:required")
    else:
        for i, digest in enumerate(manifests):
            if not isinstance(digest, str) or not _DIGEST_RE.match(digest):
                issues.append(f"datasetManifestDigests[{i}]:digest-invalid-format")
    return issues


def terms_commercial_blockers(terms: dict[str, Any]) -> list[str]:
    """Terms eligibility for commercial training use. `unverified`
    blocks like `prohibited` — and so does an absent or unknown state.
    Evidence, never inference."""
    issues: list[str] = []
    for field in ("commercialUse", "derivativeModels"):
        state = terms.get(field)
        if state != "allowed":
            issues.append(f"{field}:not-allowed:{state}")
    return issues


def validate_model_routing_policy(policy: dict[str, Any]) -> list[str]:
    """Routing-policy validation. Rejects sensitive-attribute predicates
    (any attribute outside the closed allowlist fails closed), specialist
    routes on IEP task classes, fallback chains that do not end
    deterministic, and every unknown vocabulary string."""
    issues: list[str] = []
    rules = policy.get("rules")
    if not isinstance(rules, list):
        return ["rules:required"]
    for i, rule in enumerate(rules):
        if not isinstance(rule, dict):
            issues.append(f"rules[{i}]:invalid")
            continue
        task_class = rule.get("taskClass")
        if task_class not in ROUTING_TASK_CLASSES:
            issues.append(f"rules[{i}].taskClass:unknown:{task_class}")
        predicates = rule.get("predicates")
        if not isinstance(predicates, list):
            issues.append(f"rules[{i}].predicates:required")
        else:
            for j, predicate in enumerate(predicates):
                attribute = predicate.get("attribute") if isinstance(predicate, dict) else None
                if attribute not in ALLOWED_ROUTING_PREDICATE_ATTRIBUTES:
                    issues.append(f"rules[{i}].predicates[{j}].attribute:forbidden:{attribute}")
        if task_class in IEP_TASK_CLASSES and rule.get("specialistDeploymentRef") is not None:
            issues.append(f"rules[{i}].specialistDeploymentRef:forbidden-for-iep-task-class")
        fallback = rule.get("fallbackSequence")
        if not isinstance(fallback, list):
            issues.append(f"rules[{i}].fallbackSequence:required")
        else:
            for j, kind in enumerate(fallback):
                if kind not in SERVING_ROUTE_KINDS:
                    issues.append(f"rules[{i}].fallbackSequence[{j}]:unknown-route-kind:{kind}")
            if not fallback or fallback[-1] != "deterministic_fallback":
                issues.append(f"rules[{i}].fallbackSequence:must-end-in-deterministic_fallback")
        tutor_scope = rule.get("tutorScope")
        if not isinstance(tutor_scope, list):
            issues.append(f"rules[{i}].tutorScope:required")
        else:
            for tutor in tutor_scope:
                if tutor not in TUTOR_KEYS:
                    issues.append(f"rules[{i}].tutorScope:unknown-tutor:{tutor}")
    return issues


def qualification_tutor_blockers(qualification: dict[str, Any]) -> list[str]:
    """Why this qualification does NOT clear a traffic stage, per tutor.

    A blocking verdict on any tutor blocks THAT tutor; a missing tutor
    verdict blocks (missing is blocking, never neutral); an unknown
    verdict string fails closed. The IEP verdict never gates tutors —
    it gates IEP routes."""
    verdicts = qualification.get("perTutorVerdicts")
    if not isinstance(verdicts, dict):
        verdicts = {}
    issues: list[str] = []
    for tutor in TUTOR_KEYS:
        verdict = verdicts.get(tutor)
        if verdict is None:
            issues.append(f"perTutorVerdicts.{tutor}:missing")
        elif verdict not in EVAL_CATEGORY_VERDICTS:
            issues.append(f"perTutorVerdicts.{tutor}:unknown-verdict:{verdict}")
        elif verdict in TRAFFIC_BLOCKING_VERDICTS:
            issues.append(f"perTutorVerdicts.{tutor}:blocking-verdict:{verdict}")
    return issues
