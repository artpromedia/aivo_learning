"""Operator-only download of one sealed evidence bundle from the training volume.

A one-shot measurement Pod (e.g. ml/distill/run_edu_eval_serving.sh) leaves
``evidence/<name>.tar.gz`` plus ``evidence/<name>.tar.gz.sha256`` on the
network volume. This fetches exactly that pair, verifies the bundle against
the Pod-written digest, and writes both into ``--out-dir``. It never lists,
writes or deletes anything on the volume and never starts a Pod.
"""

from __future__ import annotations

import argparse
import contextlib
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from upload_repository import (  # noqa: E402
    PART_BYTES,
    CredentialsMissing,
    UploadRefused,
    configured_client,
)

BUNDLE_NAME_RE = re.compile(r"edu-eval-serving-[0-9]{8}T[0-9]{6}Z")


class DownloadRefused(ValueError):
    """The requested bundle is malformed or failed digest verification."""


def _read_object(client: Any, bucket: str, key: str, target: Path) -> str:
    response = client.get_object(Bucket=bucket, Key=key)
    digest = hashlib.sha256()
    with contextlib.closing(response["Body"]) as body, target.open("wb") as handle:
        while chunk := body.read(PART_BYTES):
            digest.update(chunk)
            handle.write(chunk)
    return digest.hexdigest()


def download_bundle(client: Any, bucket: str, name: str, out_dir: Path) -> dict[str, Any]:
    if not BUNDLE_NAME_RE.fullmatch(name):
        raise DownloadRefused("bundle-name-not-an-evidence-run")
    out_dir.mkdir(parents=True, exist_ok=True)
    archive = out_dir / f"{name}.tar.gz"
    sidecar = out_dir / f"{name}.tar.gz.sha256"
    _read_object(client, bucket, f"evidence/{name}.tar.gz.sha256", sidecar)
    fields = sidecar.read_text(encoding="utf-8").split()
    if not fields or not re.fullmatch(r"[0-9a-f]{64}", fields[0]):
        raise DownloadRefused("digest-sidecar-malformed")
    actual = _read_object(client, bucket, f"evidence/{name}.tar.gz", archive)
    if actual != fields[0]:
        archive.unlink(missing_ok=True)
        raise DownloadRefused("bundle-digest-mismatch")
    return {
        "outcome": "downloaded",
        "bundle": f"evidence/{name}.tar.gz",
        "sha256": "sha256:" + actual,
        "byteSize": archive.stat().st_size,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--name", required=True, help="edu-eval-serving-<UTC stamp>")
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument(
        "--config",
        type=Path,
        default=REPO_ROOT / "infra/runpod/deployments/aivo-ali-training-a100.json",
    )
    args = parser.parse_args(argv)
    try:
        if "xtrace" in os.environ.get("SHELLOPTS", "") or os.environ.get("BASH_XTRACEFD"):
            raise DownloadRefused("shell-tracing-is-forbidden")
        if os.environ.get("RUNPOD_POD_ID"):
            raise DownloadRefused("operator-only-command")
        client, bucket, _ = configured_client(args.config)
        result = download_bundle(client, bucket, args.name, args.out_dir)
    except CredentialsMissing:
        print(json.dumps({"outcome": "blocked_real_env", "reason": "missing-storage-credentials"}))
        return 2
    except Exception as exc:
        known = isinstance(exc, (DownloadRefused, UploadRefused))
        print(
            json.dumps({"outcome": "failed", "reason": str(exc) if known else type(exc).__name__})
        )
        return 1
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
