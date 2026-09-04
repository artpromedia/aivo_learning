"""
Coverage derivation — what the served catalogue actually PROVES about each
authority (CC-12).

The authority graph says which authorities exist. It says nothing about
content, and no row in it may be read as "seeded". This module derives the
coverage ladder from the catalogue that is really served, per authority,
edition, subject, grade band and language:

    registered → source_discovered → reference_ingested → crosswalked
               → content_grounded → training_eligible → certified

* ``registered``          — the authority is in the graph. Nothing more.
* ``source_discovered``   — a curriculum-sync source descriptor or a source
                            card names the authority.
* ``reference_ingested``  — catalogue skills are attributed to the authority's
                            framework family (through the packs that carry it).
* ``crosswalked``         — crosswalk rows exist for those references. The
                            catalogue has none today; a provider hook exists
                            for the crosswalk domain (CC-26) and defaults to 0.
* ``content_grounded``    — the references are served: APPROVED packs bound to
                            a district scope or the platform baseline.
* ``training_eligible``   — NEVER derived from curriculum presence. Only an
                            explicit rights provider (source cards with an
                            effective training-use grant, CC-11) may assert it.
* ``certified``           — only an explicit human certification record.

Attribution is deliberately conservative:

* a pack is attributed to the framework family named by its
  ``frameworkCode`` — never to the jurisdiction it happens to be served in
  (a CCSS pack served to a Texas district is CCSS coverage in US-TX, not
  TEKS coverage);
* an edition is attributed only when the owning authority has exactly ONE
  edition (``sole_edition``) or the pack declares one (``declared``);
  otherwise the cell's version is ``null`` (``unattributed``);
* content language is ``null`` (``unattributed``) unless a pack declares it —
  the catalogue does not carry content language today, and guessing it from
  the authority's primary language would be exactly the kind of implied
  claim this module exists to prevent.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from typing import Any

from curriculum_svc.authority_graph import (
    COVERAGE_STATES,
    Authority,
    AuthorityGraph,
    get_graph,
)
from curriculum_svc.catalogue import Catalogue, ContentPack

#: (authority_id, version_id | None, subject, grade_band, language | None) → count
CountProvider = Callable[[str, str | None, str, str, str | None], int]

_STATE_RANK = {state: i for i, state in enumerate(COVERAGE_STATES)}


def highest_state(states: Iterable[str]) -> str:
    best = "registered"
    for s in states:
        if _STATE_RANK.get(s, -1) > _STATE_RANK[best]:
            best = s
    return best


@dataclass(frozen=True)
class CoverageCell:
    authority_id: str
    version_id: str | None
    version_attribution: str  # sole_edition | declared | unattributed
    subject: str
    grade_band: str
    language: str | None
    reference_ingested: int
    crosswalked: int
    content_grounded: int
    training_eligible: int
    certified: int
    source_discovered: bool

    @property
    def state(self) -> str:
        if self.certified > 0:
            return "certified"
        if self.training_eligible > 0:
            return "training_eligible"
        if self.content_grounded > 0:
            return "content_grounded"
        if self.crosswalked > 0:
            return "crosswalked"
        if self.reference_ingested > 0:
            return "reference_ingested"
        if self.source_discovered:
            return "source_discovered"
        return "registered"

    def to_dict(self) -> dict[str, Any]:
        return {
            "authorityId": self.authority_id,
            "authorityVersionId": self.version_id,
            "versionAttribution": self.version_attribution,
            "subject": self.subject,
            "gradeBand": self.grade_band,
            "language": self.language,
            "counts": {
                "referenceIngested": self.reference_ingested,
                "crosswalked": self.crosswalked,
                "contentGrounded": self.content_grounded,
                "trainingEligible": self.training_eligible,
                "certified": self.certified,
            },
            "state": self.state,
        }


@dataclass
class _PackAttribution:
    pack: ContentPack
    family_id: str
    owner_authority_id: str
    version_id: str | None
    version_attribution: str
    jurisdiction_paths: tuple[tuple[str, ...], ...]
    served: bool


@dataclass
class CoverageProviders:
    """External evidence providers. Each defaults to "no evidence" — the
    honest value when the owning domain has not supplied any."""

    crosswalked: CountProvider | None = None
    training_eligible: CountProvider | None = None
    certified: CountProvider | None = None
    #: authority ids that an explicit human certification record names.
    certified_authorities: frozenset[str] = field(default_factory=frozenset)


def _zero(*_args: Any) -> int:
    return 0


def _attribute_packs(catalogue: Catalogue, graph: AuthorityGraph) -> list[_PackAttribution]:
    out: list[_PackAttribution] = []
    for pack in catalogue.list_packs(include_unserved=True):
        family = graph.family_for_legacy_code(pack.framework_code)
        if family is None:
            continue
        owner = graph.get_authority(family.owner_authority_id)
        if owner is None:
            continue
        declared_version = pack.authority_version_id
        if declared_version and graph.get_version(declared_version) is not None:
            version_id: str | None = declared_version
            attribution = "declared"
        else:
            own_editions = [e for e in owner.editions if e.authority_id == owner.authority_id]
            if len(own_editions) == 1:
                version_id = own_editions[0].version_id
                attribution = "sole_edition"
            else:
                version_id = None
                attribution = "unattributed"
        paths: list[tuple[str, ...]] = []
        for did in pack.district_ids:
            district = catalogue.get_district(did)
            if district is None:
                continue
            sub = graph.subdivision_for_region(district.country, district.region or district.state)
            paths.append((district.country, sub.code) if sub else (district.country,))
        served = pack.lifecycle_status == "approved" and (
            pack.scope == "aivo_global" or bool(pack.district_ids) or bool(pack.overlays)
        )
        out.append(
            _PackAttribution(
                pack=pack,
                family_id=family.family_id,
                owner_authority_id=owner.authority_id,
                version_id=version_id,
                version_attribution=attribution,
                jurisdiction_paths=tuple(sorted(set(paths))),
                served=served,
            )
        )
    return out


def source_discovered(a: Authority) -> bool:
    """``source_discovered`` evidence: a curriculum-sync source descriptor or
    a CC-11 source card names the authority, on the row or on any edition.
    The single definition every read (list, detail, coverage) must share."""
    if a.sync_source_ids or a.source_card_ids:
        return True
    return any(e.source_card_ids for e in a.editions)


def coverage_cells(
    catalogue: Catalogue,
    graph: AuthorityGraph | None = None,
    providers: CoverageProviders | None = None,
    *,
    authority_id: str | None = None,
) -> list[CoverageCell]:
    """Every (authority, version, subject, grade band, language) cell with
    at least one ingested reference, derived from the catalogue. Authorities
    with no references produce no cells — their coverage is ``registered``
    (or ``source_discovered``) and is reported by :func:`authority_coverage`.
    """
    graph = graph or get_graph()
    providers = providers or CoverageProviders()
    crosswalked = providers.crosswalked or _zero
    training = providers.training_eligible or _zero
    certified = providers.certified or _zero

    ingested: dict[tuple[str, str | None, str, str, str, None], set[str]] = {}
    grounded: dict[tuple[str, str | None, str, str, str, None], set[str]] = {}
    for att in _attribute_packs(catalogue, graph):
        if authority_id is not None and att.owner_authority_id != authority_id:
            continue
        for sid in att.pack.skill_ids:
            skill = catalogue.get_skill(sid)
            if skill is None:
                continue
            bands = skill.normalized_grade_bands or (skill.grade_band,)
            for band in bands:
                key = (
                    att.owner_authority_id,
                    att.version_id,
                    att.version_attribution,
                    skill.subject,
                    band,
                    None,
                )
                ingested.setdefault(key, set()).add(sid)
                if att.served:
                    grounded.setdefault(key, set()).add(sid)

    cells: list[CoverageCell] = []
    for key in sorted(ingested, key=lambda k: (k[0], k[1] or "", k[3], k[4])):
        aid, vid, attribution, subject, band, language = key
        authority = graph.get_authority(aid)
        cells.append(
            CoverageCell(
                authority_id=aid,
                version_id=vid,
                version_attribution=attribution,
                subject=subject,
                grade_band=band,
                language=language,
                reference_ingested=len(ingested[key]),
                crosswalked=crosswalked(aid, vid, subject, band, language),
                content_grounded=len(grounded.get(key, ())),
                training_eligible=training(aid, vid, subject, band, language),
                certified=certified(aid, vid, subject, band, language),
                source_discovered=bool(authority and source_discovered(authority)),
            )
        )
    return cells


def served_frameworks_by_jurisdiction(
    catalogue: Catalogue, graph: AuthorityGraph | None = None
) -> dict[tuple[str, ...], dict[str, int]]:
    """For every jurisdiction path a served pack is bound to, the framework
    families served there with their skill counts. This is how a state
    authority's page can say "CCSS content is served in districts of this
    state" WITHOUT that being counted as the state's own coverage."""
    graph = graph or get_graph()
    out: dict[tuple[str, ...], dict[str, int]] = {}
    for att in _attribute_packs(catalogue, graph):
        if not att.served:
            continue
        for path in att.jurisdiction_paths:
            for prefix_len in range(1, len(path) + 1):
                prefix = path[:prefix_len]
                bucket = out.setdefault(prefix, {})
                bucket[att.family_id] = bucket.get(att.family_id, 0) + len(att.pack.skill_ids)
    return out


