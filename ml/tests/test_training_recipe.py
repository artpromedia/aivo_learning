"""C06 — closed, versioned training recipes.

Every option reaches implementation: the recipe is closed (an unknown key
is refused), ``apply_recipe`` sets each option and reads it back from the
model, an option the runtime cannot honour refuses the run, an SFT config
option nothing implements refuses the run (``gradientCheckpointing`` is
now threaded through ``QLoRAConfig`` instead of being dropped), and the
committed FP8 recipe starts UNVERIFIED: a real run is refused until a
signed compatibility receipt for these exact weights on this hardware
profile exists — a receipt for another snapshot (the bf16 parity
reference) or a forged / blocked one never satisfies it.
"""

from __future__ import annotations

import json
import sys
import types
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "scripts"))

from aivo_ml.receipts import SigningKeyring  # noqa: E402
from aivo_ml.training.qlora import QLoRAConfig  # noqa: E402
from aivo_ml.training.recipe import (  # noqa: E402
    COMPATIBILITY_RECEIPT_KIND,
    RECIPE_KEYS,
    RECIPE_KIND,
    AppliedRecipe,
    RecipeFramework,
    TrainingRecipe,
    apply_recipe,
    build_compatibility_receipt,
    compatibility_issues,
    load_recipe,
    load_recipe_by_id,
    recipe_filename,
    recipes_dir,
    sft_config_option_issues,
)

KEYRING = SigningKeyring(keys={1: "recipe-test-key"}, active_version=1)
WEIGHTS_FP8 = "sha256:" + "f" * 64
WEIGHTS_BF16 = "sha256:" + "b" * 64
COMMITTED_RECIPES = {
    "qwen3_5_moe/fp8/a100-80gb": "qwen3_5_moe-fp8-a100-80gb.json",
    "qwen3_5/bf16/a100-80gb": "qwen3_5-bf16-a100-80gb.json",
}


def toy_recipe(**overrides) -> TrainingRecipe:
    """A CPU-fixture recipe (tests only; never in the registry)."""
    raw = {
        "kind": RECIPE_KIND,
        "recipeId": "qwen3_5/bf16/cpu-fixture",
        "version": "1.0.0",
        "architectureFamily": "qwen3_5",
        "baseWeightsPrecision": "bf16",
        "hardwareProfile": "cpu-fixture",
        "runtimePinsRef": "ml/requirements.txt",
        "quantization": "nf4",
        "computeDtype": "bfloat16",
        "gradientCheckpointing": False,
        "gradientCheckpointingUseReentrant": False,
        "prepareForKbit": False,
        "enableInputRequireGrads": False,
        "attentionBackend": "eager",
        "deviceMap": "cpu",
        "useCache": False,
        "freezeVisionTower": True,
        "freezeMultimodalProjector": True,
        "compatibility": {
            "status": "verified",
            "receiptRef": "tests-only/synthetic-cpu-fixture-receipt.json",
        },
    }
    raw.update(overrides)
    return TrainingRecipe.from_dict(raw)


def toy_compatibility_receipt(
    recipe: TrainingRecipe,
    weights_digest: str,
    keyring: SigningKeyring = KEYRING,
    **overrides,
) -> dict:
    """A SYNTHETIC receipt under a test keyring for a CPU-fixture recipe
    (host role ``cpu-fixture``, matching only a ``cpu-fixture`` profile)."""
    fields = {
        "weights_digest": weights_digest,
        "tokenizer_digest": "sha256:" + "e" * 64,
        "host_role": "cpu-fixture",
        "outcome": "compatible",
        "measurements": {
            "forwardBackwardOk": True,
            "checkpointReloadOk": True,
            "frozenBaseUnchanged": True,
            "peakVramBytes": None,
        },
        "environment": {"fixture": "cpu"},
        "gpu": None,
        "signer": "ml/scripts/probe_adaptation_compatibility.py",
        "keyring": keyring,
    }
    fields.update(overrides)
    return build_compatibility_receipt(recipe, **fields)


# ── the registry ──────────────────────────────────────────────────────


