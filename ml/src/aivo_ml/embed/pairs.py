"""Embedding pairs for ``aivo-embed`` (CC-31): the contract and the loaders.

Every pair the trainer, the index builder or the evaluator sees is BOUND
to a source card (id, exact version, card digest), a rights source, a
release (id, purpose, family) and the source-card CLASSIFICATION the
release manifest recorded for that card. From those facts the pair's
``allowed_uses`` are derived, never declared:

  * ``TRAINING_CANDIDATE`` content from a released ``aivo_embed_pairs``
    manifest may be used for ``train``, ``index`` and ``eval``;
  * ``REFERENCE_OR_RAG_ONLY`` content (a released
    ``curriculum_reference_graph``) may be used for its approved RETRIEVAL
    purpose only — ``index`` and ``eval`` — and is refused for ``train``,
    so reference-only text never enters weights;
  * anything else (an evaluation-only suite, an undecided or rejected card,
    an SFT/KT/policy family) is refused for every use.

Positive pairs come from reviewed standards, skill-graph nodes, learning
objectives, approved explanations and CC-26 crosswalk relations that are
``reviewed_approved`` with a learner-facing relation; a crosswalk
``candidate`` is refused, and so is a node that was translated without a
review (language and authority metadata are preserved verbatim, never
re-labelled).

The loaders read ONLY through CC-28's own verification: the release
receipt signature, every shard re-hashed against the manifest and the
receipt, and the record index (which carries the split assignments) —
a corrupted shard, a forged receipt or an unapproved release loads
nothing. A record whose positive card is absent from the manifest's
``sourceRefs``, or that is missing from the record index, is refused —
never defaulted to a classification or a split.

:class:`ReleaseBinding` is the verified release seen as a set of FACTS
(card rows with digest / rights / classification; released nodes with
their authority, language and released texts). Hard negatives, index
entries and anything else that would put text in front of the model are
checked against it: a node from a card the release does not name, a
forged digest, a self-declared classification, or a text the release
never carried is refused by name. The nodes file an operator supplies
only says WHICH released node is a candidate — it never supplies text.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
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
from aivo_ml.corpus.source_cards import SOURCE_CARD_CLASSIFICATIONS
from aivo_ml.receipts import SigningKeyring

EMBED_PAIRS_VERSION = "1.1.0"

EMBED_PAIR_FAMILY = "aivo_embed_pairs"
REFERENCE_FAMILY = "curriculum_reference_graph"

#: What a pair (or a reference node) may be used for.
PAIR_USES: tuple[str, ...] = ("train", "index", "eval")

#: Source-card classification → the uses it permits. A classification
#: absent here permits NOTHING (fail closed).
CLASSIFICATION_USES: dict[str, tuple[str, ...]] = {
    "TRAINING_CANDIDATE": ("train", "index", "eval"),
    "REFERENCE_OR_RAG_ONLY": ("index", "eval"),
}

#: Release family → the uses its records may feed. The embed-pair family
#: carries the ``model_training`` purpose; the reference graph carries
#: ``reference_retrieval`` and can therefore only be indexed / evaluated.
FAMILY_USES: dict[str, tuple[str, ...]] = {
    EMBED_PAIR_FAMILY: ("train", "index", "eval"),
    REFERENCE_FAMILY: ("index", "eval"),
}

#: Release purposes (CC-28 ``releasePurpose``) that carry the retrieval
#: purpose for a given use.
USE_RELEASE_PURPOSES: dict[str, tuple[str, ...]] = {
    "train": ("model_training",),
    "index": ("model_training", "reference_retrieval"),
    "eval": ("model_training", "reference_retrieval"),
}

RELATION_KINDS: tuple[str, ...] = (
    "standard_objective",
    "skill_graph_node",
    "learning_objective",
    "approved_explanation",
    "crosswalk_relation",
)

NODE_KINDS: tuple[str, ...] = ("standard", "skill", "objective", "explanation")
REVIEWED_NODE_STATUSES: tuple[str, ...] = ("reviewed", "approved")

#: CC-26 vocabulary mirrored on purpose (``curriculum_svc.crosswalks``):
#: only a ``reviewed_approved`` record with a LEARNER-FACING relation is a
#: positive pair; ``prerequisite`` / ``progression`` mappings are
#: hard-negative material, and a ``candidate`` is refused outright.
REVIEWED_CROSSWALK_STATUS = "reviewed_approved"
LEARNER_FACING_RELATIONS: tuple[str, ...] = ("equivalent", "broader", "narrower")
CROSSWALK_NEGATIVE_RELATIONS: tuple[str, ...] = ("prerequisite", "progression")

_LANGUAGE_RE = re.compile(r"^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$")
_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:@#+/-]{0,199}$")


class PairSetRefused(ValueError):
    """Fail-closed refusal; carries the full issue list."""

    def __init__(self, issues: Sequence[str]):
        super().__init__("pair set refused: " + "; ".join(issues))
        self.issues = list(issues)


def _sha(text: str) -> str:
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


# ── Curriculum nodes (CC-12 authority graph / CC-28 reference records) ─


@dataclass(frozen=True)
class CurriculumNode:
    """One reviewed curriculum node with its authority, version and
    language metadata preserved verbatim.

    Shape mirrors the CC-12 graph (authority + edition), the CC-26
    ``StandardRef`` (code, label, subject, native grade band, language)
    and the CC-28 ``curriculum_reference_graph`` record (``nodeId``,
    ``parentNodeId``, ``label``, ``objectiveText``) plus the rights
    binding every released record carries."""

    node_id: str
    node_kind: str
    authority_id: str
    authority_version_id: str
    jurisdiction: str
    language: str
    subject: str
    grade_band: str
    code: str
    label: str
    text: str
    source_card_id: str
    source_card_version: str
    source_card_digest: str
    rights_source_id: str
    classification: str
    review_status: str = "reviewed"
    parent_node_id: str | None = None
    depth: int = 0
    prerequisite_ids: tuple[str, ...] = ()
    #: For skill / objective / explanation nodes: the reviewed standard they
    #: align to (a skill-graph alignment or an approved explanation target).
    aligned_node_id: str | None = None
    #: A stable concept key shared by translations / editions of the same
    #: idea; two nodes with different concepts and similar surface forms are
    #: false friends.
    concept_id: str = ""
    skill_family: str = ""
    template_family: str = ""
    #: Set when the text was produced by translation; such a node is only
    #: usable once a reviewer confirmed the translation.
    derived_by_translation: bool = False
    translation_reviewed: bool = False
    release_id: str = ""
    release_purpose: str = ""
    family: str = ""
    #: A released near-duplicate distractor names the node it paraphrases.
    duplicate_of: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> CurriculumNode:
        fields = {
            k: (tuple(v) if k == "prerequisite_ids" else v)
            for k, v in raw.items()
            if k in cls.__dataclass_fields__
        }
        return cls(**fields)  # type: ignore[arg-type]

    def issues(self) -> list[str]:
        out: list[str] = []
        where = f"node:{self.node_id}"
        if not _ID_RE.match(self.node_id or ""):
            out.append(f"{where}:invalid-node-id")
        if self.node_kind not in NODE_KINDS:
            out.append(f"{where}:unknown-node-kind:{self.node_kind}")
        for name in ("authority_id", "authority_version_id", "jurisdiction", "subject"):
            if not str(getattr(self, name) or "").strip():
                out.append(f"{where}:missing:{name}")
        if not _LANGUAGE_RE.match(self.language or ""):
            out.append(f"{where}:language-missing-or-invalid:{self.language!r}")
        if not (self.label or "").strip() and not (self.text or "").strip():
            out.append(f"{where}:no-text")
        for name in ("source_card_id", "source_card_version", "rights_source_id"):
            if not str(getattr(self, name) or "").strip():
                out.append(f"{where}:missing:{name}")
        if not re.match(r"^sha256:[0-9a-f]{64}$", self.source_card_digest or ""):
            out.append(f"{where}:invalid:source_card_digest")
        if self.classification not in SOURCE_CARD_CLASSIFICATIONS:
            out.append(f"{where}:classification-unknown:{self.classification!r}")
        if self.review_status not in REVIEWED_NODE_STATUSES:
            out.append(f"{where}:not-reviewed:{self.review_status}")
        if self.derived_by_translation and not self.translation_reviewed:
            out.append(f"{where}:translated-derivative-not-reviewed")
        return out

    @property
    def allowed_uses(self) -> tuple[str, ...]:
        uses = set(CLASSIFICATION_USES.get(self.classification, ()))
        if self.family:
            uses &= set(FAMILY_USES.get(self.family, ()))
        return tuple(u for u in PAIR_USES if u in uses)

    @property
    def surface(self) -> str:
        """The text a retriever sees for this node: code + label + objective."""
        parts = [p for p in (self.code, self.label, self.text) if p and p.strip()]
        return " — ".join(parts)


# ── Pairs ───────────────────────────────────────────────────────────


@dataclass(frozen=True)
class EmbedPair:
    """One (anchor, positive) pair, bound to source / version / rights on
    BOTH sides, with language and authority metadata preserved."""

    pair_id: str
    relation_kind: str
    anchor: str
    positive: str
    anchor_node_id: str
    positive_node_id: str
    language: str
    positive_language: str
    authority_id: str
    authority_version_id: str
    positive_authority_id: str
    positive_authority_version_id: str
    subject: str
    grade_band: str
    skill_family: str
    template_family: str
    source_card_id: str
    source_card_version: str
    source_card_digest: str
    rights_source_id: str
    classification: str
    positive_source_card_id: str
    positive_source_card_version: str
    positive_classification: str
    family: str
    release_id: str
    release_purpose: str
    split: str = "train"
    crosswalk_status: str | None = None
    crosswalk_relation: str | None = None
    data_origin: str = "synthetic"
    #: The retrieval surface (code — label — objective) of each node as the
    #: release carries it, so a hard negative or an index entry built from
    #: that node can be verified as RELEASED text.
    anchor_surface: str = ""
    positive_surface: str = ""
    #: The positive node's own skill family (the anchor's is ``skill_family``);
    #: both sides take part in the disjoint split.
    positive_skill_family: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> EmbedPair:
        return cls(**{k: v for k, v in raw.items() if k in cls.__dataclass_fields__})

    @property
    def content_sha256(self) -> str:
        return _sha(json.dumps([self.anchor, self.positive], ensure_ascii=False))

    @property
    def allowed_uses(self) -> tuple[str, ...]:
        """Derived, never declared: the INTERSECTION of what the anchor's
        classification, the positive's classification and the release
        family permit."""
        uses = set(CLASSIFICATION_USES.get(self.classification, ()))
        uses &= set(CLASSIFICATION_USES.get(self.positive_classification, ()))
        uses &= set(FAMILY_USES.get(self.family, ()))
        return tuple(u for u in PAIR_USES if u in uses)

    def issues(self) -> list[str]:
        out: list[str] = []
        where = f"pair:{self.pair_id}"
        if not _ID_RE.match(self.pair_id or ""):
            out.append(f"{where}:invalid-pair-id")
        if self.relation_kind not in RELATION_KINDS:
            out.append(f"{where}:unknown-relation-kind:{self.relation_kind}")
        if not (self.anchor or "").strip():
            out.append(f"{where}:empty-anchor")
        if not (self.positive or "").strip():
            out.append(f"{where}:empty-positive")
        if (self.anchor or "").strip() and self.anchor.strip() == (self.positive or "").strip():
            out.append(f"{where}:anchor-equals-positive")
        for name in ("language", "positive_language"):
            if not _LANGUAGE_RE.match(str(getattr(self, name) or "")):
                out.append(f"{where}:language-missing-or-invalid:{name}")
        for name in (
            "authority_id",
            "authority_version_id",
            "positive_authority_id",
            "positive_authority_version_id",
            "subject",
            "grade_band",
            "source_card_id",
            "source_card_version",
            "rights_source_id",
            "positive_source_card_id",
            "positive_source_card_version",
            "release_id",
            "release_purpose",
        ):
            if not str(getattr(self, name) or "").strip():
                out.append(f"{where}:missing:{name}")
        if not re.match(r"^sha256:[0-9a-f]{64}$", self.source_card_digest or ""):
            out.append(f"{where}:invalid:source_card_digest")
        for name in ("classification", "positive_classification"):
            value = getattr(self, name)
            if value not in SOURCE_CARD_CLASSIFICATIONS:
                out.append(f"{where}:classification-unknown:{name}:{value!r}")
            elif value not in CLASSIFICATION_USES:
                out.append(f"{where}:classification-permits-no-use:{name}:{value}")
        if self.family not in FAMILY_USES:
            out.append(f"{where}:family-not-an-embedding-input:{self.family!r}")
        if self.relation_kind == "crosswalk_relation":
            if self.crosswalk_status != REVIEWED_CROSSWALK_STATUS:
                out.append(f"{where}:crosswalk-not-reviewed:{self.crosswalk_status!r}")
            if self.crosswalk_relation not in LEARNER_FACING_RELATIONS:
                out.append(
                    f"{where}:crosswalk-relation-not-learner-facing:{self.crosswalk_relation!r}"
                )
        if self.data_origin not in ("real", "synthetic", "mixed"):
            out.append(f"{where}:invalid-data-origin:{self.data_origin!r}")
        return out


def use_blockers(pair: EmbedPair, use: str) -> list[str]:
    """Why ``pair`` may NOT be used for ``use`` (empty = permitted).
    Reference-only content is refused for training by name."""
    where = f"pair:{pair.pair_id}"
    if use not in PAIR_USES:
        return [f"{where}:unknown-use:{use}"]
    blockers = list(pair.issues())
    if use not in FAMILY_USES.get(pair.family, ()):
        blockers.append(f"{where}:family-{pair.family}-not-permitted-for-{use}")
    if pair.release_purpose not in USE_RELEASE_PURPOSES[use]:
        blockers.append(f"{where}:release-purpose-{pair.release_purpose}-lacks-{use}-purpose")
    for side, classification in (
        ("anchor", pair.classification),
        ("positive", pair.positive_classification),
    ):
        permitted = CLASSIFICATION_USES.get(classification, ())
        if use not in permitted:
            if classification == "REFERENCE_OR_RAG_ONLY" and use == "train":
                blockers.append(f"{where}:{side}:reference-only-content-refused-for-training")
            else:
                blockers.append(
                    f"{where}:{side}:classification-{classification}-not-permitted-for-{use}"
                )
    return blockers


def node_use_blockers(node: CurriculumNode, use: str) -> list[str]:
    where = f"node:{node.node_id}"
    if use not in PAIR_USES:
        return [f"{where}:unknown-use:{use}"]
    blockers = list(node.issues())
    if node.family and use not in FAMILY_USES.get(node.family, ()):
        blockers.append(f"{where}:family-{node.family}-not-permitted-for-{use}")
    if use not in CLASSIFICATION_USES.get(node.classification, ()):
        if node.classification == "REFERENCE_OR_RAG_ONLY" and use == "train":
            blockers.append(f"{where}:reference-only-content-refused-for-training")
        else:
            blockers.append(f"{where}:classification-{node.classification}-not-permitted-for-{use}")
    return blockers


@dataclass
class PairSet:
    """Pairs plus the release facts that bind them."""

    pairs: list[EmbedPair]
    use: str
    family: str
    release_id: str
    release_purpose: str
    release_manifest_digest: str
    dataset_manifest_digest: str
    dataset_receipt_digest: str
    record_index_digest: str
    source_refs: list[dict[str, Any]] = field(default_factory=list)
    data_origin: str = "synthetic"
    refused: list[str] = field(default_factory=list)

    def digest(self) -> str:
        return digest_of(
            {
                "version": EMBED_PAIRS_VERSION,
                "use": self.use,
                "releaseId": self.release_id,
                "releaseManifestDigest": self.release_manifest_digest,
                "pairs": sorted(p.content_sha256 for p in self.pairs),
                "pairIds": sorted(p.pair_id for p in self.pairs),
            }
        )

    def by_split(self) -> dict[str, list[EmbedPair]]:
        out: dict[str, list[EmbedPair]] = {}
        for p in self.pairs:
            out.setdefault(p.split, []).append(p)
        return out

    def summary(self) -> dict[str, Any]:
        kinds: dict[str, int] = {}
        langs: dict[str, int] = {}
        authorities: dict[str, int] = {}
        for p in self.pairs:
            kinds[p.relation_kind] = kinds.get(p.relation_kind, 0) + 1
            langs[p.language] = langs.get(p.language, 0) + 1
            authorities[p.authority_id] = authorities.get(p.authority_id, 0) + 1
        return {
            "pairsVersion": EMBED_PAIRS_VERSION,
            "use": self.use,
            "family": self.family,
            "releaseId": self.release_id,
            "releasePurpose": self.release_purpose,
            "releaseManifestDigest": self.release_manifest_digest,
            "datasetManifestDigest": self.dataset_manifest_digest,
            "pairSetDigest": self.digest(),
            "pairCount": len(self.pairs),
            "byRelationKind": dict(sorted(kinds.items())),
            "byLanguage": dict(sorted(langs.items())),
            "byAuthority": dict(sorted(authorities.items())),
            "bySplit": {k: len(v) for k, v in sorted(self.by_split().items())},
            "dataOrigin": self.data_origin,
            "refusedCount": len(self.refused),
        }


# ── Positive-pair construction ──────────────────────────────────────


@dataclass
class PairBuildReport:
    built: int = 0
    by_relation_kind: dict[str, int] = field(default_factory=dict)
    refused: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "built": self.built,
            "byRelationKind": dict(sorted(self.by_relation_kind.items())),
            "refused": list(self.refused),
        }


def _pair_id(kind: str, anchor_id: str, positive_id: str) -> str:
    return "pair-" + hashlib.sha256(f"{kind}|{anchor_id}|{positive_id}".encode()).hexdigest()[:20]


def _make_pair(
    kind: str,
    anchor_node: CurriculumNode,
    anchor_text: str,
    positive_node: CurriculumNode,
    positive_text: str,
    *,
    crosswalk_status: str | None = None,
    crosswalk_relation: str | None = None,
    data_origin: str,
) -> EmbedPair:
    return EmbedPair(
        pair_id=_pair_id(kind, anchor_node.node_id, positive_node.node_id),
        relation_kind=kind,
        anchor=anchor_text,
        positive=positive_text,
        anchor_node_id=anchor_node.node_id,
        positive_node_id=positive_node.node_id,
        language=anchor_node.language,
        positive_language=positive_node.language,
        authority_id=anchor_node.authority_id,
        authority_version_id=anchor_node.authority_version_id,
        positive_authority_id=positive_node.authority_id,
        positive_authority_version_id=positive_node.authority_version_id,
        subject=anchor_node.subject,
        grade_band=anchor_node.grade_band,
        skill_family=anchor_node.skill_family or anchor_node.concept_id or anchor_node.node_id,
        # A template family is the generation pattern behind the text; for
        # curriculum pairs that is the relation kind WITHIN one edition —
        # never a global key that would fuse every authority into one
        # split component.
        template_family=anchor_node.template_family or f"{kind}@{anchor_node.authority_version_id}",
        source_card_id=anchor_node.source_card_id,
        source_card_version=anchor_node.source_card_version,
        source_card_digest=anchor_node.source_card_digest,
        rights_source_id=anchor_node.rights_source_id,
        classification=anchor_node.classification,
        positive_source_card_id=positive_node.source_card_id,
        positive_source_card_version=positive_node.source_card_version,
        positive_classification=positive_node.classification,
        family=anchor_node.family or EMBED_PAIR_FAMILY,
        release_id=anchor_node.release_id or "unreleased",
        release_purpose=anchor_node.release_purpose or "model_training",
        crosswalk_status=crosswalk_status,
        crosswalk_relation=crosswalk_relation,
        data_origin=data_origin,
        anchor_surface=anchor_node.surface,
        positive_surface=positive_node.surface,
        positive_skill_family=(
            positive_node.skill_family or positive_node.concept_id or positive_node.node_id
        ),
    )


def build_positive_pairs(
    nodes: Iterable[CurriculumNode],
    crosswalks: Iterable[Mapping[str, Any]] = (),
    *,
    data_origin: str = "synthetic",
) -> tuple[list[EmbedPair], PairBuildReport]:
    """Deterministic positive pairs from reviewed nodes and reviewed
    crosswalks. Every refusal is recorded with a code; nothing is
    translated, re-labelled or invented."""
    report = PairBuildReport()
    by_id: dict[str, CurriculumNode] = {}
    for node in sorted(nodes, key=lambda n: n.node_id):
        problems = node.issues()
        if problems:
            report.refused.extend(problems)
            continue
        if node.node_id in by_id:
            report.refused.append(f"node:{node.node_id}:duplicate-node-id")
            continue
        by_id[node.node_id] = node

    pairs: list[EmbedPair] = []

    def emit(pair: EmbedPair) -> None:
        problems = pair.issues()
        if problems:
            report.refused.extend(problems)
            return
        pairs.append(pair)
        report.built += 1
        report.by_relation_kind[pair.relation_kind] = (
            report.by_relation_kind.get(pair.relation_kind, 0) + 1
        )

    for node in by_id.values():
        if node.node_kind == "standard" and node.label.strip() and node.text.strip():
            anchor = f"{node.code} {node.label}".strip() if node.code else node.label
            emit(
                _make_pair(
                    "standard_objective", node, anchor, node, node.text, data_origin=data_origin
                )
            )
        if node.node_kind == "skill" and node.aligned_node_id:
            target = by_id.get(node.aligned_node_id)
            if target is None:
                report.refused.append(
                    f"node:{node.node_id}:aligned-node-unknown:{node.aligned_node_id}"
                )
            else:
                emit(
                    _make_pair(
                        "skill_graph_node",
                        node,
                        node.surface,
                        target,
                        target.surface,
                        data_origin=data_origin,
                    )
                )
        if node.node_kind == "objective":
            parent = by_id.get(node.parent_node_id or "")
            if parent is None:
                report.refused.append(f"node:{node.node_id}:objective-without-parent")
            else:
                emit(
                    _make_pair(
                        "learning_objective",
                        node,
                        node.text or node.label,
                        parent,
                        parent.surface,
                        data_origin=data_origin,
                    )
                )
        if node.node_kind == "explanation":
            if node.review_status != "approved":
                report.refused.append(
                    f"node:{node.node_id}:explanation-not-approved:{node.review_status}"
                )
                continue
            target = by_id.get(node.aligned_node_id or "")
            if target is None:
                report.refused.append(f"node:{node.node_id}:explanation-target-unknown")
            else:
                emit(
                    _make_pair(
                        "approved_explanation",
                        node,
                        node.text,
                        target,
                        target.surface,
                        data_origin=data_origin,
                    )
                )

    for raw in sorted(
        crosswalks, key=lambda c: str(c.get("crosswalkId") or c.get("lineageId") or "")
    ):
        cid = str(raw.get("crosswalkId") or raw.get("lineageId") or "?")
        status = str(raw.get("status") or "")
        relation = str(raw.get("relation") or "")
        if status != REVIEWED_CROSSWALK_STATUS:
            report.refused.append(f"crosswalk:{cid}:not-reviewed-approved:{status or 'missing'}")
            continue
        if relation not in LEARNER_FACING_RELATIONS:
            report.refused.append(
                f"crosswalk:{cid}:relation-not-learner-facing:{relation or 'missing'}"
            )
            continue
        src_ref = raw.get("source") or {}
        tgt_ref = raw.get("target") or {}
        s_node = by_id.get(str(src_ref.get("standardId") or ""))
        t_node = by_id.get(str(tgt_ref.get("standardId") or ""))
        if s_node is None or t_node is None:
            report.refused.append(f"crosswalk:{cid}:standard-unknown")
            continue
        for side, node, ref in (("source", s_node, src_ref), ("target", t_node, tgt_ref)):
            if (
                str(ref.get("authorityId") or "") != node.authority_id
                or str(ref.get("authorityVersionId") or "") != node.authority_version_id
            ):
                report.refused.append(f"crosswalk:{cid}:{side}-authority-version-mismatch")
                break
        else:
            emit(
                _make_pair(
                    "crosswalk_relation",
                    s_node,
                    s_node.surface,
                    t_node,
                    t_node.surface,
                    crosswalk_status=status,
                    crosswalk_relation=relation,
                    data_origin=data_origin,
                )
            )
    pairs.sort(key=lambda p: p.pair_id)
    return pairs, report


# ── Released-record readers (through CC-28's verification only) ─────


def _read_index(
    store: ReleaseObjectStore, family_id: str, manifest: Mapping[str, Any], kind: str
) -> tuple[dict[str, Any], str]:
    family = RELEASE_FAMILIES[family_id]
    principal = principal_for_family(family, "ro")
    for index in manifest.get("indexes", []):
        if index.get("indexKind") != kind:
            continue
        key = index.get("storageKey")
        if not key:
            raise PairSetRefused([f"index-not-built:{kind}"])
        data = store.get(principal, str(key))
        digest = "sha256:" + hashlib.sha256(data).hexdigest()
        if digest != index.get("digest"):
            raise PairSetRefused([f"index-digest-mismatch:{kind}"])
        return json.loads(data.decode("utf-8")), digest
    raise PairSetRefused([f"index-missing:{kind}"])


def verified_release_records(
    release_dir: str | Path,
    store: ReleaseObjectStore,
    keyring: SigningKeyring | None,
    *,
    require_approvals: bool = True,
) -> tuple[dict[str, Any], dict[str, Any], list[dict[str, Any]], dict[str, str], str]:
    """``(manifest, receipt, records, split_by_record_id, record_index_digest)``
    of a release, or :class:`PairSetRefused`. Every shard is re-read from
    the store and re-hashed; the receipt signature and both approvals are
    verified; a corrupted shard refuses the whole release."""
    manifest, receipt = load_release(release_dir)
    issues = verify_release(store, manifest, receipt, keyring, release_dir)
    if issues:
        raise PairSetRefused([f"release-not-verified:{i}" for i in issues])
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
            raise PairSetRefused([f"release-not-approved:{i}" for i in problems])
    family_id = str(manifest.get("family"))
    if family_id not in RELEASE_FAMILIES:
        raise PairSetRefused([f"family-unknown:{family_id}"])
    family = RELEASE_FAMILIES[family_id]
    principal = principal_for_family(family, "ro")
    index_doc, index_digest = _read_index(store, family_id, manifest, "record_index")
    splits = {rid: str(row.get("split")) for rid, row in index_doc.get("records", {}).items()}
    records: list[dict[str, Any]] = []
    for row in manifest.get("shards", []):
        ref = RecordShardRef.from_dict(row)
        try:
            data = store.get(principal, str(row["storageKey"]))
        except ShardCorrupt as exc:
            raise PairSetRefused([f"shard-corrupt:{exc}"]) from None
        problems = verify_record_shard_bytes(data, ref)
        if problems:
            raise PairSetRefused([f"shard-not-verified:{p}" for p in problems])
        for line in data.decode("utf-8").split("\n"):
            if line.strip():
                records.append(json.loads(line))
    if len(records) != int(manifest.get("recordCount", -1)):
        raise PairSetRefused(["record-count-mismatch"])
    missing = sorted(
        str(r.get("recordId")) for r in records if str(r.get("recordId")) not in splits
    )
    if missing:
        # A record the release's own index does not know has no split and no
        # governance row; it is refused, never defaulted to ``train``.
        raise PairSetRefused([f"record-index-missing-record:{rid}" for rid in missing[:20]])
    return manifest, receipt, records, splits, index_digest


def _classification_by_card(manifest: Mapping[str, Any]) -> dict[tuple[str, str], str]:
    return {
        (str(r.get("sourceCardId")), str(r.get("sourceCardVersion"))): str(r.get("classification"))
        for r in manifest.get("sourceRefs", [])
    }


DATA_ORIGINS: tuple[str, ...] = ("real", "synthetic", "mixed")


def narrow_data_origin(origin: str, override: str | None) -> str:
    """An operator may only NARROW a data origin (real → synthetic or
    mixed; synthetic → mixed); widening towards ``real`` is refused."""
    if override is None:
        return origin
    if override not in DATA_ORIGINS:
        raise PairSetRefused([f"data-origin-invalid:{override}"])
    if origin == "real" or override in (origin, "mixed"):
        return override
    raise PairSetRefused([f"data-origin-cannot-widen:{origin}->{override}"])


def load_released_pairs(
    release_dir: str | Path,
    store: ReleaseObjectStore,
    use: str,
    keyring: SigningKeyring | None,
    *,
    require_approvals: bool = True,
    data_origin_override: str | None = None,
) -> PairSet:
    """Pairs from a released ``aivo_embed_pairs`` manifest for ``use``.
    Every pair is bound to the classification the release recorded for its
    card; pairs the use does not permit are refused (listed, never
    silently dropped into training). ``data_origin_override`` may only
    NARROW (real → synthetic / mixed), never widen."""
    if use not in PAIR_USES:
        raise PairSetRefused([f"unknown-use:{use}"])
    manifest, _receipt, records, splits, index_digest = verified_release_records(
        release_dir, store, keyring, require_approvals=require_approvals
    )
    family_id = str(manifest.get("family"))
    if family_id != EMBED_PAIR_FAMILY:
        raise PairSetRefused([f"family-not-embed-pairs:{family_id}"])
    if use not in FAMILY_USES[family_id]:
        raise PairSetRefused([f"family-{family_id}-not-permitted-for-{use}"])
    purpose = str(manifest.get("releasePurpose"))
    if purpose not in USE_RELEASE_PURPOSES[use]:
        raise PairSetRefused([f"release-purpose-{purpose}-lacks-{use}-purpose"])
    classifications = _classification_by_card(manifest)
    origins = {str(r.get("dataOrigin") or "") for r in records}
    origin = (
        "real" if origins == {"real"} else ("synthetic" if origins == {"synthetic"} else "mixed")
    )
    origin = narrow_data_origin(origin, data_origin_override)
    pairs: list[EmbedPair] = []
    refused: list[str] = []
    for record in records:
        content = record.get("content") or {}
        card = (str(record.get("sourceCardId")), str(record.get("sourceCardVersion")))
        classification = classifications.get(card, "")
        positive_card = (
            str(content.get("positiveSourceCardId") or card[0]),
            str(content.get("positiveSourceCardVersion") or card[1]),
        )
        # Fail closed: a positive card the manifest does not name gets NO
        # classification (→ ``classification-unknown``) and is named below.
        positive_classification = classifications.get(positive_card, "")
        pair = EmbedPair(
            pair_id=str(record.get("recordId")),
            relation_kind=str(content.get("relationKind") or "standard_objective"),
            anchor=str(content.get("anchor") or ""),
            positive=str(content.get("positive") or ""),
            anchor_node_id=str(content.get("anchorNodeId") or record.get("sourceDocumentId") or ""),
            positive_node_id=str(
                content.get("positiveNodeId") or record.get("sourceDocumentId") or ""
            ),
            language=str(record.get("language") or ""),
            positive_language=str(content.get("positiveLanguage") or record.get("language") or ""),
            authority_id=str(record.get("authorityId") or ""),
            authority_version_id=str(
                content.get("authorityVersionId") or record.get("authorityId") or ""
            ),
            positive_authority_id=str(
                content.get("positiveAuthorityId") or record.get("authorityId") or ""
            ),
            positive_authority_version_id=str(
                content.get("positiveAuthorityVersionId")
                or content.get("authorityVersionId")
                or record.get("authorityId")
                or ""
            ),
            subject=str(record.get("subject") or ""),
            grade_band=str(record.get("gradeBand") or ""),
            skill_family=str(record.get("skillFamily") or ""),
            template_family=str(record.get("templateFamily") or ""),
            source_card_id=card[0],
            source_card_version=card[1],
            source_card_digest=str(record.get("sourceCardDigest") or ""),
            rights_source_id=str(record.get("rightsSourceId") or ""),
            classification=classification,
            positive_source_card_id=positive_card[0],
            positive_source_card_version=positive_card[1],
            positive_classification=positive_classification,
            family=family_id,
            release_id=str(manifest.get("releaseId")),
            release_purpose=purpose,
            split=splits[str(record.get("recordId"))],
            crosswalk_status=content.get("crosswalkStatus"),
            crosswalk_relation=content.get("crosswalkRelation"),
            data_origin=origin,
            anchor_surface=str(content.get("anchorSurface") or ""),
            positive_surface=str(content.get("positiveSurface") or ""),
            positive_skill_family=str(
                content.get("positiveSkillFamily") or record.get("skillFamily") or ""
            ),
        )
        blockers = use_blockers(pair, use)
        if card not in classifications:
            blockers.append(f"pair:{pair.pair_id}:anchor-card-not-in-release:{card[0]}@{card[1]}")
        if positive_card not in classifications:
            blockers.append(
                f"pair:{pair.pair_id}:positive-card-not-in-release:"
                f"{positive_card[0]}@{positive_card[1]}"
            )
        if blockers:
            refused.extend(blockers)
            continue
        pairs.append(pair)
    if not pairs:
        raise PairSetRefused(["no-pairs-permitted-for-use:" + use, *refused[:20]])
    return PairSet(
        pairs=sorted(pairs, key=lambda p: p.pair_id),
        use=use,
        family=family_id,
        release_id=str(manifest.get("releaseId")),
        release_purpose=purpose,
        release_manifest_digest=digest_of(manifest),
        dataset_manifest_digest=str(manifest.get("datasetManifestDigest")),
        dataset_receipt_digest=str(manifest.get("datasetReceiptDigest")),
        record_index_digest=index_digest,
        source_refs=[dict(r) for r in manifest.get("sourceRefs", [])],
        data_origin=origin,
        refused=refused,
    )


def load_released_reference_nodes(
    release_dir: str | Path,
    store: ReleaseObjectStore,
    use: str,
    keyring: SigningKeyring | None,
    *,
    require_approvals: bool = True,
) -> tuple[list[CurriculumNode], dict[str, Any]]:
    """Reference-graph nodes from a released ``curriculum_reference_graph``
    for ``index`` or ``eval``. ``train`` is refused by name: reference-only
    content never enters weights."""
    if use not in PAIR_USES:
        raise PairSetRefused([f"unknown-use:{use}"])
    if use == "train":
        raise PairSetRefused(["reference-only-content-refused-for-training"])
    manifest, _receipt, records, _splits, index_digest = verified_release_records(
        release_dir, store, keyring, require_approvals=require_approvals
    )
    family_id = str(manifest.get("family"))
    if family_id != REFERENCE_FAMILY:
        raise PairSetRefused([f"family-not-reference-graph:{family_id}"])
    classifications = _classification_by_card(manifest)
    nodes: list[CurriculumNode] = []
    refused: list[str] = []
    for record in records:
        content = record.get("content") or {}
        card = (str(record.get("sourceCardId")), str(record.get("sourceCardVersion")))
        node = CurriculumNode(
            node_id=str(content.get("nodeId") or record.get("recordId")),
            node_kind=str(content.get("nodeKind") or "standard"),
            authority_id=str(record.get("authorityId") or ""),
            authority_version_id=str(
                content.get("authorityVersionId") or record.get("authorityId") or ""
            ),
            jurisdiction=str(record.get("jurisdiction") or ""),
            language=str(record.get("language") or ""),
            subject=str(record.get("subject") or ""),
            grade_band=str(record.get("gradeBand") or ""),
            code=str(content.get("code") or ""),
            label=str(content.get("label") or ""),
            text=str(content.get("objectiveText") or ""),
            source_card_id=card[0],
            source_card_version=card[1],
            source_card_digest=str(record.get("sourceCardDigest") or ""),
            rights_source_id=str(record.get("rightsSourceId") or ""),
            classification=classifications.get(card, ""),
            parent_node_id=content.get("parentNodeId"),
            depth=int(content.get("depth") or (1 if content.get("parentNodeId") else 0)),
            concept_id=str(content.get("conceptId") or ""),
            skill_family=str(record.get("skillFamily") or ""),
            template_family=str(record.get("templateFamily") or ""),
            release_id=str(manifest.get("releaseId")),
            release_purpose=str(manifest.get("releasePurpose")),
            family=family_id,
            duplicate_of=content.get("duplicateOf"),
        )
        blockers = node_use_blockers(node, use)
        if blockers:
            refused.extend(blockers)
            continue
        nodes.append(node)
    report = {
        "family": family_id,
        "releaseId": manifest.get("releaseId"),
        "releasePurpose": manifest.get("releasePurpose"),
        "releaseManifestDigest": digest_of(manifest),
        "datasetManifestDigest": manifest.get("datasetManifestDigest"),
        "recordIndexDigest": index_digest,
        "sourceRefs": [dict(r) for r in manifest.get("sourceRefs", [])],
        "use": use,
        "nodes": len(nodes),
        "refused": refused,
    }
    return sorted(nodes, key=lambda n: n.node_id), report


def fold_text(text: str) -> str:
    return " ".join((text or "").casefold().split())


def private_evaluation_item_hits(
    labelled_texts: Iterable[tuple[str, str]], evaluation_texts: Iterable[str]
) -> list[str]:
    """Labels of every training text that is (case-folded, whitespace-folded)
    identical to a private evaluation item — the exact overlap that must be
    zero for EVERYTHING the loss sees: anchors, positives AND hard
    negatives. ``labelled_texts`` is ``(label, text)``."""
    private = {fold_text(t) for t in evaluation_texts if t and t.strip()}
    if not private:
        return []
    hits: set[str] = set()
    for label, text in labelled_texts:
        if fold_text(text) in private:
            hits.add(label)
    return sorted(hits)


def assert_no_private_evaluation_items(
    pairs: Iterable[EmbedPair], evaluation_texts: Iterable[str]
) -> list[str]:
    """Pair ids whose anchor or positive is a private evaluation item."""
    return private_evaluation_item_hits(
        ((p.pair_id, t) for p in pairs for t in (p.anchor, p.positive)), evaluation_texts
    )


# ── The verified release as a set of facts ──────────────────────────

_CARD_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


@dataclass
class ReleasedNode:
    """What the verified release says about one node: which cards it was
    released under, its authority / edition / language, the texts the
    release carries for it (anchor, positive, surface) and — for a node
    that was an ANCHOR — the grade band, subject and relation kinds of its
    records (what an index entry needs)."""

    node_id: str
    release_id: str
    family: str
    authority_ids: set[str] = field(default_factory=set)
    authority_version_ids: set[str] = field(default_factory=set)
    languages: set[str] = field(default_factory=set)
    cards: set[tuple[str, str]] = field(default_factory=set)
    texts: set[str] = field(default_factory=set)
    surface: str = ""
    grade_band: str = ""
    subject: str = ""
    anchor_relation_kinds: set[str] = field(default_factory=set)
    duplicate_of: str | None = None

    def add_text(self, text: str) -> None:
        if text and text.strip():
            self.texts.add(fold_text(text))

    def text_released(self, text: str) -> bool:
        return fold_text(text) in self.texts


@dataclass
class ReleaseBinding:
    """The verified release(s) as facts to bind training / index material
    to. Built from a :class:`PairSet` (and optionally reference-graph
    nodes) that came through :func:`verified_release_records`; nothing here
    is taken from an operator file."""

    #: release id → {family, releasePurpose, releaseManifestDigest, datasetManifestDigest}
    releases: dict[str, dict[str, Any]] = field(default_factory=dict)
    #: (sourceCardId, sourceCardVersion) → the manifest ``sourceRefs`` row
    cards: dict[tuple[str, str], dict[str, Any]] = field(default_factory=dict)
    nodes: dict[str, ReleasedNode] = field(default_factory=dict)
    inconsistent_nodes: dict[str, list[str]] = field(default_factory=dict)

    # -- construction --------------------------------------------------

    def _add_card_rows(self, release_id: str, rows: Iterable[Mapping[str, Any]]) -> None:
        for row in rows:
            key = (str(row.get("sourceCardId")), str(row.get("sourceCardVersion")))
            existing = self.cards.get(key)
            if existing is not None and (
                existing.get("cardDigest") != row.get("cardDigest")
                or existing.get("classification") != row.get("classification")
            ):
                # Two verified releases disagreeing about one card version
                # is itself a refusal-worthy fact; keep the first and mark it.
                existing.setdefault("conflictingReleases", []).append(release_id)
                continue
            self.cards[key] = {**dict(row), "releaseIds": [release_id]}
            if existing is not None:
                self.cards[key]["releaseIds"] = [*existing["releaseIds"], release_id]

    def _node(self, node_id: str, release_id: str, family: str) -> ReleasedNode:
        node = self.nodes.get(node_id)
        if node is None:
            node = ReleasedNode(node_id=node_id, release_id=release_id, family=family)
            self.nodes[node_id] = node
        elif node.release_id != release_id:
            self.inconsistent_nodes.setdefault(node_id, []).append(
                f"released-twice:{node.release_id},{release_id}"
            )
        return node

    @classmethod
    def from_pair_set(cls, pair_set: PairSet) -> ReleaseBinding:
        binding = cls()
        binding.add_pair_set(pair_set)
        return binding

    def add_pair_set(self, pair_set: PairSet) -> ReleaseBinding:
        self.releases[pair_set.release_id] = {
            "family": pair_set.family,
            "releasePurpose": pair_set.release_purpose,
            "releaseManifestDigest": pair_set.release_manifest_digest,
            "datasetManifestDigest": pair_set.dataset_manifest_digest,
        }
        self._add_card_rows(pair_set.release_id, pair_set.source_refs)
        for pair in pair_set.pairs:
            anchor = self._node(pair.anchor_node_id, pair.release_id, pair.family)
            anchor.authority_ids.add(pair.authority_id)
            anchor.authority_version_ids.add(pair.authority_version_id)
            anchor.languages.add(pair.language)
            anchor.cards.add((pair.source_card_id, pair.source_card_version))
            anchor.add_text(pair.anchor)
            anchor.add_text(pair.anchor_surface)
            anchor.anchor_relation_kinds.add(pair.relation_kind)
            if pair.anchor_surface:
                if anchor.surface and anchor.surface != pair.anchor_surface:
                    self.inconsistent_nodes.setdefault(anchor.node_id, []).append(
                        "surface-differs-between-records"
                    )
                anchor.surface = anchor.surface or pair.anchor_surface
            for name, value in (("grade_band", pair.grade_band), ("subject", pair.subject)):
                current = getattr(anchor, name)
                if current and value and current != value:
                    self.inconsistent_nodes.setdefault(anchor.node_id, []).append(
                        f"{name}-differs-between-records"
                    )
                setattr(anchor, name, current or value)
            positive = self._node(pair.positive_node_id, pair.release_id, pair.family)
            positive.authority_ids.add(pair.positive_authority_id)
            positive.authority_version_ids.add(pair.positive_authority_version_id)
            positive.languages.add(pair.positive_language)
            positive.cards.add((pair.positive_source_card_id, pair.positive_source_card_version))
            positive.add_text(pair.positive)
            positive.add_text(pair.positive_surface)
            if pair.positive_surface:
                if positive.surface and positive.surface != pair.positive_surface:
                    self.inconsistent_nodes.setdefault(positive.node_id, []).append(
                        "surface-differs-between-records"
                    )
                positive.surface = positive.surface or pair.positive_surface
        for node in self.nodes.values():
            for name in ("authority_ids", "authority_version_ids", "languages"):
                if len(getattr(node, name)) > 1:
                    self.inconsistent_nodes.setdefault(node.node_id, []).append(
                        f"{name}-differ-between-records"
                    )
        return self

    def add_reference_nodes(
        self, nodes: Iterable[CurriculumNode], report: Mapping[str, Any]
    ) -> ReleaseBinding:
        """Nodes from :func:`load_released_reference_nodes` (already checked
        for their use) together with that loader's report."""
        release_id = str(report.get("releaseId"))
        self.releases[release_id] = {
            "family": str(report.get("family")),
            "releasePurpose": str(report.get("releasePurpose") or ""),
            "releaseManifestDigest": str(report.get("releaseManifestDigest") or ""),
            "datasetManifestDigest": str(report.get("datasetManifestDigest") or ""),
        }
        self._add_card_rows(release_id, report.get("sourceRefs") or [])
        for node in nodes:
            released = self._node(node.node_id, node.release_id, node.family)
            released.authority_ids.add(node.authority_id)
            released.authority_version_ids.add(node.authority_version_id)
            released.languages.add(node.language)
            released.cards.add((node.source_card_id, node.source_card_version))
            for text in (node.label, node.text, node.surface):
                released.add_text(text)
            released.surface = node.surface
            released.grade_band = node.grade_band
            released.subject = node.subject
            released.duplicate_of = node.duplicate_of
            released.anchor_relation_kinds.add("reference_graph_node")
        return self

    # -- checks ----------------------------------------------------------

    @property
    def release_ids(self) -> list[str]:
        return sorted(self.releases)

    def card_issues(
        self,
        where: str,
        source_card_id: str,
        source_card_version: str,
        source_card_digest: str,
        rights_source_id: str,
        classification: str,
    ) -> list[str]:
        """Why a declared card binding is NOT the one the verified release
        recorded (empty = it is). Every field is cross-checked against the
        manifest's ``sourceRefs`` row; a self-declared value never wins."""
        key = (str(source_card_id or ""), str(source_card_version or ""))
        row = self.cards.get(key)
        if row is None:
            return [f"{where}:card-not-in-release:{key[0] or 'missing'}@{key[1] or 'missing'}"]
        issues: list[str] = []
        if row.get("conflictingReleases"):
            issues.append(f"{where}:card-facts-conflict-between-releases:{key[0]}@{key[1]}")
        released_digest = str(row.get("cardDigest") or "")
        if not _CARD_DIGEST_RE.match(released_digest):
            issues.append(f"{where}:card-digest-not-recorded-by-release:{key[0]}@{key[1]}")
        elif source_card_digest != released_digest:
            issues.append(f"{where}:card-digest-not-released:{key[0]}@{key[1]}")
        if str(rights_source_id or "") != str(row.get("rightsSourceId") or ""):
            issues.append(
                f"{where}:rights-source-not-released:{rights_source_id or 'missing'}"
                f"!={row.get('rightsSourceId') or 'missing'}"
            )
        released_classification = str(row.get("classification") or "")
        if not released_classification:
            issues.append(f"{where}:classification-not-recorded-by-release:{key[0]}@{key[1]}")
        elif str(classification or "") != released_classification:
            issues.append(
                f"{where}:classification-not-released:{classification or 'missing'}"
                f"!={released_classification}"
            )
        return issues

    def node_issues(
        self,
        where: str,
        node_id: str,
        text: str,
        *,
        authority_id: str,
        authority_version_id: str,
        language: str,
        source_card_id: str,
        source_card_version: str,
    ) -> list[str]:
        """Why (node, text) is NOT released material (empty = it is): the
        node must be one the release carries, under the declared card, with
        the declared authority / edition / language, and the text must be
        one the release carries FOR THAT NODE."""
        node = self.nodes.get(node_id)
        if node is None:
            return [f"{where}:node-not-in-release:{node_id}"]
        issues: list[str] = []
        if node_id in self.inconsistent_nodes:
            issues.append(
                f"{where}:node-facts-inconsistent:{node_id}:"
                + ",".join(sorted(set(self.inconsistent_nodes[node_id])))
            )
        if (str(source_card_id or ""), str(source_card_version or "")) not in node.cards:
            issues.append(
                f"{where}:node-not-released-under-card:{node_id}:"
                f"{source_card_id or 'missing'}@{source_card_version or 'missing'}"
            )
        if authority_id not in node.authority_ids:
            issues.append(f"{where}:authority-not-released:{node_id}:{authority_id or 'missing'}")
        if authority_version_id not in node.authority_version_ids:
            issues.append(
                f"{where}:authority-version-not-released:{node_id}:"
                f"{authority_version_id or 'missing'}"
            )
        if language not in node.languages:
            issues.append(f"{where}:language-not-released:{node_id}:{language or 'missing'}")
        if not node.text_released(text):
            issues.append(f"{where}:text-not-released:{node_id}")
        return issues

    def release_issues(
        self, where: str, release_id: str, family: str, release_purpose: str
    ) -> list[str]:
        facts = self.releases.get(release_id)
        if facts is None:
            return [f"{where}:release-not-bound:{release_id or 'missing'}"]
        issues: list[str] = []
        if family and family != facts["family"]:
            issues.append(f"{where}:family-not-release-family:{family}!={facts['family']}")
        if release_purpose and release_purpose != facts["releasePurpose"]:
            issues.append(
                f"{where}:release-purpose-not-release-purpose:"
                f"{release_purpose}!={facts['releasePurpose']}"
            )
        return issues

    def summary(self) -> dict[str, Any]:
        return {
            "releases": {k: dict(v) for k, v in sorted(self.releases.items())},
            "cards": len(self.cards),
            "nodes": len(self.nodes),
            "inconsistentNodes": {
                k: sorted(set(v)) for k, v in sorted(self.inconsistent_nodes.items())
            },
        }
