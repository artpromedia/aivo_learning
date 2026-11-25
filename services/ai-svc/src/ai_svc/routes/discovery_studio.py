"""Internal discovery generator. Assessment-svc selects the objective and alone grades work."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from ..services.budget_caps import BudgetExceeded, TenantBudgetRequired, require_tenant_budget
from ..services.discovery_studio_schema import (
    CHAIN,
    MODEL_POLICY,
    PROMPT_VERSION,
    THEMES,
    decode,
    grammar,
    prompts,
    validates,
)
from ..services.llm_gateway import generate_completion_self_hosted
from ..services.quality_gate import run_quality_gate
from .generate import _require_internal

router = APIRouter(prefix="/api/ai/discovery", tags=["discovery-studio"], dependencies=[Depends(_require_internal)])


class StudioRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    promptVersion: Literal["discovery-studio/1.0.0"]
    tenantId: str = Field(min_length=1, max_length=180)
    task: Literal["frame","probe"]
    section: Literal["math","ela.reading","ela.writing","sel"]
    objective: str = Field(min_length=1, max_length=260)
    seedPrompt: str = Field(min_length=1, max_length=2000)
    gradeBand: str = Field(min_length=1, max_length=24)
    theme: str | None = Field(default=None, max_length=40)
    avoidTopics: list[str] = Field(max_length=16)
    locale: str = Field(min_length=2, max_length=35)
    availableKinds: list[str] = Field(min_length=1, max_length=9)
    preferredInput: Literal["typed","text","aac","speech","spoken","point","touch","draw","ink","keyboard"] | None = None
    supports: list[Literal["readDirections","readPassage","largeText","quietLayout","breaks","untimed","aac"]] = Field(max_length=7)


def visible_copy(candidate: dict) -> str:
    strings: list[str] = []
    def visit(value: object) -> None:
        if isinstance(value,dict):
            for key, child in value.items():
                if key in ("prompt","passage","label","unit","alternativePrompt") and isinstance(child,str):
                    strings.append(child)
                elif key != "expected":
                    visit(child)
        elif isinstance(value,list):
            for child in value:
                visit(child)
    visit(candidate)
    return "\n".join(strings)


@router.post("/studio-item")
async def studio_item(req: StudioRequest) -> dict:
    try:
        tenant = require_tenant_budget(req.tenantId, purpose="discovery.studio-item")
        schema = grammar(req.task,req.section,req.availableKinds,req.objective)
    except (TenantBudgetRequired, ValueError) as exc:
        raise HTTPException(422,"invalid_generation_context") from exc
    if (req.theme and req.theme not in THEMES) or not set(req.avoidTopics) <= THEMES:
        raise HTTPException(422,"unapproved_theme")
    # Names, child IDs, raw intake, diagnoses, original learner answers and the bank key are not model inputs.
    context = req.model_dump(exclude={"tenantId","promptVersion"})
    system, user = prompts(req.task,context,schema)
    try:
        result = await generate_completion_self_hosted(
            system_prompt=system, user_prompt=user, model_chain=list(CHAIN), response_format=schema,
            tenant_id=tenant, prompt_version=PROMPT_VERSION, max_tokens=1800, temperature=0.3,
        )
    except BudgetExceeded as exc:
        raise HTTPException(429,"budget_exhausted") from exc
    except Exception as exc:
        raise HTTPException(503,"owned_model_unavailable") from exc
    if (result.get("model") not in CHAIN or result.get("self_hosted") is not True or
        not result.get("receipt_id") or result.get("finish_reason") in ("length","max_tokens") or
        result.get("terminal_refusal") or result.get("terminalRefusal")):
        raise HTTPException(503,"model_receipt_unavailable")
    try:
        candidate = decode(result.get("content"))
        if not validates(candidate,schema):
            raise ValueError("invalid_schema")
        if req.task == "frame":
            if set(candidate) != {"frame"} or candidate["frame"] not in ("plain","compare","pace"):
                raise ValueError("invalid_frame")
        else:
            if candidate.pop("objective", None) != req.objective:
                raise ValueError("objective_mismatch")
            if set(candidate) - {"prompt","passage","interaction","expected"} or not {"prompt","interaction","expected"} <= set(candidate):
                raise ValueError("invalid_probe")
            if not isinstance(candidate["interaction"],dict) or candidate["interaction"].get("kind") not in req.availableKinds:
                raise ValueError("invalid_interaction")
            visible = visible_copy(candidate)
            if not visible or any(t in visible.lower() for t in req.avoidTopics):
                raise ValueError("excluded_topic")
            quality = run_quality_gate(content=visible, delivery_level=req.gradeBand, functioning_level="STANDARD",
                                       accommodations=[str(s) for s in req.supports], model_used=result["model"],content_type="discovery_studio")
            if not quality.get("passed"):
                raise ValueError("quality_rejected")
    except (ValueError, RecursionError, TypeError) as exc:
        raise HTTPException(422,"model_output_rejected") from exc
    return {"candidate":candidate,"promptVersion":PROMPT_VERSION,"modelPolicy":MODEL_POLICY,
            "model":result["model"],"modelVersion":result.get("model_version"),
            "objective":req.objective,"section":req.section,"deploymentId":result.get("deployment_id"),"receiptId":result["receipt_id"]}
