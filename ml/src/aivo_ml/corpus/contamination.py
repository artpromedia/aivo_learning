"""Evaluation-set contamination controls (Workstream A8, GL-A8-7 — Track B).

A model that memorized the eval set scores well and teaches badly. For an
education platform that failure mode is worse than usual: the scorecard
that gates promotion to production would be measuring recall of the answer
key, and every downstream honesty guarantee — the stage ladder, the
real-data scorecard requirement, the self-hosted routing switch — would be
resting on a number that means nothing.

So contamination is treated as a CORPUS defect, found before training
rather than suspected after it. The check is n-gram containment: for each
eval item, what fraction of its n-grams appear in a corpus document. High
containment means the corpus contains the eval item, however it was
reworded.

Two deliberate choices:

  * **containment, not Jaccard.** An eval item is usually far shorter than
    the document that swallowed it, and Jaccard punishes that length
    difference so hard that real contamination scores low. Containment asks
    the question we actually care about: is the eval item INSIDE this
    document.
  * **the corpus is quarantined, never the eval set.** When contamination
    is found the contaminated documents are what gets dropped. Trimming
    the eval set instead would be scoring the model on whatever it happened
    not to memorize.

Like dedup, this module reports and does not delete.
"""
from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable
from dataclasses import dataclass, field

#: Word-level n-gram width. 13 is the width the pretraining literature has
#: converged on for contamination checks — long enough that a collision is
#: not idiomatic English, short enough to survive light paraphrase.
DEFAULT_NGRAM = 13

#: Containment above this fraction marks a document contaminated.
DEFAULT_CONTAINMENT_THRESHOLD = 0.5

_TOKEN_RE = re.compile(r"[a-z0-9']+")


def _tokens(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


def ngrams(text: str, n: int = DEFAULT_NGRAM) -> set[str]:
    """Word n-gram set. Falls back to the whole token string when the text
    is shorter than `n`, so short eval items are still checkable rather
    than silently exempt."""
    tokens = _tokens(text)
    if not tokens:
        return set()
    if len(tokens) < n:
        return {" ".join(tokens)}
    return {" ".join(tokens[i : i + n]) for i in range(len(tokens) - n + 1)}


def containment(needle: str, haystack: str, n: int = DEFAULT_NGRAM) -> float:
    """Fraction of `needle`'s n-grams that also occur in `haystack`.

    1.0 means the haystack contains every n-gram of the needle. Asymmetric
    by design — see the module docstring.
    """
    a = ngrams(needle, n)
    if not a:
        return 0.0
    return len(a & ngrams(haystack, n)) / len(a)


@dataclass
class ContaminationHit:
    """One eval item found inside one corpus document."""

    eval_id: str
    document_id: str
    containment: float


@dataclass
class ContaminationReport:
    """What the contamination scan found. Nothing has been removed."""

    documents_scanned: int = 0
    eval_items: int = 0
    hits: list[ContaminationHit] = field(default_factory=list)
    contaminated_document_ids: list[str] = field(default_factory=list)
    contaminated_eval_ids: list[str] = field(default_factory=list)
    threshold: float = DEFAULT_CONTAINMENT_THRESHOLD
    ngram: int = DEFAULT_NGRAM

    @property
    def is_clean(self) -> bool:
        return not self.hits

    @property
    def contamination_rate(self) -> float:
        """Share of the EVAL SET that leaked — the number that decides
        whether a scorecard built on it can be trusted."""
        return len(self.contaminated_eval_ids) / self.eval_items if self.eval_items else 0.0

    def to_dict(self) -> dict:
        return {
            "documentsScanned": self.documents_scanned,
            "evalItems": self.eval_items,
            "contaminatedDocuments": sorted(self.contaminated_document_ids),
            "contaminatedEvalItems": sorted(self.contaminated_eval_ids),
            "contaminationRate": round(self.contamination_rate, 6),
            "params": {"threshold": self.threshold, "ngram": self.ngram},
            "hits": [
                {
                    "evalId": h.eval_id,
                    "documentId": h.document_id,
                    "containment": round(h.containment, 4),
                }
                for h in sorted(self.hits, key=lambda h: (h.eval_id, h.document_id))
            ],
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def scan_contamination(
    documents: Iterable[tuple[str, str]],
    eval_items: Iterable[tuple[str, str]],
    threshold: float = DEFAULT_CONTAINMENT_THRESHOLD,
    n: int = DEFAULT_NGRAM,
) -> ContaminationReport:
    """Scan a corpus against a held-out eval set.

    Implemented as an inverted n-gram index over the eval items, so the
    corpus is streamed once and each document is compared only against the
    eval items it actually shares n-grams with. A full cross product would
    be quadratic and would not run on a real corpus, which in practice
    means the check gets skipped — a check that is too slow to run is not
    a control.
    """
    report = ContaminationReport(threshold=threshold, ngram=n)

    eval_ngrams: dict[str, set[str]] = {}
    index: dict[str, set[str]] = {}
    for eval_id, text in eval_items:
        grams = ngrams(text, n)
        eval_ngrams[eval_id] = grams
        for gram in grams:
            index.setdefault(gram, set()).add(eval_id)
    report.eval_items = len(eval_ngrams)

    contaminated_docs: set[str] = set()
    contaminated_evals: set[str] = set()

    for doc_id, text in documents:
        report.documents_scanned += 1
        doc_grams = ngrams(text, n)
        if not doc_grams:
            continue
        # Only eval items sharing at least one n-gram are worth scoring.
        overlap_counts: dict[str, int] = {}
        for gram in doc_grams:
            for eval_id in index.get(gram, ()):
                overlap_counts[eval_id] = overlap_counts.get(eval_id, 0) + 1
        for eval_id, shared in overlap_counts.items():
            total = len(eval_ngrams[eval_id])
            score = shared / total if total else 0.0
            if score >= threshold:
                report.hits.append(ContaminationHit(eval_id, doc_id, score))
                contaminated_docs.add(doc_id)
                contaminated_evals.add(eval_id)

    report.contaminated_document_ids = sorted(contaminated_docs)
    report.contaminated_eval_ids = sorted(contaminated_evals)
    return report


def quarantine(
    documents: Iterable[tuple[str, str]], report: ContaminationReport
) -> Iterable[tuple[str, str]]:
    """Yield the corpus with contaminated DOCUMENTS removed.

    The corpus loses the document; the eval set keeps the item. Doing it
    the other way round would quietly shrink the eval set to whatever the
    model had not already seen.
    """
    blocked = set(report.contaminated_document_ids)
    for doc_id, text in documents:
        if doc_id not in blocked:
            yield doc_id, text
