"""CC-04 — the typed forward-output adapter and the bounded greedy generator.

Regression target: ``ml/scripts/run_tutor_engine_campaign.py::build_generate``
indexed the model's output MAPPING as a tensor (``logits[0, -1]``) and every
probe of the toy scorecard died with ``KeyError: (0, -1)``. These tests pin
the adapter's shape contract, every generation bound, completion-only
decoding, determinism — and run the ACTUAL ``build_generate`` helper on the
committed toy artifact.
"""

from __future__ import annotations

import importlib.util
import json
import shutil
import time
from pathlib import Path

import pytest

from aivo_ml.evals.generation import (
    STOP_REASONS,
    BoundedGenerator,
    GenerationBounds,
    GenerationBoundsError,
    GenerationOutput,
    GenerationOutputError,
    coerce_forward_output,
    greedy_generate,
    logits_from_forward,
    loss_from_forward,
    make_loss_fn,
)
from aivo_ml.tokenizer.bpe import BpeTokenizer, train_bpe

torch = pytest.importorskip("torch")

from aivo_ml.training.config import ModelConfig  # noqa: E402
from aivo_ml.training.model import build_model  # noqa: E402

ML_ROOT = Path(__file__).resolve().parents[1]
ARTIFACT_DIR = ML_ROOT / "artifacts" / "aivo-educore-v0.1.0"
CAMPAIGN_SCRIPT = ML_ROOT / "scripts" / "run_tutor_engine_campaign.py"

TEXTS = [
    "Adding two whole numbers means combining their quantities into a total.",
    "Subtraction finds the difference between two whole numbers.",
    "Place value tells us what each digit in a number is worth.",
]


# ── Fakes with the SAME forward contract as AivoLM ───────────────────────


class _FixedNextTokenModel:
    """Always predicts ``token_id`` next. Records the longest window it saw."""

    def __init__(self, vocab_size: int, token_id: int, delay: float = 0.0) -> None:
        self.vocab_size = vocab_size
        self.token_id = token_id
        self.delay = delay
        self.training = False
        self.max_window = 0
        self.calls = 0

    def eval(self) -> _FixedNextTokenModel:
        self.training = False
        return self

    def __call__(self, input_ids, labels=None):
        self.calls += 1
        self.max_window = max(self.max_window, int(input_ids.shape[1]))
        if self.delay:
            time.sleep(self.delay)
        logits = torch.zeros(int(input_ids.shape[0]), int(input_ids.shape[1]), self.vocab_size)
        logits[:, :, self.token_id] = 1.0
        return {"logits": logits}


def _tokenizer() -> BpeTokenizer:
    return train_bpe(TEXTS, vocab_size=300)


def _tiny_model(tokenizer: BpeTokenizer, max_seq_len: int = 32):
    torch.manual_seed(7)
    return build_model(
        ModelConfig(
            vocab_size=tokenizer.vocab_size,
            hidden_size=32,
            num_layers=1,
            num_heads=4,
            max_seq_len=max_seq_len,
        )
    )


# ── Adapter: accepted shapes ─────────────────────────────────────────────


def test_adapter_accepts_a_mapping_with_logits_and_optional_loss():
    logits = torch.zeros(1, 4, 9)
    out = coerce_forward_output({"logits": logits})
    assert out.logits is logits and out.loss is None
    assert (out.batch_size, out.sequence_length, out.vocab_size) == (1, 4, 9)
    with_loss = coerce_forward_output({"logits": logits, "loss": torch.tensor(1.5)})
    assert loss_from_forward(with_loss) == 1.5
    assert logits_from_forward({"logits": logits}) is logits


def test_adapter_accepts_tuple_list_and_bare_tensor():
    logits = torch.zeros(2, 3, 5)
    assert coerce_forward_output((logits, torch.tensor(0.25))).loss.item() == 0.25
    assert coerce_forward_output([logits]).loss is None
    assert coerce_forward_output(logits).logits is logits
    passthrough = GenerationOutput(logits=logits)
    assert coerce_forward_output(passthrough) is passthrough


def test_greedy_next_id_reads_the_last_position_of_the_requested_row():
    logits = torch.zeros(2, 3, 6)
    logits[0, -1, 4] = 1.0
    logits[1, -1, 2] = 1.0
    logits[0, 0, 5] = 9.0  # an earlier position must never be read
    out = coerce_forward_output({"logits": logits})
    assert out.greedy_next_id() == 4
    assert out.greedy_next_id(row=1) == 2
    with pytest.raises(GenerationOutputError):
        out.next_token_logits(row=2)


