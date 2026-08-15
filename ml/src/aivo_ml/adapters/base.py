"""Reviewed per-architecture adapters — the Track A loading surface.

Python twin of the adapter-facing literals in
``@aivo/aivo-intelligence-contracts`` (src/educore-production.ts):
``ARCHITECTURE_FAMILIES`` is a CLOSED list — one reviewed adapter per
family, and deliberately NO generic "any architecture" adapter, because
an architecture nobody reviewed must not be loadable at all
(contract comment on ``ARCHITECTURE_FAMILIES``).

The adapter owns everything family-specific about handling a base:

* candidate/config validation (the ``architectures`` field must name the
  family's class — a Llama config presented to a Qwen adapter is an
  architecture-substitution attempt and is refused);
* offline snapshot verification — every byte on disk recomputed against
  the ``BaseModelSnapshot`` fileManifest and role digests, reusing the
  EXACT digest algorithm of :mod:`aivo_ml.acquisition.cache` so the
  verifier and the acquirer cannot drift;
* tokenizer/model loading with ``trust_remote_code=False`` ALWAYS (a
  module constant shared with acquisition policy, never a parameter) and
  ``local_files_only=True`` (loading NEVER reaches the network);
* chat-template formatting, structured-output parsing;
* a deterministic weight fingerprint (see :meth:`weight_fingerprint`);
* safetensors-only export.

This module is stdlib-importable: transformers / torch / safetensors are
imported lazily inside the methods that need them (house convention —
gate logic must not depend on the ability to train).

CPU-proof status (honest): every path here is exercised by tests on CPU
against the repo-owned tiny fixtures (random weights, toy scale) with no
network and no model downloads. Nothing has loaded a production-scale
base, because no base is approved.
"""
from __future__ import annotations

import hashlib
import json
import re
from abc import ABC
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.cache import (
    MANIFEST_FILENAME,
    build_manifest,
    canonicalize,
    sha256_file,
)
from aivo_ml.acquisition.policy import IMMUTABLE_REVISION_RE, TRUST_REMOTE_CODE

# ── Twin literals (educore-production.ts) ─────────────────────────────

#: Twin of ARCHITECTURE_FAMILIES. Closed; one reviewed adapter each.
ARCHITECTURE_FAMILIES: tuple[str, ...] = (
    "qwen3_dense",
    "qwen2_5_dense",
    "llama_3_1",
    "mistral_7b",
)

#: Twin of BASE_MODEL_TYPES. All four reviewed families are dense.
DENSE_MODEL_TYPE = "dense_causal_lm"

#: Precision mode → torch dtype attribute name. Twin of the loadable
#: subset of PRECISION_MODES: ``fp8_experimental`` is DELIBERATELY absent
#: (no reviewed fp8 load path exists; asking for it refuses, it does not
#: silently fall back).
PRECISION_TORCH_DTYPES: dict[str, str] = {
    "bf16": "bfloat16",
    "fp16_grad_scaled": "float16",
    "fp32": "float32",
}

_LAYER_INDEX_RE = re.compile(r"\.layers\.(\d+)\.")


class AdapterRefusal(RuntimeError):
    """An adapter refused to proceed. Carries the full issue list."""

    def __init__(self, issues: list[str]):
        super().__init__("adapter refusal: " + "; ".join(issues))
        self.issues = issues


class UnreviewedArchitecture(KeyError):
    """Fail-closed registry miss — there is no generic adapter by design."""

    def __init__(self, family: object):
        super().__init__(
            f"no reviewed adapter for architecture family {family!r}; "
            f"reviewed families are {list(ARCHITECTURE_FAMILIES)} and there is "
            "no generic adapter by design — an unreviewed architecture cannot load"
        )
        self.family = family


def house_digest(payload: Any) -> str:
    """House convention: ``sha256:`` + sha256(canonical sorted JSON)."""
    return "sha256:" + hashlib.sha256(canonicalize(payload).encode("utf-8")).hexdigest()


