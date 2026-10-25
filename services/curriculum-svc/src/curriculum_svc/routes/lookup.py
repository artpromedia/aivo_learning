"""
Curriculum lookup endpoints.

These are deliberately read-only and side-effect-free — the service is
the canonical replacement for ad-hoc LLM-synthesized curriculum, and any
caller (brain-svc, tutor-svc, admin UI) should be able to memoize the
responses indefinitely.

Learner-serving calls must identify the learner's jurisdiction: a US
``zipCode``/``districtId`` or a ``country`` (+ optional ``region``) for
non-US learners. The DISTRICT SCOPE content is served from is derived by
the same :class:`~curriculum_svc.authority_resolver.AuthorityResolver`
that answers ``/jurisdictions/resolve`` (CC-12): an explicit ``districtId``,
a US ZIP that maps to a catalogue district, or the resolver's guarded
jurisdiction-default district. A bare country code that is a lossy legacy
alias (``GB``, ``AE``, ``IN``, …) or a region with no default authority
(``AE`` + ``Dubai``, ``IN`` + ``Maharashtra``) names NO district and the
lookup answers with the resolver's explicit unresolved body — the
country-level "first district in the bucket" resolver no longer exists.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from curriculum_svc.auth import Principal, require_service_or_user
from curriculum_svc.authority_graph import get_graph
from curriculum_svc.authority_resolver import ResolveRequest
from curriculum_svc.catalogue import District, Skill, get_catalogue
from curriculum_svc.routes.jurisdictions import (
    REGISTRY_NOTE,
    UNRESOLVED_STATUS,
    AuthorityPinsOut,
    build_resolver,
    resolved_out,
)

router = APIRouter()

#: Unresolved reasons that leave the DISTRICT scope intact: the district was
#: evidenced (explicit id, mapped ZIP, or the guarded default) but the
#: authority / edition / language / grade pin could not be completed. Content
#: is still served BY DISTRICT SCOPE and the resolution block says exactly
#: what is missing. Every other reason (no district, unknown district, an
#: unmapped or malformed ZIP, conflicting evidence, unknown authority …) is
#: fail-closed: the unresolved body is returned as the HTTP error and no
#: content is served. This is an allow-list — a new reason serves nothing
#: until it is added here deliberately.
LOOKUP_SERVABLE_UNRESOLVED: frozenset[str] = frozenset(
    {
        "selection_required",
        "district_multiple_frameworks",
        "language_selection_required",
        "language_unavailable",
        "grade_scheme_unmapped",
        "grade_band_unrecognized",
        "no_edition_effective",
        "edition_ambiguous",
    }
)


class LookupResolutionOut(BaseModel):
    """CC-12: the authority resolution attached to every content lookup.

    ``status`` is ``resolved`` with exact ``authority`` pins, or
    ``unresolved`` with the reason and candidate authorities — never a
    guess. Content in the same response was served by DISTRICT scope; the
    resolution says which authority's framework that content belongs to
    and how far its coverage has been proven, or why no exact pin exists.
    """

    status: str
    authority: AuthorityPinsOut | None = None
    coverage: dict | None = None
    reason: str | None = None
    selectionRequired: bool = False
    candidates: list[dict] = []
    availableLanguages: list[str] = []
    message: str | None = None
    warnings: list[str] = []
    graphVersion: str
    registryNote: str = REGISTRY_NOTE
    # BX10 / D-30: see ResolvedJurisdictionOut.standardsProvenance.
    standardsProvenance: dict | None = None


def resolution_out(result: dict[str, Any], subject: str | None = None) -> LookupResolutionOut:
    if result["status"] == "resolved":
        out = resolved_out(result, get_graph(), subject=subject)
        return LookupResolutionOut(
            status="resolved",
            authority=out.authority,
            coverage=out.coverage,
            warnings=out.warnings,
            graphVersion=out.graphVersion,
            standardsProvenance=out.standardsProvenance,
        )
    return LookupResolutionOut(
        status="unresolved",
        reason=result["reason"],
        selectionRequired=result["selectionRequired"],
        candidates=result["candidates"],
        availableLanguages=list(result.get("availableLanguages") or []),
        message=result["message"],
        warnings=result.get("warnings", []),
        graphVersion=result["graphVersion"],
    )


@dataclass(frozen=True)
class LookupScope:
    """What a content lookup may serve: the evidenced district scope (or
    none) plus the explicit resolution block for the response."""

    district: District | None
    resolution: LookupResolutionOut
    result: dict[str, Any]


def resolve_lookup_scope(
    *,
    country: str | None,
    region: str | None,
    zip_code: str | None,
    postal_code: str | None,
    district_id: str | None,
    school_id: str | None = None,
    learner_id: str | None = None,
    grade_band: str | None = None,
    subject: str | None = None,
    language: str | None = None,
) -> LookupScope:
    """Resolve the caller's ACTUAL evidence through the authority resolver
    and derive the district scope content may be served from.

    Backward compatible: a bare ``zipCode`` (no ``country``) is a US lookup
    by convention — the ZIP may only name a catalogue district, never an
    authority. Raises the resolver's explicit unresolved body as an HTTP
    error (409 selection required, 404 absent, 400 malformed) whenever no
    district was evidenced or the reason is not in
    :data:`LOOKUP_SERVABLE_UNRESOLVED`.
    """
    postal = postal_code or zip_code  # zipCode remains the US postal field.
    if not country and not postal and not district_id:
        raise HTTPException(
            status_code=400,
            detail="Provide `country` (with optional region/postalCode), a US `zipCode`, "
            "or a `districtId`.",
        )
    result = build_resolver().resolve(
        ResolveRequest(
            country=country,
            region=region,
            postal_code=postal,
            district_id=district_id,
            school_id=school_id,
            learner_id=learner_id,
            grade_band=grade_band,
            subject=subject,
            language=language,
        )
    )
    cat = get_catalogue()
    if result["status"] == "resolved":
        did = result.get("districtId")
        district = cat.get_district(did) if did else None
        return LookupScope(district, resolution_out(result, subject), result)
    jur = result.get("resolvedJurisdiction") or {}
    did = jur.get("districtId")
    district = cat.get_district(did) if did else None
    if district is None or result["reason"] not in LOOKUP_SERVABLE_UNRESOLVED:
        raise HTTPException(
            status_code=UNRESOLVED_STATUS.get(result["reason"], 409),
            detail=result,
        )
    return LookupScope(district, resolution_out(result, subject), result)


class SkillOut(BaseModel):
    id: str
    subject: str
    gradeBand: str
    label: str
    summary: str
    prerequisites: list[str]
    source: str = ""
    # GL-A4-5: SPDX-style license id; null = unspecified.
    license: str | None = None
    # GL-A4-4: ids of the misconceptions that obstruct this skill.
    misconceptionIds: list[str] = []
    # BX10: a state standard's own code, its place in the state's published
    # order, and the CCSS-anchored skill ids it crosswalks to (null/empty for
    # every non-state skill).
    stateCode: str | None = None
    stateOrder: int | None = None
    crosswalk: list[str] = []

    @classmethod
    def from_skill(cls, s: Skill) -> SkillOut:
        return cls(
            id=s.id,
            subject=s.subject,
            gradeBand=s.grade_band,
            label=s.label,
            summary=s.summary,
            prerequisites=list(s.prerequisites),
            source=s.source,
            license=s.license,
            misconceptionIds=list(s.misconception_ids),
            stateCode=s.state_code,
            stateOrder=s.state_order,
            crosswalk=list(s.crosswalk),
        )


class DistrictOut(BaseModel):
    id: str
    name: str
    state: str
    zipCodes: list[str]
    # BX10: the NCES LEAID — the canonical district id identity-svc persists.
    leaid: str | None = None

    @classmethod
    def from_district(cls, d: District) -> DistrictOut:
        return cls(
            id=d.id, name=d.name, state=d.state, zipCodes=list(d.zip_codes), leaid=d.leaid
        )


class ContentPackOut(BaseModel):
    id: str
    title: str
    subject: str
    gradeBand: str
    skillIds: list[str]
    districtIds: list[str]
    # CC-12: the framework family code the pack carries, and the exact
    # authority edition it is attributed to (null = unattributed).
    frameworkCode: str = ""
    authorityVersionId: str | None = None


class LookupResponse(BaseModel):
    # None when the authority resolved but no district scope is seeded for
    # it (e.g. `country=SA`): the pins are exact and nothing is served.
    district: DistrictOut | None = None
    skills: list[SkillOut]
    contentPacks: list[ContentPackOut]
    # GL-A4-1: the graph-content version this response resolved against —
    # the value consumers pin as VersionPins.curriculumVersion.
    curriculumVersion: str = ""
    # CC-12: exact authority/version/language/grade pins, or an explicit
    # unresolved result. Never absent on a served lookup.
    resolution: LookupResolutionOut | None = None


class DistrictResolveResponse(BaseModel):
    zipCode: str
    district: DistrictOut


def _resolve_district_from_zip(
    zip_code: str, chosen_district_id: str | None = None
) -> tuple[str, District]:
    cat = get_catalogue()
    try:
        normalized = cat.normalize_zip_code(zip_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    match = cat.match_zip(normalized)
    if match.selection_required and chosen_district_id:
        # The family's choice (a catalogue id or LEAID) is honoured only when
        # it is one of the districts this ZIP actually overlaps.
        chosen = cat.get_district(chosen_district_id)
        if chosen is not None and any(
            c.district_id == chosen.id for c in match.candidates
        ):
            return normalized, chosen
    if match.selection_required:
        # BX10: a ZIP spanning several NCES districts names none of them
        # (identity-svc `multiple_candidates`, FX10) — the family chooses.
        raise HTTPException(
            status_code=409,
            detail={
                "reason": "postal_code_spans_districts",
                "selectionRequired": True,
                "zipCode": normalized,
                "message": (
                    f"ZIP code {normalized} spans {len(match.candidates)} school districts; "
                    "a districtId is required — none is inferred."
                ),
                "candidates": [
                    {
                        "leaid": c.leaid,
                        "name": c.name,
                        "state": c.state,
                        "weight": c.weight,
                        "districtId": c.district_id,
                    }
                    for c in match.candidates
                ],
            },
        )
    district = match.district
    if district is None:
        raise HTTPException(
            status_code=404,
            detail=f"No district curriculum mapping found for ZIP code {normalized}.",
        )
    return normalized, district


@router.get("/districts/resolve", response_model=DistrictResolveResponse)
def resolve_district(
    zipCode: str = Query(..., min_length=5, max_length=10),
    districtId: str | None = Query(default=None, max_length=128),
    _auth: Principal = Depends(require_service_or_user),
) -> DistrictResolveResponse:
    """Resolve the learner's enrollment ZIP code to the district whose
    curriculum should be served. (US ZIP path — the ZIP's NCES LEA, from the
    same directory identity-svc uses, mapped to its catalogue district; it
    names a district and asserts nothing about an authority; see
    ``/jurisdictions/resolve`` for the authority resolver.)

    BX10: a ZIP that spans several NCES districts names NONE of them — 409
    ``postal_code_spans_districts`` with every candidate (LEAID, weight,
    catalogue district id) — unless ``districtId`` is the family's choice
    among exactly those candidates.
    """
    normalized, district = _resolve_district_from_zip(zipCode, districtId)
    return DistrictResolveResponse(zipCode=normalized, district=DistrictOut.from_district(district))


@router.get("/lookup", response_model=LookupResponse)
def lookup(
    subject: str | None = Query(default=None, max_length=64),
    gradeBand: str | None = Query(default=None, max_length=16),
    skillId: str | None = Query(default=None, max_length=128),
    zipCode: str | None = Query(default=None, max_length=10),
    country: str | None = Query(default=None, max_length=8),
    region: str | None = Query(default=None, max_length=64),
    postalCode: str | None = Query(default=None, max_length=12),
    districtId: str | None = Query(default=None, max_length=128),
    schoolId: str | None = Query(default=None, max_length=128),
    classId: str | None = Query(default=None, max_length=128),
    learnerId: str | None = Query(default=None, max_length=128),
    language: str | None = Query(default=None, max_length=16),
    _auth: Principal = Depends(require_service_or_user),
) -> LookupResponse:
    """Lookup over the jurisdiction-scoped catalogue.

    The learner's jurisdiction must be identifiable: pass either a US
    `zipCode` (or `postalCode`) / `districtId`, or a `country` (with
    optional `region`) for non-US learners. The authority resolver turns
    that evidence into a district scope; only curriculum packs and skills
    available to that district are returned, so the baseline, lesson, and
    tutor flows never serve generic or wrong-jurisdiction curriculum. When
    the evidence names no district (a bare `GB`, `AE` + `Dubai`, an
    unmapped ZIP …) the response is the resolver's explicit unresolved body
    (409 / 404 / 400) — nothing is inferred and nothing is served.

    `skillId` returns one specific skill node plus its immediate
    prerequisites only when that skill is available in the learner's
    jurisdiction curriculum.

    GL-A4-6: `schoolId` / `classId` / `learnerId` select curriculum
    OVERLAYS. Resolution is narrowest-wins (learner > class > school >
    district) — when an overlay matches, only that scope's packs are
    returned, so an accelerated class does not also receive the district's
    default sequence. With no overlay match the result is exactly the
    district resolution, so existing callers are unaffected.

    CC-12: every response carries `resolution` — exact authority / edition /
    language / grade pins, or an explicit unresolved reason (for example
    `language_selection_required` when the edition is published in several
    languages and none was passed as `language`).
    """
    if not subject and not gradeBand and not skillId:
        raise HTTPException(
            status_code=400,
            detail="At least one of `subject`, `gradeBand`, or `skillId` must be provided.",
        )

    cat = get_catalogue()
    target: Skill | None = None
    if skillId:
        target = cat.get_skill(skillId)
        if not target:
            raise HTTPException(status_code=404, detail=f"Unknown skillId: {skillId}")

    scope = resolve_lookup_scope(
        country=country,
        region=region,
        zip_code=zipCode,
        postal_code=postalCode,
        district_id=districtId,
        school_id=schoolId,
        learner_id=learnerId,
        grade_band=target.grade_band if target else gradeBand,
        subject=target.subject if target else subject,
        language=language,
    )
    district = scope.district
    if district is None:
        # Exact pins, no seeded district scope: an honest empty result.
        return LookupResponse(
            district=None,
            skills=[],
            contentPacks=[],
            curriculumVersion=cat.curriculum_version,
            resolution=scope.resolution,
        )

    if target is not None:
        # F12-1: availability follows the SAME overlay resolution as the
        # pack list — a skill carried only by a learner/class/school-bound
        # pack serves only when that overlay matches, and never leaks to
        # the whole district.
        resolved_packs = cat.resolve_packs_for_scope(
            district_id=district.id,
            school_id=schoolId,
            class_id=classId,
            learner_id=learnerId,
            subject=target.subject,
        )
        if not cat.skill_is_available_to_scope(target.id, resolved_packs):
            raise HTTPException(
                status_code=403,
                detail=f"Skill {target.id} is not available in the resolved curriculum "
                f"scope of district {district.id}.",
            )
        skills = [SkillOut.from_skill(target)]
        for pre_id in target.prerequisites:
            pre = cat.get_skill(pre_id)
            if pre and cat.skill_is_available_to_scope(pre_id, resolved_packs):
                skills.append(SkillOut.from_skill(pre))
        return LookupResponse(
            district=DistrictOut.from_district(district),
            skills=skills,
            contentPacks=[],
            curriculumVersion=cat.curriculum_version,
            resolution=scope.resolution,
        )

    # F12-1: resolve the packs FIRST, then derive the skills from exactly
    # those packs — packs and skills in one response always describe the
    # same tenant/learner/class scope and source revision, never a
    # district-wide skill union next to overlay-resolved packs.
    resolved_packs = cat.resolve_packs_for_scope(
        district_id=district.id,
        school_id=schoolId,
        class_id=classId,
        learner_id=learnerId,
        subject=subject,
        grade_band=gradeBand,
    )
    skills = [
        SkillOut.from_skill(s)
        for s in cat.skills_for_packs(resolved_packs, subject=subject, grade_band=gradeBand)
    ]
    packs = [
        ContentPackOut(
            id=p.id,
            title=p.title,
            subject=p.subject,
            gradeBand=p.grade_band,
            skillIds=list(p.skill_ids),
            districtIds=list(p.district_ids),
            frameworkCode=p.framework_code,
            authorityVersionId=p.authority_version_id,
        )
        for p in resolved_packs
    ]
    return LookupResponse(
        district=DistrictOut.from_district(district),
        skills=skills,
        contentPacks=packs,
        curriculumVersion=cat.curriculum_version,
        resolution=scope.resolution,
    )


class PrereqPathResponse(BaseModel):
    skillId: str
    district: DistrictOut
    path: list[SkillOut]
    # CC-12: the same explicit resolution block as `/lookup`.
    resolution: LookupResolutionOut | None = None


@router.get("/skills/{skill_id}/path", response_model=PrereqPathResponse)
def prereq_path(
    skill_id: str,
    zipCode: str | None = Query(default=None, max_length=10),
    postalCode: str | None = Query(default=None, max_length=16),
    country: str | None = Query(default=None, max_length=2),
    region: str | None = Query(default=None, max_length=64),
    districtId: str | None = Query(default=None, max_length=128),
    language: str | None = Query(default=None, max_length=16),
    _auth: Principal = Depends(require_service_or_user),
) -> PrereqPathResponse:
    """Return the prerequisite chain leading up to a skill, prerequisites
    first, filtered to the learner's district curriculum.

    GL-A4-6: internationalized — accepts the SAME jurisdiction arguments as
    /lookup (country + optional region/postalCode, or districtId), not just
    a US ZIP. A bare zipCode stays a US lookup, so existing callers are
    unaffected; a non-US learner is no longer locked out of prerequisites.
    CC-12: the district scope comes from the authority resolver, exactly as
    for /lookup; a prerequisite path needs a seeded district scope (404
    when the authority resolved without one).
    """
    cat = get_catalogue()
    target = cat.get_skill(skill_id)
    if not target:
        raise HTTPException(status_code=404, detail=f"Unknown skill_id: {skill_id}")
    scope = resolve_lookup_scope(
        country=country,
        region=region,
        zip_code=zipCode,
        postal_code=postalCode,
        district_id=districtId,
        grade_band=target.grade_band,
        subject=target.subject,
        language=language,
    )
    district = scope.district
    if district is None:
        raise HTTPException(
            status_code=404,
            detail={
                "message": "the authority resolved but no district curriculum scope is seeded "
                "for it; a prerequisite path needs served packs",
                "resolution": scope.resolution.model_dump(),
            },
        )
    if not cat.skill_is_available_to_district(skill_id, district.id):
        raise HTTPException(
            status_code=403,
            detail=f"Skill {skill_id} is not available in district {district.id} curriculum.",
        )
    path = [
        SkillOut.from_skill(s) for s in cat.prerequisite_path(skill_id, district_id=district.id)
    ]
    return PrereqPathResponse(
        skillId=skill_id,
        district=DistrictOut.from_district(district),
        path=path,
        resolution=scope.resolution,
    )


class VersionResponse(BaseModel):
    """GL-A4-1: the served graph's identity — what a decision pin resolves to."""

    curriculumVersion: str
    schemaVersion: int | None = None
    generatedAt: str | None = None
    skills: int
    contentPacks: int
    districts: int
    subjects: list[str]
    # CC-12: the authority graph version and its HONEST split — registered
    # is a registration count, contentGrounded is what is actually served.
    graphVersion: str = ""
    authoritiesRegistered: int = 0
    authoritiesContentGrounded: int = 0
    registryNote: str = REGISTRY_NOTE


