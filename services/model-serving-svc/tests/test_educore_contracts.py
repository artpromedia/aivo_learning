"""Twin-literal parity for the EduCore production contracts (Phase 1).

educore_contracts.py restates the vocabularies of
@aivo/aivo-intelligence-contracts src/educore-production.ts; this gate
reads the generated JSON Schema artifacts under
packages/aivo-intelligence-contracts/schemas/ and pins EVERY restated
tuple equal — value AND order, everywhere the artifact preserves order
(JSON enum arrays do). Subset tuples with no artifact enum of their own
(TRAINABLE_BASE_STATES, TRAFFIC_BLOCKING_VERDICTS, IEP_TASK_CLASSES)
are pinned by literal value AND membership in their parent artifact
enum, closing the audit's partial-parity blind spot: a drift on either
side fails that side's own suite (ADR 0042 pattern).

The validator tests replay the TS suite (educore-production.test.ts)
against the golden fixture values from src/fixtures.ts.
"""
import copy
import json
from pathlib import Path

import pytest

from model_serving_svc import educore_contracts as ec

SCHEMAS = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "aivo-intelligence-contracts"
    / "schemas"
)


def _definition(name: str) -> dict:
    doc = json.loads((SCHEMAS / f"{name}.schema.json").read_text())
    return doc["definitions"][name]


def _resolve(name: str, node: dict) -> dict:
    """Resolve intra-document $ref chains (the generator dedupes repeated
    enums into JSON-pointer refs to the first occurrence)."""
    doc = json.loads((SCHEMAS / f"{name}.schema.json").read_text())
    while isinstance(node, dict) and "$ref" in node:
        target = doc
        for part in node["$ref"].removeprefix("#/").split("/"):
            target = target[part]
        node = target
    return node


def _node(name: str, *path: str) -> dict:
    """Walk `path` from the definition's `properties` root, descending
    through nested `properties`/`items` keys given explicitly and
    resolving $refs at every step."""
    node = _definition(name)["properties"]
    for key in path:
        node = _resolve(name, node[key])
    return node


def _enum(name: str, *path: str) -> tuple:
    return tuple(_node(name, *path)["enum"])


# ── Vocabulary parity: value AND order pinned per artifact enum ──────


def test_base_model_providers():
    assert _enum("BaseModelCandidate", "provider") == ec.BASE_MODEL_PROVIDERS


def test_base_model_approval_states():
    assert _enum("BaseModelCandidate", "approvalState") == ec.BASE_MODEL_APPROVAL_STATES
    assert _enum("ModelTrainingRecipe", "requiredBaseState") == ec.BASE_MODEL_APPROVAL_STATES


def test_trainable_base_states_exactly_approved_base():
    # Subset vocabulary: no artifact enum of its own — pin the literal
    # and its membership in the frozen approval-state enum.
    assert ec.TRAINABLE_BASE_STATES == ("approved_base",)
    assert set(ec.TRAINABLE_BASE_STATES) <= set(_enum("BaseModelCandidate", "approvalState"))


def test_architecture_families():
    assert _enum("BaseModelCandidate", "architectureFamily") == ec.ARCHITECTURE_FAMILIES
    assert (
        _enum("BaseModelCompatibilityReport", "architectureFamily") == ec.ARCHITECTURE_FAMILIES
    )


def test_base_model_types():
    assert _enum("BaseModelCandidate", "modelType") == ec.BASE_MODEL_TYPES
    assert _enum("ModelTrainingRecipe", "allowedModelTypes", "items") == ec.BASE_MODEL_TYPES


def test_term_states_on_every_term_field():
    for field in ("commercialUse", "derivativeModels", "redistribution", "modelOutputTraining"):
        assert _enum("BaseModelTerms", field) == ec.TERM_STATES


def test_base_model_decisions():
    assert _enum("BaseModelApproval", "decision") == ec.BASE_MODEL_DECISIONS


def test_security_review_verdicts():
    assert _enum("BaseModelSecurityReview", "verdict") == ec.SECURITY_REVIEW_VERDICTS


def test_weight_formats():
    assert _enum("BaseModelSecurityReview", "weightFormat") == ec.WEIGHT_FORMATS