def snapshot_digests(directory: Path | str) -> dict[str, Any]:
    """Recompute snapshot-shaped digests from the bytes in ``directory``.

    Returns ``{"fileManifest", "weightsDigest", "tokenizerDigest",
    "configDigest"}`` computed with the SAME role classification and
    ordered-digest algorithm as the acquisition cache writer
    (:func:`aivo_ml.acquisition.cache.build_manifest`), by delegation —
    verifier and writer share one implementation, so they cannot drift.
    Role digests are ``None`` when the directory has no file of that role
    (config-only fixtures have no weights).
    """
    directory = Path(directory)
    rows: list[dict[str, Any]] = []
    for path in sorted(directory.rglob("*")):
        if path.is_file() and path.name != MANIFEST_FILENAME:
            rows.append(
                {
                    "path": path.relative_to(directory).as_posix(),
                    "sha256": sha256_file(path),
                    "byteSize": path.stat().st_size,
                }
            )
    manifest = build_manifest(
        files=rows, provider="local", revision="local", retrieved_at="", policy_digest=""
    )
    digests = manifest["digests"]
    return {
        "fileManifest": rows,
        "weightsDigest": digests["weightsDigest"],
        "tokenizerDigest": digests["tokenizerDigest"],
        "configDigest": digests["configDigest"],
    }


def parse_structured_output(text: str) -> dict[str, Any] | None:
    """First JSON object embedded in ``text``, or None.

    Fail-closed for callers: None means "no parseable structured output",
    never a guessed repair — a malformed tool call must not be executed.
    """
    decoder = json.JSONDecoder()
    for start, char in enumerate(text):
        if char != "{":
            continue
        try:
            value, _ = decoder.raw_decode(text, start)
        except ValueError:
            continue
        if isinstance(value, dict):
            return value
    return None


