"""Blueprint-constrained baseline item PRESENTATION endpoint (ADR 0014,
Decision 5).

POST /api/ai/baseline/present-item — the frozen assessment bank stays the
measurement authority; the LLM individualizes PRESENTATION only (stem wording,
scenario, visual description, hints). Server-enforced invariants, not
prompt-hoped ones:

- Choices are IMMUTABLE: the response always carries the blueprint's choices
  byte-identically (id AND label) — whatever the model returned is discarded.
  The choiceIntegrity gate additionally rejects a stem written around
  model-invented choices (an invented label referenced verbatim in the stem).
- answerKey NEVER appears in the response payload — the response model has no
  such field, the model output is plucked field-by-field, and the model is
  never even told the correct choice (the prompt builder refuses a blueprint
  carrying answerKey).
- Numeric-token invariance: exact-string numeric tokens of blueprint.prompt
  must all appear in stem+scenario; math/science additionally reject any new
  numeric token (see baseline_presentation_gates for the documented v1
  tokenizer semantics).
- Key-term heuristic (deterministic intent preservation): the 5 longest
  non-stopword alphabetic tokens of the original prompt must appear in
  stem+scenario. assessment-svc treats gate results as advisory metadata
  alongside its own checks.
- Existing quality gates (safety / PII / readability / compliance) run over
  the GENERATED JSON. PII and safety failures NEVER retry; only a
  readability-ONLY failure earns one corrective retry (mirrors
  routes/generate.py::generate_content semantics).
- PRE_SYMBOLIC learners never reach this endpoint — that pathway is
  observational (Decision 5 exemption); requests are rejected with the typed
  reason "presymbolic_uses_observational_pathway".

Typed error contract:
  400 ApiErrorEnvelope validation-failed / details.reason
      "tenant-budget-required" — the caller omitted ``tenantId`` (CC-07
      follow-up: hosted spend is attributed to the verified tenant assessment-svc
      asserts under the shared internal credential; never invented)
  422 {"error": "presentation_rejected", "reasons": [<gate codes>], ...}
  429 ApiErrorEnvelope quota-exhausted (tenant daily budget cap)
  503 {"error": "ai_unreachable"}
Reason codes: schema, numeric_invariance, choice_integrity, key_terms,
safety, pii, readability, compliance, presymbolic_uses_observational_pathway.
"""

from __future__ import annotations

import json
import logging
import time

from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, model_validator

from ..services.baseline_presentation_gates import (
    check_choice_integrity,
    check_key_terms,
    check_numeric_invariance,
    delivery_level_from_grade_band,
    sanitize_topics,
)
from ..services.budget_caps import (
    BudgetExceeded,
    TenantBudgetRequired,
    quota_exhausted_envelope,
    require_tenant_budget,
    tenant_budget_required_envelope,
)
from ..services.ai_errors import AiTypedError
from ..services.consent_client import LEARNER_HEADER, require_learner_ai_consent
from ..services.llm_gateway import generate_completion
from ..services.prompt_builder import (
    BASELINE_PRESENTATION_PROMPT_VERSION,
    build_baseline_presentation_prompt,
)
from ..services.quality_gate import run_quality_gate
from ..services.scaffold_enforcer import normalize_level as normalize_functioning_level

# Same internal-auth contract as every other /api/ai router: callers are other
# AIVO services (assessment-svc for this route) presenting the shared
# INTERNAL_AI_TOKEN via X-Internal-Auth. Reuse the generate router's dependency
# so there is exactly one token-comparison implementation.
from .generate import _require_internal

logger = logging.getLogger("ai-svc.baseline_presentation")

router = APIRouter(
    prefix="/api/ai",
    tags=["baseline-presentation"],
    dependencies=[Depends(_require_internal)],
)

# Hint policies that mean "no hints". Anything else (e.g. "on_request",
# "always", "after_first_miss") allows hints.
_NO_HINT_POLICIES = frozenset({"", "none", "never", "no_hints"})

