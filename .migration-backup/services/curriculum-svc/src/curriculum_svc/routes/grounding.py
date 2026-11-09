"""``POST /internal/grounding/references`` (B21): verbatim curriculum
reference passages for the model-serving gateway's grounding guardrail.

Service-token only and mounted outside ``/api/curriculum`` so no public
proxy prefix can reach it. See :mod:`curriculum_svc.grounding_references`.
"""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from curriculum_svc import grounding_references as gr
from curriculum_svc.auth import Principal, require_service
from curriculum_svc.catalogue import get_catalogue
from curriculum_svc.error_envelopes import api_error

router = APIRouter()

_Code = Annotated[str, Field(min_length=1, max_length=96)]


class GroundingReferencesRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    subject: str = Field(min_length=1, max_length=64)
    grade_band: str = Field(alias="gradeBand", min_length=1, max_length=16)
    language: str = Field(min_length=1, max_length=35)
    jurisdiction: str = Field(min_length=1, max_length=64)
    curriculum: str | None = Field(default=None, max_length=64)
    standard_codes: list[_Code] | None = Field(default=None, alias="standardCodes", max_length=32)
    skill_id: str | None = Field(default=None, alias="skillId", min_length=1, max_length=128)
    query: str = Field(max_length=gr.MAX_QUERY_CHARS)
    max_references: int = Field(
        default=gr.MAX_REFERENCES, alias="maxReferences", ge=1, le=gr.MAX_REFERENCES
    )
    max_bytes: int = Field(
        default=gr.MAX_REFERENCE_BYTES, alias="maxBytes", ge=1, le=gr.MAX_REFERENCE_BYTES
    )
    # B24 eval lane — qualification runs only. Serving callers (B08's ai-svc
    # client) never send it; the route refuses it unless the deployment
    # opted in via GROUNDING_EVAL_LANE_ENABLED (plus AIVO_EVAL_ENVIRONMENT
    # in production).
    eval_lane: bool = Field(default=False, alias="evalLane")


class ReferenceOut(BaseModel):
    passage: str
    passageDigest: str
    standardCode: str | None
    authority: str


class ScopeOut(BaseModel):
    subject: str
    gradeBand: str
    language: str
    jurisdiction: str
    curriculum: str | None


class GroundingReferencesResponse(BaseModel):
    references: list[ReferenceOut]
    scope: ScopeOut
    coverage: Literal["supported", "evaluated-limited", "unsupported"]
    assetDigest: str


def _skill_codes(skill_id: str | None) -> list[str]:
    """The official standard a catalogue skill cites (``Skill.source``)."""
    if not skill_id:
        return []
    skill = get_catalogue().get_skill(skill_id)
    if skill is None or not skill.source:
        return []
    return [skill.source]


@router.post(
    "/internal/grounding/references",
    response_model=GroundingReferencesResponse,
    include_in_schema=False,
)
def grounding_references(
    body: GroundingReferencesRequest,
    _auth: Principal = Depends(require_service),
) -> dict:
    if body.eval_lane:
        refusal = gr.eval_lane_refusal()
        if refusal is not None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=api_error(
                    "forbidden",
                    "the grounding eval lane is not open on this deployment",
                    details={"reason": refusal},
                ),
            )
    try:
        index, matrix = gr.load_provider()
    except gr.GroundingSourceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=api_error(
                "dependency-unavailable",
                "grounding reference sources are unavailable",
                details={"reason": str(exc)},
            ),
        ) from exc
    scope = gr.Scope.of(body.subject, body.grade_band, body.language, body.jurisdiction, body.curriculum)
    selection = gr.select_references(
        index,
        matrix,
        gr.coverage_pool(),
        scope,
        query=body.query,
        standard_codes=[*(body.standard_codes or []), *_skill_codes(body.skill_id)],
        max_references=body.max_references,
        max_bytes=body.max_bytes,
        eval_lane=body.eval_lane,
    )
    return selection.to_response()
