"""Contamination firewall (CC-22).

The gate between the evaluation estate and everything that could learn from
it: a training release, a synthetic-generation prompt, a retrieval index.
Given a :class:`~aivo_ml.evals.fingerprints.FingerprintIndex` (hashes only)
it scans documents and prompt payloads for FIVE independent leak signals
and blocks on any of them:

  exact / normalized   — byte-exact, reformatted or HTML-entity-encoded
                         copies;
  n-gram containment   — word 13-grams (test-answer leakage inside a longer
                         document), plus word 3-gram containment and MinHash
                         Jaccard over sentence windows for paraphrases; the
                         13-gram signal is ALSO measured over the union of
                         every document's matched 13-grams, so an item
                         split across two chunks / two prompt strings is
                         still found (``ngram_corpus``);
  embedding cosine     — when a hook is supplied at gate time AND the
                         index carries vectors computed by the SAME hook;
                         whether it ran is stated on the report
                         (``embeddingGate`` applied /
                         applied-on-some-indexes / not-applied + reason,
                         and ``embeddingGateReadiness`` PASS / HOLD /
                         NOT_APPLICABLE), never implied by a hook name; a
                         different hook or dimensionality is a refusal
                         (:class:`EmbeddingHookMismatch`);
  template family      — the item with numbers and names abstracted away:
                         a resampled template is still the eval item;
  skeleton             — the ordered numbers and proper nouns, which a
                         translation leaves intact;
  answer-only          — an answer string (or, for short answers, the answer
                         together with the item's skeleton);
  canary               — a registered canary token anywhere in a document;
  source family        — a manifest source that names a registered
                         evaluation source family at all.

Thresholds are one frozen dataclass whose digest every report carries, so a
"clean" verdict is only comparable with the thresholds that produced it.
Reports name fingerprint ids, document ids, kinds and scores — never text —
and carry ``signalCoverage``: how many fingerprints each signal could fire
on (a non-English item has no template; a two-number item has no
identifying skeleton; a hash-only index has no vectors), so "clean" never
overstates what was compared. Gate MECHANICS (``applied`` / ``not-applied``
…) and gate READINESS (``PASS`` / ``HOLD`` / ``NOT_APPLICABLE`` /
``BLOCKED_REAL_ENV``) are two separate fields with disjoint vocabularies,
so a reader never mistakes one for the other. A release-gate report also
states whether the REGISTERED evaluation index (public benchmarks, private
holdouts, canaries) was screened at all (``registeredIndexScreen``): the
committed registry names which indexes exist, and a training release that
was not screened against them is refused — "we did not check" never passes.

Every document signal is computed under the index's :class:`FingerprintKey`
(the same keyed hashes the index carries). A *sealed* index — keyed, key
absent here — cannot be scanned: :func:`scan_document` raises
:class:`~aivo_ml.evals.fingerprints.FingerprintKeyRequired`, so a missing
key is a refusal the release gate records, never a quiet pass.

Like dedup and contamination, the firewall reports; the release gate
(:mod:`aivo_ml.corpus.release_gates`) refuses. The prompt-payload check is
the hook CC-27's synthetic-data generator calls before any teacher model
sees a prompt: :func:`assert_prompt_clean` raises, never warns.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.evals.fingerprints import (
    ANSWER_SHORT_TOKENS,
    HASHED_EMBEDDING_HOOK_ID,
    NGRAM_WIDTH,
    PARAPHRASE_NGRAM_WIDTH,
    TEMPLATE_NGRAM_WIDTH,
    EmbeddingHook,
    Fingerprint,
    FingerprintIndex,
    FingerprintKey,
    FingerprintKeyRequired,
    cosine,
    embedding_hook_id_for,
    exact_sha256,
    jaccard_estimate,
    minhash,
    normalized_sha256,
    shingle_hashes,
    skeleton_hashes,
    template_family_sha256,
    template_tokens,
    token_hashes,
    tokens,
)

HIT_KINDS: tuple[str, ...] = (
    "exact",
    "normalized",
    "ngram",
    "ngram_corpus",
    "paraphrase",
    "minhash",
    "embedding",
    "template",
    "template_family",
    "skeleton",
    "answer_only",
    "canary",
)

#: Sentence boundaries of every supported script: ASCII terminators
#: followed by whitespace, ideographic / Arabic / Devanagari terminators
#: (no whitespace needed), a Spanish opening mark, or a line break.
_SENTENCE_SPLIT_RE = re.compile(
    r"(?<=[.!?])\s+|(?<=[\u3002\uff01\uff1f\u061f\u0964\u0965])\s*|\s+(?=[\u00bf\u00a1])|\n+"
)
#: Gate MECHANICS vocabulary — what actually ran. Deliberately disjoint
#: from the readiness vocabulary (:data:`GATE_READINESS`), which every
#: report carries in its own field.
EMBEDDING_GATE_STATES: tuple[str, ...] = ("applied", "applied-on-some-indexes", "not-applied")
REGISTERED_INDEX_SCREEN_STATES: tuple[str, ...] = ("applied", "not-applied")
#: The shared contract's readiness words, as a gate reading may quote them.
GATE_READINESS: tuple[str, ...] = ("PASS", "HOLD", "NOT_APPLICABLE", "BLOCKED_REAL_ENV")
#: Report shape / signal set version (4: ngram_corpus, registered-index
#: screen, readiness fields, HTML references unescaped upstream).
FIREWALL_METHOD = "aivo-contamination-firewall/4"


def embedding_gate_readiness(gate: str, hook_id: str | None) -> str:
    """Readiness of the embedding gate for a report: ``NOT_APPLICABLE`` when
    it did not run; ``HOLD`` when it ran only on some indexes or with the
    shipped LEXICAL fallback (a real semantic encoder is still owed);
    ``PASS`` only when it ran on every index with a non-fallback encoder."""
    if gate == "not-applied":
        return "NOT_APPLICABLE"
    if gate == "applied-on-some-indexes" or hook_id == HASHED_EMBEDDING_HOOK_ID:
        return "HOLD"
    return "PASS"


def registered_index_screen_state(
    *,
    supplied: bool,
    screened: bool,
    registered_ids: Sequence[str],
    key_id: str | None = None,
) -> tuple[str, str, str]:
    """``(state, reason, readiness)`` of the registered-index screen for a
    release-gate report — stated on every report, never implied.

    ``registered_ids`` are the fingerprint indexes the committed registry
    REGISTERS (admitted benchmarks, released holdout sets). A screen that
    ran is ``applied`` / ``PASS``; a supplied index whose key is absent is
    ``not-applied`` / ``BLOCKED_REAL_ENV``; no index supplied while the
    registry names some is ``not-applied`` / ``HOLD`` (the release gate
    refuses a training release in that state); no index supplied and
    nothing registered yet is ``not-applied`` / ``NOT_APPLICABLE`` — there
    is nothing to screen against, and the report says so with the ids.
    """
    names = ", ".join(registered_ids) if registered_ids else "none"
    if supplied and screened:
        return "applied", f"registered evaluation index screened (registry names: {names})", "PASS"
    if supplied:
        return (
            "not-applied",
            f"fingerprint-key-unavailable:{key_id} (registry names: {names})",
            "BLOCKED_REAL_ENV",
        )
    if registered_ids:
        return (
            "not-applied",
            "no-registered-evaluation-index-supplied; the registry names "
            f"{len(registered_ids)} registered index(es): {names}",
            "HOLD",
        )
    return (
        "not-applied",
        "no-registered-evaluation-index-supplied; the registry names no registered "
        "fingerprint index yet (no admitted benchmark, no released holdout set)",
        "NOT_APPLICABLE",
    )


class EmbeddingHookMismatch(ValueError):
    """The gate-time embedding hook is not the hook the index's vectors were
    computed with (a different id or dimensionality): a cosine between them
    is meaningless, so the scan is REFUSED rather than silently skipped."""


@dataclass(frozen=True)
class FirewallThresholds:
    """Every threshold the firewall applies. Frozen; digest-bound by reports."""

    #: Share of an item's word 13-grams found in the document.
    ngram_containment: float = 0.5
    #: Share of an item's word 3-grams found in the document (paraphrase) —
    #: for items of at least ``short_item_tokens`` tokens…
    paraphrase_containment: float = 0.5
    #: …and the stricter share required of shorter items (few trigrams, so
    #: a generic phrase must not count as a paraphrase).
    paraphrase_containment_short: float = 0.75
    short_item_tokens: int = 12
    #: MinHash Jaccard estimate between the item and the best sentence window.
    minhash_jaccard: float = 0.5
    #: Cosine between the item vector and the document / best window vector.
    embedding_cosine: float = 0.9
    #: Share of an item's templated 5-grams found in the templated document.
    template_containment: float = 0.6
    #: Template signals apply to items of at least this many tokens — a
    #: two-line arithmetic prompt shares its structure with every other one.
    template_min_tokens: int = 10
    #: Share of an item's skeleton elements (numbers, names) found in the document.
    skeleton_containment: float = 0.8
    #: A skeleton identifies an item on its own only with this many unique
    #: elements — or with ``skeleton_min_with_name`` elements when at least
    #: ``skeleton_min_names`` of them is a NAME (names are distinctive; a
    #: name plus one number is not: "Natalia is 48" is not a leak).
    skeleton_min_elements: int = 4
    skeleton_min_with_name: int = 3
    skeleton_min_names: int = 1
    #: Share of a (long) answer's word 3-grams found in the document — a
    #: reworded worked solution is still the answer key.
    answer_containment: float = 0.6
    #: For SHORT answers: the item-skeleton share that must co-occur with the
    #: answer when the item has no names…
    answer_skeleton_containment: float = 0.5
    #: …and when it has names (one of which must then be present too): a
    #: name plus the answer is already an answer-key leak.
    answer_skeleton_containment_named: float = 0.25
    #: Items shorter than this get exact / normalized / skeleton / canary checks only.
    min_similarity_tokens: int = 6

    def validate(self) -> list[str]:
        issues: list[str] = []
        for name in (
            "ngram_containment",
            "paraphrase_containment",
            "paraphrase_containment_short",
            "minhash_jaccard",
            "embedding_cosine",
            "template_containment",
            "skeleton_containment",
            "answer_containment",
            "answer_skeleton_containment",
            "answer_skeleton_containment_named",
        ):
            value = getattr(self, name)
            if not 0.0 < float(value) <= 1.0:
                issues.append(f"threshold-out-of-range:{name}:{value}")
        if self.skeleton_min_elements < 2:
            issues.append("skeleton_min_elements must be >= 2")
        if not 2 <= self.skeleton_min_with_name <= self.skeleton_min_elements:
            issues.append("skeleton_min_with_name must be in [2, skeleton_min_elements]")
        if self.skeleton_min_names < 1:
            issues.append("skeleton_min_names must be >= 1")
        if self.min_similarity_tokens < 1:
            issues.append("min_similarity_tokens must be >= 1")
        if self.short_item_tokens < self.min_similarity_tokens:
            issues.append("short_item_tokens must be >= min_similarity_tokens")
        if self.template_min_tokens < self.min_similarity_tokens:
            issues.append("template_min_tokens must be >= min_similarity_tokens")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "ngramWidth": NGRAM_WIDTH,
            "paraphraseNgramWidth": PARAPHRASE_NGRAM_WIDTH,
            "templateNgramWidth": TEMPLATE_NGRAM_WIDTH,
            "ngramContainment": self.ngram_containment,
            "paraphraseContainment": self.paraphrase_containment,
            "paraphraseContainmentShort": self.paraphrase_containment_short,
            "shortItemTokens": self.short_item_tokens,
            "minhashJaccard": self.minhash_jaccard,
            "embeddingCosine": self.embedding_cosine,
            "templateContainment": self.template_containment,
            "templateMinTokens": self.template_min_tokens,
            "skeletonContainment": self.skeleton_containment,
            "skeletonMinElements": self.skeleton_min_elements,
            "skeletonMinWithName": self.skeleton_min_with_name,
            "skeletonMinNames": self.skeleton_min_names,
            "answerContainment": self.answer_containment,
            "answerSkeletonContainment": self.answer_skeleton_containment,
            "answerSkeletonContainmentNamed": self.answer_skeleton_containment_named,
            "minSimilarityTokens": self.min_similarity_tokens,
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


DEFAULT_THRESHOLDS = FirewallThresholds()


@dataclass(frozen=True)
class FirewallHit:
    """One leak signal. Ids and numbers only — a hit must not re-leak."""

    fingerprint_id: str
    document_id: str
    kind: str
    score: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "fingerprintId": self.fingerprint_id,
            "documentId": self.document_id,
            "kind": self.kind,
            "score": round(self.score, 4),
        }


@dataclass
class FirewallReport:
    """What the firewall found. Nothing has been removed.

    ``index_digest`` is the digest of the ONE index scanned, or — for a
    report merged from several indexes (the release gate screens the
    eval items it was handed AND the registered index, each under its own
    key) — the composite digest over ``index_digests``.
    """

    index_digest: str
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS
    documents_scanned: int = 0
    fingerprints: int = 0
    hits: list[FirewallHit] = field(default_factory=list)
    blocked_document_ids: list[str] = field(default_factory=list)
    embedding_hook: str | None = None
    index_digests: list[str] = field(default_factory=list)
    fingerprint_key_ids: list[str | None] = field(default_factory=list)
    #: Whether embedding screening actually ran: ``applied`` (a hook was
    #: supplied AND the index carries vectors), ``applied-on-some-indexes``
    #: (a merged report) or ``not-applied``, with the reason. A hook name
    #: alone never implies the gate ran; readiness is derived separately.
    embedding_gate: str = "not-applied"
    embedding_gate_reason: str | None = "no-embedding-hook-and-no-vectors"
    #: (document x vector-bearing fingerprint) cosine comparisons made.
    embedding_comparisons: int = 0
    #: How many fingerprints each signal could fire on (:func:`signal_coverage`).
    signal_coverage: dict[str, int] = field(default_factory=dict)
    #: Whether the REGISTERED evaluation index was screened — set by the
    #: release gate (:func:`registered_index_screen_state`); a single-index
    #: scan leaves it ``None`` (the caller knows which index it scanned).
    registered_index_screen: str | None = None
    registered_index_screen_reason: str | None = None
    registered_index_screen_readiness: str | None = None
    #: The indexes the committed registry names (ids, never content).
    registry_index_ids: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        if not self.index_digests:
            self.index_digests = [self.index_digest]

    @property
    def is_clean(self) -> bool:
        return not self.hits

    @property
    def hit_counts(self) -> dict[str, int]:
        counts: dict[str, int] = {}
        for hit in self.hits:
            counts[hit.kind] = counts.get(hit.kind, 0) + 1
        return dict(sorted(counts.items()))

    @property
    def hit_fingerprint_ids(self) -> list[str]:
        return sorted({h.fingerprint_id for h in self.hits})

    def issues(self) -> list[str]:
        """Release-gate issue strings (one per hit kind, with the count)."""
        return [
            f"evaluation-firewall:{kind}:{count}-hit(s)" for kind, count in self.hit_counts.items()
        ]

    def to_dict(self) -> dict[str, Any]:
        return {
            "method": FIREWALL_METHOD,
            "indexDigest": self.index_digest,
            "indexDigests": list(self.index_digests),
            "fingerprintKeyIds": list(self.fingerprint_key_ids),
            "thresholds": self.thresholds.to_dict(),
            "thresholdsDigest": self.thresholds.digest(),
            "embeddingHook": self.embedding_hook,
            "embeddingGate": self.embedding_gate,
            "embeddingGateReason": self.embedding_gate_reason,
            "embeddingGateReadiness": embedding_gate_readiness(
                self.embedding_gate, self.embedding_hook
            ),
            "embeddingComparisons": self.embedding_comparisons,
            "signalCoverage": dict(sorted(self.signal_coverage.items())),
            "registeredIndexScreen": self.registered_index_screen,
            "registeredIndexScreenReason": self.registered_index_screen_reason,
            "registeredIndexScreenReadiness": self.registered_index_screen_readiness,
            "registryIndexIds": list(self.registry_index_ids),
            "documentsScanned": self.documents_scanned,
            "fingerprints": self.fingerprints,
            "outcome": "clean" if self.is_clean else "blocked",
            "hitCounts": self.hit_counts,
            "blockedDocuments": sorted(self.blocked_document_ids),
            "hitFingerprintIds": self.hit_fingerprint_ids,
            "hits": [
                h.to_dict()
                for h in sorted(self.hits, key=lambda h: (h.document_id, h.fingerprint_id, h.kind))
            ],
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def composite_index_digest(digests: Iterable[str]) -> str:
    """One digest over several index digests (order-insensitive)."""
    canonical = json.dumps(sorted(set(digests)), separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def merge_firewall_reports(
    reports: Sequence[FirewallReport],
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
    embedding_hook: str | None = None,
) -> FirewallReport:
    """Fold the reports of several indexes over the SAME documents into one.

    The release gate screens the eval items it was handed (an in-memory
    index) and the registered evaluation index (keyed) separately — an
    index holds one key — and binds ONE report. Thresholds must agree.
    """
    for report in reports:
        if report.thresholds != thresholds:
            raise ValueError("cannot merge firewall reports produced under different thresholds")
    if not reports:
        return FirewallReport(
            index_digest=composite_index_digest(()),
            thresholds=thresholds,
            embedding_hook=embedding_hook,
            index_digests=[],
            embedding_gate_reason="no-index-screened",
        )
    digests = [d for report in reports for d in report.index_digests]
    applied = sum(1 for r in reports if r.embedding_gate == "applied")
    reasons = "; ".join(sorted({r.embedding_gate_reason or "" for r in reports} - {""}))
    if applied == len(reports):
        gate, reason = "applied", None
    elif applied:
        gate = "applied-on-some-indexes"
        reason = f"applied on {applied} of {len(reports)} index(es); {reasons}"
    else:
        gate, reason = "not-applied", reasons or None
    coverage: dict[str, int] = {}
    for report in reports:
        for name, count in report.signal_coverage.items():
            coverage[name] = coverage.get(name, 0) + count
    merged = FirewallReport(
        index_digest=composite_index_digest(digests)
        if len(reports) > 1
        else reports[0].index_digest,
        thresholds=thresholds,
        documents_scanned=max(r.documents_scanned for r in reports),
        fingerprints=sum(r.fingerprints for r in reports),
        embedding_hook=embedding_hook if embedding_hook is not None else reports[0].embedding_hook,
        index_digests=digests,
        fingerprint_key_ids=[k for report in reports for k in report.fingerprint_key_ids],
        embedding_gate=gate,
        embedding_gate_reason=reason,
        embedding_comparisons=sum(r.embedding_comparisons for r in reports),
        signal_coverage=coverage,
    )
    blocked: set[str] = set()
    for report in reports:
        merged.hits.extend(report.hits)
        blocked.update(report.blocked_document_ids)
    merged.blocked_document_ids = sorted(blocked)
    return merged


# ── Document signals ────────────────────────────────────────────────────


def _windows(words: Sequence[str], size: int) -> list[list[str]]:
    if len(words) <= size:
        return [list(words)]
    stride = max(1, size // 2)
    return [list(words[i : i + size]) for i in range(0, len(words) - size + 1, stride)]


class _DocumentSignals:
    """Everything computed once per document, lazily where it is costly."""

    def __init__(
        self, text: str, embedding_hook: EmbeddingHook | None, key: FingerprintKey | None = None
    ) -> None:
        self.text = text
        self.key = key
        self.words = tokens(text)
        self.exact = exact_sha256(text, key)
        self.normalized = normalized_sha256(text, key)
        self.shingles = set(shingle_hashes(self.words, NGRAM_WIDTH, key))
        self.paraphrase = set(shingle_hashes(self.words, PARAPHRASE_NGRAM_WIDTH, key))
        self.template = set(shingle_hashes(template_tokens(text), TEMPLATE_NGRAM_WIDTH, key))
        self.skeleton = set(skeleton_hashes(text, key))
        self.token_set = set(token_hashes(self.words, key))
        self.sentence_families = {
            template_family_sha256(s, key) for s in _SENTENCE_SPLIT_RE.split(text) if tokens(s)
        }
        self.sentence_families.add(template_family_sha256(text, key))
        self._hook = embedding_hook
        self._window_minhash: dict[int, list[tuple[int, ...]]] = {}
        self._window_vectors: dict[int, list[Sequence[float]]] = {}
        self._vector: Sequence[float] | None = None
        self._vector_done = False

    def window_minhashes(self, size: int) -> list[tuple[int, ...]]:
        if size not in self._window_minhash:
            self._window_minhash[size] = [
                minhash(shingle_hashes(w, PARAPHRASE_NGRAM_WIDTH, self.key))
                for w in _windows(self.words, size)
            ]
        return self._window_minhash[size]

    def vector(self) -> Sequence[float] | None:
        if not self._vector_done:
            self._vector = self._hook(self.text) if self._hook is not None else None
            self._vector_done = True
        return self._vector

    def window_vectors(self, size: int) -> list[Sequence[float]]:
        if self._hook is None:
            return []
        if size not in self._window_vectors:
            self._window_vectors[size] = [
                self._hook(" ".join(w)) for w in _windows(self.words, size)
            ]
        return self._window_vectors[size]


def _containment(needle: Sequence[int], haystack: set[int]) -> float:
    if not needle:
        return 0.0
    return sum(1 for h in needle if h in haystack) / len(needle)


def _skeleton_identifying(fp: Fingerprint, thresholds: FirewallThresholds) -> bool:
    unique = len(set(fp.skeleton_hashes))
    return unique >= thresholds.skeleton_min_elements or (
        unique >= thresholds.skeleton_min_with_name
        and fp.skeleton_names >= thresholds.skeleton_min_names
    )


def signal_coverage(
    index: FingerprintIndex, thresholds: FirewallThresholds = DEFAULT_THRESHOLDS
) -> dict[str, int]:
    """How many fingerprints each signal can actually fire on — so a clean
    report never implies a comparison that had nothing to compare: a
    non-English item carries no template (no function-word inventory), a
    short item is below the similarity floor, a two-number item has no
    identifying skeleton, a hash-only index has no vectors."""
    coverage = {
        "fingerprints": len(index),
        "exactNormalized": len(index),
        "ngram": 0,
        "similarity": 0,
        "template": 0,
        "skeleton": 0,
        "embeddingVectors": 0,
        "answerOnly": 0,
        "canaryTokens": 0,
    }
    for fp in index.fingerprints:
        if fp.kind == "canary":
            coverage["canaryTokens"] += 1
            continue
        if fp.kind == "answer":
            coverage["answerOnly"] += 1
            continue
        coverage["ngram"] += 1
        if fp.token_count >= thresholds.min_similarity_tokens:
            coverage["similarity"] += 1
        if fp.token_count >= thresholds.template_min_tokens and fp.template_shingles:
            coverage["template"] += 1
        if _skeleton_identifying(fp, thresholds):
            coverage["skeleton"] += 1
        if fp.embedding is not None:
            coverage["embeddingVectors"] += 1
    return coverage


def _candidates(index: FingerprintIndex, signals: _DocumentSignals) -> set[str]:
    found: set[str] = set()
    for h in signals.shingles:
        found.update(index.shingle_index.get(h, ()))
    for h in signals.paraphrase:
        found.update(index.paraphrase_index.get(h, ()))
    for h in signals.template:
        found.update(index.template_index.get(h, ()))
    for h in signals.skeleton:
        found.update(index.skeleton_index.get(h, ()))
    for h in signals.token_set:
        found.update(index.token_index.get(h, ()))
    for family in signals.sentence_families:
        found.update(index.template_family_index.get(family, ()))
    return found


def _scan_content_fingerprint(
    fp: Fingerprint,
    signals: _DocumentSignals,
    thresholds: FirewallThresholds,
    document_id: str,
) -> list[FirewallHit]:
    hits: list[FirewallHit] = []

    def hit(kind: str, score: float) -> None:
        hits.append(FirewallHit(fp.fingerprint_id, document_id, kind, score))

    score = _containment(fp.shingles, signals.shingles)
    if score >= thresholds.ngram_containment:
        hit("ngram", score)
    if fp.token_count >= thresholds.min_similarity_tokens:
        floor = (
            thresholds.paraphrase_containment
            if fp.token_count >= thresholds.short_item_tokens
            else thresholds.paraphrase_containment_short
        )
        score = _containment(fp.paraphrase_shingles, signals.paraphrase)
        if score >= floor:
            hit("paraphrase", score)
        best = 0.0
        for signature in signals.window_minhashes(max(fp.token_count, 8)):
            best = max(best, jaccard_estimate(fp.minhash, signature))
        if best >= thresholds.minhash_jaccard:
            hit("minhash", best)
    # An empty template = not applicable (no function-word inventory for the
    # item's language): recorded in signalCoverage, never matched blindly.
    if fp.token_count >= thresholds.template_min_tokens and fp.template_shingles:
        score = _containment(fp.template_shingles, signals.template)
        if score >= thresholds.template_containment:
            hit("template", score)
        if fp.template_family in signals.sentence_families:
            hit("template_family", 1.0)
    if _skeleton_identifying(fp, thresholds):
        score = _containment(tuple(set(fp.skeleton_hashes)), signals.skeleton)
        if score >= thresholds.skeleton_containment:
            hit("skeleton", score)
    return hits


def _scan_embedding(
    fp: Fingerprint,
    signals: _DocumentSignals,
    thresholds: FirewallThresholds,
    document_id: str,
    hook_id: str | None,
) -> FirewallHit | None:
    if fp.embedding is None:
        return None
    doc_vector = signals.vector()
    if doc_vector is None:
        return None  # no hook at gate time: the report says NOT_APPLICABLE
    if hook_id is not None and fp.embedding_hook is not None and fp.embedding_hook != hook_id:
        raise EmbeddingHookMismatch(
            f"index vectors of {fp.fingerprint_id!r} were computed by {fp.embedding_hook!r}; "
            f"the gate-time hook is {hook_id!r} — re-fingerprint or pass the same hook"
        )
    if len(doc_vector) != len(fp.embedding):
        raise EmbeddingHookMismatch(
            f"gate-time hook produced {len(doc_vector)} dims; index vectors of "
            f"{fp.fingerprint_id!r} have {len(fp.embedding)}"
        )
    best = cosine(fp.embedding, doc_vector)
    for vector in signals.window_vectors(max(fp.token_count, 8)):
        best = max(best, cosine(fp.embedding, vector))
    if best >= thresholds.embedding_cosine:
        return FirewallHit(fp.fingerprint_id, document_id, "embedding", best)
    return None


def _scan_answer(
    index: FingerprintIndex,
    fp: Fingerprint,
    signals: _DocumentSignals,
    thresholds: FirewallThresholds,
    document_id: str,
) -> FirewallHit | None:
    if fp.exact_sha256 == signals.exact or fp.normalized_sha256 == signals.normalized:
        return FirewallHit(fp.fingerprint_id, document_id, "answer_only", 1.0)
    if fp.token_count >= ANSWER_SHORT_TOKENS:
        score = _containment(fp.paraphrase_shingles, signals.paraphrase)
        if score >= thresholds.answer_containment:
            return FirewallHit(fp.fingerprint_id, document_id, "answer_only", score)
        return None
    # Short answer: the answer tokens AND enough of the parent item's skeleton.
    if not fp.token_hashes or not all(h in signals.token_set for h in fp.token_hashes):
        return None
    if fp.parent_id is None or fp.parent_id not in index:
        return None
    parent = index.get(fp.parent_id)
    if not parent.skeleton_hashes:
        return None
    # A bare number next to the item's numbers is not an answer leak; next
    # to the item's NAMES it is ("Natalia's total was 72").
    if parent.skeleton_name_hashes and not any(
        h in signals.skeleton for h in parent.skeleton_name_hashes
    ):
        return None
    floor = (
        thresholds.answer_skeleton_containment_named
        if parent.skeleton_name_hashes
        else thresholds.answer_skeleton_containment
    )
    score = _containment(tuple(set(parent.skeleton_hashes)), signals.skeleton)
    if score >= floor:
        return FirewallHit(fp.fingerprint_id, document_id, "answer_only", score)
    return None


def _prepare(
    index: FingerprintIndex, text: str, embedding_hook: EmbeddingHook | None
) -> _DocumentSignals:
    """Document signals under the index's key; a sealed index (keyed, key
    absent) is refused, never scanned partially."""
    if index.sealed:
        raise FingerprintKeyRequired(
            f"fingerprint key {index.key_id} is not available (BLOCKED_REAL_ENV): the index "
            "cannot be scanned against; bind the key first"
        )
    return _DocumentSignals(text, embedding_hook, index.key)


#: Per fingerprint ANCHORED in a document (it shares at least one verbatim
#: 13-gram with it): the shared 13-grams and the shared 3-grams.
_Anchored = dict[str, tuple[set[int], set[int]]]


def _matched_shingles(index: FingerprintIndex, signals: _DocumentSignals) -> _Anchored:
    """The per-document raw material of the corpus-level signal: for every
    fingerprint this document shares a verbatim 13-gram with, the shared
    13-grams (the anchors) and the shared 3-grams (its share of the item)."""
    anchors: dict[str, set[int]] = {}
    for h in signals.shingles:
        for fp_id in index.shingle_index.get(h, ()):
            anchors.setdefault(fp_id, set()).add(h)
    matched: _Anchored = {}
    for fp_id, shared in anchors.items():
        fp = index.get(fp_id)
        matched[fp_id] = (shared, {h for h in fp.paraphrase_shingles if h in signals.paraphrase})
    return matched


def corpus_ngram_hits(
    index: FingerprintIndex,
    per_document: Mapping[str, _Anchored],
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
) -> list[FirewallHit]:
    """An item split across documents — a corpus chunked at item boundaries,
    a prompt that carries half an item per message — evades per-document
    containment. Here the documents that each hold a verbatim 13-gram of
    the item (its *anchored* chunks) are read together: the item's 3-gram
    containment over their UNION is what a model would see. When at least
    two documents anchor the item and the union reaches
    ``paraphrase_containment``, every contributing document gets an
    ``ngram_corpus`` hit with the corpus score (a single document's share
    is the ordinary ``ngram`` / ``paraphrase`` signal). Anchoring on a
    verbatim 13-gram keeps a corpus-wide 3-gram union from matching common
    phrases everywhere; a chunk shorter than 13 words cannot anchor — a
    stated limit, not a silent one."""
    union: dict[str, set[int]] = {}
    contributors: dict[str, set[str]] = {}
    for document_id, matched in per_document.items():
        for fp_id, (shared, trigrams) in matched.items():
            if shared:
                union.setdefault(fp_id, set()).update(trigrams)
                contributors.setdefault(fp_id, set()).add(document_id)
    hits: list[FirewallHit] = []
    for fp_id in sorted(union):
        if len(contributors[fp_id]) < 2:
            continue
        fp = index.get(fp_id)
        if fp.kind in ("answer", "canary") or not fp.paraphrase_shingles:
            continue
        score = len(union[fp_id]) / len(set(fp.paraphrase_shingles))
        if score >= thresholds.paraphrase_containment:
            for document_id in sorted(contributors[fp_id]):
                hits.append(FirewallHit(fp_id, document_id, "ngram_corpus", score))
    return hits


def scan_document(
    index: FingerprintIndex,
    document_id: str,
    text: str,
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
    embedding_hook: EmbeddingHook | None = None,
    embedding_hook_id: str | None = None,
) -> list[FirewallHit]:
    """Every leak signal one document raises against the index. A sealed
    index (keyed, key absent) is refused, never scanned partially; a
    gate-time hook that is not the index's hook is refused too."""
    signals = _prepare(index, text, embedding_hook)
    return _scan_prepared(
        index, document_id, signals, thresholds, embedding_hook, embedding_hook_id
    )


