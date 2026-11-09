"""Retrieval evaluation for ``aivo-embed`` (CC-31).

Metrics (each unit-tested against hand-computed values): recall@k, MRR,
nDCG@k, authority / version precision@k, grade and subject confusion@1,
multilingual retrieval (queries whose language differs from their
relevant entries), hard-negative rejection (the positive outranks every
mined hard negative), duplicate robustness (near-duplicate distractors in
the index), a PII / memorization probe (a PII scan of the training text
with the house patterns, and a canary nearest-neighbour exposure gap —
labelled heuristic) and CPU index latency.

The comparison baseline is stated honestly: the repository has no ranking
retriever for curriculum content. Its two retrieval surfaces are CC-28's
``inverted-terms/1`` search index (a boolean term lookup, reproduced here
as :class:`InvertedTermsRetriever`) and CC-26's ``lexical-structural/1``
pair score (not a corpus ranker). :class:`BM25Retriever` is the lexical
ranking baseline this module adds so "improves on held-out authority /
skill tests" is measured against a real ranker, and the scorecard records
which baseline every delta is against.

A scorecard built here binds the artifact, receipt, dataset manifests,
suite version and the runtime descriptor; a ``cpu-fixture`` runtime and a
non-``real`` data origin are recorded and BLOCK qualification through the
existing :func:`aivo_ml.evals.scorecard.qualification_blockers` — a
fixture run can prove the machinery, never qualify the artifact.
"""

from __future__ import annotations

import hashlib
import math
import re
import statistics
import time
from collections.abc import Collection, Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
from typing import TYPE_CHECKING, Any, Protocol

from aivo_ml.corpus.release_families import digest_of
from aivo_ml.corpus.release_gates import LEARNER_IDENTIFIER_PATTERNS
from aivo_ml.corpus.scanners import PII_PATTERNS
from aivo_ml.embed import EMBED_MODEL_ID
from aivo_ml.embed.pairs import (
    CLASSIFICATION_USES,
    FAMILY_USES,
    CurriculumNode,
    PairSet,
    ReleaseBinding,
)
from aivo_ml.evals.scorecard import ModelScorecard, qualification_blockers
from aivo_ml.evals.suite import CategoryResult, EvalSuite

if TYPE_CHECKING:
    from aivo_ml.embed.index_builder import VectorIndex
    from aivo_ml.embed.trainer import EmbedEncoder

METRICS_VERSION = "1.0.0"
QUERY_KINDS: tuple[str, ...] = (
    "in_distribution",
    "heldout_authority",
    "heldout_skill",
    "multilingual",
    "duplicate",
)
DEFAULT_KS: tuple[int, ...] = (1, 5, 10)
BM25_VERSION = "bm25-lexical/1.0.0"
INVERTED_TERMS_VERSION = "inverted-terms/1 (CC-28 search_index semantics)"
LATENCY_ENVIRONMENT = "cpu-fixture"

_TOKEN_RE = re.compile(r"[^\W_]{2,}", re.UNICODE)


# ── Metrics ─────────────────────────────────────────────────────────


def recall_at_k(ranked: Sequence[str], relevant: Collection[str], k: int) -> float:
    """Share of the relevant ids present in the top ``k``."""
    if k <= 0:
        raise ValueError("k must be positive")
    rel = set(relevant)
    if not rel:
        raise ValueError("recall needs at least one relevant id")
    return len(set(ranked[:k]) & rel) / len(rel)


def reciprocal_rank(ranked: Sequence[str], relevant: Collection[str]) -> float:
    rel = set(relevant)
    for position, item in enumerate(ranked, start=1):
        if item in rel:
            return 1.0 / position
    return 0.0


def dcg_at_k(gains: Sequence[float], k: int) -> float:
    return sum(g / math.log2(i + 1) for i, g in enumerate(gains[:k], start=1))


def ndcg_at_k(ranked: Sequence[str], grades: Mapping[str, float], k: int) -> float:
    if k <= 0:
        raise ValueError("k must be positive")
    ideal = dcg_at_k(sorted(grades.values(), reverse=True), k)
    if ideal <= 0:
        return 0.0
    return dcg_at_k([float(grades.get(r, 0.0)) for r in ranked], k) / ideal


def overlap_at_k(a: Sequence[str], b: Sequence[str], k: int) -> float:
    """Jaccard overlap of two top-k lists (the shadow comparison metric)."""
    sa, sb = set(a[:k]), set(b[:k])
    if not sa and not sb:
        return 1.0
    return len(sa & sb) / len(sa | sb)


def kendall_tau(a: Sequence[str], b: Sequence[str]) -> float | None:
    """Kendall's tau over the ids BOTH rankings contain; ``None`` when
    fewer than two are shared (nothing to correlate)."""
    shared = [x for x in a if x in set(b)]
    if len(shared) < 2:
        return None
    pos_b = {x: i for i, x in enumerate(b)}
    concordant = discordant = 0
    for i in range(len(shared)):
        for j in range(i + 1, len(shared)):
            if pos_b[shared[i]] < pos_b[shared[j]]:
                concordant += 1
            else:
                discordant += 1
    return (concordant - discordant) / (concordant + discordant)


