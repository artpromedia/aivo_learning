"""Shared helpers for the CC-35 bundle tests (a plain module, not a
conftest, so each test file owns its fixtures explicitly).

Everything here is SYNTHETIC: a tiny completed + signed training run, a
CC-30-shaped adapter run, a CC-34-shaped scorecard bound to a receipt.
Nothing here is a production gate.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import sign_document
from aivo_ml.bundle.verify import digest_of, file_sha256_hex
from aivo_ml.receipts import SigningKeyring, TrainingInputs, sign_receipt

KEYRING = SigningKeyring(keys={1: "cc35-bundle-test-key"}, active_version=1)
OTHER_KEYRING = SigningKeyring(keys={1: "cc35-another-key"}, active_version=1)
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "cc35-bundle-test-key"}
TEXTS = [
    "Adding two whole numbers means combining their quantities into a total.",
    "Subtraction finds the difference between two whole numbers.",
    "Place value tells us what each digit in a number is worth.",
]
VERSIONS: dict[str, Any] = {
    "promptVersions": {"tutor-explain": "1.2.0"},
    "schemaVersions": {"tutor-response": "3"},
    "toolVersions": {"math-check": "0.4.1"},
}


def make_completed_run(
    run_dir: Path, keyring: SigningKeyring = KEYRING
) -> tuple[dict[str, Any], Any]:
    """One tiny completed + signed training run in ``run_dir`` (flat layout:
    ``model.pt`` + ``receipt.json`` + ``tokenizer.json``). Needs torch."""
    from aivo_ml.tokenizer.bpe import train_bpe
    from aivo_ml.training.config import ModelConfig, TrainingConfig
    from aivo_ml.training.pretrain import TokenDataset, pretrain

    tokenizer = train_bpe(TEXTS, vocab_size=350)
    config = TrainingConfig(
        run_name="cc35-bundle-test",
        model=ModelConfig(
            vocab_size=tokenizer.vocab_size,
            hidden_size=32,
            num_layers=2,
            num_heads=4,
            max_seq_len=64,
        ),
        batch_size=2,
        seq_len=16,
        max_steps=6,
        checkpoint_every=100,
        log_every=100,
    )
    tokens: list[int] = []
    for text in TEXTS:
        tokens.extend(tokenizer.encode(text, add_bos=True, add_eos=True))
    inputs = TrainingInputs(
        corpus_manifest_digest="sha256:" + "a" * 64,
        tokenizer_digest=tokenizer.digest(),
        config_digest=config.digest(),
        dedup_report_digest="sha256:" + "b" * 64,
        contamination_report_digest="sha256:" + "c" * 64,
        data_origin="synthetic",
    )
    result = pretrain(
        config,
        TokenDataset(tokens=tokens, seq_len=config.seq_len),
        inputs,
        run_dir,
        model_version="0.0.1-cc35-test",
    )
    assert result.receipt.run.status == "completed"
    sign_receipt(result.receipt, "cc35-test", keyring)
    tokenizer.save(run_dir / "tokenizer.json")
    receipt = result.receipt.to_dict()
    (run_dir / "receipt.json").write_text(json.dumps(receipt, indent=2))
    return receipt, config


def attribution_dir(tmp_path: Path) -> Path:
    directory = tmp_path / "attribution"
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "LICENSE").write_text("synthetic licence text\n")
    (directory / "NOTICE").write_text("synthetic notice\n")
    return directory


def passing_scorecard(
    receipt: dict[str, Any], *, mode: str = "qualification", status: str = "PASS"
) -> dict[str, Any]:
    """A CC-34-shaped scorecard document bound to THIS receipt. Only the
    bindings the builder checks are meaningful; it is a contract fixture."""
    body = {k: v for k, v in receipt.items() if k != "signature"}
    return {
        "kind": "full-evaluation-scorecard/1",
        "scorecardId": "fe-cc35-test-001",
        "qualification": status,
        "blockers": [] if status == "PASS" else ["mode-toy-harness-proof:never-qualifies"],
        "sections": {},
        "manifestDigest": "sha256:" + "d" * 64,
        "manifest": {
            "kind": "full-evaluation-run-manifest/1",
            "mode": mode,
            "candidate": {
                "candidateId": "cand-cc35",
                "kind": "adapted-candidate",
                "receiptKind": "training-receipt",
                "artifactDigest": receipt["artifactDigest"],
                "dataManifestDigests": [receipt["inputs"]["corpus_manifest_digest"]],
            },
            "receiptVerification": {
                "status": "PASS",
                "receiptKind": "training-receipt",
                "receiptDigest": digest_of(body),
                "artifactDigest": receipt["artifactDigest"],
                "issues": [],
            },
            "suiteVersion": "edu-eval/1.0.0",
            "packVersions": {"structured_output": "1.1.0"},
            "promptVersions": {"tutor-explain": "1.2.0"},
            "promptDigests": {},
        },
        "evaluatedAt": "2026-09-02T00:00:00Z",
        "notes": "contract fixture — never a qualification",
    }


def adapter_run(tmp_path: Path, keyring: SigningKeyring) -> tuple[Path, dict[str, Any]]:
    """A CC-30-shaped adapter run: separate safetensors adapter + config +
    signed adapter-run receipt. Needs torch + safetensors."""
    import torch
    from safetensors.torch import save_file

    run = tmp_path / "adapter-run"
    run.mkdir()
    save_file(
        {"ffn.lora_a": torch.zeros((4, 8)), "ffn.lora_b": torch.ones((8, 4))},
        str(run / "adapter_model.safetensors"),
        metadata={"format": "pt"},
    )
    adapter_hex = file_sha256_hex(run / "adapter_model.safetensors")
    config = {
        "kind": "aivo-adapter-config/1",
        "adapterName": "aivo-ali-pedagogy-v0.1",
        "loraR": 4,
        "adapterSha256": "sha256:" + adapter_hex,
        "mergedIntoBase": False,
    }
    (run / "adapter_config.json").write_text(json.dumps(config, indent=2, sort_keys=True) + "\n")
    receipt: dict[str, Any] = {
        "kind": "adapter-run-receipt/1",
        "status": "completed",
        "modelId": "aivo-educore",
        "modelVersion": "0.2.0-adapter-test",
        "adapterName": "aivo-ali-pedagogy-v0.1",
        "campaignId": "camp-cc35",
        "runId": "run-cc35",
        "baseSnapshotId": "snap-base-0001",
        "datasetManifestDigest": "sha256:" + "5" * 64,
        "dataOrigin": "synthetic",
        "adapterArtifact": {
            "file": "adapter_model.safetensors",
            "sha256": "sha256:" + adapter_hex,
            "configFile": "adapter_config.json",
            "configSha256": "sha256:" + file_sha256_hex(run / "adapter_config.json"),
            "mergedIntoBase": False,
            "format": "safetensors",
        },
    }
    receipt["signature"] = sign_document(dict(receipt), "cc35-adapter-test", keyring)
    (run / "receipt.json").write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n")
    return run, receipt


def base_snapshot(**overrides: Any) -> dict[str, Any]:
    doc: dict[str, Any] = {
        "snapshotId": "snap-base-0001",
        "weightsDigest": "sha256:" + "1" * 64,
        # The producer's key name (aivo_ml.acquisition.service:486). The
        # fixture said `revision`, a shape acquisition never emits, which is
        # why the builder reading `revision` passed every test while refusing
        # the real signed snapshot.
        "immutableRevision": "e" * 40,
        "provider": "huggingface",
        "modelRef": "hf:Acme/Tiny",
        "approvalState": "approved_for_adaptation",
        "fileManifestDigest": "sha256:" + "2" * 64,
    }
    doc.update(overrides)
    return doc


__all__ = [
    "KEYRING",
    "KEY_ENV",
    "OTHER_KEYRING",
    "TEXTS",
    "VERSIONS",
    "adapter_run",
    "attribution_dir",
    "base_snapshot",
    "make_completed_run",
    "passing_scorecard",
]