def _scan_prepared(
    index: FingerprintIndex,
    document_id: str,
    signals: _DocumentSignals,
    thresholds: FirewallThresholds,
    embedding_hook: EmbeddingHook | None,
    embedding_hook_id: str | None,
) -> list[FirewallHit]:
    hook_id = embedding_hook_id_for(embedding_hook, embedding_hook_id)
    hits: list[FirewallHit] = []
    for fp_id in index.by_exact.get(signals.exact, ()):
        hits.append(FirewallHit(fp_id, document_id, "exact", 1.0))
    for fp_id in index.by_normalized.get(signals.normalized, ()):
        if fp_id not in index.by_exact.get(signals.exact, ()):
            hits.append(FirewallHit(fp_id, document_id, "normalized", 1.0))
    for fp_id in sorted(_candidates(index, signals)):
        fp = index.get(fp_id)
        if fp.kind == "canary":
            if fp.token_hashes and all(h in signals.token_set for h in fp.token_hashes):
                hits.append(FirewallHit(fp_id, document_id, "canary", 1.0))
            continue
        if fp.kind == "answer":
            answer_hit = _scan_answer(index, fp, signals, thresholds, document_id)
            if answer_hit is not None:
                hits.append(answer_hit)
            continue
        hits.extend(_scan_content_fingerprint(fp, signals, thresholds, document_id))
    # Embeddings are compared against EVERY vector-bearing fingerprint: a
    # semantic encoder is exactly the signal that needs no lexical overlap.
    if embedding_hook is not None:
        for fp in index.fingerprints:
            if fp.embedding is not None and fp.kind not in ("answer", "canary"):
                embedding_hit = _scan_embedding(fp, signals, thresholds, document_id, hook_id)
                if embedding_hit is not None:
                    hits.append(embedding_hit)
    return hits