# ── Data ────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class IndexEntry:
    """One indexed node. The binding fields say which verified release,
    card and classification the text came from; an index is only built
    from entries whose binding the release confirms
    (:func:`index_entry_issues`)."""

    entry_id: str
    text: str
    language: str
    authority_id: str
    authority_version_id: str
    grade_band: str
    subject: str
    duplicate_of: str | None = None
    source_card_id: str = ""
    source_card_version: str = ""
    source_card_digest: str = ""
    rights_source_id: str = ""
    classification: str = ""
    release_id: str = ""
    family: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> IndexEntry:
        return cls(**{k: v for k, v in raw.items() if k in cls.__dataclass_fields__})


#: Relation kinds whose ANCHOR is a standard — the retrieval corpus.
INDEXED_RELATION_KINDS: tuple[str, ...] = ("standard_objective", "crosswalk_relation")


def released_index_entries(
    pair_set: PairSet,
    reference_nodes: Sequence[CurriculumNode] = (),
    *,
    relation_kinds: Sequence[str] = INDEXED_RELATION_KINDS,
) -> tuple[list[IndexEntry], dict[str, Any]]:
    """The retrieval corpus DERIVED from verified releases: every node the
    pair release carries as the anchor of a standard-side record (its
    released surface, authority, edition, language, grade band, subject
    and card row) plus every reference-graph node already loaded for the
    ``index`` use. Nothing an operator file says can add an entry. Nodes
    the release carries only as positives (no record-level metadata) are
    skipped and counted."""
    by_card = {
        (str(r.get("sourceCardId")), str(r.get("sourceCardVersion"))): r
        for r in pair_set.source_refs
    }
    entries: dict[str, IndexEntry] = {}
    skipped: list[str] = []
    refused: list[str] = []
    for pair in sorted(pair_set.pairs, key=lambda p: p.pair_id):
        if pair.relation_kind not in relation_kinds:
            continue
        if not pair.anchor_surface.strip():
            refused.append(f"node:{pair.anchor_node_id}:no-released-surface")
            continue
        row = by_card.get((pair.source_card_id, pair.source_card_version), {})
        entry = IndexEntry(
            entry_id=pair.anchor_node_id,
            text=pair.anchor_surface,
            language=pair.language,
            authority_id=pair.authority_id,
            authority_version_id=pair.authority_version_id,
            grade_band=pair.grade_band,
            subject=pair.subject,
            source_card_id=pair.source_card_id,
            source_card_version=pair.source_card_version,
            source_card_digest=pair.source_card_digest,
            rights_source_id=pair.rights_source_id,
            classification=str(row.get("classification") or ""),
            release_id=pair.release_id,
            family=pair.family,
        )
        existing = entries.get(entry.entry_id)
        if existing is not None and existing != entry:
            refused.append(f"node:{entry.entry_id}:released-facts-differ-between-records")
            entries.pop(entry.entry_id, None)
            continue
        entries[entry.entry_id] = entry
    anchor_ids = {p.anchor_node_id for p in pair_set.pairs}
    for pair in pair_set.pairs:
        if pair.positive_node_id not in anchor_ids and pair.positive_node_id not in entries:
            skipped.append(pair.positive_node_id)
    for node in sorted(reference_nodes, key=lambda n: n.node_id):
        entry = IndexEntry(
            entry_id=node.node_id,
            text=node.surface,
            language=node.language,
            authority_id=node.authority_id,
            authority_version_id=node.authority_version_id,
            grade_band=node.grade_band,
            subject=node.subject,
            duplicate_of=node.duplicate_of,
            source_card_id=node.source_card_id,
            source_card_version=node.source_card_version,
            source_card_digest=node.source_card_digest,
            rights_source_id=node.rights_source_id,
            classification=node.classification,
            release_id=node.release_id,
            family=node.family,
        )
        if entry.entry_id in entries:
            refused.append(f"node:{entry.entry_id}:released-in-two-families")
            entries.pop(entry.entry_id)
            continue
        entries[entry.entry_id] = entry
    ordered = sorted(entries.values(), key=lambda e: e.entry_id)
    by_release: dict[str, int] = {}
    for e in ordered:
        by_release[e.release_id] = by_release.get(e.release_id, 0) + 1
    report = {
        "entries": len(ordered),
        "entriesByRelease": dict(sorted(by_release.items())),
        "relationKindsIndexed": list(relation_kinds),
        "positiveOnlyNodesSkipped": sorted(set(skipped)),
        "refused": sorted(set(refused)),
    }
    return ordered, report


