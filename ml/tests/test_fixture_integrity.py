"""Repo-owned tiny fixture integrity (EduCore production, PR-CI rule).

PR CI never downloads production candidates; it loads the fixtures under
``tests/fixtures/`` instead. These tests pin that surface:

* every fixture byte matches the content-addressed pin in
  ``fixtures_manifest.json`` (path / sha256 / byteSize per file, house
  digest per fixture) — and no unmanifested file hides in the tree;
* the config-only fixtures really carry NO weights;
* ``tiny-qwen2`` round-trips: AutoModel + AutoTokenizer load from disk,
  the chat template applies, forward runs, and 4 greedy tokens decode
  deterministically on CPU (the weights are random — determinism, never
  capability, is the claim);
* the whole tree stays under 1 MB;
* the generator script is idempotent: two runs yield identical bytes.

The digest helper is deliberately REIMPLEMENTED here rather than imported
from the generator, so the pin does not share code with the thing it pins.
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

ML_DIR = Path(__file__).resolve().parents[1]
FIXTURES_DIR = ML_DIR / "tests" / "fixtures"
MANIFEST_PATH = FIXTURES_DIR / "fixtures_manifest.json"
GENERATOR = ML_DIR / "scripts" / "generate_tiny_fixture.py"
TINY_QWEN2 = FIXTURES_DIR / "tiny-qwen2"

EXPECTED_FIXTURES = ("tiny-llama31", "tiny-mistral7b", "tiny-qwen2")
CONFIG_ONLY_FIXTURES = ("tiny-llama31", "tiny-mistral7b")
SIZE_CEILING_BYTES = 1_048_576  # 1 MB, hard guard

WEIGHT_SUFFIXES = (".safetensors", ".bin", ".pt", ".pth", ".gguf", ".ckpt")


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _house_digest(payload: object) -> str:
    """House convention: "sha256:" + sha256(canonical sorted JSON)."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


@pytest.fixture(scope="module")
def manifest() -> dict:
    assert MANIFEST_PATH.is_file(), (
        "fixtures_manifest.json missing — run scripts/generate_tiny_fixture.py"
    )
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


# ── Manifest pins the bytes ────────────────────────────────────────────

def test_manifest_names_exactly_the_expected_fixtures(manifest):
    assert tuple(sorted(manifest["fixtures"])) == EXPECTED_FIXTURES


def test_every_manifested_file_matches_recomputed_digest(manifest):
    problems: list[str] = []
    for name, entry in manifest["fixtures"].items():
        for row in entry["files"]:
            path = FIXTURES_DIR / row["path"]
            if not path.is_file():
                problems.append(f"{row['path']}: missing")
                continue
            if path.stat().st_size != row["byteSize"]:
                problems.append(f"{row['path']}: byteSize drifted")
            if _sha256(path) != row["sha256"]:
                problems.append(f"{row['path']}: sha256 drifted")
        if _house_digest(entry["files"]) != entry["digest"]:
            problems.append(f"{name}: fixture digest drifted")
        if sum(r["byteSize"] for r in entry["files"]) != entry["totalBytes"]:
            problems.append(f"{name}: totalBytes drifted")
    assert problems == []


def test_no_unmanifested_files_in_fixture_tree(manifest):
    manifested = {
        row["path"]
        for entry in manifest["fixtures"].values()
        for row in entry["files"]
    }
    on_disk = {
        str(p.relative_to(FIXTURES_DIR))
        for p in FIXTURES_DIR.rglob("*")
        if p.is_file() and p != MANIFEST_PATH and "__pycache__" not in p.parts
    }
    assert on_disk == manifested


def test_config_only_fixtures_carry_no_weights(manifest):
    for name in CONFIG_ONLY_FIXTURES:
        for row in manifest["fixtures"][name]["files"]:
            assert not row["path"].endswith(WEIGHT_SUFFIXES), (
                f"{name} must stay config-only, found {row['path']}"
            )


def test_total_size_under_one_megabyte(manifest):
    recomputed = sum(
        e["totalBytes"] for e in manifest["fixtures"].values()
    )
    assert recomputed == manifest["totalBytes"]
    assert manifest["totalBytes"] < SIZE_CEILING_BYTES


# ── tiny-qwen2 round-trip (needs the adaptation stack) ─────────────────

def test_tiny_qwen2_loads_and_generates_greedily():
    """Load from disk, apply the chat template, forward, 4 greedy tokens.

    Deterministic means: two identical greedy calls agree token-for-token
    on this CPU. Token VALUES are not pinned across torch/transformers
    versions — the weights are random and argmax ties near float noise
    would make such a pin dishonest.
    """
    torch = pytest.importorskip("torch")
    transformers = pytest.importorskip("transformers")

    tokenizer = transformers.AutoTokenizer.from_pretrained(str(TINY_QWEN2))
    assert len(tokenizer) == 512
    messages = [{"role": "user", "content": "What is 2 + 2?"}]
    text = tokenizer.apply_chat_template(
        messages, tokenize=False, add_generation_prompt=True
    )
    assert text.startswith("<|im_start|>user\n")
    assert text.endswith("<|im_end|>\n<|im_start|>assistant\n")
    ids = tokenizer(text, return_tensors="pt")["input_ids"]
    assert tokenizer.decode(ids[0]) == text  # tokenizer round-trip

    model = transformers.AutoModelForCausalLM.from_pretrained(str(TINY_QWEN2))
    model.eval()
    with torch.no_grad():
        logits = model(ids).logits
    assert tuple(logits.shape) == (1, ids.shape[1], 512)

    first = model.generate(
        ids, max_new_tokens=4, do_sample=False, eos_token_id=None
    )
    second = model.generate(
        ids, max_new_tokens=4, do_sample=False, eos_token_id=None
    )
    assert first.shape[1] == ids.shape[1] + 4
    assert first.tolist() == second.tolist()
    new_tokens = first[0, ids.shape[1]:]
    assert all(0 <= t < 512 for t in new_tokens.tolist())
    assert isinstance(tokenizer.decode(new_tokens), str)


# ── Generator idempotency ──────────────────────────────────────────────

def _run_generator(out_dir: Path) -> None:
    env = dict(os.environ, HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
    subprocess.run(
        [sys.executable, str(GENERATOR), "--out", str(out_dir)],
        check=True, capture_output=True, env=env, cwd=str(ML_DIR),
    )


def _tree_bytes(root: Path) -> dict[str, bytes]:
    return {
        str(p.relative_to(root)): p.read_bytes()
        for p in root.rglob("*")
        if p.is_file()
    }


def test_generator_is_idempotent(tmp_path):
    """Two runs of the generator yield byte-identical trees (no wall clock,
    no RNG state leakage — determinism from the fixed seed only)."""
    pytest.importorskip("torch")
    pytest.importorskip("transformers")
    first_dir, second_dir = tmp_path / "a", tmp_path / "b"
    _run_generator(first_dir)
    _run_generator(second_dir)
    first, second = _tree_bytes(first_dir), _tree_bytes(second_dir)
    assert sorted(first) == sorted(second)
    differing = [k for k in first if first[k] != second[k]]
    assert differing == []