@pytest.mark.parametrize("recipe_id", sorted(COMMITTED_RECIPES))
def test_committed_recipes_are_closed_valid_and_unverified(recipe_id):
    path = recipes_dir() / COMMITTED_RECIPES[recipe_id]
    assert recipe_filename(recipe_id) == path.name
    raw = json.loads(path.read_text())
    assert {k for k in raw if not k.startswith("$")} == RECIPE_KEYS
    recipe, issues = load_recipe_by_id(recipe_id, "1.0.0")
    assert issues == [] and recipe is not None
    assert recipe.validate() == []
    assert recipe.compatibility_status == "unverified"
    assert recipe.compatibility_receipt_ref is None
    assert recipe.use_cache is False
    assert recipe.freeze_vision_tower and recipe.freeze_multimodal_projector
    assert recipe.gradient_checkpointing is True  # what the SFT config declares
    # the honest starting state: a real run is refused until probed
    refusals = compatibility_issues(
        recipe, None, expected_weights_digest=WEIGHTS_FP8, keyring=KEYRING
    )
    assert refusals == [
        f"recipe-compatibility-unverified:{recipe_id}@1.0.0: run "
        "ml/scripts/probe_adaptation_compatibility.py on the qualified GPU host"
    ]
    # the wrong version is not the pinned recipe
    _, issues = load_recipe_by_id(recipe_id, "9.9.9")
    assert "recipe-version-not-pinned:1.0.0!=9.9.9" in issues
    assert (ML_ROOT / "approvals" / "adaptation-compatibility" / "README.md").is_file()


def test_the_recipe_is_closed_and_its_invariants_are_enforced(tmp_path):
    with pytest.raises(ValueError, match="unknown-recipe-key:torchCompile"):
        toy_recipe(torchCompile=True)
    assert "recipe-use-cache-must-be-false" in " ".join(toy_recipe(useCache=True).validate())
    assert "recipe-vision-tower-must-be-frozen" in toy_recipe(freezeVisionTower=False).validate()
    assert (
        "recipe-multimodal-projector-must-be-frozen"
        in toy_recipe(freezeMultimodalProjector=False).validate()
    )
    assert (
        "recipe-prepare-for-kbit-without-quantization"
        in toy_recipe(quantization="none", prepareForKbit=True).validate()
    )
    assert (
        "recipe-attention-backend-unknown:xformers"
        in toy_recipe(attentionBackend="xformers").validate()
    )
    assert "recipe-id-hardware-mismatch" in toy_recipe(hardwareProfile="h100").validate()
    assert (
        "recipe-verified-without-receipt-ref"
        in toy_recipe(compatibility={"status": "verified", "receiptRef": None}).validate()
    )
    path = tmp_path / "r.json"
    path.write_text(json.dumps({**toy_recipe().to_dict(), "kind": "other"}))
    with pytest.raises(ValueError, match="kind"):
        load_recipe(path)
    recipe = toy_recipe()
    assert recipe.digest() != toy_recipe(version="1.0.1").digest()
    assert "compatibility" not in recipe.options() and "quantization" in recipe.options()


# ── SFT config ↔ recipe ───────────────────────────────────────────────


def test_every_sft_config_training_option_is_implemented_or_refused():
    for name in ("aivo-ali-pedagogy-tutor-v0.1.json", "aivo-ali-pedagogy-reasoner-v0.1.json"):
        raw = json.loads((ML_ROOT / "configs" / "sft" / name).read_text())
        assert sft_config_option_issues(raw["training"]) == []
    assert sft_config_option_issues({"learningRate": 1e-4, "fooBar": 1}) == [
        "config-option-ignored:fooBar"
    ]
    recipe = toy_recipe(gradientCheckpointing=False)
    disagree = sft_config_option_issues(
        {"precision": "bf16", "quantization": "nf4", "gradientCheckpointing": True}, recipe
    )
    assert disagree == ["recipe-config-disagree:gradientCheckpointing:True!=False"]
    assert sft_config_option_issues({"precision": "fp16"}, recipe) == [
        "recipe-config-disagree:precision:'fp16'!='bfloat16'"
    ]
    assert sft_config_option_issues({"quantization": "none"}, recipe) == [
        "recipe-config-disagree:quantization:'none'!='nf4'"
    ]