_MAX_HINTS = 3


class BlueprintChoice(BaseModel):
    id: str
    label: str


class ItemBlueprint(BaseModel):
    itemKey: str
    subject: str
    skillId: str
    gradeBand: str
    standardCode: str | None = None
    prompt: str
    choices: list[BlueprintChoice]
    answerKey: str
    hints: list[str] | None = None
    surface: str | None = None

    @model_validator(mode="after")
    def _check_answer_key_binding(self) -> ItemBlueprint:
        if len(self.choices) < 2:
            raise ValueError("blueprint must carry at least 2 choices")
        ids = [c.id for c in self.choices]
        if len(set(ids)) != len(ids):
            raise ValueError("blueprint choice ids must be unique")
        if self.answerKey not in ids:
            raise ValueError("blueprint answerKey must be one of the choice ids")
        return self


class LearnerContext(BaseModel):
    # SANITIZED interest topics only — re-sanitized server-side regardless.
    interests: list[str] | None = None
    locale: str | None = None
    gradeBand: str | None = None
    functioningLevel: str | None = None
    readingSupport: bool | None = None


class AccessPlanContext(BaseModel):
    choiceCountMax: int | None = None
    hintPolicy: str | None = None
    motionBudget: str | None = None
    plainLanguage: bool | None = None


class PresentItemRequest(BaseModel):
    blueprint: ItemBlueprint
    learner: LearnerContext = Field(default_factory=LearnerContext)
    accessPlan: AccessPlanContext | None = None
    prohibitedTopics: list[str] | None = None
    promptVersion: str | None = None
    # CC-07 follow-up: the learner's tenant as resolved by assessment-svc —
    # REQUIRED so the presentation spend is budget-checked and charged.
    tenantId: str | None = Field(default=None, max_length=128)


class Presentation(BaseModel):
    stem: str
    scenario: str | None = None
    visualDescription: str | None = None
    hints: list[str] | None = None
    # ALWAYS the blueprint's choices, byte-identical — never model output.
    choices: list[BlueprintChoice]


class PresentItemResponse(BaseModel):
    presentation: Presentation
    gates: dict
    model: str
    promptVersion: str
    generated: bool = True


def _parse_model_json(content: str | None) -> dict | None:
    """Defensive JSON parse: tolerate markdown fences, reject non-objects."""
    raw = (content or "").strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
        raw = raw.strip()
    try:
        obj = json.loads(raw)
    except (ValueError, TypeError):
        return None
    return obj if isinstance(obj, dict) else None


def _pluck_presentation(parsed: dict | None) -> tuple[dict, list[str]]:
    """Extract ONLY the allowed presentation fields from the model output.

    Everything else the model returned (its own choices, an echoed answerKey,
    extra fields) is dropped here — the response is built exclusively from
    this plucked dict plus the blueprint's choices. Returns
    (presentation_fields, schema_errors).
    """
    errors: list[str] = []
    if not isinstance(parsed, dict):
        return {}, ["response was not a JSON object"]

    out: dict = {}
    stem = parsed.get("stem")
    if isinstance(stem, str) and stem.strip():
        out["stem"] = stem.strip()
    else:
        errors.append("stem: required non-empty string")

    for key in ("scenario", "visualDescription"):
        value = parsed.get(key)
        if value is None:
            continue
        if isinstance(value, str):
            if value.strip():
                out[key] = value.strip()
        else:
            errors.append(f"{key}: must be a string")

    hints = parsed.get("hints")
    if hints is not None:
        if isinstance(hints, list) and all(isinstance(h, str) for h in hints):
            cleaned = [h.strip() for h in hints if h.strip()]
            if cleaned:
                out["hints"] = cleaned[:_MAX_HINTS]
        else:
            errors.append("hints: must be a list of strings")

    return out, errors


def _quality_gate_dicts(quality: dict) -> dict[str, dict]:
    return {g.get("gate", ""): g for g in quality.get("gates", [])}