# ── Adapter: refused shapes (the void-eval bug class) ────────────────────


@pytest.mark.parametrize(
    "bad",
    [
        {},  # the AivoLM shape without its key
        {"loss": torch.tensor(1.0)},
        {"logits": "not-a-tensor"},
        {"logits": torch.zeros(4, 9)},  # rank-2: no sequence axis
        {"logits": torch.zeros(1, 4, 9), "loss": "bad"},
        torch.zeros(4, 9),
        torch.zeros(1, 1, 4, 9),
        (),
        [],
        "logits",
        None,
        42,
    ],
)
def test_adapter_rejects_unknown_output_shapes(bad):
    with pytest.raises(GenerationOutputError):
        coerce_forward_output(bad)


def test_loss_from_forward_refuses_an_output_without_loss():
    with pytest.raises(GenerationOutputError, match="no loss"):
        loss_from_forward({"logits": torch.zeros(1, 2, 3)})


def test_the_original_bug_is_a_typed_error_not_a_key_error():
    """Indexing the mapping as a tensor was the bug; the adapter is how the
    same mapping is now read."""
    forward_output = {"logits": torch.zeros(1, 3, 8)}
    with pytest.raises(KeyError):
        forward_output[0, -1]  # what revision 1 did
    assert coerce_forward_output(forward_output).greedy_next_id() == 0


# ── Bounds ───────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "kwargs",
    [
        {"max_seq_len": 0},
        {"max_seq_len": 8, "max_new_tokens": 0},
        {"max_seq_len": 8, "max_seconds": 0.0},
        {"max_seq_len": -1},
    ],
)
def test_bounds_must_all_be_positive(kwargs):
    with pytest.raises(GenerationBoundsError):
        GenerationBounds(**kwargs)


def test_generation_stops_at_max_new_tokens_and_decodes_only_the_completion():
    tokenizer = _tokenizer()
    z_id = tokenizer.encode("z")[0]
    model = _FixedNextTokenModel(tokenizer.vocab_size, z_id)
    result = greedy_generate(
        model, tokenizer, "Explain addition.", GenerationBounds(max_seq_len=64, max_new_tokens=5)
    )
    assert result.stop_reason == "max_new_tokens"
    assert result.completion_token_count == 5
    assert result.text == "zzzzz"  # completion only — no prompt echo
    assert "Explain" not in result.text
    assert result.prompt_token_count == len(tokenizer.encode("Explain addition.", add_bos=True))


def test_generation_stops_on_eos_with_an_empty_completion():
    tokenizer = _tokenizer()
    model = _FixedNextTokenModel(tokenizer.vocab_size, tokenizer.special_id("<|eos|>"))
    result = greedy_generate(model, tokenizer, "Hi", GenerationBounds(max_seq_len=64))
    assert result.stop_reason == "eos"
    assert result.completion_ids == ()
    assert result.text == ""
    assert model.calls == 1


def test_generation_never_exceeds_the_context_window():
    tokenizer = _tokenizer()
    z_id = tokenizer.encode("z")[0]
    model = _FixedNextTokenModel(tokenizer.vocab_size, z_id)
    long_prompt = " ".join(TEXTS * 20)  # far longer than the window
    result = greedy_generate(
        model, tokenizer, long_prompt, GenerationBounds(max_seq_len=16, max_new_tokens=6)
    )
    assert result.completion_token_count == 6
    assert model.max_window <= 16


def test_generation_honours_the_wall_clock_budget():
    tokenizer = _tokenizer()
    z_id = tokenizer.encode("z")[0]
    model = _FixedNextTokenModel(tokenizer.vocab_size, z_id, delay=0.05)
    result = greedy_generate(
        model,
        tokenizer,
        "Hi",
        GenerationBounds(max_seq_len=64, max_new_tokens=50, max_seconds=0.01),
    )
    assert result.stop_reason == "time_budget"
    assert result.completion_token_count <= 1
    assert result.seconds >= 0.01


def test_prompt_must_be_a_string():
    tokenizer = _tokenizer()
    with pytest.raises(TypeError):
        greedy_generate(
            _FixedNextTokenModel(tokenizer.vocab_size, 0),
            tokenizer,
            None,  # type: ignore[arg-type]
            GenerationBounds(max_seq_len=8),
        )