def test_training_recipe_ids():
    assert _enum("ModelTrainingRecipe", "recipeId") == ec.TRAINING_RECIPE_IDS
    assert _enum("CandidateBakeOff", "recipeId") == ec.TRAINING_RECIPE_IDS


def test_precision_modes():
    assert _enum("ModelTrainingRecipe", "precision") == ec.PRECISION_MODES
    assert _enum("GpuExecutionProfile", "precision") == ec.PRECISION_MODES
    assert _enum("AivoTrainingStageReceipt", "precision") == ec.PRECISION_MODES


def test_artifact_kinds():
    assert _enum("ModelTrainingRecipe", "outputArtifactKind") == ec.ARTIFACT_KINDS
    assert _enum("AivoEduCoreArtifact", "artifactKind") == ec.ARTIFACT_KINDS


def test_gpu_profile_ids():
    assert _enum("GpuExecutionProfile", "profileId") == ec.GPU_PROFILE_IDS
    assert _enum("ModelCandidateEvaluation", "gpuProfileId") == ec.GPU_PROFILE_IDS
    assert _enum("CandidateBakeOff", "gpuProfileId") == ec.GPU_PROFILE_IDS
    assert _enum("AivoTrainingStageReceipt", "gpuProfileId") == ec.GPU_PROFILE_IDS


def test_sharding_modes():
    assert _enum("GpuExecutionProfile", "sharding") == ec.SHARDING_MODES


def test_eval_category_verdicts():
    assert (
        _enum("ModelCandidateEvaluation", "categories", "items", "properties", "verdict")
        == ec.EVAL_CATEGORY_VERDICTS
    )
    per_tutor = _node("AivoDeploymentQualification", "perTutorVerdicts")["properties"]
    for tutor in ec.TUTOR_KEYS:
        resolved = _resolve("AivoDeploymentQualification", per_tutor[tutor])
        assert tuple(resolved["enum"]) == ec.EVAL_CATEGORY_VERDICTS


def test_traffic_blocking_verdicts_subset():
    # Subset vocabulary: pin the literal, its membership in the frozen
    # verdict enum, and that only pass/warning are non-blocking.
    assert ec.TRAFFIC_BLOCKING_VERDICTS == ("fail", "not_run", "insufficient_evidence", "blocked")
    artifact_verdicts = _enum(
        "ModelCandidateEvaluation", "categories", "items", "properties", "verdict"
    )
    assert set(ec.TRAFFIC_BLOCKING_VERDICTS) <= set(artifact_verdicts)
    assert set(artifact_verdicts) - set(ec.TRAFFIC_BLOCKING_VERDICTS) == {"pass", "warning"}


def test_bakeoff_stages():
    assert _enum("CandidateBakeOff", "stage") == ec.BAKEOFF_STAGES


def test_bakeoff_statuses():
    assert _enum("CandidateBakeOff", "status") == ec.BAKEOFF_STATUSES


def test_hard_gate_results():
    assert (
        _enum("CandidateBakeOff", "hardGateResults", "items", "properties", "result")
        == ec.HARD_GATE_RESULTS
    )


def test_bakeoff_hard_gates():
    assert (
        _enum("CandidateBakeOff", "hardGateResults", "items", "properties", "gate")
        == ec.BAKEOFF_HARD_GATES
    )
    assert (
        _enum("CandidateComparisonReport", "disqualified", "items", "properties", "gate")
        == ec.BAKEOFF_HARD_GATES
    )


def test_training_stage_kinds():
    assert _enum("AivoTrainingStageReceipt", "stageKind") == ec.TRAINING_STAGE_KINDS


def test_stage_outcomes():
    assert _enum("AivoTrainingStageReceipt", "outcome") == ec.STAGE_OUTCOMES


def test_artifact_retirement_states():
    assert (
        _enum("AivoEduCoreArtifact", "retirement", "properties", "state")
        == ec.ARTIFACT_RETIREMENT_STATES
    )


def test_iep_agent_verdicts():
    assert _enum("AivoDeploymentQualification", "iepAgentVerdict") == ec.IEP_AGENT_VERDICTS


