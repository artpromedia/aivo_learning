"""Versioned training recipes (EduCore Production, Phase 5).

Python twin of the recipe-side literals in
``@aivo/aivo-intelligence-contracts`` (src/educore-production.ts):
``TRAINING_RECIPE_IDS``, ``PRECISION_MODES``, ``ARTIFACT_KINDS``,
``GPU_PROFILE_IDS`` and ``SHARDING_MODES``, restated exactly, plus the
supporting vocabularies a recipe references (deployment stages, manifest
roles, base-model approval states, base-model types, the model family).

A recipe is POLICY, not configuration: what may run, on which family
member, from which base state, consuming which dataset roles under which
rights, at which precision, producing which artifact kind, promotable at
most to which ladder stage. ``RECIPES`` ships one versioned document per
recipe id (``"<id>@1"``); a hyperparameter change is a new version, and
``recipe_digest`` content-addresses the document so a campaign receipt
binds to the exact recipe text that governed it.

Base-state posture: every training recipe requires ``approved_base``.
The two deliberate exceptions are ``candidate_qlora_screen`` and
``evaluation_only``, which require ``candidate`` — bake-off screening
runs BEFORE approval by design, because the screen's evidence is what
informs the approval decision. Those runs are isolated: their promotion
ceiling is ``offline``, so nothing screened pre-approval can ever carry
traffic.

Stdlib-only; issue-list ``validate()`` (house convention); fail-closed
``require_valid_recipe``.

CPU-proof status (honest): fully exercised by tests on CPU, no network,
no torch dependency — this module gates what may train and stays
importable without a deep-learning stack.
"""
from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping
from typing import Any

# ── Twin literals (educore-production.ts) ─────────────────────────────

#: Twin of TRAINING_RECIPE_IDS. Closed; adding a recipe id is a reviewed
#: contract change, never a config knob.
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

#: Twin of PRECISION_MODES.
PRECISION_MODES: tuple[str, ...] = ("bf16", "fp16_grad_scaled", "fp32", "fp8_experimental")

#: Twin of ARTIFACT_KINDS.
ARTIFACT_KINDS: tuple[str, ...] = (
    "base_plus_adapter",
    "merged_full",
    "quantized",
    "evaluation_report",
)

#: Twin of GPU_PROFILE_IDS (profiles themselves live in aivo_ml.gpu.profiles).
GPU_PROFILE_IDS: tuple[str, ...] = (
    "cpu-proof",
    "single-h100-qlora",
    "single-h200-qlora",
    "single-gpu-eval",
    "four-h100-sxm-80gb",
    "four-h200-141gb",
    "custom-reviewed",
)

#: Twin of SHARDING_MODES.
SHARDING_MODES: tuple[str, ...] = ("none", "fsdp2")

# ── Supporting twins a recipe references ──────────────────────────────

#: Twin of model-plane.ts AIVO_MODEL_FAMILY.
AIVO_MODEL_FAMILY: tuple[str, ...] = (
    "aivo-educore",
    "aivo-embed",
    "aivo-rerank",
    "aivo-safety",
    "aivo-kt",
    "aivo-policy",
    "aivo-formative",
    "aivo-vision",
    "aivo-asr",
    "aivo-tts",
    "aivo-math",
    "aivo-code",
)

#: Twin of model-plane.ts DEPLOYMENT_STAGES (promotion order is fixed).
DEPLOYMENT_STAGES: tuple[str, ...] = ("offline", "shadow", "staging", "canary", "production")

#: Twin of model-program.ts CAMPAIGN_MANIFEST_ROLES.
CAMPAIGN_MANIFEST_ROLES: tuple[str, ...] = (
    "pretrain",
    "sft",
    "preference",
    "distillation",
    "evaluation",
)

#: Twin of educore-production.ts BASE_MODEL_APPROVAL_STATES.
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

#: Twin of educore-production.ts BASE_MODEL_TYPES.
BASE_MODEL_TYPES: tuple[str, ...] = ("dense_causal_lm", "moe_causal_lm")

EVALUATION_CADENCES: tuple[str, ...] = ("per_stage", "final_only")

#: Recipe ids permitted to run on a "candidate" base — the pre-approval
#: bake-off screen and its evaluation twin, and NOTHING else. Screening
#: informs approval and runs in isolation with no production promotion
#: (promotionCeiling "offline").
CANDIDATE_STATE_RECIPES: tuple[str, ...] = ("candidate_qlora_screen", "evaluation_only")

#: The repaired suite (edu-eval 2.0.0) built by the evals workstream.
#: Kept as a version STRING, never an import — the recipe pins identity,
#: the eval runner resolves it.
EVAL_SUITE_VERSION = "edu-eval/2.0.0"