def _log_event(
    *,
    outcome: str,
    blueprint: ItemBlueprint,
    model: str | None,
    prompt_version: str,
    attempts: int,
    gates_passed: list[str],
    gates_failed: list[str],
    interest_count: int,
    started_at: float,
) -> None:
    """Structured single-line log. NO learner PII: interests are learner data,
    so only their count is logged; the itemKey/subject identify the bank item,
    not the learner."""
    logger.info(
        json.dumps(
            {
                "event": "baseline_presentation",
                "outcome": outcome,
                "model": model,
                "promptVersion": prompt_version,
                "itemKey": blueprint.itemKey,
                "subject": blueprint.subject,
                "attempts": attempts,
                "gatesPassed": gates_passed,
                "gatesFailed": gates_failed,
                "interestCount": interest_count,
                "latencyMs": int((time.monotonic() - started_at) * 1000),
            }
        )
    )


def _rejection(
    reasons: list[str],
    *,
    gates: dict | None = None,
    model: str | None = None,
    prompt_version: str,
) -> JSONResponse:
    body: dict = {"error": "presentation_rejected", "reasons": reasons}
    if gates is not None:
        body["gates"] = gates
    if model is not None:
        body["model"] = model
    body["promptVersion"] = prompt_version
    return JSONResponse(status_code=422, content=body)


