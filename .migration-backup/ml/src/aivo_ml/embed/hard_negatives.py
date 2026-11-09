"""Deterministic hard-negative mining for ``aivo-embed`` (CC-31).

For every positive pair the miner proposes nodes a retriever is LIKELY to
confuse with the positive and that a curriculum expert would call wrong:

  * ``nearby_grade`` — same authority edition and subject, an adjacent
    grade band, a different concept;
  * ``same_label_different_depth`` — a near-identical label at another
    depth of the hierarchy (a strand heading vs. a leaf standard);
  * ``wrong_authority`` — the same concept published by ANOTHER authority
    (cross-jurisdiction collapse is the failure this guards);
  * ``wrong_version`` — the same code in another EDITION of the same
    authority (superseded / successor);
  * ``prerequisite_vs_target`` — a prerequisite of the target, or a node
    the target is a prerequisite of (also the ``prerequisite`` /
    ``progression`` crosswalk relations CC-26 records);
  * ``multilingual_false_friend`` — a node in another language whose
    surface form overlaps the positive's but whose concept differs.

Everything is derived from the node set (CC-12 graph shape + CC-26
records + fixtures) by sorted iteration and a stable score; no RNG, so
two runs over the same inputs mine byte-identical negatives. The policy
(kinds, per-pair cap, in-batch negatives, seed) is content-addressed
and recorded in the training receipt.

A negative enters the contrastive loss exactly like a positive does, so
it is bound to its source card / version / digest, rights source,
classification, family and release purpose, and the miner applies the
same ``use`` check (:func:`aivo_ml.embed.pairs.node_use_blockers`) a
positive gets: reference-only, undecided, wrong-family or malformed
nodes are refused (recorded in the :class:`MiningReport`, never
silently used).

That binding is VERIFIED, not declared: mining for ``train`` requires a
:class:`aivo_ml.embed.pairs.ReleaseBinding` built from the verified
release, and a node whose card row (id / version / digest / rights
source / classification) is not the manifest's, whose id the release
never carried, or whose surface text the release never carried for it,
is refused by name — the nodes file only says WHICH released node is a
candidate. The trainer re-checks every negative it is handed against the
same binding.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field, replace
from typing import Any

from aivo_ml.corpus.release_families import digest_of
from aivo_ml.embed.pairs import (
    CLASSIFICATION_USES,
    CROSSWALK_NEGATIVE_RELATIONS,
    FAMILY_USES,
    PAIR_USES,
    USE_RELEASE_PURPOSES,
    CurriculumNode,
    EmbedPair,
    PairSetRefused,
    ReleaseBinding,
    node_use_blockers,
)

HARD_NEGATIVES_VERSION = "1.2.0"
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")

HARD_NEGATIVE_KINDS: tuple[str, ...] = (
    "nearby_grade",
    "same_label_different_depth",
    "wrong_authority",
    "wrong_version",
    "prerequisite_vs_target",
    "multilingual_false_friend",
)

#: Age-anchored grade index (CC-26 ``_BAND_ORDER``). A composite band such
#: as ``3-5`` is the SPAN of its endpoints; the distance between two bands
#: is the gap between their spans (0 when they overlap, 1 when adjacent).
GRADE_INDEX: dict[str, int] = {
    name: i
    for i, name in enumerate(
        ("PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT")
    )
}


def grade_span(band: str) -> tuple[int, int] | None:
    """``(low, high)`` grade indexes of a native band label, or ``None``
    for a label the age-anchored table does not know."""
    if band in GRADE_INDEX:
        return GRADE_INDEX[band], GRADE_INDEX[band]
    low, sep, high = (band or "").partition("-")
    if sep and low in GRADE_INDEX and high in GRADE_INDEX and GRADE_INDEX[low] <= GRADE_INDEX[high]:
        return GRADE_INDEX[low], GRADE_INDEX[high]
    return None


_STEM_RE = re.compile(r"[^\W\d_]{3,}", re.UNICODE)
_STOP = frozenset(
    {
        "the",
        "and",
        "for",
        "with",
        "that",
        "this",
        "from",
        "into",
        "les",
        "des",
        "une",
        "los",
        "las",
        "del",
        "con",
        "por",
        "para",
        "und",
        "der",
        "die",
        "das",
    }
)


def stems(text: str) -> frozenset[str]:
    """Casefolded 4-character stems (the CC-26 lexical signal), stopwords
    removed — the surface form false friends share."""
    return frozenset(
        w[:4]
        for w in (m.group(0).casefold() for m in _STEM_RE.finditer(text or ""))
        if w not in _STOP
    )


def jaccard(a: frozenset[str], b: frozenset[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def grade_distance(a: str, b: str) -> int | None:
    """Gap between two bands' spans: 0 = same / overlapping, 1 = adjacent;
    ``None`` when either band is unknown (an unknown band is never
    'nearby')."""
    span_a, span_b = grade_span(a), grade_span(b)
    if span_a is None or span_b is None:
        return None
    return max(0, max(span_a[0], span_b[0]) - min(span_a[1], span_b[1]))


@dataclass(frozen=True)
class HardNegativePolicy:
    per_pair: int = 4
    kinds: tuple[str, ...] = HARD_NEGATIVE_KINDS
    in_batch_negatives: bool = True
    #: Minimum surface overlap for a false friend / same-label negative.
    false_friend_min_overlap: float = 0.1
    same_label_min_overlap: float = 0.4
    seed: int = 20260901

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.per_pair <= 0:
            issues.append("per_pair must be positive")
        unknown = [k for k in self.kinds if k not in HARD_NEGATIVE_KINDS]
        if unknown:
            issues.append(f"unknown hard-negative kinds: {unknown}")
        if not self.kinds:
            issues.append("at least one hard-negative kind is required")
        for name in ("false_friend_min_overlap", "same_label_min_overlap"):
            value = getattr(self, name)
            if not 0 < value <= 1:
                issues.append(f"{name} must be in (0, 1]")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {**asdict(self), "version": HARD_NEGATIVES_VERSION}

    def digest(self) -> str:
        return digest_of(self.to_dict())


DEFAULT_POLICY = HardNegativePolicy()


@dataclass(frozen=True)
class HardNegative:
    """One mined negative, bound to its source / version / rights exactly
    like a positive. ``skill_family`` and ``template_family`` are the
    split-group keys the trainer uses to keep a held-out group out of the
    loss (derived the same way :func:`aivo_ml.embed.pairs.build_positive_pairs`
    derives them for a pair: declared family, else concept, else node)."""

    pair_id: str
    kind: str
    negative_node_id: str
    text: str
    language: str
    authority_id: str
    authority_version_id: str
    grade_band: str
    subject: str
    reason: str
    score: float
    source_card_id: str = ""
    source_card_version: str = ""
    source_card_digest: str = ""
    rights_source_id: str = ""
    classification: str = ""
    family: str = ""
    release_purpose: str = ""
    skill_family: str = ""
    template_family: str = ""
    #: The verified release the node and its text were bound to.
    release_id: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> HardNegative:
        return cls(**{k: v for k, v in raw.items() if k in cls.__dataclass_fields__})

    def group_keys(self) -> dict[str, str]:
        """The split-group values of this negative, by field name (matches
        ``aivo_ml.embed.trainer.SPLIT_GROUP_FIELDS``)."""
        return {
            "source_card": self.source_card_id,
            "authority": self.authority_id,
            "skill_family": self.skill_family,
            "template_family": self.template_family,
        }


def hard_negative_use_blockers(neg: HardNegative, use: str = "train") -> list[str]:
    """Why ``neg`` may NOT enter the loss for ``use`` (empty = permitted).
    The same rules :func:`aivo_ml.embed.pairs.use_blockers` applies to a
    positive, re-derived from the binding the negative carries — so a
    negative built outside the miner (or with a stripped binding) is
    refused by name."""
    where = f"negative:{neg.pair_id}:{neg.negative_node_id}"
    if use not in PAIR_USES:
        return [f"{where}:unknown-use:{use}"]
    blockers: list[str] = []
    if not (neg.text or "").strip():
        blockers.append(f"{where}:empty-text")
    for name in ("source_card_id", "source_card_version", "rights_source_id", "authority_id"):
        if not str(getattr(neg, name) or "").strip():
            blockers.append(f"{where}:missing:{name}")
    if not _DIGEST_RE.match(neg.source_card_digest or ""):
        blockers.append(f"{where}:invalid:source_card_digest")
    if neg.family and use not in FAMILY_USES.get(neg.family, ()):
        blockers.append(f"{where}:family-{neg.family}-not-permitted-for-{use}")
    if neg.release_purpose and neg.release_purpose not in USE_RELEASE_PURPOSES[use]:
        blockers.append(f"{where}:release-purpose-{neg.release_purpose}-lacks-{use}-purpose")
    if use not in CLASSIFICATION_USES.get(neg.classification, ()):
        if neg.classification == "REFERENCE_OR_RAG_ONLY" and use == "train":
            blockers.append(f"{where}:reference-only-content-refused-for-training")
        else:
            blockers.append(
                f"{where}:classification-{neg.classification or 'missing'}-not-permitted-for-{use}"
            )
    return blockers


def hard_negative_release_issues(neg: HardNegative, binding: ReleaseBinding) -> list[str]:
    """Why ``neg`` is NOT bound to the verified release (empty = it is):
    its card row must be the manifest's (id / version / digest / rights /
    classification), its node must be one the release carries under that
    card with that authority / edition / language, and its TEXT must be
    one the release carries for that node. A negative built from a node
    the release never saw — or from a released node with altered text —
    is refused by name."""
    where = f"negative:{neg.pair_id}:{neg.negative_node_id}"
    issues = binding.release_issues(where, neg.release_id, neg.family, neg.release_purpose)
    issues.extend(
        binding.card_issues(
            where,
            neg.source_card_id,
            neg.source_card_version,
            neg.source_card_digest,
            neg.rights_source_id,
            neg.classification,
        )
    )
    issues.extend(
        binding.node_issues(
            where,
            neg.negative_node_id,
            neg.text,
            authority_id=neg.authority_id,
            authority_version_id=neg.authority_version_id,
            language=neg.language,
            source_card_id=neg.source_card_id,
            source_card_version=neg.source_card_version,
        )
    )
    return issues


def node_release_issues(node: CurriculumNode, binding: ReleaseBinding) -> list[str]:
    """The same binding check for a candidate node BEFORE it becomes a
    negative (its surface is the text a negative would carry)."""
    where = f"node:{node.node_id}"
    # A nodes file cannot know the release id (the miner stamps it on the
    # negative); a declared family / purpose must still be the release's.
    release_id = node.release_id or binding.release_ids[0]
    issues = binding.release_issues(where, release_id, node.family, node.release_purpose)
    issues.extend(
        binding.card_issues(
            where,
            node.source_card_id,
            node.source_card_version,
            node.source_card_digest,
            node.rights_source_id,
            node.classification,
        )
    )
    issues.extend(
        binding.node_issues(
            where,
            node.node_id,
            node.surface,
            authority_id=node.authority_id,
            authority_version_id=node.authority_version_id,
            language=node.language,
            source_card_id=node.source_card_id,
            source_card_version=node.source_card_version,
        )
    )
    return issues


@dataclass
class MiningReport:
    policy_digest: str
    use: str = "train"
    pairs: int = 0
    negatives: int = 0
    by_kind: dict[str, int] = field(default_factory=dict)
    pairs_without_negatives: list[str] = field(default_factory=list)
    #: Nodes the ``use`` check refused as negative material, with the codes.
    refused_nodes: dict[str, list[str]] = field(default_factory=dict)
    #: Total node count offered to the miner (refused ones included).
    nodes_offered: int = 0
    #: The verified release every emitted negative is bound to ("" = unbound,
    #: which the trainer refuses).
    release_id: str = ""
    #: Nodes refused BECAUSE they are not the release's (a subset of
    #: ``refused_nodes``, counted separately so the plan shows it).
    nodes_refused_unreleased: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "version": HARD_NEGATIVES_VERSION,
            "policyDigest": self.policy_digest,
            "use": self.use,
            "releaseId": self.release_id or None,
            "boundToVerifiedRelease": bool(self.release_id),
            "textSource": "verified-release-records" if self.release_id else "unbound",
            "nodesRefusedUnreleased": self.nodes_refused_unreleased,
            "pairs": self.pairs,
            "negatives": self.negatives,
            "byKind": dict(sorted(self.by_kind.items())),
            "pairsWithoutNegatives": list(self.pairs_without_negatives),
            "nodesOffered": self.nodes_offered,
            "nodesEligible": self.nodes_offered - len(self.refused_nodes),
            "refusedNodes": {k: list(v) for k, v in sorted(self.refused_nodes.items())},
            "refusedNodeCount": len(self.refused_nodes),
        }


def _candidate(
    pair: EmbedPair,
    kind: str,
    node: CurriculumNode,
    reason: str,
    score: float,
    release_id: str = "",
) -> HardNegative:
    return HardNegative(
        pair_id=pair.pair_id,
        kind=kind,
        negative_node_id=node.node_id,
        text=node.surface,
        language=node.language,
        authority_id=node.authority_id,
        authority_version_id=node.authority_version_id,
        grade_band=node.grade_band,
        subject=node.subject,
        reason=reason,
        score=round(score, 4),
        source_card_id=node.source_card_id,
        source_card_version=node.source_card_version,
        source_card_digest=node.source_card_digest,
        rights_source_id=node.rights_source_id,
        classification=node.classification,
        family=node.family,
        release_purpose=node.release_purpose,
        skill_family=node.skill_family or node.concept_id or node.node_id,
        template_family=node.template_family,
        release_id=release_id or node.release_id,
    )


def _crosswalk_negative_ids(crosswalks: Iterable[Mapping[str, Any]]) -> dict[str, set[str]]:
    """``standardId → {standardId}`` for CC-26 ``prerequisite`` /
    ``progression`` mappings that are reviewed_approved (a candidate
    asserts nothing, not even a negative)."""
    out: dict[str, set[str]] = {}
    for raw in crosswalks:
        if raw.get("status") != "reviewed_approved":
            continue
        if raw.get("relation") not in CROSSWALK_NEGATIVE_RELATIONS:
            continue
        s = str((raw.get("source") or {}).get("standardId") or "")
        t = str((raw.get("target") or {}).get("standardId") or "")
        if s and t:
            out.setdefault(s, set()).add(t)
            out.setdefault(t, set()).add(s)
    return out


def mine_hard_negatives(
    pairs: Sequence[EmbedPair],
    nodes: Iterable[CurriculumNode],
    policy: HardNegativePolicy = DEFAULT_POLICY,
    crosswalks: Iterable[Mapping[str, Any]] = (),
    *,
    use: str = "train",
    binding: ReleaseBinding | None = None,
) -> tuple[list[HardNegative], MiningReport]:
    """Up to ``policy.per_pair`` negatives per pair PER KIND, ranked by a
    stable score then node id. Deterministic by construction. Only nodes
    that pass the ``use`` check AND the release binding become negatives;
    the rest are recorded as refused with their codes (a pair's own
    target / anchor may still be looked up when refused — it is never
    emitted as a negative). Mining for ``train`` without a verified
    release binding is refused outright: text that would enter the loss
    must be released text."""
    problems = policy.validate()
    if problems:
        raise ValueError("hard-negative policy invalid: " + "; ".join(problems))
    if use not in PAIR_USES:
        raise ValueError(f"unknown use: {use}")
    if use == "train" and binding is None:
        raise PairSetRefused(["hard-negatives-for-training-require-a-verified-release-binding"])
    if binding is not None and len(binding.releases) != 1:
        raise PairSetRefused(
            [
                "hard-negatives-require-exactly-one-pair-release-binding:"
                + ",".join(binding.release_ids)
            ]
        )
    all_nodes = {n.node_id: n for n in sorted(nodes, key=lambda n: n.node_id)}
    report = MiningReport(policy_digest=policy.digest(), use=use, pairs=len(pairs))
    report.nodes_offered = len(all_nodes)
    if binding is not None:
        report.release_id = binding.release_ids[0]
    by_id: dict[str, CurriculumNode] = {}
    for node_id, node in all_nodes.items():
        blockers = node_use_blockers(node, use)
        if binding is not None:
            unreleased = node_release_issues(node, binding)
            if unreleased:
                report.nodes_refused_unreleased += 1
                blockers.extend(unreleased)
        if blockers:
            report.refused_nodes[node_id] = blockers
        else:
            by_id[node_id] = node
    ordered = list(by_id.values())
    prereq_links = _crosswalk_negative_ids(crosswalks)
    out: list[HardNegative] = []
    bound_release = report.release_id

    for pair in sorted(pairs, key=lambda p: p.pair_id):
        target = all_nodes.get(pair.positive_node_id)
        anchor = all_nodes.get(pair.anchor_node_id)
        if target is None:
            report.pairs_without_negatives.append(pair.pair_id)
            continue
        excluded = {pair.positive_node_id, pair.anchor_node_id}
        t_stems = stems(target.surface)
        t_label = stems(target.label)
        found: list[HardNegative] = []
        for kind in policy.kinds:
            candidates: list[HardNegative] = []
            for node in ordered:
                if node.node_id in excluded:
                    continue
                same_concept = bool(target.concept_id) and node.concept_id == target.concept_id
                if kind == "nearby_grade":
                    dist = grade_distance(node.grade_band, target.grade_band)
                    if (
                        node.authority_version_id == target.authority_version_id
                        and node.subject == target.subject
                        and dist is not None
                        and 0 < dist <= 1
                        and not same_concept
                    ):
                        candidates.append(
                            _candidate(
                                pair,
                                kind,
                                node,
                                f"grade band {node.grade_band} is {dist} step(s) from {target.grade_band}",
                                1.0 / dist + jaccard(stems(node.surface), t_stems),
                            )
                        )
                elif kind == "same_label_different_depth":
                    overlap = jaccard(stems(node.label), t_label)
                    if (
                        node.depth != target.depth
                        and overlap >= policy.same_label_min_overlap
                        and not same_concept
                    ):
                        candidates.append(
                            _candidate(
                                pair,
                                kind,
                                node,
                                f"label overlap {overlap:.2f} at depth {node.depth} vs {target.depth}",
                                overlap,
                            )
                        )
                elif kind == "wrong_authority":
                    if node.authority_id != target.authority_id and (
                        same_concept
                        or jaccard(stems(node.surface), t_stems) >= policy.same_label_min_overlap
                    ):
                        candidates.append(
                            _candidate(
                                pair,
                                kind,
                                node,
                                f"same concept under authority {node.authority_id}, not {target.authority_id}",
                                1.0 if same_concept else jaccard(stems(node.surface), t_stems),
                            )
                        )
                elif kind == "wrong_version":
                    if (
                        node.authority_id == target.authority_id
                        and node.authority_version_id != target.authority_version_id
                        and (node.code == target.code or same_concept)
                    ):
                        candidates.append(
                            _candidate(
                                pair,
                                kind,
                                node,
                                f"edition {node.authority_version_id} is not the pinned {target.authority_version_id}",
                                1.0,
                            )
                        )
                elif kind == "prerequisite_vs_target":
                    linked = (
                        node.node_id in target.prerequisite_ids
                        or target.node_id in node.prerequisite_ids
                        or node.node_id in prereq_links.get(target.node_id, set())
                    )
                    if linked and not same_concept:
                        candidates.append(
                            _candidate(
                                pair,
                                kind,
                                node,
                                "prerequisite / progression neighbour of the target, not the target",
                                1.0,
                            )
                        )
                elif kind == "multilingual_false_friend":
                    # Labels, not whole surfaces: a false friend is a short
                    # shared surface form ("rect…" in rectas / rectangles),
                    # which a long objective text would dilute to nothing.
                    overlap = jaccard(stems(node.label), t_label)
                    if (
                        node.language != target.language
                        and not same_concept
                        and overlap >= policy.false_friend_min_overlap
                    ):
                        candidates.append(
                            _candidate(
                                pair,
                                kind,
                                node,
                                f"surface overlap {overlap:.2f} across {node.language}/{target.language} with a different concept",
                                overlap,
                            )
                        )
            candidates.sort(key=lambda c: (-c.score, c.negative_node_id))
            for c in candidates[: policy.per_pair]:
                if c.negative_node_id in excluded:
                    continue
                excluded.add(c.negative_node_id)
                # the negative is bound to the release it was verified against
                found.append(replace(c, release_id=bound_release) if bound_release else c)
        if anchor is not None and anchor.node_id != target.node_id:
            # The anchor itself is never a negative of its own pair.
            found = [f for f in found if f.negative_node_id != anchor.node_id]
        if not found:
            report.pairs_without_negatives.append(pair.pair_id)
        for neg in found:
            report.by_kind[neg.kind] = report.by_kind.get(neg.kind, 0) + 1
        out.extend(found)
    report.negatives = len(out)
    return out, report
