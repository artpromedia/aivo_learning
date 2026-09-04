"""
Deterministic crosswalk CANDIDATE generation (CC-26).

Given two authority editions, propose pairs of standards that a curriculum
expert should look at. Every output is a :class:`CrosswalkRecord` with
``status: "candidate"``, ``relation: "needs_review"`` and a ``candidate_*``
confidence band — the generator has no code path that sets a reviewed
status, a mapping relation, a reviewer, or learner-facing eligibility
(:func:`curriculum_svc.crosswalks.validate_record` refuses such a record
even if one were constructed by hand).

The score is explainable and reproducible: normalized 4-character stems of
the label and summary (Jaccard), shared code-hierarchy segments, strand
overlap, and age-anchored grade-band proximity, with the weights published
in :data:`SCORE_WEIGHTS`. A pair is emitted only when a CONTENT signal
(lexical, structural or strand) exists — grade proximity alone proposes
nothing. Subject mismatches are never proposed. A language mismatch (or an
unknown language on a multilingual edition) caps the band at
``candidate_weak`` and marks the pair translation-uncertain; the reviewer
must verify the translation before a learner-facing relation can be
approved.

Embedding hook: an approved embedding model may add a semantic component.
No model is approved (:data:`APPROVED_EMBEDDING_MODELS` is empty — HOLD),
so the hook is disabled: passing a provider raises
:class:`EmbeddingModelNotApprovedError`, no fake embedding is ever
computed, and ``candidateScore.embeddingModelVersion`` is ``null`` on every
record produced here.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any, Protocol

from curriculum_svc.authority_graph import AuthorityEdition, AuthorityGraph, get_graph
from curriculum_svc.catalogue import Catalogue, Skill
from curriculum_svc.crosswalks import (
    CANDIDATE_CONFIDENCE_BANDS,
    CandidateScore,
    CrosswalkRecord,
    DifferenceAssessment,
    EvidenceLocator,
    GradePhaseDifference,
    LanguageAssessment,
    RightsReferences,
    SourceCardDecisionRef,
    StandardRef,
    assert_valid,
)

ALGORITHM_VERSION = "lexical-structural/1.0.0"
MANUAL_PROPOSAL_VERSION = "manual-proposal/1.0.0"

#: Published weights of the deterministic score (sum to 1.0).
SCORE_WEIGHTS: tuple[tuple[str, float], ...] = (
    ("lexical_label", 0.35),
    ("lexical_summary", 0.20),
    ("structural", 0.10),
    ("strand", 0.15),
    ("grade_proximity", 0.20),
)
#: Weight the semantic component takes when an approved embedding model is
#: configured; the deterministic components are rescaled to 1 - this.
SEMANTIC_WEIGHT = 0.25

BAND_THRESHOLDS: tuple[tuple[str, float], ...] = (
    ("candidate_strong", 0.55),
    ("candidate_moderate", 0.30),
    ("candidate_weak", 0.12),
)
MIN_SCORE = BAND_THRESHOLDS[-1][1]

#: Embedding models a curriculum-expert + rights review has approved for
#: candidate generation. EMPTY: no model is approved (HOLD). Nothing here
#: is a placeholder — the hook is real and refuses every unapproved model.
APPROVED_EMBEDDING_MODELS: tuple[str, ...] = ()

_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "the",
        "to",
        "of",
        "and",
        "or",
        "in",
        "on",
        "by",
        "with",
        "for",
        "up",
        "as",
        "at",
        "from",
        "into",
        "within",
        "their",
        "this",
        "that",
        "is",
        "are",
        "be",
        "using",
        "use",
        "can",
        "i",
        "it",
        "its",
        "than",
        "then",
        "when",
        "which",
        "each",
        "including",
        "de",
        "la",
        "le",
        "les",
        "des",
        "du",
        "et",
        "en",
        "un",
        "une",
        "à",
        "au",
        "aux",
    }
)
_TOKEN_RE = re.compile(r"[a-z0-9]+")
_BAND_ORDER = ("PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT")


class EmbeddingProvider(Protocol):
    """An embedding model the hook could use once one is approved."""

    @property
    def model_version(self) -> str: ...

    def embed(self, texts: Sequence[str]) -> Sequence[Sequence[float]]: ...


class EmbeddingModelNotApprovedError(PermissionError):
    """A provider was offered whose model is not on the approved list."""


@dataclass(frozen=True)
class EmbeddingHookStatus:
    enabled: bool
    approved_models: tuple[str, ...]
    model_version: str | None
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "approvedModels": list(self.approved_models),
            "modelVersion": self.model_version,
            "reason": self.reason,
        }


def embedding_hook_status(provider: EmbeddingProvider | None = None) -> EmbeddingHookStatus:
    if not APPROVED_EMBEDDING_MODELS:
        return EmbeddingHookStatus(
            enabled=False,
            approved_models=(),
            model_version=None,
            reason=(
                "no embedding model is approved for crosswalk candidate generation (HOLD); "
                "candidates are produced by the deterministic lexical/structural rules only"
            ),
        )
    if provider is None:
        return EmbeddingHookStatus(
            enabled=False,
            approved_models=APPROVED_EMBEDDING_MODELS,
            model_version=None,
            reason="no embedding provider configured for this run",
        )
    if provider.model_version not in APPROVED_EMBEDDING_MODELS:
        return EmbeddingHookStatus(
            enabled=False,
            approved_models=APPROVED_EMBEDDING_MODELS,
            model_version=provider.model_version,
            reason=f"embedding model '{provider.model_version}' is not approved",
        )
    return EmbeddingHookStatus(
        enabled=True,
        approved_models=APPROVED_EMBEDDING_MODELS,
        model_version=provider.model_version,
        reason="approved embedding model in use as a semantic component",
    )


# ── Standards of an edition ───────────────────────────────────────────


def stems(text: str) -> frozenset[str]:
    """Case-folded alphanumeric tokens, stopwords removed, cut to 4-char
    stems (spelling tolerance only — it never bridges two concepts)."""
    out: set[str] = set()
    for tok in _TOKEN_RE.findall((text or "").lower()):
        if tok in _STOPWORDS or len(tok) < 2:
            continue
        out.add(tok[:4])
    return frozenset(out)


def strand_of(source: str) -> str | None:
    """The strand / theme / domain named after the em dash in a catalogue
    skill's ``source`` string (``"UK NC Mathematics Year 1 — Number: number
    and place value"`` → ``"number and place value"``). ``None`` when the
    source names none — never guessed from the label."""
    if "—" not in (source or ""):
        return None
    tail = source.rsplit("—", 1)[1].strip()
    if ":" in tail:
        tail = tail.split(":", 1)[1].strip()
    return tail or None


def code_segments(standard_code: str) -> tuple[str, ...]:
    """Hierarchy segments of a standard code below its authority prefix."""
    parts = [p for p in re.split(r"[.\-_/ ]+", (standard_code or "").lower()) if p]
    return tuple(parts[1:]) if len(parts) > 1 else tuple(parts)


class EditionNotCurrentError(ValueError):
    """Candidates are only generated between CURRENT editions."""


def assert_edition_current(graph: AuthorityGraph, version_id: str, as_of: date) -> AuthorityEdition:
    """The edition must exist and be current on ``as_of``: not superseded by
    a newer row (CC-12 forward link) and not past its ``effectiveTo``.
    Generating candidates for a superseded edition would only ever produce
    stale mappings, so it is refused up front."""
    edition = graph.version(version_id)
    if edition.superseded_by_version_id is not None:
        raise EditionNotCurrentError(
            f"edition {version_id} is superseded by {edition.superseded_by_version_id}; "
            "generate candidates for the current edition"
        )
    if edition.effective_to is not None and as_of >= edition.effective_to:
        raise EditionNotCurrentError(
            f"edition {version_id} ceased to be effective on {edition.effective_to.isoformat()}"
        )
    return edition


def _edition_language(edition: AuthorityEdition, requested: str | None) -> str | None:
    if len(edition.languages) == 1:
        return edition.languages[0]
    if requested and requested in edition.languages:
        return requested
    return None


def standards_for_edition(
    catalogue: Catalogue,
    graph: AuthorityGraph,
    version_id: str,
    *,
    subject: str | None = None,
    language: str | None = None,
) -> list[StandardRef]:
    """Every catalogue skill attributed to ``version_id``: skills of packs
    whose framework family the edition's authority owns, where the pack
    declares this edition or the authority has exactly this one edition.
    Retired packs are excluded; draft / in-review packs are included (a
    standard exists before its pack is served)."""
    edition = graph.version(version_id)
    authority = graph.authority(edition.authority_id)
    own_editions = [e for e in authority.editions if e.authority_id == authority.authority_id]
    sole = len(own_editions) == 1 and own_editions[0].version_id == version_id
    lang = _edition_language(edition, language)
    scheme_id = edition.grade_scheme_id or authority.grade_scheme_id
    seen: dict[str, Skill] = {}
    for pack in catalogue.list_packs(include_unserved=True):
        if pack.lifecycle_status == "retired":
            continue
        family = graph.family_for_legacy_code(pack.framework_code)
        if family is None or family.owner_authority_id != authority.authority_id:
            continue
        if pack.authority_version_id is not None:
            if pack.authority_version_id != version_id:
                continue
        elif not sole:
            continue
        for sid in pack.skill_ids:
            skill = catalogue.get_skill(sid)
            if skill is None or (subject is not None and skill.subject != subject):
                continue
            seen.setdefault(sid, skill)
    refs: list[StandardRef] = []
    for sid in sorted(seen):
        skill = seen[sid]
        refs.append(
            StandardRef(
                authority_id=authority.authority_id,
                authority_version_id=version_id,
                standard_id=skill.id,
                standard_code=skill.source.split(" (")[0] if skill.source else skill.id,
                label=skill.label,
                summary=skill.summary,
                subject=skill.subject,
                grade_band=skill.grade_band,
                normalized_grade_bands=tuple(skill.normalized_grade_bands),
                language=lang,
                strand=strand_of(skill.source),
                grade_scheme_id=scheme_id,
            )
        )
    return refs


# ── Scoring ───────────────────────────────────────────────────────────


def _jaccard(a: frozenset[str], b: frozenset[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def _band_index(band: str) -> int | None:
    try:
        return _BAND_ORDER.index(band)
    except ValueError:
        return None


def grade_phase_difference(source: StandardRef, target: StandardRef) -> GradePhaseDifference:
    s_idx = [i for i in (_band_index(b) for b in source.normalized_grade_bands) if i is not None]
    t_idx = [i for i in (_band_index(b) for b in target.normalized_grade_bands) if i is not None]
    if not s_idx or not t_idx:
        side = "source" if not s_idx else "target"
        return GradePhaseDifference(
            source_grade_band=source.grade_band,
            target_grade_band=target.grade_band,
            source_normalized_bands=source.normalized_grade_bands,
            target_normalized_bands=target.normalized_grade_bands,
            same_band=False,
            band_distance=None,
            note=(
                f"{side} grade band '{(source if side == 'source' else target).grade_band}' "
                "has no age-anchored projection (scheme unmapped) — phase comparison is not "
                "possible; native labels kept"
            ),
        )
    distance = min(abs(a - b) for a in s_idx for b in t_idx)
    same = distance == 0
    note = (
        f"native '{source.grade_band}' ({source.grade_scheme_id or 'scheme?'}) vs "
        f"'{target.grade_band}' ({target.grade_scheme_id or 'scheme?'}): "
        + ("same age-anchored band" if same else f"{distance} band(s) apart by typical entry age")
        + "; the projection is age-anchored, not a content equivalence"
    )
    return GradePhaseDifference(
        source_grade_band=source.grade_band,
        target_grade_band=target.grade_band,
        source_normalized_bands=source.normalized_grade_bands,
        target_normalized_bands=target.normalized_grade_bands,
        same_band=same,
        band_distance=distance,
        note=note,
    )


def _primary_language(tag: str | None) -> str | None:
    """BCP-47 primary language subtag (``en-GB`` → ``en``). Regional variants
    of one language are a terminology question, not a translation."""
    if not tag:
        return None
    return tag.split("-", 1)[0].strip().lower() or None


def language_assessment(source: StandardRef, target: StandardRef) -> LanguageAssessment:
    s, t = source.language, target.language
    known = s is not None and t is not None
    mismatch = known and _primary_language(s) != _primary_language(t)
    return LanguageAssessment(
        source_language=s,
        target_language=t,
        mismatch=mismatch,
        uncertain=(not known) or mismatch,
        translation_verified=False,
    )


def _cosine(a: Sequence[float], b: Sequence[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return max(0.0, min(1.0, dot / (na * nb)))


def score_pair(
    source: StandardRef,
    target: StandardRef,
    *,
    semantic: float | None = None,
    embedding_model_version: str | None = None,
) -> CandidateScore | None:
    """The explainable score, or ``None`` when the pair must not be
    proposed (subject mismatch, or no content signal at all)."""
    if source.subject != target.subject:
        return None
    label_sim = _jaccard(stems(source.label), stems(target.label))
    summary_sim = _jaccard(
        stems(f"{source.label} {source.summary}"), stems(f"{target.label} {target.summary}")
    )
    s_codes, t_codes = (
        set(code_segments(source.standard_code)),
        set(code_segments(target.standard_code)),
    )
    structural = len(s_codes & t_codes) / len(s_codes | t_codes) if s_codes and t_codes else 0.0
    strand_sim = (
        _jaccard(stems(source.strand), stems(target.strand))
        if source.strand and target.strand
        else 0.0
    )
    phase = grade_phase_difference(source, target)
    if phase.band_distance is None:
        grade = 0.0
    elif phase.band_distance == 0:
        grade = 1.0
    elif phase.band_distance == 1:
        grade = 0.5
    else:
        grade = 0.0
    if label_sim == 0.0 and summary_sim == 0.0 and structural == 0.0 and strand_sim == 0.0:
        return None
    values = {
        "lexical_label": label_sim,
        "lexical_summary": summary_sim,
        "structural": structural,
        "strand": strand_sim,
        "grade_proximity": grade,
    }
    scale = 1.0 - SEMANTIC_WEIGHT if semantic is not None else 1.0
    total = sum(values[name] * weight * scale for name, weight in SCORE_WEIGHTS)
    components: list[tuple[str, float]] = [
        (name, round(values[name], 4)) for name, _ in SCORE_WEIGHTS
    ]
    if semantic is not None:
        total += semantic * SEMANTIC_WEIGHT
        components.append(("semantic", round(semantic, 4)))
    explanation = [
        f"{name}={values[name]:.3f} x weight {weight * scale:.3f}" for name, weight in SCORE_WEIGHTS
    ]
    if semantic is not None:
        explanation.append(f"semantic={semantic:.3f} x weight {SEMANTIC_WEIGHT:.3f}")
    explanation.append(phase.note)
    lang = language_assessment(source, target)
    if lang.uncertain:
        explanation.append(
            "languages differ or are unknown "
            f"({lang.source_language or '?'} vs {lang.target_language or '?'}): translation "
            "uncertain — band capped at candidate_weak; a reviewer must verify the translation"
        )
    explanation.append(
        "this is a similarity score over a candidate pair; it asserts no relation — "
        "the relation is needs_review until a curriculum expert records one"
    )
    return CandidateScore(
        algorithm_version=ALGORITHM_VERSION,
        score=round(min(1.0, total), 4),
        components=tuple(sorted(components)),
        explanation=tuple(explanation),
        embedding_model_version=embedding_model_version,
    )


def band_for(score: float, *, translation_uncertain: bool) -> str | None:
    if score < MIN_SCORE:
        return None
    if translation_uncertain:
        return "candidate_weak"
    for band, threshold in BAND_THRESHOLDS:
        if score >= threshold:
            return band
    return None


# ── Records ───────────────────────────────────────────────────────────


def _rights_for(graph: AuthorityGraph, *refs: StandardRef) -> RightsReferences:
    cards: list[SourceCardDecisionRef] = []
    seen: set[str] = set()
    for ref in refs:
        edition = graph.get_version(ref.authority_version_id)
        authority = graph.get_authority(ref.authority_id)
        ids = list(edition.source_card_ids if edition else ()) + list(
            authority.source_card_ids if authority else ()
        )
        for cid in ids:
            if cid not in seen:
                seen.add(cid)
                cards.append(SourceCardDecisionRef(source_card_id=cid))
    return RightsReferences(source_card_decision_refs=tuple(cards))


def _locators(
    catalogue: Catalogue, source: StandardRef, target: StandardRef, score: CandidateScore
) -> tuple[EvidenceLocator, ...]:
    version = catalogue.curriculum_version or "unversioned"
    trace = hashlib.sha256(
        json.dumps(score.to_dict(), sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    return (
        EvidenceLocator("catalogue_skill", f"catalogue:{version}:skill:{source.standard_id}"),
        EvidenceLocator("catalogue_skill", f"catalogue:{version}:skill:{target.standard_id}"),
        EvidenceLocator(
            "algorithm_trace",
            f"{score.algorithm_version}:components",
            digest=f"sha256:{trace}",
        ),
    )


def candidate_record(
    catalogue: Catalogue,
    graph: AuthorityGraph,
    source: StandardRef,
    target: StandardRef,
    score: CandidateScore,
    band: str,
    *,
    generated_by: str,
    generated_at_utc: str,
) -> CrosswalkRecord:
    """A CANDIDATE record — the only kind this module can build."""
    if band not in CANDIDATE_CONFIDENCE_BANDS:
        raise ValueError(f"candidate band must be one of {CANDIDATE_CONFIDENCE_BANDS}")
    record = CrosswalkRecord(
        source=source,
        target=target,
        relation="needs_review",
        status="candidate",
        confidence_band=band,
        candidate_score=score,
        evidence_locators=_locators(catalogue, source, target, score),
        algorithm_version=score.algorithm_version,
        model_version=score.embedding_model_version,
        generated_by=generated_by,
        generated_at_utc=generated_at_utc,
        differences=DifferenceAssessment(
            grade_phase=grade_phase_difference(source, target),
            language=language_assessment(source, target),
        ),
        rights=_rights_for(graph, source, target),
        graph_version=graph.graph_version,
        curriculum_version=catalogue.curriculum_version,
    )
    return assert_valid(record, graph)


@dataclass(frozen=True)
class CandidateRun:
    source_version_id: str
    target_version_id: str
    algorithm_version: str
    embedding: EmbeddingHookStatus
    source_standards: int
    target_standards: int
    candidates: tuple[CrosswalkRecord, ...]
    skipped_no_signal: int
    skipped_below_threshold: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "crosswalk_candidates",
            "sourceAuthorityVersionId": self.source_version_id,
            "targetAuthorityVersionId": self.target_version_id,
            "algorithmVersion": self.algorithm_version,
            "embeddingHook": self.embedding.to_dict(),
            "sourceStandards": self.source_standards,
            "targetStandards": self.target_standards,
            "candidates": [c.to_dict() for c in self.candidates],
            "skippedNoSignal": self.skipped_no_signal,
            "skippedBelowThreshold": self.skipped_below_threshold,
            "note": (
                "Every record here is status=candidate with relation=needs_review and a "
                "candidate_* confidence band. A similarity score is not an equivalence; only "
                "a curriculum_expert review can record a relation."
            ),
        }


def generate_candidates(
    catalogue: Catalogue,
    graph: AuthorityGraph | None,
    source_version_id: str,
    target_version_id: str,
    *,
    generated_by: str,
    generated_at_utc: str,
    subject: str | None = None,
    source_language: str | None = None,
    target_language: str | None = None,
    max_per_standard: int = 3,
    embedding: EmbeddingProvider | None = None,
    as_of: date | None = None,
) -> CandidateRun:
    """Propose up to ``max_per_standard`` targets per source standard.

    Many-to-many is natural here: one source may propose several targets
    and one target may be proposed by several sources; each pair is its own
    record and nothing is collapsed. Both editions must be current on
    ``as_of`` (:func:`assert_edition_current`).
    """
    graph = graph or get_graph()
    if source_version_id == target_version_id:
        raise ValueError("source and target editions must differ")
    on = as_of or date.fromisoformat(generated_at_utc[:10])
    assert_edition_current(graph, source_version_id, on)
    assert_edition_current(graph, target_version_id, on)
    hook = embedding_hook_status(embedding)
    if embedding is not None and not hook.enabled:
        raise EmbeddingModelNotApprovedError(hook.reason)
    if max_per_standard < 1:
        raise ValueError("max_per_standard must be >= 1")
    sources = standards_for_edition(
        catalogue, graph, source_version_id, subject=subject, language=source_language
    )
    targets = standards_for_edition(
        catalogue, graph, target_version_id, subject=subject, language=target_language
    )
    semantic: dict[tuple[str, str], float] = {}
    if embedding is not None and hook.enabled and sources and targets:
        texts = [f"{s.label}. {s.summary}" for s in sources] + [
            f"{t.label}. {t.summary}" for t in targets
        ]
        vectors = embedding.embed(texts)
        for i, s in enumerate(sources):
            for j, t in enumerate(targets):
                semantic[(s.standard_id, t.standard_id)] = _cosine(
                    vectors[i], vectors[len(sources) + j]
                )
    out: list[CrosswalkRecord] = []
    no_signal = 0
    below = 0
    for s in sources:
        scored: list[tuple[float, str, StandardRef, CandidateScore, str]] = []
        for t in targets:
            score = score_pair(
                s,
                t,
                semantic=semantic.get((s.standard_id, t.standard_id)),
                embedding_model_version=hook.model_version if hook.enabled else None,
            )
            if score is None:
                no_signal += 1
                continue
            band = band_for(score.score, translation_uncertain=language_assessment(s, t).uncertain)
            if band is None:
                below += 1
                continue
            scored.append((score.score, t.standard_id, t, score, band))
        scored.sort(key=lambda row: (-row[0], row[1]))
        for _s, _tid, t, score, band in scored[:max_per_standard]:
            out.append(
                candidate_record(
                    catalogue,
                    graph,
                    s,
                    t,
                    score,
                    band,
                    generated_by=generated_by,
                    generated_at_utc=generated_at_utc,
                )
            )
    return CandidateRun(
        source_version_id=source_version_id,
        target_version_id=target_version_id,
        algorithm_version=ALGORITHM_VERSION,
        embedding=hook,
        source_standards=len(sources),
        target_standards=len(targets),
        candidates=tuple(out),
        skipped_no_signal=no_signal,
        skipped_below_threshold=below,
    )


def propose_candidate(
    catalogue: Catalogue,
    graph: AuthorityGraph | None,
    source_version_id: str,
    source_standard_id: str,
    target_version_id: str,
    target_standard_id: str,
    *,
    proposed_by: str,
    proposed_at_utc: str,
    rationale: str,
    source_language: str | None = None,
    target_language: str | None = None,
    as_of: date | None = None,
) -> CrosswalkRecord:
    """A human-proposed pair (an expert noticed a mapping the lexical rules
    cannot see — a translation, a differently worded strand). It is STILL a
    candidate: ``needs_review``, ``candidate_weak``, algorithm
    ``manual-proposal``; the proposer's rationale is an evidence locator.
    The proposer may not later review their own proposal (identity
    separation applies to ``generatedBy``). Both editions must be current."""
    graph = graph or get_graph()
    if not rationale.strip():
        raise ValueError("a proposal requires a rationale")
    if source_version_id == target_version_id:
        raise ValueError("source and target editions must differ")
    on = as_of or date.fromisoformat(proposed_at_utc[:10])
    assert_edition_current(graph, source_version_id, on)
    assert_edition_current(graph, target_version_id, on)
    sources = {
        s.standard_id: s
        for s in standards_for_edition(
            catalogue, graph, source_version_id, language=source_language
        )
    }
    targets = {
        t.standard_id: t
        for t in standards_for_edition(
            catalogue, graph, target_version_id, language=target_language
        )
    }
    if source_standard_id not in sources:
        raise LookupError(f"{source_standard_id} is not a standard of {source_version_id}")
    if target_standard_id not in targets:
        raise LookupError(f"{target_standard_id} is not a standard of {target_version_id}")
    s, t = sources[source_standard_id], targets[target_standard_id]
    if s.subject != t.subject:
        raise ValueError("a proposal must pair standards of the same subject")
    computed = score_pair(s, t)
    score = CandidateScore(
        algorithm_version=MANUAL_PROPOSAL_VERSION,
        score=computed.score if computed else 0.0,
        components=computed.components if computed else (),
        explanation=(
            f"proposed by {proposed_by}: {rationale.strip()}",
            "a proposal is a candidate; it asserts no relation until reviewed",
            *(computed.explanation if computed else ("no lexical/structural signal",)),
        ),
        embedding_model_version=None,
    )
    record = candidate_record(
        catalogue,
        graph,
        s,
        t,
        score,
        "candidate_weak",
        generated_by=proposed_by,
        generated_at_utc=proposed_at_utc,
    )
    return assert_valid(
        CrosswalkRecord(
            **{
                **record.__dict__,
                "superseded_by_crosswalk_id": None,
                "evidence_locators": (
                    *record.evidence_locators,
                    EvidenceLocator("reviewer_note", f"proposal:{proposed_by}:{rationale.strip()}"),
                ),
            }
        ),
        graph,
    )