def test_gradient_checkpointing_is_threaded_through_the_cli_config(tmp_path):
    import argparse

    import train_qlora

    args = argparse.Namespace(
        config=str(ML_ROOT / "configs" / "sft" / "aivo-ali-pedagogy-tutor-v0.1.json"),
        snapshot=None,
        snapshot_doc=None,
        dataset_receipt=None,
        architecture_family=None,
        dataset_manifest_digest=None,
        output_dir=None,
    )
    config, raw = train_qlora.build_config(args)
    assert raw["training"]["gradientCheckpointing"] is True
    assert config.gradient_checkpointing is True
    assert config.to_dict()["gradientCheckpointing"] is True
    assert config.training_options() == {
        "precision": "bf16",
        "quantization": "nf4",
        "gradientCheckpointing": True,
    }
    off = QLoRAConfig(**{**config.__dict__, "gradient_checkpointing": False})
    assert off.digest() != config.digest()  # a real training dimension
    assert train_qlora.config_option_issues(raw) == []
    raw["training"]["dropoutSchedule"] = "cosine"
    assert train_qlora.config_option_issues(raw) == ["config-option-ignored:dropoutSchedule"]


# ── application ───────────────────────────────────────────────────────


class _Param:
    def __init__(self, name: str, device: str = "cpu") -> None:
        self.name = name
        self.requires_grad = True
        self.device = types.SimpleNamespace(type=device)

    def requires_grad_(self, flag: bool) -> None:
        self.requires_grad = flag


class FakeModel:
    """The surface apply_recipe reads back: config, 4-bit flag, dtype,
    gradient checkpointing, input grads, parameters."""

    def __init__(self, *, device: str = "cpu", four_bit: bool = True, attn: str = "eager"):
        self.config = types.SimpleNamespace(use_cache=True, _attn_implementation=attn)
        self.is_loaded_in_4bit = four_bit
        self.dtype = "torch.bfloat16"
        self.is_gradient_checkpointing = False
        self.input_grads = False
        self.kwargs = None
        self._params = [
            _Param("model.language_model.layers.0.q_proj.weight", device),
            _Param("model.visual.blocks.0.attn.weight", device),
            _Param("model.multi_modal_projector.linear.weight", device),
        ]

    def gradient_checkpointing_enable(self, gradient_checkpointing_kwargs=None):
        self.kwargs = gradient_checkpointing_kwargs
        self.is_gradient_checkpointing = True

    def gradient_checkpointing_disable(self):
        self.is_gradient_checkpointing = False

    def enable_input_require_grads(self):
        self.input_grads = True

    def named_parameters(self):
        return [(p.name, p) for p in self._params]

    def parameters(self):
        return list(self._params)


def _framework(prepare=None):
    peft = types.SimpleNamespace()
    if prepare is not None:
        peft.prepare_model_for_kbit_training = prepare
    return RecipeFramework(torch=None, peft=peft, transformers=None)


def test_apply_recipe_sets_every_option_and_reads_it_back():
    calls = []

    def prepare(model, use_gradient_checkpointing, gradient_checkpointing_kwargs):
        calls.append((use_gradient_checkpointing, gradient_checkpointing_kwargs))
        return model

    recipe = toy_recipe(
        gradientCheckpointing=True,
        gradientCheckpointingUseReentrant=False,
        prepareForKbit=True,
        enableInputRequireGrads=True,
    )
    model = FakeModel()
    applied = apply_recipe(model, recipe, _framework(prepare))
    assert applied.ok, applied.issues
    assert applied.applied == {
        "quantization": "nf4",
        "computeDtype": "torch.bfloat16",
        "useCache": False,
        "attentionBackend": "eager",
        "deviceMap": "cpu",
        "prepareForKbit": True,
        "gradientCheckpointingUseReentrant": False,
        "gradientCheckpointing": True,
        "enableInputRequireGrads": True,
        "freezeVisionTower": {"frozen": True, "parameters": 1},
        "freezeMultimodalProjector": {"frozen": True, "parameters": 1},
    }
    assert model.config.use_cache is False and model.is_gradient_checkpointing is True
    assert model.kwargs == {"use_reentrant": False} and model.input_grads is True
    assert calls == [(True, {"use_reentrant": False})]
    frozen = {p.name: p.requires_grad for p in model.parameters()}
    assert frozen["model.visual.blocks.0.attn.weight"] is False
    assert frozen["model.multi_modal_projector.linear.weight"] is False
    assert frozen["model.language_model.layers.0.q_proj.weight"] is True
    assert AppliedRecipe.to_dict(applied)["ok"] is True


