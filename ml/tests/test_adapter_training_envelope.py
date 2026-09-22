"""CC-30 — the governance ENVELOPE's real-run branches (``qlora._execute_real_run``)
on a CPU host.

The envelope imports ``peft`` and ``transformers`` and requires CUDA; none
exist here. These tests install a TEST DOUBLE of exactly the import surface
the envelope touches (``LoraConfig``, ``get_peft_model``, the HEADED
auto-classes ``AutoModelForImageTextToText`` / ``AutoModelForCausalLM``,
``AutoTokenizer``, ``BitsAndBytesConfig``) that hands the loop a bf16
``ToyVLM`` with the CPU-fixture adapters, and open the CUDA seam. That proves
the envelope's WIRING — every exit path carries the run inputs, a completed
run receipts the adapter digest and the relative run dir, a drifted plan is
refused, a HEADLESS model (``last_hidden_state`` only, what ``AutoModel``
returns) is refused before PEFT attachment and before the loop — and nothing
about PEFT, bitsandbytes or a GPU: the real path stays BLOCKED_REAL_ENV.

The double deliberately exposes NO ``AutoModel``: a regression to the
headless loader fails these tests instead of being masked by a headed toy.
"""

from __future__ import annotations

import json
import sys
import types
from dataclasses import replace
from pathlib import Path

import pytest

from aivo_ml.training.qlora import GovernedRunInputs, QLoRAConfig, run_qlora

torch = pytest.importorskip("torch")

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "tests" / "fixtures" / "release"))

import test_adapter_training_loop as loop  # noqa: E402
from release_testkit import KEYRING  # noqa: E402 - the governed fixture's keyring
from test_train_qlora_cli_admission import GovernedFixture, governed_fixture  # noqa: E402

from aivo_ml.training import adapter_run, qlora  # noqa: E402
from aivo_ml.training.adapter_run import (  # noqa: E402
    RECEIPT_FILENAME,
    attach_low_rank_adapters,
    trainable_state,
)

# The envelope copies the loop receipt's gpuEvidence verbatim: the CPU toy's
# honest no-CUDA evidence must hold beside the qualification Pod's A100 too.
pytestmark = pytest.mark.usefixtures("no_cuda")

#: C05/C06: the envelope now runs only on the FULL governed scope — a
#: sealed materialization of a released dataset, a toy snapshot acquired
#: through the real path and bound to its signed document, a CPU-fixture
#: recipe with a signed compatibility receipt and the immutable campaign
#: request. One fixture per test directory; ``_config`` / ``_run_inputs``
#: keep their historical shape on top of it.
_FIXTURES: dict[str, GovernedFixture] = {}


def _governed(tmp_path: Path) -> GovernedFixture:
    key = str(tmp_path)
    if key not in _FIXTURES:
        _FIXTURES[key] = governed_fixture(tmp_path / "governed", tokenizer=loop._tokenizer())
    return _FIXTURES[key]


def _config(tmp_path: Path, **overrides) -> QLoRAConfig:
    return replace(_governed(tmp_path).config, output_dir=str(tmp_path / "adapters"), **overrides)


def _plan(config: QLoRAConfig, **overrides):
    values = dict(  # noqa: C408
        max_steps=4,
        checkpoint_every=2,
        validate_every=2,
        seed=config.seed,
        learning_rate=config.learning_rate,
        batch_size=config.batch_size,
        grad_accum_steps=config.gradient_accumulation,
        sequence_length=config.sequence_length,
        lora_r=config.lora_r,
        lora_alpha=config.lora_alpha,
        lora_dropout=config.lora_dropout,
    )
    values.update(overrides)
    return loop._plan(**values)


def _run_inputs(config: QLoRAConfig, plan=None) -> GovernedRunInputs:
    """The governed run inputs (sealed materialization, admitted snapshot
    document, recipe + compatibility receipt, campaign request, synthetic
    all-PASS preflight) — with another plan when a test drifts it."""
    fixture = _governed(Path(config.output_dir).parent)
    return replace(fixture.run_inputs, plan=plan or fixture.run_inputs.plan)