def authority_coverage(
    catalogue: Catalogue,
    authority_id: str,
    graph: AuthorityGraph | None = None,
    providers: CoverageProviders | None = None,
    *,
    version_id: str | None = None,
    subject: str | None = None,
    grade_bands: Iterable[str] | None = None,
    language: str | None = None,
) -> dict[str, Any]:
    """Honest coverage summary for one authority, optionally narrowed to an
    edition / subject / grade bands / language. Counts are DERIVED from the
    catalogue every call — nothing here is hard-coded."""
    graph = graph or get_graph()
    providers = providers or CoverageProviders()
    authority = graph.authority(authority_id)
    cells = coverage_cells(catalogue, graph, providers, authority_id=authority_id)
    bands = set(grade_bands) if grade_bands is not None else None
    selected = [
        c
        for c in cells
        if (version_id is None or c.version_id == version_id)
        and (subject is None or c.subject == subject)
        and (bands is None or c.grade_band in bands)
        and (language is None or c.language == language)
    ]
    state = (
        highest_state(c.state for c in selected)
        if selected
        else ("source_discovered" if source_discovered(authority) else "registered")
    )
    if authority.authority_id in providers.certified_authorities and selected:
        state = "certified"
    totals = {
        "referenceIngested": sum(c.reference_ingested for c in selected),
        "crosswalked": sum(c.crosswalked for c in selected),
        "contentGrounded": sum(c.content_grounded for c in selected),
        "trainingEligible": sum(c.training_eligible for c in selected),
        "certified": sum(c.certified for c in selected),
    }
    served = served_frameworks_by_jurisdiction(catalogue, graph)
    in_jurisdiction = (
        served.get(authority.jurisdiction_path, {}) if authority.jurisdiction_path else {}
    )
    served_here = [
        {
            "frameworkFamilyId": fid,
            "ownerAuthorityId": graph.families[fid].owner_authority_id,
            "skills": n,
            "isOwnFramework": fid == authority.framework_family_id,
        }
        for fid, n in sorted(in_jurisdiction.items())
        if fid in graph.families
    ]
    return {
        "authorityId": authority.authority_id,
        "state": state,
        "contentServed": totals["contentGrounded"] > 0,
        "trainingEligible": totals["trainingEligible"] > 0,
        "certified": state == "certified",
        "sourceDiscovered": source_discovered(authority),
        "totals": totals,
        "cells": [c.to_dict() for c in selected],
        "frameworksServedInJurisdiction": served_here,
        "derivedFrom": {
            "curriculumVersion": catalogue.curriculum_version,
            "graphVersion": graph.graph_version,
        },
        "note": (
            "Counts derive from the served catalogue. 'registered' means the authority "
            "exists in the graph and nothing more; a framework served in this jurisdiction "
            "that is not the authority's own is listed separately and is not its coverage."
        ),
    }


