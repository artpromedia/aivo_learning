"""
Deterministic authority resolver (CC-12).

Answers "which authority, which edition, which language, which grade scheme
governs this learner's curriculum?" with EXACT pins — or an explicit
``unresolved`` result that says why and what a human must select. Nothing
here is ever inferred from a ZIP code or a country when the evidence is
lacking: a ZIP counts only when it lies in ONE NCES district the catalogue
scopes (a ZIP spanning districts lists the candidates and picks nothing).

Evidence tiers, in precedence order for an in-school (or hybrid / not-in-school)
learner::

    school pin  >  district (pin, or the district's served framework)
                >  parent / homeschool selection  >  jurisdiction default

* A **school pin** or **district pin** is an explicit
  :class:`~curriculum_svc.jurisdiction.AuthorityPin` row.
* A **district** without a pin is still evidence: the catalogue binds
  approved packs to it, and those packs name ONE framework family — the
  family's owning authority is what that district serves. Two families
  served to one district is ambiguity, not a choice, and fails closed.
* A **parent / homeschool selection** is an explicit ``authority_id`` in the
  request, or a ``learner_homeschool`` pin.
* A **jurisdiction default** exists only where the graph declares exactly
  one governing authority for the resolved country/subdivision (Nigeria →
  NERDC; England → DfE). Countries where standards are set sub-nationally
  (US, GB, CA, AU, DE, IN, AE) have NO country default: without a
  subdivision or an assignment the answer is ``selection_required`` with
  the candidates listed.

Homeschool learners — D-30 (decided 2026-10-25), a PRODUCT POLICY CHANGE
(BX10 phase 2): homeschooled children follow their state's standards from
their ZIP. The jurisdiction the learner's ZIP decides (the framework the
catalogue serves to the ZIP's one district — Texas today is CCSS, labelled
``ccss_proxy_for_tx`` by ``state_standards`` — then that state's governing
authority) is their evidence, exactly as for an in-school learner with no
school or district pin::

    ZIP's district catalogue  >  ZIP's state default  >  family selection

There is NO family framework override: an explicit selection (``authority_id``
or a ``learner_homeschool`` pin) is kept as evidence — chosen when it names
the ZIP's own authority (so a pinned edition survives), reported in
``overridden`` when it names another — and applies on its own only when the
ZIP cannot decide (no ZIP, a ZIP spanning districts, an unmapped ZIP, a
district serving two framework families, outside the US). A district
serving two framework families is "the ZIP cannot decide", never "the state
default decides": without a selection it fails closed with
``district_multiple_frameworks``, as for an in-school learner. A selection is
never required when the ZIP decides, and an unusable one (an unknown or
non-selectable ``authority_id``, conflicting ``learner_homeschool`` pins) is
then reported in ``overridden`` and ``warnings`` instead of failing the
resolution; it fails closed only when the ZIP cannot decide. A ``district_id`` counts as ZIP evidence
only together with the ZIP it was picked from (one of that ZIP's
candidates). A homeschool learner still never inherits a school's or
district's own PIN (their local curriculum choice) — those are reported in
``overridden`` and never fail the resolution. Without a deciding ZIP or a
selection the result is ``homeschool_selection_required``. Before D-30 a
homeschool learner was refused ZIP inference entirely.

Evidence from two tiers that name authorities in different countries is a
``conflicting_assignment`` and fails closed; a lower tier overridden by a
higher one in the same country is reported in ``overridden`` so the choice
is auditable.

Version pins: an explicit ``authority_version_id`` (a learner's historical
pin) resolves to that edition row regardless of what is current; otherwise
the single edition effective on ``as_of`` is chosen. Two effective editions
is a table defect (``edition_ambiguous``), never a coin toss.

Language pins: the requested language must be one the edition is published
in (``language_unavailable`` otherwise). With no language requested, an
edition published in exactly one language pins it; an edition published in
several is ``language_selection_required`` — list order is not evidence of
a learner's language of instruction, so nothing is defaulted.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from curriculum_svc.authority_graph import (
    Authority,
    AuthorityEdition,
    AuthorityGraph,
    authority_to_dict,
    get_graph,
)
from curriculum_svc.catalogue import Catalogue, District
from curriculum_svc.frameworks import normalize_country
from curriculum_svc.grade_schemes import (
    BandLabelNotRecognizedError,
    SchemeNotMappedError,
    get_scheme,
    is_scheme_mapped,
)
from curriculum_svc.jurisdiction import AuthorityPin

RESOLUTION_STATUSES: tuple[str, ...] = ("resolved", "unresolved")

EVIDENCE_KINDS: tuple[str, ...] = (
    "pinned_version",
    "school_pin",
    "district_pin",
    "district_catalogue",
    "parent_selection",
    "learner_pin",
    "jurisdiction_default",
    "national_default",
)

UNRESOLVED_REASONS: tuple[str, ...] = (
    "country_missing",
    "country_unknown",
    "subdivision_unknown",
    "selection_required",
    "homeschool_selection_required",
    "postal_code_malformed",
    "postal_code_not_mapped",
    "district_unknown",
    "district_multiple_frameworks",
    "authority_unknown",
    "authority_not_selectable",
    "conflicting_assignment",
    "pinned_version_unknown",
    "no_edition_effective",
    "edition_ambiguous",
    "language_unavailable",
    "language_selection_required",
    "grade_scheme_unmapped",
    "grade_band_unrecognized",
)

SCHOOLING_MODES: tuple[str, ...] = ("in_school", "homeschool", "hybrid", "not_in_school")

CoverageFn = Callable[..., dict[str, Any]]


@dataclass(frozen=True)
class ResolveRequest:
    country: str | None = None
    region: str | None = None
    subdivision: str | None = None
    postal_code: str | None = None
    district_id: str | None = None
    school_id: str | None = None
    learner_id: str | None = None
    #: Explicit parent / homeschool selection.
    authority_id: str | None = None
    #: Historical pin — resolves this exact edition row.
    authority_version_id: str | None = None
    schooling_mode: str | None = None
    as_of: date | None = None
    grade_band: str | None = None
    language: str | None = None
    subject: str | None = None


@dataclass(frozen=True)
class _Evidence:
    tier: str  # evidence kind
    authority: Authority
    version_id: str | None = None
    district: District | None = None
    detail: str = ""


@dataclass
class _Jurisdiction:
    country: str | None = None
    subdivision: str | None = None
    district: District | None = None
    alias_lossy: bool = False
    warnings: list[str] = field(default_factory=list)

    @property
    def path(self) -> tuple[str, ...]:
        if self.country is None:
            return ()
        return (self.country, self.subdivision) if self.subdivision else (self.country,)


def _candidate(a: Authority, coverage_state: str | None = None) -> dict[str, Any]:
    return {
        "authorityId": a.authority_id,
        "displayName": a.display_name,
        "authorityType": a.authority_type,
        "jurisdictionPath": list(a.jurisdiction_path),
        "frameworkFamilyId": a.framework_family_id,
        "selectable": a.selectable,
        "coverageState": coverage_state or "registered",
    }


def _jurisdiction_dict(graph: AuthorityGraph, j: _Jurisdiction) -> dict[str, Any] | None:
    if j.country is None:
        return None
    default_id: str | None = None
    subdivision_name: str | None = None
    if j.subdivision and (sub := graph.subdivision(j.subdivision)) is not None:
        default_id = sub.default_authority_id
        subdivision_name = sub.name
    elif (c := graph.country(j.country)) is not None:
        default_id = c.default_authority_id
    return {
        "country": j.country,
        "subdivision": j.subdivision,
        # Display name of the ISO-3166-2 subdivision ("Minnesota"). The
        # legacy top-level `region` field keeps the CODE ("MN") consumers
        # persist as a state; the name lives only here.
        "subdivisionName": subdivision_name,
        "path": list(j.path),
        "jurisdictionDefaultAuthorityId": default_id,
        "districtId": j.district.id if j.district else None,
        "districtName": j.district.name if j.district else None,
    }


class AuthorityResolver:
    """Pure resolution over a graph + catalogue + explicit pins. Injected
    dependencies keep it unit-testable with synthetic graphs."""

    def __init__(
        self,
        graph: AuthorityGraph | None = None,
        catalogue: Catalogue | None = None,
        pins: Iterable[AuthorityPin] = (),
        coverage_fn: CoverageFn | None = None,
        today: date | None = None,
    ) -> None:
        self.graph = graph or get_graph()
        self.catalogue = catalogue
        self.pins = tuple(pins)
        self.coverage_fn = coverage_fn
        self.today = today or date.today()

    # ── public ────────────────────────────────────────────────────────

    def resolve(self, req: ResolveRequest) -> dict[str, Any]:
        as_of = req.as_of or self.today
        considered: list[dict[str, Any]] = []

        if req.schooling_mode is not None and req.schooling_mode not in SCHOOLING_MODES:
            return self._unresolved(
                "selection_required",
                [],
                considered,
                None,
                f"unknown schooling mode '{req.schooling_mode}'",
                selection_required=True,
            )

        # 0. Historical pin — exact edition row, independent of what is current.
        if req.authority_version_id:
            edition = self.graph.get_version(req.authority_version_id)
            if edition is None:
                return self._unresolved(
                    "pinned_version_unknown",
                    [],
                    considered,
                    None,
                    f"no edition '{req.authority_version_id}' exists in the graph",
                    selection_required=False,
                )
            authority = self.graph.authority(edition.authority_id)
            jurisdiction, err = self._jurisdiction(req, considered)
            if err is not None and err["reason"] not in ("country_missing",):
                return err
            jurisdiction = jurisdiction or _Jurisdiction()
            if (
                jurisdiction.country
                and authority.country
                and authority.country != jurisdiction.country
            ):
                jurisdiction.warnings.append(
                    f"pinned edition belongs to {authority.country}; request said {jurisdiction.country}"
                )
            return self._finalize(
                req, authority, edition, "pinned_version", jurisdiction, considered, [], as_of
            )

        # 1. Jurisdiction from country / subdivision / region / ZIP / district.
        jurisdiction, err = self._jurisdiction(req, considered)
        if err is not None and not (
            req.school_id or req.district_id or req.authority_id or req.learner_id
        ):
            return err
        jurisdiction = jurisdiction or _Jurisdiction()

        # 2. Collect evidence tiers. Any tier may fail closed on its own
        #    (conflicting pins, unknown district, unmapped ZIP, …).
        homeschool = req.schooling_mode == "homeschool"
        if homeschool:
            # D-30: a homeschool learner's standards come from their ZIP.
            hs = self._homeschool_tiers(req, jurisdiction, as_of, considered)
            if isinstance(hs, dict):
                return hs
            tiers, overridden = hs
        else:
            school = self._pin_evidence(
                "school_pin", self._pins_for("school", req.school_id, as_of), considered
            )
            if isinstance(school, dict):
                return school
            district = self._district_evidence(req, jurisdiction, as_of, considered)
            if isinstance(district, dict):
                return district
            selection = self._selection_evidence(req, as_of, considered)
            if isinstance(selection, dict):
                return selection
            default = self._default_evidence(jurisdiction, considered)
            tiers = [e for e in (school, district, selection, default) if e is not None]
            overridden = []

        if err is not None and not tiers:
            return err

        if not tiers:
            cands = self._jurisdiction_candidates(jurisdiction) + self._framework_choices(
                jurisdiction
            )
            if homeschool:
                return self._unresolved(
                    "homeschool_selection_required",
                    cands,
                    considered,
                    jurisdiction,
                    "a homeschool learner's standards come from a US ZIP code that lies in one "
                    "school district (D-30); without one, an explicit framework selection is "
                    "needed — nothing is inherited from a school or district, and no country "
                    "or region alone picks an authority",
                    selection_required=True,
                )
            return self._unresolved(
                "selection_required",
                cands,
                considered,
                jurisdiction,
                self._selection_reason(jurisdiction),
                selection_required=True,
            )

        # 3. Cross-tier consistency: different countries fail closed.
        chosen = tiers[0]
        for other in tiers[1:]:
            if _countries_conflict(chosen.authority, other.authority):
                return self._unresolved(
                    "conflicting_assignment",
                    [chosen.authority, other.authority],
                    considered,
                    jurisdiction,
                    f"{chosen.tier} names {chosen.authority.authority_id} "
                    f"({chosen.authority.country or 'international'}) but {other.tier} names "
                    f"{other.authority.authority_id} ({other.authority.country or 'international'})",
                    selection_required=True,
                )
            if other.authority.authority_id != chosen.authority.authority_id:
                overridden.append(
                    {
                        "tier": other.tier,
                        "authorityId": other.authority.authority_id,
                        "why": f"lower precedence than {chosen.tier}",
                    }
                )
        if (
            jurisdiction.country
            and chosen.authority.country
            and chosen.authority.country != jurisdiction.country
            and chosen.tier != "district_catalogue"
        ):
            return self._unresolved(
                "conflicting_assignment",
                [chosen.authority],
                considered,
                jurisdiction,
                f"{chosen.tier} names {chosen.authority.authority_id} in "
                f"{chosen.authority.country} but the request's jurisdiction is {jurisdiction.country}",
                selection_required=True,
            )
        if chosen.district is not None and jurisdiction.district is None:
            jurisdiction.district = chosen.district

        # 4. Edition.
        if chosen.version_id:
            edition = self.graph.get_version(chosen.version_id)
            if edition is None:
                return self._unresolved(
                    "pinned_version_unknown",
                    [chosen.authority],
                    considered,
                    jurisdiction,
                    f"{chosen.tier} pins unknown edition '{chosen.version_id}'",
                    selection_required=False,
                )
        else:
            edition, reason = self._edition_for(chosen.authority, as_of)
            if edition is None:
                return self._unresolved(
                    reason or "no_edition_effective",
                    [chosen.authority],
                    considered,
                    jurisdiction,
                    f"{chosen.authority.authority_id} has no single edition effective on {as_of.isoformat()}",
                    selection_required=False,
                )
        return self._finalize(
            req, chosen.authority, edition, chosen.tier, jurisdiction, considered, overridden, as_of
        )

    # ── homeschool (D-30) ─────────────────────────────────────────────

    def _homeschool_tiers(
        self,
        req: ResolveRequest,
        j: _Jurisdiction,
        as_of: date,
        considered: list[dict[str, Any]],
    ) -> tuple[list[_Evidence], list[dict[str, Any]]] | dict[str, Any]:
        """Evidence tiers for a homeschool learner (D-30, 2026-10-25).

        Precedence: the jurisdiction their ZIP decides (the framework the
        catalogue serves to the ZIP's ONE district, then that state's
        governing authority) > an explicit family selection, which applies
        only when the ZIP cannot decide (no ZIP, a ZIP spanning districts, an
        unmapped ZIP, a district serving two framework families, non-US).
        A selection naming the ZIP's own authority is kept as the evidence
        (it may pin the learner's edition); a different one — or an unusable
        one (unknown / non-selectable authority, conflicting learner pins) —
        is reported in ``overridden`` — there is no family framework override.
        A district serving two framework families means the ZIP cannot
        decide (the selection applies, else ``district_multiple_frameworks``
        is returned). School and
        district PINS (a school's or district's own curriculum choice) are
        never inherited and are reported, never fail the resolution.
        """
        overridden: list[dict[str, Any]] = []
        school = self._pin_evidence(
            "school_pin", self._pins_for("school", req.school_id, as_of), considered
        )
        district = self._district_lookup(req, j, considered)
        zip_error: dict[str, Any] | None = None
        if isinstance(district, dict):
            zip_error, district = district, None
        district_pin = self._district_pin_evidence(req, district, as_of, considered)
        catalogue = self._district_catalogue_evidence(district, j, considered)
        # A ZIP whose district serves two framework families cannot decide
        # (the in-school path fails closed with district_multiple_frameworks
        # for the same input): the family's selection applies, or that body
        # is returned. The state default never silently papers over it.
        zip_ambiguous = False
        if isinstance(catalogue, dict):
            zip_error, catalogue, zip_ambiguous = catalogue, None, True
        # An unusable family selection (unknown / non-selectable authority,
        # conflicting learner pins) fails the resolution only when the ZIP
        # cannot decide; when it does, the problem is reported, not fatal.
        selection = self._selection_evidence(req, as_of, considered)
        selection_error: dict[str, Any] | None = None
        if isinstance(selection, dict):
            selection_error, selection = selection, None
        default = self._default_evidence(j, considered)

        for e in (school, district_pin):
            if isinstance(e, _Evidence):
                overridden.append(
                    {
                        "tier": e.tier,
                        "authorityId": e.authority.authority_id,
                        "why": "homeschool learners never inherit a school's or district's "
                        "own curriculum choice",
                    }
                )

        zip_tiers: list[_Evidence] = []
        if (
            district is not None
            and not zip_ambiguous
            and self._zip_decides_district(req, district)
        ):
            zip_tiers = [e for e in (catalogue, default) if e is not None]
            if zip_tiers:
                j.warnings.append(
                    "D-30: a homeschool learner follows the standards their ZIP code's "
                    "jurisdiction serves; a family selection applies only when the ZIP "
                    "cannot decide"
                )
        elif catalogue is not None:
            overridden.append(
                {
                    "tier": catalogue.tier,
                    "authorityId": catalogue.authority.authority_id,
                    "why": "homeschool learners never inherit school/district curriculum; "
                    "only a ZIP code that lies in this district decides their jurisdiction",
                }
            )

        if not zip_tiers:
            if selection_error is not None:
                return selection_error
            if selection is None and zip_error is not None:
                return zip_error
            if selection is not None and zip_error is not None:
                j.warnings.append(
                    "the ZIP code could not decide a jurisdiction "
                    f"({zip_error.get('reason')}); the family's selection applies"
                )
            return ([selection] if selection is not None else []), overridden

        if selection_error is not None:
            overridden.append(
                {
                    "tier": "parent_selection" if req.authority_id else "learner_pin",
                    "authorityId": req.authority_id,
                    "why": "D-30: the family's framework selection could not be used "
                    f"({selection_error.get('reason')}: {selection_error.get('message')}); "
                    "the ZIP code decides a homeschool learner's standards",
                }
            )
            j.warnings.append(
                "the family's framework selection could not be used "
                f"({selection_error.get('reason')}); the ZIP code's jurisdiction applies"
            )
        if selection is None:
            return zip_tiers, overridden
        if selection.authority.authority_id == zip_tiers[0].authority.authority_id:
            # Same authority as the ZIP decides: the selection is the evidence
            # (a learner pin may hold this learner's historical edition).
            return [
                _Evidence(
                    selection.tier,
                    selection.authority,
                    selection.version_id,
                    zip_tiers[0].district,
                    selection.detail,
                ),
                *zip_tiers[1:],
            ], overridden
        overridden.append(
            {
                "tier": selection.tier,
                "authorityId": selection.authority.authority_id,
                "why": "D-30: homeschool learners follow their ZIP code's state standards; "
                "a family framework selection does not override them",
            }
        )
        return zip_tiers, overridden

    def _zip_decides_district(self, req: ResolveRequest, district: District) -> bool:
        """True when ``district`` comes from the learner's ZIP: the ZIP alone
        named it, or the family picked it among the districts that ZIP spans
        (an explicit ``district_id`` WITHOUT a ZIP is not ZIP evidence)."""
        if not req.postal_code or self.catalogue is None:
            return False
        if not req.district_id:
            return True
        try:
            match = self.catalogue.match_zip(req.postal_code)
        except ValueError:
            return False
        if match.district is not None and match.district.id == district.id:
            return True
        return any(
            c.district_id == district.id or (district.leaid and c.leaid == district.leaid)
            for c in match.candidates
        )

    # ── evidence collection ───────────────────────────────────────────

    def _jurisdiction(
        self, req: ResolveRequest, considered: list[dict[str, Any]]
    ) -> tuple[_Jurisdiction | None, dict[str, Any] | None]:
        j = _Jurisdiction()
        raw = normalize_country(req.country)
        if not raw:
            if req.postal_code and not req.district_id:
                # A bare ZIP is a US lookup by convention — the ZIP is NEVER used to
                # pick an authority; it may only name a catalogue district.
                raw = "US"
            else:
                return None, self._unresolved(
                    "country_missing",
                    [],
                    considered,
                    None,
                    "no country, district or assignment was supplied",
                    selection_required=True,
                )
        alias = self.graph.alias(raw)
        iso = alias.iso_country if alias else raw
        if alias is not None and alias.lossy:
            j.alias_lossy = True
            j.warnings.append(
                f"'{alias.alias}' is a legacy alias that collapsed several authorities: {alias.loss_reason}"
            )
        country = self.graph.country(iso)
        if country is None:
            return None, self._unresolved(
                "country_unknown",
                [],
                considered,
                None,
                f"no curriculum authority is registered for country '{raw}'",
                selection_required=False,
            )
        j.country = country.code

        sub_code = (req.subdivision or "").strip().upper()
        if sub_code:
            sub = self.graph.subdivision(sub_code)
            if sub is None or sub.country != country.code:
                return None, self._unresolved(
                    "subdivision_unknown",
                    list(self.graph.authorities_in_country(country.code)),
                    considered,
                    j,
                    f"'{req.subdivision}' is not a registered subdivision of {country.code}",
                    selection_required=True,
                )
            j.subdivision = sub.code
        elif req.region:
            sub = self.graph.subdivision_for_region(country.code, req.region)
            if sub is not None:
                j.subdivision = sub.code
            elif country.default_authority_id is None:
                return None, self._unresolved(
                    "subdivision_unknown",
                    list(self.graph.authorities_in_country(country.code)),
                    considered,
                    j,
                    f"region '{req.region}' is not a registered subdivision of {country.code}; "
                    "it cannot select an authority",
                    selection_required=True,
                )
            else:
                j.warnings.append(
                    f"region '{req.region}' is not a registered subdivision of {country.code}; "
                    "the national default applies regardless"
                )
        return j, None

    def _pins_for(self, scope_type: str, scope_id: str | None, as_of: date) -> list[AuthorityPin]:
        if not scope_id:
            return []
        on = as_of.isoformat()
        return sorted(
            (
                p
                for p in self.pins
                if p.scope_type == scope_type and p.scope_id == scope_id and p.is_effective_on(on)
            ),
            key=lambda p: (p.effective_from or "", p.authority_id),
        )

    def _pin_evidence(
        self, tier: str, pins: list[AuthorityPin], considered: list[dict[str, Any]]
    ) -> _Evidence | dict[str, Any] | None:
        if not pins:
            return None
        if len({p.authority_id for p in pins}) > 1:
            cands = [a for a in (self.graph.get_authority(p.authority_id) for p in pins) if a]
            return self._unresolved(
                "conflicting_assignment",
                cands,
                considered,
                None,
                f"{tier}: {len(pins)} effective pins name different authorities",
                selection_required=True,
            )
        if len({p.authority_version_id for p in pins}) > 1:
            # Same authority, different edition pins (or one exact edition
            # and one "whatever is current") both effective today: an
            # ambiguity to report, never resolved by picking the newest.
            versions = sorted(p.authority_version_id or "(current edition)" for p in pins)
            cands = [a for a in (self.graph.get_authority(p.authority_id) for p in pins) if a]
            return self._unresolved(
                "conflicting_assignment",
                cands,
                considered,
                None,
                f"{tier}: {len(pins)} effective pins name {pins[0].authority_id} with different "
                f"editions {versions}; close one pin (effectiveTo) or remove it",
                selection_required=True,
            )
        pin = pins[-1]
        authority = self.graph.get_authority(pin.authority_id)
        if authority is None:
            return self._unresolved(
                "authority_unknown",
                [],
                considered,
                None,
                f"{tier} names unknown authority '{pin.authority_id}'",
                selection_required=True,
            )
        considered.append(
            {"tier": tier, "authorityId": authority.authority_id, "scopeId": pin.scope_id}
        )
        return _Evidence(tier, authority, pin.authority_version_id, detail=pin.evidence_ref or "")

    def _district_evidence(
        self, req: ResolveRequest, j: _Jurisdiction, as_of: date, considered: list[dict[str, Any]]
    ) -> _Evidence | dict[str, Any] | None:
        district = self._district_lookup(req, j, considered)
        if isinstance(district, dict):
            return district
        pinned = self._district_pin_evidence(req, district, as_of, considered)
        if isinstance(pinned, dict):
            return pinned
        if pinned is not None:
            return pinned
        return self._district_catalogue_evidence(district, j, considered)

    def _district_lookup(
        self, req: ResolveRequest, j: _Jurisdiction, considered: list[dict[str, Any]]
    ) -> District | dict[str, Any] | None:
        """The learner's catalogue district — from an explicit ``district_id``
        or a US ZIP that lies in ONE NCES LEA — attached to ``j`` (country,
        subdivision). An unknown id, a malformed / unmapped ZIP or a ZIP that
        spans districts is an explicit unresolved body, never a guess."""
        district: District | None = None
        if self.catalogue is not None:
            if req.district_id:
                district = self.catalogue.get_district(req.district_id)
                if district is None:
                    return self._unresolved(
                        "district_unknown",
                        [],
                        considered,
                        j,
                        f"no district '{req.district_id}' exists in the catalogue",
                        selection_required=True,
                    )
            elif req.postal_code and (j.country in (None, "US")):
                try:
                    zip5 = Catalogue.normalize_zip_code(req.postal_code)
                except ValueError as exc:
                    return self._unresolved(
                        "postal_code_malformed",
                        [],
                        considered,
                        j,
                        str(exc),
                        selection_required=True,
                    )
                match = self.catalogue.match_zip(zip5)
                if match.selection_required:
                    # BX10: the ZIP spans several NCES districts. Exactly as
                    # identity-svc's `multiple_candidates` (FX10): NOTHING is
                    # picked, however lopsided the weights — the family
                    # chooses. Each candidate travels as an evidence row
                    # (`scopeId` = LEAID, `districtId` = catalogue district
                    # or the LEAID when it has no catalogue scope) so the
                    # body stays inside the frozen CC-12 contract.
                    for c in match.candidates:
                        considered.append(
                            {
                                "tier": "postal_code_candidate",
                                "scopeId": c.leaid,
                                "districtId": c.district_id or c.leaid,
                            }
                        )
                    # No state or authority is inferred either (the CC-12
                    # never-infer rule for postal codes): the choice of
                    # district is what decides them.
                    return self._unresolved(
                        "selection_required",
                        [],
                        considered,
                        j,
                        f"ZIP {zip5} spans {len(match.candidates)} school districts "
                        f"({match.describe_candidates()}); a districtId is required — no "
                        "district is picked from a postal code that spans districts",
                        selection_required=True,
                    )
                district = match.district
                if district is None:
                    # NEVER infer a state or authority from an unmapped ZIP.
                    # BX10: the ZIP resolves through the NCES directory; say
                    # which LEA it names when that LEA has no catalogue scope.
                    nces_note = ""
                    if match.candidates:
                        only = match.candidates[0]
                        nces_note = (
                            f" (its NCES district is {only.leaid} "
                            f"{only.name}, {only.state}, which has no catalogue scope)"
                        )
                    return self._unresolved(
                        "postal_code_not_mapped",
                        [],
                        considered,
                        j,
                        f"ZIP {zip5} is not mapped to any catalogue district{nces_note}; no "
                        "authority is inferred from a postal code",
                        selection_required=True,
                    )
        if district is not None:
            j.district = district
            if j.country is None:
                j.country = district.country
            if j.subdivision is None:
                sub = self.graph.subdivision_for_region(
                    district.country, district.region or district.state
                )
                if sub is not None:
                    j.subdivision = sub.code
            if district.country != j.country:
                return self._unresolved(
                    "conflicting_assignment",
                    [],
                    considered,
                    j,
                    f"district '{district.id}' is in {district.country} but the request said {j.country}",
                    selection_required=True,
                )
        return district

    def _district_pin_evidence(
        self,
        req: ResolveRequest,
        district: District | None,
        as_of: date,
        considered: list[dict[str, Any]],
    ) -> _Evidence | dict[str, Any] | None:
        pinned = self._pin_evidence(
            "district_pin",
            self._pins_for("district", district.id if district else req.district_id, as_of),
            considered,
        )
        if isinstance(pinned, _Evidence):
            return _Evidence(
                pinned.tier, pinned.authority, pinned.version_id, district, pinned.detail
            )
        return pinned

    def _district_catalogue_evidence(
        self, district: District | None, j: _Jurisdiction, considered: list[dict[str, Any]]
    ) -> _Evidence | dict[str, Any] | None:
        """The framework the catalogue serves to ``district``: its approved
        packs name ONE framework family (two is ambiguity, fails closed)."""
        if district is None or self.catalogue is None:
            return None
        families: dict[str, int] = {}
        for pack in self.catalogue.list_packs(district_id=district.id):
            if pack.scope == "aivo_global":
                continue
            fam = self.graph.family_for_legacy_code(pack.framework_code)
            if fam is None:
                continue
            families[fam.family_id] = families.get(fam.family_id, 0) + 1
        if not families:
            considered.append(
                {"tier": "district_catalogue", "districtId": district.id, "frameworks": []}
            )
            return None
        if len(families) > 1:
            cands = [
                self.graph.authority(self.graph.families[f].owner_authority_id)
                for f in sorted(families)
            ]
            return self._unresolved(
                "district_multiple_frameworks",
                cands,
                considered,
                j,
                f"district '{district.id}' serves {len(families)} framework families; a school or "
                "learner assignment must choose",
                selection_required=True,
            )
        family = self.graph.families[next(iter(families))]
        authority = self.graph.authority(family.owner_authority_id)
        considered.append(
            {
                "tier": "district_catalogue",
                "districtId": district.id,
                "frameworks": [family.family_id],
                "authorityId": authority.authority_id,
            }
        )
        return _Evidence(
            "district_catalogue", authority, None, district, f"packs:{family.family_id}"
        )

    def _selection_evidence(
        self, req: ResolveRequest, as_of: date, considered: list[dict[str, Any]]
    ) -> _Evidence | dict[str, Any] | None:
        if req.authority_id:
            authority = self.graph.get_authority(req.authority_id)
            if authority is None:
                return self._unresolved(
                    "authority_unknown",
                    [],
                    considered,
                    None,
                    f"no authority '{req.authority_id}' exists in the graph",
                    selection_required=True,
                )
            if not authority.selectable:
                return self._unresolved(
                    "authority_not_selectable",
                    list(self.graph.children(authority.authority_id)),
                    considered,
                    None,
                    f"'{authority.authority_id}' ({authority.authority_type}) is not a curriculum "
                    f"authority that can be selected: {authority.notes}",
                    selection_required=True,
                )
            considered.append({"tier": "parent_selection", "authorityId": authority.authority_id})
            return _Evidence("parent_selection", authority)
        pinned = self._pin_evidence(
            "learner_pin", self._pins_for("learner_homeschool", req.learner_id, as_of), considered
        )
        return pinned

    def _default_evidence(
        self, j: _Jurisdiction, considered: list[dict[str, Any]]
    ) -> _Evidence | None:
        if j.country is None:
            return None
        tier: str
        default_id: str | None
        if j.subdivision:
            sub = self.graph.subdivision(j.subdivision)
            if sub is None or not sub.default_authority_id:
                return None
            tier, default_id = "jurisdiction_default", sub.default_authority_id
        else:
            country = self.graph.country(j.country)
            if country is None or not country.default_authority_id:
                return None
            tier, default_id = "national_default", country.default_authority_id
        a = self.graph.authority(default_id)
        considered.append({"tier": tier, "path": list(j.path), "authorityId": a.authority_id})
        district = self._default_district(j, a)
        return _Evidence(tier, a, None, district)

    def _default_district(self, j: _Jurisdiction, default: Authority) -> District | None:
        """The catalogue's district scope for a jurisdiction default, if ONE
        exists and what it serves agrees with the default.

        A district found by region is a catalogue scope bucket, not learner
        evidence, so it may only be attached where it cannot change the
        answer: exactly one district inside the resolved jurisdiction
        (its path equals the jurisdiction's, or — for a NATIONAL default,
        which governs every subdivision alike — lies under it), serving
        either nothing or the default authority's own framework family.
        Anything else (two districts, a district serving another framework)
        is left unattached rather than guessed. The AUTHORITY is never
        affected by this: it was already fixed by the jurisdiction default.
        """
        if j.district is not None:
            return j.district
        if self.catalogue is None or j.country is None:
            return None
        matches: list[District] = []
        for d in self.catalogue.list_districts(country=j.country):
            sub = self.graph.subdivision_for_region(d.country, d.region or d.state)
            path = (d.country, sub.code) if sub else (d.country,)
            if path[: len(j.path)] != j.path:
                continue
            if (
                path != j.path
                and sub is not None
                and sub.default_authority_id not in (None, default.authority_id)
            ):
                # A district under a subdivision whose OWN default differs
                # from the national default is not this default's scope.
                continue
            matches.append(d)
        if len(matches) != 1:
            return None
        district = matches[0]
        for pack in self.catalogue.list_packs(district_id=district.id):
            if pack.scope == "aivo_global":
                continue
            fam = self.graph.family_for_legacy_code(pack.framework_code)
            if fam is not None and fam.owner_authority_id != default.authority_id:
                return None
        j.district = district
        return district

    def _jurisdiction_candidates(self, j: _Jurisdiction) -> list[Authority]:
        if j.country is None:
            return []
        if j.subdivision:
            at_path = [a for a in self.graph.authorities_at_path(j.path) if a.selectable]
            national = [
                a
                for a in self.graph.authorities_in_country(j.country)
                if len(a.jurisdiction_path) == 1
            ]
            seen: set[str] = set()
            out: list[Authority] = []
            for a in at_path + national:
                if a.authority_id not in seen:
                    seen.add(a.authority_id)
                    out.append(a)
            return out
        return list(self.graph.authorities_in_country(j.country))

    def _framework_choices(self, j: _Jurisdiction) -> list[Authority]:
        """School-framework choices a learner in ``j`` may select: the
        international publishers (no jurisdiction) plus the school-framework
        rows registered for the SAME country. Another country's framework
        choices are never offered."""
        return [
            a
            for a in self.graph.school_frameworks()
            if not a.jurisdiction_path or a.country == j.country
        ]

    def _selection_reason(self, j: _Jurisdiction) -> str:
        if j.country is None:
            return "no jurisdiction evidence"
        country = self.graph.country(j.country)
        if j.subdivision:
            return (
                f"{j.subdivision} has no single governing authority; a school, district or "
                "parent selection is required"
            )
        reason = country.selection_required_reason if country else None
        return reason or f"{j.country} requires an explicit authority selection"

    # ── finalisation ──────────────────────────────────────────────────

    def _edition_for(
        self, authority: Authority, as_of: date
    ) -> tuple[AuthorityEdition | None, str | None]:
        return self.graph.edition_effective_on(authority, as_of)

    def _finalize(
        self,
        req: ResolveRequest,
        authority: Authority,
        edition: AuthorityEdition,
        evidence: str,
        j: _Jurisdiction,
        considered: list[dict[str, Any]],
        overridden: list[dict[str, Any]],
        as_of: date,
    ) -> dict[str, Any]:
        # Language pin: exact, or explicitly unresolved. Never the first of
        # several — list order is not evidence of a learner's language of
        # instruction (an English-medium and an Irish-medium school in
        # Ireland follow the same edition in different languages).
        languages = edition.languages or authority.languages
        if req.language:
            wanted = req.language.strip()
            if wanted not in languages:
                return self._unresolved(
                    "language_unavailable",
                    [authority],
                    considered,
                    j,
                    f"edition {edition.version_id} is published in {list(languages)}, not '{wanted}'",
                    selection_required=False,
                    available_languages=list(languages),
                )
            language = wanted
        elif len(languages) == 1:
            language = languages[0]
        else:
            return self._unresolved(
                "language_selection_required",
                [authority],
                considered,
                j,
                f"edition {edition.version_id} is published in {list(languages)}; the learner's "
                "language of instruction must be selected — none is defaulted",
                selection_required=True,
                available_languages=list(languages),
            )

        # Grade pin.
        scheme_id = edition.grade_scheme_id or authority.grade_scheme_id
        mapped = is_scheme_mapped(scheme_id)
        grade_pin: dict[str, Any] | None = None
        bands: tuple[str, ...] | None = None
        if req.grade_band:
            if not mapped:
                return self._unresolved(
                    "grade_scheme_unmapped",
                    [authority],
                    considered,
                    j,
                    f"grade scheme '{scheme_id}' has no authored band table; '{req.grade_band}' "
                    "cannot be pinned",
                    selection_required=False,
                )
            try:
                entry = get_scheme(scheme_id).resolve(req.grade_band)
            except (BandLabelNotRecognizedError, SchemeNotMappedError) as exc:
                return self._unresolved(
                    "grade_band_unrecognized",
                    [authority],
                    considered,
                    j,
                    str(exc),
                    selection_required=False,
                )
            bands = entry.bands
            grade_pin = {
                "requestedLabel": req.grade_band,
                "nativeLabel": entry.label,
                "normalizedBands": list(entry.bands),
                "entryAge": entry.entry_age,
                "exitAge": entry.exit_age,
            }

        # Coverage is derived for the authority that OWNS the framework family:
        # a school-framework choice (British curriculum in a UAE school) has
        # the coverage of the family it delegates to, never its own.
        coverage_authority_id = authority.authority_id
        if authority.authority_type == "school_framework" and authority.framework_family_id:
            family = self.graph.families.get(authority.framework_family_id)
            if family is not None:
                coverage_authority_id = family.owner_authority_id
        coverage: dict[str, Any] | None = None
        if self.coverage_fn is not None:
            coverage = self.coverage_fn(
                coverage_authority_id,
                version_id=edition.version_id
                if edition.authority_id == coverage_authority_id
                else None,
                subject=req.subject,
                grade_bands=bands,
                language=None,
            )

        return {
            "status": "resolved",
            "evidence": evidence,
            "authorityId": authority.authority_id,
            "coverageAuthorityId": coverage_authority_id,
            "authorityDisplayName": authority.display_name,
            "authorityType": authority.authority_type,
            "jurisdictionPath": list(authority.jurisdiction_path),
            "frameworkFamilyId": authority.framework_family_id,
            "legacyFrameworkCode": authority.legacy_framework_code,
            "authorityVersionId": edition.version_id,
            "edition": edition.edition,
            "editionEffectiveFrom": edition.effective_from.isoformat()
            if edition.effective_from
            else None,
            "editionEffectiveTo": edition.effective_to.isoformat()
            if edition.effective_to
            else None,
            "editionSupersededByVersionId": edition.superseded_by_version_id,
            "editionEvidence": edition.evidence,
            "language": language,
            "availableLanguages": list(languages),
            "gradeScheme": {"schemeId": scheme_id, "mapped": mapped},
            "gradePin": grade_pin,
            "asOf": as_of.isoformat(),
            "resolvedJurisdiction": _jurisdiction_dict(self.graph, j),
            "districtId": j.district.id if j.district else None,
            "districtName": j.district.name if j.district else None,
            "coverage": coverage,
            "overridden": overridden,
            "evidenceConsidered": considered,
            "warnings": list(j.warnings),
            "graphVersion": self.graph.graph_version,
        }

    def _unresolved(
        self,
        reason: str,
        candidates: Iterable[Authority],
        considered: list[dict[str, Any]],
        j: _Jurisdiction | None,
        message: str,
        *,
        selection_required: bool,
        available_languages: list[str] | None = None,
    ) -> dict[str, Any]:
        seen: set[str] = set()
        cands: list[dict[str, Any]] = []
        for a in candidates:
            if a.authority_id in seen:
                continue
            seen.add(a.authority_id)
            state = None
            if self.coverage_fn is not None:
                try:
                    state = self.coverage_fn(a.authority_id).get("state")
                except (LookupError, ValueError):
                    # Coverage on a candidate is advisory; the candidate list
                    # must still be complete when a cell cannot be derived.
                    state = None
            cands.append(_candidate(a, state))
        return {
            "status": "unresolved",
            "reason": reason,
            "selectionRequired": selection_required,
            "candidates": cands,
            "message": message,
            # Non-empty only for language reasons: the languages the pinned
            # edition is published in, so the selection can be made.
            "availableLanguages": list(available_languages or []),
            "resolvedJurisdiction": _jurisdiction_dict(self.graph, j) if j else None,
            "evidenceConsidered": considered,
            "warnings": list(j.warnings) if j else [],
            "graphVersion": self.graph.graph_version,
        }


def _countries_conflict(a: Authority, b: Authority) -> bool:
    """Two authorities conflict when both are national-scoped and disagree
    on the country. International publishers (empty path) never conflict."""
    if not a.jurisdiction_path or not b.jurisdiction_path:
        return False
    return a.country != b.country


def authority_record(authority_id: str, graph: AuthorityGraph | None = None) -> dict[str, Any]:
    return authority_to_dict((graph or get_graph()).authority(authority_id))