def test_apply_recipe_refuses_every_option_the_runtime_cannot_honour():
    # the runtime dropped the reentrancy kwarg
    class NoKwargs(FakeModel):
        def gradient_checkpointing_enable(self, **kwargs):
            if kwargs:
                raise TypeError("unexpected keyword")

    issues = apply_recipe(NoKwargs(), toy_recipe(gradientCheckpointing=True), _framework()).issues
    assert any(
        i.startswith("recipe-option-unsupported:gradientCheckpointing.useReentrant") for i in issues
    )
    # no gradient checkpointing at all
    model = types.SimpleNamespace(
        config=types.SimpleNamespace(use_cache=True, _attn_implementation="eager"),
        is_loaded_in_4bit=True,
        dtype="torch.bfloat16",
        named_parameters=lambda: [],
        parameters=lambda: [_Param("x")],
    )
    issues = apply_recipe(model, toy_recipe(gradientCheckpointing=True), _framework()).issues
    assert (
        "recipe-option-unsupported:gradientCheckpointing: the model has no gradient_checkpointing_enable"
        in issues
    )
    # k-bit preparation without peft
    issues = apply_recipe(FakeModel(), toy_recipe(prepareForKbit=True), _framework()).issues
    assert "recipe-option-unsupported:prepareForKbit: peft unavailable" in issues
    # input gradients without the hook
    issues = apply_recipe(model, toy_recipe(enableInputRequireGrads=True), _framework()).issues
    assert any(i.startswith("recipe-option-unsupported:enableInputRequireGrads") for i in issues)
    # the model is not 4-bit although the recipe says nf4; wrong device; wrong attention
    issues = apply_recipe(FakeModel(four_bit=False), toy_recipe(), _framework()).issues
    assert any(i.startswith("recipe-option-unsupported:quantization:nf4") for i in issues)
    issues = apply_recipe(
        FakeModel(device="cuda"), toy_recipe(deviceMap="cpu"), _framework()
    ).issues
    assert any(i.startswith("recipe-option-unsupported:deviceMap:cpu") for i in issues)
    issues = apply_recipe(
        FakeModel(attn="sdpa"), toy_recipe(attentionBackend="eager"), _framework()
    ).issues
    assert any(i.startswith("recipe-option-unsupported:attentionBackend:eager") for i in issues)
    # no config → the KV cache cannot be switched off
    headless = types.SimpleNamespace(
        is_loaded_in_4bit=True,
        dtype="torch.bfloat16",
        parameters=lambda: [_Param("x")],
        named_parameters=lambda: [],
    )
    issues = apply_recipe(headless, toy_recipe(), _framework()).issues
    assert any(i.startswith("recipe-option-unsupported:useCache") for i in issues)
    assert any(i.startswith("recipe-option-unsupported:attentionBackend") for i in issues)


# ── compatibility receipts ────────────────────────────────────────────


def test_a_signed_receipt_for_these_weights_on_this_profile_verifies():
    recipe = toy_recipe()
    receipt = toy_compatibility_receipt(recipe, WEIGHTS_BF16)
    assert receipt["kind"] == COMPATIBILITY_RECEIPT_KIND and receipt["signature"] is not None
    assert (
        compatibility_issues(recipe, receipt, expected_weights_digest=WEIGHTS_BF16, keyring=KEYRING)
        == []
    )
    assert compatibility_issues(
        recipe, receipt, expected_weights_digest=WEIGHTS_BF16, keyring=None
    ) == ["compatibility-receipt-signature-unverifiable:no-keyring"]


