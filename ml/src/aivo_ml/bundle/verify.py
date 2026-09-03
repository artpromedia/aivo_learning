"""Offline, byte-level verification of a runtime bundle (CC-35).

One verifier, three moments: BEFORE upload (the builder's own output),
AFTER object-store / cache sync (the replica's copy), and AT STARTUP
(``ml/runtime/startup_validation.py`` step ``bundle_verification``). Every
check recomputes from bytes — nothing is trusted because a manifest says
so. The verdict vocabulary is the readiness vocabulary:

* ``FAIL`` — tampering, a missing or extra file, a digest that drifted
  from the pin, an unsigned or mis-bound receipt, a mutable base / image
  reference, a revoked artifact / bundle / base / source, a scorecard that
  does not describe this artifact, a stage claim the bundle cannot back;
* ``BLOCKED_REAL_ENV`` — nothing failed, but a signature could not be
  verified because this host holds no key, or the vulnerability scan has
  not run;
* ``PASS`` — every check recomputed clean with the keys in hand.

Readiness (:func:`readiness_verdict`) treats anything but PASS as
"withhold" — a blocked bundle is never served on the strength of a
missing measurement.
"""

from __future__ import annotations

import hashlib
import json
import re
import stat as stat_mod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.acquisition.weights_validation import WeightsLimits, validate_safetensors_file
from aivo_ml.receipts import SigningKeyring, TrainingReceipt, verify_receipt

BUNDLE_FORMAT = "aivo-runtime-bundle/2"
BUNDLE_MANIFEST = "bundle.json"
BUNDLE_SIGNATURE = "bundle.sig"
BUNDLE_SIGNATURE_KIND = "bundle-signature/1"
SCORECARD_KIND = "full-evaluation-scorecard/1"
ADAPTER_RECEIPT_KIND = "adapter-run-receipt/1"
RECEIPT_KINDS: tuple[str, ...] = ("training-receipt", "adapter-run-receipt")
REGISTRABLE_STAGES: tuple[str, ...] = ("offline", "shadow")
VERDICTS: tuple[str, ...] = ("PASS", "FAIL", "BLOCKED_REAL_ENV")
#: Sidecar files that are not manifest rows (the manifest cannot list itself).
SIDECAR_FILES: tuple[str, ...] = (BUNDLE_MANIFEST, BUNDLE_SIGNATURE)
#: A reference that can move under a bundle is never accepted.
MUTABLE_REF_TOKENS: frozenset[str] = frozenset(
    {"latest", "main", "master", "head", "current", "nightly", "dev", "stable", "trunk"}
)
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_HEX_RE = re.compile(r"^[0-9a-f]{64}$")
_IMMUTABLE_REVISION_RE = re.compile(r"^(?:[0-9a-f]{40}|[0-9a-f]{64}|sha256:[0-9a-f]{64})$")
_KEY_UNAVAILABLE: frozenset[str] = frozenset(
    {"verification-key-unavailable", "signature-unverifiable: no keyring configured"}
)


def _as_dict(value: Any) -> dict[str, Any]:
    """A JSON object or an empty one — never None, never a non-object."""
    return value if isinstance(value, dict) else {}


def canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(canonical(payload).encode("utf-8")).hexdigest()