def check_documents(
    index: FingerprintIndex,
    documents: Iterable[tuple[str, str]],
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
    embedding_hook: EmbeddingHook | None = None,
    embedding_hook_id: str | None = None,
) -> FirewallReport:
    """Scan a corpus against the evaluation index. Reports; never deletes.

    The embedding gate is ``applied`` only when a hook is supplied AND the
    index carries vectors (computed by that same hook); otherwise the
    report says ``not-applied`` and why — a hash-only index cannot be
    compared by embedding however good the hook, and a stored vector
    cannot be compared without a hook at gate time. The 13-gram signal is
    also measured over the corpus-wide union (:func:`corpus_ngram_hits`).
    """
    problems = thresholds.validate()
    if problems:
        raise ValueError("invalid firewall thresholds: " + "; ".join(problems))
    hook_id = embedding_hook_id_for(embedding_hook, embedding_hook_id)
    gate, reason = _embedding_gate_state(index, hook_id)
    report = FirewallReport(
        index_digest=index.digest(),
        thresholds=thresholds,
        fingerprints=len(index),
        embedding_hook=hook_id,
        fingerprint_key_ids=[index.key_id],
        embedding_gate=gate,
        embedding_gate_reason=reason,
        signal_coverage=signal_coverage(index, thresholds),
    )
    blocked: set[str] = set()
    per_document: dict[str, _Anchored] = {}
    for document_id, text in documents:
        report.documents_scanned += 1
        signals = _prepare(index, text, embedding_hook)
        hits = _scan_prepared(index, document_id, signals, thresholds, embedding_hook, hook_id)
        per_document[document_id] = _matched_shingles(index, signals)
        if gate == "applied":
            report.embedding_comparisons += index.vector_count
        if hits:
            blocked.add(document_id)
            report.hits.extend(hits)
    # An item split across chunks: containment over the corpus-wide union.
    for hit in corpus_ngram_hits(index, per_document, thresholds):
        blocked.add(hit.document_id)
        report.hits.append(hit)
    report.blocked_document_ids = sorted(blocked)
    return report