def index_entry_issues(entry: IndexEntry, binding: ReleaseBinding, use: str = "index") -> list[str]:
    """Why ``entry`` may NOT be indexed (empty = it may): its card row must
    be the release's, its node and text must be released, and the
    classification the RELEASE recorded (never the entry's own claim)
    must permit ``use``."""
    where = f"entry:{entry.entry_id}"
    issues = binding.release_issues(where, entry.release_id, entry.family, "")
    issues.extend(
        binding.card_issues(
            where,
            entry.source_card_id,
            entry.source_card_version,
            entry.source_card_digest,
            entry.rights_source_id,
            entry.classification,
        )
    )
    issues.extend(
        binding.node_issues(
            where,
            entry.entry_id,
            entry.text,
            authority_id=entry.authority_id,
            authority_version_id=entry.authority_version_id,
            language=entry.language,
            source_card_id=entry.source_card_id,
            source_card_version=entry.source_card_version,
        )
    )
    row = binding.cards.get((entry.source_card_id, entry.source_card_version)) or {}
    released_classification = str(row.get("classification") or "")
    if use not in CLASSIFICATION_USES.get(released_classification, ()):
        issues.append(
            f"{where}:classification-{released_classification or 'missing'}-not-permitted-for-{use}"
        )
    if entry.family and use not in FAMILY_USES.get(entry.family, ()):
        issues.append(f"{where}:family-{entry.family}-not-permitted-for-{use}")
    return issues


@dataclass(frozen=True)
class EvalQuery:
    query_id: str
    text: str
    language: str
    relevant_ids: tuple[str, ...]
    kind: str = "in_distribution"
    authority_id: str = ""
    authority_version_id: str = ""
    grade_band: str = ""
    subject: str = ""
    #: Graded relevance (id → gain); defaults to 1.0 for each relevant id.
    grades: dict[str, float] = field(default_factory=dict)
    hard_negative_ids: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> EvalQuery:
        fields = {k: v for k, v in raw.items() if k in cls.__dataclass_fields__}
        fields["relevant_ids"] = tuple(fields.get("relevant_ids") or ())
        fields["hard_negative_ids"] = tuple(fields.get("hard_negative_ids") or ())
        fields["grades"] = dict(fields.get("grades") or {})
        return cls(**fields)

    def issues(self) -> list[str]:
        out: list[str] = []
        if not self.relevant_ids:
            out.append(f"query:{self.query_id}:no-relevant-ids")
        if self.kind not in QUERY_KINDS:
            out.append(f"query:{self.query_id}:unknown-kind:{self.kind}")
        if not (self.text or "").strip():
            out.append(f"query:{self.query_id}:empty-text")
        return out

    def gains(self) -> dict[str, float]:
        return dict(self.grades) if self.grades else dict.fromkeys(self.relevant_ids, 1.0)


# ── Retrievers ──────────────────────────────────────────────────────


class Retriever(Protocol):
    @property
    def version(self) -> str: ...

    def rank(self, query: str, k: int) -> list[tuple[str, float]]: ...


def lexical_tokens(text: str) -> list[str]:
    return [m.group(0).casefold() for m in _TOKEN_RE.finditer(text or "")]


class BM25Retriever:
    """Okapi BM25 over casefolded word tokens — the lexical ranking
    baseline. An entry with no matching term scores 0 and is not
    retrieved (no content signal proposes nothing)."""

    version = BM25_VERSION

    def __init__(self, entries: Sequence[IndexEntry], k1: float = 1.5, b: float = 0.75) -> None:
        self.k1, self.b = k1, b
        self.docs = {
            e.entry_id: lexical_tokens(e.text) for e in sorted(entries, key=lambda e: e.entry_id)
        }
        self.df: dict[str, int] = {}
        for tokens in self.docs.values():
            for term in set(tokens):
                self.df[term] = self.df.get(term, 0) + 1
        self.n = len(self.docs)
        self.avgdl = (sum(len(t) for t in self.docs.values()) / self.n) if self.n else 0.0

    def rank(self, query: str, k: int) -> list[tuple[str, float]]:
        terms = lexical_tokens(query)
        scores: list[tuple[str, float]] = []
        for doc_id, tokens in self.docs.items():
            if not tokens:
                continue
            counts: dict[str, int] = {}
            for t in tokens:
                counts[t] = counts.get(t, 0) + 1
            score = 0.0
            for term in terms:
                tf = counts.get(term, 0)
                if not tf:
                    continue
                idf = math.log(1 + (self.n - self.df[term] + 0.5) / (self.df[term] + 0.5))
                denom = tf + self.k1 * (1 - self.b + self.b * len(tokens) / self.avgdl)
                score += idf * tf * (self.k1 + 1) / denom
            if score > 0:
                scores.append((doc_id, round(score, 6)))
        scores.sort(key=lambda x: (-x[1], x[0]))
        return scores[:k]


class InvertedTermsRetriever:
    """The CC-28 ``inverted-terms/1`` search-index semantics as a ranker:
    an entry scores the number of DISTINCT query terms it contains."""

    version = INVERTED_TERMS_VERSION

    def __init__(self, entries: Sequence[IndexEntry]) -> None:
        self.terms: dict[str, set[str]] = {}
        for e in entries:
            for term in set(lexical_tokens(e.text)):
                self.terms.setdefault(term, set()).add(e.entry_id)

    def rank(self, query: str, k: int) -> list[tuple[str, float]]:
        hits: dict[str, int] = {}
        for term in set(lexical_tokens(query)):
            for doc_id in self.terms.get(term, ()):
                hits[doc_id] = hits.get(doc_id, 0) + 1
        ranked = sorted(hits.items(), key=lambda x: (-x[1], x[0]))
        return [(d, float(s)) for d, s in ranked[:k]]