class HeadlessToyVLM(loop.ToyVLM):
    """What ``transformers.AutoModel`` hands back for a *ForConditionalGeneration
    checkpoint: the base model without ``lm_head`` — its forward returns
    ``last_hidden_state`` and never ``logits``."""

    def __init__(self) -> None:
        super().__init__()
        del self.lm_head

    def forward(self, input_ids):
        x = self.model.language_model.embed_tokens(input_ids)
        for layer in self.model.language_model.layers:
            x = layer(x)
        return {"last_hidden_state": self.model.language_model.norm(x)}


class NarrowVocabToyVLM(loop.ToyVLM):
    """A headed model whose logits dimension is smaller than the tokenizer's
    id range — a token id in the data would index outside the loss."""

    def __init__(self) -> None:
        super().__init__()
        self.lm_head = torch.nn.Linear(loop.HIDDEN, loop.VOCAB - 10, bias=False)


def _as_loaded(model, attn: str = "eager"):
    """What ``from_pretrained`` under the recipe's loader kwargs leaves on a
    model and ``apply_recipe`` reads back: the config (KV cache flag,
    attention implementation) and the 4-bit flag."""
    model.config = types.SimpleNamespace(use_cache=True, _attn_implementation=attn)
    model.is_loaded_in_4bit = True
    return model


def _fresh_bf16_base(factory=loop.ToyVLM):
    """The double hands over the BASE (adapters are attached by
    get_peft_model): bf16 with a uint8 frozen parameter — the dtype shape of
    the Pod's 4-bit base."""
    fresh = factory().to(torch.bfloat16)
    for parameter in fresh.parameters():
        parameter.requires_grad_(False)
    fresh.model.language_model.quant_absmax = torch.nn.Parameter(
        torch.randint(0, 255, (37,), dtype=torch.uint8), requires_grad=False
    )
    return _as_loaded(fresh)


@pytest.fixture
def stubbed_import_surface(monkeypatch):
    """peft / transformers doubles for the envelope's import surface, and the
    CUDA seam opened. ``AutoModelForImageTextToText`` returns the headed bf16
    toy; ``AutoModelForCausalLM`` refuses (a vision-language config) unless a
    test rebinds it; there is NO ``AutoModel``."""

    class LoraConfig:
        def __init__(self, **kwargs):
            self.__dict__.update(kwargs)

    def get_peft_model(model, lora):
        torch.manual_seed(0)
        attach_low_rank_adapters(
            model, lora.target_modules, lora.r, lora.lora_alpha, lora.lora_dropout
        )

        def save_pretrained(directory, safe_serialization=True):
            from safetensors.torch import save_file

            assert safe_serialization is True
            Path(directory).mkdir(parents=True, exist_ok=True)
            save_file(
                {k: v.contiguous() for k, v in trainable_state(model).items()},
                str(Path(directory) / "adapter_model.safetensors"),
            )

        model.save_pretrained = save_pretrained
        return model

    class AutoModelForImageTextToText:
        @staticmethod
        def from_pretrained(directory, **kwargs):
            assert kwargs["local_files_only"] is True and kwargs["trust_remote_code"] is False
            # the recipe's loader kwargs reach the loader exactly
            assert kwargs["quantization_config"].load_in_4bit is True
            assert kwargs["quantization_config"].bnb_4bit_quant_type == "nf4"
            assert kwargs["dtype"] is torch.bfloat16
            assert kwargs["attn_implementation"] == "eager" and kwargs["device_map"] == "cpu"
            return _fresh_bf16_base()

    class AutoModelForCausalLM:
        @staticmethod
        def from_pretrained(directory, **kwargs):
            raise ValueError("Unrecognized configuration class for AutoModelForCausalLM (test)")

    class AutoTokenizer:
        @staticmethod
        def from_pretrained(directory, **kwargs):
            return types.SimpleNamespace(eos_token_id=1, bos_token_id=None, pad_token_id=None)

    class BitsAndBytesConfig:
        def __init__(self, **kwargs):
            self.__dict__.update(kwargs)

    peft = types.ModuleType("peft")
    peft.LoraConfig = LoraConfig
    peft.get_peft_model = get_peft_model
    transformers = types.ModuleType("transformers")
    transformers.AutoModelForImageTextToText = AutoModelForImageTextToText
    transformers.AutoModelForCausalLM = AutoModelForCausalLM
    transformers.AutoTokenizer = AutoTokenizer
    transformers.BitsAndBytesConfig = BitsAndBytesConfig
    monkeypatch.setitem(sys.modules, "peft", peft)
    monkeypatch.setitem(sys.modules, "transformers", transformers)
    monkeypatch.setattr(qlora, "_cuda_available", lambda: True)
    return peft, transformers