def _embedding_gate_state(index: FingerprintIndex, hook_id: str | None) -> tuple[str, str | None]:
    """Whether the embedding gate can run on ``index`` with ``hook_id`` at
    gate time — mechanics only (:data:`EMBEDDING_GATE_STATES`) + reason."""
    vectors = index.vector_count
    if hook_id is not None and vectors:
        return "applied", None
    if vectors:
        return "not-applied", "no-embedding-hook-at-gate-time"
    if hook_id is not None:
        return "not-applied", "no-vectors-in-index"
    return "not-applied", "no-embedding-hook-and-no-vectors"


# ── Prompt-payload firewall (synthetic generation) ──────────────────────


class EvaluationContentInPrompt(PermissionError):
    """A prompt payload carries fingerprinted evaluation content. Never sent."""

    def __init__(self, verdict: PromptFirewallVerdict) -> None:
        super().__init__(
            "refusing to send prompt payload to a teacher model: evaluation content detected "
            f"({', '.join(f'{k}:{v}' for k, v in verdict.hit_counts.items())})"
        )
        self.verdict = verdict


@dataclass
class PromptFirewallVerdict:
    """What the prompt firewall found — the record CC-27's generator keeps
    in provenance, so it states (like a release report) which index and
    key it scanned against, whether the embedding gate ran and why, its
    readiness, and what each signal could fire on."""

    index_digest: str
    thresholds_digest: str
    strings_scanned: int = 0
    hits: list[FirewallHit] = field(default_factory=list)
    fingerprint_key_id: str | None = None
    fingerprints: int = 0
    embedding_hook: str | None = None
    embedding_gate: str = "not-applied"
    embedding_gate_reason: str | None = "no-embedding-hook-and-no-vectors"
    embedding_comparisons: int = 0
    signal_coverage: dict[str, int] = field(default_factory=dict)

    @property
    def allowed(self) -> bool:
        return not self.hits

    @property
    def hit_counts(self) -> dict[str, int]:
        counts: dict[str, int] = {}
        for hit in self.hits:
            counts[hit.kind] = counts.get(hit.kind, 0) + 1
        return dict(sorted(counts.items()))

    def to_dict(self) -> dict[str, Any]:
        return {
            "method": FIREWALL_METHOD,
            "allowed": self.allowed,
            "indexDigest": self.index_digest,
            "fingerprintKeyId": self.fingerprint_key_id,
            "fingerprints": self.fingerprints,
            "thresholdsDigest": self.thresholds_digest,
            "embeddingHook": self.embedding_hook,
            "embeddingGate": self.embedding_gate,
            "embeddingGateReason": self.embedding_gate_reason,
            "embeddingGateReadiness": embedding_gate_readiness(
                self.embedding_gate, self.embedding_hook
            ),
            "embeddingComparisons": self.embedding_comparisons,
            "signalCoverage": dict(sorted(self.signal_coverage.items())),
            "stringsScanned": self.strings_scanned,
            "hitCounts": self.hit_counts,
            "hits": [h.to_dict() for h in self.hits],
        }


