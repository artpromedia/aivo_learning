"""Reviewed per-architecture adapters (Track A loading surface).

Covers: the CLOSED registry (exactly the four contract families, no
generic entry, unknown family fails closed), per-family config validation
including cross-family mismatch refusal, tokenizer expectations on the
loadable tiny-qwen2 fixture, and safetensors-only export with a
fingerprint-identical reload roundtrip.

The llama_3_1 / mistral_7b fixtures are CONFIG-ONLY by design, so those
families are exercised through config validation and mismatch refusal;
the shared weight path is proven on tiny-qwen2. CPU only, no network.
"""
from __future__ import annotations

import json
import typing
from pathlib import Path

import pytest

pytest.importorskip("torch")
pytest.importorskip("transformers")
pytest.importorskip("safetensors")

from aivo_ml.adapters import (
    ADAPTERS,
    ARCHITECTURE_FAMILIES,
    AdapterRefusal,
    UnreviewedArchitecture,
    adapter_for,
    parse_structured_output,
)

FIXTURES = Path(__file__).resolve().parent / "fixtures"
TINY_QWEN2 = FIXTURES / "tiny-qwen2"
TINY_LLAMA = FIXTURES / "tiny-llama31"
TINY_MISTRAL = FIXTURES / "tiny-mistral7b"


def _config(fixture: Path) -> dict:
    return json.loads((fixture / "config.json").read_text(encoding="utf-8"))


# ── Registry ──────────────────────────────────────────────────────────


class TestRegistry:
    def test_registry_is_closed_at_exactly_four_families(self):
        assert tuple(ADAPTERS) == ARCHITECTURE_FAMILIES
        assert len(ADAPTERS) == 4
        assert set(ADAPTERS) == {"qwen3_dense", "qwen2_5_dense", "llama_3_1", "mistral_7b"}

    def test_qwen_entries_share_class_but_are_distinct(self):
        q3, q25 = ADAPTERS["qwen3_dense"], ADAPTERS["qwen2_5_dense"]
        assert type(q3) is type(q25)
        assert q3 is not q25
        assert q3.expected_architectures == ("Qwen3ForCausalLM",)
        assert q25.expected_architectures == ("Qwen2ForCausalLM",)

    def test_every_adapter_family_matches_its_key(self):
        for family, adapter in ADAPTERS.items():
            assert adapter.family == family

    def test_unknown_family_fails_closed_as_keyerror(self):
        with pytest.raises(UnreviewedArchitecture) as exc_info:
            adapter_for("gpt_neox")
        assert isinstance(exc_info.value, KeyError)
        assert "no generic adapter" in str(exc_info.value)

    def test_no_generic_entry_exists(self):
        for name in ("generic", "any", "auto", "*"):
            assert name not in ADAPTERS

    def test_quantization_compat_is_honestly_empty(self):
        # Contract semantics: empty = none verified. Nothing is verified.
        for adapter in ADAPTERS.values():
            assert adapter.quantization_compat() == []


# ── Per-family config validation ──────────────────────────────────────


class TestConfigValidation:
    def test_qwen2_5_accepts_the_qwen2_fixture_config(self):
        assert ADAPTERS["qwen2_5_dense"].validate_config(_config(TINY_QWEN2)) == []

    def test_llama_accepts_the_llama_fixture_config(self):
        assert ADAPTERS["llama_3_1"].validate_config(_config(TINY_LLAMA)) == []

    def test_mistral_accepts_the_mistral_fixture_config(self):
        assert ADAPTERS["mistral_7b"].validate_config(_config(TINY_MISTRAL)) == []

    def test_qwen3_refuses_a_qwen2_config(self):
        issues = ADAPTERS["qwen3_dense"].validate_config(_config(TINY_QWEN2))
        assert any("Qwen2ForCausalLM" in issue for issue in issues)

    def test_qwen_refuses_a_llama_config(self):
        issues = ADAPTERS["qwen2_5_dense"].validate_config(_config(TINY_LLAMA))
        assert any("LlamaForCausalLM" in issue for issue in issues)

    def test_llama_refuses_a_qwen_config(self):
        issues = ADAPTERS["llama_3_1"].validate_config(_config(TINY_QWEN2))
        assert any("Qwen2ForCausalLM" in issue for issue in issues)

    def test_mistral_refuses_a_llama_config(self):
        issues = ADAPTERS["mistral_7b"].validate_config(_config(TINY_LLAMA))
        assert issues != []

    def test_rope_theta_out_of_range_is_an_issue(self):
        config = _config(TINY_LLAMA)
        config["rope_theta"] = -1.0
        issues = ADAPTERS["llama_3_1"].validate_config(config)
        assert any("rope" in issue for issue in issues)

    def test_context_beyond_family_ceiling_is_an_issue(self):
        config = _config(TINY_MISTRAL)
        config["max_position_embeddings"] = 10_000_000
        issues = ADAPTERS["mistral_7b"].validate_config(config)
        assert any("ceiling" in issue for issue in issues)

    def test_missing_architectures_field_is_an_issue(self):
        config = _config(TINY_QWEN2)
        del config["architectures"]
        issues = ADAPTERS["qwen2_5_dense"].validate_config(config)
        assert any("architectures" in issue for issue in issues)