def file_sha256_hex(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def manifest_body_digest(manifest: dict[str, Any]) -> str:
    """``bundleDigest`` = sha256 over the canonical manifest WITHOUT the
    ``bundleDigest`` field (the same construction ``aivo_ml.export`` uses)."""
    body = {k: v for k, v in manifest.items() if k != "bundleDigest"}
    return "sha256:" + hashlib.sha256(canonical(body).encode("utf-8")).hexdigest()


# ── Revocations ───────────────────────────────────────────────────────────


@dataclass(frozen=True)
class RevocationList:
    """Digests / ids an operator has revoked. Any hit FAILS a bundle."""

    artifact_digests: frozenset[str] = frozenset()
    bundle_digests: frozenset[str] = frozenset()
    base_snapshots: frozenset[str] = frozenset()
    sources: frozenset[str] = frozenset()

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> RevocationList:
        def items(key: str) -> frozenset[str]:
            value = raw.get(key) or []
            if not isinstance(value, list):
                raise ValueError(f"revocation list field {key} must be a list")
            return frozenset(str(v).strip() for v in value if str(v).strip())

        return cls(
            artifact_digests=items("revokedArtifactDigests"),
            bundle_digests=items("revokedBundleDigests"),
            base_snapshots=items("revokedBaseSnapshots"),
            sources=items("revokedSources"),
        )

    @classmethod
    def load(cls, path: Path) -> RevocationList:
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            raise ValueError("revocation list must be a JSON object")
        return cls.from_dict(raw)

    def is_empty(self) -> bool:
        return not (
            self.artifact_digests or self.bundle_digests or self.base_snapshots or self.sources
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "revokedArtifactDigests": sorted(self.artifact_digests),
            "revokedBundleDigests": sorted(self.bundle_digests),
            "revokedBaseSnapshots": sorted(self.base_snapshots),
            "revokedSources": sorted(self.sources),
        }


# ── Verification result ───────────────────────────────────────────────────


@dataclass
class BundleVerification:
    bundle_dir: str
    issues: list[str] = field(default_factory=list)
    blocked: list[str] = field(default_factory=list)
    checks: dict[str, str] = field(default_factory=dict)
    manifest: dict[str, Any] | None = None
    bundle_digest: str | None = None
    expected_bundle_digest: str | None = None

    @property
    def status(self) -> str:
        if self.issues:
            return "FAIL"
        if self.blocked:
            return "BLOCKED_REAL_ENV"
        return "PASS"

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "bundle-verification/1",
            "bundleDir": self.bundle_dir,
            "status": self.status,
            "issues": list(self.issues),
            "blocked": list(self.blocked),
            "checks": dict(sorted(self.checks.items())),
            "bundleDigest": self.bundle_digest,
            "expectedBundleDigest": self.expected_bundle_digest,
            "modelId": (self.manifest or {}).get("modelId"),
            "modelVersion": (self.manifest or {}).get("modelVersion"),
            "artifactDigest": (self.manifest or {}).get("artifactDigest"),
            "registrableStages": list((self.manifest or {}).get("registrableStages") or []),
        }


def _relpath_issues(rel: str) -> list[str]:
    if not rel or rel.startswith("/") or "\\" in rel or "\x00" in rel:
        return [f"unsafe-manifest-path:{rel!r}"]
    if any(part in ("", ".", "..") for part in rel.split("/")):
        return [f"unsafe-manifest-path:{rel!r}"]
    if rel in SIDECAR_FILES:
        return [f"sidecar-listed-as-file:{rel}"]
    return []


def _classify_receipt_issues(issues: list[str]) -> tuple[list[str], list[str]]:
    """(hard, blocked) — a missing key is the only environment condition."""
    hard = [
        i for i in issues if i not in _KEY_UNAVAILABLE and not i.startswith("unknown-key-version")
    ]
    blocked = [i for i in issues if i not in hard]
    return hard, blocked


def _is_mutable(value: Any) -> bool:
    text = str(value or "").strip().lower()
    return text in MUTABLE_REF_TOKENS or any(
        part in MUTABLE_REF_TOKENS for part in re.split(r"[/:@-]", text)
    )


# ── The verifier ──────────────────────────────────────────────────────────