# ── Real (tiny) model: determinism, stats, loss ──────────────────────────


def test_bounded_generator_is_deterministic_and_keeps_honest_counters():
    tokenizer = _tokenizer()
    model = _tiny_model(tokenizer)
    bounds = GenerationBounds(max_seq_len=32, max_new_tokens=8)
    first = BoundedGenerator(model=model, tokenizer=tokenizer, bounds=bounds, seed=3)
    second = BoundedGenerator(model=model, tokenizer=tokenizer, bounds=bounds, seed=3)
    prompts = ["Adding two whole numbers", "Place value", "Subtraction"]
    assert [first(p) for p in prompts] == [second(p) for p in prompts]
    stats = first.stats()
    assert stats["calls"] == 3
    assert stats["decoding"] == "greedy-argmax"
    assert sum(stats["stopReasons"].values()) == 3
    assert set(stats["stopReasons"]) <= set(STOP_REASONS)
    assert stats["completionTokens"] <= 3 * 8
    assert not model.training  # eval mode enforced


def test_generation_uses_the_adapter_on_a_real_model_forward():
    """The real AivoLM forward returns a mapping; generation must read it
    through the adapter rather than crash on it."""
    tokenizer = _tokenizer()
    model = _tiny_model(tokenizer)
    out = model(torch.tensor([tokenizer.encode("Hi", add_bos=True)]))
    assert isinstance(out, dict)  # the shape that broke revision 1
    result = greedy_generate(
        model, tokenizer, "Hi", GenerationBounds(max_seq_len=32, max_new_tokens=3)
    )
    assert result.completion_token_count <= 3


def test_loss_fn_scores_text_and_refuses_the_unscorable():
    tokenizer = _tokenizer()
    model = _tiny_model(tokenizer)
    loss_fn = make_loss_fn(model, tokenizer, max_seq_len=32)
    value = loss_fn(TEXTS[0])
    assert isinstance(value, float) and value > 0 and value == value  # finite
    assert loss_fn(TEXTS[0]) == value  # deterministic
    with pytest.raises(ValueError, match="too short"):
        make_loss_fn(model, tokenizer, max_seq_len=1)("anything")
    with pytest.raises(GenerationBoundsError):
        make_loss_fn(model, tokenizer, max_seq_len=0)


# ── REGRESSION: the actual campaign helper on the committed toy artifact ─


def _load_campaign_module():
    spec = importlib.util.spec_from_file_location("run_tutor_engine_campaign", CAMPAIGN_SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _toy_receipt() -> dict:
    return json.loads((ARTIFACT_DIR / "sft" / "receipt.json").read_text(encoding="utf-8"))


def test_build_generate_runs_on_the_committed_toy_artifact():
    """Revision 1 raised ``KeyError: (0, -1)`` on the first token here."""
    campaign = _load_campaign_module()
    tokenizer = BpeTokenizer.load(ARTIFACT_DIR / "tokenizer.json")
    generate = campaign.build_generate(
        tokenizer,
        ARTIFACT_DIR / "sft" / "model.pt",
        max_new=4,
        expected_digest=_toy_receipt()["artifactDigest"],
    )
    assert isinstance(generate, BoundedGenerator)
    text = generate("Explain addition.")
    assert isinstance(text, str)
    result = generate.generate("Explain addition.")
    assert result.stop_reason in STOP_REASONS
    assert result.completion_token_count <= 4
    assert "Explain addition." not in result.text  # completion only
    assert generate("Explain addition.") == text  # deterministic
    assert generate.bounds.max_seq_len == campaign.PRETRAIN_CONFIG.model.max_seq_len
    assert generate.stats()["calls"] == 3


def test_build_generate_refuses_an_artifact_whose_digest_drifted(tmp_path):
    campaign = _load_campaign_module()
    tokenizer = BpeTokenizer.load(ARTIFACT_DIR / "tokenizer.json")
    tampered = tmp_path / "model.pt"
    shutil.copy(ARTIFACT_DIR / "sft" / "model.pt", tampered)
    tampered.write_bytes(tampered.read_bytes() + b"\x00")
    with pytest.raises(SystemExit, match="artifact digest mismatch"):
        campaign.build_generate(
            tokenizer, tampered, max_new=1, expected_digest=_toy_receipt()["artifactDigest"]
        )