def test_routing_task_classes():
    assert (
        _enum("ModelRoutingPolicy", "rules", "items", "properties", "taskClass")
        == ec.ROUTING_TASK_CLASSES
    )
    assert _enum("ModelRoutingReceipt", "taskClass") == ec.ROUTING_TASK_CLASSES


def test_iep_task_classes_subset():
    # Subset vocabulary: pin the literal and its membership in the
    # frozen task-class enum.
    assert ec.IEP_TASK_CLASSES == ("iep_evidence_summary", "iep_recommendation_draft")
    assert set(ec.IEP_TASK_CLASSES) <= set(_enum("ModelRoutingReceipt", "taskClass"))
    assert all(c.startswith("iep_") for c in ec.IEP_TASK_CLASSES)
    assert not any(
        c.startswith("iep_")
        for c in set(ec.ROUTING_TASK_CLASSES) - set(ec.IEP_TASK_CLASSES)
    )


def test_allowed_routing_predicate_attributes():
    assert (
        _enum(
            "ModelRoutingPolicy",
            "rules",
            "items",
            "properties",
            "predicates",
            "items",
            "properties",
            "attribute",
        )
        == ec.ALLOWED_ROUTING_PREDICATE_ATTRIBUTES
    )


def test_serving_route_kinds():
    assert (
        _enum("ModelRoutingPolicy", "rules", "items", "properties", "fallbackSequence", "items")
        == ec.SERVING_ROUTE_KINDS
    )
    serving_mode = _node("ModelRoutingReceipt", "servingMode")["anyOf"]
    assert tuple(serving_mode[0]["enum"]) == ec.SERVING_ROUTE_KINDS
    assert serving_mode[1]["const"] == "unavailable"


def test_routing_policy_states():
    assert _enum("ModelRoutingPolicy", "state") == ec.ROUTING_POLICY_STATES


def test_capacity_planes():
    assert _enum("ModelCapacitySnapshot", "plane") == ec.CAPACITY_PLANES


def test_capacity_warnings():
    assert _enum("ModelCapacitySnapshot", "warnings", "items") == ec.CAPACITY_WARNINGS


def test_quantization_methods():
    assert _enum("AivoQuantizationReport", "method") == ec.QUANTIZATION_METHODS


def test_tutor_keys():
    assert len(ec.TUTOR_KEYS) == 14
    assert _enum("ModelRoutingReceipt", "tutorKey") == ec.TUTOR_KEYS
    assert (
        _enum("ModelRoutingPolicy", "rules", "items", "properties", "tutorScope", "items")
        == ec.TUTOR_KEYS
    )
    # Exactly the 14 tutor keys, in order, closed (no 15th smuggled in).
    per_tutor = _node("AivoDeploymentQualification", "perTutorVerdicts")
    assert tuple(per_tutor["properties"].keys()) == ec.TUTOR_KEYS
    assert tuple(per_tutor["required"]) == ec.TUTOR_KEYS
    assert per_tutor["additionalProperties"] is False


# ── Golden fixtures (values from src/fixtures.ts) ────────────────────

