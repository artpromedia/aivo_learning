"""Verified input materialization for the governed training entry point (C05).

``train_qlora.py`` used to verify the release/snapshot METADATA and then read
whatever local JSONL and held-out file it was pointed at. The metadata and
the bytes were never bound. This module closes that gap: the ONLY way real
training examples reach ``run_qlora`` is a :class:`MaterializedInputs`
produced here from a signed, approved, unrevoked release whose declared
objects were fetched by their exact storage keys, hashed BEFORE parsing,
checked row by row against the release's split and record index, screened
for private-origin classes, converted through one versioned transform and
SEALED (read-only files + a descriptor whose digest the run receipt
carries; :func:`reverify_sealed` re-hashes every file immediately before
dataset construction).

Steps, in order, each producing stable ``kebab-case:detail`` issue codes:

  (a) package — ``release-receipt.json`` signature, ``outcome == released``,
      ``receiptKind``, family ``aivo_educore_sft``; the manifest bytes
      (``releaseManifestBytesSha256``) and canonical digest
      (``releaseManifestDigest``); both release approvals (signature, scope,
      distinct approvers, no self-approval — the release family's own
      verifier); purpose ``model_training``; the bill of data's source
      classes; the revocation list;
  (b) objects — ONLY the shards the receipt declares (storage key, sha256,
      byte size, record count, split) and the record index, each fetched
      with bounded retries and verified by size + sha256 BEFORE parsing;
  (c) rows — count equals ``recordCount``; every record id is in the split
      report with the shard's split; every row is in the record index with
      the same shard/split/content hash; the row's rights source is in the
      bill of data; NO private-origin class (learner profile, IEP, chat
      transcript, classroom upload, organization transaction, uploaded
      syllabus, lesson-plan upload); no learner/tenant surrogate;
  (d) held-out groups DERIVED from the release's split/group fields (never
      from a CLI file), with a train/validation leakage check;
  (e) ``sft-record-to-adapter-example/1`` — the transform id, and per row
      the record id, rights source id, split and the sha256 of the exact
      prompt/response text (never the text itself) in a sealed hash list;
  (f) seal — ``chmod 0444`` on every materialized file and
      ``materialization-descriptor.json`` (``aivo.materialized-inputs/1``)
      with a content digest over everything except the timestamp.

Partial success does not exist: a persistently missing object, a digest
mismatch or an undeclared row leaves NO sealed descriptor and reports the
missing keys (``missingObjects``); an unreachable store is
``blocked_real_env``. The repository package (``ml/distill/releases/…``)
is a legitimate source ONLY on explicit request: it carries the manifests,
approvals and split/index files but no shards, so it can never claim live
seeding (``liveSeeding: not-verified``) and reports every absent shard as
``missing-object:<key>``.

Stdlib only; no torch, no transport library (the store object is injected).
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import os
import shutil
import stat as stat_mod
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.acquisition.receipts import find_credential_material, verify_document_signature
from aivo_ml.corpus.release_families import (
    RELEASE_FAMILIES,
    approvals_issues,
    digest_of,
    key_content_digest,
    load_approvals,
    record_content_hash,
    validate_family_key,
)
from aivo_ml.receipts import SigningKeyring
from aivo_ml.training.adapter_run import AdapterExample, HeldOutGroups

MATERIALIZATION_KIND = "aivo.materialized-inputs/1"
TRANSFORM_ID = "sft-record-to-adapter-example/1"
DESCRIPTOR_FILENAME = "materialization-descriptor.json"
ROW_HASHES_FILENAME = "row-hashes.jsonl"
SHARDS_SUBDIR = "shards"
EXAMPLES_SUBDIR = "adapter-examples"
SFT_FAMILY = "aivo_educore_sft"
RELEASE_RECEIPT_KIND = "aivo.release-receipt/1"
TRAINING_PURPOSE = "model_training"
TRAINING_CLASSIFICATION = "TRAINING_CANDIDATE"
MATERIALIZATION_OUTCOMES: tuple[str, ...] = ("materialized", "failed", "blocked_real_env")
MATERIALIZATION_SOURCES: tuple[str, ...] = ("artifact-store", "repository-package")
TRAINING_SPLITS: tuple[str, ...] = ("train", "validation")
#: Total attempts per object (the first try plus two retries).
FETCH_ATTEMPTS = 3

#: Origin classes that may NEVER become shared training data. A row whose
#: origin/provenance class normalises to one of these is refused; the list
#: is CLOSED and adding to it is a reviewed change (never remove).
PRIVATE_ORIGIN_CLASSES: frozenset[str] = frozenset(
    {
        "learner_profile",
        "iep",
        "chat_transcript",
        "classroom_upload",
        "org_transaction",
        "uploaded_syllabus",
        "lesson_plan_upload",
    }
)
#: The envelope fields an origin class may be declared in (the content text
#: is never scanned for this — it is data, not a declaration).
ORIGIN_FIELDS: tuple[str, ...] = (
    "dataOrigin",
    "originClass",
    "sourceClass",
    "recordOrigin",
    "provenanceClass",
    "origin",
)
#: Non-null values here bind a row to one learner / tenant: never shared.
PER_ENTITY_SURROGATE_FIELDS: tuple[str, ...] = ("learnerSurrogate", "tenantSurrogate")
#: The three separation dimensions the loop enforces (adapter_run.GROUP_FIELDS).
SEPARATION_FIELDS: tuple[str, ...] = ("sourceDocumentId", "templateFamily", "skillFamily")

#: Exception class names that mean the STORE could not be reached (a real
#: environment fact → blocked_real_env), classified by name so no transport
#: library is imported here.
UNREACHABLE_EXCEPTION_NAMES: frozenset[str] = frozenset(
    {
        "ObjectStoreUnavailable",
        "EndpointConnectionError",
        "ConnectTimeoutError",
        "ReadTimeoutError",
        "ConnectionClosedError",
        "NoCredentialsError",
        "PartialCredentialsError",
        "ConnectionError",
        "TimeoutError",
    }
)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


def _canonical_bytes(payload: Any) -> bytes:
    return (
        json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n"
    ).encode("utf-8")


def _load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def normalize_origin_class(value: Any) -> str:
    return str(value or "").strip().lower().replace("-", "_").replace(" ", "_")


def private_origin_hits(record: Mapping[str, Any]) -> list[str]:
    """``<field>=<class>`` for every private-origin declaration on a row's
    envelope (top level and a ``provenance`` mapping)."""
    hits: list[str] = []
    scopes: list[tuple[str, Mapping[str, Any]]] = [("", record)]
    provenance = record.get("provenance")
    if isinstance(provenance, Mapping):
        scopes.append(("provenance.", provenance))
    for prefix, scope in scopes:
        for name in ORIGIN_FIELDS:
            value = normalize_origin_class(scope.get(name))
            if value in PRIVATE_ORIGIN_CLASSES:
                hits.append(f"{prefix}{name}={value}")
    return hits


# ── sources ───────────────────────────────────────────────────────────


class SourceUnreachable(RuntimeError):
    """The store could not be reached: a real-environment fact."""


class ObjectMissing(FileNotFoundError):
    """The store answered, and the object is not there."""


class SourceRefused(RuntimeError):
    """The store refused the request (identity, key layout, provider error)."""


class ReleaseSource(Protocol):
    kind: str

    def fetch(self, key: str, dest: Path) -> None: ...

    def describe(self) -> dict[str, Any]: ...


@dataclass
class ArtifactStoreSource:
    """The authoritative path: an object store with the
    ``aivo_runpod.storage.ArtifactObjectStore`` surface (``get(key, dest)``,
    ``identity()``), fetching the exact storage keys the receipt names."""

    store: Any
    kind: str = "artifact-store"

    def fetch(self, key: str, dest: Path) -> None:
        try:
            self.store.get(key, dest)
        except FileNotFoundError as exc:
            raise ObjectMissing(key) from exc
        except Exception as exc:
            name = type(exc).__name__
            if name in UNREACHABLE_EXCEPTION_NAMES:
                raise SourceUnreachable(f"{name}:{key}") from exc
            raise SourceRefused(f"{name}:{key}:{str(exc)[:160]}") from exc

    def describe(self) -> dict[str, Any]:
        identity = getattr(self.store, "identity", None)
        return {
            "kind": self.kind,
            "identity": str(identity()) if callable(identity) else type(self.store).__name__,
        }


@dataclass
class RepositoryPackageSource:
    """The committed release package as an object source — ONLY on explicit
    operator request. It resolves a key to ``<release_dir>/shards/<file>`` or
    ``<release_dir>/<file>``; whatever is not committed is reported missing.
    Nothing read from here is evidence of live seeding."""

    release_dir: Path
    kind: str = "repository-package"

    def fetch(self, key: str, dest: Path) -> None:
        filename = key.rsplit("/", 1)[-1]
        for candidate in (self.release_dir / SHARDS_SUBDIR / filename, self.release_dir / filename):
            if candidate.is_file() and not candidate.is_symlink():
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(candidate, dest)
                return
        raise ObjectMissing(key)

    def describe(self) -> dict[str, Any]:
        return {"kind": self.kind, "identity": f"repository-package:{self.release_dir.name}"}


# ── request / result ──────────────────────────────────────────────────


@dataclass(frozen=True)
class MaterializationRequest:
    """What to materialize and what it must prove itself against."""

    release_id: str
    release_dir: Path
    expected_release_manifest_digest: str
    expected_dataset_manifest_digest: str
    source: ReleaseSource
    dest_dir: Path
    keyring: SigningKeyring | None
    revocation_list_path: Path | None = None


@dataclass
class MaterializedInputs:
    """The sealed, verified inputs a real run consumes — and nothing else."""

    descriptor: dict[str, Any]
    descriptor_path: Path
    dest_dir: Path
    train_examples: list[AdapterExample]
    validation_examples: list[AdapterExample]
    heldout: HeldOutGroups

    @property
    def digest(self) -> str:
        return str(self.descriptor["contentDigest"])

    @property
    def release_id(self) -> str:
        return str(self.descriptor["releaseId"])

    @property
    def dataset_manifest_digest(self) -> str:
        return str(self.descriptor["datasetManifestDigest"])

    @property
    def release_manifest_digest(self) -> str:
        return str(self.descriptor["releaseManifestDigest"])

    def summary(self) -> dict[str, Any]:
        """Receipt-safe projection: ids, digests and counts only."""
        return {
            "kind": MATERIALIZATION_KIND,
            "releaseId": self.release_id,
            "releaseManifestDigest": self.release_manifest_digest,
            "datasetManifestDigest": self.dataset_manifest_digest,
            "materializationSource": self.descriptor.get("materializationSource"),
            "liveSeeding": self.descriptor.get("liveSeeding"),
            "rowCounts": dict(self.descriptor.get("rowCounts") or {}),
            "transformId": self.descriptor.get("transformId"),
            "rowHashListDigest": self.descriptor.get("rowHashListDigest"),
            "contentDigest": self.digest,
        }


@dataclass
class MaterializationResult:
    outcome: str
    issues: list[str] = field(default_factory=list)
    missing_objects: list[str] = field(default_factory=list)
    retries: list[dict[str, Any]] = field(default_factory=list)
    inputs: MaterializedInputs | None = None
    source: dict[str, Any] = field(default_factory=dict)
    release_id: str | None = None
    reused: bool = False

    @property
    def ok(self) -> bool:
        return self.outcome == "materialized" and self.inputs is not None

    def to_dict(self) -> dict[str, Any]:
        """Redacted report: outcome, issue codes, missing keys, retries,
        digests and counts. Never row text, never a host path, never a
        credential-shaped string."""
        body: dict[str, Any] = {
            "kind": "aivo.materialization-report/1",
            "outcome": self.outcome,
            "releaseId": self.release_id,
            "issues": sorted(dict.fromkeys(self.issues)),
            "missingObjects": sorted(dict.fromkeys(self.missing_objects)),
            "retries": list(self.retries),
            "source": dict(self.source),
            "reused": self.reused,
            "descriptor": self.inputs.summary() if self.inputs is not None else None,
            "descriptorDigest": self.inputs.digest if self.inputs is not None else None,
        }
        return _redact(body)


def _redact(payload: dict[str, Any]) -> dict[str, Any]:
    """Replace every credential-shaped string with a marker (structural
    hygiene: an error message that echoed a presigned URL never lands in a
    receipt)."""
    hits = find_credential_material(payload)
    if not hits:
        return payload

    def scrub(value: Any) -> Any:
        if isinstance(value, str):
            return "[redacted-credential-material]" if find_credential_material(value) else value
        if isinstance(value, dict):
            return {k: scrub(v) for k, v in value.items()}
        if isinstance(value, list):
            return [scrub(v) for v in value]
        return value

    return scrub(payload)


# ── (a) package verification ──────────────────────────────────────────


@dataclass
class _Package:
    receipt: dict[str, Any]
    manifest: dict[str, Any]
    manifest_bytes_sha256: str
    manifest_digest: str
    bill_of_data: dict[str, Any]
    split_report: dict[str, Any]
    split_report_digest: str
    shards: list[dict[str, Any]]
    index_key: str
    index_digest: str
    group_fields: list[str]
    declared_sources: set[str]
    record_index: dict[str, Any] | None = None


def _verify_package(request: MaterializationRequest) -> tuple[_Package | None, list[str], bool]:
    """(package, issues, blocked). ``blocked`` when a signature could not be
    verified for lack of a keyring — an environment fact, not a contradiction."""
    base = Path(request.release_dir)
    issues: list[str] = []
    blocked = False
    receipt_path = base / "release-receipt.json"
    manifest_path = base / "release-manifest.json"
    if not receipt_path.is_file():
        return None, ["release-receipt-missing"], False
    if not manifest_path.is_file():
        return None, ["release-manifest-missing"], False
    try:
        receipt = _load_json(receipt_path)
        manifest_bytes = manifest_path.read_bytes()
        manifest = json.loads(manifest_bytes.decode("utf-8"))
    except (ValueError, UnicodeDecodeError) as exc:
        return None, [f"release-package-unreadable:{type(exc).__name__}"], False
    if not isinstance(receipt, dict) or not isinstance(manifest, dict):
        return None, ["release-package-not-object"], False

    if receipt.get("receiptKind") != RELEASE_RECEIPT_KIND:
        issues.append(f"release-receipt-kind:{receipt.get('receiptKind')!r}")
    if receipt.get("outcome") != "released":
        issues.append(f"release-outcome:{receipt.get('outcome')!r}")
    if receipt.get("family") != SFT_FAMILY:
        issues.append(f"release-family-not-sft:{receipt.get('family')!r}")
    if receipt.get("releaseId") != request.release_id:
        issues.append(f"release-id-mismatch:{receipt.get('releaseId')!r}!={request.release_id!r}")
    signature = receipt.get("signature")
    if not isinstance(signature, Mapping):
        issues.append("release-receipt-unsigned")
    elif request.keyring is None:
        blocked = True
        issues.append("release-receipt-signature-unverifiable:no-keyring")
    else:
        payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
        issues.extend(
            f"release-receipt-signature:{i}"
            for i in verify_document_signature(payload, dict(signature), request.keyring)
        )

    bytes_sha = _sha256_bytes(manifest_bytes)
    if receipt.get("releaseManifestBytesSha256") != bytes_sha:
        issues.append("release-manifest-bytes-sha256-mismatch")
    manifest_digest = digest_of(manifest)
    if receipt.get("releaseManifestDigest") != manifest_digest:
        issues.append("release-manifest-digest-mismatch: the manifest is not the one signed")
    if manifest_digest != request.expected_release_manifest_digest:
        issues.append(
            f"release-manifest-digest-not-expected:{manifest_digest}!="
            f"{request.expected_release_manifest_digest}"
        )
    family = RELEASE_FAMILIES[SFT_FAMILY]
    if manifest.get("family") != SFT_FAMILY:
        issues.append(f"release-manifest-family-not-sft:{manifest.get('family')!r}")
    if manifest.get("manifestKind") != family.manifest_kind:
        issues.append(f"release-manifest-kind:{manifest.get('manifestKind')!r}")
    if manifest.get("releaseId") != request.release_id:
        issues.append("release-manifest-id-mismatch")
    if manifest.get("purposeClass") != family.purpose_class:
        issues.append(f"release-purpose-class:{manifest.get('purposeClass')!r}")
    if manifest.get("releasePurpose") != TRAINING_PURPOSE:
        issues.append(f"release-purpose-not-training:{manifest.get('releasePurpose')!r}")
    if manifest.get("recordKind") != family.record_kind:
        issues.append(f"release-record-kind:{manifest.get('recordKind')!r}")
    if manifest.get("datasetManifestDigest") != request.expected_dataset_manifest_digest:
        issues.append(
            f"dataset-manifest-digest-not-expected:{manifest.get('datasetManifestDigest')!r}!="
            f"{request.expected_dataset_manifest_digest!r}"
        )
    if receipt.get("datasetReceiptDigest") != manifest.get("datasetReceiptDigest"):
        issues.append("dataset-receipt-digest-differs-between-manifest-and-receipt")

    # approvals — the release family's own verifier (scope, signatures,
    # distinct approvers, no self-approval), plus the release id binding
    approvals = load_approvals(base)
    if request.keyring is None and approvals:
        blocked = True
    for problem in approvals_issues(
        approvals,
        manifest_digest,
        str(manifest.get("reportsDigest") or ""),
        str(receipt.get("releaser") or ""),
        request.keyring,
    ):
        issues.append(f"approval:{problem}")
    for approval in approvals:
        if approval.release_id != request.release_id:
            issues.append(f"approval-release-id-mismatch:{approval.kind}")

    # bill of data — the source classes and purposes this release trains on
    bill, bill_issues = _load_bound_artifact(base, manifest, "bill-of-data.json")
    issues.extend(bill_issues)
    declared_sources: set[str] = set()
    for source in bill.get("sources") or []:
        if not isinstance(source, Mapping):
            issues.append("bill-of-data-source-shape")
            continue
        sid = str(source.get("rightsSourceId") or source.get("sourceCardId") or "")
        declared_sources.add(sid)
        if source.get("classification") != TRAINING_CLASSIFICATION:
            issues.append(
                f"source-classification-not-training:{sid}:{source.get('classification')}"
            )
        if TRAINING_PURPOSE not in (source.get("permittedPurposes") or []):
            issues.append(f"source-purpose-excludes-training:{sid}")
        if source.get("revoked"):
            issues.append(f"source-revoked:{sid}")
        origin = normalize_origin_class(source.get("dataOrigin"))
        if origin in PRIVATE_ORIGIN_CLASSES:
            issues.append(f"source-private-origin:{sid}:{origin}")
    refs = {str(r.get("rightsSourceId")) for r in manifest.get("sourceRefs") or [] if r}
    if refs and refs != declared_sources:
        issues.append("source-refs-differ-from-bill-of-data")
    if not declared_sources:
        issues.append("bill-of-data-declares-no-sources")

    issues.extend(_revocation_issues(request, manifest, receipt, declared_sources))

    # split report — bound by the manifest's report digests
    split_report, split_digest, split_issues = _load_split_report(base, manifest)
    issues.extend(split_issues)

    # shards — declared by the receipt, bound by the manifest
    shards, shard_issues = _declared_shards(receipt, manifest)
    issues.extend(shard_issues)

    index_key, index_digest = "", ""
    for index in manifest.get("indexes") or []:
        if isinstance(index, Mapping) and index.get("indexKind") == "record_index":
            index_key = str(index.get("storageKey") or "")
            index_digest = str(index.get("digest") or "")
    if not index_key or not index_digest or index_key != _receipt_index_key(receipt):
        issues.append("record-index-not-declared-by-receipt-and-manifest")

    group_fields = list(
        (manifest.get("splits") or {}).get("groupFields") or split_report.get("groupFields") or []
    )
    missing_fields = [f for f in SEPARATION_FIELDS if f not in group_fields]
    if missing_fields:
        issues.append(f"group-fields-insufficient:{','.join(missing_fields)}")

    package = _Package(
        receipt=receipt,
        manifest=manifest,
        manifest_bytes_sha256=bytes_sha,
        manifest_digest=manifest_digest,
        bill_of_data=bill,
        split_report=split_report,
        split_report_digest=split_digest,
        shards=shards,
        index_key=index_key,
        index_digest=index_digest,
        group_fields=group_fields,
        declared_sources=declared_sources,
    )
    return package, issues, blocked


def _receipt_index_key(receipt: Mapping[str, Any]) -> str:
    for index in receipt.get("indexes") or []:
        if isinstance(index, Mapping) and index.get("indexKind") == "record_index":
            return str(index.get("storageKey") or "")
    return ""


def _load_bound_artifact(
    base: Path, manifest: Mapping[str, Any], name: str
) -> tuple[dict[str, Any], list[str]]:
    ref = (manifest.get("artifacts") or {}).get(name)
    path = base / name
    if not isinstance(ref, Mapping) or not ref.get("digest"):
        return {}, [f"artifact-not-bound-by-manifest:{name}"]
    if not path.is_file():
        return {}, [f"artifact-missing-in-release-dir:{name}"]
    try:
        doc = _load_json(path)
    except (ValueError, UnicodeDecodeError):
        return {}, [f"artifact-unreadable:{name}"]
    if not isinstance(doc, dict):
        return {}, [f"artifact-not-object:{name}"]
    if digest_of(doc) != ref.get("digest"):
        return {}, [f"artifact-digest-mismatch:{name}"]
    return doc, []


def _load_split_report(
    base: Path, manifest: Mapping[str, Any]
) -> tuple[dict[str, Any], str, list[str]]:
    expected = str((manifest.get("reportDigests") or {}).get("splitReport") or "")
    if not expected:
        return {}, "", ["split-report-not-bound-by-manifest"]
    for candidate in (base / "bundle" / "splitReport.json", base / "splits.json"):
        if not candidate.is_file():
            continue
        try:
            doc = _load_json(candidate)
        except (ValueError, UnicodeDecodeError):
            return {}, "", [f"split-report-unreadable:{candidate.name}"]
        if not isinstance(doc, dict):
            return {}, "", [f"split-report-not-object:{candidate.name}"]
        actual = digest_of(doc)
        if actual != expected:
            return {}, actual, [f"split-report-digest-mismatch:{candidate.name}"]
        issues: list[str] = []
        declared = manifest.get("splits") or {}
        if declared.get("scheme") not in (None, doc.get("scheme")):
            issues.append("split-scheme-differs-from-manifest")
        if declared.get("counts") not in (None, doc.get("counts")):
            issues.append("split-counts-differ-from-manifest")
        if not isinstance(doc.get("assignments"), Mapping):
            issues.append("split-report-without-assignments")
        return doc, actual, issues
    return {}, "", ["split-report-missing"]


def _declared_shards(
    receipt: Mapping[str, Any], manifest: Mapping[str, Any]
) -> tuple[list[dict[str, Any]], list[str]]:
    family = RELEASE_FAMILIES[SFT_FAMILY]
    issues: list[str] = []
    manifest_rows = {
        str(r.get("storageKey")): r for r in manifest.get("shards") or [] if isinstance(r, Mapping)
    }
    shards: list[dict[str, Any]] = []
    seen: set[str] = set()
    for row in receipt.get("shards") or []:
        if not isinstance(row, Mapping):
            issues.append("shard-row-shape")
            continue
        key = str(row.get("storageKey") or "")
        sha = str(row.get("sha256") or "")
        seen.add(key)
        for problem in validate_family_key(key, family):
            issues.append(f"shard-key-invalid:{key}:{problem}")
        if key_content_digest(key) != sha:
            issues.append(f"shard-key-does-not-name-digest:{key}")
        bound = manifest_rows.get(key)
        if bound is None or bound.get("sha256") != sha:
            issues.append(f"shard-not-in-manifest:{key}")
        elif (bound.get("byteSize"), bound.get("recordCount"), bound.get("split")) != (
            row.get("byteSize"),
            row.get("recordCount"),
            row.get("split"),
        ):
            issues.append(f"shard-differs-between-manifest-and-receipt:{key}")
        if row.get("split") not in TRAINING_SPLITS:
            issues.append(f"shard-split-unknown:{key}:{row.get('split')!r}")
        byte_size, record_count = row.get("byteSize"), row.get("recordCount")
        if (
            not isinstance(byte_size, int)
            or not isinstance(record_count, int)
            or isinstance(byte_size, bool)
            or isinstance(record_count, bool)
        ):
            issues.append(f"shard-row-not-numeric:{key}")
            continue
        shards.append(
            {
                "storageKey": key,
                "sha256": sha,
                "byteSize": byte_size,
                "recordCount": record_count,
                "split": str(row.get("split")),
            }
        )
    for key in sorted(set(manifest_rows) - seen):
        issues.append(f"shard-not-bound-by-receipt:{key}")
    if not shards:
        issues.append("no-shards-declared")
    declared_total = sum(s["recordCount"] for s in shards)
    if manifest.get("recordCount") not in (None, declared_total):
        issues.append(f"record-count-mismatch:{declared_total}!={manifest.get('recordCount')}")
    return shards, issues


def _revocation_issues(
    request: MaterializationRequest,
    manifest: Mapping[str, Any],
    receipt: Mapping[str, Any],
    declared_sources: set[str],
) -> list[str]:
    if request.revocation_list_path is None:
        return []
    from aivo_ml.bundle.verify import RevocationList

    try:
        revoked = RevocationList.load(Path(request.revocation_list_path))
    except (OSError, ValueError) as exc:
        return [f"revocation-list-unreadable:{type(exc).__name__}"]
    issues: list[str] = []
    ids = set(declared_sources) | {request.release_id}
    for ref in manifest.get("sourceRefs") or []:
        if isinstance(ref, Mapping):
            ids.add(str(ref.get("sourceCardId") or ""))
            ids.add(str(ref.get("rightsSourceId") or ""))
    for hit in sorted(ids & revoked.sources):
        issues.append(f"source-revoked-by-list:{hit}")
    digests = {
        str(manifest.get("datasetManifestDigest") or ""),
        str(receipt.get("releaseManifestDigest") or ""),
        str(receipt.get("datasetReceiptDigest") or ""),
    }
    for hit in sorted(digests & (revoked.artifact_digests | revoked.bundle_digests)):
        issues.append(f"release-revoked-by-list:{hit}")
    return issues


# ── (b) objects ───────────────────────────────────────────────────────


@dataclass
class _Fetch:
    key: str
    attempts: int
    status: str  # fetched | missing | unreachable | refused
    detail: str = ""


def _fetch_with_retry(source: ReleaseSource, key: str, dest: Path) -> _Fetch:
    last_status, last_detail = "refused", ""
    for attempt in range(1, FETCH_ATTEMPTS + 1):
        dest.unlink(missing_ok=True)
        try:
            source.fetch(key, dest)
        except ObjectMissing:
            last_status, last_detail = "missing", ""
        except SourceUnreachable as exc:
            last_status, last_detail = "unreachable", str(exc)[:120]
        except SourceRefused as exc:
            last_status, last_detail = "refused", str(exc)[:160]
        else:
            if dest.is_file():
                return _Fetch(key, attempt, "fetched")
            last_status, last_detail = "missing", "no-file-written"
    return _Fetch(key, FETCH_ATTEMPTS, last_status, last_detail)


def _verified_bytes(path: Path, sha256: str, byte_size: int | None, label: str) -> list[str]:
    """Size and sha256 of a fetched object — BEFORE anything parses it."""
    issues: list[str] = []
    st = path.lstat()
    if stat_mod.S_ISLNK(st.st_mode) or not stat_mod.S_ISREG(st.st_mode):
        return [f"object-special-file:{label}"]
    if byte_size is not None and st.st_size != byte_size:
        issues.append(f"shard-size-mismatch:{label}:{st.st_size}!={byte_size}")
    if _sha256_file(path) != sha256:
        issues.append(f"shard-digest-mismatch:{label}")
    return issues


# ── (c) rows ──────────────────────────────────────────────────────────


def _parse_shard(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    with path.open(encoding="utf-8") as handle:
        for raw in handle:
            line = raw.strip()
            if not line:
                continue
            row = json.loads(line)
            if not isinstance(row, dict):
                raise ValueError("shard line is not a JSON object")
            rows.append(row)
    return rows


def _row_issues(
    row: Mapping[str, Any],
    shard: Mapping[str, Any],
    package: _Package,
    seen_ids: set[str],
) -> tuple[str, list[str]]:
    rid = str(row.get("recordId") or "")
    if not rid:
        return "", ["row-id-missing"]
    issues: list[str] = []
    if rid in seen_ids:
        issues.append(f"row-id-duplicated:{rid}")
    assignments = package.split_report.get("assignments") or {}
    assigned = assignments.get(rid)
    if assigned is None:
        issues.append(f"row-not-in-splits:{rid}")
    elif assigned != shard["split"]:
        issues.append(f"row-split-mismatch:{rid}:{assigned}!={shard['split']}")
    entry = (package.record_index or {}).get(rid)
    if not isinstance(entry, Mapping):
        issues.append(f"row-not-in-record-index:{rid}")
    else:
        if entry.get("shardSha256") != shard["sha256"]:
            issues.append(f"row-index-shard-mismatch:{rid}")
        if entry.get("split") != shard["split"]:
            issues.append(f"row-index-split-mismatch:{rid}")
        if entry.get("contentSha256") != record_content_hash(row):
            issues.append(f"row-content-hash-mismatch:{rid}")
        if entry.get("rightsSourceId") != row.get("rightsSourceId"):
            issues.append(f"row-index-source-mismatch:{rid}")
    source_id = str(row.get("rightsSourceId") or "")
    if source_id not in package.declared_sources:
        issues.append(f"row-source-undeclared:{rid}:{source_id or 'none'}")
    if row.get("recordKind") != RELEASE_FAMILIES[SFT_FAMILY].record_kind:
        issues.append(f"row-kind-not-sft:{rid}:{row.get('recordKind')!r}")
    if row.get("releasePurpose") not in (None, TRAINING_PURPOSE):
        issues.append(f"row-purpose-not-training:{rid}:{row.get('releasePurpose')!r}")
    for hit in private_origin_hits(row):
        issues.append(f"row-private-origin:{rid}:{hit}")
    for name in PER_ENTITY_SURROGATE_FIELDS:
        if row.get(name) not in (None, ""):
            issues.append(f"row-per-entity-surrogate:{rid}:{name}")
    content = row.get("content")
    if not isinstance(content, Mapping) or not all(
        isinstance(content.get(k), str) and content.get(k, "").strip()
        for k in ("prompt", "response")
    ):
        issues.append(f"row-content-invalid:{rid}")
    for name in SEPARATION_FIELDS:
        if not str(row.get(name) or "").strip():
            issues.append(f"row-group-field-missing:{rid}:{name}")
    return rid, issues


# ── (e) transform ─────────────────────────────────────────────────────


def to_adapter_example(row: Mapping[str, Any]) -> AdapterExample:
    """``sft-record-to-adapter-example/1``: the released SFT envelope +
    content → the loop's example. Metadata only from the envelope; the
    text only from ``content.prompt`` / ``content.response``."""
    raw_content = row.get("content")
    content: Mapping[str, Any] = raw_content if isinstance(raw_content, Mapping) else {}
    return AdapterExample(
        prompt=str(content.get("prompt", "")),
        response=str(content.get("response", "")),
        source_document_id=str(row.get("sourceDocumentId", "")),
        template_family=str(row.get("templateFamily", "")),
        skill_family=str(row.get("skillFamily", "")),
        tutor=str(row.get("tutor") or "shared"),
        slice=str(row.get("slice") or content.get("slice") or "general"),
    )


def _row_hash_record(rid: str, row: Mapping[str, Any], split: str) -> dict[str, Any]:
    example = to_adapter_example(row)
    return {
        "recordId": rid,
        "sourceId": str(row.get("rightsSourceId") or ""),
        "split": split,
        "inputSha256": _sha256_bytes(example.prompt.encode("utf-8")),
        "outputSha256": _sha256_bytes(example.response.encode("utf-8")),
    }


def _example_record(example: AdapterExample, rid: str) -> dict[str, Any]:
    return {
        "recordId": rid,
        "prompt": example.prompt,
        "response": example.response,
        "sourceDocumentId": example.source_document_id,
        "templateFamily": example.template_family,
        "skillFamily": example.skill_family,
        "tutor": example.tutor,
        "slice": example.slice,
    }


# ── (f) seal / reverify ───────────────────────────────────────────────


def _content_digest(descriptor: Mapping[str, Any]) -> str:
    return digest_of(
        {k: v for k, v in descriptor.items() if k not in ("sealedAt", "contentDigest")}
    )


def _seal_file(path: Path) -> bool:
    try:
        os.chmod(path, 0o444)
    except OSError:
        return False
    return True


def reverify_sealed(descriptor_path: str | Path) -> list[str]:
    """Re-hash EVERY sealed file against the descriptor, verify the
    descriptor's own digest and refuse strays. Called by the training entry
    point immediately before dataset construction. Empty = intact."""
    path = Path(descriptor_path)
    if not path.is_file():
        return ["materialization-descriptor-missing"]
    try:
        descriptor = _load_json(path)
    except (ValueError, UnicodeDecodeError):
        return ["materialization-descriptor-unreadable"]
    if not isinstance(descriptor, dict) or descriptor.get("kind") != MATERIALIZATION_KIND:
        return ["materialization-descriptor-kind"]
    issues: list[str] = []
    if _content_digest(descriptor) != descriptor.get("contentDigest"):
        issues.append("materialization-descriptor-modified")
    root = path.parent
    listed: set[str] = set()
    enforce_mode = bool(descriptor.get("readOnlyEnforced"))
    for entry in descriptor.get("files") or []:
        rel = str(entry.get("path") or "")
        listed.add(rel)
        target = root / rel
        if not rel or ".." in rel.split("/") or rel.startswith("/"):
            issues.append(f"materialized-input-path-unsafe:{rel}")
            continue
        if not target.exists():
            issues.append(f"materialized-input-missing:{rel}")
            continue
        st = target.lstat()
        if stat_mod.S_ISLNK(st.st_mode) or not stat_mod.S_ISREG(st.st_mode):
            issues.append(f"materialized-input-special-file:{rel}")
            continue
        if st.st_size != entry.get("byteSize") or _sha256_file(target) != entry.get("sha256"):
            issues.append(f"materialized-input-modified:{rel}")
        if enforce_mode and st.st_mode & 0o222:
            issues.append(f"materialized-input-writable:{rel}")
    for stray in sorted(p for p in root.rglob("*") if p.is_file() or p.is_symlink()):
        rel = stray.relative_to(root).as_posix()
        if rel != DESCRIPTOR_FILENAME and rel not in listed:
            issues.append(f"materialized-input-extra:{rel}")
    return issues


def load_materialized(descriptor_path: str | Path) -> tuple[MaterializedInputs | None, list[str]]:
    """Rebuild :class:`MaterializedInputs` from a sealed directory after
    re-verifying every file. ``(None, issues)`` when the seal is broken."""
    issues = reverify_sealed(descriptor_path)
    if issues:
        return None, issues
    path = Path(descriptor_path)
    descriptor = _load_json(path)
    root = path.parent
    examples: dict[str, list[AdapterExample]] = {}
    for split in TRAINING_SPLITS:
        rows = _parse_shard(root / EXAMPLES_SUBDIR / f"{split}.jsonl")
        examples[split] = [AdapterExample.from_record(r) for r in rows]
        expected = (descriptor.get("rowCounts") or {}).get(split)
        if expected != len(examples[split]):
            issues.append(f"materialized-row-count-mismatch:{split}")
    if issues:
        return None, issues
    heldout_raw = descriptor.get("heldOutGroups") or {}
    heldout = HeldOutGroups(
        source_document_ids=frozenset(heldout_raw.get("sourceDocumentIds") or ()),
        template_families=frozenset(heldout_raw.get("templateFamilies") or ()),
        skill_families=frozenset(heldout_raw.get("skillFamilies") or ()),
    )
    return (
        MaterializedInputs(
            descriptor=descriptor,
            descriptor_path=path,
            dest_dir=root,
            train_examples=examples["train"],
            validation_examples=examples["validation"],
            heldout=heldout,
        ),
        [],
    )


# ── the entry point ───────────────────────────────────────────────────


def materialize(request: MaterializationRequest) -> MaterializationResult:
    """Steps (a) to (f). Never partial: a failed or blocked materialization
    leaves no descriptor and removes what it fetched."""
    dest = Path(request.dest_dir)
    result = MaterializationResult(
        outcome="failed", source=request.source.describe(), release_id=request.release_id
    )
    descriptor_path = dest / DESCRIPTOR_FILENAME
    if descriptor_path.exists():
        # Idempotent re-entry: a sealed, intact materialization of THIS
        # release is reused; anything else is refused, never overwritten.
        inputs, load_issues = load_materialized(descriptor_path)
        if inputs is not None and (
            inputs.release_id,
            inputs.release_manifest_digest,
            inputs.dataset_manifest_digest,
        ) == (
            request.release_id,
            request.expected_release_manifest_digest,
            request.expected_dataset_manifest_digest,
        ):
            result.outcome, result.inputs, result.reused = "materialized", inputs, True
            return result
        result.issues.append("materialize-dir-sealed-for-other-inputs")
        result.issues.extend(load_issues)
        return result
    if dest.exists() and any(dest.iterdir()):
        result.issues.append("materialize-dir-not-empty")
        return result

    package, issues, blocked = _verify_package(request)
    result.issues.extend(issues)
    if package is None or issues:
        result.outcome = "blocked_real_env" if blocked else "failed"
        return result

    created = not dest.exists()
    dest.mkdir(parents=True, exist_ok=True)
    (dest / SHARDS_SUBDIR).mkdir(exist_ok=True)
    (dest / EXAMPLES_SUBDIR).mkdir(exist_ok=True)
    try:
        return _materialize_objects(request, package, dest, result)
    finally:
        if result.outcome != "materialized":
            _cleanup_partial(dest, created)


def _cleanup_partial(dest: Path, created: bool) -> None:
    for child in sorted(dest.rglob("*"), reverse=True):
        try:
            if child.is_file() or child.is_symlink():
                os.chmod(child, 0o644)
                child.unlink()
            elif child.is_dir():
                child.rmdir()
        except OSError:
            continue
    if created:
        with contextlib.suppress(OSError):
            dest.rmdir()


def _materialize_objects(
    request: MaterializationRequest,
    package: _Package,
    dest: Path,
    result: MaterializationResult,
) -> MaterializationResult:
    issues: list[str] = []
    unreachable = False
    files: list[dict[str, Any]] = []
    shard_paths: list[tuple[dict[str, Any], Path, str]] = []

    # (b) the declared shards — bytes verified before any parse
    for index, shard in enumerate(package.shards):
        key = shard["storageKey"]
        filename = f"{shard['split']}-{index:05d}.jsonl"
        target = dest / SHARDS_SUBDIR / filename
        fetch = _fetch_with_retry(request.source, key, target)
        if fetch.attempts > 1:
            result.retries.append({"key": key, "attempts": fetch.attempts, "status": fetch.status})
        if fetch.status == "fetched":
            problems = _verified_bytes(target, shard["sha256"], shard["byteSize"], key)
            issues.extend(problems)
            if not problems:
                shard_paths.append((shard, target, f"{SHARDS_SUBDIR}/{filename}"))
            continue
        if fetch.status == "missing":
            result.missing_objects.append(key)
            issues.append(f"missing-object:{key}")
        elif fetch.status == "unreachable":
            unreachable = True
            issues.append(f"store-unreachable:{key}:{fetch.detail}")
        else:
            issues.append(f"store-refused:{key}:{fetch.detail}")

    # the record index — same treatment
    index_target = dest / "record-index.json"
    fetch = _fetch_with_retry(request.source, package.index_key, index_target)
    if fetch.attempts > 1:
        result.retries.append(
            {"key": package.index_key, "attempts": fetch.attempts, "status": fetch.status}
        )
    record_index: dict[str, Any] | None = None
    if fetch.status == "fetched":
        expected = package.index_digest.removeprefix("sha256:")
        raw = index_target.read_bytes()
        verification = "bytes" if _sha256_bytes(raw) == expected else None
        parsed: Any = None
        if verification is None:
            try:
                parsed = json.loads(raw.decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                parsed = None
            if parsed is not None and _sha256_bytes(_canonical_bytes(parsed)) == expected:
                verification = "canonical"
        if verification is None:
            issues.append(f"record-index-digest-mismatch:{package.index_key}")
        else:
            parsed = parsed if parsed is not None else json.loads(raw.decode("utf-8"))
            records = parsed.get("records") if isinstance(parsed, dict) else None
            if not isinstance(records, dict):
                issues.append("record-index-without-records")
            else:
                record_index = records
    elif fetch.status == "missing":
        result.missing_objects.append(package.index_key)
        issues.append(f"missing-object:{package.index_key}")
    elif fetch.status == "unreachable":
        unreachable = True
        issues.append(f"store-unreachable:{package.index_key}:{fetch.detail}")
    else:
        issues.append(f"store-refused:{package.index_key}:{fetch.detail}")

    if issues:
        result.issues.extend(issues)
        result.outcome = "blocked_real_env" if unreachable else "failed"
        return result
    package.record_index = record_index

    # (c) rows
    seen_ids: set[str] = set()
    per_split_rows: dict[str, list[tuple[str, dict[str, Any]]]] = {s: [] for s in TRAINING_SPLITS}
    for shard, path, rel in shard_paths:
        try:
            rows = _parse_shard(path)
        except (ValueError, UnicodeDecodeError) as exc:
            issues.append(f"shard-unparseable:{shard['storageKey']}:{type(exc).__name__}")
            continue
        if len(rows) != shard["recordCount"]:
            issues.append(
                f"shard-record-count-mismatch:{shard['storageKey']}:{len(rows)}!="
                f"{shard['recordCount']}"
            )
        for row in rows:
            rid, row_problems = _row_issues(row, shard, package, seen_ids)
            issues.extend(row_problems)
            if rid:
                seen_ids.add(rid)
            if not row_problems:
                example = to_adapter_example(row)
                issues.extend(f"row-example-invalid:{rid}:{p}" for p in example.validate())
                per_split_rows[shard["split"]].append((rid, row))
        files.append({"path": rel, "sha256": shard["sha256"], "byteSize": shard["byteSize"]})
    assignments = package.split_report.get("assignments") or {}
    for rid in sorted(set(assignments) - seen_ids):
        issues.append(f"split-assignment-without-row:{rid}")
    counts = {split: len(rows) for split, rows in per_split_rows.items()}
    declared_counts = package.split_report.get("counts") or {}
    for split in TRAINING_SPLITS:
        if declared_counts.get(split, 0) != counts.get(split, 0):
            issues.append(
                f"split-count-mismatch:{split}:{counts.get(split, 0)}!={declared_counts.get(split, 0)}"
            )
    if issues:
        result.issues.extend(issues)
        return result

    # (d) held-out groups from the release's own split
    heldout, leakage = _derive_heldout(per_split_rows)
    if leakage:
        result.issues.extend(leakage)
        return result

    # (e) transform + per-row hash list
    examples: dict[str, list[AdapterExample]] = {}
    row_hashes: list[dict[str, Any]] = []
    for split in TRAINING_SPLITS:
        examples[split] = []
        for rid, row in per_split_rows[split]:
            examples[split].append(to_adapter_example(row))
            row_hashes.append(_row_hash_record(rid, row, split))
        target = dest / EXAMPLES_SUBDIR / f"{split}.jsonl"
        payload = "".join(
            json.dumps(_example_record(ex, rid), sort_keys=True, ensure_ascii=False) + "\n"
            for (rid, _row), ex in zip(per_split_rows[split], examples[split], strict=True)
        ).encode("utf-8")
        target.write_bytes(payload)
        files.append(
            {
                "path": f"{EXAMPLES_SUBDIR}/{split}.jsonl",
                "sha256": _sha256_bytes(payload),
                "byteSize": len(payload),
            }
        )
    hashes_payload = "".join(json.dumps(h, sort_keys=True) + "\n" for h in row_hashes).encode()
    (dest / ROW_HASHES_FILENAME).write_bytes(hashes_payload)
    files.append(
        {
            "path": ROW_HASHES_FILENAME,
            "sha256": _sha256_bytes(hashes_payload),
            "byteSize": len(hashes_payload),
        }
    )
    files.append(
        {
            "path": "record-index.json",
            "sha256": _sha256_file(index_target),
            "byteSize": index_target.stat().st_size,
        }
    )

    # (f) seal
    read_only = all(_seal_file(dest / f["path"]) for f in files)
    receipt_payload = {
        k: v for k, v in package.receipt.items() if k not in ("signature", "unsignedAllowed")
    }
    descriptor: dict[str, Any] = {
        "kind": MATERIALIZATION_KIND,
        "releaseId": request.release_id,
        "family": SFT_FAMILY,
        "releaseManifestDigest": package.manifest_digest,
        "releaseManifestBytesSha256": package.manifest_bytes_sha256,
        "datasetManifestDigest": str(package.manifest.get("datasetManifestDigest")),
        "datasetReceiptDigest": package.manifest.get("datasetReceiptDigest"),
        "releaseReceiptDigest": digest_of(receipt_payload),
        "splitReportDigest": package.split_report_digest,
        "recordIndexDigest": package.index_digest,
        "materializationSource": request.source.kind,
        "sourceIdentity": request.source.describe().get("identity"),
        "liveSeeding": "verified-from-store"
        if request.source.kind == "artifact-store"
        else "not-verified",
        "shards": [{"file": rel, **shard} for shard, _path, rel in shard_paths],
        "rowCounts": counts,
        "transformId": TRANSFORM_ID,
        "rowHashListDigest": "sha256:" + _sha256_bytes(hashes_payload),
        "groupFields": list(package.group_fields),
        "heldOutGroups": heldout.to_dict(),
        "files": sorted(files, key=lambda f: f["path"]),
        "retries": list(result.retries),
        "readOnlyEnforced": read_only,
        "sealedAt": _now(),
    }
    descriptor["contentDigest"] = _content_digest(descriptor)
    descriptor_path = dest / DESCRIPTOR_FILENAME
    descriptor_path.write_text(
        json.dumps(descriptor, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    _seal_file(descriptor_path)
    result.inputs = MaterializedInputs(
        descriptor=descriptor,
        descriptor_path=descriptor_path,
        dest_dir=dest,
        train_examples=examples["train"],
        validation_examples=examples["validation"],
        heldout=heldout,
    )
    result.outcome = "materialized"
    return result


def _derive_heldout(
    per_split_rows: Mapping[str, Sequence[tuple[str, Mapping[str, Any]]]],
) -> tuple[HeldOutGroups, list[str]]:
    """The validation split's group values ARE the held-out groups; a train
    row sharing any of them is leakage the release should have refused."""
    issues: list[str] = []
    validation = per_split_rows.get("validation") or []
    if not validation:
        issues.append("validation-split-empty")
    values: dict[str, set[str]] = {name: set() for name in SEPARATION_FIELDS}
    for _rid, row in validation:
        for name in SEPARATION_FIELDS:
            value = str(row.get(name) or "")
            if value:
                values[name].add(value)
    for rid, row in per_split_rows.get("train") or []:
        for name in SEPARATION_FIELDS:
            value = str(row.get(name) or "")
            if value and value in values[name]:
                issues.append(f"split-leakage:{name}:{rid}")
    heldout = HeldOutGroups(
        source_document_ids=frozenset(values["sourceDocumentId"]),
        template_families=frozenset(values["templateFamily"]),
        skill_families=frozenset(values["skillFamily"]),
    )
    return heldout, issues


__all__ = [
    "DESCRIPTOR_FILENAME",
    "FETCH_ATTEMPTS",
    "MATERIALIZATION_KIND",
    "MATERIALIZATION_OUTCOMES",
    "MATERIALIZATION_SOURCES",
    "PRIVATE_ORIGIN_CLASSES",
    "TRANSFORM_ID",
    "ArtifactStoreSource",
    "MaterializationRequest",
    "MaterializationResult",
    "MaterializedInputs",
    "ObjectMissing",
    "ReleaseSource",
    "RepositoryPackageSource",
    "SourceRefused",
    "SourceUnreachable",
    "load_materialized",
    "materialize",
    "private_origin_hits",
    "reverify_sealed",
    "to_adapter_example",
]
