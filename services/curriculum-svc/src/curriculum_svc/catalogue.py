"""
In-memory catalogue loaded from the bundled `data/skill_graphs.json`
snapshot. The catalogue is the read-only source of truth for the
service: callers ask "what skills exist?" and "what's the prerequisite
chain to skill X?" and get back deterministic results.

District scoping is enforced here, not in callers. Enrollment can pass a
learner ZIP code to the curriculum API, the catalogue resolves it to a
home district, and only content packs assigned to that district are
eligible to be served.

BX10: ONE district id. A US catalogue district carries its NCES LEAID
(``tx-houston-isd`` ↔ ``4823640``), ``get_district`` accepts either, and a
ZIP resolves through the SAME NCES directory identity-svc uses — never
through the catalogue's own ``zipCodes`` list, which stays as descriptive
metadata. A ZIP inside exactly ONE NCES LEA names the catalogue district
carrying that LEAID. A ZIP that spans SEVERAL LEAs names nothing: like
identity-svc's ``multiple_candidates`` (FX10), every candidate is returned
ranked by area weight and the family chooses — the highest-weight LEA is
never treated as a decision (``21226`` is 50.16% Baltimore City and 49.84%
Anne Arundel).
Only a district WITHOUT an LEAID (hand-built test catalogues, authored store
rows) still binds its explicit ``zipCodes``; the production snapshot
compiler refuses a US district without a valid LEAID, so that path never
answers in production.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from importlib import resources
from typing import Protocol

from curriculum_svc.frameworks import get_framework, normalize_country
from curriculum_svc.grade_schemes import (
    BandLabelNotRecognizedError,
    SchemeNotMappedError,
    label_key,
    normalized_bands,
    resolve_bands_any_scheme,
    scheme_for_country,
)
from curriculum_svc.jurisdiction import (
    AUTHORITY_PIN_SCOPES,
    AuthorityPin,
    JurisdictionNotSeededError,
    MalformedJurisdictionError,
    ResolvedJurisdiction,
    UnknownJurisdictionError,
)

_ZIP5_RE = re.compile(r"^\d{5}$")


class _HasGradeBands(Protocol):
    # Read-only: Skill and ContentPack are frozen dataclasses.
    @property
    def grade_band(self) -> str: ...

    @property
    def normalized_grade_bands(self) -> tuple[str, ...]: ...


def matches_grade_band(row: _HasGradeBands, requested: str) -> bool:
    """Whether a skill/pack belongs to the requested grade band (GL-A4-3).

    Before this, band filtering was an exact string comparison against the
    jurisdiction-NATIVE label, so a query for "3" could never match Nigeria's
    "Primary-3" and a query for "K" could never match England's "Year-1".
    International content compiled into the snapshot and was then dropped by
    every band-matched query — present, counted as coverage, reachable by
    nobody.

    A row matches when the request equals its native label (so a caller that
    already speaks the jurisdiction's vocabulary keeps working), or when the
    request is one of the AIVO bands the native label covers. Spans match on
    any band they cover.

    A row whose `normalized_grade_bands` is empty predates this compilation
    step; it falls back to native-only comparison rather than matching
    nothing, so an older snapshot degrades to the previous behaviour instead
    of silently emptying the catalogue.
    """
    native = row.grade_band
    if requested == native:
        return True
    normalized = row.normalized_grade_bands
    if not normalized:
        return False
    if requested in normalized:
        return True
    # Tolerate spelling variants of the native label ("Year 1" vs "Year-1").
    return label_key(requested) == label_key(native)


@dataclass(frozen=True)
class Skill:
    id: str
    subject: str
    grade_band: str
    label: str
    summary: str
    prerequisites: tuple[str, ...]
    # GL-A4-3: the AIVO bands this skill's jurisdiction-native `grade_band`
    # covers (a span like UAE "Cycle 1" covers several). The native label
    # stays authoritative for display; this is the routable projection.
    # Defaults to empty: a hand-built catalogue or a pre-GL-A4-3 snapshot
    # falls back to native-label comparison in `matches_grade_band` rather
    # than matching nothing.
    normalized_grade_bands: tuple[str, ...] = ()
    # Provenance: the authoritative standard/document this skill cites
    # (e.g. "NERDC Primary Mathematics, P3 Number"). Empty for older US
    # snapshot rows. Surfaced so consumers can audit where a code came from.
    source: str = ""
    # GL-A4-5: SPDX-style license id; None = unspecified (never fabricated).
    license: str | None = None
    # GL-A4-4: ids of the misconceptions that obstruct this skill.
    misconception_ids: tuple[str, ...] = ()
    # BX10: a STATE standard's own code ("ZZ.M.1.1"), its position in the
    # state's published order, and the CCSS-anchored skill ids it crosswalks
    # to. Empty for every non-state skill.
    state_code: str | None = None
    state_order: int | None = None
    crosswalk: tuple[str, ...] = ()
    #: True only for the synthetic test-fixture state; never served.
    synthetic: bool = False


@dataclass(frozen=True)
class Misconception:
    """GL-A4-4: a specific WRONG understanding that blocks a skill.

    `indicators` are observable signals (typical incorrect answers / error
    patterns) so a scorer can RECOGNIZE the misconception. Nothing here
    asserts a learner holds one — this is the vocabulary, not a diagnosis.
    """

    id: str
    subject: str
    label: str
    description: str = ""
    indicators: tuple[str, ...] = ()
    source: str = ""


@dataclass(frozen=True)
class District:
    id: str
    name: str
    state: str
    zip_codes: tuple[str, ...]
    # schemaVersion 2: jurisdiction generalisation. US districts default to
    # country "US" with region == state so existing snapshots load unchanged.
    country: str = "US"
    region: str | None = None
    # BX10: the NCES LEA id (7 digits) — the canonical district key the rest
    # of the platform persists. None outside the US and for hand-built rows.
    leaid: str | None = None
    synthetic: bool = False


@dataclass(frozen=True)
class ContentPack:
    id: str
    title: str
    subject: str
    grade_band: str
    skill_ids: tuple[str, ...]
    district_ids: tuple[str, ...]
    #: GL-A4-3 — see Skill.normalized_grade_bands.
    normalized_grade_bands: tuple[str, ...] = ()
    # schemaVersion 2: the framework this pack's standards belong to.
    framework_code: str = ""
    # GL-A4-2: "district" packs are visible only to their listed districts;
    # "aivo_global" packs are platform-approved baseline coverage. A named
    # non-US jurisdiction serves its scoped packs, excluding the baseline.
    scope: str = "district"
    # GL-A4-5: authoring lifecycle. Only `approved` packs are served; legacy
    # snapshot packs default to approved so existing serving is unchanged.
    lifecycle_status: str = "approved"
    # SPDX-style license id; None = unspecified.
    license: str | None = None
    # Tombstone timestamp when retired (ISO string); None while live.
    retired_at: str | None = None
    # GL-A4-6: narrower-than-district bindings, as (scope_type, scope_id)
    # pairs — "school"/"class"/"learner". A pack with overlay bindings is
    # served to those scopes IN ADDITION to its district list.
    overlays: tuple[tuple[str, str], ...] = ()
    # CC-12: the exact authority EDITION this pack's standards were taken
    # from (``curriculum_authorities.json`` versionId), when the source
    # declares one. None = unattributed; coverage then falls back to the
    # owning authority's sole edition or reports the version as null. Never
    # guessed from the framework code.
    authority_version_id: str | None = None
    # BX10: what these standards ARE for the districts they serve:
    #   "ccss"            — official CCSS text served to a CCSS state,
    #   "ccss_proxy"      — official CCSS text served as a STAND-IN for a
    #                       state's own standards that are not ingested,
    #   "state_standards" — a state's own published standards, admitted by
    #                       the terms gate (state_standards.terms_verdict),
    #   ""                — anything else (seed, intl, district-authored).
    # A state_standards pack SUPERSEDES the ccss_proxy pack of the same
    # subject and band for the districts it serves (see list_packs).
    standards_role: str = ""
    state_code: str | None = None
    synthetic: bool = False


#: identity-svc ``ZipResolutionStatus`` values this resolver can produce
#: (``invalid_zip`` is a raised ValueError here).
ZIP_MATCH_STATUSES: tuple[str, ...] = ("single_candidate", "multiple_candidates", "no_match")


@dataclass(frozen=True)
class ZipCandidate:
    """One NCES LEA a ZIP overlaps, and the catalogue district carrying its
    LEAID (``None`` when that LEA has no catalogue scope yet)."""

    leaid: str
    name: str
    state: str
    weight: float
    district_id: str | None


@dataclass(frozen=True)
class ZipDistrictMatch:
    """What a ZIP says about the learner's district — identity-svc's
    ``ZipDistrictResolution`` decision, over the same NCES data.

    ``district`` is set ONLY for ``single_candidate`` (one LEA, mapped to a
    catalogue district, or a no-LEAID district's explicit ZIP binding). For
    ``multiple_candidates`` it is always ``None``: ``candidates`` lists every
    overlapping LEA ranked by weight, and the choice is the family's."""

    zip: str
    status: str
    district: District | None
    candidates: tuple[ZipCandidate, ...]

    @property
    def selection_required(self) -> bool:
        return self.status == "multiple_candidates"

    def describe_candidates(self) -> str:
        """``"2400090 Baltimore City Public Schools, MD (50.16%) → md-…"``, …"""
        parts = []
        for c in self.candidates:
            scope = c.district_id or "no catalogue scope"
            parts.append(f"{c.leaid} {c.name}, {c.state} ({c.weight:.2%}) → {scope}")
        return "; ".join(parts)


class Catalogue:
    """Read-only curriculum catalogue."""

    def __init__(
        self,
        skills: Iterable[Skill],
        content_packs: Iterable[ContentPack],
        districts: Iterable[District] = (),
        curriculum_version: str = "",
        misconceptions: Iterable[Misconception] = (),
        authority_pins: Iterable[AuthorityPin] = (),
        nces_directory: object | None = None,
    ):
        # GL-A4-1: the graph-content version every consumer pins
        # (VersionPins.curriculumVersion). Computed at snapshot compile time
        # as a content hash; empty only for hand-built test catalogues.
        self.curriculum_version = curriculum_version
        self._by_id: dict[str, Skill] = {s.id: s for s in skills}
        self._packs: dict[str, ContentPack] = {p.id: p for p in content_packs}
        self._districts: dict[str, District] = {d.id: d for d in districts}
        # GL-A4-4: the misconception vocabulary, by id.
        self._misconceptions: dict[str, Misconception] = {m.id: m for m in misconceptions}
        # CC-12: explicit school / district / homeschool-learner authority
        # pins. The bundled snapshot carries none; the mutable stores do.
        self._authority_pins: tuple[AuthorityPin, ...] = tuple(authority_pins)
        # BX10: LEAID → district, and the explicit-ZIP binding for districts
        # that carry NO LEAID (hand-built catalogues only — see module doc).
        self._district_by_leaid: dict[str, District] = {}
        self._district_by_zip: dict[str, District] = {}
        for district in self._districts.values():
            if district.leaid:
                self._district_by_leaid[district.leaid] = district
            else:
                for zip_code in district.zip_codes:
                    self._district_by_zip[zip_code] = district
        # Injected for tests; None → the bundled NCES directory, loaded on
        # first ZIP lookup (callers that never resolve a ZIP never load it).
        self._nces = nces_directory

    # ── Authority pins (CC-12) ────────────────────────────────────────

    def authority_pins(
        self, scope_type: str | None = None, scope_id: str | None = None
    ) -> list[AuthorityPin]:
        """Explicit authority pins, optionally filtered by scope. Sorted for
        deterministic responses. Effective-date filtering is the resolver's
        job (it knows ``as_of``)."""
        out = [
            p
            for p in self._authority_pins
            if (scope_type is None or p.scope_type == scope_type)
            and (scope_id is None or p.scope_id == scope_id)
        ]
        return sorted(
            out, key=lambda p: (p.scope_type, p.scope_id, p.effective_from or "", p.authority_id)
        )

    # ── District resolution ──────────────────────────────────────────

    @staticmethod
    def normalize_zip_code(zip_code: str) -> str:
        """Return a normalized US ZIP5 value. Accepts ZIP+4 by truncating
        to the first five digits. Raises ValueError for malformed input.
        """
        candidate = zip_code.strip()
        if len(candidate) >= 5:
            candidate = candidate[:5]
        if not _ZIP5_RE.match(candidate):
            raise ValueError("zipCode must contain a valid 5-digit ZIP code.")
        return candidate

    def has_nces_districts(self) -> bool:
        """Whether any district carries an LEAID (ZIPs then resolve via NCES)."""
        return bool(self._district_by_leaid)

    def nces_directory(self):
        """The NCES directory ZIPs resolve through (bundled unless injected)."""
        if self._nces is None:
            from curriculum_svc.nces_directory import bundled_directory

            self._nces = bundled_directory()
        return self._nces

    def resolve_zip_nces(self, zip_code: str):
        """The raw NCES resolution of a ZIP (dominant + alternates), exactly
        what identity-svc's zip-district-resolver answers from the same data."""
        return self.nces_directory().resolve_zip(self.normalize_zip_code(zip_code))

    def match_zip(self, zip_code: str) -> ZipDistrictMatch:
        """ZIP → identity-svc's decision over the same NCES data.

        * ONE overlapping LEA → ``single_candidate``; ``district`` is the
          catalogue district carrying that LEAID, or ``None`` when the LEA
          has no catalogue scope yet (an honest gap, never a neighbour).
        * SEVERAL overlapping LEAs → ``multiple_candidates``; ``district`` is
          ``None`` however lopsided the weights — nothing is picked.
        * No overlap → ``no_match``.

        A district WITHOUT an LEAID keeps its explicit ZIP binding, consulted
        only when NCES names no candidate decision (hand-built catalogues;
        the production compiler refuses a US district without an LEAID).
        Raises ``ValueError`` for a malformed ZIP.
        """
        zip5 = self.normalize_zip_code(zip_code)
        explicit = self._district_by_zip.get(zip5)
        if not self._district_by_leaid:
            return ZipDistrictMatch(
                zip5,
                "single_candidate" if explicit else "no_match",
                explicit,
                (),
            )
        resolution = self.nces_directory().resolve_zip(zip5)
        candidates: list[ZipCandidate] = []
        seen: set[str] = set()
        for overlap in resolution.overlaps:
            d = overlap.district
            if d.leaid in seen:
                continue
            seen.add(d.leaid)
            hit = self._district_by_leaid.get(d.leaid)
            candidates.append(
                ZipCandidate(d.leaid, d.name, d.state, overlap.weight, hit.id if hit else None)
            )
        if len(candidates) > 1:
            return ZipDistrictMatch(zip5, "multiple_candidates", None, tuple(candidates))
        if len(candidates) == 1:
            only = candidates[0]
            district = self._district_by_leaid.get(only.leaid) if only.district_id else explicit
            return ZipDistrictMatch(zip5, "single_candidate", district, tuple(candidates))
        return ZipDistrictMatch(zip5, "single_candidate" if explicit else "no_match", explicit, ())

    def resolve_district_by_zip(self, zip_code: str) -> District | None:
        """The catalogue district a ZIP names, or ``None``.

        ``None`` both for a ZIP that names no catalogue district and for a
        ZIP that spans several NCES LEAs (no district is picked — see
        :meth:`match_zip`, which tells the two apart)."""
        return self.match_zip(zip_code).district

    def get_district(self, district_id: str) -> District | None:
        """A district by catalogue id OR by 7-digit NCES LEAID (BX10)."""
        return self._districts.get(district_id) or self._district_by_leaid.get(district_id)

    def list_districts(
        self,
        country: str | None = None,
        region: str | None = None,
    ) -> list[District]:
        """All districts, optionally filtered by country and/or region
        (both case-insensitive). Sorted by id for deterministic responses."""
        out: list[District] = []
        for d in self._districts.values():
            if country is not None and d.country.upper() != country.upper():
                continue
            if region is not None and (d.region or "").lower() != region.lower():
                continue
            out.append(d)
        return sorted(out, key=lambda d: d.id)

    @staticmethod
    def validate_postal_code(country: str, postal_code: str | None) -> str | None:
        """Per-country postal validation, replacing the global ZIP5-only
        rule. US requires a valid 5-digit ZIP; other countries treat the
        postal code as optional metadata (resolution is by country/region).
        Raises :class:`MalformedJurisdictionError` for an invalid US ZIP."""
        if normalize_country(country) == "US":
            if not postal_code:
                return None
            try:
                return Catalogue.normalize_zip_code(postal_code)
            except ValueError as exc:
                raise MalformedJurisdictionError(str(exc)) from exc
        return postal_code.strip() if postal_code else None

    def resolve_jurisdiction(
        self,
        country: str,
        region: str | None = None,
        district_id: str | None = None,
        postal_code: str | None = None,
    ) -> ResolvedJurisdiction:
        """Resolve ``{country, region?, district?, postalCode?}`` to a
        concrete district scope plus its governing framework.

        US resolves by ZIP/district; other countries by country (+region).
        A recognised-but-unseeded country raises
        :class:`JurisdictionNotSeededError` — never a silent US fallback.
        """
        normalized_country = normalize_country(country)
        if not normalized_country:
            raise MalformedJurisdictionError("country is required")

        framework = get_framework(normalized_country)
        if framework is None:
            raise UnknownJurisdictionError(
                f"no curriculum framework registered for country '{normalized_country}'"
            )

        region_out: str | None
        if normalized_country == "US":
            district = self._resolve_us_district(district_id, postal_code)
            region_out = district.region or district.state
        else:
            district = self._resolve_intl_district(normalized_country, region, district_id)
            region_out = region or district.region

        return ResolvedJurisdiction(
            country=normalized_country,
            region=region_out,
            district_id=district.id,
            district_name=district.name,
            framework_code=framework.standards_code,
            framework_name=framework.framework,
            grade_band_scheme=framework.grade_band_scheme,
        )

    def _resolve_us_district(self, district_id: str | None, postal_code: str | None) -> District:
        if district_id:
            district = self.get_district(district_id)
            if district is None:
                raise JurisdictionNotSeededError(
                    f"no curriculum seeded for district '{district_id}'"
                )
            return district
        normalized = self.validate_postal_code("US", postal_code)
        if not normalized:
            raise MalformedJurisdictionError(
                "US jurisdictions require a postalCode (ZIP) or districtId"
            )
        match = self.match_zip(normalized)
        if match.selection_required:
            raise JurisdictionNotSeededError(
                f"ZIP code {normalized} spans {len(match.candidates)} school districts "
                f"({match.describe_candidates()}); a districtId is required — none is inferred"
            )
        district = match.district
        if district is None:
            raise JurisdictionNotSeededError(
                f"no district curriculum mapping found for ZIP code {normalized}"
            )
        return district

    def _resolve_intl_district(
        self, country: str, region: str | None, district_id: str | None
    ) -> District:
        """LEGACY district-scope lookup. Names a district only when the
        caller's evidence identifies exactly one: an explicit ``district_id``,
        or a country/region bucket containing a single district. A bare
        country code that is a LOSSY legacy alias (``GB`` = four nations,
        ``AE`` = federal + emirates + school frameworks, …) never selects a
        district, and a bucket with several districts never yields its first
        member — nothing is inferred (CC-12). The HTTP routes no longer use
        this path; they resolve through ``AuthorityResolver``."""
        from curriculum_svc.authority_graph import get_graph

        candidates = self.list_districts(country=country, region=region)
        scope = country + (f"-{region}" if region else "")
        if not candidates:
            raise JurisdictionNotSeededError(f"no curriculum seeded for {scope}")
        if district_id:
            match = next((d for d in candidates if d.id == district_id), None)
            if match is None:
                raise JurisdictionNotSeededError(
                    f"district '{district_id}' is not seeded for {country}"
                )
            return match
        alias = get_graph().alias(country)
        if alias is not None and alias.lossy and not region:
            raise JurisdictionNotSeededError(
                f"'{country}' is a legacy alias that collapsed several authorities "
                f"({alias.loss_reason}); a region or districtId is required — no district "
                "is inferred from a bare country code"
            )
        if len(candidates) > 1:
            raise JurisdictionNotSeededError(
                f"{scope} has {len(candidates)} seeded districts "
                f"({', '.join(d.id for d in candidates)}); a districtId is required — "
                "none is inferred"
            )
        return candidates[0]

    # ── Lookups ──────────────────────────────────────────────────────

    def get_skill(self, skill_id: str) -> Skill | None:
        return self._by_id.get(skill_id)

    def list_skills(
        self,
        subject: str | None = None,
        grade_band: str | None = None,
        district_id: str | None = None,
    ) -> list[Skill]:
        allowed_skill_ids: set[str] | None = None
        if district_id is not None:
            # Availability derives from packs WITHOUT the grade filter: a
            # pack's gradeBand is a coarse label (the aivo_global seed packs
            # span "K-12"), while each skill row carries its real gradeBand —
            # the per-skill filter below is the truth.
            allowed_skill_ids = {
                skill_id
                for pack in self.list_packs(subject=subject, district_id=district_id)
                for skill_id in pack.skill_ids
            }
        out: list[Skill] = []
        for s in self._by_id.values():
            if allowed_skill_ids is not None and s.id not in allowed_skill_ids:
                continue
            if subject is not None and s.subject != subject:
                continue
            if grade_band is not None and not matches_grade_band(s, grade_band):
                continue
            out.append(s)
        # Stable order — sort by id so callers get a deterministic response.
        return sorted(out, key=lambda s: s.id)

    def list_packs(
        self,
        subject: str | None = None,
        grade_band: str | None = None,
        district_id: str | None = None,
        include_unserved: bool = False,
    ) -> list[ContentPack]:
        """Served packs by default (GL-A4-5): only `approved` lifecycle state
        reaches learners. `include_unserved=True` returns every pack
        regardless of lifecycle — for authoring/admin views only."""
        include_global = self._serves_global_baseline(district_id)
        out: list[ContentPack] = []
        for p in self._packs.values():
            # GL-A4-5: draft / in_review / retired packs are authored but not
            # served. A retired pack is a tombstone, not a live pack.
            if not include_unserved and p.lifecycle_status != "approved":
                continue
            if p.scope == "aivo_global":
                if not include_global:
                    continue
            elif district_id is not None and district_id not in p.district_ids:
                continue
            if subject is not None and p.subject != subject:
                continue
            if grade_band is not None and not matches_grade_band(p, grade_band):
                continue
            out.append(p)
        if district_id is not None:
            out = self._supersede_ccss_proxies(district_id, out, include_unserved)
        return sorted(out, key=lambda p: p.id)

    def _serves_global_baseline(self, district_id: str | None) -> bool:
        """Platform seed content has no evidence of non-US jurisdiction alignment."""
        district = self.get_district(district_id) if district_id is not None else None
        return district is None or district.country.upper() == "US"

    def _supersede_ccss_proxies(
        self, district_id: str, packs: list[ContentPack], include_unserved: bool
    ) -> list[ContentPack]:
        """BX10 seam: a gate-admitted STATE pack serving this district replaces
        the CCSS proxy pack of the same subject whose bands it covers. Bands
        a state pack does not cover keep the proxy — a partial state import
        never empties a grade. Computed over ALL the district's packs (not the
        filtered list) so a grade filter cannot resurrect a superseded proxy."""
        state_cover: set[tuple[str, str]] = set()
        for p in self._packs.values():
            if (
                p.standards_role == "state_standards"
                and district_id in p.district_ids
                and (include_unserved or p.lifecycle_status == "approved")
            ):
                for band in p.normalized_grade_bands or (p.grade_band,):
                    state_cover.add((p.subject, band))
        if not state_cover:
            return packs
        return [
            p
            for p in packs
            if not (
                p.standards_role == "ccss_proxy"
                and any(
                    (p.subject, band) in state_cover
                    for band in p.normalized_grade_bands or (p.grade_band,)
                )
            )
        ]

    # GL-A4-6: overlay precedence, narrowest first. A learner overlay wins
    # over their class, which wins over the school, which wins over the
    # district's own packs. The aivo_global baseline is the US floor.
    OVERLAY_PRECEDENCE = ("learner", "class", "school")

    def resolve_packs_for_scope(
        self,
        district_id: str | None = None,
        school_id: str | None = None,
        class_id: str | None = None,
        learner_id: str | None = None,
        subject: str | None = None,
        grade_band: str | None = None,
    ) -> list[ContentPack]:
        """Packs serving a learner at their NARROWEST bound scope (GL-A4-6).

        If any overlay matches at a narrower scope, ONLY that scope's packs
        are returned — an accelerated class does not also receive the
        district's default sequence for the same subject. With no overlay
        match the result is exactly the district resolution (so existing
        callers are unaffected), which includes the aivo_global baseline for
        US districts.
        """
        scope_ids = {"learner": learner_id, "class": class_id, "school": school_id}
        served = self.list_packs(subject=subject, grade_band=grade_band)
        if not self._serves_global_baseline(district_id):
            served = [p for p in served if p.scope != "aivo_global"]
        for scope_type in self.OVERLAY_PRECEDENCE:
            scope_id = scope_ids.get(scope_type)
            if not scope_id:
                continue
            matched = [p for p in served if (scope_type, scope_id) in p.overlays]
            if matched:
                return sorted(matched, key=lambda p: p.id)
        # No overlay matched: the district view. An overlay-BOUND pack is
        # excluded here even when it lists the district — binding a pack to a
        # school/class/learner is what makes it that scope's pack, so it must
        # not leak into the district's default sequence.
        if district_id is None:
            return [p for p in served if not p.overlays]
        return [
            p
            for p in self.list_packs(
                subject=subject, grade_band=grade_band, district_id=district_id
            )
            if not p.overlays
        ]

    # ── Misconceptions (GL-A4-4) ─────────────────────────────────────

    def get_misconception(self, misconception_id: str) -> Misconception | None:
        return self._misconceptions.get(misconception_id)

    def list_misconceptions(self, subject: str | None = None) -> list[Misconception]:
        out = [m for m in self._misconceptions.values() if subject is None or m.subject == subject]
        return sorted(out, key=lambda m: m.id)

    def misconceptions_for_skill(self, skill_id: str) -> list[Misconception]:
        """Misconceptions that obstruct a skill. An id with no authored
        misconception row is skipped — a dangling binding never invents one."""
        skill = self._by_id.get(skill_id)
        if skill is None:
            return []
        found = [self._misconceptions.get(mid) for mid in skill.misconception_ids]
        return sorted((m for m in found if m is not None), key=lambda m: m.id)

    def skills_for_packs(
        self,
        packs: Iterable[ContentPack],
        subject: str | None = None,
        grade_band: str | None = None,
    ) -> list[Skill]:
        """Skills carried by exactly the given packs (F12-1).

        The skill list of a lookup response must derive FROM the packs that
        response actually serves — one response never mixes a district-wide
        skill union with overlay-resolved packs. Pack membership decides
        availability; the per-skill subject/grade filters are the truth for
        banding (a pack's own gradeBand is a coarse label), mirroring
        :meth:`list_skills`.
        """
        allowed_skill_ids = {skill_id for pack in packs for skill_id in pack.skill_ids}
        out: list[Skill] = []
        for s in self._by_id.values():
            if s.id not in allowed_skill_ids:
                continue
            if subject is not None and s.subject != subject:
                continue
            if grade_band is not None and not matches_grade_band(s, grade_band):
                continue
            out.append(s)
        return sorted(out, key=lambda s: s.id)

    @staticmethod
    def skill_is_available_to_scope(skill_id: str, packs: Iterable[ContentPack]) -> bool:
        """Whether one of the RESOLVED packs carries the skill — the
        scope-aware twin of :meth:`skill_is_available_to_district` for
        overlay-resolved lookups (F12-1)."""
        return any(skill_id in pack.skill_ids for pack in packs)

    def skill_is_available_to_district(self, skill_id: str, district_id: str) -> bool:
        # F12-1: an overlay-BOUND pack is that school/class/learner scope's
        # pack, not the district's — it must not make its skills available
        # district-wide even when it lists the district.
        return any(
            skill_id in pack.skill_ids
            for pack in self.list_packs(district_id=district_id)
            if not pack.overlays
        )

    def prerequisite_path(self, skill_id: str, district_id: str | None = None) -> list[Skill]:
        """Topologically-sorted prerequisite chain leading up to `skill_id`,
        prerequisites first. Returns `[]` if the skill is unknown.
        Cycles are tolerated by skipping already-visited nodes.

        When `district_id` is supplied, the path is filtered so callers
        only receive prerequisite skills available through that district's
        approved content packs.
        """
        target = self._by_id.get(skill_id)
        if target is None:
            return []
        order: list[Skill] = []
        visited: set[str] = set()

        def visit(node: Skill) -> None:
            if node.id in visited:
                return
            visited.add(node.id)
            for pre_id in node.prerequisites:
                pre = self._by_id.get(pre_id)
                if pre is not None:
                    visit(pre)
            order.append(node)

        visit(target)
        # Drop the target itself from the path — callers asked for the
        # *prerequisites*. The target is appended last by `visit`.
        path = order[:-1]
        if district_id is not None:
            path = [s for s in path if self.skill_is_available_to_district(s.id, district_id)]
        return path


# ── Loader ────────────────────────────────────────────────────────────


def _derive_bands(native: str, country: str | None) -> tuple[str, ...]:
    """Normalized bands for a row the snapshot compiler did not annotate.

    The compiled snapshot carries `normalizedGradeBands` for every row
    (build_snapshot.py resolves them fail-closed). This fallback covers the
    other two stores: rows read from Postgres and rows just written by the
    authoring API, neither of which goes through the compiler.

    Deriving here rather than persisting a column is deliberate — the bands
    are a PROJECTION of the native label through the band table, so
    computing them at load keeps every deployment consistent with the table
    it actually ships, instead of leaving stale rows behind when the table
    changes.

    Returns () when the label cannot be resolved. That is honest absence,
    not an error: `matches_grade_band` falls back to native-label comparison,
    which is exactly the pre-GL-A4-3 behaviour — a row we cannot project is
    no worse off than before, and never silently placed on a wrong rung.
    """
    if country:
        try:
            return normalized_bands(native, scheme_for_country(country).code)
        except (SchemeNotMappedError, BandLabelNotRecognizedError):
            return ()
    return resolve_bands_any_scheme(native) or ()


def _parse_snapshot(raw: dict) -> Catalogue:
    # District → country, so a pack (and through it, a skill) can be
    # resolved under the scheme that actually governs it.
    country_by_district = {
        d["id"]: normalize_country(d.get("country", "US")) or "US" for d in raw.get("districts", [])
    }

    def _pack_country(p: dict) -> str | None:
        countries = {
            country_by_district[did]
            for did in p.get("districtIds", [])
            if did in country_by_district
        }
        # One unambiguous jurisdiction, or none — a pack spanning two
        # countries has no single scheme and falls to consensus resolution.
        return countries.pop() if len(countries) == 1 else None

    skill_country: dict[str, str] = {}
    for p in raw.get("contentPacks", []):
        country = _pack_country(p)
        if country is None:
            continue
        for sid in p.get("skillIds", []):
            # A skill carried by packs from two countries is left unattributed
            # rather than resolved under an arbitrary one.
            if skill_country.setdefault(sid, country) != country:
                skill_country[sid] = ""

    skills = [
        Skill(
            id=s["id"],
            subject=s["subject"],
            grade_band=s["gradeBand"],
            normalized_grade_bands=tuple(s.get("normalizedGradeBands") or ())
            or _derive_bands(s["gradeBand"], skill_country.get(s["id"]) or None),
            label=s.get("label", ""),
            summary=s.get("summary", ""),
            prerequisites=tuple(s.get("prerequisites", [])),
            source=s.get("source", ""),
            license=s.get("license"),
            misconception_ids=tuple(s.get("misconceptionIds") or []),
            state_code=s.get("stateCode") or None,
            state_order=int(s["stateOrder"]) if s.get("stateOrder") is not None else None,
            crosswalk=tuple(s.get("crosswalk") or ()),
            synthetic=bool(s.get("synthetic", False)),
        )
        for s in raw.get("skills", [])
    ]
    misconceptions = [
        Misconception(
            id=m["id"],
            subject=m.get("subject", ""),
            label=m.get("label", ""),
            description=m.get("description", ""),
            indicators=tuple(m.get("indicators") or []),
            source=m.get("source", ""),
        )
        for m in raw.get("misconceptions", [])
    ]
    districts = [
        District(
            id=d["id"],
            name=d.get("name", d["id"]),
            state=d.get("state", ""),
            zip_codes=tuple(str(z) for z in d.get("zipCodes", [])),
            # schemaVersion 1 snapshots omit these — default to US, with the
            # state standing in as the region so US resolution is unchanged.
            country=normalize_country(d.get("country", "US")) or "US",
            region=d.get("region") or d.get("state") or None,
            leaid=str(d["leaid"]) if d.get("leaid") else None,
            synthetic=bool(d.get("synthetic", False)),
        )
        for d in raw.get("districts", [])
    ]
    packs = [
        ContentPack(
            id=p["id"],
            title=p.get("title", p["id"]),
            subject=p["subject"],
            grade_band=p["gradeBand"],
            normalized_grade_bands=tuple(p.get("normalizedGradeBands") or ())
            or _derive_bands(p["gradeBand"], _pack_country(p)),
            skill_ids=tuple(p.get("skillIds", [])),
            district_ids=tuple(p.get("districtIds", [])),
            framework_code=p.get("frameworkCode", ""),
            scope=p.get("scope", "district"),
            # GL-A4-5: default approved so legacy snapshot packs still serve.
            lifecycle_status=p.get("lifecycleStatus", "approved"),
            license=p.get("license"),
            retired_at=p.get("retiredAt"),
            overlays=tuple(
                (str(o.get("scopeType", "")), str(o.get("scopeId", "")))
                # `overlays: None` is the authoring "leave untouched"
                # sentinel, not a binding list — it reads as no bindings here.
                for o in (p.get("overlays") or [])
            ),
            authority_version_id=p.get("authorityVersionId") or None,
            standards_role=str(p.get("standardsRole") or ""),
            state_code=p.get("stateCode") or None,
            synthetic=bool(p.get("synthetic", False)),
        )
        for p in raw.get("contentPacks", [])
    ]
    pins = [parse_authority_pin(row) for row in raw.get("authorityPins", [])]
    return Catalogue(
        skills,
        packs,
        districts,
        curriculum_version=raw.get("curriculumVersion", ""),
        misconceptions=misconceptions,
        authority_pins=pins,
    )


def parse_authority_pin(row: dict) -> AuthorityPin:
    """Build an :class:`AuthorityPin` from its wire/raw shape, fail-closed on
    an unknown scope type or a missing authority id."""
    scope_type = str(row.get("scopeType", "")).strip()
    if scope_type not in AUTHORITY_PIN_SCOPES:
        raise ValueError(
            f"authority pin scopeType must be one of {AUTHORITY_PIN_SCOPES}, got '{scope_type}'"
        )
    scope_id = str(row.get("scopeId", "")).strip()
    authority_id = str(row.get("authorityId", "")).strip()
    if not scope_id or not authority_id:
        raise ValueError("authority pin requires non-empty scopeId and authorityId")
    return AuthorityPin(
        scope_type=scope_type,
        scope_id=scope_id,
        authority_id=authority_id,
        authority_version_id=row.get("authorityVersionId") or None,
        effective_from=row.get("effectiveFrom") or None,
        effective_to=row.get("effectiveTo") or None,
        assigned_by=row.get("assignedBy") or None,
        evidence_ref=row.get("evidenceRef") or None,
    )


def authority_pin_id(pin: AuthorityPin) -> str:
    """Derived pin identity ``<scopeType>:<scopeId>:<authorityId>:<effectiveFrom|''>``.
    ``scopeId`` may itself contain ``:`` (namespaced learner/school ids);
    :func:`parse_authority_pin_id` recovers it because the outer segments
    (scope type, authority slug, ISO date) can never contain a colon."""
    return f"{pin.scope_type}:{pin.scope_id}:{pin.authority_id}:{pin.effective_from or ''}"


def parse_authority_pin_id(pin_id: str) -> tuple[str, str, str, str | None]:
    """Inverse of :func:`authority_pin_id`. Returns
    ``(scope_type, scope_id, authority_id, effective_from | None)`` or raises
    ``ValueError`` for an id that is not a pin id (fail closed — a delete
    must never match the wrong row)."""
    head, sep, rest = pin_id.partition(":")
    if not sep or head not in AUTHORITY_PIN_SCOPES:
        raise ValueError(f"'{pin_id}' is not an authority pin id (unknown scope type)")
    parts = rest.rsplit(":", 2)
    if len(parts) != 3:
        raise ValueError(f"'{pin_id}' is not an authority pin id (expected 4 segments)")
    scope_id, authority_id, effective_from = parts
    if not scope_id or not authority_id or ":" in authority_id:
        raise ValueError(f"'{pin_id}' is not an authority pin id (empty segment)")
    if effective_from:
        try:
            date.fromisoformat(effective_from)
        except ValueError as exc:
            raise ValueError(f"'{pin_id}': effectiveFrom segment is not an ISO date") from exc
    return head, scope_id, authority_id, effective_from or None


def authority_pin_to_dict(pin: AuthorityPin) -> dict:
    return {
        "id": authority_pin_id(pin),
        "scopeType": pin.scope_type,
        "scopeId": pin.scope_id,
        "authorityId": pin.authority_id,
        "authorityVersionId": pin.authority_version_id,
        "effectiveFrom": pin.effective_from,
        "effectiveTo": pin.effective_to,
        "assignedBy": pin.assigned_by,
        "evidenceRef": pin.evidence_ref,
    }


@lru_cache(maxsize=1)
def _bundled_catalogue() -> Catalogue:
    """Return the (memoized) catalogue parsed from the bundled JSON
    snapshot via `importlib.resources` so it works equally well in a
    source checkout and in an installed wheel."""
    pkg = resources.files("curriculum_svc.data")
    raw = json.loads((pkg / "skill_graphs.json").read_text(encoding="utf-8"))
    assert_servable_snapshot(raw)
    return _parse_snapshot(raw)


class UnservableSnapshotError(RuntimeError):
    """The bundled snapshot carries rows production must never serve."""


def assert_servable_snapshot(raw: dict) -> None:
    """BX10 production guard, run on the bundled snapshot at load.

    * No SYNTHETIC row (the us-zz fixture state is test-only; the compiler
      never folds it into the bundled snapshot, and this refuses one that
      somehow did).
    * Every ``state_standards`` pack carries the terms clearance the
      compiler stamped after the CC-23 gate admitted its source card — a
      state pack without that stamp never passed the gate.
    """
    for kind in ("districts", "skills", "contentPacks"):
        bad = [r.get("id") for r in raw.get(kind, []) if r.get("synthetic")]
        if bad:
            raise UnservableSnapshotError(
                f"bundled snapshot carries synthetic {kind} {bad[:5]} — synthetic fixture states "
                "are test-only"
            )
    for p in raw.get("contentPacks", []):
        if p.get("standardsRole") == "state_standards":
            clearance = p.get("termsClearance") or {}
            if not clearance.get("sourceCardId") or clearance.get("cleared") is not True:
                raise UnservableSnapshotError(
                    f"state pack '{p.get('id')}' carries no recorded terms clearance — refused"
                )


def get_catalogue() -> Catalogue:
    """Return the current catalogue read model.

    In the default ``snapshot`` persistence mode this is the immutable
    bundled snapshot. When ``CURRICULUM_PERSISTENCE`` selects a mutable
    store (``memory``/``postgres``, Sprint 4) the read model comes from
    that store so authoring writes are reflected after a reload."""
    # Imported lazily to avoid a circular import (store imports this module).
    from curriculum_svc.store import get_store, store_enabled

    if store_enabled():
        return get_store().to_catalogue()
    return _bundled_catalogue()


def load_catalogue_from_dict(raw: dict) -> Catalogue:
    """Test hook — build a catalogue from a literal dict, bypassing the
    bundled snapshot. Used by `tests/`."""
    return _parse_snapshot(raw)