def test_another_snapshots_receipt_never_transfers_to_the_fp8_recipe():
    """The bf16 parity snapshot is a different weights digest: its receipt
    does not satisfy the FP8 recipe, and vice versa."""
    fp8, _ = load_recipe_by_id("qwen3_5_moe/fp8/a100-80gb", "1.0.0")
    assert fp8 is not None
    verified_fp8 = TrainingRecipe.from_dict(
        {**fp8.to_dict(), "compatibility": {"status": "verified", "receiptRef": "x.json"}}
    )
    parity_receipt = toy_compatibility_receipt(
        verified_fp8, WEIGHTS_BF16, host_role="gpu", gpu={"name": "NVIDIA A100-SXM4-80GB"}
    )
    issues = compatibility_issues(
        verified_fp8, parity_receipt, expected_weights_digest=WEIGHTS_FP8, keyring=KEYRING
    )
    assert any(
        i.startswith(f"compatibility-receipt-weights-digest-mismatch:{WEIGHTS_BF16}!={WEIGHTS_FP8}")
        for i in issues
    )
    own = toy_compatibility_receipt(
        verified_fp8, WEIGHTS_FP8, host_role="gpu", gpu={"name": "NVIDIA A100-SXM4-80GB"}
    )
    assert (
        compatibility_issues(
            verified_fp8, own, expected_weights_digest=WEIGHTS_FP8, keyring=KEYRING
        )
        == []
    )


def test_forged_blocked_incompatible_and_wrong_hardware_receipts_are_refused():
    recipe = toy_recipe()
    good = toy_compatibility_receipt(recipe, WEIGHTS_BF16)
    forged = json.loads(json.dumps(good))
    forged["measurements"]["peakVramBytes"] = 1
    issues = compatibility_issues(
        recipe, forged, expected_weights_digest=WEIGHTS_BF16, keyring=KEYRING
    )
    assert "compatibility-receipt-signature:payload-digest-mismatch" in issues
    other_key = SigningKeyring(keys={1: "another-key"}, active_version=1)
    issues = compatibility_issues(
        recipe, good, expected_weights_digest=WEIGHTS_BF16, keyring=other_key
    )
    assert "compatibility-receipt-signature:signature-mismatch" in issues
    blocked = {
        "kind": "aivo.adaptation-compatibility-probe-blocked/1",
        "outcome": "blocked_real_env",
        "signature": None,
    }
    issues = compatibility_issues(
        recipe, blocked, expected_weights_digest=WEIGHTS_BF16, keyring=KEYRING
    )
    assert "compatibility-receipt-kind:'aivo.adaptation-compatibility-probe-blocked/1'" in issues
    assert "compatibility-receipt-outcome:'blocked_real_env'" in issues
    assert "compatibility-receipt-unsigned" in issues
    incompatible = toy_compatibility_receipt(recipe, WEIGHTS_BF16, outcome="incompatible")
    issues = compatibility_issues(
        recipe, incompatible, expected_weights_digest=WEIGHTS_BF16, keyring=KEYRING
    )
    assert "compatibility-receipt-outcome:'incompatible'" in issues
    gpu_role = toy_compatibility_receipt(recipe, WEIGHTS_BF16, host_role="gpu")
    issues = compatibility_issues(
        recipe, gpu_role, expected_weights_digest=WEIGHTS_BF16, keyring=KEYRING
    )
    assert "compatibility-receipt-host-role:'gpu'" in issues
    other_profile = toy_recipe(recipeId="qwen3_5/bf16/h100-80gb", hardwareProfile="h100-80gb")
    issues = compatibility_issues(
        other_profile, good, expected_weights_digest=WEIGHTS_BF16, keyring=KEYRING
    )
    assert "compatibility-receipt-recipe-mismatch" in issues
    assert "compatibility-receipt-hardware-mismatch:cpu-fixture!=h100-80gb" in issues
    marked = toy_recipe(compatibility={"status": "incompatible", "receiptRef": None})
    assert compatibility_issues(
        marked, good, expected_weights_digest=WEIGHTS_BF16, keyring=KEYRING
    ) == ["recipe-compatibility-incompatible:qwen3_5/bf16/cpu-fixture"]
    with pytest.raises(ValueError, match="unknown compatibility outcome"):
        toy_compatibility_receipt(recipe, WEIGHTS_BF16, outcome="maybe")
