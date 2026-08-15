"""Phase 5 — versioned training recipes (twin of educore-production.ts).

Stdlib-only: recipes are policy and must be provable without torch.
"""
import json

from aivo_ml.recipes import (
    ARTIFACT_KINDS,
    CAMPAIGN_MANIFEST_ROLES,
    CANDIDATE_STATE_RECIPES,
    DEPLOYMENT_STAGES,
    GPU_PROFILE_IDS,
    PRECISION_MODES,
    RECIPES,
    SHARDING_MODES,
    TRAINING_RECIPE_IDS,
    RecipeRejected,
    recipe_digest,
    require_valid_recipe,
    validate_campaign_against_recipe,
    validate_recipe,
)

# ── Twin literals restated exactly ───────────────────────────────────


def test_training_recipe_ids_twin():
    assert TRAINING_RECIPE_IDS == (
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
    assert len(TRAINING_RECIPE_IDS) == 9


def test_supporting_literal_twins():
    assert PRECISION_MODES == ("bf16", "fp16_grad_scaled", "fp32", "fp8_experimental")
    assert ARTIFACT_KINDS == (
        "base_plus_adapter",
        "merged_full",
        "quantized",
        "evaluation_report",
    )
    assert GPU_PROFILE_IDS == (
        "cpu-proof",
        "single-h100-qlora",
        "single-h200-qlora",
        "single-gpu-eval",
        "four-h100-sxm-80gb",
        "four-h200-141gb",
        "custom-reviewed",
    )
    assert SHARDING_MODES == ("none", "fsdp2")
    assert DEPLOYMENT_STAGES == ("offline", "shadow", "staging", "canary", "production")


# ── The shipped recipe documents ─────────────────────────────────────


def test_one_versioned_recipe_per_id():
    assert set(RECIPES) == {f"{rid}@1" for rid in TRAINING_RECIPE_IDS}
    for key, recipe in RECIPES.items():
        assert key == f"{recipe['recipeId']}@{recipe['recipeVersion']}"


def test_all_shipped_recipes_validate_clean():
    for key, recipe in RECIPES.items():
        assert validate_recipe(recipe) == [], key
        assert require_valid_recipe(recipe) is recipe


def test_promotion_ceilings():
    expected = {
        "candidate_qlora_screen": "offline",
        "evaluation_only": "offline",
        "distillation": "staging",
        "continued_pretraining": "staging",
        "tutor_sft": "production",
        "tool_use_sft": "production",
        "preference_dpo": "production",
        "full_parameter_finalist": "production",
        "quantization": "production",
    }
    observed = {r["recipeId"]: r["promotionCeiling"] for r in RECIPES.values()}
    assert observed == expected


def test_candidate_base_state_only_for_screening_recipes():
    assert CANDIDATE_STATE_RECIPES == ("candidate_qlora_screen", "evaluation_only")
    for recipe in RECIPES.values():
        if recipe["recipeId"] in CANDIDATE_STATE_RECIPES:
            assert recipe["requiredBaseState"] == "candidate"
            # Isolation: pre-approval screening can never carry traffic.
            assert recipe["promotionCeiling"] == "offline"
        else:
            assert recipe["requiredBaseState"] == "approved_base"


def test_quantization_loads_fp32_others_bf16():
    for recipe in RECIPES.values():
        expected = "fp32" if recipe["recipeId"] == "quantization" else "bf16"
        assert recipe["precision"] == expected, recipe["recipeId"]


def test_evaluation_policy_pins_repaired_suite():
    for recipe in RECIPES.values():
        assert recipe["evaluationPolicy"]["suiteVersion"] == "edu-eval/2.0.0"


def test_required_roles_are_contract_vocabulary():
    for recipe in RECIPES.values():
        for role in recipe["requiredDatasetRoles"]:
            assert role in CAMPAIGN_MANIFEST_ROLES


# ── Digests ──────────────────────────────────────────────────────────


def test_recipe_digest_stable_and_content_addressed():
    recipe = RECIPES["tutor_sft@1"]
    digest = recipe_digest(recipe)
    assert digest.startswith("sha256:") and len(digest) == len("sha256:") + 64
    assert digest == recipe_digest(json.loads(json.dumps(recipe)))  # stable across copies
    tweaked = dict(recipe, batchSize=recipe["batchSize"] + 1)
    assert recipe_digest(tweaked) != digest  # any field change changes identity


def test_all_recipe_digests_distinct():
    digests = {recipe_digest(recipe) for recipe in RECIPES.values()}
    assert len(digests) == len(RECIPES)


# ── validate_recipe refusals ─────────────────────────────────────────


def test_validate_recipe_refuses_bad_documents():
    bad = dict(
        RECIPES["tutor_sft@1"],
        recipeId="mystery",
        precision="int4",
        promotionCeiling="everywhere",
        requiredDatasetRoles=["podcast"],
    )
    issues = validate_recipe(bad)
    assert any(i.startswith("unknown-recipe-id") for i in issues)
    assert any(i.startswith("unknown-precision") for i in issues)
    assert any(i.startswith("unknown-promotion-ceiling") for i in issues)
    assert any(i.startswith("unknown-dataset-role") for i in issues)


def test_validate_recipe_refuses_candidate_state_outside_screening():
    sneaky = dict(RECIPES["tutor_sft@1"], requiredBaseState="candidate")
    issues = validate_recipe(sneaky)
    assert any(i.startswith("candidate-base-state-not-allowed") for i in issues)
    assert any("offline-ceiling" in i for i in issues)


def test_validate_recipe_requires_exactly_one_checkpoint_cadence():
    recipe = RECIPES["tutor_sft@1"]
    both = dict(
        recipe,
        checkpointPolicy=dict(recipe["checkpointPolicy"], cadenceMinutes=30),
    )
    assert "checkpoint-policy-needs-exactly-one-cadence-dimension" in validate_recipe(both)
    neither = dict(
        recipe,
        checkpointPolicy={"retainLast": 3, "retainDaysPostCampaign": 30},
    )
    assert "checkpoint-policy-needs-exactly-one-cadence-dimension" in validate_recipe(neither)


def test_require_valid_recipe_fails_closed():
    try:
        require_valid_recipe({"recipeId": "tutor_sft"})
    except RecipeRejected as exc:
        assert exc.issues
    else:
        raise AssertionError("invalid recipe was accepted")


# ── Campaign-vs-recipe gate ──────────────────────────────────────────


def _campaign_for(recipe):
    return {
        "familyMember": "aivo-educore",
        "modelType": "dense_causal_lm",
        "baseState": recipe["requiredBaseState"],
        "datasetRoles": list(recipe["requiredDatasetRoles"]),
        "precision": recipe["precision"],
    }


def test_conforming_campaign_passes_every_recipe():
    for key, recipe in RECIPES.items():
        assert validate_campaign_against_recipe(_campaign_for(recipe), recipe) == [], key


def test_campaign_wrong_family_member_refused():
    recipe = RECIPES["tutor_sft@1"]
    campaign = dict(_campaign_for(recipe), familyMember="aivo-embed")
    issues = validate_campaign_against_recipe(campaign, recipe)
    assert any(i.startswith("family-member-not-allowed") for i in issues)


def test_campaign_candidate_base_refused_for_tutor_sft():
    recipe = RECIPES["tutor_sft@1"]
    campaign = dict(_campaign_for(recipe), baseState="candidate")
    issues = validate_campaign_against_recipe(campaign, recipe)
    assert any(i.startswith("base-state-mismatch") for i in issues)


def test_campaign_missing_dataset_role_refused():
    recipe = RECIPES["preference_dpo@1"]
    campaign = dict(_campaign_for(recipe), datasetRoles=["evaluation"])
    issues = validate_campaign_against_recipe(campaign, recipe)
    assert "missing-dataset-role:preference" in issues


def test_campaign_precision_and_model_type_gated():
    recipe = RECIPES["tutor_sft@1"]
    campaign = dict(
        _campaign_for(recipe), precision="fp16_grad_scaled", modelType="moe_causal_lm"
    )
    issues = validate_campaign_against_recipe(campaign, recipe)
    assert any(i.startswith("precision-mismatch") for i in issues)
    assert any(i.startswith("model-type-not-allowed") for i in issues)


def test_moe_candidate_allowed_only_in_screening():
    screen = RECIPES["candidate_qlora_screen@1"]
    campaign = dict(_campaign_for(screen), modelType="moe_causal_lm")
    assert validate_campaign_against_recipe(campaign, screen) == []


def test_invalid_recipe_cannot_justify_any_campaign():
    recipe = dict(RECIPES["tutor_sft@1"], precision="int4")
    campaign = dict(_campaign_for(RECIPES["tutor_sft@1"]), precision="int4")
    issues = validate_campaign_against_recipe(campaign, recipe)
    assert any(i.startswith("recipe: ") for i in issues)