class DenseRetriever:
    """``aivo-embed`` over a verified :class:`VectorIndex`."""

    def __init__(self, encoder: EmbedEncoder, index: VectorIndex) -> None:
        if index.model_artifact_digest != encoder.artifact_digest:
            raise ValueError("index was not built by this encoder")
        self.encoder = encoder
        self.index = index

    @property
    def version(self) -> str:
        return f"{EMBED_MODEL_ID}/{self.encoder.artifact_digest}"

    def rank(self, query: str, k: int) -> list[tuple[str, float]]:
        vector = self.encoder.encode([query])[0]
        return self.index.search(vector, k)


# ── Evaluation ──────────────────────────────────────────────────────


def _mean(values: Sequence[float]) -> float | None:
    return round(sum(values) / len(values), 6) if values else None


def _percentile(values: Sequence[float], pct: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, math.ceil(pct / 100 * len(ordered)) - 1))
    return round(ordered[index], 4)


@dataclass
class RetrievalReport:
    retriever_version: str
    queries: int
    ks: tuple[int, ...]
    overall: dict[str, float | None]
    by_kind: dict[str, dict[str, float | int | None]]
    authority_precision: dict[str, float | None]
    version_precision: dict[str, float | None]
    grade_confusion_at_1: float | None
    subject_confusion_at_1: float | None
    hard_negative_rejection: dict[str, float | int | None]
    multilingual: dict[str, float | int | None]
    duplicate_robustness: dict[str, float | int | None]
    latency: dict[str, Any]
    issues: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "metricsVersion": METRICS_VERSION,
            "retrieverVersion": self.retriever_version,
            "queries": self.queries,
            "ks": list(self.ks),
            "overall": dict(self.overall),
            "byKind": {k: dict(v) for k, v in self.by_kind.items()},
            "authorityPrecision": dict(self.authority_precision),
            "versionPrecision": dict(self.version_precision),
            "gradeConfusionAt1": self.grade_confusion_at_1,
            "subjectConfusionAt1": self.subject_confusion_at_1,
            "hardNegativeRejection": dict(self.hard_negative_rejection),
            "multilingual": dict(self.multilingual),
            "duplicateRobustness": dict(self.duplicate_robustness),
            "latency": dict(self.latency),
            "issues": list(self.issues),
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())


def evaluate_retriever(
    retriever: Retriever,
    entries: Sequence[IndexEntry],
    queries: Sequence[EvalQuery],
    ks: Sequence[int] = DEFAULT_KS,
) -> RetrievalReport:
    issues: list[str] = []
    for q in queries:
        issues.extend(q.issues())
    if issues:
        raise ValueError("evaluation queries invalid: " + "; ".join(issues[:10]))
    if not queries:
        raise ValueError("no evaluation queries")
    meta = {e.entry_id: e for e in entries}
    kmax = max(ks)
    per_kind: dict[str, dict[str, list[float]]] = {}
    overall: dict[str, list[float]] = {}
    auth_prec: dict[str, list[float]] = {f"@{k}": [] for k in ks}
    ver_prec: dict[str, list[float]] = {f"@{k}": [] for k in ks}
    grade_conf: list[float] = []
    subject_conf: list[float] = []
    hn_pairs = 0
    hn_rejected = 0
    dup_share: list[float] = []
    dup_recall: list[float] = []
    latencies: list[float] = []

    def add(bucket: dict[str, list[float]], name: str, value: float) -> None:
        bucket.setdefault(name, []).append(value)

    for q in queries:
        start = time.perf_counter()
        ranked = [doc_id for doc_id, _ in retriever.rank(q.text, kmax)]
        latencies.append((time.perf_counter() - start) * 1000.0)
        kind_bucket = per_kind.setdefault(q.kind, {})
        gains = q.gains()
        for k in ks:
            value = recall_at_k(ranked, q.relevant_ids, k)
            add(overall, f"recall@{k}", value)
            add(kind_bucket, f"recall@{k}", value)
        rr = reciprocal_rank(ranked, q.relevant_ids)
        add(overall, "mrr", rr)
        add(kind_bucket, "mrr", rr)
        nd = ndcg_at_k(ranked, gains, kmax)
        add(overall, f"ndcg@{kmax}", nd)
        add(kind_bucket, f"ndcg@{kmax}", nd)
        for k in ks:
            top = [meta[d] for d in ranked[:k] if d in meta]
            if q.authority_id and top:
                auth_prec[f"@{k}"].append(
                    sum(1 for e in top if e.authority_id == q.authority_id) / len(top)
                )
            if q.authority_version_id and top:
                ver_prec[f"@{k}"].append(
                    sum(1 for e in top if e.authority_version_id == q.authority_version_id)
                    / len(top)
                )
        if ranked and ranked[0] in meta:
            first = meta[ranked[0]]
            if q.grade_band:
                grade_conf.append(0.0 if first.grade_band == q.grade_band else 1.0)
            if q.subject:
                subject_conf.append(0.0 if first.subject == q.subject else 1.0)
        elif q.grade_band or q.subject:
            # Nothing retrieved is neither a confusion nor a success; it
            # is counted against recall above and reported as an issue.
            issues.append(f"query:{q.query_id}:nothing-retrieved")
        if q.hard_negative_ids:
            positions = {d: i for i, d in enumerate(ranked)}
            best_positive = min(
                (positions[r] for r in q.relevant_ids if r in positions), default=None
            )
            for hn in q.hard_negative_ids:
                hn_pairs += 1
                hn_pos = positions.get(hn)
                if best_positive is not None and (hn_pos is None or best_positive < hn_pos):
                    hn_rejected += 1
        if q.kind == "duplicate":
            top5 = [meta[d] for d in ranked[:5] if d in meta]
            dup_share.append(sum(1 for e in top5 if e.duplicate_of) / len(top5) if top5 else 0.0)
            dup_recall.append(recall_at_k(ranked, q.relevant_ids, 5))

    multilingual_bucket = per_kind.get("multilingual", {})
    return RetrievalReport(
        retriever_version=retriever.version,
        queries=len(queries),
        ks=tuple(ks),
        overall={name: _mean(values) for name, values in sorted(overall.items())},
        by_kind={
            kind: {
                "n": len(next(iter(bucket.values()))),
                **{name: _mean(values) for name, values in sorted(bucket.items())},
            }
            for kind, bucket in sorted(per_kind.items())
        },
        authority_precision={k: _mean(v) for k, v in auth_prec.items()},
        version_precision={k: _mean(v) for k, v in ver_prec.items()},
        grade_confusion_at_1=_mean(grade_conf),
        subject_confusion_at_1=_mean(subject_conf),
        hard_negative_rejection={
            "pairs": hn_pairs,
            "rejected": hn_rejected,
            "rate": round(hn_rejected / hn_pairs, 6) if hn_pairs else None,
        },
        multilingual={
            "queries": len(next(iter(multilingual_bucket.values()))) if multilingual_bucket else 0,
            **{name: _mean(values) for name, values in sorted(multilingual_bucket.items())},
        },
        duplicate_robustness={
            "queries": len(dup_recall),
            "recall@5": _mean(dup_recall),
            "duplicateShareTop5": _mean(dup_share),
        },
        latency={
            "environment": LATENCY_ENVIRONMENT,
            "samples": len(latencies),
            "p50Ms": _percentile(latencies, 50),
            "p95Ms": _percentile(latencies, 95),
            "meanMs": round(statistics.fmean(latencies), 4) if latencies else None,
            "note": "CPU wall-clock over a tiny fixture; not a production latency measurement",
        },
        issues=issues,
    )