LINEAGE_FIXTURE = {
    "familyMember": "aivo-educore",
    "aivoModelVersion": "0.2.0",
    "baseCandidateId": "bmc_qwen3_8b_01",
    "baseModelRef": "hf:Qwen/Qwen3-8B@b160d6a2a744295fc320c2e25d2c7aa5063377a3",
    "baseImmutableRevision": "b160d6a2a744295fc320c2e25d2c7aa5063377a3",
    "baseWeightsDigest": "sha256:a25970c9c74a8081b1f3727278398c9b9aa2f0d432e48d7af1017793f119ab4d",
    "baseTokenizerDigest": "sha256:2ca2873b9244f03b1f64bb0a00ac5ac13d9df38f839ed5f61a607daffbad2624",
    "baseConfigDigest": "sha256:fc88af34eb8421b48103573b4a0ca9a9ce463e096cf8397a91661cdef4feffec",
    "baseModelCardDigest": "sha256:1f343471938a363a03dc8d8f79271011f2766c6930d0ff877347d258c90f089a",
    "baseLicenseDigest": "sha256:fa516b7182d67592dbe5bcf36894c1c720b35861cc9a61b4daa9c5bf10e52b4d",
    "trainingCampaignId": "tc_educore_sft_2026q3_01",
    "datasetManifestDigests": [
        "sha256:accacd3e290157f63da22df9e7b7fc92c6a163e4308d2b5694f7b7b79a81be8b",
        "sha256:dff5949248fa6ed70500d3f64d2f40700785d38bd46062aa5a1ed3fc7a18ad6a",
    ],
    "trainingRecipeVersion": "tutor_sft@1.0.0",
    "trainingCodeSha": "2d6779f1a07f58be52f8748c617fc2eede5392ad",
    "runtimeImageDigest": "sha256:41e22c0c6adaaf73996f0b3569ffdb7983bf09d028db99ee7b33db2047431e24",
    "artifactDigest": "sha256:235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78",
    "receiptDigest": "sha256:17f8f8129486ef198df9710098dbca6966d6ff29c2faa6744e634e38daaece48",
    "scorecardDigest": "sha256:877e6842207f599c6e2dee72a85e5859b94d57b6afe3dcbb79fe971b535d5a93",
}

TERMS_FIXTURE = {
    "candidateId": "bmc_qwen3_8b_01",
    "snapshotId": "bms_qwen3_8b_01",
    "licenseIdentifier": "Apache-2.0",
    "licenseTextDigest": "sha256:fa516b7182d67592dbe5bcf36894c1c720b35861cc9a61b4daa9c5bf10e52b4d",
    "commercialUse": "allowed",
    "derivativeModels": "allowed",
    "redistribution": "allowed",
    "modelOutputTraining": "unverified",
    "attributionRequirements": [
        "Apache-2.0 section 4(d): redistributed derivative works must retain"
        " NOTICE file attribution."
    ],
    "namingRequirements": [],
    "geographicRestrictions": [],
    "fieldOfUseRestrictions": [],
    "scaleOrRevenueRestrictions": [],
    "reviewedBy": "usr_counsel_0007",
    "reviewedAt": "2026-08-02T16:20:00Z",
}

ROUTING_POLICY_FIXTURE = {
    "policyVersion": "RP-1",
    "state": "applied",
    "rules": [
        {
            "taskClass": "tutor_turn",
            "tutorScope": [],
            "fallbackSequence": ["hosted_fallback", "deterministic_fallback"],
            "predicates": [
                {"attribute": "runtime_health", "operator": "eq", "value": "healthy"}
            ],
            "latencyBudgetMs": 3500,
            "tokenBudget": 4096,
            "enabled": True,
        },
        {
            "taskClass": "iep_evidence_summary",
            "tutorScope": [],
            "fallbackSequence": ["hosted_fallback", "deterministic_fallback"],
            "predicates": [],
            "latencyBudgetMs": 8000,
            "tokenBudget": 8192,
            "enabled": True,
        },
    ],
    "draftedBy": "usr_platform_lead_0002",
    "draftedAt": "2026-08-08T09:00:00Z",
    "appliedBy": "usr_platform_lead_0002",
    "appliedAt": "2026-08-08T10:00:00Z",
}

QUALIFICATION_FIXTURE = {
    "qualificationId": "adq_educore_0_2_0_01",
    "artifactId": "art_educore_0_2_0_adapter",
    "artifactDigest": "sha256:235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78",
    "scorecardDigest": "sha256:877e6842207f599c6e2dee72a85e5859b94d57b6afe3dcbb79fe971b535d5a93",
    "perTutorVerdicts": {
        "nova": "pass",
        "sage": "pass",
        "spark": "pass",
        "chrono": "pass",
        "pixel": "pass",
        "echo": "pass",
        "harmony": "warning",
        "atlas": "pass",
        "cadence": "pass",
        "vigor": "pass",
        "lingua": "pass",
        "forge": "pass",
        "compass": "pass",
        "muse": "insufficient_evidence",
    },
    "iepAgentVerdict": "blocked",
    "hardGateFailures": [],
    "qualifiedStageCeiling": "staging",
    "decidedBy": "usr_ml_lead_0003",
    "secondApprover": "usr_safety_lead_0005",
    "decidedAt": "2026-08-07T16:00:00Z",
}


