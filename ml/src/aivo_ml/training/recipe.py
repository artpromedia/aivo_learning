"""Closed, versioned training RECIPES (C06).

The SFT config JSON declared ``gradientCheckpointing: true`` and the CLI
dataclass wiring dropped it; the loader always built NF4/bf16 settings while
the tutor base is an FP8 checkpoint whose adaptation under that combination
was never measured. A :class:`TrainingRecipe` is the ONE place every
effective GPU option lives — quantization + compute dtype, gradient
checkpointing (+ reentrancy), k-bit preparation, input gradients, attention
backend, device placement, KV cache, frozen vision tower / projector — for
one architecture family, base precision and hardware profile. It is CLOSED
(an unknown key is refused, never dropped) and applied exactly:

  * :func:`apply_recipe` sets each option on the loaded model through the
    injected framework handles and READS BACK what was actually set
    (``model.config.use_cache``, ``model.is_gradient_checkpointing``, the
    4-bit flag, the attention implementation, the parameter device); an
    option the runtime cannot honour refuses the run with
    ``recipe-option-unsupported:<option>``;
  * :func:`sft_config_option_issues` refuses an SFT config key the
    loader/recipe does not implement (``config-option-ignored:<key>``) and
    a config value that disagrees with the recipe
    (``recipe-config-disagree:<key>``);
  * :func:`compatibility_issues` gates a REAL run on the recipe's
    ``compatibility``: ``verified`` requires a signed
    ``aivo.adaptation-compatibility-receipt/1`` for the SAME recipe id +
    version, the SAME weights digest and the SAME hardware profile —
    produced ONLY by ``ml/scripts/probe_adaptation_compatibility.py`` on a
    real GPU. ``unverified`` (the committed FP8 recipe's honest starting
    state) and ``incompatible`` refuse. A bf16 parity snapshot is another
    weights digest: its receipt never satisfies the FP8 recipe.

The registry is ``ml/configs/recipes/<family>-<precision>-<hardware>.json``.
Stdlib only; torch / peft are injected, never imported here.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.receipts import SigningKeyring

RECIPE_KIND = "aivo.training-recipe/1"
COMPATIBILITY_RECEIPT_KIND = "aivo.adaptation-compatibility-receipt/1"
COMPATIBILITY_STATUSES: tuple[str, ...] = ("verified", "unverified", "incompatible")
COMPATIBILITY_OUTCOMES: tuple[str, ...] = ("compatible", "incompatible", "blocked_real_env")
QUANTIZATIONS: tuple[str, ...] = ("nf4", "none")
COMPUTE_DTYPES: tuple[str, ...] = ("bfloat16", "float16", "float32")
BASE_PRECISIONS: tuple[str, ...] = ("bf16", "fp8")
ATTENTION_BACKENDS: tuple[str, ...] = ("sdpa", "eager", "flash_attention_2")
#: SFT config ``precision`` → recipe ``computeDtype``.
PRECISION_TO_DTYPE: dict[str, str] = {"bf16": "bfloat16", "fp16": "float16", "fp32": "float32"}
#: The SFT config ``training`` keys the loader/recipe implement. Anything
#: else in that block is refused as ignored.
SFT_TRAINING_KEYS_IMPLEMENTED: frozenset[str] = frozenset(
    {
        "learningRate",
        "maxSteps",
        "batchSize",
        "gradientAccumulation",
        "sequenceLength",
        "precision",
        "quantization",
        "gradientCheckpointing",
    }
)
RECIPE_KEYS: frozenset[str] = frozenset(
    {
        "kind",
        "recipeId",
        "version",
        "architectureFamily",
        "baseWeightsPrecision",
        "hardwareProfile",
        "runtimePinsRef",
        "quantization",
        "computeDtype",
        "gradientCheckpointing",
        "gradientCheckpointingUseReentrant",
        "prepareForKbit",
        "enableInputRequireGrads",
        "attentionBackend",
        "deviceMap",
        "useCache",
        "freezeVisionTower",
        "freezeMultimodalProjector",
        "compatibility",
    }
)
_RECIPE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_.-]{1,95}/(bf16|fp8)/[a-z0-9][a-z0-9-]{1,63}$")
_VERSION_RE = re.compile(r"^\d+\.\d+\.\d+$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
#: Parameter-path segments of the vision tower and the multimodal projector
#: (mirrors qlora.VISION_SUBTREE_MARKERS, split by what each freeze flag covers).
VISION_TOWER_MARKERS: tuple[str, ...] = (
    "visual",
    "vision_tower",
    "vision_model",
    "vision_encoder",
    "image_encoder",
)
PROJECTOR_MARKERS: tuple[str, ...] = ("multi_modal_projector", "mm_projector", "image_newline")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()


def recipes_dir() -> Path:
    return Path(__file__).resolve().parents[3] / "configs" / "recipes"


@dataclass(frozen=True)
class TrainingRecipe:
    """Every effective option of one adaptation, for one exact base
    precision on one hardware profile. Content-addressed."""

    recipe_id: str
    version: str
    architecture_family: str
    base_weights_precision: str
    hardware_profile: str
    runtime_pins_ref: str
    quantization: str
    compute_dtype: str
    gradient_checkpointing: bool
    gradient_checkpointing_use_reentrant: bool
    prepare_for_kbit: bool
    enable_input_require_grads: bool
    attention_backend: str
    device_map: str
    use_cache: bool
    freeze_vision_tower: bool
    freeze_multimodal_projector: bool
    compatibility_status: str
    compatibility_receipt_ref: str | None

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": RECIPE_KIND,
            "recipeId": self.recipe_id,
            "version": self.version,
            "architectureFamily": self.architecture_family,
            "baseWeightsPrecision": self.base_weights_precision,
            "hardwareProfile": self.hardware_profile,
            "runtimePinsRef": self.runtime_pins_ref,
            "quantization": self.quantization,
            "computeDtype": self.compute_dtype,
            "gradientCheckpointing": self.gradient_checkpointing,
            "gradientCheckpointingUseReentrant": self.gradient_checkpointing_use_reentrant,
            "prepareForKbit": self.prepare_for_kbit,
            "enableInputRequireGrads": self.enable_input_require_grads,
            "attentionBackend": self.attention_backend,
            "deviceMap": self.device_map,
            "useCache": self.use_cache,
            "freezeVisionTower": self.freeze_vision_tower,
            "freezeMultimodalProjector": self.freeze_multimodal_projector,
            "compatibility": {
                "status": self.compatibility_status,
                "receiptRef": self.compatibility_receipt_ref,
            },
        }

    def options(self) -> dict[str, Any]:
        """The GPU options alone (what a receipt records as the recipe's
        effective settings), without identity or compatibility."""
        doc = self.to_dict()
        for key in ("kind", "recipeId", "version", "compatibility", "runtimePinsRef"):
            doc.pop(key)
        return doc

    def digest(self) -> str:
        return digest_of(self.to_dict())

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> TrainingRecipe:
        unknown = sorted(str(k) for k in raw if not str(k).startswith("$") and k not in RECIPE_KEYS)
        if unknown:
            raise ValueError(
                "recipe refused: " + "; ".join(f"unknown-recipe-key:{k}" for k in unknown)
            )
        raw_compat = raw.get("compatibility")
        compat: Mapping[str, Any] = raw_compat if isinstance(raw_compat, Mapping) else {}
        ref = compat.get("receiptRef")
        return cls(
            recipe_id=str(raw.get("recipeId", "")),
            version=str(raw.get("version", "")),
            architecture_family=str(raw.get("architectureFamily", "")),
            base_weights_precision=str(raw.get("baseWeightsPrecision", "")),
            hardware_profile=str(raw.get("hardwareProfile", "")),
            runtime_pins_ref=str(raw.get("runtimePinsRef", "")),
            quantization=str(raw.get("quantization", "")),
            compute_dtype=str(raw.get("computeDtype", "")),
            gradient_checkpointing=bool(raw.get("gradientCheckpointing", False)),
            gradient_checkpointing_use_reentrant=bool(
                raw.get("gradientCheckpointingUseReentrant", False)
            ),
            prepare_for_kbit=bool(raw.get("prepareForKbit", False)),
            enable_input_require_grads=bool(raw.get("enableInputRequireGrads", False)),
            attention_backend=str(raw.get("attentionBackend", "")),
            device_map=str(raw.get("deviceMap", "")),
            use_cache=bool(raw.get("useCache", True)),
            freeze_vision_tower=bool(raw.get("freezeVisionTower", False)),
            freeze_multimodal_projector=bool(raw.get("freezeMultimodalProjector", False)),
            compatibility_status=str(compat.get("status", "")),
            compatibility_receipt_ref=str(ref) if ref else None,
        )

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not _RECIPE_ID_RE.match(self.recipe_id):
            issues.append(f"recipe-id-invalid:{self.recipe_id}")
        if not _VERSION_RE.match(self.version):
            issues.append(f"recipe-version-invalid:{self.version}")
        family, _, rest = self.recipe_id.partition("/")
        precision, _, hardware = rest.partition("/")
        if family and family != self.architecture_family:
            issues.append("recipe-id-family-mismatch")
        if precision and precision != self.base_weights_precision:
            issues.append("recipe-id-precision-mismatch")
        if hardware and hardware != self.hardware_profile:
            issues.append("recipe-id-hardware-mismatch")
        if self.base_weights_precision not in BASE_PRECISIONS:
            issues.append(f"recipe-base-precision-unknown:{self.base_weights_precision}")
        if self.quantization not in QUANTIZATIONS:
            issues.append(f"recipe-quantization-unknown:{self.quantization}")
        if self.compute_dtype not in COMPUTE_DTYPES:
            issues.append(f"recipe-compute-dtype-unknown:{self.compute_dtype}")
        if self.attention_backend not in ATTENTION_BACKENDS:
            issues.append(f"recipe-attention-backend-unknown:{self.attention_backend}")
        if not self.device_map.strip():
            issues.append("recipe-device-map-missing")
        if not self.runtime_pins_ref.strip():
            issues.append("recipe-runtime-pins-ref-missing")
        if self.use_cache:
            issues.append("recipe-use-cache-must-be-false: training never uses the KV cache")
        if not self.freeze_vision_tower:
            issues.append("recipe-vision-tower-must-be-frozen")
        if not self.freeze_multimodal_projector:
            issues.append("recipe-multimodal-projector-must-be-frozen")
        if self.prepare_for_kbit and self.quantization == "none":
            issues.append("recipe-prepare-for-kbit-without-quantization")
        if self.compatibility_status not in COMPATIBILITY_STATUSES:
            issues.append(f"recipe-compatibility-status-unknown:{self.compatibility_status}")
        if self.compatibility_status == "verified" and not self.compatibility_receipt_ref:
            issues.append("recipe-verified-without-receipt-ref")
        if self.compatibility_status != "verified" and self.compatibility_receipt_ref:
            issues.append("recipe-receipt-ref-without-verified-status")
        return issues

    def loader_kwargs(self, torch: Any) -> dict[str, Any]:
        """The ``from_pretrained`` keyword arguments this recipe implies.
        ``torch`` is injected (dtype constants); ``BitsAndBytesConfig`` is
        built by the caller from :meth:`quantization_kwargs`."""
        kwargs: dict[str, Any] = {
            "dtype": getattr(torch, self.compute_dtype),
            "attn_implementation": self.attention_backend,
            "device_map": self.device_map,
        }
        return kwargs

    def quantization_kwargs(self, torch: Any) -> dict[str, Any] | None:
        if self.quantization == "none":
            return None
        return {
            "load_in_4bit": True,
            "bnb_4bit_quant_type": self.quantization,
            "bnb_4bit_compute_dtype": getattr(torch, self.compute_dtype),
        }


def load_recipe(path: str | Path) -> TrainingRecipe:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("recipe refused: not-an-object")
    if raw.get("kind") != RECIPE_KIND:
        raise ValueError(f"recipe refused: kind:{raw.get('kind')!r}")
    return TrainingRecipe.from_dict(raw)


def recipe_filename(recipe_id: str) -> str:
    family, _, rest = recipe_id.partition("/")
    precision, _, hardware = rest.partition("/")
    return f"{family}-{precision}-{hardware}.json"


def load_recipe_by_id(
    recipe_id: str, version: str, registry_dir: str | Path | None = None
) -> tuple[TrainingRecipe | None, list[str]]:
    """The registry entry for ``recipe_id`` at exactly ``version``."""
    base = Path(registry_dir) if registry_dir is not None else recipes_dir()
    if not _RECIPE_ID_RE.match(recipe_id or ""):
        return None, [f"recipe-id-invalid:{recipe_id}"]
    path = base / recipe_filename(recipe_id)
    if not path.is_file():
        return None, [f"recipe-not-in-registry:{recipe_id}"]
    try:
        recipe = load_recipe(path)
    except (ValueError, OSError) as exc:
        return None, [f"recipe-unreadable:{recipe_id}:{str(exc)[:120]}"]
    issues = recipe.validate()
    if recipe.recipe_id != recipe_id:
        issues.append(f"recipe-id-differs-from-file:{recipe.recipe_id}!={recipe_id}")
    if recipe.version != version:
        issues.append(f"recipe-version-not-pinned:{recipe.version}!={version}")
    return (recipe if not issues else None), issues


# ── SFT config ↔ recipe ───────────────────────────────────────────────


def sft_config_option_issues(
    training_block: Mapping[str, Any], recipe: TrainingRecipe | None = None
) -> list[str]:
    """``config-option-ignored:<key>`` for a ``training`` key nothing
    implements; ``recipe-config-disagree:<key>`` when the config's value of
    an option the recipe owns differs from the recipe."""
    issues: list[str] = []
    for key in sorted(str(k) for k in training_block):
        if key.startswith("$"):
            continue
        if key not in SFT_TRAINING_KEYS_IMPLEMENTED:
            issues.append(f"config-option-ignored:{key}")
    if recipe is None:
        return issues
    if "quantization" in training_block and training_block["quantization"] != recipe.quantization:
        issues.append(
            f"recipe-config-disagree:quantization:{training_block['quantization']!r}!="
            f"{recipe.quantization!r}"
        )
    if "precision" in training_block:
        dtype = PRECISION_TO_DTYPE.get(str(training_block["precision"]))
        if dtype != recipe.compute_dtype:
            issues.append(
                f"recipe-config-disagree:precision:{training_block['precision']!r}!="
                f"{recipe.compute_dtype!r}"
            )
    if "gradientCheckpointing" in training_block and bool(
        training_block["gradientCheckpointing"]
    ) != bool(recipe.gradient_checkpointing):
        issues.append(
            f"recipe-config-disagree:gradientCheckpointing:{training_block['gradientCheckpointing']!r}"
            f"!={recipe.gradient_checkpointing!r}"
        )
    return issues


# ── application ───────────────────────────────────────────────────────


@dataclass
class RecipeFramework:
    """Injected module handles: ``torch`` and ``peft`` on the Pod, doubles
    in tests. ``None`` means the framework is absent, and every option that
    needs it is unsupported."""

    torch: Any | None = None
    peft: Any | None = None
    transformers: Any | None = None


@dataclass
class AppliedRecipe:
    recipe_id: str
    version: str
    applied: dict[str, Any] = field(default_factory=dict)
    issues: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "recipeId": self.recipe_id,
            "version": self.version,
            "ok": self.ok,
            "applied": dict(self.applied),
            "issues": list(self.issues),
        }


def _parameter_device_type(model: Any) -> str | None:
    named = getattr(model, "parameters", None)
    if not callable(named):
        return None
    for parameter in named():
        device = getattr(parameter, "device", None)
        return str(getattr(device, "type", device)) if device is not None else None
    return None


def _freeze_subtree(model: Any, markers: tuple[str, ...]) -> int | None:
    named = getattr(model, "named_parameters", None)
    if not callable(named):
        return None
    frozen = 0
    for name, parameter in named():
        if not any(seg in markers for seg in str(name).split(".")):
            continue
        setter = getattr(parameter, "requires_grad_", None)
        if callable(setter):
            setter(False)
        else:
            parameter.requires_grad = False
        frozen += 1
    return frozen


def apply_recipe(model: Any, recipe: TrainingRecipe, framework: RecipeFramework) -> AppliedRecipe:
    """Apply every option and read back what the runtime actually set.
    Any option that cannot be honoured is ``recipe-option-unsupported``."""
    applied = AppliedRecipe(recipe.recipe_id, recipe.version)
    issues = applied.issues
    record = applied.applied

    # quantization / compute dtype — set at load time, verified here
    loaded_4bit = bool(getattr(model, "is_loaded_in_4bit", False))
    record["quantization"] = "nf4" if loaded_4bit else "none"
    if record["quantization"] != recipe.quantization:
        issues.append(
            f"recipe-option-unsupported:quantization:{recipe.quantization}: the loaded model "
            f"reports {record['quantization']}"
        )
    dtype = getattr(model, "dtype", None)
    record["computeDtype"] = str(dtype) if dtype is not None else None
    if dtype is not None and str(dtype).rsplit(".", 1)[-1] != recipe.compute_dtype:
        issues.append(
            f"recipe-option-unsupported:computeDtype:{recipe.compute_dtype}: the loaded model "
            f"reports {dtype}"
        )

    # KV cache
    config = getattr(model, "config", None)
    if config is None or not hasattr(config, "use_cache"):
        issues.append("recipe-option-unsupported:useCache: the model exposes no config.use_cache")
    else:
        config.use_cache = recipe.use_cache
        record["useCache"] = bool(config.use_cache)
        if record["useCache"] != recipe.use_cache:
            issues.append("recipe-option-unsupported:useCache: read-back differs")

    # attention backend — a load-time kwarg; read back what took effect
    attn = getattr(config, "_attn_implementation", None) if config is not None else None
    record["attentionBackend"] = attn
    if attn is None:
        issues.append(
            "recipe-option-unsupported:attentionBackend: the model reports no attention "
            "implementation"
        )
    elif attn != recipe.attention_backend:
        issues.append(
            f"recipe-option-unsupported:attentionBackend:{recipe.attention_backend}: the model "
            f"reports {attn}"
        )

    # device placement
    device_map = getattr(model, "hf_device_map", None)
    observed = _parameter_device_type(model)
    record["deviceMap"] = dict(device_map) if isinstance(device_map, Mapping) else observed
    if observed is None:
        issues.append("recipe-option-unsupported:deviceMap: no parameter device observable")
    elif recipe.device_map != "auto":
        expected_type = recipe.device_map.split(":", 1)[0]
        if observed != expected_type:
            issues.append(
                f"recipe-option-unsupported:deviceMap:{recipe.device_map}: parameters live on "
                f"{observed}"
            )

    # k-bit preparation (peft) — before gradient checkpointing, as peft does
    if recipe.prepare_for_kbit:
        prepare = getattr(framework.peft, "prepare_model_for_kbit_training", None)
        if not callable(prepare):
            issues.append("recipe-option-unsupported:prepareForKbit: peft unavailable")
        else:
            try:
                model = prepare(
                    model,
                    use_gradient_checkpointing=recipe.gradient_checkpointing,
                    gradient_checkpointing_kwargs={
                        "use_reentrant": recipe.gradient_checkpointing_use_reentrant
                    },
                )
            except TypeError as exc:
                issues.append(f"recipe-option-unsupported:prepareForKbit:{str(exc)[:100]}")
            else:
                record["prepareForKbit"] = True
    else:
        record["prepareForKbit"] = False

    # gradient checkpointing (+ reentrancy), read back
    if recipe.gradient_checkpointing:
        enable = getattr(model, "gradient_checkpointing_enable", None)
        if not callable(enable):
            issues.append(
                "recipe-option-unsupported:gradientCheckpointing: the model has no "
                "gradient_checkpointing_enable"
            )
        else:
            try:
                enable(
                    gradient_checkpointing_kwargs={
                        "use_reentrant": recipe.gradient_checkpointing_use_reentrant
                    }
                )
            except TypeError:
                issues.append(
                    "recipe-option-unsupported:gradientCheckpointing.useReentrant: the runtime "
                    "does not accept gradient_checkpointing_kwargs"
                )
            else:
                record["gradientCheckpointingUseReentrant"] = (
                    recipe.gradient_checkpointing_use_reentrant
                )
    else:
        disable = getattr(model, "gradient_checkpointing_disable", None)
        if callable(disable):
            disable()
    state = getattr(model, "is_gradient_checkpointing", None)
    if state is None:
        if recipe.gradient_checkpointing:
            issues.append(
                "recipe-option-unsupported:gradientCheckpointing: the model does not report "
                "is_gradient_checkpointing"
            )
        record["gradientCheckpointing"] = False
    else:
        record["gradientCheckpointing"] = bool(state)
        if bool(state) != recipe.gradient_checkpointing:
            issues.append(
                f"recipe-option-unsupported:gradientCheckpointing:{recipe.gradient_checkpointing}: "
                f"read-back {bool(state)}"
            )

    # input gradients (needed with checkpointing when the embeddings are frozen)
    if recipe.enable_input_require_grads:
        enable_inputs = getattr(model, "enable_input_require_grads", None)
        if not callable(enable_inputs):
            issues.append(
                "recipe-option-unsupported:enableInputRequireGrads: the model has no "
                "enable_input_require_grads"
            )
        else:
            enable_inputs()
            record["enableInputRequireGrads"] = True
    else:
        record["enableInputRequireGrads"] = False

    # frozen vision tower / projector — counted, so the receipt shows what froze
    vision = _freeze_subtree(model, VISION_TOWER_MARKERS)
    projector = _freeze_subtree(model, PROJECTOR_MARKERS)
    if vision is None or projector is None:
        issues.append("recipe-option-unsupported:freezeVisionTower: no named_parameters")
    else:
        record["freezeVisionTower"] = {"frozen": True, "parameters": vision}
        record["freezeMultimodalProjector"] = {"frozen": True, "parameters": projector}
    applied.issues = sorted(dict.fromkeys(issues))
    return applied


# ── compatibility receipts ────────────────────────────────────────────


def compatibility_issues(
    recipe: TrainingRecipe,
    receipt: Mapping[str, Any] | None,
    *,
    expected_weights_digest: str,
    keyring: SigningKeyring | None,
) -> list[str]:
    """Why a REAL run under ``recipe`` is not allowed to start."""
    issues = recipe.validate()
    if recipe.compatibility_status == "incompatible":
        return [*issues, f"recipe-compatibility-incompatible:{recipe.recipe_id}"]
    if recipe.compatibility_status != "verified":
        return [
            *issues,
            f"recipe-compatibility-unverified:{recipe.recipe_id}@{recipe.version}: run "
            "ml/scripts/probe_adaptation_compatibility.py on the qualified GPU host",
        ]
    if receipt is None:
        return [*issues, f"recipe-compatibility-receipt-missing:{recipe.compatibility_receipt_ref}"]
    if receipt.get("kind") != COMPATIBILITY_RECEIPT_KIND:
        issues.append(f"compatibility-receipt-kind:{receipt.get('kind')!r}")
    if receipt.get("outcome") != "compatible":
        issues.append(f"compatibility-receipt-outcome:{receipt.get('outcome')!r}")
    if (receipt.get("recipeId"), receipt.get("recipeVersion")) != (
        recipe.recipe_id,
        recipe.version,
    ):
        issues.append("compatibility-receipt-recipe-mismatch")
    if receipt.get("recipeDigest") not in (None, recipe.digest()):
        issues.append("compatibility-receipt-recipe-digest-mismatch")
    if receipt.get("weightsDigest") != expected_weights_digest:
        issues.append(
            f"compatibility-receipt-weights-digest-mismatch:{receipt.get('weightsDigest')}!="
            f"{expected_weights_digest}: another snapshot's receipt does not transfer"
        )
    if receipt.get("hardwareProfile") != recipe.hardware_profile:
        issues.append(
            f"compatibility-receipt-hardware-mismatch:{receipt.get('hardwareProfile')}!="
            f"{recipe.hardware_profile}"
        )
    expected_role = "cpu-fixture" if recipe.hardware_profile == "cpu-fixture" else "gpu"
    if receipt.get("hostRole") != expected_role:
        issues.append(f"compatibility-receipt-host-role:{receipt.get('hostRole')!r}")
    measurements = receipt.get("measurements")
    if not isinstance(measurements, Mapping) or not all(
        measurements.get(k) is True
        for k in ("forwardBackwardOk", "checkpointReloadOk", "frozenBaseUnchanged")
    ):
        issues.append("compatibility-receipt-measurements-incomplete")
    signature = receipt.get("signature")
    if not isinstance(signature, Mapping):
        issues.append("compatibility-receipt-unsigned")
    elif keyring is None:
        issues.append("compatibility-receipt-signature-unverifiable:no-keyring")
    else:
        payload = {k: v for k, v in receipt.items() if k != "signature"}
        issues.extend(
            f"compatibility-receipt-signature:{i}"
            for i in verify_document_signature(payload, dict(signature), keyring)
        )
    return sorted(dict.fromkeys(issues))


def build_compatibility_receipt(
    recipe: TrainingRecipe,
    *,
    weights_digest: str,
    tokenizer_digest: str | None,
    host_role: str,
    outcome: str,
    measurements: Mapping[str, Any],
    environment: Mapping[str, Any],
    gpu: Mapping[str, Any] | None,
    signer: str,
    keyring: SigningKeyring | None,
    signed_at: str | None = None,
) -> dict[str, Any]:
    """The receipt shape the probe writes. Signing is the probe's job; a
    receipt whose ``outcome`` is not ``compatible`` never verifies a recipe
    (:func:`compatibility_issues`), so a blocked probe cannot be mistaken
    for a measurement."""
    from aivo_ml.acquisition.receipts import sign_document

    if outcome not in COMPATIBILITY_OUTCOMES:
        raise ValueError(f"unknown compatibility outcome {outcome!r}")
    payload: dict[str, Any] = {
        "kind": COMPATIBILITY_RECEIPT_KIND,
        "recipeId": recipe.recipe_id,
        "recipeVersion": recipe.version,
        "recipeDigest": recipe.digest(),
        "recipeOptions": recipe.options(),
        "architectureFamily": recipe.architecture_family,
        "baseWeightsPrecision": recipe.base_weights_precision,
        "hardwareProfile": recipe.hardware_profile,
        "hostRole": host_role,
        "weightsDigest": weights_digest,
        "tokenizerDigest": tokenizer_digest,
        "outcome": outcome,
        "measurements": dict(measurements),
        "environment": dict(environment),
        "gpu": dict(gpu) if gpu else None,
        "producer": "ml/scripts/probe_adaptation_compatibility.py",
    }
    if keyring is not None:
        payload["signature"] = sign_document(payload, signer, keyring, signed_at)
    else:
        payload["signature"] = None
    return payload


__all__ = [
    "ATTENTION_BACKENDS",
    "BASE_PRECISIONS",
    "COMPATIBILITY_OUTCOMES",
    "COMPATIBILITY_RECEIPT_KIND",
    "COMPATIBILITY_STATUSES",
    "COMPUTE_DTYPES",
    "PRECISION_TO_DTYPE",
    "QUANTIZATIONS",
    "RECIPE_KEYS",
    "RECIPE_KIND",
    "SFT_TRAINING_KEYS_IMPLEMENTED",
    "AppliedRecipe",
    "RecipeFramework",
    "TrainingRecipe",
    "apply_recipe",
    "build_compatibility_receipt",
    "compatibility_issues",
    "digest_of",
    "load_recipe",
    "load_recipe_by_id",
    "recipe_filename",
    "recipes_dir",
    "sft_config_option_issues",
]
