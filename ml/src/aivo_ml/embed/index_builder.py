"""Signed, model-bound vector index for ``aivo-embed`` (CC-31).

An index is only meaningful together with the EXACT encoder that produced
it, so its builder config pins the model artifact digest, tokenizer
digest and model-config digest, and the corpus SNAPSHOT digest (ids,
text digests and authority / version / language / grade / subject
metadata of every entry — never the text itself). The index manifest is
content-addressed and signed with the shared receipt keyring; loading
re-hashes the vector bytes and the entry table, recomputes the manifest
digest and verifies the signature — a single flipped bit refuses the
index, and an index built by another model is refused by name.

Rebuilding from the same encoder over the same snapshot yields
byte-identical vectors (the encoder is deterministic and single-threaded),
which :func:`reindex_issues` checks between two manifests.

An index is built ONLY from entries a verified release binding confirms
(:func:`aivo_ml.embed.evaluate.index_entry_issues`): card row, node,
text and the classification the release recorded for its approved
retrieval purpose. The entry table records each entry's release id and
card so the manifest's provenance claim is checkable, and loading refuses
a table with an unbound row.
"""

from __future__ import annotations

import hashlib
import json
import struct
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import torch

from aivo_ml.acquisition.receipts import sign_document, verify_document_signature
from aivo_ml.corpus.release_families import digest_of
from aivo_ml.embed.evaluate import IndexEntry, index_entry_issues
from aivo_ml.embed.pairs import ReleaseBinding
from aivo_ml.embed.trainer import EmbedEncoder
from aivo_ml.receipts import SigningKeyring

INDEX_KIND = "aivo.embed-index/1"
INDEX_BUILDER_VERSION = "1.1.0"
INDEX_SIGNER = "aivo_ml.embed.index_builder"
INDEX_MANIFEST_FILE = "index-manifest.json"
VECTORS_FILE = "vectors.bin"
ENTRIES_FILE = "entries.json"
METRICS: tuple[str, ...] = ("cosine",)


class IndexCorrupt(RuntimeError):
    """The index bytes, entry table, manifest digest or signature do not
    verify. Never searched."""


class IndexBindingMismatch(ValueError):
    """The index is bound to a different model / tokenizer / corpus."""


class IndexEntriesRefused(ValueError):
    """Entries the verified release does not confirm; carries the codes."""

    def __init__(self, issues: Sequence[str]):
        super().__init__("index entries refused: " + "; ".join(issues[:10]))
        self.issues = list(issues)


def _entry_row(e: IndexEntry) -> dict[str, Any]:
    return {
        "entryId": e.entry_id,
        "textSha256": _sha256_text(e.text),
        "language": e.language,
        "authorityId": e.authority_id,
        "authorityVersionId": e.authority_version_id,
        "gradeBand": e.grade_band,
        "subject": e.subject,
        "duplicateOf": e.duplicate_of,
        "releaseId": e.release_id,
        "family": e.family,
        "sourceCardId": e.source_card_id,
        "sourceCardVersion": e.source_card_version,
        "classification": e.classification,
    }


def _sha256_bytes(data: bytes) -> str:
    return "sha256:" + hashlib.sha256(data).hexdigest()


def _sha256_text(text: str) -> str:
    return _sha256_bytes(text.encode("utf-8"))


def corpus_snapshot_digest(entries: Sequence[IndexEntry]) -> str:
    """Digest of WHAT is indexed (ids, text digests, metadata) — no text."""
    rows = sorted((_entry_row(e) for e in entries), key=lambda r: str(r["entryId"]))
    return digest_of({"kind": "aivo.embed-corpus-snapshot/2", "entries": rows})


@dataclass(frozen=True)
class IndexBuilderConfig:
    model_artifact_digest: str
    tokenizer_digest: str
    model_config_digest: str
    dim: int
    normalize: bool
    corpus_release_id: str
    corpus_release_manifest_digest: str
    corpus_snapshot_digest: str
    metric: str = "cosine"
    version: str = INDEX_BUILDER_VERSION

    def validate(self) -> list[str]:
        issues: list[str] = []
        for name in (
            "model_artifact_digest",
            "tokenizer_digest",
            "model_config_digest",
            "corpus_release_manifest_digest",
            "corpus_snapshot_digest",
        ):
            value = str(getattr(self, name) or "")
            if not value.startswith("sha256:") or len(value) != 71:
                issues.append(f"invalid:{name}")
        if self.dim <= 0:
            issues.append("dim must be positive")
        if self.metric not in METRICS:
            issues.append(f"unknown metric:{self.metric}")
        if not self.corpus_release_id.strip():
            issues.append("missing:corpus_release_id")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    def digest(self) -> str:
        return digest_of(self.to_dict())

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> IndexBuilderConfig:
        return cls(**{k: v for k, v in raw.items() if k in cls.__dataclass_fields__})