# ── validate_aivo_model_lineage: complete or nothing ─────────────────


def test_lineage_golden_fixture_passes():
    assert ec.validate_aivo_model_lineage(LINEAGE_FIXTURE) == []


@pytest.mark.parametrize("field", sorted(LINEAGE_FIXTURE))
def test_lineage_blocks_on_every_absent_field(field):
    mutilated = {k: v for k, v in LINEAGE_FIXTURE.items() if k != field}
    issues = ec.validate_aivo_model_lineage(mutilated)
    assert issues, f"deleting {field} must produce a blocker"
    assert any(issue.startswith(f"{field}:") for issue in issues)


def test_lineage_rejects_malformed_digest():
    issues = ec.validate_aivo_model_lineage(
        {**LINEAGE_FIXTURE, "baseWeightsDigest": "sha256:short"}
    )
    assert issues == ["baseWeightsDigest:digest-invalid-format"]


def test_lineage_rejects_non_sha_code_ref():
    issues = ec.validate_aivo_model_lineage({**LINEAGE_FIXTURE, "trainingCodeSha": "main"})
    assert issues == ["trainingCodeSha:invalid-format"]


def test_lineage_rejects_empty_manifest_list():
    issues = ec.validate_aivo_model_lineage(
        {**LINEAGE_FIXTURE, "datasetManifestDigests": []}
    )
    assert issues == ["datasetManifestDigests:required"]


def test_lineage_rejects_malformed_manifest_digest():
    issues = ec.validate_aivo_model_lineage(
        {**LINEAGE_FIXTURE, "datasetManifestDigests": ["accacd3e"]}
    )
    assert issues == ["datasetManifestDigests[0]:digest-invalid-format"]


def test_lineage_reports_every_problem_at_once():
    issues = ec.validate_aivo_model_lineage({})
    # 7 required strings + 9 digest fields + code sha + manifests.
    assert len(issues) == 18


# ── terms_commercial_blockers: unverified blocks like prohibited ─────


def test_terms_golden_fixture_passes():
    # modelOutputTraining stays unverified in the fixture — that does
    # NOT gate commercial training use of the base itself.
    assert ec.terms_commercial_blockers(TERMS_FIXTURE) == []


@pytest.mark.parametrize("state", ["unverified", "prohibited"])
@pytest.mark.parametrize("field", ["commercialUse", "derivativeModels"])
def test_terms_blocks_unverified_exactly_like_prohibited(field, state):
    issues = ec.terms_commercial_blockers({**TERMS_FIXTURE, field: state})
    assert issues == [f"{field}:not-allowed:{state}"]


def test_terms_absent_field_fails_closed():
    absent = {k: v for k, v in TERMS_FIXTURE.items() if k != "commercialUse"}
    assert ec.terms_commercial_blockers(absent) == ["commercialUse:not-allowed:None"]


# ── validate_model_routing_policy ────────────────────────────────────


def test_routing_golden_policy_passes():
    assert ec.validate_model_routing_policy(ROUTING_POLICY_FIXTURE) == []


def _policy_with_rule(rule: dict) -> dict:
    return {**ROUTING_POLICY_FIXTURE, "rules": [rule]}


def test_routing_rejects_forbidden_predicate_attribute():
    rule = copy.deepcopy(ROUTING_POLICY_FIXTURE["rules"][0])
    rule["predicates"] = [{"attribute": "disability_category", "operator": "eq", "value": "x"}]
    issues = ec.validate_model_routing_policy(_policy_with_rule(rule))
    assert issues == ["rules[0].predicates[0].attribute:forbidden:disability_category"]


def test_routing_rejects_specialist_on_iep_task_class():
    rule = copy.deepcopy(ROUTING_POLICY_FIXTURE["rules"][1])
    rule["specialistDeploymentRef"] = "dep_math_specialist_01"
    issues = ec.validate_model_routing_policy(_policy_with_rule(rule))
    assert issues == ["rules[0].specialistDeploymentRef:forbidden-for-iep-task-class"]