def _checkpoint_policy(cadence_steps: int) -> dict[str, Any]:
    return {
        "cadenceSteps": cadence_steps,
        "retainLast": 3,
        "retainDaysPostCampaign": 30,
    }


# ── The versioned recipe documents ───────────────────────────────────
#
# One document per TRAINING_RECIPE_IDS member, keyed "<id>@1". Field set
# mirrors the TS ModelTrainingRecipe interface, camelCase.
#
# Promotion ceilings:
#   offline    — candidate_qlora_screen, evaluation_only (pre-approval)
#   staging    — distillation, continued_pretraining (need downstream
#                qualification before traffic)
#   production — tutor_sft, tool_use_sft, preference_dpo,
#                full_parameter_finalist, quantization

RECIPES: dict[str, dict[str, Any]] = {
    "candidate_qlora_screen@1": {
        "recipeId": "candidate_qlora_screen",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        # Model-type gate: candidates are screened pre-selection, so both
        # reviewed architectures may enter the bake-off.
        "allowedModelTypes": ["dense_causal_lm", "moe_causal_lm"],
        "requiredDatasetRoles": ["sft", "evaluation"],
        "requiredRights": ["sft", "evaluation"],
        # Pre-approval by design: the identical QLoRA screen is what
        # produces the evidence the approval decision consumes. Isolated:
        # promotionCeiling "offline" — no screened artifact carries traffic.
        "requiredBaseState": "candidate",
        "precision": "bf16",
        "optimizer": "adamw",
        "sequenceLength": 4096,
        "batchSize": 8,
        "gradientAccumulation": 4,
        "checkpointPolicy": _checkpoint_policy(200),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "final_only"},
        "outputArtifactKind": "base_plus_adapter",
        "promotionCeiling": "offline",
    },
    "continued_pretraining@1": {
        "recipeId": "continued_pretraining",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        "allowedModelTypes": ["dense_causal_lm"],
        "requiredDatasetRoles": ["pretrain", "evaluation"],
        "requiredRights": ["pretrain", "evaluation"],
        "requiredBaseState": "approved_base",
        "precision": "bf16",
        "optimizer": "adamw",
        "sequenceLength": 4096,
        "batchSize": 32,
        "gradientAccumulation": 8,
        "checkpointPolicy": _checkpoint_policy(500),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "per_stage"},
        "outputArtifactKind": "merged_full",
        "promotionCeiling": "staging",
    },
    "tutor_sft@1": {
        "recipeId": "tutor_sft",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        "allowedModelTypes": ["dense_causal_lm"],
        "requiredDatasetRoles": ["sft", "evaluation"],
        "requiredRights": ["sft", "evaluation"],
        "requiredBaseState": "approved_base",
        "precision": "bf16",
        "optimizer": "adamw",
        "sequenceLength": 4096,
        "batchSize": 16,
        "gradientAccumulation": 4,
        "checkpointPolicy": _checkpoint_policy(250),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "per_stage"},
        "outputArtifactKind": "base_plus_adapter",
        "promotionCeiling": "production",
    },
    "tool_use_sft@1": {
        "recipeId": "tool_use_sft",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        "allowedModelTypes": ["dense_causal_lm"],
        "requiredDatasetRoles": ["sft", "evaluation"],
        "requiredRights": ["sft", "evaluation"],
        "requiredBaseState": "approved_base",
        "precision": "bf16",
        "optimizer": "adamw",
        "sequenceLength": 8192,
        "batchSize": 8,
        "gradientAccumulation": 8,
        "checkpointPolicy": _checkpoint_policy(250),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "per_stage"},
        "outputArtifactKind": "base_plus_adapter",
        "promotionCeiling": "production",
    },
    "preference_dpo@1": {
        "recipeId": "preference_dpo",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        "allowedModelTypes": ["dense_causal_lm"],
        "requiredDatasetRoles": ["preference", "evaluation"],
        "requiredRights": ["preference", "evaluation"],
        "requiredBaseState": "approved_base",
        "precision": "bf16",
        "optimizer": "adamw",
        "sequenceLength": 4096,
        "batchSize": 8,
        "gradientAccumulation": 8,
        "checkpointPolicy": _checkpoint_policy(250),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "per_stage"},
        "outputArtifactKind": "base_plus_adapter",
        "promotionCeiling": "production",
    },
    "distillation@1": {
        "recipeId": "distillation",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        "allowedModelTypes": ["dense_causal_lm"],
        "requiredDatasetRoles": ["distillation", "evaluation"],
        "requiredRights": ["distillation", "evaluation"],
        "requiredBaseState": "approved_base",
        "precision": "bf16",
        "optimizer": "adamw",
        "sequenceLength": 4096,
        "batchSize": 16,
        "gradientAccumulation": 8,
        "checkpointPolicy": _checkpoint_policy(500),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "per_stage"},
        "outputArtifactKind": "merged_full",
        "promotionCeiling": "staging",
    },
    "full_parameter_finalist@1": {
        "recipeId": "full_parameter_finalist",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        "allowedModelTypes": ["dense_causal_lm"],
        "requiredDatasetRoles": ["sft", "evaluation"],
        "requiredRights": ["sft", "evaluation"],
        "requiredBaseState": "approved_base",
        "precision": "bf16",
        "optimizer": "adamw",
        "sequenceLength": 4096,
        "batchSize": 32,
        "gradientAccumulation": 8,
        "checkpointPolicy": _checkpoint_policy(500),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "per_stage"},
        "outputArtifactKind": "merged_full",
        "promotionCeiling": "production",
    },
    "quantization@1": {
        "recipeId": "quantization",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        "allowedModelTypes": ["dense_causal_lm"],
        "requiredDatasetRoles": ["evaluation"],
        "requiredRights": ["evaluation"],
        "requiredBaseState": "approved_base",
        # Quantization loads full-precision weights and measures the
        # quantized artifact against them — fp32 load, no training pass.
        "precision": "fp32",
        "optimizer": "none",
        "sequenceLength": 4096,
        "batchSize": 8,
        "gradientAccumulation": 1,
        "checkpointPolicy": _checkpoint_policy(1000),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "final_only"},
        "outputArtifactKind": "quantized",
        "promotionCeiling": "production",
    },
    "evaluation_only@1": {
        "recipeId": "evaluation_only",
        "recipeVersion": "1",
        "allowedFamilyMembers": ["aivo-educore"],
        # Model-type gate: evaluation may run on any reviewed candidate
        # architecture pre-selection.
        "allowedModelTypes": ["dense_causal_lm", "moe_causal_lm"],
        "requiredDatasetRoles": ["evaluation"],
        "requiredRights": ["evaluation"],
        # Pre-approval by design (see CANDIDATE_STATE_RECIPES): zero-shot
        # screening informs approval; isolated with ceiling "offline".
        "requiredBaseState": "candidate",
        "precision": "bf16",
        "optimizer": "none",
        "sequenceLength": 4096,
        "batchSize": 8,
        "gradientAccumulation": 1,
        "checkpointPolicy": _checkpoint_policy(1000),
        "evaluationPolicy": {"suiteVersion": EVAL_SUITE_VERSION, "cadence": "final_only"},
        "outputArtifactKind": "evaluation_report",
        "promotionCeiling": "offline",
    },
}


