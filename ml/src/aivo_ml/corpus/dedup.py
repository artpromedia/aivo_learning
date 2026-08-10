"""Corpus deduplication (Workstream A8, GL-A8-7 — Track B).

Two kinds of duplication matter, and they need different machinery:

  * **exact duplicates** — the same document appearing in two sources.
    Cheap to find with a content hash, and common when corpora overlap.
  * **near duplicates** — boilerplate, templated pages, lightly-reworded
    reposts. Invisible to a content hash and far more damaging: they
    inflate a document's effective weight in training without adding
    information, and they concentrate whatever bias that document carries.

Near-duplicate detection here is MinHash over character n-gram shingles,
banded into an LSH index. That is the standard construction, and the two
parameters that matter are exposed rather than buried: `num_perm` (how
precisely a Jaccard similarity is estimated) and `threshold` (how similar
counts as duplicate). :func:`lsh_bands` derives the banding from the
threshold, so the index's behaviour follows the declared policy instead of
being tuned by hand until the numbers looked nice.

Determinism is a requirement, not a nicety: the hash permutations are
derived from a fixed seed, so the same corpus always produces the same
dedup report, and a report digest is therefore a meaningful thing for a
training receipt to bind to.

What this module does NOT do is delete anything. It returns a report
naming which documents are duplicates of which, and the caller decides.
Silent deletion inside a pipeline stage is how corpora become impossible
to reason about.
"""
from __future__ import annotations

import hashlib
import re
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass, field

#: Character n-gram width for shingling. Character shingles rather than
#: word shingles because they are robust to tokenization differences and to
#: the whitespace/punctuation churn typical of scraped text.
DEFAULT_SHINGLE_SIZE = 5
DEFAULT_NUM_PERM = 128
DEFAULT_THRESHOLD = 0.8

_MERSENNE_PRIME = (1 << 61) - 1
_MAX_HASH = (1 << 32) - 1
_WHITESPACE_RE = re.compile(r"\s+")


def normalize_for_shingling(text: str) -> str:
    """Fold the differences that should not make two documents distinct.

    Case and whitespace runs only. Deliberately conservative — stripping
    punctuation or stemming would merge documents that genuinely differ,
    and a false MERGE is worse than a false miss: it removes real training
    signal that nothing downstream can recover.
    """
    return _WHITESPACE_RE.sub(" ", text.lower()).strip()


def shingles(text: str, size: int = DEFAULT_SHINGLE_SIZE) -> set[str]:
    """Character n-gram shingle set."""
    normalized = normalize_for_shingling(text)
    if len(normalized) <= size:
        return {normalized} if normalized else set()
    return {normalized[i : i + size] for i in range(len(normalized) - size + 1)}


def content_hash(text: str) -> str:
    """Hash for EXACT duplicate detection, over the normalized form."""
    return hashlib.sha256(normalize_for_shingling(text).encode("utf-8")).hexdigest()


def _permutations(num_perm: int, seed: int) -> list[tuple[int, int]]:
    """Deterministic (a, b) coefficients for the hash family h(x)=ax+b mod p.

    Derived from a seeded SHA-256 stream rather than `random`, so the
    permutations are identical across processes, platforms and Python
    versions — which is what makes a dedup report reproducible.
    """
    out: list[tuple[int, int]] = []
    counter = 0
    while len(out) < num_perm:
        digest = hashlib.sha256(f"aivo-minhash/{seed}/{counter}".encode()).digest()
        a = int.from_bytes(digest[:8], "big") % _MERSENNE_PRIME
        b = int.from_bytes(digest[8:16], "big") % _MERSENNE_PRIME
        counter += 1
        if a == 0:
            continue  # a==0 collapses the permutation to a constant
        out.append((a, b))
    return out


def minhash_signature(
    text: str,
    num_perm: int = DEFAULT_NUM_PERM,
    shingle_size: int = DEFAULT_SHINGLE_SIZE,
    seed: int = 1,
) -> tuple[int, ...]:
    """MinHash signature: an estimate of the shingle set, in `num_perm` ints."""
    grams = shingles(text, shingle_size)
    if not grams:
        return tuple([_MAX_HASH] * num_perm)
    base = [
        int.from_bytes(hashlib.sha1(g.encode("utf-8")).digest()[:8], "big")  # noqa: S324
        for g in grams
    ]
    signature: list[int] = []
    for a, b in _permutations(num_perm, seed):
        signature.append(min(((a * h + b) % _MERSENNE_PRIME) & _MAX_HASH for h in base))
    return tuple(signature)


def estimated_jaccard(sig_a: Sequence[int], sig_b: Sequence[int]) -> float:
    """Jaccard estimate — the fraction of signature positions that agree."""
    if not sig_a or len(sig_a) != len(sig_b):
        raise ValueError("signatures must be the same non-zero length")
    return sum(1 for x, y in zip(sig_a, sig_b, strict=True) if x == y) / len(sig_a)


def exact_jaccard(text_a: str, text_b: str, shingle_size: int = DEFAULT_SHINGLE_SIZE) -> float:
    """True Jaccard over shingle sets — the ground truth MinHash estimates."""
    a, b = shingles(text_a, shingle_size), shingles(text_b, shingle_size)
    if not a and not b:
        return 1.0
    union = len(a | b)
    return len(a & b) / union if union else 0.0