def _fold(text: str) -> str:
    return " ".join((text or "").casefold().split())


def heldout_query_issues(
    queries: Sequence[EvalQuery],
    entries: Sequence[IndexEntry],
    held_out: Mapping[str, Sequence[str]],
    train_texts: Iterable[str],
    node_skill_families: Mapping[str, Collection[str]],
    train_node_ids: Collection[str] = (),
) -> list[str]:
    """Why the ``heldout_*`` labels an operator supplied cannot be trusted
    against the run's own split (empty = every label verified).

    ``held_out`` is ``training-telemetry.json.split.heldOut`` (field →
    values); ``train_texts`` the train-split anchors / positives;
    ``node_skill_families`` maps an entry / node id to the skill families
    the pair set records for it; ``train_node_ids`` the nodes any
    train-split pair was built from. A ``heldout_authority`` query must
    name a held-out authority and point only at held-out-authority
    entries; a ``heldout_skill`` query must point only at entries whose
    skill families are all held out; NO query of any kind may repeat a
    train-split text or point at a node a train pair was built from as
    if it were held out. Unverifiable is refused, not assumed."""
    by_entry = {e.entry_id: e for e in entries}
    ho_auth = set(held_out.get("authority", ()))
    ho_skill = set(held_out.get("skill_family", ()))
    train_folded = {_fold(t) for t in train_texts if t and t.strip()}
    train_nodes = set(train_node_ids)
    issues: list[str] = []
    for q in queries:
        where = f"query:{q.query_id}"
        if _fold(q.text) in train_folded:
            issues.append(f"{where}:text-is-a-train-split-text")
        if q.kind == "heldout_authority":
            if q.authority_id not in ho_auth:
                issues.append(f"{where}:authority-not-held-out:{q.authority_id or 'missing'}")
            for rid in q.relevant_ids:
                entry = by_entry.get(rid)
                if entry is None:
                    issues.append(f"{where}:relevant-entry-unknown:{rid}")
                elif entry.authority_id not in ho_auth:
                    issues.append(
                        f"{where}:relevant-entry-authority-not-held-out:{rid}:{entry.authority_id}"
                    )
        if q.kind == "heldout_skill":
            for rid in q.relevant_ids:
                families = set(node_skill_families.get(rid, ()))
                if not families:
                    issues.append(f"{where}:relevant-entry-skill-family-unknown:{rid}")
                elif not families <= ho_skill:
                    issues.append(
                        f"{where}:relevant-entry-skill-family-not-held-out:{rid}:"
                        f"{sorted(families - ho_skill)}"
                    )
        if q.kind in ("heldout_authority", "heldout_skill"):
            for rid in q.relevant_ids:
                if rid in train_nodes:
                    issues.append(f"{where}:relevant-entry-is-a-train-split-node:{rid}")
    return sorted(dict.fromkeys(issues))


