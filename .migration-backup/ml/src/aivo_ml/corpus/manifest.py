"""Licensed corpus manifest (Workstream A8, GL-A8-7 — Track B).

The charter's Track B begins with a LICENSED corpus, and the platform's
standing invariants add two more constraints that this module enforces
mechanically rather than by convention:

  * **no unlicensed text.** A source with no license, or a license outside
    the training-use allowlist, is REJECTED. There is no "assume
    permissive" path, because the cost of being wrong is training a model
    on text nobody granted us — an error no later stage can undo.
  * **synthetic data never justifies production** (invariant 19). Synthetic
    sources are allowed in a manifest and are useful for engineering
    validation, but the manifest reports its `data_origin` honestly and
    :func:`production_blockers` names synthetic content as a blocker for a
    production-stage promotion. The manifest cannot quietly launder
    synthetic text into a production claim.

The manifest is CONTENT-ADDRESSED: every shard carries a sha256 of its
bytes, and the manifest's own digest covers every field of every source.
That digest is what a training receipt binds a model artifact to, so
"which text produced this model" is answerable from the artifact alone
rather than from a wiki page someone remembered to update.

Validation follows the house issue-list convention — every problem is
returned at once, so an audit sees the whole picture instead of fixing
one violation at a time.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable, Sequence
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

#: Licenses under which we consider text usable for MODEL TRAINING.
#: Deliberately short. Permission to read or redistribute is not permission
#: to train, so a license only appears here after that question was asked
#: explicitly; "it was on the public internet" is not a license.
TRAINING_LICENSE_ALLOWLIST: frozenset[str] = frozenset(
    {
        "CC0-1.0",
        "CC-BY-4.0",
        "CC-BY-SA-4.0",
        "Apache-2.0",
        "MIT",
        "BSD-3-Clause",
        "public-domain",
        # A signed agreement with a rights holder. Requires `license_ref` to
        # name the agreement — see `validate_source`.
        "commercial-grant",
    }
)

#: Where the text actually came from, in invariant-19 terms.
DATA_ORIGINS = ("real", "synthetic", "mixed")

# ── CC-28 — BEGIN manifest kinds ──────────────────────────────────────
#: The kind of a plain corpus manifest. Release FAMILIES (release_families.py)
#: stamp their own, distinct kind on the manifest they release, so a
#: reference-graph manifest, a training manifest, an interaction-research
#: manifest and an evaluation-only manifest can never be mistaken for one
#: another by identity — not by convention, by the digest-covered field.
#: The default kind is NOT serialised, so every pre-existing manifest digest
#: (and every receipt that binds one) is unchanged.
CORPUS_MANIFEST_KIND = "aivo.corpus-manifest/1"
_MANIFEST_KIND_RE = re.compile(r"^[a-z0-9][a-z0-9.-]{2,63}/[0-9]+$")
# ── CC-28 — END manifest kinds ────────────────────────────────────────

_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_SOURCE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{2,63}$")


@dataclass(frozen=True)
class CorpusShard:
    """One content-addressed unit of corpus text."""

    #: Path relative to the corpus root. Never absolute — a manifest must be
    #: reproducible on a different machine.
    path: str
    #: sha256 of the shard's bytes, lowercase hex.
    sha256: str
    bytes_: int
    #: Document count, when the shard format makes it knowable.
    documents: int | None = None


@dataclass(frozen=True)
class CorpusSource:
    """A licensed body of text, with the provenance that makes it auditable."""

    id: str
    #: Human-readable description of what this is.
    title: str
    #: SPDX id or an allowlist token. Never inferred, never defaulted.
    license: str
    #: Where it came from — a URL, a contract id, a dataset DOI. The thing
    #: an auditor follows to check the license claim.
    provenance: str
    data_origin: str
    shards: tuple[CorpusShard, ...] = ()
    #: Required for `commercial-grant`: the agreement this license rests on.
    license_ref: str | None = None
    #: Set when the rights holder has revoked permission. A revoked source
    #: stays in the manifest as a TOMBSTONE — deleting the row would erase
    #: the evidence that already-trained models were exposed to it.
    revoked_at: str | None = None
    notes: str = ""

    @property
    def total_bytes(self) -> int:
        return sum(s.bytes_ for s in self.shards)


def validate_source(source: CorpusSource) -> list[str]:
    """Every problem with one source (issue-list convention)."""
    issues: list[str] = []
    if not _SOURCE_ID_RE.match(source.id or ""):
        issues.append(f"invalid-source-id:{source.id!r}")
    if not source.title.strip():
        issues.append(f"{source.id}:missing-title")

    if not source.license.strip():
        # The single most important gate in this module.
        issues.append(f"{source.id}:missing-license")
    elif source.license not in TRAINING_LICENSE_ALLOWLIST:
        issues.append(f"{source.id}:license-not-approved-for-training:{source.license}")
    elif source.license == "commercial-grant" and not (source.license_ref or "").strip():
        # "We have a deal" is not auditable without naming the deal.
        issues.append(f"{source.id}:commercial-grant-requires-license-ref")

    if not source.provenance.strip():
        issues.append(f"{source.id}:missing-provenance")
    if source.data_origin not in DATA_ORIGINS:
        issues.append(f"{source.id}:invalid-data-origin:{source.data_origin!r}")

    if not source.shards:
        issues.append(f"{source.id}:no-shards")
    seen: set[str] = set()
    for shard in source.shards:
        if not _SHA256_RE.match(shard.sha256 or ""):
            issues.append(f"{source.id}:{shard.path}:invalid-sha256")
        if shard.bytes_ < 0:
            issues.append(f"{source.id}:{shard.path}:negative-bytes")
        if shard.path.startswith("/") or ".." in Path(shard.path).parts:
            issues.append(f"{source.id}:{shard.path}:path-must-be-relative-and-contained")
        if shard.path in seen:
            issues.append(f"{source.id}:{shard.path}:duplicate-shard-path")
        seen.add(shard.path)
    return issues


@dataclass(frozen=True)
class CorpusManifest:
    """The complete, auditable description of a training corpus."""

    #: Bumped by the author when the manifest's meaning changes.
    name: str
    version: str
    sources: tuple[CorpusSource, ...] = ()
    description: str = ""
    #: CC-28: the manifest kind (see CORPUS_MANIFEST_KIND). Covered by the
    #: digest whenever it is not the default.
    manifest_kind: str = CORPUS_MANIFEST_KIND

    # ── Aggregates ────────────────────────────────────────────────────

    @property
    def live_sources(self) -> tuple[CorpusSource, ...]:
        """Sources whose permission has not been revoked."""
        return tuple(s for s in self.sources if s.revoked_at is None)

    @property
    def revoked_sources(self) -> tuple[CorpusSource, ...]:
        return tuple(s for s in self.sources if s.revoked_at is not None)

    @property
    def total_bytes(self) -> int:
        return sum(s.total_bytes for s in self.live_sources)

    def data_origin(self) -> str:
        """The manifest's honest origin label, derived — never asserted.

        Any synthetic content makes a wholly-real claim false, so a corpus
        that mixes them reports `mixed` and is treated as non-real by the
        production gate.
        """
        origins = {s.data_origin for s in self.live_sources}
        if not origins:
            return "synthetic"  # an empty corpus proves nothing about real data
        if origins == {"real"}:
            return "real"
        if origins == {"synthetic"}:
            return "synthetic"
        return "mixed"

    # ── Validation ────────────────────────────────────────────────────

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not self.name.strip():
            issues.append("missing:name")
        if not self.version.strip():
            issues.append("missing:version")
        if not self.sources:
            issues.append("empty-manifest")
        if not _MANIFEST_KIND_RE.match(self.manifest_kind or ""):
            issues.append(f"invalid-manifest-kind:{self.manifest_kind!r}")
        seen_ids: set[str] = set()
        for source in self.sources:
            if source.id in seen_ids:
                issues.append(f"duplicate-source-id:{source.id}")
            seen_ids.add(source.id)
            issues.extend(validate_source(source))
        return issues

    def production_blockers(self) -> list[str]:
        """Why this corpus may not back a PRODUCTION-stage model.

        Separate from `validate` on purpose: these are not defects in the
        manifest, they are reasons the corpus is unfit for a production
        claim. A manifest can be perfectly well-formed and still belong
        only to offline experiments.
        """
        blockers = list(self.validate())
        origin = self.data_origin()
        if origin != "real":
            # Invariant 19. Synthetic text demonstrates that the pipeline
            # runs; it says nothing about whether the model works.
            blockers.append(f"data-origin-not-real:{origin}")
        if self.revoked_sources:
            blockers.append(
                "revoked-sources-present:" + ",".join(s.id for s in self.revoked_sources)
            )
        return blockers

    # ── Serialization / content addressing ───────────────────────────

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "name": self.name,
            "version": self.version,
            "description": self.description,
            "sources": [
                {
                    **{k: v for k, v in asdict(s).items() if k != "shards"},
                    "shards": [
                        {
                            "path": sh.path,
                            "sha256": sh.sha256,
                            "bytes": sh.bytes_,
                            "documents": sh.documents,
                        }
                        for sh in s.shards
                    ],
                }
                for s in self.sources
            ],
        }
        if self.manifest_kind != CORPUS_MANIFEST_KIND:
            out["manifestKind"] = self.manifest_kind
        return out

    def digest(self) -> str:
        """`sha256:<hex>` over the canonical manifest.

        Key-order independent and stable across machines, so it is a usable
        identity for "the corpus this model saw". Covers revoked sources
        too: a model trained before a revocation was still exposed to that
        text, and its receipt must continue to say so.
        """
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> CorpusManifest:
        sources = []
        for s in raw.get("sources", []):
            sources.append(
                CorpusSource(
                    id=s.get("id", ""),
                    title=s.get("title", ""),
                    license=s.get("license", ""),
                    provenance=s.get("provenance", ""),
                    data_origin=s.get("data_origin", ""),
                    license_ref=s.get("license_ref"),
                    revoked_at=s.get("revoked_at"),
                    notes=s.get("notes", ""),
                    shards=tuple(
                        CorpusShard(
                            path=sh.get("path", ""),
                            sha256=sh.get("sha256", ""),
                            bytes_=int(sh.get("bytes", 0)),
                            documents=sh.get("documents"),
                        )
                        for sh in s.get("shards", [])
                    ),
                )
            )
        return cls(
            name=raw.get("name", ""),
            version=raw.get("version", ""),
            description=raw.get("description", ""),
            sources=tuple(sources),
            manifest_kind=str(raw.get("manifestKind", CORPUS_MANIFEST_KIND)),
        )

    @classmethod
    def load(cls, path: str | Path) -> CorpusManifest:
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))

    def save(self, path: str | Path) -> None:
        Path(path).write_text(
            json.dumps(self.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )


class CorpusRejected(RuntimeError):
    """A corpus failed its gate. Carries every reason, not just the first."""

    def __init__(self, issues: Sequence[str]):
        super().__init__("corpus rejected: " + "; ".join(issues))
        self.issues = list(issues)


def require_valid(manifest: CorpusManifest) -> CorpusManifest:
    """Fail-closed entry point for every pipeline stage.

    Stages call this instead of trusting the manifest they were handed, so
    an unlicensed source cannot reach a tokenizer or a training loop by
    being passed around a check.
    """
    issues = manifest.validate()
    if issues:
        raise CorpusRejected(issues)
    return manifest


def hash_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def shard_from_file(
    root: str | Path, path: str | Path, documents: int | None = None
) -> CorpusShard:
    """Build a content-addressed shard entry by actually reading the file.

    The digest is computed here rather than accepted from a caller — a
    manifest whose hashes were typed in by hand proves nothing.
    """
    root_path = Path(root).resolve()
    full = Path(path).resolve()
    data = full.read_bytes()
    return CorpusShard(
        path=str(full.relative_to(root_path)),
        sha256=hash_bytes(data),
        bytes_=len(data),
        documents=documents,
    )


def verify_shards(manifest: CorpusManifest, root: str | Path) -> list[str]:
    """Check the manifest's hashes against the bytes actually on disk.

    Returns an issue list. A mismatch means the corpus changed underneath a
    manifest that claims to describe it — which would silently break the
    link between a model and the text it was trained on.
    """
    issues: list[str] = []
    root_path = Path(root)
    for source in manifest.sources:
        for shard in source.shards:
            full = root_path / shard.path
            if not full.exists():
                issues.append(f"{source.id}:{shard.path}:missing-on-disk")
                continue
            data = full.read_bytes()
            if hash_bytes(data) != shard.sha256:
                issues.append(f"{source.id}:{shard.path}:digest-mismatch")
            elif len(data) != shard.bytes_:
                issues.append(f"{source.id}:{shard.path}:size-mismatch")
    return issues


def iter_documents(manifest: CorpusManifest, root: str | Path) -> Iterable[tuple[str, str]]:
    """Yield ``(source_id, document_text)`` for every LIVE source.

    Revoked sources are skipped: their tombstone stays in the manifest for
    audit, but their text must not reach a new training run. Shards are
    read as JSONL with a ``text`` field, the format the rest of the
    pipeline emits.
    """
    root_path = Path(root)
    for source in manifest.live_sources:
        for shard in source.shards:
            full = root_path / shard.path
            if not full.exists():
                continue
            for raw_line in full.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                except json.JSONDecodeError:
                    continue
                text = record.get("text")
                if isinstance(text, str) and text:
                    yield source.id, text


@dataclass
class CorpusStats:
    """What a corpus actually contains, counted rather than estimated."""

    sources: int = 0
    revoked_sources: int = 0
    shards: int = 0
    documents: int = 0
    characters: int = 0
    bytes_: int = 0
    per_source_documents: dict[str, int] = field(default_factory=dict)


def collect_stats(manifest: CorpusManifest, root: str | Path) -> CorpusStats:
    stats = CorpusStats(
        sources=len(manifest.live_sources),
        revoked_sources=len(manifest.revoked_sources),
        shards=sum(len(s.shards) for s in manifest.live_sources),
        bytes_=manifest.total_bytes,
    )
    for source_id, text in iter_documents(manifest, root):
        stats.documents += 1
        stats.characters += len(text)
        stats.per_source_documents[source_id] = stats.per_source_documents.get(source_id, 0) + 1
    return stats
