#!/usr/bin/env python3
"""Measure adaptation compatibility of ONE recipe on ONE exact snapshot (C06).

The ONLY producer of ``aivo.adaptation-compatibility-receipt/1``. On a real
GPU host it:

  1. verifies the snapshot directory against its signed document
     (:func:`aivo_ml.training.snapshot_binding.verify_snapshot_binding`);
  2. loads the exact snapshot under the recipe's loader options and applies
     every recipe option, reading each back (``apply_recipe``);
  3. attaches PEFT on the verified target modules;
  4. runs ONE forward/backward on one synthetic batch (random token ids
     inside the tokenizer's range — never learner text) and records the
     measured peak VRAM;
  5. saves the PEFT adapter to a scratch directory, reloads it with
     ``PeftModel.from_pretrained`` and compares the trainable state
     digests (checkpoint/reload proof);
  6. hashes the frozen base before and after (frozen-base digest);
  7. signs the receipt with the training keyring
     (``AIVO_TRAINING_RECEIPT_KEY_V<N>``).

Without torch / transformers / peft / CUDA the outcome is
``blocked_real_env`` (exit 2) with an UNSIGNED blocked record that names
the exact command to run on the Pod; nothing is fabricated. An
``incompatible`` measurement (a load, forward, backward or reload that
fails) is written as a signed ``incompatible`` receipt (exit 1) — that too
is evidence. Only a ``compatible`` receipt for the SAME recipe id/version,
weights digest and hardware profile satisfies the recipe
(``aivo_ml.training.recipe.compatibility_issues``).

    python3 ml/scripts/probe_adaptation_compatibility.py \\
        --recipe-file ml/configs/recipes/qwen3_5_moe-fp8-a100-80gb.json \\
        --snapshot /workspace/model-cache/models/huggingface/Qwen/Qwen3.5-35B-A3B-FP8/<rev> \\
        --snapshot-doc ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json \\
        --out ml/approvals/adaptation-compatibility/qwen3_5_moe-fp8-a100-80gb.json

Exit codes: 0 compatible · 1 incompatible / refused · 2 blocked_real_env.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import platform
import sys
import tempfile
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.service import (  # noqa: E402
    acquiring_build_sha,
    acquiring_container_digest,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402
from aivo_ml.training.recipe import (  # noqa: E402
    RecipeFramework,
    TrainingRecipe,
    apply_recipe,
    build_compatibility_receipt,
    load_recipe,
)
from aivo_ml.training.snapshot_binding import verify_snapshot_binding  # noqa: E402

SIGNER = "ml/scripts/probe_adaptation_compatibility.py"
EXIT = {"compatible": 0, "incompatible": 1, "refused": 1, "blocked_real_env": 2}


def _environment() -> dict[str, Any]:
    record: dict[str, Any] = {
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "codeCommit": acquiring_build_sha(),
        "containerDigest": acquiring_container_digest(),
        "torch": None,
        "transformers": None,
        "peft": None,
        "cudaVersion": None,
    }
    for name in ("torch", "transformers", "peft"):
        try:
            module = __import__(name)
        except ImportError:
            continue
        record[name] = getattr(module, "__version__", "unknown")
        if name == "torch":
            record["cudaVersion"] = getattr(module.version, "cuda", None)
    return record


def _write(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def _blocked(recipe: TrainingRecipe, reason: str, argv_hint: str) -> dict[str, Any]:
    """An UNSIGNED blocked record: not a receipt, never satisfies a recipe."""
    return {
        "kind": "aivo.adaptation-compatibility-probe-blocked/1",
        "recipeId": recipe.recipe_id,
        "recipeVersion": recipe.version,
        "outcome": "blocked_real_env",
        "reason": reason,
        "environment": _environment(),
        "operatorCommand": argv_hint,
        "signature": None,
    }


def _trainable_digest(model: Any) -> str:
    digest = hashlib.sha256()
    for name, parameter in sorted(model.named_parameters(), key=lambda kv: kv[0]):
        if parameter.requires_grad:
            digest.update(name.encode("utf-8"))
            digest.update(parameter.detach().to("cpu").contiguous().view(-1).numpy().tobytes())
    return "sha256:" + digest.hexdigest()


def probe(
    recipe: TrainingRecipe,
    snapshot_dir: Path,
    snapshot_document: dict[str, Any],
    sequence_length: int,
    keyring: Any,
) -> tuple[str, dict[str, Any]]:
    """(outcome, document). Every measurement here is read from the device."""
    argv_hint = (
        "python3 ml/scripts/probe_adaptation_compatibility.py --recipe-file <recipe> "
        "--snapshot <dir> --snapshot-doc <00-snapshot.json> --out <receipt> (on the qualified Pod)"
    )
    try:
        import peft
        import torch
        import transformers
        from peft import LoraConfig, PeftModel, get_peft_model
        from transformers import AutoTokenizer, BitsAndBytesConfig
    except ImportError as exc:
        return "blocked_real_env", _blocked(
            recipe, f"dependency-unavailable:{exc.name or exc}", argv_hint
        )
    if not torch.cuda.is_available():
        return "blocked_real_env", _blocked(recipe, "no-cuda-device", argv_hint)
    if keyring is None:
        return "blocked_real_env", _blocked(
            recipe, "no-signing-key: AIVO_TRAINING_RECEIPT_KEY_V<N> is not configured", argv_hint
        )

    from aivo_ml.training.adapter_run import frozen_state_digest
    from aivo_ml.training.qlora import load_headed_base_model, verify_target_modules

    weights_digest = str(snapshot_document.get("weightsDigest") or "")
    tokenizer_digest = snapshot_document.get("tokenizerDigest")
    binding = verify_snapshot_binding(
        snapshot_dir,
        snapshot_document,
        weights_digest,
        tokenizer_digest,
        keyring,
        architecture_family=recipe.architecture_family,
    )
    measurements: dict[str, Any] = {
        "snapshotBindingOk": binding.ok,
        "snapshotBindingIssues": list(binding.issues),
        "recipeApplied": None,
        "forwardBackwardOk": False,
        "checkpointReloadOk": False,
        "frozenBaseUnchanged": False,
        "frozenBaseDigestBefore": None,
        "frozenBaseDigestAfter": None,
        "peakVramBytes": None,
        "trainableParameters": None,
        "targetModules": None,
        "sequenceLength": sequence_length,
        "failure": None,
    }
    props = torch.cuda.get_device_properties(0)
    gpu = {"name": props.name, "vramBytes": int(props.total_memory)}
    if not binding.ok:
        measurements["failure"] = "snapshot-binding"
        return "refused", _receipt(
            recipe, weights_digest, tokenizer_digest, "incompatible", measurements, gpu, keyring
        )
    try:
        torch.cuda.reset_peak_memory_stats()
        load_kwargs = recipe.loader_kwargs(torch)
        quant = recipe.quantization_kwargs(torch)
        if quant is not None:
            load_kwargs["quantization_config"] = BitsAndBytesConfig(**quant)
        model, _loader = load_headed_base_model(
            transformers,
            str(snapshot_dir),
            local_files_only=True,
            trust_remote_code=False,
            **load_kwargs,
        )
        applied = apply_recipe(
            model, recipe, RecipeFramework(torch=torch, peft=peft, transformers=transformers)
        )
        measurements["recipeApplied"] = applied.to_dict()
        if not applied.ok:
            measurements["failure"] = "recipe-option-unsupported"
            raise RuntimeError("; ".join(applied.issues))
        tokenizer = AutoTokenizer.from_pretrained(
            str(snapshot_dir), local_files_only=True, trust_remote_code=False
        )
        modules = verify_target_modules(recipe.architecture_family, model)
        if not modules["verified"]:
            measurements["failure"] = "target-modules"
            raise RuntimeError("; ".join(modules["issues"]))
        measurements["targetModules"] = modules["targetModuleLeaves"]
        lora = LoraConfig(
            r=16,
            lora_alpha=32,
            lora_dropout=0.0,
            target_modules=modules["targetModules"],
            task_type="CAUSAL_LM",
        )
        peft_model = get_peft_model(model, lora)
        measurements["trainableParameters"] = int(
            sum(p.numel() for p in peft_model.parameters() if p.requires_grad)
        )
        before = frozen_state_digest(peft_model)
        measurements["frozenBaseDigestBefore"] = before
        vocab = len(tokenizer)
        generator = torch.Generator(device="cpu").manual_seed(20260828)
        ids = torch.randint(0, vocab, (1, sequence_length), generator=generator).to("cuda:0")
        peft_model.train()
        output = peft_model(input_ids=ids, labels=ids)
        loss = output.loss if hasattr(output, "loss") else output["loss"]
        loss.backward()
        measurements["forwardBackwardOk"] = bool(torch.isfinite(loss).item())
        measurements["lossFinite"] = bool(torch.isfinite(loss).item())
        peft_model.zero_grad(set_to_none=True)
        measurements["peakVramBytes"] = int(torch.cuda.max_memory_allocated())
        with tempfile.TemporaryDirectory(prefix="aivo-compat-") as scratch:
            peft_model.save_pretrained(scratch, safe_serialization=True)
            saved = _trainable_digest(peft_model)
            reloaded = PeftModel.from_pretrained(model, scratch)
            measurements["checkpointReloadOk"] = _trainable_digest(reloaded) == saved
        after = frozen_state_digest(peft_model)
        measurements["frozenBaseDigestAfter"] = after
        measurements["frozenBaseUnchanged"] = before == after
    except Exception as exc:  # the failure IS the measurement
        measurements["failure"] = measurements["failure"] or (
            f"{type(exc).__name__}:{str(exc)[:300]}"
        )
    ok = all(
        measurements[k] for k in ("forwardBackwardOk", "checkpointReloadOk", "frozenBaseUnchanged")
    )
    outcome = "compatible" if ok and measurements["failure"] is None else "incompatible"
    return outcome, _receipt(
        recipe, weights_digest, tokenizer_digest, outcome, measurements, gpu, keyring
    )


def _receipt(
    recipe: TrainingRecipe,
    weights_digest: str,
    tokenizer_digest: str | None,
    outcome: str,
    measurements: dict[str, Any],
    gpu: dict[str, Any],
    keyring: Any,
) -> dict[str, Any]:
    return build_compatibility_receipt(
        recipe,
        weights_digest=weights_digest,
        tokenizer_digest=tokenizer_digest,
        host_role="gpu",
        outcome=outcome,
        measurements=measurements,
        environment=_environment(),
        gpu=gpu,
        signer=SIGNER,
        keyring=keyring,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recipe-file", required=True)
    parser.add_argument("--snapshot", required=True, help="the approved snapshot directory")
    parser.add_argument("--snapshot-doc", required=True, help="signed 00-snapshot.json")
    parser.add_argument("--out", required=True, help="where the receipt (or blocked record) goes")
    parser.add_argument("--sequence-length", type=int, default=512)
    args = parser.parse_args(argv)
    recipe = load_recipe(args.recipe_file)
    issues = recipe.validate()
    if issues:
        print(json.dumps({"outcome": "refused", "issues": issues}, indent=2))
        return EXIT["refused"]
    snapshot_document = json.loads(Path(args.snapshot_doc).read_text(encoding="utf-8"))
    outcome, document = probe(
        recipe, Path(args.snapshot), snapshot_document, args.sequence_length, keyring_from_env()
    )
    _write(Path(args.out), document)
    summary = {
        "outcome": outcome,
        "recipeId": recipe.recipe_id,
        "recipeVersion": recipe.version,
        "out": Path(args.out).name,
        "signed": document.get("signature") is not None,
        "measurements": document.get("measurements") or {"reason": document.get("reason")},
    }
    print(json.dumps(summary, indent=2, sort_keys=True))
    return EXIT.get(outcome, 1)


if __name__ == "__main__":
    raise SystemExit(main())