def _assert_run_inputs_on(receipt: dict, plan) -> None:
    assert receipt["planDigest"] == plan.digest()
    assert receipt["runId"] == plan.run_id and receipt["campaignId"] == plan.campaign_id
    assert receipt["stage"] == plan.stage
    assert receipt["preflightDigest"] == receipt["preflight"]["digest"]
    assert receipt["preflightMayExecute"] is True
    assert receipt["trainingAdmission"]["admitted"] is True
    assert receipt["trainingAdmission"]["status"] == "PASS"
    assert receipt["pins"]["seed"] == 20260828
    # held-out groups come from the release's own split, never from a file
    assert receipt["heldOutGroups"]["sourceDocumentIds"]
    assert receipt["materializedInputsDigest"] and receipt["campaignRequestDigest"]
    assert receipt["recipeId"] == "qwen3_5/bf16/cpu-fixture"
    assert receipt["inputsAdmission"] == "materialized"
    assert receipt["signature"] is not None


def test_failed_and_cancelled_envelope_exits_carry_the_run_inputs(
    tmp_path, monkeypatch, stubbed_import_surface
):
    """Reviewer P2: the ``failed`` / ``cancelled`` receipts of
    ``_execute_real_run`` must carry the same exact-input fields as the
    completed / refused / dry-run receipts."""
    config = _config(tmp_path)
    run_inputs = _run_inputs(config)

    def explode(*args, **kwargs):
        raise RuntimeError("simulated node loss before step 0")

    monkeypatch.setattr(adapter_run, "train_adapter", explode)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "failed"
    assert any(i.startswith("training-failed:RuntimeError") for i in receipt["issues"])
    assert receipt["adapterDigest"] is None
    _assert_run_inputs_on(receipt, run_inputs.plan)

    def interrupt(*args, **kwargs):
        raise KeyboardInterrupt

    monkeypatch.setattr(adapter_run, "train_adapter", interrupt)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "cancelled" and receipt["issues"] == ["cancelled-by-operator"]
    _assert_run_inputs_on(receipt, run_inputs.plan)


def test_target_module_refusal_and_dependency_block_carry_the_run_inputs(
    tmp_path, monkeypatch, stubbed_import_surface
):
    """Reviewer P2 (round 2): the ``refused`` receipt when the loaded model
    lacks the target modules, and the ``blocked_real_env`` receipt when
    peft/transformers cannot be imported, carry the run inputs too."""
    _peft, transformers = stubbed_import_surface
    attached = {"n": 0}
    real_get_peft_model = _peft.get_peft_model

    def counting_attach(model, lora):
        attached["n"] += 1
        return real_get_peft_model(model, lora)

    monkeypatch.setattr(_peft, "get_peft_model", counting_attach)
    monkeypatch.setattr(
        transformers.AutoModelForImageTextToText,
        "from_pretrained",
        staticmethod(lambda directory, **kwargs: _as_loaded(loop.ToyWithoutMlp())),
    )
    config = _config(tmp_path)
    run_inputs = _run_inputs(config)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "refused"
    assert "candidate-module-absent-in-model:gate_proj" in receipt["issues"]
    assert receipt["metrics"]["modelLoader"] == "AutoModelForImageTextToText"
    assert attached["n"] == 0 and receipt["adapterDigest"] is None
    _assert_run_inputs_on(receipt, run_inputs.plan)
    assert not Path(config.output_dir).exists()

    monkeypatch.setitem(sys.modules, "peft", None)  # `import peft` -> ImportError
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "blocked_real_env"
    assert receipt["issues"] == ["dependency-unavailable:peft: real QLoRA training cannot run here"]
    _assert_run_inputs_on(receipt, run_inputs.plan)