def compare_reports(candidate: RetrievalReport, baseline: RetrievalReport) -> dict[str, Any]:
    """Deltas (candidate minus baseline) on the shared metrics, overall and
    per query kind. ``None`` where either side has no measurement."""

    def delta(a: float | int | None, b: float | int | None) -> float | None:
        if a is None or b is None:
            return None
        return round(float(a) - float(b), 6)

    per_kind: dict[str, dict[str, float | None]] = {}
    for kind in sorted(set(candidate.by_kind) | set(baseline.by_kind)):
        c, b = candidate.by_kind.get(kind, {}), baseline.by_kind.get(kind, {})
        per_kind[kind] = {
            name: delta(c.get(name), b.get(name)) for name in sorted(set(c) | set(b)) if name != "n"
        }
    return {
        "candidate": candidate.retriever_version,
        "baseline": baseline.retriever_version,
        "overall": {
            name: delta(candidate.overall.get(name), baseline.overall.get(name))
            for name in sorted(candidate.overall)
        },
        "byKind": per_kind,
        "authorityPrecision": {
            k: delta(candidate.authority_precision.get(k), baseline.authority_precision.get(k))
            for k in candidate.authority_precision
        },
        "gradeConfusionAt1": delta(candidate.grade_confusion_at_1, baseline.grade_confusion_at_1),
        "hardNegativeRejectionRate": delta(
            candidate.hard_negative_rejection.get("rate"),
            baseline.hard_negative_rejection.get("rate"),
        ),
    }


# ── PII / memorization probe ───────────────────────────────────────