@router.get("/version", response_model=VersionResponse)
def curriculum_version(_auth: Principal = Depends(require_service_or_user)) -> VersionResponse:
    """The exact graph-content version the service is serving, plus honest
    coverage counts. `VersionPins.curriculumVersion` values pin against this."""
    from curriculum_svc.coverage import coverage_summary

    cat = get_catalogue()
    graph = get_graph()
    skills = cat.list_skills()
    summary = coverage_summary(cat, graph)
    return VersionResponse(
        curriculumVersion=cat.curriculum_version,
        schemaVersion=None,
        generatedAt=None,
        skills=len(skills),
        contentPacks=len(cat.list_packs()),
        districts=len(cat.list_districts()) if hasattr(cat, "list_districts") else 0,
        subjects=sorted({s.subject for s in skills}),
        graphVersion=graph.graph_version,
        authoritiesRegistered=summary["authorities"],
        authoritiesContentGrounded=summary["byCoverageState"].get("content_grounded", 0)
        + summary["byCoverageState"].get("training_eligible", 0)
        + summary["byCoverageState"].get("certified", 0),
    )


class MisconceptionOut(BaseModel):
    """GL-A4-4: a modeled wrong understanding that blocks a skill."""

    id: str
    subject: str
    label: str
    description: str
    indicators: list[str]
    source: str


