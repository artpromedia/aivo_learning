"""Speech Buddy session HTTP API.

Internal-key guarded; tutor-svc is the only intended caller. Surface:

  POST /api/ai/speech-buddy/sessions          → start_session
  POST /api/ai/speech-buddy/sessions/{id}/turn → run_turn (text in, text out)
  POST /api/ai/speech-buddy/sessions/{id}/end  → end_session
  GET  /api/ai/speech-buddy/sessions/{id}      → session header (state, timings)

Audio frames travel over the tutor-svc WebSocket; this HTTP API exists for
the orchestrator's text-mode entry point and for end-of-session reflection.
"""
from __future__ import annotations

import hmac
import logging
import os

import httpx
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field, StrictBool

from ..internal_secret import is_deployed_environment
from ..services.media_gateway import MediaEgressFailed
from ..speech_buddy import (
    AGE_BANDS,
    SKILL_TAGS,
    DefaultOrchestrator,
    DefaultToolset,
    EventEmitter,
    SafetyFilter,
    get_default_async_judge,
    get_default_planner,
)
from ..speech_buddy.learner_safety import LearnerSafetyUnavailable, require_learner_safety_registry

_FUNCTIONING_LEVELS = ("STANDARD", "SUPPORTED", "INTENSIVE")

logger = logging.getLogger("ai-svc.speech_buddy")

router = APIRouter(prefix="/api/ai/speech-buddy", tags=["speech_buddy"])


def _internal_key() -> str | None:
    """Resolve the shared internal-service key.

    Fail-closed in production: if ``INTERNAL_SERVICE_KEY`` is not set
    when ``NODE_ENV=production`` we return ``None`` — every request
    is then rejected with 401 instead of accepting the predictable dev
    key. Same convention as ``services/comms-svc``."""
    explicit = os.environ.get("INTERNAL_SERVICE_KEY")
    if explicit:
        return explicit
    if is_deployed_environment():  # production or staging (X9)
        return None
    return "aivo-internal-dev-key"


