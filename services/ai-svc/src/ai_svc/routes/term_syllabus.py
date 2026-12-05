"""
Whole-term / trimester syllabus parsing route (Sprint 6).

``POST /api/ai/curriculum/parse-term`` takes the extracted text of a
full-term syllabus (per subject) and returns an ordered scope-&-sequence
the brain-svc pacing engine consumes. Unlike the weekly parser this does
not truncate: large documents are chunked on unit boundaries. The model path
is AIVO's own ``aivo-educore`` only (BX06); ``parse_mode`` says whether the
model or the heuristic parser answered.

``POST /api/ai/curriculum/map-objectives`` (BX06 contract D) proposes, per
teacher objective, up to three graph skills chosen ONLY from that
objective's candidate list, on ``aivo-educore`` only. When no self-hosted
deployment serves it answers a typed, retryable 503
(``{"status": "self_hosted_unavailable", "error": <envelope>}``).
"""

from __future__ import annotations

import hmac
import logging
from typing import Literal

from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator, model_validator

from ..internal_secret import internal_sender_secret
from ..routing.errors import SelfHostedUnavailable
from ..services import objective_skill_mapper as mapper
from ..services.budget_caps import BudgetExceeded, quota_exhausted_envelope
from ..services.teacher_material import MAX_TEACHER_MATERIAL_EXCERPTS, MAX_TEACHER_MATERIAL_TEXT
from ..services.term_syllabus_parser import parse_term_syllabus

logger = logging.getLogger("ai-svc.term_syllabus")

# The public dev default in local development only; production and staging
# refuse to boot without INTERNAL_AI_TOKEN (X9).
_INTERNAL_TOKEN = internal_sender_secret("INTERNAL_AI_TOKEN") or None
if _INTERNAL_TOKEN is None:
    raise RuntimeError("INTERNAL_AI_TOKEN must be set in production (shared with tutor-svc).")

router = APIRouter(prefix="/api/ai/curriculum", tags=["curriculum"])


class ParseTermRequest(BaseModel):
    text: str = Field(..., min_length=1)
    subject: str | None = Field(default=None, max_length=64)
    term_count: int = Field(default=1, ge=1, le=4)
    use_llm: bool = True
    # CC-07 follow-up: the tenant the calling service verified for the
    # uploader. The LLM path is only taken with a tenant to charge; without
    # one the deterministic parser answers and the response says so.
    tenant_id: str | None = Field(default=None, max_length=128)


class SourceSpan(BaseModel):
    """Code-point offsets into the request ``text`` (line endings normalised)."""

    char_start: int
    char_end: int


class TermMaterialExcerpt(BaseModel):
    """Verbatim source excerpt. Family-svc resolves the span to its document and page."""

    kind: Literal["passage", "worked_example", "practice_item"]
    text: str = Field(min_length=1, max_length=MAX_TEACHER_MATERIAL_TEXT)
    anchor: SourceSpan


class OmittedRegion(BaseModel):
    label: str
    reason: str


class ParseCoverage(BaseModel):
    """What the parse did not carry into the units. ``omitted`` empty = every
    list fit its bound and every chunk / source unit is represented."""

    chars_total: int | None = None
    chunks_total: int | None = None
    chunks_model: int | None = None
    chunks_heuristic: int | None = None
    omitted: list[OmittedRegion] = []


class TermUnit(BaseModel):
    title: str
    duration_weeks: int = 1
    topics: list[str] = []
    learning_objectives: list[str] = []
    # Each learning_objectives entry's own codes, index-aligned (heuristic
    # parser only; empty on the model path). family-svc's
    # distributeUnitStandards reads it, so the response model must keep it.
    objective_standards: list[list[str]] = []
    standards_addressed: list[str] = []
    key_vocabulary: list[str] = []
    material_excerpts: list[TermMaterialExcerpt] = Field(
        default_factory=list, max_length=MAX_TEACHER_MATERIAL_EXCERPTS
    )
    # Source fidelity (SG02/SG03). Index-aligned with learning_objectives;
    # null = the objective could not be placed in the text (never guessed).
    objective_anchors: list[SourceSpan | None] = []
    # The teacher's method / material lines for the unit, verbatim.
    teacher_constraints: list[str] = []
    source_span: SourceSpan | None = None
    # The unit's heading line as written; null when it has no heading.
    heading: str | None = None
    # Dates the document states for the unit (ISO), and the words it used.
    start_date: str | None = None
    end_date: str | None = None
    dates_text: str | None = None


class TermBlock(BaseModel):
    term_number: int
    title: str | None = None
    # The document's own term heading; null when the term is inferred.
    label: str | None = None
    explicit: bool = False
    start_date: str | None = None
    end_date: str | None = None
    dates_text: str | None = None
    units: list[TermUnit] = []


class ParseTermResponse(BaseModel):
    subject: str | None = None
    source: str = "uploaded_term_syllabus"
    total_terms: int = 0
    unit_count: int = 0
    terms: list[TermBlock] = []
    # Which parser produced the units ("llm" | "heuristic") and, when the
    # model path was requested but not taken, why ("tenant-budget-required",
    # "self_hosted_unavailable", "tenant_budget_exceeded",
    # "model_output_unusable").
    parser: str = "heuristic"
    llm_skipped_reason: str | None = None
    # BX06 contract E: the same fact under the contract's name —
    # "model" (aivo-educore served) or "heuristic" — plus the AIVO model id
    # that served in model mode.
    parse_mode: Literal["model", "heuristic"] = "heuristic"
    parse_model: str | None = None
    # "explicit" = the terms are the ones the document states (never
    # re-balanced); "inferred" = it states none and the units were split
    # evenly across term_count; "single" = one term.
    term_boundaries: Literal["explicit", "inferred", "single"] = "single"
    document_constraints: list[str] = []
    coverage: ParseCoverage = ParseCoverage()
    parser_version: str | None = None