class ArchitectureAdapter(ABC):
    """One reviewed architecture family's loading contract.

    Subclasses set the family constants; the mechanics are shared because
    every reviewed family is a dense HF causal LM. The shared code is in
    the BASE on purpose: a new family still requires a new reviewed
    subclass and registry entry — there is no path that loads an
    architecture without one.
    """

    #: ARCHITECTURE_FAMILIES member this adapter serves.
    family: str
    #: Exact HF ``architectures`` class names acceptable for this family.
    expected_architectures: tuple[str, ...]
    #: Acceptable HF ``model_type`` values.
    expected_model_types: tuple[str, ...]
    #: Acceptable tokenizer class names (as resolved by AutoTokenizer).
    expected_tokenizer_classes: tuple[str, ...]
    #: Family sanity ceiling for context length (positions).
    max_context_length: int
    #: Family sanity range for rope theta, inclusive.
    rope_theta_range: tuple[float, float]

    # ── Validation ────────────────────────────────────────────────────

    def validate_candidate(self, candidate: dict[str, Any]) -> list[str]:
        """Issue-list validation of a BaseModelCandidate document."""
        issues: list[str] = []
        if not str(candidate.get("candidateId") or "").strip():
            issues.append("candidate: candidateId is required")
        family = candidate.get("architectureFamily")
        if family != self.family:
            issues.append(
                f"candidate: architectureFamily {family!r} does not match "
                f"this adapter's family {self.family!r}"
            )
        model_type = candidate.get("modelType")
        if model_type != DENSE_MODEL_TYPE:
            issues.append(
                f"candidate: modelType {model_type!r} unsupported — the "
                f"{self.family} adapter is reviewed for {DENSE_MODEL_TYPE!r} only"
            )
        revision = str(candidate.get("immutableRevision") or "")
        if not IMMUTABLE_REVISION_RE.match(revision):
            issues.append(
                f"candidate: immutableRevision {revision!r} is not a 40-hex "
                "commit sha — branches and tags are moving targets"
            )
        context = candidate.get("contextLength")
        if not isinstance(context, int) or context <= 0:
            issues.append(f"candidate: contextLength {context!r} must be a positive int")
        elif context > self.max_context_length:
            issues.append(
                f"candidate: contextLength {context} exceeds the {self.family} "
                f"family ceiling {self.max_context_length}"
            )
        if not str(candidate.get("tokenizerRef") or "").strip():
            issues.append("candidate: tokenizerRef is required")
        return issues

    def validate_config(self, config: dict[str, Any]) -> list[str]:
        """Issue-list validation of an on-disk ``config.json`` document.

        The ``architectures`` field MUST name this family's class — this
        is the architecture-substitution refusal (a Llama config under a
        Qwen adapter, or vice versa, never loads).
        """
        issues: list[str] = []
        architectures = config.get("architectures")
        if not isinstance(architectures, list) or len(architectures) != 1:
            issues.append(
                f"config: architectures must be a single-entry list, got {architectures!r}"
            )
        elif architectures[0] not in self.expected_architectures:
            issues.append(
                f"config: architecture {architectures[0]!r} does not match the "
                f"{self.family} family (expected one of {list(self.expected_architectures)})"
            )
        model_type = config.get("model_type")
        if model_type not in self.expected_model_types:
            issues.append(
                f"config: model_type {model_type!r} does not match the {self.family} "
                f"family (expected one of {list(self.expected_model_types)})"
            )
        positions = config.get("max_position_embeddings")
        if not isinstance(positions, int) or positions <= 0:
            issues.append(
                f"config: max_position_embeddings {positions!r} must be a positive int"
            )
        elif positions > self.max_context_length:
            issues.append(
                f"config: max_position_embeddings {positions} exceeds the "
                f"{self.family} family ceiling {self.max_context_length}"
            )
        theta = config.get("rope_theta")
        if theta is None and isinstance(config.get("rope_parameters"), dict):
            theta = config["rope_parameters"].get("rope_theta")
        low, high = self.rope_theta_range
        if not isinstance(theta, int | float) or not low <= float(theta) <= high:
            issues.append(
                f"config: rope theta {theta!r} outside the {self.family} sanity "
                f"range [{low}, {high}]"
            )
        vocab = config.get("vocab_size")
        if not isinstance(vocab, int) or vocab <= 0:
            issues.append(f"config: vocab_size {vocab!r} must be a positive int")
        return issues

    def verify_snapshot(self, snapshot_dir: Path | str, snapshot: dict[str, Any]) -> list[str]:
        """Recompute every digest from local bytes vs the snapshot record.

        Checks, all reported at once (issue-list convention):
        per-file sha256 + byteSize for every ``fileManifest`` row, no
        unmanifested strays, and the three role digests (weightsDigest
        over the ORDERED weight files, tokenizerDigest, configDigest)
        recomputed with the acquisition cache's own algorithm. Any
        mismatch is an issue — a tampered byte cannot load.
        """
        directory = Path(snapshot_dir)
        issues: list[str] = []
        rows = snapshot.get("fileManifest")
        if not isinstance(rows, list) or not rows:
            return ["snapshot: fileManifest is missing or empty"]
        seen: set[str] = set()
        for row in rows:
            rel = str(row.get("path") or "")
            seen.add(rel)
            if not rel or rel.startswith("/") or ".." in rel.split("/"):
                issues.append(f"snapshot: unsafe fileManifest path {rel!r}")
                continue
            path = directory / rel
            if not path.is_file():
                issues.append(f"snapshot: manifested file missing on disk: {rel}")
                continue
            size = path.stat().st_size
            if size != row.get("byteSize"):
                issues.append(
                    f"snapshot: byte-size mismatch for {rel}: {size} != {row.get('byteSize')}"
                )
            if sha256_file(path) != row.get("sha256"):
                issues.append(f"snapshot: sha256 mismatch for {rel} — bytes were altered")
        for path in sorted(directory.rglob("*")):
            if path.is_file() and path.name != MANIFEST_FILENAME:
                rel = path.relative_to(directory).as_posix()
                if rel not in seen:
                    issues.append(f"snapshot: unmanifested stray file on disk: {rel}")
        local = snapshot_digests(directory)
        for key in ("weightsDigest", "tokenizerDigest", "configDigest"):
            if local[key] != snapshot.get(key):
                issues.append(
                    f"snapshot: {key} mismatch — recomputed {local[key]!r} != "
                    f"recorded {snapshot.get(key)!r}"
                )
        return issues

    # ── Loading (lazy heavy imports; never remote code, never network) ─

    def load_tokenizer(self, directory: Path | str) -> Any:
        """Load the tokenizer with ``trust_remote_code=False`` ALWAYS.

        Refuses (AdapterRefusal, full issue list) when the chat template
        is absent, required special tokens are missing, or the resolved
        tokenizer class is not one this family review expects.
        """
        from transformers import AutoTokenizer  # lazy heavy import

        tokenizer = AutoTokenizer.from_pretrained(
            str(directory),
            trust_remote_code=TRUST_REMOTE_CODE,
            local_files_only=True,
        )
        issues: list[str] = []
        if not getattr(tokenizer, "chat_template", None):
            issues.append("tokenizer: chat template absent — cannot format conversations")
        if tokenizer.eos_token is None:
            issues.append("tokenizer: eos_token missing")
        if tokenizer.pad_token is None:
            issues.append("tokenizer: pad_token missing")
        name = type(tokenizer).__name__
        if name not in self.expected_tokenizer_classes:
            issues.append(
                f"tokenizer: class {name!r} not reviewed for the {self.family} "
                f"family (expected one of {list(self.expected_tokenizer_classes)})"
            )
        if issues:
            raise AdapterRefusal(issues)
        return tokenizer

    def load_model(self, directory: Path | str, precision: str) -> Any:
        """Load weights with ``trust_remote_code=False``, local files only.

        ``precision`` maps through :data:`PRECISION_TORCH_DTYPES`; an
        unmapped mode (including ``fp8_experimental``) refuses. The dtype
        is applied by casting after the local load — one code path across
        transformers 4.x (``torch_dtype=``) and 5.x (``dtype=``) kwarg
        generations, with identical resulting tensors.
        """
        dtype_name = PRECISION_TORCH_DTYPES.get(precision)
        if dtype_name is None:
            raise AdapterRefusal(
                [
                    f"precision {precision!r} has no reviewed load path "
                    f"(loadable: {sorted(PRECISION_TORCH_DTYPES)})"
                ]
            )
        import torch  # lazy heavy import
        from transformers import AutoModelForCausalLM  # lazy heavy import

        model = AutoModelForCausalLM.from_pretrained(
            str(directory),
            trust_remote_code=TRUST_REMOTE_CODE,
            local_files_only=True,
        )
        dtype = getattr(torch, dtype_name)
        if model.dtype != dtype:
            model = model.to(dtype)
        model.eval()
        return model

    def validate_context_length(self, model: Any, expected: int) -> list[str]:
        """The model's positional capacity must cover the claimed context."""
        got = getattr(model.config, "max_position_embeddings", None)
        if not isinstance(got, int):
            return [f"context: model config has no max_position_embeddings (got {got!r})"]
        if got < expected:
            return [
                f"context: model supports {got} positions, candidate claims {expected}"
            ]
        return []

    # ── Formatting ────────────────────────────────────────────────────

    def format_for_training(self, tokenizer: Any, example: dict[str, Any]) -> str:
        """Render one training example's messages via the chat template."""
        messages = example.get("messages")
        if not isinstance(messages, list) or not messages:
            raise AdapterRefusal(["example: messages list is required for formatting"])
        return tokenizer.apply_chat_template(messages, tokenize=False)

    def format_for_inference(self, tokenizer: Any, messages: list[dict[str, Any]]) -> str:
        """Render a conversation plus the generation prompt."""
        return tokenizer.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True
        )

    def parse_structured_output(self, text: str) -> dict[str, Any] | None:
        return parse_structured_output(text)

    # ── Identity ──────────────────────────────────────────────────────

    def fingerprint_parameter_names(self, state_keys: list[str]) -> list[str]:
        """The DETERMINISTIC parameter sample the fingerprint hashes.

        Documented order: token embedding, first-layer ``q_proj`` weight,
        last-layer ``q_proj`` weight, ``lm_head`` weight (when present as
        a state-dict entry). Chosen because these exist in every reviewed
        dense family, cover input/attention/output surfaces, and are
        cheap at any scale — a fingerprint never needs the full weights.
        """
        names: list[str] = []
        embeds = sorted(k for k in state_keys if k.endswith("embed_tokens.weight"))
        names.extend(embeds[:1])
        q_projs = sorted(
            (k for k in state_keys if k.endswith("self_attn.q_proj.weight")),
            key=lambda k: int(_LAYER_INDEX_RE.search(k).group(1))  # type: ignore[union-attr]
            if _LAYER_INDEX_RE.search(k)
            else -1,
        )
        if q_projs:
            names.append(q_projs[0])
            if q_projs[-1] != q_projs[0]:
                names.append(q_projs[-1])
        if "lm_head.weight" in state_keys:
            names.append("lm_head.weight")
        return names

    def weight_fingerprint(self, model: Any) -> str:
        """sha256 over sorted (name, tensor-bytes) of the documented sample.

        Deterministic: same weights at the same precision always produce
        the same fingerprint; a from-config random init practically never
        does. The hash covers name, dtype, shape and raw little-endian
        tensor bytes, so it is precision-specific by design (a bf16 load
        and an fp32 load of the same base are different artifacts).
        """
        import torch  # lazy heavy import

        state = model.state_dict()
        names = self.fingerprint_parameter_names(list(state.keys()))
        if not names:
            raise AdapterRefusal(
                ["fingerprint: no sampled parameters found — unrecognized state dict"]
            )
        digest = hashlib.sha256()
        for name in names:  # documented deterministic order
            tensor = state[name].detach().to("cpu").contiguous()
            digest.update(name.encode("utf-8"))
            digest.update(str(tensor.dtype).encode("utf-8"))
            digest.update(json.dumps(list(tensor.shape)).encode("utf-8"))
            digest.update(tensor.reshape(-1).view(torch.uint8).numpy().tobytes())
        return "sha256:" + digest.hexdigest()

    # ── Export ────────────────────────────────────────────────────────

    def export(self, model: Any, tokenizer: Any, out_dir: Path | str) -> list[str]:
        """Write model + tokenizer to ``out_dir``, safetensors ONLY.

        Refuses (post-write check) if any pickle-family file appears or
        no ``.safetensors`` weights were produced — the export gate
        matches acquisition's weight-format posture.
        """
        out = Path(out_dir)
        out.mkdir(parents=True, exist_ok=True)
        model.save_pretrained(str(out), safe_serialization=True)
        tokenizer.save_pretrained(str(out))
        written = sorted(p.relative_to(out).as_posix() for p in out.rglob("*") if p.is_file())
        issues: list[str] = []
        pickled = [
            name
            for name in written
            if name.endswith((".bin", ".pt", ".pth", ".pkl", ".ckpt"))
        ]
        if pickled:
            issues.append(f"export: pickle-family files written: {pickled} — refused")
        if not any(name.endswith(".safetensors") for name in written):
            issues.append("export: no .safetensors weights were written")
        if issues:
            raise AdapterRefusal(issues)
        return written

    def quantization_compat(self) -> list[str]:
        """Quantization methods VERIFIED compatible for this family.

        Empty per contract semantics (``quantizationCompatible``: empty =
        none verified). Honest: no quantization method has been verified
        against any real base of this family — only the toy-scale int8
        path in ``training/quantize.py`` exists, on the house model, which
        proves nothing about these architectures.
        """
        return []