def _check_internal(x_internal_key: str | None) -> None:
    expected = _internal_key()
    if (
        not expected
        or not x_internal_key
        or not hmac.compare_digest(x_internal_key.encode(), expected.encode())
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")


def _check_ownership(
    session_id: str,
    *,
    tenant_id: str | None,
    learner_id: str | None,
) -> None:
    """Enforce caller (tenant_id, learner_id) actually owns this session.

    tutor-svc passes these from the verified child JWT on every call.
    Without them, ai-svc refuses — preventing IDOR where one child guesses
    or replays another child's session id.
    """
    if not tenant_id or not learner_id:
        raise HTTPException(
            status_code=400,
            detail="x-aivo-tenant-id and x-aivo-learner-id headers are required",
        )
    try:
        _orchestrator.assert_owner(session_id, tenant_id=tenant_id, learner_id=learner_id)
    except KeyError as err:
        raise HTTPException(status_code=404, detail="session not found") from err
    except PermissionError as err:
        # 404, not 403, to avoid an oracle for valid session ids.
        raise HTTPException(status_code=404, detail="session not found") from err


# Build a single shared orchestrator for the process. tutor-svc pins each
# session to one ai-svc instance via the WS endpoint, so the in-memory
# session map is correct under that routing.
_shared_http = httpx.AsyncClient(timeout=2.0)
_shared_emitter = EventEmitter(http_client=_shared_http)
_shared_toolset = DefaultToolset(http_client=_shared_http)
# Wire the real LLM safety judge and the model-backed planner. In
# production/staging get_default_planner() returns the LLMBuddyPlanner and
# get_default_async_judge() raises unless SPEECH_BUDDY_JUDGE_PROVIDER=llm —
# neither the deterministic planner nor the stub judge can silently ship.
_orchestrator = DefaultOrchestrator(
    toolset=_shared_toolset,
    emitter=_shared_emitter,
    safety=SafetyFilter(async_judge=get_default_async_judge()),
    planner=get_default_planner(),
)


class StartSessionBody(BaseModel):
    tenantId: str = Field(..., min_length=1, max_length=128)
    learnerId: str = Field(..., min_length=1, max_length=128)
    ageBand: str = Field(..., description="One of 3-5 / 6-9 / 10-12 / 13-15")
    locale: str = Field("en", min_length=2, max_length=16)
    consentRecordId: str = Field(..., min_length=1, max_length=128)
    targetedSkills: list[str] = Field(default_factory=lambda: ["ask_open_question"])
    # Red-team HW-09: the caller (tutor-svc) resolves this from the learner's
    # governed profile and sends it explicitly. A missing or unrecognized
    # value maps to SUPPORTED — an unknown communication context must never
    # silently select the LEAST supported presentation (STANDARD).
    functioningLevel: str | None = Field(
        None,
        description=(
            "STANDARD / SUPPORTED / INTENSIVE, resolved from the learner's governed "
            "support profile by the caller. Missing or unknown values are served as "
            "SUPPORTED, never silently as STANDARD."
        ),
    )
    functioningLevelSource: str | None = Field(
        None,
        max_length=64,
        description="Provenance label from the caller (e.g. governed_profile, profile_not_assessed_safe_default).",
    )
    # Red-team G08: the learner's governed communication mode. Unknown values
    # read as "mixed" (choices offered alongside speech) — a modality support,
    # never a statement about reasoning capacity.
    communicationMode: str | None = Field(None, max_length=32)
    # tutor-svc supplies the functional flag from the governed support profile.
    vocalTics: StrictBool = False


class TurnBody(BaseModel):
    text: str | None = None
    audioBase64: str | None = None
    mimeType: str = "audio/webm"
    # Red-team G08: the caller's CURRENT resolved support level. When it no
    # longer matches the level this session was started under (the governing
    # profile changed mid-session), the session ends safely with
    # profile_changed instead of continuing on stale supports.
    expectedFunctioningLevel: str | None = Field(None, max_length=32)


class EndBody(BaseModel):
    reason: str = "completed"


def _check_safety_registry() -> None:
    try:
        require_learner_safety_registry()
    except LearnerSafetyUnavailable as exc:
        raise HTTPException(status_code=503, detail={"code": "learner_safety_unavailable"}) from exc


@router.post("/sessions")
async def start_session(body: StartSessionBody, x_internal_key: str | None = Header(default=None, alias="x-internal-key")):
    _check_internal(x_internal_key)
    _check_safety_registry()
    if body.ageBand not in AGE_BANDS:
        raise HTTPException(status_code=400, detail=f"ageBand must be one of {AGE_BANDS}")
    skills = [s for s in body.targetedSkills if s in SKILL_TAGS]
    if not skills:
        skills = ["ask_open_question"]
    if body.functioningLevel in _FUNCTIONING_LEVELS:
        functioning = body.functioningLevel
        functioning_source = body.functioningLevelSource or "caller"
    else:
        # HW-09: fail SUPPORTIVE, not silent-standard, and say so.
        functioning = "SUPPORTED"
        functioning_source = "unknown_context_safe_default"
        logger.warning(
            "speech_buddy.start: functioningLevel missing/unrecognized (%r) — serving SUPPORTED",
            body.functioningLevel,
        )
    # G08: normalize the governed communication mode; unknown values read as
    # "mixed" (choices offered alongside speech) — never a speech demand.
    _COMMUNICATION_MODES = ("verbal", "low_verbal", "aac", "nonverbal", "mixed")
    raw_mode = (body.communicationMode or "verbal").strip().lower()
    communication_mode = raw_mode if raw_mode in _COMMUNICATION_MODES else "mixed"
    if raw_mode not in _COMMUNICATION_MODES:
        logger.warning(
            "speech_buddy.start: unrecognized communicationMode %r — serving 'mixed'", raw_mode
        )
    session = await _orchestrator.start_session(
        tenant_id=body.tenantId,
        learner_id=body.learnerId,
        age_band=body.ageBand,  # type: ignore[arg-type]
        locale=body.locale,
        consent_record_id=body.consentRecordId,
        targeted_skills=tuple(skills),  # type: ignore[arg-type]
        functioning_level=functioning,  # type: ignore[arg-type]
        communication_mode=communication_mode,
        vocal_tics=body.vocalTics,
    )
    return {
        "sessionId": session.id,
        "ageBand": session.age_band,
        "locale": session.locale,
        "nicknameToken": session.nickname_token,
        "state": session.state,
        "startedAt": session.started_at,
        "targetedSkills": list(session.targeted_skills),
        # HW-09: the support level this session actually serves, with its
        # provenance, so no caller has to assume.
        "functioningLevel": functioning,
        "functioningLevelSource": functioning_source,
        # G08: the communication mode this session actually serves.
        "communicationMode": communication_mode,
    }


@router.post("/sessions/{session_id}/turn")
async def run_turn(
    session_id: str,
    body: TurnBody,
    x_internal_key: str | None = Header(default=None, alias="x-internal-key"),
    x_aivo_tenant_id: str | None = Header(default=None, alias="x-aivo-tenant-id"),
    x_aivo_learner_id: str | None = Header(default=None, alias="x-aivo-learner-id"),
):
    _check_internal(x_internal_key)
    _check_ownership(session_id, tenant_id=x_aivo_tenant_id, learner_id=x_aivo_learner_id)
    _check_safety_registry()
    if body.text is None and body.audioBase64 is None:
        raise HTTPException(status_code=400, detail="text or audioBase64 required")
    # Red-team G08: mid-session profile revalidation. The caller resolves the
    # learner's CURRENT governed level each turn; when it no longer matches
    # the level this session started under, the session ends safely rather
    # than continuing on stale supports. The caller restarts with the new
    # context; no drafts live server-side here.
    if body.expectedFunctioningLevel and body.expectedFunctioningLevel in _FUNCTIONING_LEVELS:
        try:
            current = _orchestrator.get_session(session_id)
        except KeyError as err:
            raise HTTPException(status_code=404, detail="session not found") from err
        if current.functioning_level != body.expectedFunctioningLevel:
            logger.warning(
                "speech_buddy.turn: governing profile changed mid-session (%s -> %s) — ending session",
                current.functioning_level,
                body.expectedFunctioningLevel,
            )
            await _orchestrator.end_session(session_id, reason="profile_changed")
            raise HTTPException(status_code=409, detail="profile_changed")
    audio_bytes: bytes | None = None
    if body.audioBase64 is not None:
        import base64
        try:
            audio_bytes = base64.b64decode(body.audioBase64, validate=True)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"invalid audioBase64: {exc}") from exc
    try:
        outcome = await _orchestrator.run_turn(
            session_id,
            audio_bytes=audio_bytes,
            text=body.text,
            mime_type=body.mimeType,
        )
    except KeyError as err:
        raise HTTPException(status_code=404, detail="session not found") from err
    except MediaEgressFailed as exc:
        # Transcription may not serve (e.g. the hosted-vendor window closed):
        # a typed answer the client can act on (send text instead).
        reason = str(exc.last_error) if exc.last_error is not None else str(exc)
        logger.warning("speech_buddy.stt_unavailable session=%s reason=%s", session_id, reason)
        raise HTTPException(
            status_code=503,
            detail={"code": "speech_transcription_unavailable", "reason": reason, "textInput": True},
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    import base64 as _b64
    learner_safety = outcome.learner_safety
    return {
        "buddyText": outcome.buddy_text,
        "buddyAudioBase64": (
            _b64.b64encode(outcome.buddy_audio).decode("ascii") if outcome.buddy_audio else ""
        ),
        "nextState": outcome.next_state,
        "ended": outcome.ended,
        "endedReason": outcome.ended_reason,
        "audioUnavailableReason": outcome.audio_unavailable_reason,
        "trace": outcome.trace.as_dict(),
        **({
            "learnerSafety": {
                "safetyCategory": learner_safety.category,
                "lexiconEntryId": learner_safety.lexicon_entry_id,
            },
        } if learner_safety is not None else {}),
        "safetyFlags": [
            {
                "category": f.category,
                "severity": f.severity,
                "source": f.source,
                "layer": f.layer,
                "correlationId": f.correlation_id,
                "raisedAt": f.raised_at,
                **({"safetyCategory": f.safety_category} if f.safety_category is not None else {}),
            }
            for f in outcome.turn_event.safety_flags
        ],
        "skillEvidence": [
            {"skill": s, "weight": w} for s, w in outcome.turn_event.skill_evidence
        ],
    }


@router.post("/sessions/{session_id}/end")
async def end_session(
    session_id: str,
    body: EndBody,
    x_internal_key: str | None = Header(default=None, alias="x-internal-key"),
    x_aivo_tenant_id: str | None = Header(default=None, alias="x-aivo-tenant-id"),
    x_aivo_learner_id: str | None = Header(default=None, alias="x-aivo-learner-id"),
):
    _check_internal(x_internal_key)
    _check_ownership(session_id, tenant_id=x_aivo_tenant_id, learner_id=x_aivo_learner_id)
    try:
        return await _orchestrator.end_session(session_id, reason=body.reason)
    except KeyError as err:
        raise HTTPException(status_code=404, detail="session not found") from err


@router.get("/sessions/{session_id}")
async def get_session(
    session_id: str,
    x_internal_key: str | None = Header(default=None, alias="x-internal-key"),
    x_aivo_tenant_id: str | None = Header(default=None, alias="x-aivo-tenant-id"),
    x_aivo_learner_id: str | None = Header(default=None, alias="x-aivo-learner-id"),
):
    _check_internal(x_internal_key)
    _check_ownership(session_id, tenant_id=x_aivo_tenant_id, learner_id=x_aivo_learner_id)
    try:
        s = _orchestrator.get_session(session_id)
    except KeyError as err:
        raise HTTPException(status_code=404, detail="session not found") from err
    return {
        "sessionId": s.id,
        "state": s.state,
        "startedAt": s.started_at,
        "endedAt": s.ended_at,
        "ageBand": s.age_band,
        "locale": s.locale,
        "targetedSkills": list(s.targeted_skills),
        # HW-09/G08: the support context this session serves.
        "functioningLevel": s.functioning_level,
        "communicationMode": s.communication_mode,
    }