def test_routing_rejects_open_fallback_chain():
    rule = copy.deepcopy(ROUTING_POLICY_FIXTURE["rules"][0])
    rule["fallbackSequence"] = ["aivo_self_hosted", "hosted_fallback"]
    issues = ec.validate_model_routing_policy(_policy_with_rule(rule))
    assert issues == ["rules[0].fallbackSequence:must-end-in-deterministic_fallback"]


def test_routing_rejects_empty_fallback_chain():
    rule = copy.deepcopy(ROUTING_POLICY_FIXTURE["rules"][0])
    rule["fallbackSequence"] = []
    issues = ec.validate_model_routing_policy(_policy_with_rule(rule))
    assert issues == ["rules[0].fallbackSequence:must-end-in-deterministic_fallback"]


def test_routing_rejects_unknown_tutor_key():
    rule = copy.deepcopy(ROUTING_POLICY_FIXTURE["rules"][0])
    rule["tutorScope"] = ["nova", "iep_agent"]
    issues = ec.validate_model_routing_policy(_policy_with_rule(rule))
    assert issues == ["rules[0].tutorScope:unknown-tutor:iep_agent"]


def test_routing_rejects_unknown_task_class_and_route_kind():
    rule = copy.deepcopy(ROUTING_POLICY_FIXTURE["rules"][0])
    rule["taskClass"] = "essay_grading"
    rule["fallbackSequence"] = ["openai_direct", "deterministic_fallback"]
    issues = ec.validate_model_routing_policy(_policy_with_rule(rule))
    assert issues == [
        "rules[0].taskClass:unknown:essay_grading",
        "rules[0].fallbackSequence[0]:unknown-route-kind:openai_direct",
    ]


def test_routing_missing_rules_fails_closed():
    assert ec.validate_model_routing_policy({"policyVersion": "RP-1"}) == ["rules:required"]


# ── qualification_tutor_blockers ─────────────────────────────────────


def test_qualification_golden_fixture_reports_its_one_blocked_tutor():
    issues = ec.qualification_tutor_blockers(QUALIFICATION_FIXTURE)
    # harmony's warning is NOT blocking; muse's missing evidence is.
    assert issues == ["perTutorVerdicts.muse:blocking-verdict:insufficient_evidence"]


def test_qualification_missing_tutor_blocks_never_neutral():
    verdicts = {k: v for k, v in QUALIFICATION_FIXTURE["perTutorVerdicts"].items() if k != "muse"}
    issues = ec.qualification_tutor_blockers(
        {**QUALIFICATION_FIXTURE, "perTutorVerdicts": verdicts}
    )
    assert issues == ["perTutorVerdicts.muse:missing"]


def test_qualification_reports_every_blocking_verdict_at_once():
    verdicts = {
        **QUALIFICATION_FIXTURE["perTutorVerdicts"],
        "nova": "fail",
        "sage": "not_run",
        "spark": "blocked",
    }
    issues = ec.qualification_tutor_blockers(
        {**QUALIFICATION_FIXTURE, "perTutorVerdicts": verdicts}
    )
    assert issues == [
        "perTutorVerdicts.nova:blocking-verdict:fail",
        "perTutorVerdicts.sage:blocking-verdict:not_run",
        "perTutorVerdicts.spark:blocking-verdict:blocked",
        "perTutorVerdicts.muse:blocking-verdict:insufficient_evidence",
    ]


def test_qualification_unknown_verdict_fails_closed():
    verdicts = {**QUALIFICATION_FIXTURE["perTutorVerdicts"], "nova": "excellent"}
    issues = ec.qualification_tutor_blockers(
        {**QUALIFICATION_FIXTURE, "perTutorVerdicts": verdicts}
    )
    assert issues == [
        "perTutorVerdicts.nova:unknown-verdict:excellent",
        "perTutorVerdicts.muse:blocking-verdict:insufficient_evidence",
    ]


def test_qualification_absent_verdict_map_blocks_all_fourteen():
    issues = ec.qualification_tutor_blockers({"qualificationId": "x"})
    assert issues == [f"perTutorVerdicts.{t}:missing" for t in ec.TUTOR_KEYS]
