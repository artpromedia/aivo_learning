"""
Jurisdiction / authority resolution endpoints (CC-12).

``GET /jurisdictions/resolve`` answers "which authority, which edition,
which language, which grade scheme governs this learner?" with EXACT pins
(``200``, ``status: "resolved"``) or an explicit ``status: "unresolved"``
body that names the reason and the candidates a human must choose from
(``409`` when a selection is required, ``404`` when the country / district
/ authority / edition does not exist, ``400`` when the request is
malformed). Nothing is ever inferred from a ZIP code or a country when the
evidence is lacking, and a non-US learner is never silently mapped to
US/CCSS content (ADR 0040).

The legacy district-level fields (``districtId``, ``region``,
``frameworkCode``, ``frameworkName``, ``gradeBandScheme``, ``gradeBands``)
are still returned with their legacy VALUES so existing consumers keep
working (``region`` stays the state/region code identity-svc persists), but
``districtId`` is now nullable — a resolved authority with no seeded
district scope is a real answer. The content routes (``/lookup``,
``/skills/{id}/path``, ``/validate``) derive their district scope through
the SAME resolver (see ``routes/lookup.py``); the country-level
"first district in the bucket" resolver is gone.

Every response carries ``coverage`` derived from the served catalogue and
a ``registryNote`` stating that registry presence is not seeded curriculum.
``GET /jurisdictions/authorities``, ``…/authorities/{id}``,
``…/coverage`` and ``…/aliases`` expose the graph, its honest coverage
and the lossy legacy aliases.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from curriculum_svc.auth import Principal, require_service_or_user
from curriculum_svc.authority_graph import (
    Authority,
    AuthorityGraph,
    alias_to_dict,
    authority_to_dict,
    get_graph,
)
from curriculum_svc.authority_resolver import AuthorityResolver, ResolveRequest
from curriculum_svc.catalogue import get_catalogue
from curriculum_svc.coverage import (
    CoverageProviders,
    authority_coverage,
    coverage_summary,
    source_discovered,
)
from curriculum_svc.grade_schemes import SchemeNotMappedError, get_scheme

router = APIRouter()

REGISTRY_NOTE = (
    "An authority being registered in the graph does not mean its standards are seeded, "
    "crosswalked, content-grounded, training-eligible or certified. Read `coverage.state`; "
    "`coverage.contentServed` is false until approved packs actually serve its framework."
)

#: unresolved reason → HTTP status. Selection-required states are 409 (the
#: request is well-formed but cannot be answered without a choice); absent
#: entities are 404; malformed input is 400. Shared with the content lookup
#: routes so every endpoint maps the same reason to the same status.
UNRESOLVED_STATUS: dict[str, int] = {
    "country_missing": 400,
    "postal_code_malformed": 400,
    "country_unknown": 404,
    "district_unknown": 404,
    "authority_unknown": 404,
    "pinned_version_unknown": 404,
}


class GradeBandOut(BaseModel):
    """One native band label and what it means on the AIVO ladder.

    `normalizedBands` has more than one entry for a span (UAE "Cycle 1"
    covers Grades 1-4). The equivalence is AGE-ANCHORED — `entryAge` and
    `exitAge` are the anchor, published so a consumer can see the basis
    rather than trusting an opaque mapping. It is not a standard-by-standard
    content alignment and is not offered as one.
    """

    label: str
    normalizedBands: list[str]
    entryAge: int
    exitAge: int


class GradeSchemeOut(BaseModel):
    schemeId: str | None
    mapped: bool


class GradePinOut(BaseModel):
    requestedLabel: str
    nativeLabel: str
    normalizedBands: list[str]
    entryAge: int
    exitAge: int


class AuthorityPinsOut(BaseModel):
    """The exact pins a resolved lookup carries. Every field is either an
    exact value or an explicit null with its reason elsewhere in the body."""

    authorityId: str
    authorityDisplayName: str
    authorityType: str
    jurisdictionPath: list[str]
    frameworkFamilyId: str | None
    legacyFrameworkCode: str | None
    authorityVersionId: str
    edition: str
    editionEffectiveFrom: str | None
    editionEffectiveTo: str | None
    editionSupersededByVersionId: str | None
    editionEvidence: str
    #: Exact: the single published language, or the one the caller
    #: requested. A multilingual edition with no request is never a resolved
    #: result (``language_selection_required``), so this is never a guess.
    language: str
    availableLanguages: list[str]
    gradeScheme: GradeSchemeOut
    gradePin: GradePinOut | None
    evidence: str
    coverageAuthorityId: str
    asOf: str


class ResolvedJurisdictionOut(BaseModel):
    status: str = "resolved"
    country: str | None
    # LEGACY value, unchanged from the country-level era: the district's
    # region/state CODE ("MN", "England", "Lagos"), or the ISO-3166-2 suffix
    # of the resolved subdivision ("TX", "SCT") when no district scope is
    # attached. identity-svc persists it as the learner's `state`; the
    # subdivision's display name is `resolvedJurisdiction.subdivisionName`.
    region: str | None = None
    # Nullable since CC-12: a resolved authority need not have a seeded
    # district scope. Consumers that require content must check
    # `coverage.contentServed`, never `districtId` alone.
    districtId: str | None
    districtName: str | None
    frameworkCode: str
    frameworkName: str
    gradeBandScheme: str
    # GL-A4-3: the band labels this jurisdiction actually uses, in ladder
    # order. None when the scheme has no authored band table.
    gradeBands: list[GradeBandOut] | None = None
    # Set when `gradeBandScheme` is declared but unmapped, so a client can
    # tell "this jurisdiction has no band table yet" from "no bands exist".
    gradeBandsUnavailableReason: str | None = None
    authority: AuthorityPinsOut
    resolvedJurisdiction: dict[str, Any] | None
    coverage: dict[str, Any] | None
    overridden: list[dict[str, Any]]
    evidenceConsidered: list[dict[str, Any]]
    warnings: list[str]
    registryNote: str = REGISTRY_NOTE
    graphVersion: str
    # BX10 / D-30: what a US learner is actually taught, in words an adult
    # can read — "ccss" for a CCSS state, "ccss_proxy_for_<st>" where CCSS
    # stands in for state standards that are not ingested, "state_standards"
    # once a gate-admitted state pack serves the district. Null outside the
    # US or when no state is known.
    standardsProvenance: dict[str, Any] | None = None


# ── Shared helpers ────────────────────────────────────────────────────


def _coverage_fn(cat, graph: AuthorityGraph):
    providers = CoverageProviders()

    def _fn(authority_id: str, **kwargs: Any) -> dict[str, Any]:
        return authority_coverage(cat, authority_id, graph, providers, **kwargs)

    return _fn


def build_resolver() -> AuthorityResolver:
    """A resolver over the process-wide catalogue (snapshot or mutable
    store) and the bundled graph, with catalogue-derived coverage."""
    cat = get_catalogue()
    graph = get_graph()
    return AuthorityResolver(
        graph=graph,
        catalogue=cat,
        pins=cat.authority_pins(),
        coverage_fn=_coverage_fn(cat, graph),
    )


def _parse_as_of(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"asOf must be an ISO date: {exc}") from exc


def resolve_or_http(req: ResolveRequest) -> dict[str, Any]:
    """Run the resolver and translate an unresolved result into the HTTP
    status the reason warrants. The structured body is passed through the
    error envelope untouched so consumers always see the same shape."""
    result = build_resolver().resolve(req)
    if result["status"] == "resolved":
        return result
    raise HTTPException(
        status_code=UNRESOLVED_STATUS.get(result["reason"], 409),
        detail=result,
    )


def _grade_bands(scheme_id: str | None) -> tuple[list[GradeBandOut] | None, str | None]:
    try:
        scheme = get_scheme(scheme_id)
    except SchemeNotMappedError:
        return None, (
            f"grade band scheme '{scheme_id}' has no authored band table; curriculum for "
            "this jurisdiction cannot be routed by band"
        )
    return [
        GradeBandOut(
            label=e.label,
            normalizedBands=list(e.bands),
            entryAge=e.entry_age,
            exitAge=e.exit_age,
        )
        for e in scheme.entries
    ], None


def legacy_region(district_id: str | None, subdivision: str | None) -> str | None:
    """The pre-CC-12 ``region`` value: a district's ``region``/``state`` code
    (US districts carry the two-letter state, "MN"), else the ISO-3166-2
    suffix of the subdivision ("US-TX" → "TX"). Never a display name —
    consumers persist this as a state code."""
    if district_id:
        district = get_catalogue().get_district(district_id)
        if district is not None:
            return district.region or district.state or None
    if subdivision and "-" in subdivision:
        return subdivision.split("-", 1)[1]
    return None


def standards_provenance_for(
    result: dict[str, Any], subject: str | None = None
) -> dict[str, Any] | None:
    """BX10: the adult-readable provenance of a RESOLVED result (the strict
    resolution contract itself is untouched; this rides beside it)."""
    from curriculum_svc.state_standards import standards_provenance

    if result.get("status") != "resolved":
        return None
    jur = result.get("resolvedJurisdiction") or {}
    cat = get_catalogue()
    district = cat.get_district(result["districtId"]) if result.get("districtId") else None
    country = (district.country if district else None) or jur.get("country")
    state = (district.state if district else None) or None
    sub = jur.get("subdivision")
    if not state and sub and "-" in sub:
        state = sub.split("-", 1)[1]
    return standards_provenance(
        authority_id=result.get("authorityId"),
        country=country,
        state=state,
        subject=subject,
        catalogue=cat,
        district_id=district.id if district else None,
    )


def resolved_out(
    result: dict[str, Any], graph: AuthorityGraph | None = None, subject: str | None = None
) -> ResolvedJurisdictionOut:
    graph = graph or get_graph()
    authority = graph.authority(result["authorityId"])
    scheme_id = result["gradeScheme"]["schemeId"]
    bands, reason = _grade_bands(scheme_id)
    jur = result.get("resolvedJurisdiction") or {}
    region = legacy_region(result.get("districtId"), jur.get("subdivision"))
    pins = AuthorityPinsOut(
        authorityId=result["authorityId"],
        authorityDisplayName=result["authorityDisplayName"],
        authorityType=result["authorityType"],
        jurisdictionPath=result["jurisdictionPath"],
        frameworkFamilyId=result["frameworkFamilyId"],
        legacyFrameworkCode=result["legacyFrameworkCode"],
        authorityVersionId=result["authorityVersionId"],
        edition=result["edition"],
        editionEffectiveFrom=result["editionEffectiveFrom"],
        editionEffectiveTo=result["editionEffectiveTo"],
        editionSupersededByVersionId=result["editionSupersededByVersionId"],
        editionEvidence=result["editionEvidence"],
        language=result["language"],
        availableLanguages=result["availableLanguages"],
        gradeScheme=GradeSchemeOut(**result["gradeScheme"]),
        gradePin=GradePinOut(**result["gradePin"]) if result.get("gradePin") else None,
        evidence=result["evidence"],
        coverageAuthorityId=result["coverageAuthorityId"],
        asOf=result["asOf"],
    )
    return ResolvedJurisdictionOut(
        country=jur.get("country") or authority.country,
        region=region,
        districtId=result.get("districtId"),
        districtName=result.get("districtName"),
        frameworkCode=authority.legacy_framework_code or (authority.framework_family_id or ""),
        frameworkName=authority.framework_family_name or authority.display_name,
        gradeBandScheme=scheme_id or "",
        gradeBands=bands,
        gradeBandsUnavailableReason=reason,
        authority=pins,
        resolvedJurisdiction=result.get("resolvedJurisdiction"),
        coverage=result.get("coverage"),
        overridden=result.get("overridden", []),
        evidenceConsidered=result.get("evidenceConsidered", []),
        warnings=result.get("warnings", []),
        graphVersion=result["graphVersion"],
        standardsProvenance=standards_provenance_for(result, subject),
    )


# ── Resolve ───────────────────────────────────────────────────────────


@router.get("/jurisdictions/resolve", response_model=ResolvedJurisdictionOut)
def resolve_jurisdiction(
    country: str | None = Query(default=None, min_length=2, max_length=8),
    region: str | None = Query(default=None, max_length=64),
    subdivision: str | None = Query(default=None, max_length=8),
    postalCode: str | None = Query(default=None, max_length=12),
    districtId: str | None = Query(default=None, max_length=128),
    schoolId: str | None = Query(default=None, max_length=128),
    learnerId: str | None = Query(default=None, max_length=128),
    authorityId: str | None = Query(default=None, max_length=64),
    authorityVersionId: str | None = Query(default=None, max_length=128),
    schoolingMode: str | None = Query(default=None, max_length=16),
    asOf: str | None = Query(default=None, max_length=10),
    gradeBand: str | None = Query(default=None, max_length=32),
    language: str | None = Query(default=None, max_length=16),
    subject: str | None = Query(default=None, max_length=64),
    _auth: Principal = Depends(require_service_or_user),
) -> ResolvedJurisdictionOut:
    """Resolve a learner's curriculum authority to exact pins.

    Evidence precedence for an in-school learner is ``schoolId`` pin >
    ``districtId`` (pin, or the district's served framework — a catalogue
    id or a 7-digit NCES LEAID; a US ``postalCode`` names the catalogue
    district of its NCES LEA only when the ZIP lies in ONE LEA — a ZIP that
    spans several is ``selection_required`` with each candidate LEA as a
    ``postal_code_candidate`` evidence row, nothing picked) > ``authorityId``
    (parent / homeschool selection) > jurisdiction default (``country`` +
    ``subdivision``/``region``). A ``schoolingMode=homeschool`` learner
    follows their ZIP's jurisdiction (D-30) — an ``authorityId`` selection
    applies on its own only when the ZIP cannot decide — and never inherits
    a school's or district's own pin. ``authorityVersionId`` pins an exact
    historical edition; ``asOf`` selects the edition effective on a date.
    Without sufficient evidence the response is an explicit ``unresolved``
    body with candidates (409) — never a guess.

    ``standardsProvenance`` says what a US learner is actually taught. A
    state's own standards load only under that state's RECORDED terms of use
    (D-30): a state whose terms are not recorded (Texas today) is refused by
    the terms gate and never loaded — the snapshot compiler refuses to build
    a catalogue carrying its packs and the bundled-snapshot loader refuses a
    state pack without the clearance stamp — so its learners keep the CCSS
    content, labelled ``ccss_proxy_for_<st>`` (``ccss`` only where adoption
    is evidenced). ``state_standards`` appears only once a gate-cleared state
    pack serves the district.
    """
    result = resolve_or_http(
        ResolveRequest(
            country=country,
            region=region,
            subdivision=subdivision,
            postal_code=postalCode,
            district_id=districtId,
            school_id=schoolId,
            learner_id=learnerId,
            authority_id=authorityId,
            authority_version_id=authorityVersionId,
            schooling_mode=schoolingMode,
            as_of=_parse_as_of(asOf),
            grade_band=gradeBand,
            language=language,
            subject=subject,
        )
    )
    return resolved_out(result, subject=subject)


# ── Authorities ───────────────────────────────────────────────────────


class AuthorityListItem(BaseModel):
    authorityId: str
    displayName: str
    authorityType: str
    jurisdictionPath: list[str]
    parentAuthorityId: str | None
    frameworkFamilyId: str | None
    legacyFrameworkCode: str | None
    languages: list[str]
    gradeSchemeId: str | None
    gradeSchemeMapped: bool
    editions: int
    selectable: bool
    coverageState: str
    contentServed: bool
    sourceDiscovered: bool


class AuthorityListResponse(BaseModel):
    authorities: list[AuthorityListItem]
    total: int
    graphVersion: str
    curriculumVersion: str
    registryNote: str = REGISTRY_NOTE


def _list_item(a: Authority, cov: dict[str, Any], graph: AuthorityGraph) -> AuthorityListItem:
    from curriculum_svc.grade_schemes import is_scheme_mapped

    return AuthorityListItem(
        authorityId=a.authority_id,
        displayName=a.display_name,
        authorityType=a.authority_type,
        jurisdictionPath=list(a.jurisdiction_path),
        parentAuthorityId=a.parent_authority_id,
        frameworkFamilyId=a.framework_family_id,
        legacyFrameworkCode=a.legacy_framework_code,
        languages=list(a.languages),
        gradeSchemeId=a.grade_scheme_id,
        gradeSchemeMapped=is_scheme_mapped(a.grade_scheme_id),
        editions=len(a.editions),
        selectable=a.selectable,
        coverageState=cov["state"],
        contentServed=cov["contentServed"],
        sourceDiscovered=cov["sourceDiscovered"],
    )


@router.get("/jurisdictions/authorities", response_model=AuthorityListResponse)
def list_authorities(
    country: str | None = Query(default=None, max_length=8),
    authorityType: str | None = Query(default=None, max_length=32),
    coverageState: str | None = Query(default=None, max_length=32),
    _auth: Principal = Depends(require_service_or_user),
) -> AuthorityListResponse:
    """Every registered authority with its DERIVED coverage state. A row
    here is a registration, not seeded curriculum — filter on
    ``coverageState=content_grounded`` for what is actually served."""
    graph = get_graph()
    cat = get_catalogue()
    summary = coverage_summary(cat, graph)
    state_by_id = {row["authorityId"]: row["state"] for row in summary["perAuthority"]}
    items: list[AuthorityListItem] = []
    for a in sorted(graph.authorities.values(), key=lambda a: a.authority_id):
        if country and (a.country or "") != country.strip().upper():
            continue
        if authorityType and a.authority_type != authorityType:
            continue
        state = state_by_id.get(a.authority_id, "registered")
        if coverageState and state != coverageState:
            continue
        cov = {
            "state": state,
            "contentServed": state in ("content_grounded", "training_eligible", "certified"),
            # The same definition the detail endpoint / coverage uses (row OR
            # edition source cards), so list and detail can never disagree.
            "sourceDiscovered": source_discovered(a),
        }
        items.append(_list_item(a, cov, graph))
    return AuthorityListResponse(
        authorities=items,
        total=len(items),
        graphVersion=graph.graph_version,
        curriculumVersion=cat.curriculum_version,
    )


class AuthorityDetailResponse(BaseModel):
    authority: dict[str, Any]
    coverage: dict[str, Any]
    children: list[str]
    aliasesReferencing: list[str]
    graphVersion: str
    registryNote: str = REGISTRY_NOTE


@router.get("/jurisdictions/authorities/{authority_id}", response_model=AuthorityDetailResponse)
def get_authority(
    authority_id: str,
    _auth: Principal = Depends(require_service_or_user),
) -> AuthorityDetailResponse:
    graph = get_graph()
    authority = graph.get_authority(authority_id)
    if authority is None:
        raise HTTPException(status_code=404, detail=f"unknown authority '{authority_id}'")
    cat = get_catalogue()
    return AuthorityDetailResponse(
        authority=authority_to_dict(authority),
        coverage=authority_coverage(cat, authority.authority_id, graph),
        children=[c.authority_id for c in graph.children(authority.authority_id)],
        aliasesReferencing=sorted(
            al.alias
            for al in graph.aliases.values()
            if authority.authority_id in al.candidate_authority_ids
            or al.default_authority_id == authority.authority_id
        ),
        graphVersion=graph.graph_version,
    )


# ── Coverage ──────────────────────────────────────────────────────────


class CoverageResponse(BaseModel):
    graphVersion: str
    curriculumVersion: str
    authorities: int
    byCoverageState: dict[str, int]
    byCountry: dict[str, dict[str, int]]
    byAuthorityType: dict[str, dict[str, int]]
    cells: int
    perAuthority: list[dict[str, Any]]
    registryNote: str = REGISTRY_NOTE


@router.get("/jurisdictions/coverage", response_model=CoverageResponse)
def coverage(
    country: str | None = Query(default=None, max_length=8),
    _auth: Principal = Depends(require_service_or_user),
) -> CoverageResponse:
    """Honest coverage counts per country / authority type / coverage
    state, derived from the served catalogue on every call."""
    summary = coverage_summary(get_catalogue(), get_graph())
    if country:
        c = country.strip().upper()
        summary["perAuthority"] = [r for r in summary["perAuthority"] if r["country"] == c]
        summary["byCountry"] = {k: v for k, v in summary["byCountry"].items() if k == c}
    return CoverageResponse(**summary)


# ── Aliases ───────────────────────────────────────────────────────────


class AliasListResponse(BaseModel):
    aliases: list[dict[str, Any]]
    lossy: int
    graphVersion: str


@router.get("/jurisdictions/aliases", response_model=AliasListResponse)
def list_aliases(_auth: Principal = Depends(require_service_or_user)) -> AliasListResponse:
    """The legacy country-level registry codes and what each collapsed.
    A ``lossy`` alias never resolves on its own — the resolver returns
    ``selection_required`` with the candidates."""
    graph = get_graph()
    rows = [alias_to_dict(a) for a in sorted(graph.aliases.values(), key=lambda a: a.alias)]
    return AliasListResponse(
        aliases=rows,
        lossy=sum(1 for r in rows if r["lossy"]),
        graphVersion=graph.graph_version,
    )