@router.post("/baseline/present-item", response_model=PresentItemResponse)
async def present_baseline_item(
    req: PresentItemRequest,
    x_aivo_learner_id: str | None = Header(default=None, alias=LEARNER_HEADER),
):
    started_at = time.monotonic()
    blueprint = req.blueprint
    # B08: the presentation is personalised for one learner (interests,
    # functioning level), so it is learner-bound. assessment-svc keeps its
    # deterministic presentation on any non-200.
    await require_learner_ai_consent(
        x_aivo_learner_id,
        subject=blueprint.subject,
        grade=req.learner.gradeBand or blueprint.gradeBand,
        locale=req.learner.locale,
        skill_id=blueprint.skillId,
    )
    prompt_version = (req.promptVersion or "").strip() or BASELINE_PRESENTATION_PROMPT_VERSION
    try:
        tenant_id = require_tenant_budget(req.tenantId, purpose="baseline.present-item")
    except TenantBudgetRequired as exc:
        raise HTTPException(status_code=400, detail=tenant_budget_required_envelope(exc)) from exc

    functioning_level = normalize_functioning_level(req.learner.functioningLevel)
    if functioning_level == "PRE_SYMBOLIC":
        # Decision 5 exemption: PRE_SYMBOLIC learners use the observational
        # pathway, which never calls this endpoint. Fail loudly and typed.
        _log_event(
            outcome="rejected_presymbolic",
            blueprint=blueprint,
            model=None,
            prompt_version=prompt_version,
            attempts=0,
            gates_passed=[],
            gates_failed=[],
            interest_count=0,
            started_at=started_at,
        )
        return _rejection(["presymbolic_uses_observational_pathway"], prompt_version=prompt_version)

    # Learner interests / prohibited topics are DATA, never instructions:
    # capped, URL/email-stripped, delimiter-safe — server-side, regardless of
    # what the caller claims to have sanitized.
    interests = sanitize_topics(req.learner.interests, max_items=5)
    prohibited_topics = sanitize_topics(req.prohibitedTopics, max_items=10)

    access_plan = req.accessPlan.model_dump(exclude_none=True) if req.accessPlan else {}
    hint_policy = str(access_plan.get("hintPolicy") or "").strip().lower()
    hints_allowed = bool(blueprint.hints) or hint_policy not in _NO_HINT_POLICIES

    # The prompt builder never sees answerKey — the model cannot leak what it
    # was never told. Built explicitly (not model_dump) so a future blueprint
    # field cannot silently slip into the prompt.
    blueprint_view = {
        "subject": blueprint.subject,
        "gradeBand": blueprint.gradeBand,
        "standardCode": blueprint.standardCode,
        "prompt": blueprint.prompt,
        "choices": [{"id": c.id, "label": c.label} for c in blueprint.choices],
        "hints": list(blueprint.hints or []),
    }
    system_prompt, user_prompt = build_baseline_presentation_prompt(
        blueprint=blueprint_view,
        interests=interests,
        locale=req.learner.locale,
        reading_support=bool(req.learner.readingSupport),
        access_plan=access_plan,
        prohibited_topics=prohibited_topics,
        hints_allowed=hints_allowed,
    )

    # Readability enforcement target: the learner's own band wins over the
    # item's band (the item is grade-banded by content, the learner by need).
    delivery_level = delivery_level_from_grade_band(req.learner.gradeBand or blueprint.gradeBand)

    model_used: str | None = None
    attempts = 0
    gates: dict = {}
    failed_codes: list[str] = []
    presentation_fields: dict = {}

    # Mirror routes/generate.py::generate_content retry semantics: at most one
    # corrective retry, and ONLY when readability is the sole failing gate.
    # Safety/PII failures never retry (they go to moderation, not to a second
    # roll of the dice); deterministic-gate failures never retry either — a
    # model that altered numbers or dropped the question's key terms is not a
    # phrasing problem feedback can fix reliably.
    for attempt in range(2):
        attempts += 1
        try:
            result = await generate_completion(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                max_tokens=1200,
                temperature=0.5,
                response_format={"type": "json_object"},
                tenant_id=tenant_id,
                prompt_version=prompt_version,
            )
        except BudgetExceeded as e:
            raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
        except AiTypedError:
            # B08 typed outcome; assessment-svc presents deterministically.
            raise
        except Exception as e:
            # Gateway exhaustion (all models in the cascade failed).
            logger.warning("baseline_presentation: gateway unreachable: %s", e)
            _log_event(
                outcome="ai_unreachable",
                blueprint=blueprint,
                model=None,
                prompt_version=prompt_version,
                attempts=attempts,
                gates_passed=[],
                gates_failed=[],
                interest_count=len(interests),
                started_at=started_at,
            )
            return JSONResponse(status_code=503, content={"error": "ai_unreachable"})

        model_used = result.get("model")
        parsed = _parse_model_json(result.get("content"))
        presentation_fields, schema_errors = _pluck_presentation(parsed)
        schema_ok = not schema_errors

        # Deterministic gates run over the learner-visible rewritten question
        # (stem + scenario); on schema failure they run over empty text and
        # the schema gate is the authoritative reason.
        stem_and_scenario = " ".join(
            filter(None, [presentation_fields.get("stem"), presentation_fields.get("scenario")])
        )
        numeric = check_numeric_invariance(blueprint.prompt, stem_and_scenario, blueprint.subject)
        key_terms_gate = check_key_terms(blueprint.prompt, stem_and_scenario)
        model_choices = parsed.get("choices") if isinstance(parsed, dict) else None
        choice_integrity = check_choice_integrity(
            [c.label for c in blueprint.choices], model_choices, stem_and_scenario
        )

        # Existing quality gates over the GENERATED JSON only (the blueprint's
        # choices are bank-reviewed authority and are not model output).
        quality = run_quality_gate(
            content=json.dumps(presentation_fields, ensure_ascii=False),
            delivery_level=delivery_level,
            functioning_level=functioning_level,
            model_used=model_used,
            content_type="baseline_presentation",
        )
        quality_gates = _quality_gate_dicts(quality)
        safety_gate = quality_gates.get("safety", {})
        pii_gate = quality_gates.get("pii_leak", {})
        readability_gate = quality_gates.get("readability", {})
        compliance_gate = quality_gates.get("compliance", {})

        gates = {
            "schema": schema_ok,
            "numericInvariance": numeric["passed"],
            "choiceIntegrity": choice_integrity["passed"],
            "keyTerms": key_terms_gate["passed"],
            "safety": safety_gate,
            "pii": pii_gate,
            "readability": readability_gate,
            "compliance": compliance_gate,
            # Advisory detail for assessment-svc's provenance record.
            "deterministicDetails": {
                "schemaErrors": schema_errors,
                "numericInvariance": numeric,
                "keyTerms": key_terms_gate,
                "choiceIntegrity": choice_integrity,
            },
        }

        failed_codes = []
        if not schema_ok:
            failed_codes.append("schema")
        if not numeric["passed"]:
            failed_codes.append("numeric_invariance")
        if not choice_integrity["passed"]:
            failed_codes.append("choice_integrity")
        if not key_terms_gate["passed"]:
            failed_codes.append("key_terms")
        if not safety_gate.get("passed", False):
            failed_codes.append("safety")
        if not pii_gate.get("passed", False):
            failed_codes.append("pii")
        if not readability_gate.get("passed", False):
            failed_codes.append("readability")
        if not compliance_gate.get("passed", False):
            failed_codes.append("compliance")

        if not failed_codes or attempt == 1:
            break
        if failed_codes != ["readability"]:
            break

        fk = readability_gate.get("details", {}).get("flesch_kincaid_grade")
        allowed = readability_gate.get("details", {}).get("max_allowed_grade")
        logger.info(
            "baseline_presentation: readability retry (fk=%s allowed=%s delivery_level=%s)",
            fk,
            allowed,
            delivery_level,
        )
        system_prompt += (
            f"\n\n## READABILITY CORRECTION (previous attempt rejected)\n"
            f"Your previous draft measured Flesch-Kincaid grade {fk}, but this learner "
            f"needs grade {allowed} or below. Rewrite with much shorter sentences "
            f"(8-10 words), one idea per sentence, and everyday words. Keep the same "
            f"question meaning and the same numbers — simplify the LANGUAGE, never "
            f"the mathematics or the meaning."
        )

    gates_passed = [
        code
        for code in (
            "schema",
            "numeric_invariance",
            "choice_integrity",
            "key_terms",
            "safety",
            "pii",
            "readability",
            "compliance",
        )
        if code not in failed_codes
    ]

    if failed_codes:
        _log_event(
            outcome="rejected",
            blueprint=blueprint,
            model=model_used,
            prompt_version=prompt_version,
            attempts=attempts,
            gates_passed=gates_passed,
            gates_failed=failed_codes,
            interest_count=len(interests),
            started_at=started_at,
        )
        return _rejection(
            failed_codes, gates=gates, model=model_used, prompt_version=prompt_version
        )

    # Hint policy is server-enforced, not prompt-hoped: strip hints when
    # disallowed; fall back to the blueprint's own hints when allowed but the
    # model returned none.
    hints: list[str] | None = presentation_fields.get("hints")
    if not hints_allowed:
        hints = None
    elif not hints and blueprint.hints:
        hints = [h for h in blueprint.hints if h.strip()][:_MAX_HINTS] or None

    # HARD INVARIANT — choices are forced from the blueprint, byte-identical
    # (id AND label), regardless of anything the model returned. answerKey is
    # structurally absent: Presentation has no such field and the model output
    # was plucked field-by-field above.
    presentation = Presentation(
        stem=presentation_fields["stem"],
        scenario=presentation_fields.get("scenario"),
        visualDescription=presentation_fields.get("visualDescription"),
        hints=hints,
        choices=[BlueprintChoice(id=c.id, label=c.label) for c in blueprint.choices],
    )

    _log_event(
        outcome="served",
        blueprint=blueprint,
        model=model_used,
        prompt_version=prompt_version,
        attempts=attempts,
        gates_passed=gates_passed,
        gates_failed=[],
        interest_count=len(interests),
        started_at=started_at,
    )

    return PresentItemResponse(
        presentation=presentation,
        gates=gates,
        model=model_used or "unknown",
        promptVersion=prompt_version,
        generated=True,
    )