# ── Validation (issue-list house convention) ──────────────────────────


def validate_recipe(recipe: Mapping[str, Any]) -> list[str]:
    """Every problem at once; empty list = acceptable."""
    issues: list[str] = []
    recipe_id = recipe.get("recipeId")
    if recipe_id not in TRAINING_RECIPE_IDS:
        issues.append(f"unknown-recipe-id:{recipe_id!r}")
    if not str(recipe.get("recipeVersion") or "").strip():
        issues.append("recipe-version-required")

    members = recipe.get("allowedFamilyMembers")
    if not isinstance(members, list) or not members:
        issues.append("allowed-family-members-required")
    else:
        for member in members:
            if member not in AIVO_MODEL_FAMILY:
                issues.append(f"unknown-family-member:{member!r}")

    model_types = recipe.get("allowedModelTypes")
    if not isinstance(model_types, list) or not model_types:
        issues.append("allowed-model-types-required")
    else:
        for model_type in model_types:
            if model_type not in BASE_MODEL_TYPES:
                issues.append(f"unknown-model-type:{model_type!r}")

    roles = recipe.get("requiredDatasetRoles")
    if not isinstance(roles, list) or not roles:
        issues.append("required-dataset-roles-required")
    else:
        for role in roles:
            if role not in CAMPAIGN_MANIFEST_ROLES:
                issues.append(f"unknown-dataset-role:{role!r}")

    rights = recipe.get("requiredRights")
    if not isinstance(rights, list) or not rights:
        issues.append("required-rights-required")

    base_state = recipe.get("requiredBaseState")
    if base_state not in BASE_MODEL_APPROVAL_STATES:
        issues.append(f"unknown-base-state:{base_state!r}")
    elif base_state == "candidate":
        if recipe_id not in CANDIDATE_STATE_RECIPES:
            issues.append(
                f"candidate-base-state-not-allowed:{recipe_id!r} — only "
                "pre-approval screening recipes "
                f"{list(CANDIDATE_STATE_RECIPES)} may run on candidates"
            )
        if recipe.get("promotionCeiling") != "offline":
            issues.append(
                "candidate-base-state-requires-offline-ceiling — a run on an "
                "unapproved base must never be promotable"
            )
    elif base_state != "approved_base":
        issues.append(
            f"base-state-not-trainable:{base_state!r} — training starts only "
            "from approved_base (or candidate for screening recipes)"
        )

    if recipe.get("precision") not in PRECISION_MODES:
        issues.append(f"unknown-precision:{recipe.get('precision')!r}")
    if not str(recipe.get("optimizer") or "").strip():
        issues.append("optimizer-required")

    for numeric in ("sequenceLength", "batchSize", "gradientAccumulation"):
        value = recipe.get(numeric)
        if not isinstance(value, int) or value <= 0:
            issues.append(f"non-positive:{numeric}")

    checkpoint = recipe.get("checkpointPolicy")
    if not isinstance(checkpoint, Mapping):
        issues.append("checkpoint-policy-required")
    else:
        cadences = [
            key for key in ("cadenceSteps", "cadenceMinutes") if checkpoint.get(key) is not None
        ]
        if len(cadences) != 1:
            issues.append("checkpoint-policy-needs-exactly-one-cadence-dimension")
        for retain in ("retainLast", "retainDaysPostCampaign"):
            value = checkpoint.get(retain)
            if not isinstance(value, int) or value < 0:
                issues.append(f"checkpoint-policy-invalid:{retain}")

    evaluation = recipe.get("evaluationPolicy")
    if not isinstance(evaluation, Mapping):
        issues.append("evaluation-policy-required")
    else:
        if not str(evaluation.get("suiteVersion") or "").strip():
            issues.append("evaluation-suite-version-required")
        if evaluation.get("cadence") not in EVALUATION_CADENCES:
            issues.append(f"unknown-evaluation-cadence:{evaluation.get('cadence')!r}")

    if recipe.get("outputArtifactKind") not in ARTIFACT_KINDS:
        issues.append(f"unknown-artifact-kind:{recipe.get('outputArtifactKind')!r}")
    if recipe.get("promotionCeiling") not in DEPLOYMENT_STAGES:
        issues.append(f"unknown-promotion-ceiling:{recipe.get('promotionCeiling')!r}")
    return issues