def test_a_dependency_that_refuses_to_import_is_named_on_the_receipt(
    tmp_path, monkeypatch, stubbed_import_surface
):
    """CC-02: on the Pod a user-site ``tokenizers`` shadowed the image's and
    ``import transformers`` raised a version-conflict ImportError from inside
    transformers — one with no ``name``. The receipt carries the conflict
    itself, never ``dependency-unavailable:None``."""
    conflict = (
        "tokenizers>=0.22.0,<=0.23.0 is required for a normal functioning of this "
        "module, but found tokenizers==0.23.1."
    )

    class RefusesTransformers:
        def find_spec(self, name, path=None, target=None):
            if name == "transformers":
                raise ImportError(conflict)  # no `name`: raised by the package itself
            return None

    monkeypatch.delitem(sys.modules, "transformers")
    monkeypatch.setattr(sys, "meta_path", [RefusesTransformers(), *sys.meta_path])
    config = _config(tmp_path)
    run_inputs = _run_inputs(config)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "blocked_real_env"
    assert receipt["issues"] == [
        f"dependency-unavailable:{conflict}: real QLoRA training cannot run here"
    ]
    _assert_run_inputs_on(receipt, run_inputs.plan)


def test_a_headless_base_is_refused_before_peft_attachment_and_before_the_loop(
    tmp_path, monkeypatch, stubbed_import_surface
):
    """Reviewer P1: ``AutoModel`` returns the base model WITHOUT ``lm_head``
    (forward -> ``last_hidden_state``); the loop's loss needs logits. The
    envelope must refuse such a model up front — never fail at step 0 of
    the pre-loop validation pass."""
    _peft, transformers = stubbed_import_surface
    attached = {"n": 0}
    real_get_peft_model = _peft.get_peft_model

    def counting_attach(model, lora):
        attached["n"] += 1
        return real_get_peft_model(model, lora)

    def never(*args, **kwargs):
        raise AssertionError("train_adapter must not run for a headless model")

    monkeypatch.setattr(_peft, "get_peft_model", counting_attach)
    monkeypatch.setattr(adapter_run, "train_adapter", never)
    monkeypatch.setattr(
        transformers.AutoModelForImageTextToText,
        "from_pretrained",
        staticmethod(lambda directory, **kwargs: _fresh_bf16_base(HeadlessToyVLM)),
    )
    config = _config(tmp_path)
    run_inputs = _run_inputs(config)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "refused", receipt["issues"]
    assert len(receipt["issues"]) == 1
    assert receipt["issues"][0].startswith("model-emits-no-logits:GenerationOutputError:")
    assert "no 'logits' key" in receipt["issues"][0]
    assert receipt["metrics"]["logitsVocab"] is None
    assert receipt["metrics"]["tokenizerVocab"] == loop.VOCAB
    assert receipt["metrics"]["forwardOutputType"] == "dict"
    assert attached["n"] == 0  # refused BEFORE PEFT attachment
    assert not Path(config.output_dir).exists()  # and before any run directory
    _assert_run_inputs_on(receipt, run_inputs.plan)


def test_a_model_whose_logits_are_narrower_than_the_tokenizer_is_refused(
    tmp_path, monkeypatch, stubbed_import_surface
):
    _peft, transformers = stubbed_import_surface
    monkeypatch.setattr(
        transformers.AutoModelForImageTextToText,
        "from_pretrained",
        staticmethod(lambda directory, **kwargs: _fresh_bf16_base(NarrowVocabToyVLM)),
    )
    config = _config(tmp_path)
    run_inputs = _run_inputs(config)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "refused"
    assert receipt["issues"][0].startswith(
        f"model-vocab-smaller-than-tokenizer:{loop.VOCAB - 10}<{loop.VOCAB}"
    )
    assert receipt["metrics"]["logitsVocab"] == loop.VOCAB - 10
    assert not Path(config.output_dir).exists()
    _assert_run_inputs_on(receipt, run_inputs.plan)