def lsh_bands(num_perm: int, threshold: float) -> tuple[int, int]:
    """Choose (bands, rows_per_band) for a similarity threshold.

    An LSH band scheme has detection probability ``1 - (1 - s**r)**b`` at
    similarity ``s``. We pick the (b, r) partition of `num_perm` whose
    S-curve inflection ``(1/b)**(1/r)`` is closest to the requested
    threshold, so the index's actual behaviour follows the declared policy.
    """
    if not 0 < threshold < 1:
        raise ValueError("threshold must be in (0, 1)")
    best: tuple[float, int, int] | None = None
    for bands in range(1, num_perm + 1):
        if num_perm % bands:
            continue
        rows = num_perm // bands
        inflection = (1.0 / bands) ** (1.0 / rows)
        error = abs(inflection - threshold)
        if best is None or error < best[0]:
            best = (error, bands, rows)
    assert best is not None
    return best[1], best[2]


@dataclass
class DuplicatePair:
    """One near-duplicate relationship, with the evidence for it."""

    kept_id: str
    duplicate_id: str
    similarity: float
    kind: str  # "exact" | "near"


@dataclass
class DedupReport:
    """What deduplication found. Nothing has been deleted.

    `kept_ids` and `duplicate_ids` partition the input, so a caller can act
    on the report without recomputing anything — and a reviewer can see
    exactly what WOULD be dropped before anything is.
    """

    total: int = 0
    kept_ids: list[str] = field(default_factory=list)
    duplicate_ids: list[str] = field(default_factory=list)
    pairs: list[DuplicatePair] = field(default_factory=list)
    exact_duplicates: int = 0
    near_duplicates: int = 0
    threshold: float = DEFAULT_THRESHOLD
    num_perm: int = DEFAULT_NUM_PERM
    shingle_size: int = DEFAULT_SHINGLE_SIZE

    @property
    def duplicate_rate(self) -> float:
        return len(self.duplicate_ids) / self.total if self.total else 0.0

    def to_dict(self) -> dict:
        return {
            "total": self.total,
            "kept": len(self.kept_ids),
            "duplicates": len(self.duplicate_ids),
            "exactDuplicates": self.exact_duplicates,
            "nearDuplicates": self.near_duplicates,
            "duplicateRate": round(self.duplicate_rate, 6),
            "params": {
                "threshold": self.threshold,
                "numPerm": self.num_perm,
                "shingleSize": self.shingle_size,
            },
            "pairs": [
                {
                    "kept": p.kept_id,
                    "duplicate": p.duplicate_id,
                    "similarity": round(p.similarity, 4),
                    "kind": p.kind,
                }
                for p in self.pairs
            ],
        }

    def digest(self) -> str:
        """Stable digest of the report, for a training receipt to bind."""
        import json

        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def deduplicate(
    documents: Iterable[tuple[str, str]],
    threshold: float = DEFAULT_THRESHOLD,
    num_perm: int = DEFAULT_NUM_PERM,
    shingle_size: int = DEFAULT_SHINGLE_SIZE,
    seed: int = 1,
) -> DedupReport:
    """Find exact and near duplicates among ``(doc_id, text)`` pairs.

    First-seen wins: the earliest document in iteration order is kept and
    later matches are marked duplicates of it. That makes the result depend
    on input order in a way the caller controls, rather than on hash order,
    which nobody can reason about.

    Candidate pairs come from the LSH index; every candidate is then
    CONFIRMED against the MinHash estimate before being reported, so a band
    collision alone never marks a document a duplicate.
    """
    report = DedupReport(threshold=threshold, num_perm=num_perm, shingle_size=shingle_size)
    bands, rows = lsh_bands(num_perm, threshold)

    seen_exact: dict[str, str] = {}
    buckets: dict[tuple[int, tuple[int, ...]], list[str]] = {}
    signatures: dict[str, tuple[int, ...]] = {}

    for doc_id, text in documents:
        report.total += 1

        exact_key = content_hash(text)
        if exact_key in seen_exact:
            kept = seen_exact[exact_key]
            report.duplicate_ids.append(doc_id)
            report.exact_duplicates += 1
            report.pairs.append(DuplicatePair(kept, doc_id, 1.0, "exact"))
            continue
        seen_exact[exact_key] = doc_id

        signature = minhash_signature(text, num_perm, shingle_size, seed)
        candidates: set[str] = set()
        band_keys = [
            (band, signature[band * rows : (band + 1) * rows]) for band in range(bands)
        ]
        for key in band_keys:
            candidates.update(buckets.get(key, ()))

        match: tuple[str, float] | None = None
        for candidate in sorted(candidates):
            similarity = estimated_jaccard(signature, signatures[candidate])
            # Confirm the band hit — an LSH bucket is a candidate filter,
            # not a verdict.
            if similarity >= threshold and (match is None or similarity > match[1]):
                match = (candidate, similarity)

        if match is not None:
            report.duplicate_ids.append(doc_id)
            report.near_duplicates += 1
            report.pairs.append(DuplicatePair(match[0], doc_id, match[1], "near"))
            continue

        report.kept_ids.append(doc_id)
        signatures[doc_id] = signature
        for key in band_keys:
            buckets.setdefault(key, []).append(doc_id)

    return report


def apply_dedup(
    documents: Iterable[tuple[str, str]], report: DedupReport
) -> Iterator[tuple[str, str]]:
    """Yield only the documents the report kept.

    Separate from :func:`deduplicate` so that deciding and acting are two
    steps: a report can be reviewed, archived and bound into a receipt
    before any text is dropped.
    """
    keep = set(report.kept_ids)
    for doc_id, text in documents:
        if doc_id in keep:
            yield doc_id, text
