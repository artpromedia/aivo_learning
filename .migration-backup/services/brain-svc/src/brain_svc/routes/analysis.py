"""AI analysis of a learner's governed Brain (parent-facing summary,
regression insight) — generation through the governed plane only (CC-07).

Every route here builds a ``GenerationScope`` BEFORE any outbound call:

  * access + tenant: ``resolve_learner_generation_grant`` (the existing
    relationship/tenant guard, plus the learner's tenant for authorization
    and budget);
  * readiness: the latest canonical Brain row must exist and be in a
    teaching status (approved/amended) — an unapproved Brain is not governed
    learner state;
  * consent: granted, unrevoked guardian consent in the shared consent store;
  * minimized context: the prompt carries a PII-scrubbed projection of the
    Brain, bounded by the governed size caps.

These routes never write Brain state. A provider/plane failure surfaces as a
structured error envelope (429 budget, 502/503 unavailable, 403 refused) and
leaves no row behind. Every served answer returns the central routing
receipt (``receipt``) alongside the analysis.
"""

import json
import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import get_db
from brain_svc.services.access_control import (
    minimize_context,
    readiness_from_brain_row,
    resolve_consent_evidence,
    resolve_learner_generation_grant,
    safe_json_parse,
)
from brain_svc.services.ai_svc_client import (
    GenerationBudgetRefused,
    GenerationRefused,
    GenerationScope,
    GenerationUnavailable,
    http_exception_for,
    record_refusal,
)
from brain_svc.services.llm_gateway import generate_completion

logger = logging.getLogger("brain-svc.analysis")

router = APIRouter()

BRAIN_ANALYST_SYSTEM = """You are AIVO's Brain Analyst — an AI specialist in neurodiversity-affirming educational assessment.

You analyze a learner's Brain Clone data (mastery levels, accommodations, sensory profile, IEP goals, episodic memory) and provide:
1. A plain-language summary of the learner's current state for parents/caregivers
2. Strengths identified from the data
3. Areas needing support (framed positively, never deficit-focused)
4. Actionable recommendations for the care team
5. Accommodation effectiveness insights

Rules:
- Use person-first or identity-first language as appropriate
- Never use deficit framing — focus on what the learner CAN do
- Recommendations must be evidence-based and specific
- Flag any data gaps that would improve analysis
- Keep summaries under 300 words
- Output valid JSON"""

REGRESSION_ANALYST_SYSTEM = """You are AIVO's Regression Analyst — an AI specialist in understanding learning pattern changes.

When a learner's mastery drops, you analyze potential causes by examining:
- Recent episodic memory events
- Parent-reported events
- Accommodation changes
- Session patterns

Provide a nuanced, non-alarmist analysis. Mastery fluctuations are normal. Only flag genuine concerns.
Output valid JSON with: hypothesis, confidence (0-1), contributing_factors[], recommended_actions[], reassurance_note."""

_BRAIN_JSON_FIELDS = (
    "mastery_levels",
    "disability_signals",
    "active_accommodations",
    "active_tutors",
    "episodic_memory",
    "sensory_profile",
    "iep_profile",
    "functioning_level_profile",
    "visual_identity",
)
_LIST_FIELDS = ("active_accommodations", "active_tutors", "episodic_memory")


def _redact_for_llm(context: dict) -> dict:
    """Minimized context: identity keys scrubbed recursively, and the
    learner block reduced to a neutral label."""
    redacted = minimize_context(dict(context))
    learner = redacted.get("learner")
    redacted["learner"] = {**(learner if isinstance(learner, dict) else {}), "label": "Learner"}
    return redacted


def _extract_json(content: str, fallback_key: str) -> dict:
    try:
        if "```json" in content:
            content = content.split("```json", 1)[1].split("```", 1)[0]
        elif "```" in content:
            content = content.split("```", 1)[1].split("```", 1)[0]
        parsed = json.loads(content.strip())
        return parsed if isinstance(parsed, dict) else {fallback_key: parsed}
    except (json.JSONDecodeError, IndexError):
        return {fallback_key: content}


def _build_scope(db: Session, auth: AuthClaims, learner_id: str, purpose: str, brain_row):
    """Grant → readiness (from the loaded Brain row) → consent → validate.
    Raises the structured HTTPException for the first gate that refuses."""
    grant = resolve_learner_generation_grant(db, auth, learner_id)
    readiness = readiness_from_brain_row(learner_id, brain_row)
    consent = resolve_consent_evidence(db, learner_id)
    scope = GenerationScope(purpose=purpose, learner=grant, consent=consent, readiness=readiness)
    try:
        scope.validate()
    except GenerationRefused as exc:
        raise http_exception_for(record_refusal(exc, scope), request_id=scope.request_id) from exc
    return scope


def _served_payload(learner_id: str, analysis: dict, result: dict) -> dict:
    return {
        "learnerId": learner_id,
        "analysis": analysis,
        # The AIVO family or the opaque "hosted" label — never a vendor id.
        "model": result["model"],
        "route": result["route"],
        "tokens": result["total_tokens"],
        "requestId": result["request_id"],
        "receipt": {
            "receiptId": result["receipt_id"],
            "receiptHash": result["receipt_hash"],
            "promptVersion": result["prompt_version"],
            "modelVersionHash": result["attribution"].get("model_version_hash"),
            "fallbackClass": result["attribution"].get("fallback_class"),
        },
    }


async def _generate(scope: GenerationScope, system_prompt: str, user_prompt: str) -> dict:
    try:
        return await generate_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=1500,
            scope=scope,
        )
    except (GenerationRefused, GenerationBudgetRefused, GenerationUnavailable) as exc:
        raise http_exception_for(exc, request_id=scope.request_id) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(
            "AI analysis failed (purpose=%s requestId=%s): %s",
            scope.purpose,
            scope.request_id,
            type(exc).__name__,
        )
        raise http_exception_for(exc, request_id=scope.request_id) from exc


