"""Bundle digest verification — the init-container gate (Phase 12).

Verifies a serving bundle BEFORE the runtime may see it:
1. bundle.json's own digest (canonical-JSON self-digest, the same scheme
   ml/src/aivo_ml/export.py has always used);
2. every file listed in the manifest, byte-for-byte;
3. the weights file against the manifest's artifactDigest;
4. the caller's EXPECTED digest against the manifest's artifactDigest —
   a bundle that verifies internally but is not the artifact the
   deployment binding names still refuses.

Any mismatch exits non-zero, the pod never becomes ready, and the model
cache is left empty (a partially-verified cache is removed).

Fetch: file:// and local paths always work (mounted stores); s3:// URIs
use boto3 when available. Credentials come from the environment and are
never logged.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

BUNDLE_MANIFEST = "bundle.json"
WEIGHT_FILES = ("model.safetensors", "model.pt")


class BundleVerificationError(RuntimeError):
    """The bundle cannot be proven to be the bound artifact. Never served."""


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_bundle_dir(bundle_dir: Path, expected_artifact_digest: str | None = None) -> dict:
    """Verify every digest in a local bundle dir. Returns the manifest.

    Raises BundleVerificationError with EVERY problem found (issue-list
    style) rather than stopping at the first.
    """
    issues: list[str] = []
    manifest_path = bundle_dir / BUNDLE_MANIFEST
    if not manifest_path.exists():
        raise BundleVerificationError(f"no {BUNDLE_MANIFEST} in {bundle_dir}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    claimed = manifest.get("bundleDigest")
    body = {k: v for k, v in manifest.items() if k != "bundleDigest"}
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    computed = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    if claimed != computed:
        issues.append("bundle-manifest-digest-mismatch")

    files = manifest.get("files", {})
    if not files:
        issues.append("bundle-manifest-lists-no-files")
    for name, expected in files.items():
        target = bundle_dir / name
        if not target.exists():
            issues.append(f"bundle-file-missing:{name}")
        elif _file_sha256(target) != expected:
            issues.append(f"bundle-file-tampered:{name}")

    weight_file = next((w for w in WEIGHT_FILES if w in files), None)
    if weight_file is None:
        issues.append("bundle-has-no-weight-file")
    else:
        weights_digest = "sha256:" + _file_sha256(bundle_dir / weight_file)
        if manifest.get("artifactDigest") != weights_digest:
            issues.append("weights-do-not-match-artifact-digest")

    if expected_artifact_digest is not None and manifest.get("artifactDigest") != expected_artifact_digest:
        issues.append(
            "artifact-digest-not-the-bound-artifact:"
            f"manifest={manifest.get('artifactDigest')} expected={expected_artifact_digest}"
        )

    if issues:
        raise BundleVerificationError("; ".join(issues))
    return manifest


def fetch_bundle(bundle_uri: str, dest: Path) -> Path:
    """Fetch a bundle into dest. file:// and plain paths copy; s3:// uses
    boto3 (lazy import). Credentials are read from the environment by the
    client library and never appear in output."""
    dest.mkdir(parents=True, exist_ok=True)
    if bundle_uri.startswith("s3://"):
        try:
            import boto3  # noqa: PLC0415 — lazy: only s3 fetches need it
        except ImportError as exc:  # pragma: no cover - environment-specific
            raise BundleVerificationError("s3 bundle URI requires boto3 in the runtime image") from exc
        without_scheme = bundle_uri[len("s3://") :]
        bucket_name, _, prefix = without_scheme.partition("/")
        bucket = boto3.resource("s3").Bucket(bucket_name)
        found = False
        for obj in bucket.objects.filter(Prefix=prefix.rstrip("/") + "/"):
            rel = obj.key[len(prefix.rstrip("/")) + 1 :]
            if not rel:
                continue
            target = dest / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            bucket.download_file(obj.key, str(target))
            found = True
        if not found:
            raise BundleVerificationError(f"no objects under {bundle_uri}")
        return dest
    source = Path(bundle_uri[len("file://") :] if bundle_uri.startswith("file://") else bundle_uri)
    if not source.is_dir():
        raise BundleVerificationError(f"bundle source is not a directory: {source}")
    for item in source.rglob("*"):
        if item.is_file():
            target = dest / item.relative_to(source)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, target)
    return dest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify an AIVO serving bundle (init-container gate)")
    parser.add_argument("--bundle-uri", required=True)
    parser.add_argument("--expected-digest", required=True, help="artifact digest the deployment binding names")
    parser.add_argument("--dest", required=True, help="model-cache destination directory")
    args = parser.parse_args(argv)

    dest = Path(args.dest)
    try:
        fetch_bundle(args.bundle_uri, dest)
        manifest = verify_bundle_dir(dest, expected_artifact_digest=args.expected_digest)
    except BundleVerificationError as exc:
        # Remove the unverified cache: a failed verification leaves NOTHING servable.
        shutil.rmtree(dest, ignore_errors=True)
        print(f"bundle verification FAILED: {exc}", file=sys.stderr)
        return 1
    print(
        json.dumps(
            {
                "verified": True,
                "artifactDigest": manifest.get("artifactDigest"),
                "bundleDigest": manifest.get("bundleDigest"),
                "modelId": manifest.get("modelId"),
                "modelVersion": manifest.get("modelVersion"),
            }
        )
    )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