def build_index(
    encoder: EmbedEncoder,
    entries: Sequence[IndexEntry],
    config: IndexBuilderConfig,
    out_dir: str | Path,
    keyring: SigningKeyring | None,
    *,
    binding: ReleaseBinding,
    built_at: str | None = None,
) -> dict[str, Any]:
    """Encode every entry, write ``vectors.bin`` / ``entries.json`` and a
    SIGNED manifest. Refuses an encoder or corpus the config is not bound
    to, duplicate ids, an empty corpus and — by name — any entry the
    verified release ``binding`` does not confirm for the ``index`` use.
    No keyring → ``SigningRequired`` (BLOCKED_REAL_ENV at the CLI), never
    an unsigned index."""
    problems = config.validate()
    if problems:
        raise ValueError("index-builder config invalid: " + "; ".join(problems))
    if not entries:
        raise ValueError("refusing to build an empty index")
    ids = [e.entry_id for e in entries]
    if len(set(ids)) != len(ids):
        raise ValueError("duplicate entry ids")
    unbound: list[str] = []
    for entry in sorted(entries, key=lambda e: e.entry_id):
        unbound.extend(index_entry_issues(entry, binding, "index"))
    if unbound:
        raise IndexEntriesRefused(unbound)
    release_ids = sorted({e.release_id for e in entries})
    if config.corpus_release_id not in release_ids:
        raise IndexBindingMismatch(
            f"configured corpus release {config.corpus_release_id} indexed no entry"
        )
    if encoder.artifact_digest != config.model_artifact_digest:
        raise IndexBindingMismatch(
            f"encoder {encoder.artifact_digest} is not the configured model {config.model_artifact_digest}"
        )
    if encoder.tokenizer_digest != config.tokenizer_digest:
        raise IndexBindingMismatch("tokenizer digest mismatch")
    if encoder.config_digest != config.model_config_digest:
        raise IndexBindingMismatch("model config digest mismatch")
    if encoder.dim != config.dim:
        raise IndexBindingMismatch(f"encoder dim {encoder.dim} != configured {config.dim}")
    snapshot = corpus_snapshot_digest(entries)
    if snapshot != config.corpus_snapshot_digest:
        raise IndexBindingMismatch("corpus snapshot digest mismatch")
    ordered = sorted(entries, key=lambda e: e.entry_id)
    vectors = encoder.encode([e.text for e in ordered])
    blob = bytearray()
    for vec in vectors:
        if len(vec) != config.dim:
            raise IndexBindingMismatch("encoder produced a vector of the wrong dimension")
        blob.extend(struct.pack(f"<{config.dim}f", *vec))
    table = [_entry_row(e) for e in ordered]
    by_release: dict[str, int] = {}
    for e in ordered:
        by_release[e.release_id] = by_release.get(e.release_id, 0) + 1
    root = Path(out_dir)
    root.mkdir(parents=True, exist_ok=True)
    vectors_bytes = bytes(blob)
    entries_bytes = (
        json.dumps(table, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n"
    ).encode("utf-8")
    (root / VECTORS_FILE).write_bytes(vectors_bytes)
    (root / ENTRIES_FILE).write_bytes(entries_bytes)
    when = built_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    payload: dict[str, Any] = {
        "indexKind": INDEX_KIND,
        "builderVersion": INDEX_BUILDER_VERSION,
        "builtAt": when,
        "count": len(ordered),
        "dim": config.dim,
        "metric": config.metric,
        "normalize": config.normalize,
        "config": config.to_dict(),
        "configDigest": config.digest(),
        "modelArtifactDigest": config.model_artifact_digest,
        "tokenizerDigest": config.tokenizer_digest,
        "modelConfigDigest": config.model_config_digest,
        "corpusReleaseId": config.corpus_release_id,
        "corpusReleaseManifestDigest": config.corpus_release_manifest_digest,
        "corpusSnapshotDigest": snapshot,
        "entryReleases": {
            rid: {"entries": by_release[rid], **binding.releases.get(rid, {})}
            for rid in release_ids
        },
        "files": {
            VECTORS_FILE: _sha256_bytes(vectors_bytes),
            ENTRIES_FILE: _sha256_bytes(entries_bytes),
        },
    }
    # Content identity: everything but the build instant, so a rebuild over
    # the same model + snapshot has the SAME digest (reproducibility is checkable).
    payload["indexDigest"] = digest_of({k: v for k, v in payload.items() if k != "builtAt"})
    signature = sign_document(payload, INDEX_SIGNER, keyring, when)
    manifest = {**payload, "signature": signature}
    (root / INDEX_MANIFEST_FILE).write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return manifest


@dataclass
class VectorIndex:
    manifest: dict[str, Any]
    ids: list[str]
    meta: dict[str, dict[str, Any]]
    matrix: torch.Tensor

    @property
    def index_digest(self) -> str:
        return str(self.manifest["indexDigest"])

    @property
    def model_artifact_digest(self) -> str:
        return str(self.manifest["modelArtifactDigest"])

    @property
    def dim(self) -> int:
        return int(self.manifest["dim"])

    def search(self, vector: Sequence[float], k: int) -> list[tuple[str, float]]:
        if k <= 0:
            return []
        query = torch.tensor(vector, dtype=torch.float32)
        if query.numel() != self.dim:
            raise ValueError(f"query dimension {query.numel()} != index dim {self.dim}")
        query = torch.nn.functional.normalize(query, dim=0)
        scores = self.matrix @ query
        top = min(k, len(self.ids))
        values, indices = torch.topk(scores, top)
        return [
            (self.ids[int(i)], round(float(v), 6)) for v, i in zip(values, indices, strict=True)
        ]


def load_index(
    index_dir: str | Path,
    keyring: SigningKeyring | None,
    *,
    expected_model_digest: str | None = None,
) -> VectorIndex:
    """Verify EVERYTHING before the index can answer: signature, file
    digests, byte length, config digest, manifest digest, model binding."""
    root = Path(index_dir)
    path = root / INDEX_MANIFEST_FILE
    if not path.exists():
        raise IndexCorrupt("index manifest missing")
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if manifest.get("indexKind") != INDEX_KIND:
        raise IndexCorrupt(f"not an aivo-embed index: {manifest.get('indexKind')!r}")
    signature = manifest.get("signature")
    if not signature:
        raise IndexCorrupt("index manifest unsigned")
    payload = {k: v for k, v in manifest.items() if k != "signature"}
    if keyring is None:
        raise IndexCorrupt("index signature unverifiable: no keyring (BLOCKED_REAL_ENV)")
    problems = verify_document_signature(payload, dict(signature), keyring)
    if problems:
        raise IndexCorrupt("index signature invalid: " + "; ".join(problems))
    body = {k: v for k, v in payload.items() if k not in ("indexDigest", "builtAt")}
    if digest_of(body) != payload.get("indexDigest"):
        raise IndexCorrupt("index manifest digest mismatch")
    config = IndexBuilderConfig.from_dict(payload.get("config") or {})
    if config.digest() != payload.get("configDigest"):
        raise IndexCorrupt("index-builder config digest mismatch")
    for name in (VECTORS_FILE, ENTRIES_FILE):
        target = root / name
        if not target.exists():
            raise IndexCorrupt(f"index file missing: {name}")
        if _sha256_bytes(target.read_bytes()) != payload["files"].get(name):
            raise IndexCorrupt(f"index file tampered: {name}")
    if (
        expected_model_digest is not None
        and payload.get("modelArtifactDigest") != expected_model_digest
    ):
        raise IndexBindingMismatch(
            f"index was built by {payload.get('modelArtifactDigest')}, not {expected_model_digest}"
        )
    table = json.loads((root / ENTRIES_FILE).read_text(encoding="utf-8"))
    count, dim = int(payload["count"]), int(payload["dim"])
    if len(table) != count:
        raise IndexCorrupt("entry count mismatch")
    blob = (root / VECTORS_FILE).read_bytes()
    if len(blob) != count * dim * 4:
        raise IndexCorrupt("vector byte length mismatch")
    values = struct.unpack(f"<{count * dim}f", blob)
    matrix = torch.tensor(values, dtype=torch.float32).reshape(count, dim)
    if not torch.isfinite(matrix).all():
        raise IndexCorrupt("non-finite vector")
    matrix = torch.nn.functional.normalize(matrix, dim=1)
    ids = [str(row["entryId"]) for row in table]
    if len(set(ids)) != len(ids):
        raise IndexCorrupt("duplicate entry ids")
    unbound = [
        str(row["entryId"])
        for row in table
        if not str(row.get("releaseId") or "").strip()
        or not str(row.get("sourceCardId") or "").strip()
        or not str(row.get("classification") or "").strip()
    ]
    if unbound:
        raise IndexCorrupt(f"entries without a release binding: {unbound[:5]}")
    declared = set((payload.get("entryReleases") or {}).keys())
    if declared != {str(row["releaseId"]) for row in table}:
        raise IndexCorrupt("entry releases do not match the entry table")
    return VectorIndex(
        manifest=manifest, ids=ids, meta={str(r["entryId"]): dict(r) for r in table}, matrix=matrix
    )


def reindex_issues(manifest_a: dict[str, Any], manifest_b: dict[str, Any]) -> list[str]:
    """Two builds over the same config + snapshot must produce the same
    vectors and entry table (reproducibility). Different configs are not
    comparable and are reported as such."""
    issues: list[str] = []
    if manifest_a.get("configDigest") != manifest_b.get("configDigest"):
        return ["config-digest-differs: builds are not comparable"]
    if manifest_a.get("corpusSnapshotDigest") != manifest_b.get("corpusSnapshotDigest"):
        return ["corpus-snapshot-differs: builds are not comparable"]
    for name in (VECTORS_FILE, ENTRIES_FILE):
        if (manifest_a.get("files") or {}).get(name) != (manifest_b.get("files") or {}).get(name):
            issues.append(f"{name}:digest-differs")
    return issues