def _payload_strings(payload: Any, path: str = "$") -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    if isinstance(payload, str):
        out.append((path, payload))
    elif isinstance(payload, dict):
        for key, value in payload.items():
            out.extend(_payload_strings(value, f"{path}.{key}"))
    elif isinstance(payload, (list, tuple)):
        for i, value in enumerate(payload):
            out.extend(_payload_strings(value, f"{path}[{i}]"))
    return out


def check_prompt_payload(
    index: FingerprintIndex,
    payload: Any,
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
    embedding_hook: EmbeddingHook | None = None,
    embedding_hook_id: str | None = None,
) -> PromptFirewallVerdict:
    """Scan every string in a (JSON-able) prompt payload — messages, system
    prompts, tool results, few-shot examples — against the index; an item
    split across two strings is found over their union (``ngram_corpus``).
    The verdict states the embedding gate's state and readiness exactly as
    a release report does."""
    problems = thresholds.validate()
    if problems:
        raise ValueError("invalid firewall thresholds: " + "; ".join(problems))
    hook_id = embedding_hook_id_for(embedding_hook, embedding_hook_id)
    gate, reason = _embedding_gate_state(index, hook_id)
    verdict = PromptFirewallVerdict(
        index.digest(),
        thresholds.digest(),
        fingerprint_key_id=index.key_id,
        fingerprints=len(index),
        embedding_hook=hook_id,
        embedding_gate=gate,
        embedding_gate_reason=reason,
        signal_coverage=signal_coverage(index, thresholds),
    )
    per_string: dict[str, _Anchored] = {}
    for path, text in _payload_strings(payload):
        if not text.strip():
            continue
        verdict.strings_scanned += 1
        signals = _prepare(index, text, embedding_hook)
        verdict.hits.extend(
            _scan_prepared(index, path, signals, thresholds, embedding_hook, hook_id)
        )
        per_string[path] = _matched_shingles(index, signals)
        if gate == "applied":
            verdict.embedding_comparisons += index.vector_count
    verdict.hits.extend(corpus_ngram_hits(index, per_string, thresholds))
    return verdict