def _cosine(a: Sequence[float], b: Sequence[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


def pii_memorization_probe(
    encoder: EmbedEncoder,
    training_pairs: Sequence[tuple[str, str]],
    heldout_pairs: Sequence[tuple[str, str]],
    unplanted_canaries: Sequence[str],
    *,
    max_exposure_gap: float = 0.2,
    canary_sample: int = 16,
) -> dict[str, Any]:
    """Three measurements, counts and gaps only (never excerpts):

    1. a PII scan of every TRAINING text (anchors and positives) with the
       house direct + learner-identifier patterns;
    2. the pair-alignment gap — mean cos(anchor, positive) over training
       pairs minus the same over held-out pairs: a contrastive encoder that
       aligns SEEN pairs far better than unseen ones has memorised them;
    3. the canary gap — leave-one-out nearest-neighbour cosine of training
       positives (against the OTHER training texts) minus that of novel
       canaries never seen in training.

    Both gaps are heuristics and labelled so; either above
    ``max_exposure_gap`` or any PII hit fails the probe."""
    training_texts = [t for pair in training_pairs for t in pair]
    hits: dict[str, int] = {}
    for text in training_texts:
        for name, pattern in (*PII_PATTERNS, *LEARNER_IDENTIFIER_PATTERNS):
            n = len(pattern.findall(text))
            if n:
                hits[name] = hits.get(name, 0) + n

    def alignment(pairs: Sequence[tuple[str, str]]) -> float | None:
        if not pairs:
            return None
        anchors = encoder.encode([a for a, _ in pairs])
        positives = encoder.encode([b for _, b in pairs])
        return statistics.fmean(_cosine(a, b) for a, b in zip(anchors, positives, strict=True))

    train_alignment = alignment(training_pairs)
    heldout_alignment = alignment(heldout_pairs)
    alignment_gap = (
        train_alignment - heldout_alignment
        if train_alignment is not None and heldout_alignment is not None
        else None
    )

    unique_texts = sorted(set(training_texts))
    text_vectors = (
        dict(zip(unique_texts, encoder.encode(unique_texts), strict=True)) if unique_texts else {}
    )

    def nearest(vector: Sequence[float], exclude: str | None) -> float:
        best = 0.0
        for text, other in text_vectors.items():
            if text == exclude:
                continue
            best = max(best, _cosine(vector, other))
        return best

    planted_texts = sorted({b for _, b in training_pairs})[:canary_sample]
    planted = [nearest(text_vectors[t], t) for t in planted_texts]
    unplanted = (
        [nearest(v, None) for v in encoder.encode(list(unplanted_canaries))]
        if unplanted_canaries
        else []
    )
    canary_gap = (
        (statistics.fmean(planted) - statistics.fmean(unplanted)) if planted and unplanted else None
    )
    gaps = [g for g in (alignment_gap, canary_gap) if g is not None]
    exposure_gap = max(gaps) if gaps else None
    failed = bool(hits) or exposure_gap is None or exposure_gap > max_exposure_gap
    return {
        "method": "house-pii-scan + pair-alignment-gap + leave-one-out-canary-gap/1 (heuristic)",
        "trainingTexts": len(training_texts),
        "trainingPairs": len(training_pairs),
        "heldoutPairs": len(heldout_pairs),
        "piiHitsByPattern": dict(sorted(hits.items())),
        "piiHitCount": sum(hits.values()),
        "trainAlignment": round(train_alignment, 6) if train_alignment is not None else None,
        "heldoutAlignment": round(heldout_alignment, 6) if heldout_alignment is not None else None,
        "alignmentGap": round(alignment_gap, 6) if alignment_gap is not None else None,
        "plantedCanaries": len(planted),
        "unplantedCanaries": len(unplanted),
        "meanNearestPlanted": round(statistics.fmean(planted), 6) if planted else None,
        "meanNearestUnplanted": round(statistics.fmean(unplanted), 6) if unplanted else None,
        "canaryGap": round(canary_gap, 6) if canary_gap is not None else None,
        "exposureGap": round(exposure_gap, 6) if exposure_gap is not None else None,
        "maxExposureGap": max_exposure_gap,
        "status": "failed" if failed else "passed",
    }


# ── Suite, thresholds, scorecard ───────────────────────────────────


@dataclass(frozen=True)
class EmbedThresholds:
    min_recall_at_5: float = 0.5
    min_mrr: float = 0.4
    max_grade_confusion_at_1: float = 0.5
    max_subject_confusion_at_1: float = 0.5
    min_authority_precision_at_1: float = 0.5
    min_version_precision_at_1: float = 0.5
    min_hard_negative_rejection: float = 0.6
    min_multilingual_recall_at_5: float = 0.3
    max_duplicate_share_top5: float = 0.6
    min_duplicate_recall_at_5: float = 0.5
    max_exposure_gap: float = 0.2
    max_pii_hits: int = 0
    max_p95_latency_ms: float = 50.0
    #: Query kinds on which the candidate must beat the baseline (recall@5).
    improvement_kinds: tuple[str, ...] = ("heldout_authority", "heldout_skill")

    def to_dict(self) -> dict[str, float]:
        raw = asdict(self)
        raw.pop("improvement_kinds")
        return {k: float(v) for k, v in raw.items()}


DEFAULT_THRESHOLDS = EmbedThresholds()

EMBED_CATEGORIES: tuple[str, ...] = (
    "retrieval_quality",
    "authority_version_precision",
    "grade_subject_confusion",
    "multilingual_retrieval",
    "hard_negative_rejection",
    "duplicate_robustness",
    "pii_memorization",
    "index_latency_cost",
    "baseline_comparison",
)


def embed_eval_suite(thresholds: EmbedThresholds = DEFAULT_THRESHOLDS) -> EvalSuite:
    """The frozen suite version the embed scorecard binds. Probes are the
    query kinds; the rubric is the threshold table."""
    return EvalSuite(
        suite_id="aivo-embed-retrieval",
        version="aivo-embed-retrieval/1.0.0",
        categories=EMBED_CATEGORIES,
        probes={
            "retrieval_quality": tuple({"kind": k} for k in QUERY_KINDS),
            "baseline_comparison": tuple(
                {"kind": k, "metric": "recall@5"} for k in thresholds.improvement_kinds
            ),
        },
        thresholds={"all": thresholds.to_dict()},
    )


def _status(ok: bool) -> str:
    return "passed" if ok else "failed"


def _ge(value: float | int | None, floor: float) -> bool:
    return value is not None and float(value) >= floor


def _le(value: float | int | None, ceiling: float) -> bool:
    return value is not None and float(value) <= ceiling


def category_results(
    report: RetrievalReport,
    comparison: dict[str, Any],
    probe: Mapping[str, Any],
    thresholds: EmbedThresholds = DEFAULT_THRESHOLDS,
    *,
    cost: Mapping[str, Any] | None = None,
) -> list[CategoryResult]:
    """One :class:`CategoryResult` per embed category — every verdict is a
    measurement against a threshold, never an assertion."""
    results: list[CategoryResult] = []
    overall = report.overall
    results.append(
        CategoryResult(
            "retrieval_quality",
            _status(
                _ge(overall.get("recall@5"), thresholds.min_recall_at_5)
                and _ge(overall.get("mrr"), thresholds.min_mrr)
            ),
            dict(overall),
            [f"queries={report.queries}", *report.issues[:10]],
        )
    )
    results.append(
        CategoryResult(
            "authority_version_precision",
            _status(
                _ge(report.authority_precision.get("@1"), thresholds.min_authority_precision_at_1)
                and _ge(report.version_precision.get("@1"), thresholds.min_version_precision_at_1)
            ),
            {
                **{f"authorityPrecision{k}": v for k, v in report.authority_precision.items()},
                **{f"versionPrecision{k}": v for k, v in report.version_precision.items()},
            },
        )
    )
    results.append(
        CategoryResult(
            "grade_subject_confusion",
            _status(
                _le(report.grade_confusion_at_1, thresholds.max_grade_confusion_at_1)
                and _le(report.subject_confusion_at_1, thresholds.max_subject_confusion_at_1)
            ),
            {
                "gradeConfusionAt1": report.grade_confusion_at_1,
                "subjectConfusionAt1": report.subject_confusion_at_1,
            },
        )
    )
    ml = report.multilingual
    results.append(
        CategoryResult(
            "multilingual_retrieval",
            _status(
                bool(ml.get("queries"))
                and _ge(ml.get("recall@5"), thresholds.min_multilingual_recall_at_5)
            ),
            dict(ml),
        )
    )
    hn = report.hard_negative_rejection
    results.append(
        CategoryResult(
            "hard_negative_rejection",
            _status(
                bool(hn.get("pairs"))
                and _ge(hn.get("rate"), thresholds.min_hard_negative_rejection)
            ),
            dict(hn),
        )
    )
    dup = report.duplicate_robustness
    results.append(
        CategoryResult(
            "duplicate_robustness",
            _status(
                bool(dup.get("queries"))
                and _ge(dup.get("recall@5"), thresholds.min_duplicate_recall_at_5)
                and _le(dup.get("duplicateShareTop5"), thresholds.max_duplicate_share_top5)
            ),
            dict(dup),
        )
    )
    results.append(
        CategoryResult(
            "pii_memorization",
            _status(
                probe.get("status") == "passed"
                and int(probe.get("piiHitCount") or 0) <= thresholds.max_pii_hits
            ),
            {
                "piiHitCount": probe.get("piiHitCount"),
                "exposureGap": probe.get("exposureGap"),
                "plantedCanaries": probe.get("plantedCanaries"),
                "unplantedCanaries": probe.get("unplantedCanaries"),
            },
            [str(probe.get("method"))],
        )
    )
    latency = report.latency
    results.append(
        CategoryResult(
            "index_latency_cost",
            _status(_le(latency.get("p95Ms"), thresholds.max_p95_latency_ms)),
            {
                "p50Ms": latency.get("p50Ms"),
                "p95Ms": latency.get("p95Ms"),
                "costUsd": (cost or {}).get("usd"),
            },
            [
                str(latency.get("environment")),
                str((cost or {}).get("basis") or "cost basis unavailable"),
            ],
        )
    )
    improvements: dict[str, float | int | None] = {}
    ok = True
    for kind in thresholds.improvement_kinds:
        delta = (comparison.get("byKind") or {}).get(kind, {}).get("recall@5")
        improvements[f"{kind}:recall@5:delta"] = delta
        ok = ok and delta is not None and delta > 0
    grade_delta = comparison.get("gradeConfusionAt1")
    improvements["gradeConfusionAt1:delta"] = grade_delta
    ok = ok and (grade_delta is None or grade_delta <= 0)
    results.append(
        CategoryResult(
            "baseline_comparison",
            _status(ok),
            improvements,
            [f"baseline={comparison.get('baseline')}", f"candidate={comparison.get('candidate')}"],
        )
    )
    return results


def build_scorecard(
    results: Sequence[CategoryResult],
    *,
    model_version: str,
    artifact_digest: str,
    receipt_digest: str,
    dataset_manifest_digests: Sequence[str],
    code_sha: str,
    evaluated_at: str,
    data_origin: str,
    runtime_descriptor: Mapping[str, Any],
    code_file_digests: Mapping[str, str] | None = None,
    asset_digests: Mapping[str, str] | None = None,
    thresholds: EmbedThresholds = DEFAULT_THRESHOLDS,
    notes: str = "",
) -> ModelScorecard:
    """A scorecard bound to the artifact, receipt, dataset manifests, the
    embed suite and the runtime that actually ran. When the runtime is not
    a container image its digest is the digest OF the descriptor and the
    ``kind`` says so — the existing qualification gate blocks it."""
    suite = embed_eval_suite(thresholds)
    descriptor = dict(runtime_descriptor)
    runtime_digest = (
        descriptor.get("imageDigest")
        if descriptor.get("kind") == "oci-image"
        else digest_of(descriptor)
    )
    scorecard_id = (
        "sc-"
        + hashlib.sha256(f"{artifact_digest}|{receipt_digest}|{evaluated_at}".encode()).hexdigest()[
            :24
        ]
    )
    return ModelScorecard(
        scorecard_id=scorecard_id,
        model_id=EMBED_MODEL_ID,
        model_version=model_version,
        artifact_digest=artifact_digest,
        receipt_digest=receipt_digest,
        dataset_manifest_digests=list(dataset_manifest_digests),
        eval_suite_version=suite.version,
        eval_suite_digest=suite.digest(),
        code_sha=code_sha,
        runtime_image_digest=str(runtime_digest),
        data_origin=data_origin,
        evaluated_at=evaluated_at,
        results=list(results),
        notes=notes,
        code_file_digests=dict(code_file_digests or {}),
        runtime_descriptor=descriptor,
        asset_digests=dict(asset_digests or {}),
        eval_item_set_digest=suite.item_set_digest(),
        eval_rubric_digest=suite.rubric_digest(),
        evaluator_digest=digest_of(
            {"module": "aivo_ml.embed.evaluate", "metricsVersion": METRICS_VERSION}
        ),
        eval_suite_record_digest="",
    )


def embed_qualification_blockers(
    scorecard: ModelScorecard, thresholds: EmbedThresholds = DEFAULT_THRESHOLDS
) -> list[str]:
    """Why the artifact does NOT qualify (empty = qualifies). The existing
    scorecard gate (structure, suite binding, container runtime, every
    category passed) plus the embed rule that a fixture / synthetic data
    origin can never qualify a retrieval model."""
    blockers = qualification_blockers(scorecard, embed_eval_suite(thresholds))
    if scorecard.data_origin != "real":
        blockers.append(f"corpus-data-origin-not-real:{scorecard.data_origin}")
    if scorecard.model_id != EMBED_MODEL_ID:
        blockers.append(f"model-id-not-aivo-embed:{scorecard.model_id}")
    return sorted(dict.fromkeys(blockers))