@router.post("/{learner_id}/ai-summary")
async def generate_brain_summary(
    learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)
):
    brain = (
        db.execute(
            text(
                "SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    if not brain:
        # Access is still verified first so a stranger cannot probe existence.
        resolve_learner_generation_grant(db, auth, learner_id)
        raise HTTPException(status_code=404, detail="Brain state not found")

    scope = _build_scope(db, auth, learner_id, "brain_analysis_summary", brain)

    brain_data = dict(brain)
    for field in _BRAIN_JSON_FIELDS:
        brain_data[field] = safe_json_parse(
            brain_data.get(field), [] if field in _LIST_FIELDS else {}
        )

    learner = (
        db.execute(
            text("SELECT grade_level, communication_mode, diagnoses FROM learners WHERE id = :lid"),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )

    # Alias the real iep_goals columns (domain / goal_text / current_progress)
    # to the keys the prompt builder downstream already expects (goal_area /
    # description / progress_percent). The legacy column names never existed in
    # the schema of record (packages/db/src/schema/learners.ts), so the prior
    # query 500'd the moment a learner had an active IEP goal.
    iep_goals = (
        db.execute(
            text(
                "SELECT domain        AS goal_area, "
                "       goal_text     AS description, "
                "       status, "
                "       current_progress AS progress_percent "
                "FROM iep_goals WHERE learner_id = :lid AND status = 'active'"
            ),
            {"lid": learner_id},
        )
        .mappings()
        .all()
    )

    context = _redact_for_llm(
        {
            "learner": dict(learner) if learner else {},
            "mastery_levels": brain_data.get("mastery_levels", {}),
            "accommodations": brain_data.get("active_accommodations", []),
            "tutors": brain_data.get("active_tutors", []),
            "functioning_level": brain_data.get("functioning_level_profile", {}),
            "sensory_profile": brain_data.get("sensory_profile", {}),
            "iep_goals": [dict(g) for g in iep_goals],
            "recent_episodes": (brain_data.get("episodic_memory", []) or [])[-10:],
        }
    )

    user_prompt = f"""Analyze this learner's Brain Clone and provide a parent-friendly summary.

Brain Clone Data:
{json.dumps(context, indent=2, default=str)}

Respond with JSON:
{{
  "summary": "plain language overview",
  "strengths": ["strength1", "strength2"],
  "support_areas": ["area1", "area2"],
  "recommendations": ["rec1", "rec2"],
  "accommodation_insights": "how current accommodations are working",
  "data_gaps": ["any missing data that would help"]
}}"""

    result = await _generate(scope, BRAIN_ANALYST_SYSTEM, user_prompt)
    analysis = _extract_json(result["content"], "summary")
    return _served_payload(learner_id, analysis, result)


@router.post("/{learner_id}/ai-regression-analysis")
async def analyze_regression(
    learner_id: str,
    domain: str | None = None,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    grant = resolve_learner_generation_grant(db, auth, learner_id)

    analyses = (
        db.execute(
            text(
                """SELECT * FROM causal_analyses WHERE learner_id = :lid
                AND status = 'DETECTED' ORDER BY created_at DESC LIMIT 5"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .all()
    )

    if not analyses:
        return {"learnerId": learner_id, "message": "No regressions detected", "analyses": []}

    brain = (
        db.execute(
            text(
                "SELECT id, version, approval_status, episodic_memory FROM brain_states "
                "WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )

    readiness = readiness_from_brain_row(learner_id, brain)
    consent = resolve_consent_evidence(db, learner_id)
    scope = GenerationScope(
        purpose="brain_regression_analysis", learner=grant, consent=consent, readiness=readiness
    )
    try:
        scope.validate()
    except GenerationRefused as exc:
        raise http_exception_for(record_refusal(exc, scope), request_id=scope.request_id) from exc

    episodic = []
    if brain:
        episodic = safe_json_parse(brain.get("episodic_memory"), [])
        episodic = episodic[-20:] if isinstance(episodic, list) else []

    events = (
        db.execute(
            text(
                "SELECT event_type, description, occurred_at FROM parent_reported_events "
                "WHERE learner_id = :lid ORDER BY occurred_at DESC LIMIT 10"
            ),
            {"lid": learner_id},
        )
        .mappings()
        .all()
    )

    context = minimize_context(
        {
            "regressions": [
                {
                    "domain": a.get("domain"),
                    "mastery_drop": a.get("mastery_drop"),
                    "previous_mastery": a.get("previous_mastery"),
                    "current_mastery": a.get("current_mastery"),
                    "hypothesis": a.get("hypothesis"),
                }
                for a in analyses
                if domain is None or a.get("domain") == domain
            ],
            "recent_episodes": episodic,
            "parent_events": [dict(e) for e in events],
        }
    )

    user_prompt = f"""Analyze these learning regressions and provide insights for the care team.

Regression Data:
{json.dumps(context, indent=2, default=str)}

Respond with JSON:
{{
  "overall_assessment": "brief overview",
  "regression_analyses": [
    {{
      "domain": "domain name",
      "hypothesis": "what might explain this",
      "confidence": 0.0-1.0,
      "contributing_factors": ["factor1"],
      "recommended_actions": ["action1"],
      "reassurance_note": "context for parents"
    }}
  ],
  "care_team_notes": "overall guidance"
}}"""

    result = await _generate(scope, REGRESSION_ANALYST_SYSTEM, user_prompt)
    analysis = _extract_json(result["content"], "overall_assessment")
    return _served_payload(learner_id, analysis, result)