def verify_bundle_dir(
    bundle_dir: str | Path,
    *,
    keyring: SigningKeyring | None = None,
    expected_bundle_digest: str | None = None,
    revocations: RevocationList | None = None,
    require_signature: bool = True,
    limits: WeightsLimits | None = None,
) -> BundleVerification:
    """Recompute every claim in a bundle from its bytes."""
    root = Path(bundle_dir)
    out = BundleVerification(bundle_dir=str(root), expected_bundle_digest=expected_bundle_digest)
    revoked = revocations if revocations is not None else RevocationList()
    weight_limits = limits if limits is not None else WeightsLimits.from_policy()

    def fail(check: str, issue: str) -> None:
        out.issues.append(issue)
        out.checks[check] = "FAIL"

    def block(check: str, issue: str) -> None:
        out.blocked.append(issue)
        if out.checks.get(check) != "FAIL":
            out.checks[check] = "BLOCKED_REAL_ENV"

    def ok(check: str) -> None:
        out.checks.setdefault(check, "PASS")

    # 1. manifest --------------------------------------------------------
    manifest_path = root / BUNDLE_MANIFEST
    if not root.is_dir():
        fail("manifest", f"bundle-dir-missing:{root}")
        return out
    if manifest_path.is_symlink() or not manifest_path.is_file():
        fail("manifest", f"manifest-missing:{BUNDLE_MANIFEST}")
        return out
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (ValueError, UnicodeDecodeError) as exc:
        fail("manifest", f"manifest-unreadable:{type(exc).__name__}")
        return out
    if not isinstance(manifest, dict):
        fail("manifest", "manifest-not-object")
        return out
    out.manifest = manifest
    if manifest.get("bundleFormat") != BUNDLE_FORMAT:
        fail("manifest", f"bundle-format-unsupported:{manifest.get('bundleFormat')!r}")
        return out
    for key in ("modelId", "modelVersion", "artifactDigest", "files", "registrableStages"):
        if key not in manifest:
            fail("manifest", f"manifest-missing-field:{key}")
    if out.issues:
        return out
    ok("manifest")

    # 2. bundle digest + pin ------------------------------------------------
    claimed = manifest.get("bundleDigest")
    computed = manifest_body_digest(manifest)
    out.bundle_digest = computed
    if claimed != computed:
        fail("bundle-digest", "bundle-digest-mismatch: manifest body does not hash to bundleDigest")
    if expected_bundle_digest is not None and computed != expected_bundle_digest:
        fail("bundle-digest", f"bundle-digest-drift:{computed}!={expected_bundle_digest}")
    ok("bundle-digest")

    # 3. files: every row from bytes, nothing extra, nothing special ----------
    files = manifest.get("files")
    if not isinstance(files, dict) or not files:
        fail("files", "manifest-lists-no-files")
        return out
    listed: set[str] = set()
    for rel, expected_hex in sorted(files.items()):
        listed.add(rel)
        problems = _relpath_issues(rel)
        if problems:
            for p in problems:
                fail("files", p)
            continue
        target = root / rel
        if target.is_symlink():
            fail("files", f"special-file-in-bundle:{rel}")
            continue
        if not target.is_file():
            fail("files", f"bundle-file-missing:{rel}")
            continue
        st = target.lstat()
        if not stat_mod.S_ISREG(st.st_mode) or st.st_nlink > 1:
            fail("files", f"special-file-in-bundle:{rel}")
            continue
        if not _HEX_RE.match(str(expected_hex)):
            fail("files", f"manifest-digest-malformed:{rel}")
            continue
        if file_sha256_hex(target) != expected_hex:
            fail("files", f"bundle-file-tampered:{rel}")
    for path in sorted(root.rglob("*")):
        rel = path.relative_to(root).as_posix()
        if path.is_symlink():
            fail("files", f"special-file-in-bundle:{rel}")
            continue
        if path.is_file() and rel not in listed and rel not in SIDECAR_FILES:
            fail("files", f"unmanifested-file:{rel}")
    ok("files")

    # 4. bundle signature -----------------------------------------------------
    sig_path = root / BUNDLE_SIGNATURE
    if sig_path.is_symlink():
        fail("signature", "special-file-in-bundle:bundle.sig")
    elif not sig_path.is_file():
        if require_signature:
            fail("signature", "bundle-unsigned: bundle.sig is absent")
        else:
            block("signature", "bundle-unsigned: bundle.sig is absent (signature not required)")
    else:
        try:
            sig_doc = json.loads(sig_path.read_text(encoding="utf-8"))
        except (ValueError, UnicodeDecodeError):
            sig_doc = None
        if not isinstance(sig_doc, dict) or sig_doc.get("kind") != BUNDLE_SIGNATURE_KIND:
            fail("signature", "bundle-signature-malformed")
        elif sig_doc.get("manifestSha256") != file_sha256_hex(manifest_path):
            fail(
                "signature", "bundle-signature-manifest-mismatch: bundle.json changed after signing"
            )
        elif not sig_doc.get("signature"):
            if require_signature:
                fail(
                    "signature", f"bundle-unsigned:{sig_doc.get('status') or 'no signature block'}"
                )
            else:
                block("signature", "bundle-unsigned: no signature block")
        else:
            sig_issues = verify_document_signature(manifest, dict(sig_doc["signature"]), keyring)
            hard, blocked = _classify_receipt_issues(sig_issues)
            for issue in hard:
                fail("signature", f"bundle-signature:{issue}")
            for issue in blocked:
                block("signature", f"bundle-signature:{issue}")
    ok("signature")

    # 5. receipt: signed, bound to THIS artifact / model / version -----------
    receipt_file = str(manifest.get("receiptFile") or "receipt.json")
    receipt_path = root / receipt_file
    receipt_kind = str(manifest.get("receiptKind") or "")
    artifact_digest = str(manifest.get("artifactDigest") or "")
    if receipt_kind not in RECEIPT_KINDS:
        fail("receipt", f"receipt-kind-unknown:{receipt_kind!r}")
    elif receipt_file not in files or not receipt_path.is_file():
        fail("receipt", f"receipt-missing:{receipt_file}")
    else:
        try:
            loaded = json.loads(receipt_path.read_text(encoding="utf-8"))
        except (ValueError, UnicodeDecodeError):
            loaded = None
        if not isinstance(loaded, dict):
            fail("receipt", "receipt-unreadable")
        else:
            body = {k: v for k, v in loaded.items() if k != "signature"}
            if digest_of(body) != manifest.get("receiptDigest"):
                fail(
                    "receipt",
                    "receipt-digest-mismatch: receipt.json is not the receipt the manifest binds",
                )
            if not loaded.get("signature"):
                fail("receipt", "receipt-unsigned")
            elif receipt_kind == "training-receipt":
                try:
                    parsed = TrainingReceipt.from_dict(loaded)
                except (TypeError, ValueError) as exc:
                    parsed = None
                    fail("receipt", f"receipt-malformed:{type(exc).__name__}")
                if parsed is not None:
                    hard, blocked = _classify_receipt_issues(verify_receipt(parsed, keyring))
                    for issue in hard:
                        fail("receipt", f"receipt:{issue}")
                    for issue in blocked:
                        block("receipt", f"receipt:{issue}")
                    if parsed.artifact_digest != artifact_digest:
                        fail("receipt", "receipt-artifact-digest-mismatch")
                    if parsed.model_id != manifest.get("modelId"):
                        fail("receipt", "receipt-model-id-mismatch")
                    if parsed.model_version != manifest.get("modelVersion"):
                        fail("receipt", "receipt-model-version-mismatch")
                    corpus = parsed.inputs.corpus_manifest_digest
                    if corpus in revoked.sources:
                        fail("revocations", f"revoked:source:{corpus}")
                    base = parsed.inputs.base_model or ""
                    if base and base in revoked.base_snapshots:
                        fail("revocations", f"revoked:base:{base}")
            else:
                if loaded.get("kind") != ADAPTER_RECEIPT_KIND:
                    fail("receipt", f"receipt-kind-mismatch:{loaded.get('kind')!r}")
                if loaded.get("status") != "completed":
                    fail("receipt", f"receipt:run-not-completed:{loaded.get('status')}")
                hard, blocked = _classify_receipt_issues(
                    verify_document_signature(body, dict(loaded["signature"]), keyring)
                )
                for issue in hard:
                    fail("receipt", f"receipt:{issue}")
                for issue in blocked:
                    block("receipt", f"receipt:{issue}")
                adapter_block = _as_dict(loaded.get("adapterArtifact"))
                if (
                    not isinstance(adapter_block, dict)
                    or adapter_block.get("sha256") != artifact_digest
                ):
                    fail("receipt", "receipt-artifact-digest-mismatch")
                if adapter_block.get("mergedIntoBase") not in (False, None):
                    fail("receipt", "adapter-merged-into-base: a merged adapter is never bundled")
                for key in ("datasetManifestDigest", "datasetReleaseDigest"):
                    value = loaded.get(key)
                    if isinstance(value, str) and value in revoked.sources:
                        fail("revocations", f"revoked:source:{value}")
    ok("receipt")

    # 6. weights: the receipt-bound file IS the artifact; safetensors sane ---
    weights = _as_dict(manifest.get("weights"))
    bound_file = str(weights.get("receiptBoundFile") or "")
    if not bound_file or bound_file not in files:
        fail("weights", f"receipt-bound-weights-not-listed:{bound_file!r}")
    elif (root / bound_file).is_file():
        actual = "sha256:" + file_sha256_hex(root / bound_file)
        if actual != artifact_digest:
            fail("weights", f"weights-artifact-digest-mismatch:{bound_file}")
    for rel in sorted(files):
        if not rel.endswith(".safetensors") or not (root / rel).is_file():
            continue
        summary, st_issues = validate_safetensors_file(
            root / rel, weight_limits, expected_sha256=str(files[rel])
        )
        for issue in st_issues:
            fail("weights", f"safetensors:{rel}:{issue}")
        if summary is not None and summary.tensor_names == ():
            fail("weights", f"safetensors-empty:{rel}")
    adapter_config_file = weights.get("adapterConfigFile")
    if adapter_config_file:
        config_path = root / str(adapter_config_file)
        try:
            adapter_config = json.loads(config_path.read_text(encoding="utf-8"))
        except (OSError, ValueError, UnicodeDecodeError):
            adapter_config = None
        if not isinstance(adapter_config, dict):
            fail("weights", "adapter-config-unreadable")
        else:
            if adapter_config.get("adapterSha256") != artifact_digest:
                fail("weights", "adapter-config-not-bound-to-adapter-bytes")
            if adapter_config.get("mergedIntoBase") is not False:
                fail("weights", "adapter-config-merged-into-base")
    safetensors_file = weights.get("safetensorsFile")
    if safetensors_file and str(safetensors_file) not in files:
        fail("weights", f"safetensors-file-not-listed:{safetensors_file}")
    ok("weights")

    # 7. qualification scorecard bound to THIS artifact -------------------------
    qual = _as_dict(manifest.get("qualification"))
    scorecard_file = qual.get("scorecardFile")
    stages = manifest.get("registrableStages")
    if scorecard_file:
        sc_path = root / str(scorecard_file)
        if str(scorecard_file) not in files or not sc_path.is_file():
            fail("scorecard", f"scorecard-missing:{scorecard_file}")
        else:
            try:
                scorecard = json.loads(sc_path.read_text(encoding="utf-8"))
            except (ValueError, UnicodeDecodeError):
                scorecard = None
            if not isinstance(scorecard, dict):
                fail("scorecard", "scorecard-unreadable")
            else:
                if scorecard.get("kind") != SCORECARD_KIND:
                    fail("scorecard", f"scorecard-kind-unknown:{scorecard.get('kind')!r}")
                if digest_of(scorecard) != qual.get("scorecardDigest"):
                    fail("scorecard", "scorecard-digest-mismatch")
                candidate = (_as_dict(scorecard.get("manifest"))).get("candidate") or {}
                if candidate.get("artifactDigest") != artifact_digest:
                    fail("scorecard", "scorecard-not-for-this-artifact")
                rv = (_as_dict(scorecard.get("manifest"))).get("receiptVerification") or {}
                if rv.get("receiptDigest") != manifest.get("receiptDigest"):
                    fail("scorecard", "scorecard-not-bound-to-this-receipt")
                if scorecard.get("qualification") != qual.get("status"):
                    fail("scorecard", "scorecard-status-drift")
                if scorecard.get("scorecardId") != qual.get("scorecardId"):
                    fail("scorecard", "scorecard-id-drift")
        ok("scorecard")
    else:
        out.checks["scorecard"] = "NOT_APPLICABLE"

    # 8. registrable stages: recomputed, never taken from the manifest ---------
    if not isinstance(stages, list) or any(s not in REGISTRABLE_STAGES for s in stages):
        fail("registrable-stages", f"registrable-stages-invalid:{stages!r}")
    else:
        shadow_ok = (
            manifest.get("exportMode") == "qualification"
            and bool(scorecard_file)
            and qual.get("status") == "PASS"
        )
        if "shadow" in stages and not shadow_ok:
            fail(
                "registrable-stages",
                "shadow-claimed-without-passing-qualification: a bundle may name shadow only "
                "when exported in qualification mode from a PASS scorecard",
            )
        if "offline" not in stages:
            fail("registrable-stages", "offline-not-registrable")
    ok("registrable-stages")

    # 9. mutable references ------------------------------------------------------
    base_ref = manifest.get("baseSnapshot")
    if isinstance(base_ref, dict):
        revision = str(base_ref.get("revision") or "")
        if not _IMMUTABLE_REVISION_RE.match(revision) or _is_mutable(revision):
            fail("mutable-refs", f"mutable-base-ref:{revision!r}")
        for key in ("snapshotId", "weightsDigest"):
            value = str(base_ref.get(key) or "")
            if value and value in revoked.base_snapshots:
                fail("revocations", f"revoked:base:{value}")
    elif receipt_kind == "adapter-run-receipt":
        fail("mutable-refs", "adapter-bundle-without-base-snapshot-ref")
    runtime = _as_dict(manifest.get("runtime"))
    image = runtime.get("imageDigest")
    if runtime.get("kind") == "vllm":
        if not image or not _DIGEST_RE.match(str(image)):
            fail(
                "mutable-refs",
                f"mutable-image-ref:{image!r}: the runtime image must be digest-pinned",
            )
    elif image and not _DIGEST_RE.match(str(image)):
        fail("mutable-refs", f"mutable-image-ref:{image!r}")
    if _is_mutable(manifest.get("modelVersion")):
        fail("mutable-refs", f"mutable-model-version:{manifest.get('modelVersion')!r}")
    ok("mutable-refs")

    # 10. revocations by digest ----------------------------------------------------
    if artifact_digest in revoked.artifact_digests:
        fail("revocations", f"revoked:artifact:{artifact_digest}")
    if computed in revoked.bundle_digests or (claimed and claimed in revoked.bundle_digests):
        fail("revocations", f"revoked:bundle:{computed}")
    ok("revocations")

    # 11. sbom / provenance / vulnerability records ------------------------------------
    for check, key in (
        ("sbom", "sbom"),
        ("provenance", "provenance"),
        ("vulnerability", "vulnerability"),
    ):
        block_doc = manifest.get(key) if isinstance(manifest.get(key), dict) else None
        if block_doc is None or not block_doc.get("file"):
            fail(check, f"{key}-record-missing")
            continue
        rel = str(block_doc["file"])
        if rel not in files:
            fail(check, f"{key}-file-not-listed:{rel}")
            continue
        if files.get(rel) != block_doc.get("sha256"):
            fail(check, f"{key}-sha256-drift:{rel}")
        if key == "vulnerability":
            status = block_doc.get("status")
            if status == "FAIL":
                fail(check, "vulnerability-scan-failed")
            elif status != "PASS":
                block(check, f"vulnerability-scan:{status or 'unknown'}")
        ok(check)

    return out


