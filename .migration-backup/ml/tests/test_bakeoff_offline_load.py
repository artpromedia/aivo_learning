"""CC-29 — offline load verification with sockets disabled and remote code
off, on a TINY synthetic safetensors model (CPU). The structural loader is
what CI can prove; the transformers loader reports BLOCKED_REAL_ENV here
and never upgrades. Real candidates are BLOCKED_REAL_ENV (Pod only)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest
from safetensors.numpy import save_file
from tokenizers import Tokenizer, models, pre_tokenizers, trainers

from aivo_ml.acquisition.cache import thaw_snapshot
from aivo_ml.acquisition.offline_load import (
    _run_harness,
    verify_offline_load,
    verify_offline_load_full,
    verify_offline_load_structural,
)
from aivo_ml.acquisition.policy import AcquisitionPolicy
from aivo_ml.acquisition.providers import LocalDirProvider
from aivo_ml.acquisition.service import acquire

ML_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ML_ROOT / "scripts" / "acquire_base_model.py"
REVISION = "d" * 40
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-cc29-offline"}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)


def _tiny_tokenizer(path: Path) -> None:
    tokenizer = Tokenizer(models.BPE(unk_token="[UNK]"))
    tokenizer.pre_tokenizer = pre_tokenizers.Whitespace()
    trainer = trainers.BpeTrainer(vocab_size=64, special_tokens=["[UNK]", "[PAD]", "[EOS]"])
    tokenizer.train_from_iterator(
        ["aivo offline load probe", "two plus two equals four", "hint only never the answer"],
        trainer,
    )
    tokenizer.save(str(path))


def make_tiny_llama_repo(root: Path, revision=REVISION, sharded=True) -> Path:
    """A llama-shaped 2-layer model (hidden 8) in HF layout, sharded with an index."""
    repo = root / "Acme" / "TinyLlama" / revision
    repo.mkdir(parents=True)
    (repo / "config.json").write_text(
        json.dumps(
            {
                "architectures": ["LlamaForCausalLM"],
                "model_type": "llama",
                "hidden_size": 8,
                "intermediate_size": 16,
                "num_hidden_layers": 2,
                "num_attention_heads": 2,
                "num_key_value_heads": 1,
                "vocab_size": 64,
                "max_position_embeddings": 64,
                "torch_dtype": "float16",
            }
        )
    )
    (repo / "tokenizer_config.json").write_text(
        json.dumps({"tokenizer_class": "PreTrainedTokenizerFast"})
    )
    _tiny_tokenizer(repo / "tokenizer.json")
    (repo / "generation_config.json").write_text(json.dumps({"max_new_tokens": 4}))
    (repo / "README.md").write_text("---\nlicense: apache-2.0\n---\n# tiny llama (synthetic)\n")
    (repo / "LICENSE").write_text("Apache License 2.0 (synthetic fixture text)\n")
    rng = np.random.default_rng(7)

    def tensor(*shape):
        return rng.standard_normal(shape).astype(np.float16)

    tensors = {"model.embed_tokens.weight": tensor(64, 8), "lm_head.weight": tensor(64, 8)}
    for layer in range(2):
        prefix = f"model.layers.{layer}"
        tensors[f"{prefix}.self_attn.q_proj.weight"] = tensor(8, 8)
        tensors[f"{prefix}.self_attn.k_proj.weight"] = tensor(4, 8)
        tensors[f"{prefix}.self_attn.v_proj.weight"] = tensor(4, 8)
        tensors[f"{prefix}.self_attn.o_proj.weight"] = tensor(8, 8)
        tensors[f"{prefix}.mlp.gate_proj.weight"] = tensor(16, 8)
        tensors[f"{prefix}.mlp.up_proj.weight"] = tensor(16, 8)
        tensors[f"{prefix}.mlp.down_proj.weight"] = tensor(8, 16)
        tensors[f"{prefix}.input_layernorm.weight"] = tensor(8)
    if sharded:
        names = sorted(tensors)
        half = len(names) // 2
        shards = {
            "model-00001-of-00002.safetensors": {n: tensors[n] for n in names[:half]},
            "model-00002-of-00002.safetensors": {n: tensors[n] for n in names[half:]},
        }
        weight_map = {}
        for shard, group in shards.items():
            save_file(group, str(repo / shard))
            for n in group:
                weight_map[n] = shard
        (repo / "model.safetensors.index.json").write_text(
            json.dumps(
                {
                    "metadata": {"total_size": sum(t.nbytes for t in tensors.values())},
                    "weight_map": weight_map,
                }
            )
        )
    else:
        save_file(tensors, str(repo / "model.safetensors"))
    return repo


def acquire_tiny(tmp_path: Path, sharded=True) -> Path:
    make_tiny_llama_repo(tmp_path / "repos", sharded=sharded)
    acquire(
        {"candidateSlug": "tiny-llama", "provider": "huggingface", "modelRef": "hf:Acme/TinyLlama"},
        LocalDirProvider(tmp_path / "repos"),
        AcquisitionPolicy(),
        tmp_path / "cache",
        revision=REVISION,
    )
    return tmp_path / "cache" / "models" / "huggingface" / "Acme" / "TinyLlama" / REVISION


def _has_transformers() -> bool:
    try:
        import transformers  # noqa: F401

        return True
    except ImportError:
        return False


# ── Positive path: the synthetic snapshot loads with the network refused ──


def test_structural_offline_load_passes_on_the_synthetic_snapshot(tmp_path):
    snap = acquire_tiny(tmp_path)
    result = verify_offline_load_structural(snap)
    assert result.outcome == "PASS", result.error
    assert result.loader == "structural"
    assert result.network_probe == "refused"
    assert "network:refused" in result.steps
    assert "config:llama" in result.steps
    assert any(s.startswith("tokenizer:tokenizers:") for s in result.steps)
    assert "weights:safetensors:18-tensors:2-shards" in result.steps
    assert any(s.startswith("manifest:verified:") for s in result.steps)
    assert result.details["tensorsLoaded"] == 18 and result.details["modelType"] == "llama"
    assert "tokenizers" in result.versions and "safetensors" in result.versions
    doc = result.to_dict()
    assert doc["socketsDisabled"] is True and doc["remoteCodeAllowed"] is False


def test_unsharded_snapshot_loads_too(tmp_path):
    snap = acquire_tiny(tmp_path, sharded=False)
    result = verify_offline_load_structural(snap)
    assert result.outcome == "PASS", result.error
    assert "weights:safetensors:18-tensors:1-shards" in result.steps


def test_transformers_loader_is_blocked_here_or_runs_honestly(tmp_path):
    snap = acquire_tiny(tmp_path)
    result = verify_offline_load(snap, load_weights=True)
    if _has_transformers():
        assert result.outcome in ("PASS", "FAIL")
    else:
        assert result.outcome == "BLOCKED_REAL_ENV"
        assert "transformers not installed" in (result.error or "")
    assert result.network_probe == "refused"


def test_full_report_never_upgrades_a_blocked_loader_to_pass(tmp_path):
    snap = acquire_tiny(tmp_path)
    doc = verify_offline_load_full(snap, load_weights=True)
    assert doc["structural"]["outcome"] == "PASS"
    if _has_transformers():
        assert doc["outcome"] in ("PASS", "FAIL")
    else:
        assert doc["transformers"]["outcome"] == "BLOCKED_REAL_ENV"
        assert doc["outcome"] == "BLOCKED_REAL_ENV"
    # The snapshot is named by its identity, never by the host path.
    assert doc["snapshotDir"] == f"<snapshot-root>/Acme/TinyLlama/{REVISION}"
    assert str(tmp_path) not in json.dumps(doc)


# ── Negative / tamper paths ───────────────────────────────────────────


def test_pickle_beside_the_weights_fails_the_structural_load(tmp_path):
    snap = acquire_tiny(tmp_path)
    thaw_snapshot(snap)
    (snap / "pytorch_model.bin").write_bytes(b"\x80\x04not-a-weight")
    result = verify_offline_load_structural(snap)
    assert result.outcome == "FAIL"
    assert "forbidden-file-present:pytorch_model.bin" in (result.error or "")


def test_remote_code_hook_fails_the_structural_load(tmp_path):
    snap = acquire_tiny(tmp_path)
    thaw_snapshot(snap)
    config = json.loads((snap / "config.json").read_text())
    config["auto_map"] = {"AutoModel": "modeling_tiny.TinyModel"}
    os.chmod(snap / "config.json", 0o644)
    (snap / "config.json").write_text(json.dumps(config))
    result = verify_offline_load_structural(snap)
    assert result.outcome == "FAIL"
    assert "remote-code-required:config.json" in (result.error or "")


def test_tampered_shard_fails_the_structural_load(tmp_path):
    snap = acquire_tiny(tmp_path)
    thaw_snapshot(snap)
    shard = snap / "model-00002-of-00002.safetensors"
    os.chmod(shard, 0o644)
    data = bytearray(shard.read_bytes())
    data[-1] ^= 0xFF
    shard.write_bytes(bytes(data))
    result = verify_offline_load_structural(snap)
    assert result.outcome == "FAIL"
    assert "manifest-digest-mismatch:model-00002-of-00002.safetensors" in (result.error or "")


def test_index_that_names_a_missing_tensor_fails(tmp_path):
    snap = acquire_tiny(tmp_path)
    thaw_snapshot(snap)
    index_path = snap / "model.safetensors.index.json"
    os.chmod(index_path, 0o644)
    index = json.loads(index_path.read_text())
    index["weight_map"]["model.layers.9.self_attn.q_proj.weight"] = (
        "model-00001-of-00002.safetensors"
    )
    index_path.write_text(json.dumps(index))
    result = verify_offline_load_structural(snap)
    assert result.outcome == "FAIL"
    assert "index-tensor-mismatch:missing=1" in (result.error or "")


def test_symlinked_file_in_the_snapshot_fails(tmp_path):
    snap = acquire_tiny(tmp_path)
    thaw_snapshot(snap)
    (snap / "NOTICE.txt").symlink_to(snap / "LICENSE")
    result = verify_offline_load_structural(snap)
    assert result.outcome == "FAIL"
    assert "symlink-refused:NOTICE.txt" in (result.error or "")


def test_a_harness_whose_network_probe_did_not_refuse_is_never_a_pass():
    harness = 'import json; print(json.dumps({"outcome": "PASS", "steps": ["config:x"], "error": None, "networkProbe": "socket-not-refused"}))'
    result = _run_harness(harness, ["/nonexistent"], 30.0, "structural")
    assert result.outcome == "FAIL"
    crash = _run_harness("import sys; sys.exit(3)", ["/nonexistent"], 30.0, "structural")
    assert crash.outcome == "FAIL" and "harness produced no result" in (crash.error or "")


def test_network_attempts_inside_the_harness_are_refused(tmp_path):
    """Prove the stub is live: a harness that tries to open a socket after
    the prologue fails, and is reported as FAIL with the refusal text."""
    from aivo_ml.acquisition.offline_load import _PROLOGUE

    harness = _PROLOGUE + (
        "\ntry:\n    import urllib.request\n    urllib.request.urlopen('https://huggingface.co', timeout=5)\n"
        "    result['outcome'] = 'PASS'\nexcept Exception as exc:\n    result['outcome'] = 'FAIL'\n"
        "    result['error'] = type(exc).__name__ + ': ' + str(exc)[:200]\nprint(json.dumps(result))\n"
    )
    result = _run_harness(harness, [str(tmp_path)], 60.0, "structural")
    assert result.outcome == "FAIL"
    assert "outbound network is disabled" in (result.error or "")
    assert result.network_probe == "refused"


# ── CLI ───────────────────────────────────────────────────────────────


def test_cli_verify_offline_full_writes_both_loaders(tmp_path):
    snap = acquire_tiny(tmp_path)
    out = tmp_path / "offline-load.json"
    proc = subprocess.run(
        [
            sys.executable,
            str(SCRIPT),
            "verify-offline",
            "--cache-dir",
            str(snap),
            "--load-weights",
            "--full",
            "--out",
            str(out),
        ],
        capture_output=True,
        text=True,
        timeout=300,
        check=False,
    )
    doc = json.loads(out.read_text())
    assert doc["structural"]["outcome"] == "PASS"
    assert str(tmp_path) not in out.read_text()
    if _has_transformers():
        assert proc.returncode in (0, 1)
    else:
        assert proc.returncode == 1  # BLOCKED_REAL_ENV is never exit 0
        assert doc["outcome"] == "BLOCKED_REAL_ENV"
