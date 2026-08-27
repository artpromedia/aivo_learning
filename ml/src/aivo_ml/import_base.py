"""Import an open-weights snapshot into the receipt system (ADR 0023).

The `imported` receipt track is how a model AIVO did not train earns a
place in the deployment registry without weakening it: the receipt binds
the EXACT snapshot bytes (content-addressed digest over every file) to the
upstream identity (repo id + pinned git revision) and an explicitly
approved serving license, signed under the same keyring as training
receipts. model-serving's registration gate then treats it like any other
receipt — the stage ladder, the real-data scorecard at traffic stages and
the rollback target still apply; this tool replaces none of them.

Usage (from the machine holding the downloaded snapshot):

    python -m aivo_ml.import_base \
        --snapshot /models/hf/Qwen2.5-Math-7B-Instruct \
        --model-id aivo-math --model-version 2.5.0+qwen-math-7b-instruct \
        --upstream Qwen/Qwen2.5-Math-7B-Instruct \
        --revision <40-hex upstream commit> \
        --license Apache-2.0 \
        --signer "<operator>" --out aivo-math.receipt.json

The artifact digest is deterministic and documented: files under the
snapshot (skipping any path component starting with "." — .cache/.git
metadata is not model content), sorted by POSIX relpath, each line
"<relpath>\t<file sha256>\t<size>\n", digested as one sha256. Re-running
on the same snapshot yields the same digest; the same value goes on the
deployment binding and is what the serving adapter pins as
AIVO_ARTIFACT_DIGEST.

Refusals, all deliberate: an empty or weightless directory (a partial
download must not get a receipt), a license off the serving allowlist, a
mutable revision reference, no signing key, and a built receipt that does
not verify against itself.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import logging
from datetime import UTC, datetime
from pathlib import Path

from aivo_ml.receipts import (
    IMPORTED_DATA_ORIGIN,
    SERVING_WEIGHTS_LICENSE_ALLOWLIST,
    TrainingInputs,
    TrainingReceipt,
    TrainingRun,
    sign_receipt,
    verify_receipt,
)

logger = logging.getLogger("aivo-ml.import-base")

#: File suffixes that count as model weights — a snapshot with none of
#: these is a partial download, not a servable model.
WEIGHT_SUFFIXES = (".safetensors", ".bin", ".gguf", ".pt")


class ImportRefused(RuntimeError):
    """The snapshot cannot honestly be receipted."""


def snapshot_files(snapshot: Path) -> list[Path]:
    """Model-content files, sorted by POSIX relpath (the digest order)."""
    files = [
        path
        for path in snapshot.rglob("*")
        if path.is_file()
        and not any(part.startswith(".") for part in path.relative_to(snapshot).parts)
    ]
    return sorted(files, key=lambda p: p.relative_to(snapshot).as_posix())


def snapshot_digest(snapshot: Path) -> tuple[str, int]:
    """Content-addressed digest over the snapshot; (sha256:<hex>, files)."""
    files = snapshot_files(snapshot)
    if not files:
        raise ImportRefused(f"no files under {snapshot} — nothing to receipt")
    if not any(f.suffix in WEIGHT_SUFFIXES for f in files):
        raise ImportRefused(
            f"no weight files ({', '.join(WEIGHT_SUFFIXES)}) under {snapshot} — "
            "a partial download must not get a receipt"
        )
    manifest = hashlib.sha256()
    for path in files:
        file_hash = hashlib.sha256()
        with path.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1 << 20), b""):
                file_hash.update(chunk)
        relpath = path.relative_to(snapshot).as_posix()
        manifest.update(
            f"{relpath}\t{file_hash.hexdigest()}\t{path.stat().st_size}\n".encode()
        )
    return "sha256:" + manifest.hexdigest(), len(files)


def build_import_receipt(
    snapshot: Path,
    model_id: str,
    model_version: str,
    upstream: str,
    revision: str,
    license_id: str,
    license_ref: str | None,
    signer: str,
) -> TrainingReceipt:
    """Hash the snapshot, build and SIGN the imported receipt.

    Raises ImportRefused / SigningUnavailable rather than emitting anything
    partial — the receipt this returns has already re-verified clean.
    """
    started = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    digest, file_count = snapshot_digest(snapshot)
    finished = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

    receipt = TrainingReceipt(
        model_id=model_id,
        model_version=model_version,
        track="imported",
        artifact_digest=digest,
        inputs=TrainingInputs(
            data_origin=IMPORTED_DATA_ORIGIN,
            base_model=upstream,
            base_model_license=license_id,
            base_model_license_ref=license_ref,
            upstream_revision=revision,
        ),
        # The run block records what this tool actually did: hashed every
        # file of the snapshot. Not a training loop, and not pretending to be.
        run=TrainingRun(
            status="completed",
            started_at=started,
            finished_at=finished,
            steps_completed=file_count,
            steps_planned=file_count,
        ),
        notes=f"imported via aivo_ml.import_base from {upstream}@{revision}",
    )
    sign_receipt(receipt, signer)
    issues = verify_receipt(receipt)
    if issues:
        # Self-check: never write a receipt the gate would refuse.
        raise ImportRefused(f"built receipt does not verify: {issues}")
    return receipt


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="aivo-ml-import-base",
        description="Receipt an open-weights snapshot for the deployment registry.",
    )
    parser.add_argument("--snapshot", required=True, help="downloaded snapshot directory")
    parser.add_argument("--model-id", required=True, help="AIVO model id (e.g. aivo-math)")
    parser.add_argument("--model-version", required=True)
    parser.add_argument("--upstream", required=True, help="upstream repo id (e.g. Qwen/…)")
    parser.add_argument("--revision", required=True, help="upstream git commit (40 hex)")
    parser.add_argument(
        "--license",
        required=True,
        help=f"serving license id; allowlist: {sorted(SERVING_WEIGHTS_LICENSE_ALLOWLIST)}",
    )
    parser.add_argument(
        "--license-ref",
        default=None,
        help="names the reviewed agreement (required for commercial-grant)",
    )
    parser.add_argument("--signer", required=True, help="who is attesting this import")
    parser.add_argument("--out", required=True, help="path to write the signed receipt JSON")
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    receipt = build_import_receipt(
        snapshot=Path(args.snapshot),
        model_id=args.model_id,
        model_version=args.model_version,
        upstream=args.upstream,
        revision=args.revision,
        license_id=args.license,
        license_ref=args.license_ref,
        signer=args.signer,
    )
    out = Path(args.out)
    out.write_text(json.dumps(receipt.to_dict(), indent=2) + "\n", encoding="utf-8")
    logger.info(
        json.dumps(
            {
                "event": "import-receipted",
                "modelId": receipt.model_id,
                "modelVersion": receipt.model_version,
                "artifactDigest": receipt.artifact_digest,
                "filesHashed": receipt.run.steps_completed,
                "receipt": str(out),
                # What the operator pins next: the pod env and the binding.
                "AIVO_ARTIFACT_DIGEST": receipt.artifact_digest,
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