class RecipeRejected(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("invalid training recipe: " + "; ".join(issues))
        self.issues = issues


def require_valid_recipe(recipe: Mapping[str, Any]) -> Mapping[str, Any]:
    """Fail-closed gate: a campaign must not start under a bad recipe."""
    issues = validate_recipe(recipe)
    if issues:
        raise RecipeRejected(issues)
    return recipe


def recipe_digest(recipe: Mapping[str, Any]) -> str:
    """Content address: ``"sha256:" + sha256(canonical sorted JSON)``."""
    canonical = json.dumps(recipe, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def validate_campaign_against_recipe(
    campaign_config: Mapping[str, Any], recipe: Mapping[str, Any]
) -> list[str]:
    """Issue-list check of a campaign config against its governing recipe.

    The campaign config states (camelCase): ``familyMember``,
    ``modelType``, ``baseState``, ``datasetRoles`` and ``precision``.
    Every mismatch is reported at once; empty list = the campaign may run
    under this recipe. The recipe itself is validated first — a campaign
    can never be justified by a recipe that is itself invalid.
    """
    issues = [f"recipe: {issue}" for issue in validate_recipe(recipe)]

    member = campaign_config.get("familyMember")
    allowed_members = recipe.get("allowedFamilyMembers") or []
    if member not in allowed_members:
        issues.append(
            f"family-member-not-allowed:{member!r} — recipe "
            f"{recipe.get('recipeId')!r} allows {allowed_members}"
        )

    model_type = campaign_config.get("modelType")
    allowed_types = recipe.get("allowedModelTypes") or []
    if model_type not in allowed_types:
        issues.append(
            f"model-type-not-allowed:{model_type!r} — recipe allows {allowed_types}"
        )

    base_state = campaign_config.get("baseState")
    if base_state != recipe.get("requiredBaseState"):
        issues.append(
            f"base-state-mismatch:{base_state!r} — recipe "
            f"{recipe.get('recipeId')!r} requires {recipe.get('requiredBaseState')!r}"
        )

    supplied_roles = campaign_config.get("datasetRoles")
    supplied = set(supplied_roles) if isinstance(supplied_roles, list) else set()
    for role in recipe.get("requiredDatasetRoles") or []:
        if role not in supplied:
            issues.append(f"missing-dataset-role:{role}")
    for role in sorted(supplied):
        if role not in CAMPAIGN_MANIFEST_ROLES:
            issues.append(f"unknown-dataset-role:{role!r}")

    precision = campaign_config.get("precision")
    if precision != recipe.get("precision"):
        issues.append(
            f"precision-mismatch:{precision!r} — recipe pins {recipe.get('precision')!r}"
        )
    return issues
