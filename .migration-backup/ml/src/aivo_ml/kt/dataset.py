"""Loader for a CC-28 released ``aivo_kt_event_sequences`` manifest (CC-32).

The ONLY way sequences reach the trainer, the evaluator or the shadow
replay is through CC-28's own verification (:func:`verified_release_records`,
built on CC-28's committed ``release_families`` / ``shards`` API alone — no
dependency on another model's loader): the release receipt signature,
every shard re-read from the store and re-hashed, the record index (split
assignments) and both signed approvals. A corrupted shard, a forged
receipt, a missing approval, a wrong family or a wrong release purpose
loads nothing.

On top of that, every record is checked against the CC-21 contract
facts a KT release must state: the family (``aivo_kt_event_sequences``),
the manifest kind, the release purpose (``kt_policy_research``), no free
text, tenant + learner surrogates present, a skill-graph version, the
allowlisted event vocabulary (:mod:`.features`) and consistent ordering.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.corpus.release_families import (
    RELEASE_FAMILIES,
    ReleaseObjectStore,
    ShardCorrupt,
    approvals_issues,
    digest_of,
    load_approvals,
    load_release,
    principal_for_family,
    verify_release,
)
from aivo_ml.corpus.shards import RecordShardRef, verify_record_shard_bytes
from aivo_ml.kt import KT_MODEL_ID
from aivo_ml.kt.features import (
    FEATURE_SCHEMA_VERSION,
    MAX_SEQUENCE_LEN,
    PARTITION_KEYS,
    FeatureVocabularyRefused,
    KtSequence,
    SkillVocabulary,
    events_from_content,
    feature_vocabulary_digest,
)
from aivo_ml.receipts import SigningKeyring

KT_FAMILY = "aivo_kt_event_sequences"
KT_RELEASE_PURPOSE = "kt_policy_research"
KT_RECORD_KIND = "kt_event_sequence"
DATASET_VERSION = "1.0.0"


class KtDatasetRefused(ValueError):
    def __init__(self, issues: Sequence[str]):
        super().__init__("kt dataset refused: " + "; ".join(issues[:20]))
        self.issues = list(issues)


DATA_ORIGINS: tuple[str, ...] = ("real", "synthetic", "mixed")


def narrow_data_origin(origin: str, override: str | None) -> str:
    """An operator may only NARROW a data origin (real → synthetic or
    mixed; synthetic → mixed); widening towards ``real`` is refused."""
    if override is None:
        return origin
    if override not in DATA_ORIGINS:
        raise KtDatasetRefused([f"data-origin-invalid:{override}"])
    if origin == "real" or override in (origin, "mixed"):
        return override
    raise KtDatasetRefused([f"data-origin-cannot-widen:{origin}->{override}"])


def _read_record_index(
    store: ReleaseObjectStore, family_id: str, manifest: Mapping[str, Any]
) -> tuple[dict[str, Any], str]:
    """The release's ``record_index`` (split assignments), re-read from the
    store and re-hashed against the digest the signed manifest carries."""
    principal = principal_for_family(RELEASE_FAMILIES[family_id], "ro")
    for index in manifest.get("indexes", []):
        if index.get("indexKind") != "record_index":
            continue
        key = index.get("storageKey")
        if not key:
            raise KtDatasetRefused(["index-not-built:record_index"])
        try:
            data = store.get(principal, str(key))
        except ShardCorrupt as exc:
            raise KtDatasetRefused([f"index-corrupt:record_index:{exc}"]) from None
        digest = "sha256:" + hashlib.sha256(data).hexdigest()
        if digest != index.get("digest"):
            raise KtDatasetRefused(["index-digest-mismatch:record_index"])
        return json.loads(data.decode("utf-8")), digest
    raise KtDatasetRefused(["index-missing:record_index"])


def verified_release_records(
    release_dir: str | Path,
    store: ReleaseObjectStore,
    keyring: SigningKeyring | None,
    *,
    require_approvals: bool = True,
) -> tuple[dict[str, Any], dict[str, Any], list[dict[str, Any]], dict[str, str], str]:
    """``(manifest, receipt, records, split_by_record_id, record_index_digest)``
    of a release, or :class:`KtDatasetRefused`. Every shard is re-read from
    the store and re-hashed; the receipt signature and both approvals are
    verified; a corrupted shard refuses the whole release."""
    manifest, receipt = load_release(release_dir)
    issues = verify_release(store, manifest, receipt, keyring, release_dir)
    if issues:
        raise KtDatasetRefused([f"release-not-verified:{i}" for i in issues])
    if require_approvals:
        approvals = load_approvals(release_dir)
        problems = approvals_issues(
            approvals,
            digest_of(manifest),
            str(manifest.get("reportsDigest")),
            str(manifest.get("releaser")),
            keyring,
        )
        if problems:
            raise KtDatasetRefused([f"release-not-approved:{i}" for i in problems])
    family_id = str(manifest.get("family"))
    if family_id not in RELEASE_FAMILIES:
        raise KtDatasetRefused([f"family-unknown:{family_id}"])
    principal = principal_for_family(RELEASE_FAMILIES[family_id], "ro")
    index_doc, index_digest = _read_record_index(store, family_id, manifest)
    splits = {rid: str(row.get("split")) for rid, row in index_doc.get("records", {}).items()}
    records: list[dict[str, Any]] = []
    for row in manifest.get("shards", []):
        ref = RecordShardRef.from_dict(row)
        try:
            data = store.get(principal, str(row["storageKey"]))
        except ShardCorrupt as exc:
            raise KtDatasetRefused([f"shard-corrupt:{exc}"]) from None
        problems = verify_record_shard_bytes(data, ref)
        if problems:
            raise KtDatasetRefused([f"shard-not-verified:{p}" for p in problems])
        for line in data.decode("utf-8").split("\n"):
            if line.strip():
                records.append(json.loads(line))
    if len(records) != int(manifest.get("recordCount", -1)):
        raise KtDatasetRefused(["record-count-mismatch"])
    return manifest, receipt, records, splits, index_digest


def day_number(iso: str) -> int:
    """Whole days since the epoch for an RFC3339 instant (split bookkeeping)."""
    parsed = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return int(parsed.astimezone(UTC).timestamp() // 86400)


def sequence_from_record(
    record: Mapping[str, Any], *, split: str = "", data_origin: str | None = None
) -> KtSequence:
    """A validated :class:`KtSequence` from one released record, or refusal."""
    issues: list[str] = []
    rid = str(record.get("recordId") or "")
    where = f"record:{rid or '?'}"
    if record.get("recordKind") != KT_RECORD_KIND:
        issues.append(f"{where}:record-kind:{record.get('recordKind')!r}")
    if record.get("releasePurpose") != KT_RELEASE_PURPOSE:
        issues.append(f"{where}:release-purpose:{record.get('releasePurpose')!r}")
    for key in PARTITION_KEYS:
        if key != "gradeBand" and not str(record.get(key) or "").strip():
            issues.append(f"{where}:missing-partition-key:{key}")
    content = record.get("content")
    if not isinstance(content, Mapping):
        issues.append(f"{where}:content-missing")
        raise KtDatasetRefused(issues)
    version = str(content.get("skillGraphVersion") or "").strip()
    if not version:
        issues.append(f"{where}:missing:skillGraphVersion")
    try:
        events = events_from_content(content, where=where)
    except FeatureVocabularyRefused as exc:
        issues.extend(exc.issues)
        events = ()
    anchor: int | None = None
    event_time = record.get("eventTime")
    if isinstance(event_time, str) and event_time:
        try:
            anchor = day_number(event_time)
        except ValueError:
            issues.append(f"{where}:invalid-event-time")
    else:
        issues.append(f"{where}:missing:eventTime")
    sequence = KtSequence(
        record_id=rid,
        learner_surrogate=str(record.get("learnerSurrogate") or ""),
        tenant_surrogate=str(record.get("tenantSurrogate") or ""),
        subject=str(content.get("subject") or record.get("subject") or ""),
        grade_band=str(record.get("gradeBand") or ""),
        skill_graph_version=version,
        events=events,
        anchor_day=anchor,
        data_origin=str(data_origin or record.get("dataOrigin") or "synthetic"),
        release_split=split,
    )
    issues.extend(sequence.issues())
    if issues:
        raise KtDatasetRefused(issues)
    return sequence.capped(MAX_SEQUENCE_LEN)


@dataclass
class KtDataset:
    """Sequences plus the release facts that bind them."""

    sequences: list[KtSequence]
    release_id: str
    release_purpose: str
    family: str
    release_manifest_digest: str
    dataset_manifest_digest: str
    dataset_receipt_digest: str
    record_index_digest: str
    skill_graph_version: str
    data_origin: str = "synthetic"
    source_refs: list[dict[str, Any]] = field(default_factory=list)
    contains_deleted_records: bool = False
    contains_revoked_source: bool = False

    @property
    def vocabulary(self) -> SkillVocabulary:
        return SkillVocabulary.from_sequences(self.sequences)

    def digest(self) -> str:
        return digest_of(
            {
                "datasetVersion": DATASET_VERSION,
                "modelId": KT_MODEL_ID,
                "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
                "featureVocabularyDigest": feature_vocabulary_digest(),
                "releaseId": self.release_id,
                "releaseManifestDigest": self.release_manifest_digest,
                "sequences": sorted(digest_of(s.to_dict()) for s in self.sequences),
            }
        )

    def summary(self) -> dict[str, Any]:
        tenants: dict[str, int] = {}
        subjects: dict[str, int] = {}
        bands: dict[str, int] = {}
        events = 0
        supported = 0
        for seq in self.sequences:
            tenants[seq.tenant_surrogate] = tenants.get(seq.tenant_surrogate, 0) + 1
            subjects[seq.subject] = subjects.get(seq.subject, 0) + 1
            bands[seq.grade_band] = bands.get(seq.grade_band, 0) + 1
            events += len(seq.events)
            supported += sum(1 for e in seq.events if e.supported)
        return {
            "datasetVersion": DATASET_VERSION,
            "releaseId": self.release_id,
            "releasePurpose": self.release_purpose,
            "family": self.family,
            "releaseManifestDigest": self.release_manifest_digest,
            "datasetManifestDigest": self.dataset_manifest_digest,
            "datasetDigest": self.digest(),
            "skillGraphVersion": self.skill_graph_version,
            "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
            "featureVocabularyDigest": feature_vocabulary_digest(),
            "sequenceCount": len(self.sequences),
            "eventCount": events,
            "supportedEventCount": supported,
            "learnerCount": len({s.learner_surrogate for s in self.sequences}),
            "tenantCount": len(tenants),
            "bySubject": dict(sorted(subjects.items())),
            "byGradeBand": dict(sorted(bands.items())),
            "byTenant": dict(sorted(tenants.items())),
            "dataOrigin": self.data_origin,
            "containsDeletedRecords": self.contains_deleted_records,
            "containsRevokedSource": self.contains_revoked_source,
        }


def load_released_kt_sequences(
    release_dir: str | Path,
    store: ReleaseObjectStore,
    keyring: SigningKeyring | None,
    *,
    require_approvals: bool = True,
    data_origin_override: str | None = None,
) -> KtDataset:
    """Sequences from a released ``aivo_kt_event_sequences`` manifest, or
    :class:`KtDatasetRefused`. Reads ONLY through CC-28's verification."""
    try:
        manifest, receipt, records, splits, index_digest = verified_release_records(
            release_dir, store, keyring, require_approvals=require_approvals
        )
    except KtDatasetRefused:
        raise
    except Exception as exc:  # an unreadable / malformed release dir refuses, never crashes
        raise KtDatasetRefused([f"release-not-loadable:{type(exc).__name__}"]) from None
    issues: list[str] = []
    family_id = str(manifest.get("family"))
    if family_id != KT_FAMILY:
        issues.append(f"family-not-kt:{family_id}")
    family = RELEASE_FAMILIES.get(family_id)
    if family is not None and manifest.get("manifestKind") != family.manifest_kind:
        issues.append(f"manifest-kind-mismatch:{manifest.get('manifestKind')}")
    if manifest.get("releasePurpose") != KT_RELEASE_PURPOSE:
        issues.append(f"release-purpose-not-kt:{manifest.get('releasePurpose')}")
    if issues:
        raise KtDatasetRefused(issues)
    origin = narrow_data_origin(
        str(manifest.get("dataOrigin") or "synthetic"), data_origin_override
    )
    sequences: list[KtSequence] = []
    for record in records:
        try:
            sequences.append(
                sequence_from_record(
                    record, split=splits.get(str(record.get("recordId")), ""), data_origin=origin
                )
            )
        except KtDatasetRefused as exc:
            issues.extend(exc.issues)
    if issues:
        raise KtDatasetRefused(issues)
    if not sequences:
        raise KtDatasetRefused(["no-sequences"])
    versions = {s.skill_graph_version for s in sequences}
    if len(versions) != 1:
        raise KtDatasetRefused([f"skill-graph-version-not-unique:{sorted(versions)}"])
    learner_keys = {(s.learner_surrogate, s.subject) for s in sequences}
    if len(learner_keys) != len(sequences):
        raise KtDatasetRefused(["duplicate-learner-subject-sequence"])
    return KtDataset(
        sequences=sequences,
        release_id=str(manifest.get("releaseId")),
        release_purpose=str(manifest.get("releasePurpose")),
        family=family_id,
        release_manifest_digest=digest_of(manifest),
        dataset_manifest_digest=str(manifest.get("datasetManifestDigest") or ""),
        dataset_receipt_digest=digest_of(
            {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
        ),
        record_index_digest=index_digest,
        skill_graph_version=versions.pop(),
        data_origin=origin,
        source_refs=[dict(r) for r in manifest.get("sourceRefs", [])],
        contains_deleted_records=bool(manifest.get("containsDeletedRecords", False)),
        contains_revoked_source=bool(manifest.get("containsRevokedSource", False)),
    )