def test_a_text_only_family_falls_back_to_the_causal_lm_loader(
    tmp_path, monkeypatch, stubbed_import_surface
):
    """``AutoModelForImageTextToText`` refuses a text-only config
    (``ValueError``); the envelope then loads through ``AutoModelForCausalLM``
    and the receipt records which loader produced the model."""
    _peft, transformers = stubbed_import_surface
    monkeypatch.setattr(
        transformers.AutoModelForImageTextToText,
        "from_pretrained",
        staticmethod(
            lambda directory, **kwargs: (_ for _ in ()).throw(
                ValueError("Unrecognized configuration class (text-only family)")
            )
        ),
    )
    monkeypatch.setattr(
        transformers.AutoModelForCausalLM,
        "from_pretrained",
        staticmethod(lambda directory, **kwargs: _fresh_bf16_base()),
    )
    config = _config(tmp_path)
    run_inputs = _run_inputs(config)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "completed", receipt["issues"]
    assert receipt["metrics"]["modelLoader"] == "AutoModelForCausalLM"
    assert receipt["metrics"]["logitsVocab"] == loop.VOCAB
    assert receipt["metrics"]["tokenizerVocab"] == loop.VOCAB


def test_probe_accepts_padded_output_embeddings_and_names_the_headless_shape():
    """The probe itself: a logits dimension LARGER than the tokenizer (padded
    output embeddings, normal for the Qwen family) is recorded, not refused;
    a headless model is refused naming the keys it saw; a model that raises
    is refused naming the error. Nothing here touches peft/transformers."""
    tokenizer = loop._tokenizer()

    class Padded(loop.ToyVLM):
        def __init__(self):
            super().__init__()
            self.lm_head = torch.nn.Linear(loop.HIDDEN, loop.VOCAB + 271, bias=False)

    probe = qlora.probe_model_logits(Padded(), tokenizer)
    assert probe["issues"] == []
    assert probe["logitsVocab"] == loop.VOCAB + 271 and probe["tokenizerVocab"] == loop.VOCAB
    assert probe["probeTokenId"] == tokenizer.special_id("<|eos|>")

    probe = qlora.probe_model_logits(HeadlessToyVLM(), tokenizer)
    assert [i.split(":")[0] for i in probe["issues"]] == ["model-emits-no-logits"]
    assert "last_hidden_state" in probe["issues"][0]

    class Raises(torch.nn.Module):
        def forward(self, input_ids):
            raise RuntimeError("CUDA error: device-side assert (simulated)")

    probe = qlora.probe_model_logits(Raises(), tokenizer)
    assert probe["issues"][0].startswith("model-emits-no-logits:RuntimeError: CUDA error")
    assert probe["forwardOutputType"] is None


def test_headed_loader_order_and_fallback(monkeypatch):
    calls: list[str] = []

    class Refusing:
        @staticmethod
        def from_pretrained(directory, **kwargs):
            calls.append("AutoModelForImageTextToText")
            raise ValueError("Unrecognized configuration class")

    class Accepting:
        @staticmethod
        def from_pretrained(directory, **kwargs):
            calls.append("AutoModelForCausalLM")
            return "model"

    surface = types.SimpleNamespace(
        AutoModelForImageTextToText=Refusing, AutoModelForCausalLM=Accepting
    )
    assert qlora.load_headed_base_model(surface, "/models/x") == ("model", "AutoModelForCausalLM")
    assert calls == ["AutoModelForImageTextToText", "AutoModelForCausalLM"]
    assert qlora.HEADED_MODEL_LOADERS == ("AutoModelForImageTextToText", "AutoModelForCausalLM")
    assert not hasattr(surface, "AutoModel")

    # neither loader accepts -> the error names both (the envelope receipts it as failed)
    with pytest.raises(RuntimeError, match="no headed auto-class accepted"):
        qlora.load_headed_base_model(
            types.SimpleNamespace(AutoModelForImageTextToText=Refusing), "/models/x"
        )