class TestCandidateValidation:
    GOOD: typing.ClassVar[dict] = {
        "candidateId": "cand-1",
        "architectureFamily": "qwen2_5_dense",
        "modelType": "dense_causal_lm",
        "immutableRevision": "a" * 40,
        "contextLength": 256,
        "tokenizerRef": "hf:test/tiny@" + "a" * 40 + "#tokenizer",
    }

    def test_good_candidate_passes(self):
        assert ADAPTERS["qwen2_5_dense"].validate_candidate(dict(self.GOOD)) == []

    def test_family_mismatch_is_an_issue(self):
        issues = ADAPTERS["llama_3_1"].validate_candidate(dict(self.GOOD))
        assert any("architectureFamily" in issue for issue in issues)

    def test_moe_model_type_refused_by_dense_adapters(self):
        candidate = dict(self.GOOD, modelType="moe_causal_lm")
        issues = ADAPTERS["qwen2_5_dense"].validate_candidate(candidate)
        assert any("modelType" in issue for issue in issues)

    def test_branch_revision_refused(self):
        candidate = dict(self.GOOD, immutableRevision="main")
        issues = ADAPTERS["qwen2_5_dense"].validate_candidate(candidate)
        assert any("40-hex" in issue for issue in issues)


# ── Tokenizer + formatting (loadable fixture only) ────────────────────


class TestTokenizer:
    def test_loads_with_chat_template_and_special_tokens(self):
        tokenizer = ADAPTERS["qwen2_5_dense"].load_tokenizer(TINY_QWEN2)
        assert tokenizer.chat_template
        assert tokenizer.eos_token is not None

    def test_format_for_inference_appends_generation_prompt(self):
        adapter = ADAPTERS["qwen2_5_dense"]
        tokenizer = adapter.load_tokenizer(TINY_QWEN2)
        text = adapter.format_for_inference(tokenizer, [{"role": "user", "content": "hi"}])
        assert text.endswith("<|im_start|>assistant\n")

    def test_format_for_training_requires_messages(self):
        adapter = ADAPTERS["qwen2_5_dense"]
        tokenizer = adapter.load_tokenizer(TINY_QWEN2)
        with pytest.raises(AdapterRefusal):
            adapter.format_for_training(tokenizer, {"not_messages": []})

    def test_parse_structured_output_extracts_first_object(self):
        assert parse_structured_output('call: {"tool": "x", "args": {"a": 1}} done') == {
            "tool": "x",
            "args": {"a": 1},
        }
        assert parse_structured_output("no json here {broken") is None


# ── Export roundtrip ──────────────────────────────────────────────────


class TestExport:
    def test_export_is_safetensors_only_and_reload_is_fingerprint_identical(self, tmp_path):
        adapter = ADAPTERS["qwen2_5_dense"]
        model = adapter.load_model(TINY_QWEN2, "fp32")
        tokenizer = adapter.load_tokenizer(TINY_QWEN2)
        out = tmp_path / "export"
        written = adapter.export(model, tokenizer, out)
        assert any(name.endswith(".safetensors") for name in written)
        assert not any(name.endswith((".bin", ".pt", ".pkl", ".ckpt")) for name in written)

        reloaded = adapter.load_model(out, "fp32")
        assert adapter.weight_fingerprint(reloaded) == adapter.weight_fingerprint(model)

    def test_fp8_experimental_has_no_load_path(self):
        with pytest.raises(AdapterRefusal) as exc_info:
            ADAPTERS["qwen2_5_dense"].load_model(TINY_QWEN2, "fp8_experimental")
        assert any("fp8_experimental" in issue for issue in exc_info.value.issues)
