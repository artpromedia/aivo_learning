"""
Syllabus ↔ jurisdiction validation endpoint (Sprint 7, G8).

``POST /api/curriculum/validate`` checks an uploaded syllabus's topics and
standards against the learner's jurisdiction-approved packs and returns
``matched`` / ``unmatched`` / ``suggestions``. Off-curriculum items are
flagged for review — never silently accepted.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from curriculum_svc.auth import Principal, require_service_or_user
from curriculum_svc.catalogue import get_catalogue
from curriculum_svc.routes.lookup import LookupResolutionOut, resolve_lookup_scope
from curriculum_svc.validation import validate_topics_and_standards

router = APIRouter()


class ValidateRequest(BaseModel):
    # Jurisdiction locator (US zip/district or country+region).
    country: str | None = Field(default=None, max_length=8)
    region: str | None = Field(default=None, max_length=64)
    postalCode: str | None = Field(default=None, max_length=12)
    districtId: str | None = Field(default=None, max_length=128)
    zipCode: str | None = Field(default=None, max_length=10)
    subject: str = Field(..., min_length=1, max_length=64)
    gradeBand: str = Field(..., min_length=1, max_length=32)
    topics: list[str] = Field(default_factory=list)
    standards: list[str] = Field(default_factory=list)


class MatchedOut(BaseModel):
    kind: str
    input: str
    skillId: str


class UnmatchedOut(BaseModel):
    kind: str
    input: str
    reason: str


class SuggestionOut(BaseModel):
    input: str
    candidates: list[str]


class ValidateResponse(BaseModel):
    jurisdictionDistrictId: str
    # The framework family code the district's served packs carry (the
    # resolved authority's legacy code), or "" when the resolution is
    # explicitly unresolved — never a country alias.
    frameworkCode: str
    # CC-12: exact authority pins or an explicit unresolved result, exactly
    # as on /lookup.
    resolution: LookupResolutionOut | None = None
    matched: list[MatchedOut]
    unmatched: list[UnmatchedOut]
    suggestions: list[SuggestionOut]
    offCurriculumCount: int


@router.post("/validate", response_model=ValidateResponse)
def validate_syllabus(
    request: ValidateRequest,
    _auth: Principal = Depends(require_service_or_user),
) -> ValidateResponse:
    if not request.topics and not request.standards:
        raise HTTPException(
            status_code=400,
            detail="Provide at least one of `topics` or `standards` to validate.",
        )

    # Resolve the jurisdiction through the authority resolver (CC-12) —
    # the same district-scope derivation as /lookup. A bare zipCode /
    # districtId (no country) stays a US call by convention; a bare lossy
    # country code names no district and is an explicit unresolved answer.
    scope = resolve_lookup_scope(
        country=request.country,
        region=request.region,
        zip_code=request.zipCode,
        postal_code=request.postalCode,
        district_id=request.districtId,
        grade_band=request.gradeBand,
        subject=request.subject,
    )
    if scope.district is None:
        raise HTTPException(
            status_code=404,
            detail={
                "message": "the authority resolved but no district curriculum scope is seeded "
                "for it; a syllabus can only be validated against served packs",
                "resolution": scope.resolution.model_dump(),
            },
        )

    cat = get_catalogue()
    approved_skills = cat.list_skills(
        subject=request.subject,
        grade_band=request.gradeBand,
        district_id=scope.district.id,
    )

    result = validate_topics_and_standards(approved_skills, request.topics, request.standards)

    pins = scope.resolution.authority
    return ValidateResponse(
        jurisdictionDistrictId=scope.district.id,
        frameworkCode=(pins.legacyFrameworkCode or pins.frameworkFamilyId or "") if pins else "",
        resolution=scope.resolution,
        matched=[MatchedOut(kind=m.kind, input=m.input, skillId=m.skillId) for m in result.matched],
        unmatched=[
            UnmatchedOut(kind=u.kind, input=u.input, reason=u.reason) for u in result.unmatched
        ],
        suggestions=[
            SuggestionOut(input=s.input, candidates=list(s.candidates)) for s in result.suggestions
        ],
        offCurriculumCount=len(result.unmatched),
    )