def test_the_envelope_completes_a_bf16_toy_through_the_loop_and_receipts_the_adapter(
    tmp_path, stubbed_import_surface
):
    config = _config(tmp_path)
    run_inputs = _run_inputs(config)
    receipt = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert receipt["status"] == "completed", receipt["issues"]
    _assert_run_inputs_on(receipt, run_inputs.plan)
    run_dir = Path(config.output_dir) / config.adapter_name / run_inputs.plan.run_id
    assert receipt["adapterRunDir"] == f"{config.adapter_name}/{run_inputs.plan.run_id}"
    assert str(tmp_path) not in json.dumps(receipt)  # no host path on the envelope receipt
    run_receipt = json.loads((run_dir / RECEIPT_FILENAME).read_text())
    assert run_receipt["status"] == "completed"
    assert run_receipt["frozenWeightsUnchanged"] is True
    assert run_receipt["plan"]["gradientAccumulation"] == config.gradient_accumulation
    assert run_receipt["metrics"]["stepsCompleted"] == run_inputs.plan.max_steps
    assert receipt["adapterDigest"] == run_receipt["adapterArtifact"]["sha256"]
    assert receipt["metrics"]["targetModules"] == run_receipt["adapterAttachment"]["attached"]
    assert receipt["metrics"]["visionTowerAdapted"] is False
    assert receipt["peftAdapterDigest"] is not None
    assert (run_dir / "peft" / "adapter_model.safetensors").is_file()
    assert not (run_dir / "adapter_model.bin").exists()  # safetensors only
    assert receipt["gpuEvidence"]["status"] == "BLOCKED_REAL_ENV"  # never invented
    assert receipt["quarantine"] is False
    assert receipt["metrics"]["modelLoader"] == "AutoModelForImageTextToText"
    assert receipt["metrics"]["logitsVocab"] == loop.VOCAB
    assert run_receipt["metrics"]["sliceValidation"]["beforeBasis"] == "measured-before-step-0"
    assert run_receipt["metrics"]["sliceValidation"]["preAdaptationBaseline"] is True
    assert adapter_run.verify_run_artifacts(run_dir, KEYRING) == []
    # C05/C06: the run receipt is bound to the sealed inputs, the campaign
    # request, the recipe (every option read back) and the snapshot binding
    fixture = _governed(tmp_path)
    assert run_receipt["materializedInputsDigest"] == fixture.materialization.digest
    assert run_receipt["campaignRequestDigest"] == fixture.request.digest()
    assert run_receipt["recipeId"] == fixture.recipe.recipe_id
    assert run_receipt["snapshotBinding"]["ok"] is True
    assert run_receipt["appliedRecipe"]["ok"] is True
    assert run_receipt["appliedRecipe"]["applied"]["useCache"] is False
    assert run_receipt["appliedRecipe"]["applied"]["quantization"] == "nf4"
    assert receipt["snapshotBinding"]["weightsDigest"] == config.base_weights_digest
    assert receipt["appliedRecipe"]["applied"]["attentionBackend"] == "eager"
    assert receipt["heldOutGroups"] == fixture.materialization.heldout.to_dict()

    # Reviewer P2 (round 2): the same run id again, without --resume-from,
    # is refused by the loop and receipted by the envelope; the completed
    # run's receipted artifacts are byte-for-byte untouched.
    before = {p.name: p.read_bytes() for p in run_dir.iterdir() if p.is_file()}
    again = run_qlora(
        config, dry_run=False, release_authority=True, keyring=KEYRING, run_inputs=run_inputs
    )
    assert again["status"] == "refused"
    assert again["issues"] == [
        f"run-dir-already-receipted:{run_inputs.plan.run_id}: the run directory holds a "
        "'completed' receipt; choose a new run id or pass resume_from"
    ]
    assert again["adapterDigest"] is None
    _assert_run_inputs_on(again, run_inputs.plan)
    assert {p.name: p.read_bytes() for p in run_dir.iterdir() if p.is_file()} == before


def test_the_envelope_refuses_a_plan_that_drifts_from_the_config_before_loading_anything(
    tmp_path, monkeypatch, stubbed_import_surface
):
    loaded = {"n": 0}
    _peft, transformers = stubbed_import_surface
    real_from_pretrained = transformers.AutoModelForImageTextToText.from_pretrained

    def counting(directory, **kwargs):
        loaded["n"] += 1
        return real_from_pretrained(directory, **kwargs)

    monkeypatch.setattr(
        transformers.AutoModelForImageTextToText, "from_pretrained", staticmethod(counting)
    )
    config = _config(tmp_path)
    receipt = run_qlora(
        config,
        dry_run=False,
        release_authority=True,
        keyring=KEYRING,
        run_inputs=_run_inputs(config, _plan(config, grad_accum_steps=1)),
    )
    assert receipt["status"] == "refused"
    assert (
        f"plan-config-drift:gradientAccumulation:1!={config.gradient_accumulation}"
        in receipt["issues"]
    )
    assert loaded["n"] == 0
    assert not (Path(config.output_dir)).exists()