def readiness_verdict(
    verification: BundleVerification, *, require_vulnerability_scan: bool = True
) -> tuple[str, list[str]]:
    """``(verdict, blockers)`` for a replica: PASS serves; anything else
    withholds readiness. A blocked vulnerability scan is a blocker unless
    the deployment explicitly waives it (recorded by the caller)."""
    blockers = list(verification.issues)
    env = [
        b
        for b in verification.blocked
        if require_vulnerability_scan or not b.startswith("vulnerability-scan:")
    ]
    if blockers:
        return "FAIL", blockers
    if env:
        return "BLOCKED_REAL_ENV", env
    return "PASS", []


__all__ = [
    "ADAPTER_RECEIPT_KIND",
    "BUNDLE_FORMAT",
    "BUNDLE_MANIFEST",
    "BUNDLE_SIGNATURE",
    "BUNDLE_SIGNATURE_KIND",
    "MUTABLE_REF_TOKENS",
    "RECEIPT_KINDS",
    "REGISTRABLE_STAGES",
    "SCORECARD_KIND",
    "SIDECAR_FILES",
    "VERDICTS",
    "BundleVerification",
    "RevocationList",
    "canonical",
    "digest_of",
    "file_sha256_hex",
    "manifest_body_digest",
    "readiness_verdict",
    "verify_bundle_dir",
]