def assert_prompt_clean(
    index: FingerprintIndex,
    payload: Any,
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
    embedding_hook: EmbeddingHook | None = None,
    embedding_hook_id: str | None = None,
) -> PromptFirewallVerdict:
    """The generator's call: raise :class:`EvaluationContentInPrompt` on any hit."""
    verdict = check_prompt_payload(index, payload, thresholds, embedding_hook, embedding_hook_id)
    if not verdict.allowed:
        raise EvaluationContentInPrompt(verdict)
    return verdict


# ── Source / template family overlap at the manifest level ──────────────


def source_family_blockers(index: FingerprintIndex, source_identifiers: Iterable[str]) -> list[str]:
    """A training/generation source that NAMES a registered evaluation source
    family (``gsm8k``, ``aivo-private-holdouts``…) is blocked outright —
    whatever its documents look like.

    Matching follows the family's :class:`~aivo_ml.evals.fingerprints.SourceFamilyRule`
    carried by the index: whole identifier segments (``openai/gsm8k``,
    ``gsm8k-train-split``), and for ordinary-word families registered as
    ``exact`` (``arc``, ``ethics``, ``race``, ``bbq``) only a whole segment
    equal to the family or one of its aliases — ``story-arc-lessons`` is not
    an evaluation source, ``ai2-arc/arc-challenge`` is. Needs no key.
    """
    families = sorted(index.source_families)
    if not families:
        return []
    blockers: list[str] = []
    for identifier in source_identifiers:
        for family in families:
            if index.family_rule(family).matches(identifier):
                blockers.append(f"evaluation-source-family-overlap:{identifier}:{family}")
    return blockers
