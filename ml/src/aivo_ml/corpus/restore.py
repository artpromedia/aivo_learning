"""Disaster restore from receipts (CC-28).

A release directory can be lost; the object store and the signed release
receipt cannot be silently wrong. :func:`restore_release` rebuilds a
release directory from the RECEIPT alone: it verifies the receipt's
signature (fail closed — an unverifiable receipt restores nothing),
fetches the release manifest from the store by the key and byte digest the
receipt names, re-hashes it against the receipt's manifest digest, then
fetches every shard, every built index and every bound artifact (bill of
data, attribution bundle, known limitations, excluded-source ledger,
dataset card) and verifies each against BOTH the manifest and the receipt.
Any mismatch — a missing object, a corrupt shard, an artifact whose bytes
do not hash to the digest the approvers signed, a manifest that does not
match its receipt — refuses the restore as a whole; there is no partial
restore that looks complete.

The restore writes a signed restore receipt naming what it verified.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import SigningRequired, sign_document, verify_document_signature
from aivo_ml.corpus.bill_of_data import write_artifact_files
from aivo_ml.corpus.release_families import (
    RELEASE_FAMILIES,
    RELEASE_SIGNER,
    ReleaseObjectStore,
    ShardCorrupt,
    artifact_issues,
    digest_of,
    principal_for_family,
    sha256_hex,
    validate_family_key,
)
from aivo_ml.corpus.shards import RecordShardRef, verify_record_shard_bytes
from aivo_ml.receipts import SigningKeyring, keyring_from_env

RESTORE_RECEIPT_KIND = "aivo.restore-receipt/1"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class RestoreRefused(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("restore refused: " + "; ".join(issues[:20]))
        self.issues = issues


@dataclass(frozen=True)
class RestoreResult:
    release_id: str
    out_dir: Path
    verified_shards: int
    verified_indexes: int
    verified_artifacts: int
    restore_receipt: dict[str, Any]


def restore_release(
    store: ReleaseObjectStore,
    receipt: dict[str, Any],
    out_dir: str | Path,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
) -> RestoreResult:
    ring = keyring if keyring is not None else keyring_from_env()
    issues: list[str] = []
    signature = receipt.get("signature")
    payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
    if signature is None:
        if not (allow_unsigned and receipt.get("unsignedAllowed") is True):
            raise RestoreRefused(["receipt-unsigned: an unsigned receipt restores nothing"])
    elif ring is None:
        raise RestoreRefused(
            ["receipt-unverifiable:no-keyring (BLOCKED without AIVO_TRAINING_RECEIPT_KEY_V<N>)"]
        )
    else:
        sig_issues = verify_document_signature(payload, dict(signature), ring)
        if sig_issues:
            raise RestoreRefused([f"receipt-signature:{i}" for i in sig_issues])
    if receipt.get("outcome") != "released":
        raise RestoreRefused([f"receipt-outcome:{receipt.get('outcome')}"])
    family = RELEASE_FAMILIES.get(str(receipt.get("family")))
    if family is None:
        raise RestoreRefused([f"family-unknown:{receipt.get('family')}"])
    if receipt.get("manifestKind") != family.manifest_kind:
        raise RestoreRefused([f"manifest-kind-mismatch:{receipt.get('manifestKind')}"])
    principal = principal_for_family(family, "ro")

    manifest_key = str(receipt.get("releaseManifestKey", ""))
    issues.extend(f"manifest-key:{i}" for i in validate_family_key(manifest_key, family))
    if issues:
        raise RestoreRefused(issues)
    try:
        manifest_bytes = store.get(principal, manifest_key)
    except (FileNotFoundError, ShardCorrupt) as exc:
        raise RestoreRefused(
            [f"release-manifest:{manifest_key}:{exc.__class__.__name__}:{exc}"]
        ) from None
    if sha256_hex(manifest_bytes) != receipt.get("releaseManifestBytesSha256"):
        raise RestoreRefused(["release-manifest-bytes-digest-mismatch"])
    manifest = json.loads(manifest_bytes.decode("utf-8"))
    if digest_of(manifest) != receipt.get("releaseManifestDigest"):
        raise RestoreRefused(["release-manifest-digest-mismatch"])
    if manifest.get("releaseId") != receipt.get("releaseId"):
        raise RestoreRefused(["release-id-mismatch-between-manifest-and-receipt"])

    receipt_shards = {s["storageKey"]: s for s in receipt.get("shards", [])}
    manifest_shards = {s["storageKey"]: s for s in manifest.get("shards", [])}
    if set(receipt_shards) != set(manifest_shards):
        raise RestoreRefused(["shard-set-differs-between-manifest-and-receipt"])
    staged: dict[str, bytes] = {}
    for key, row in sorted(manifest_shards.items()):
        ref = RecordShardRef.from_dict(row)
        if receipt_shards[key]["sha256"] != ref.sha256:
            issues.append(f"{key}:receipt-digest-differs")
            continue
        try:
            data = store.get(principal, key)
        except FileNotFoundError:
            issues.append(f"{key}:missing-in-store")
            continue
        except ShardCorrupt as exc:
            issues.append(f"{key}:corrupt:{exc}")
            continue
        issues.extend(verify_record_shard_bytes(data, ref))
        staged[key] = data
    indexes_verified = 0
    for index in manifest.get("indexes", []):
        key = index.get("storageKey")
        if not key:
            continue
        try:
            data = store.get(principal, str(key))
        except FileNotFoundError:
            issues.append(f"{key}:missing-in-store")
            continue
        except ShardCorrupt as exc:
            issues.append(f"{key}:corrupt:{exc}")
            continue
        if "sha256:" + sha256_hex(data) != index.get("digest"):
            issues.append(f"{key}:index-digest-mismatch")
            continue
        staged[str(key)] = data
        indexes_verified += 1
    # The bound artifacts: the manifest and the receipt must name the same
    # refs, and every stored object must hash to the digest they name.
    artifact_problems, artifact_bytes = artifact_issues(store, family, manifest, receipt)
    issues.extend(artifact_problems)
    if issues:
        raise RestoreRefused(sorted(issues))

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    (out / "release-manifest.json").write_bytes(manifest_bytes)
    (out / "release-receipt.json").write_text(
        json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    for key, data in staged.items():
        target = out / "restored-objects" / Path(*key.split("/"))
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    artifacts = {name: json.loads(data.decode("utf-8")) for name, data in artifact_bytes.items()}
    write_artifact_files(out, artifacts)
    artifact_keys = sorted(str(ref["storageKey"]) for ref in manifest["artifacts"].values())
    restore_payload: dict[str, Any] = {
        "receiptKind": RESTORE_RECEIPT_KIND,
        "releaseId": manifest["releaseId"],
        "family": family.family_id,
        "releaseManifestDigest": receipt["releaseManifestDigest"],
        "sourceReceiptDigest": digest_of(payload),
        "verifiedShards": len(manifest_shards),
        "verifiedIndexes": indexes_verified,
        "verifiedArtifacts": len(artifacts),
        "artifactDigests": {name: ref["digest"] for name, ref in manifest["artifacts"].items()},
        "objects": sorted([*staged, *artifact_keys]),
        "restoredAt": _now(),
        "outcome": "restored",
    }
    try:
        restore_signature = sign_document(restore_payload, RELEASE_SIGNER, ring)
    except SigningRequired:
        if not allow_unsigned:
            raise RestoreRefused(
                ["signing-unavailable: restore receipt cannot be signed"]
            ) from None
        restore_signature = None
    restore_receipt = {**restore_payload, "signature": restore_signature}
    (out / "restore-receipt.json").write_text(
        json.dumps(restore_receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return RestoreResult(
        manifest["releaseId"],
        out,
        len(manifest_shards),
        indexes_verified,
        len(artifacts),
        restore_receipt,
    )