class MisconceptionListResponse(BaseModel):
    misconceptions: list[MisconceptionOut]
    curriculumVersion: str


def _misconception_out(m) -> MisconceptionOut:
    return MisconceptionOut(
        id=m.id,
        subject=m.subject,
        label=m.label,
        description=m.description,
        indicators=list(m.indicators),
        source=m.source,
    )


@router.get("/misconceptions", response_model=MisconceptionListResponse)
def list_misconceptions(
    subject: str | None = Query(default=None, max_length=64),
    skillId: str | None = Query(default=None, max_length=128),
    _auth: Principal = Depends(require_service_or_user),
) -> MisconceptionListResponse:
    """The misconception vocabulary (GL-A4-4), optionally narrowed to a
    subject or to the misconceptions that obstruct one skill.

    This is the vocabulary, never a diagnosis: a row says what a
    misconception LOOKS like (its observable indicators), not that any
    learner holds it. An unknown skillId is a 404 rather than an empty
    list, so a typo never reads as "this skill has no misconceptions".
    """
    cat = get_catalogue()
    if skillId is not None:
        if cat.get_skill(skillId) is None:
            raise HTTPException(status_code=404, detail=f"Unknown skillId: {skillId}")
        found = cat.misconceptions_for_skill(skillId)
    else:
        found = cat.list_misconceptions(subject=subject)
    return MisconceptionListResponse(
        misconceptions=[_misconception_out(m) for m in found],
        curriculumVersion=cat.curriculum_version,
    )