def coverage_summary(
    catalogue: Catalogue,
    graph: AuthorityGraph | None = None,
    providers: CoverageProviders | None = None,
) -> dict[str, Any]:
    """Graph-wide summary: counts per country / authority type / coverage
    state, plus every authority's state. Evidence artifacts and the admin
    coverage read both consume this."""
    graph = graph or get_graph()
    providers = providers or CoverageProviders()
    cells = coverage_cells(catalogue, graph, providers)
    best_by_authority: dict[str, str] = {}
    for c in cells:
        current = best_by_authority.get(c.authority_id, "registered")
        best_by_authority[c.authority_id] = highest_state((current, c.state))
    per_authority: list[dict[str, Any]] = []
    by_state: dict[str, int] = dict.fromkeys(COVERAGE_STATES, 0)
    by_country: dict[str, dict[str, int]] = {}
    by_type: dict[str, dict[str, int]] = {}
    for a in sorted(graph.authorities.values(), key=lambda a: a.authority_id):
        state = best_by_authority.get(
            a.authority_id, "source_discovered" if source_discovered(a) else "registered"
        )
        if (
            a.authority_id in providers.certified_authorities
            and a.authority_id in best_by_authority
        ):
            state = "certified"
        by_state[state] += 1
        country = a.country or "(international)"
        by_country.setdefault(country, dict.fromkeys(COVERAGE_STATES, 0))[state] += 1
        by_type.setdefault(a.authority_type, dict.fromkeys(COVERAGE_STATES, 0))[state] += 1
        per_authority.append(
            {
                "authorityId": a.authority_id,
                "authorityType": a.authority_type,
                "country": a.country,
                "state": state,
                "editions": len(a.editions),
            }
        )
    return {
        "graphVersion": graph.graph_version,
        "curriculumVersion": catalogue.curriculum_version,
        "authorities": len(graph.authorities),
        "byCoverageState": by_state,
        "byCountry": by_country,
        "byAuthorityType": by_type,
        "cells": len(cells),
        "perAuthority": per_authority,
    }