@router.post("/parse-term", response_model=ParseTermResponse)
async def parse_term(
    request: ParseTermRequest,
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
) -> ParseTermResponse:
    if (
        x_internal_auth is None
        or _INTERNAL_TOKEN is None
        or not hmac.compare_digest(x_internal_auth.encode(), _INTERNAL_TOKEN.encode())
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")

    scope = await parse_term_syllabus(
        request.text,
        subject=request.subject,
        term_count=request.term_count,
        use_llm=request.use_llm,
        tenant_id=request.tenant_id,
    )
    terms = scope.get("terms", [])
    unit_count = sum(len(t.get("units", [])) for t in terms)
    if unit_count == 0:
        raise HTTPException(status_code=422, detail="No week/unit content found in the document")
    return ParseTermResponse(
        subject=scope.get("subject"),
        source=scope.get("source", "uploaded_term_syllabus"),
        total_terms=scope.get("total_terms", len(terms)),
        unit_count=unit_count,
        terms=terms,
        parser=str(scope.get("parser") or "heuristic"),
        llm_skipped_reason=scope.get("llm_skipped_reason"),
        parse_mode="model" if scope.get("parse_mode") == "model" else "heuristic",
        parse_model=scope.get("parse_model"),
        term_boundaries=scope.get("term_boundaries") or "single",
        document_constraints=scope.get("document_constraints") or [],
        coverage=ParseCoverage(**(scope.get("coverage") or {})),
        parser_version=scope.get("parser_version"),
    )


# ── BX06 contract D: objective → graph skill mapping proposals ───────────


def _grade_str(v: object) -> str | None:
    if v is None:
        return None
    s = str(v).strip()
    return s[:16] or None


class MapObjectiveIn(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    text: str = Field(..., min_length=1, max_length=2000)
    standard_codes: list[str] = Field(default_factory=list, max_length=24)
    subject: str | None = Field(default=None, max_length=64)
    grade: str | int | None = None

    @field_validator("standard_codes")
    @classmethod
    def _codes(cls, v: list[str]) -> list[str]:
        return [c.strip()[:64] for c in v if isinstance(c, str) and c.strip()]


class MapCandidateIn(BaseModel):
    skill_id: str = Field(..., min_length=1, max_length=200)
    title: str = Field(default="", max_length=300)
    standard_code: str | None = Field(default=None, max_length=64)
    grade: str | int | None = None


class MapObjectivesRequest(BaseModel):
    # The tenant the calling service verified; the model call is charged to it.
    tenant_id: str = Field(..., min_length=1, max_length=128)
    objectives: list[MapObjectiveIn] = Field(..., max_length=mapper.MAX_OBJECTIVES)
    candidates: dict[str, list[MapCandidateIn]] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _bounds(self) -> MapObjectivesRequest:
        ids = [o.id for o in self.objectives]
        if len(ids) != len(set(ids)):
            raise ValueError("objective ids must be unique")
        for oid, cands in self.candidates.items():
            if len(cands) > mapper.MAX_CANDIDATES_PER_OBJECTIVE:
                raise ValueError(
                    f"objective {oid!r} has more than "
                    f"{mapper.MAX_CANDIDATES_PER_OBJECTIVE} candidates"
                )
        return self


class SkillProposal(BaseModel):
    skill_id: str
    confidence: float = Field(..., ge=0.0, le=1.0)


class ObjectiveMapping(BaseModel):
    objective_id: str
    proposals: list[SkillProposal] = Field(
        default_factory=list, max_length=mapper.MAX_PROPOSALS_PER_OBJECTIVE
    )


class MapObjectivesResponse(BaseModel):
    status: Literal["ok"] = "ok"
    mappings: list[ObjectiveMapping] = []
    # Additive to contract D: the AIVO model that served, and the objectives
    # whose model answer was unusable (empty proposals; keep them unmapped).
    model: str | None = None
    unparsed_objective_ids: list[str] = []


@router.post("/map-objectives", response_model=MapObjectivesResponse)
async def map_objectives(
    request: MapObjectivesRequest,
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
):
    if (
        x_internal_auth is None
        or _INTERNAL_TOKEN is None
        or not hmac.compare_digest(x_internal_auth.encode(), _INTERNAL_TOKEN.encode())
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")

    objectives = [
        mapper.ObjectiveInput(
            id=o.id,
            text=o.text,
            standard_codes=tuple(o.standard_codes),
            subject=o.subject,
            grade=_grade_str(o.grade),
        )
        for o in request.objectives
    ]
    candidates = {
        oid: [
            mapper.CandidateSkill(
                skill_id=c.skill_id.strip(),
                title=c.title,
                standard_code=c.standard_code,
                grade=_grade_str(c.grade),
            )
            for c in cands
            if c.skill_id.strip()
        ]
        for oid, cands in request.candidates.items()
    }
    try:
        result = await mapper.map_objectives(
            tenant_id=request.tenant_id.strip(),
            objectives=objectives,
            candidates=candidates,
        )
    except SelfHostedUnavailable as e:
        logger.warning("map-objectives: no self-hosted deployment served")
        return JSONResponse(
            status_code=503,
            content={"status": "self_hosted_unavailable", "error": e.envelope()},
        )
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
    return MapObjectivesResponse(
        mappings=[ObjectiveMapping(**m) for m in result.mappings],
        model=result.model,
        unparsed_objective_ids=result.unparsed_objective_ids,
    )
