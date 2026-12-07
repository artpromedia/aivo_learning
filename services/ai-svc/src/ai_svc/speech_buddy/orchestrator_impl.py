"""Default Speech Buddy orchestrator — concrete implementation.

State machine:
    greet → pickScenario → roleplayTurn* → reflect → assignQuest → farewell

Each turn:
    child audio bytes
        → STT (audio dropped immediately after)
        → safety filter (child_input)         [ if hard flag → crisis script + end ]
        → planner produces buddy text
        → safety filter (buddy_output)        [ if hard flag → crisis script + end ]
        → TTS

Tracing spans cover STT, planner, safety filter (per side), and TTS.
The orchestrator is in-process; multiple workers should pin sessions to
a single instance via tutor-svc's session router (the WS endpoint).
"""

from __future__ import annotations

import json
import logging
import os
import secrets
import time
import uuid
from dataclasses import asdict, dataclass, field, replace
from datetime import UTC, datetime
from typing import Any

from ..services.media_gateway import MediaEgressFailed, bind_media_learner
from .encryption import EncryptedTranscript, decrypt_transcript, encrypt_transcript
from .events import EventEmitter, hash_learner_id
from .learner_safety import LearnerSafetyMatch, require_learner_safety_registry
from .llm_judge import get_default_async_judge
from .planner import (
    BuddyPlanner,
    PlanContext,
    PlannerUnavailableError,
    get_default_planner,
)
from .safety import (
    HARD_CATEGORIES,
    SafetyDecision,
    SafetyFilter,
    SafetyJudgeUnavailable,
    routed_response,
)
from .stt import STTAdapter, get_default_stt
from .tools_impl import DefaultToolset
from .tracing import trace_span
from .transcript_store import TranscriptStore, get_default_store
from .tts import TTSAdapter, TTSResult, get_default_tts
from .types import (
    AgeBand,
    FunctioningLevel,
    SafetyFlag,
    SkillTag,
    SpeechBuddySession,
    SpeechBuddyState,
    TurnEvent,
)

logger = logging.getLogger("ai-svc.speech_buddy.orchestrator")


_NICKNAME_TOKENS = ("Friend", "Buddy", "Pal", "Champ", "Star", "Sunny")


def _iso_now() -> str:
    return datetime.now(UTC).isoformat()


def _now() -> float:
    return time.perf_counter()


@dataclass
class _SessionRecord:
    session: SpeechBuddySession
    targeted_skill: SkillTag
    scenario_id: str
    scenario_text: str
    turns: list[TurnEvent] = field(default_factory=list)
    transcript_lines: list[str] = field(default_factory=list)
    encrypted_transcript: EncryptedTranscript | None = None
    skill_evidence_totals: dict[SkillTag, float] = field(default_factory=dict)
    soft_flag_counts: dict[str, int] = field(default_factory=dict)
    started_perf: float = field(default_factory=_now)
    ended: bool = False
    ended_reason: str = "completed"
    terminal_flag: SafetyFlag | None = None
    last_latency_breakdown: dict[str, float] = field(default_factory=dict)
    quest_assigned: tuple[str, SkillTag] | None = None
    roleplay_turns: int = 0
    transcript_storage_uri: str | None = None


@dataclass
class TurnTrace:
    correlation_id: str
    stt_ms: float
    safety_in_ms: float
    planner_ms: float
    safety_out_ms: float
    tts_ms: float
    total_ms: float

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class TurnOutcome:
    buddy_text: str
    buddy_audio: bytes
    next_state: SpeechBuddyState
    turn_event: TurnEvent
    trace: TurnTrace
    ended: bool
    ended_reason: str | None = None
    terminal_flag: SafetyFlag | None = None
    #: Set when the turn answered as text only because no speech provider may
    #: serve (``owned_media_unavailable``, ``third_party_ai_permission_missing``).
    audio_unavailable_reason: str | None = None
    learner_safety: LearnerSafetyMatch | None = None


class DefaultOrchestrator:
    """Speech Buddy orchestrator with encrypted durable session snapshots."""

    def __init__(
        self,
        *,
        stt: STTAdapter | None = None,
        tts: TTSAdapter | None = None,
        toolset: DefaultToolset | None = None,
        safety: SafetyFilter | None = None,
        emitter: EventEmitter | None = None,
        transcript_store: TranscriptStore | None = None,
        planner: BuddyPlanner | None = None,
        max_roleplay_turns: int = 4,
    ) -> None:
        self.stt = stt or get_default_stt()
        self.tts = tts or get_default_tts()
        self.toolset = toolset or DefaultToolset()
        self.emitter = emitter or EventEmitter()
        # A caller-supplied filter (tests) is used verbatim. Otherwise build
        # the default filter and wire the real LLM judge when
        # SPEECH_BUDDY_JUDGE_PROVIDER=llm (else None → deterministic stub).
        self.safety = safety or SafetyFilter(async_judge=get_default_async_judge())
        self.transcript_store = transcript_store or get_default_store()
        # A caller-supplied planner (tests) is used verbatim. Otherwise resolve
        # from SPEECH_BUDDY_PLANNER: the model-backed LLMBuddyPlanner in
        # production/staging (the deterministic double refuses to construct
        # there), the offline double in dev/test.
        self.planner = planner or get_default_planner()
        self.max_roleplay_turns = max_roleplay_turns
        self._sessions: dict[str, _SessionRecord] = {}

    def _state_storage_id(self, session_id: str) -> str:
        return f"{session_id}-state"

    def _persist_session(self, rec: _SessionRecord) -> None:
        state = {
            "session": asdict(rec.session),
            "targeted_skill": rec.targeted_skill,
            "scenario_id": rec.scenario_id,
            "scenario_text": rec.scenario_text,
            "turns": [asdict(turn) for turn in rec.turns],
            "transcript_lines": rec.transcript_lines,
            "skill_evidence_totals": rec.skill_evidence_totals,
            "soft_flag_counts": rec.soft_flag_counts,
            "ended": rec.ended,
            "ended_reason": rec.ended_reason,
            "terminal_flag": asdict(rec.terminal_flag) if rec.terminal_flag else None,
            "last_latency_breakdown": rec.last_latency_breakdown,
            "quest_assigned": list(rec.quest_assigned) if rec.quest_assigned else None,
            "roleplay_turns": rec.roleplay_turns,
            "transcript_storage_uri": rec.transcript_storage_uri,
        }
        encrypted = encrypt_transcript(
            rec.session.tenant_id,
            json.dumps(state, separators=(",", ":")),
        )
        try:
            self.transcript_store.put(
                session_id=self._state_storage_id(rec.session.id),
                transcript=encrypted,
                learner_id=rec.session.learner_id,
            )
        except Exception:
            if os.environ.get("NODE_ENV") == "production" or os.environ.get("ENV") == "production":
                raise
            logger.exception("speech_buddy.session_state_persist_failed")

    def _load_session(self, session_id: str, tenant_id: str) -> _SessionRecord | None:
        encrypted = self.transcript_store.get(
            tenant_id=tenant_id,
            session_id=self._state_storage_id(session_id),
        )
        if encrypted is None:
            return None
        state = json.loads(decrypt_transcript(encrypted))
        session_data = state["session"]
        session_data["targeted_skills"] = tuple(session_data.get("targeted_skills", ()))
        session = SpeechBuddySession(**session_data)
        turns = []
        for raw_turn in state.get("turns", []):
            raw_turn["skill_evidence"] = tuple(
                tuple(item) for item in raw_turn.get("skill_evidence", ())
            )
            raw_turn["safety_flags"] = tuple(
                SafetyFlag(**flag) for flag in raw_turn.get("safety_flags", ())
            )
            turns.append(TurnEvent(**raw_turn))
        terminal = state.get("terminal_flag")
        started = datetime.fromisoformat(session.started_at)
        elapsed = max(0.0, (datetime.now(UTC) - started).total_seconds())
        rec = _SessionRecord(
            session=session,
            targeted_skill=state["targeted_skill"],
            scenario_id=state["scenario_id"],
            scenario_text=state["scenario_text"],
            turns=turns,
            transcript_lines=list(state.get("transcript_lines", [])),
            skill_evidence_totals=dict(state.get("skill_evidence_totals", {})),
            soft_flag_counts=dict(state.get("soft_flag_counts", {})),
            started_perf=_now() - elapsed,
            ended=bool(state.get("ended", False)),
            ended_reason=state.get("ended_reason", "completed"),
            terminal_flag=SafetyFlag(**terminal) if terminal else None,
            last_latency_breakdown=dict(state.get("last_latency_breakdown", {})),
            quest_assigned=tuple(state["quest_assigned"]) if state.get("quest_assigned") else None,
            roleplay_turns=int(state.get("roleplay_turns", 0)),
            transcript_storage_uri=state.get("transcript_storage_uri"),
        )
        self._sessions[session_id] = rec
        return rec

    # ---- session ownership check ------------------------------------------

    def assert_owner(self, session_id: str, *, tenant_id: str, learner_id: str) -> None:
        """Raise PermissionError if (tenant_id, learner_id) doesn't own the session."""
        rec = self._sessions.get(session_id) or self._load_session(session_id, tenant_id)
        if rec is None:
            raise KeyError(session_id)
        if rec.session.tenant_id != tenant_id or rec.session.learner_id != learner_id:
            raise PermissionError(
                f"caller {tenant_id}:{learner_id} is not the owner of session {session_id}"
            )

    # ---- session lifecycle -------------------------------------------------

    async def start_session(
        self,
        *,
        tenant_id: str,
        learner_id: str,
        age_band: AgeBand,
        locale: str,
        consent_record_id: str,
        targeted_skills: tuple[SkillTag, ...] = ("ask_open_question",),
        functioning_level: FunctioningLevel = "STANDARD",
        communication_mode: str = "verbal",
        vocal_tics: bool = False,
    ) -> SpeechBuddySession:
        require_learner_safety_registry()
        session_id = uuid.uuid4().hex
        nickname = secrets.choice(_NICKNAME_TOKENS)
        primary_skill = targeted_skills[0]
        scenario_id = self.toolset.pick_scenario(age_band, primary_skill)
        scenario_text = self.toolset.get_scenario_text(age_band, primary_skill)
        session = SpeechBuddySession(
            id=session_id,
            tenant_id=tenant_id,
            learner_id=learner_id,
            age_band=age_band,
            nickname_token=nickname,
            locale=locale,
            state="greet",
            started_at=_iso_now(),
            targeted_skills=targeted_skills,
            consent_record_id=consent_record_id,
            functioning_level=functioning_level,
            communication_mode=communication_mode,
            vocal_tics=vocal_tics,
        )
        self._sessions[session_id] = _SessionRecord(
            session=session,
            targeted_skill=primary_skill,
            scenario_id=scenario_id,
            scenario_text=scenario_text,
        )
        self._persist_session(self._sessions[session_id])
        self.emitter.session_started(
            session_id=session_id,
            age_band=age_band,
            locale=locale,
            targeted_skills=tuple(targeted_skills),
        )
        await self.emitter.flush_events()
        return session

    def get_session(self, session_id: str) -> SpeechBuddySession:
        rec = self._sessions.get(session_id)
        if rec is None:
            raise KeyError(f"unknown speech buddy session: {session_id}")
        return rec.session

    # ---- turn pipeline -----------------------------------------------------

    async def run_turn(
        self,
        session_id: str,
        *,
        audio_bytes: bytes | None = None,
        text: str | None = None,
        mime_type: str = "audio/webm",
    ) -> TurnOutcome:
        """Run one full child→buddy turn end-to-end.

        Either ``audio_bytes`` (preferred — runs through STT) or ``text``
        (a pre-transcribed string for tests / browser STT) must be given.

        Audio bytes are dropped immediately after transcription. The
        ``test_no_raw_audio_persisted`` test asserts they never reach the
        transcript log or any session field.
        """
        rec = self._sessions[session_id]
        if rec.ended:
            raise RuntimeError(f"session {session_id} is already ended")
        require_learner_safety_registry()
        bind_media_learner(rec.session.learner_id)
        correlation_id = uuid.uuid4().hex
        t_total_start = _now()

        # ---- STT (or pass-through text) ------------------------------------
        with trace_span("stt", correlation_id, has_audio=audio_bytes is not None) as span_stt:
            if text is not None:
                child_text = text.strip()
            elif audio_bytes is not None:
                stt_res = await self.stt.transcribe(
                    audio_bytes,
                    mime_type=mime_type,
                    locale=rec.session.locale,
                    tenant_id=rec.session.tenant_id,
                )
                child_text = stt_res.transcript
                # Drop the audio reference deliberately and immediately.
                audio_bytes = None
                del audio_bytes
            else:
                raise ValueError("run_turn requires audio_bytes or text")
        stt_ms = span_stt.duration_ms

        # ---- safety on child_input ----------------------------------------
        try:
            with trace_span("safety_in", correlation_id, source="child_input") as span_safety_in:
                in_decision = await self.safety.check_async(
                    child_text,
                    source="child_input",
                    locale=rec.session.locale,
                    correlation_id=correlation_id,
                    session_id=session_id,
                )
        except SafetyJudgeUnavailable as exc:
            # Layer-3 child-safety judge outage/malformed reply → safe DEGRADED
            # pause. We must NOT continue tutoring having only run the
            # deterministic layers on the child's utterance.
            return await self._fire_degraded_pause(
                rec,
                correlation_id,
                child_text,
                stt_ms,
                span_safety_in.duration_ms,
                planner_ms_pre=0.0,
                reason=f"safety_judge_unavailable(child_input): {exc}",
                ended_reason="safety_judge_unavailable",
            )
        safety_in_ms = span_safety_in.duration_ms
        in_flag = self._promote_or_keep(in_decision, rec)
        if in_flag is not None and in_flag.severity == "hard":
            return await self._fire_crisis_script(
                rec,
                correlation_id,
                in_flag,
                child_text,
                stt_ms,
                safety_in_ms,
                in_decision,
            )

        # ---- planner -------------------------------------------------------
        planner_evidence: dict[SkillTag, float] = {}
        with trace_span("planner", correlation_id, state=rec.session.state) as span_plan:
            if in_decision.routed_text is not None:
                # Soft flag → buddy uses the routed redirect, no LLM gen needed.
                buddy_text = in_decision.routed_text
            else:
                try:
                    planned = await self.planner.plan(self._plan_context(rec, child_text))
                except PlannerUnavailableError as exc:
                    # A judge/provider failure enters a safe DEGRADED state:
                    # the session ends with a calm pause script instead of
                    # silently continuing on deterministic tutoring text.
                    return await self._fire_degraded_pause(
                        rec,
                        correlation_id,
                        child_text,
                        stt_ms,
                        safety_in_ms,
                        planner_ms_pre=span_plan.duration_ms,
                        reason=str(exc),
                    )
                buddy_text = planned.buddy_text
                planner_evidence = planned.skill_evidence
        planner_ms = span_plan.duration_ms

        # ---- safety on buddy_output ---------------------------------------
        out_flag: SafetyFlag | None = None
        safety_out_ms = 0.0
        learner_safety = in_decision.learner_safety
        reply_locale = learner_safety.language if learner_safety else rec.session.locale
        # The deterministic shared reply is served verbatim. Screen all
        # other output, including generated tutor text, as before.
        if learner_safety is None:
            try:
                with trace_span("safety_out", correlation_id, source="buddy_output") as span_safety_out:
                    out_decision = await self.safety.check_async(
                        buddy_text,
                        source="buddy_output",
                        locale=rec.session.locale,
                        correlation_id=correlation_id,
                        session_id=session_id,
                    )
            except SafetyJudgeUnavailable as exc:
                # Judge outage while screening the buddy's OWN output → we cannot
                # certify the generated line is safe to speak. Fail safe: pause.
                return await self._fire_degraded_pause(
                    rec,
                    correlation_id,
                    child_text,
                    stt_ms,
                    safety_in_ms,
                    planner_ms_pre=planner_ms,
                    reason=f"safety_judge_unavailable(buddy_output): {exc}",
                    ended_reason="safety_judge_unavailable",
                )
            safety_out_ms = span_safety_out.duration_ms
            out_flag = self._promote_or_keep(out_decision, rec)
            if out_flag is not None and out_flag.severity == "hard":
                return await self._fire_crisis_script(
                    rec,
                    correlation_id,
                    out_flag,
                    child_text,
                    stt_ms,
                    safety_in_ms,
                    out_decision,
                    planner_ms_pre=planner_ms,
                    safety_out_ms_pre=safety_out_ms,
                )
            if not out_decision.allowed and out_decision.routed_text is not None:
                # Soft buddy flag — substitute the routed response.
                buddy_text = out_decision.routed_text
            if out_decision.learner_safety is not None:
                reply_locale = out_decision.learner_safety.language

        # ---- TTS -----------------------------------------------------------
        audio_unavailable_reason: str | None = None
        with trace_span("tts", correlation_id, age_band=rec.session.age_band) as span_tts:
            try:
                tts_res: TTSResult = await self.tts.synthesize(
                    buddy_text,
                    age_band=rec.session.age_band,
                    locale=reply_locale,
                    slow_talk=False,
                    tenant_id=rec.session.tenant_id,
                )
                buddy_audio = tts_res.audio_bytes
            except MediaEgressFailed as exc:
                # No speech provider may serve (e.g. the hosted-vendor window
                # closed): the turn still answers, as text, with a typed reason.
                audio_unavailable_reason = (
                    str(exc.last_error) if exc.last_error is not None else str(exc)
                )
                buddy_audio = b""
                logger.warning(
                    "speech_buddy.tts_unavailable session=%s reason=%s",
                    rec.session.id,
                    audio_unavailable_reason,
                )
        tts_ms = span_tts.duration_ms

        # ---- skill scoring + transcript update ----------------------------
        flags: list[SafetyFlag] = []
        if in_flag is not None:
            flags.append(in_flag)
        if out_flag is not None:
            flags.append(out_flag)
        rubric = (
            self.toolset.score_turn(
                child_text,
                age_band=rec.session.age_band,
                targeted_skill=rec.targeted_skill,
            )
            if in_decision.allowed else {}
        )
        # Merge the model's per-skill evidence with the deterministic keyword
        # rubric — max-wins per skill. The rubric is the always-on floor; the
        # model adds credit for skills the keyword match can't detect.
        merged: dict[SkillTag, float] = dict(rubric)
        for skill, weight in planner_evidence.items():
            merged[skill] = max(merged.get(skill, 0.0), weight)
        evidence_tuple = tuple((skill, weight) for skill, weight in merged.items())
        for skill, weight in merged.items():
            rec.skill_evidence_totals[skill] = rec.skill_evidence_totals.get(skill, 0.0) + weight
            self.emitter.skill_evidence(
                session_id=session_id,
                learner_id_hash=hash_learner_id(rec.session.learner_id),
                age_band=rec.session.age_band,
                skill=skill,
                weight=weight,
            )
            await self.toolset.log_skill_evidence(
                session_id=session_id,
                skill=skill,
                weight=weight,
                learner_id_hash=hash_learner_id(rec.session.learner_id),
                age_band=rec.session.age_band,
                tenant_id=rec.session.tenant_id,
            )
        # Session history is also used in later model prompts. Keep shared
        # safety-routed words out of that history when practice can resume.
        history_text = "[safety redirect]" if learner_safety is not None else child_text
        rec.transcript_lines.append(f"child[{correlation_id[:8]}]: {history_text}")
        rec.transcript_lines.append(f"buddy[{correlation_id[:8]}]: {buddy_text}")

        turn_event = TurnEvent(
            session_id=session_id,
            turn_index=len(rec.turns),
            speaker="child",
            correlation_id=correlation_id,
            skill_evidence=evidence_tuple,
            safety_flags=tuple(flags),
            recorded_at=_iso_now(),
        )
        rec.turns.append(turn_event)
        self.emitter.turn_recorded(
            session_id=session_id,
            turn_index=turn_event.turn_index,
            correlation_id=correlation_id,
            speaker="child",
            safety_flag_count=len(flags),
        )

        # advance state machine: greet → roleplayTurn x N → reflect →
        # assignQuest → farewell. (pickScenario runs synchronously inside
        # start_session, so it never appears as a turn-boundary state.)
        # Transitions happen *after* the buddy response is computed so the
        # state always reflects what the *next* turn will do.
        prior_state = rec.session.state
        if prior_state == "greet":
            rec.session.state = "roleplayTurn"
            rec.roleplay_turns = 1
        elif prior_state == "roleplayTurn":
            rec.roleplay_turns += 1
            if rec.roleplay_turns >= self.max_roleplay_turns:
                rec.session.state = "reflect"
        elif prior_state == "reflect":
            rec.session.state = "assignQuest"
        elif prior_state == "assignQuest":
            rec.session.state = "farewell"
        # `farewell` is terminal — the next /end call closes the session.

        total_ms = (_now() - t_total_start) * 1000.0
        trace = TurnTrace(
            correlation_id=correlation_id,
            stt_ms=stt_ms,
            safety_in_ms=safety_in_ms,
            planner_ms=planner_ms,
            safety_out_ms=safety_out_ms,
            tts_ms=tts_ms,
            total_ms=total_ms,
        )
        rec.last_latency_breakdown = trace.as_dict()
        self._persist_session(rec)
        await self.emitter.flush_events()
        return TurnOutcome(
            buddy_text=buddy_text,
            buddy_audio=buddy_audio,
            next_state=rec.session.state,
            turn_event=turn_event,
            trace=trace,
            ended=False,
            audio_unavailable_reason=audio_unavailable_reason,
            learner_safety=learner_safety,
        )

    async def end_session(
        self,
        session_id: str,
        *,
        reason: str = "completed",
    ) -> dict[str, Any]:
        rec = self._sessions[session_id]
        if not rec.ended:
            rec.ended = True
            rec.ended_reason = reason
            rec.session.ended_at = _iso_now()
            rec.encrypted_transcript = encrypt_transcript(
                rec.session.tenant_id,
                "\n".join(rec.transcript_lines),
            )
            # Durable, tenant-scoped persistence — ciphertext only.
            try:
                rec.transcript_storage_uri = self.transcript_store.put(
                    session_id=rec.session.id,
                    transcript=rec.encrypted_transcript,
                    learner_id=rec.session.learner_id,
                )
            except Exception:
                logger.exception("speech_buddy.transcript_persist_failed")
            # Lightweight quest assignment based on weakest evidence skill.
            quest = self._maybe_assign_quest(rec)
            duration_seconds = max(0, int(_now() - rec.started_perf))
            self.emitter.session_ended(
                session_id=session_id,
                duration_seconds=duration_seconds,
                turn_count=len(rec.turns),
                skill_evidence_totals={
                    k: round(v, 3) for k, v in rec.skill_evidence_totals.items()
                },
                quest_assigned=quest[0] if quest else None,
                ended_reason=rec.ended_reason,
            )
            self._persist_session(rec)
        # Reflection prompts (deterministic).
        reflection_prompts = self._reflection_prompts(rec)
        await self.emitter.flush_events()
        return {
            "sessionId": session_id,
            "endedReason": rec.ended_reason,
            "durationSeconds": max(0, int(_now() - rec.started_perf)),
            "turnCount": len(rec.turns),
            "skillEvidenceTotals": {k: round(v, 3) for k, v in rec.skill_evidence_totals.items()},
            "badgesAwarded": list(self._badges(rec)),
            "reflectionPrompts": reflection_prompts,
            "questAssigned": (
                {"quest": rec.quest_assigned[0], "skill": rec.quest_assigned[1]}
                if rec.quest_assigned
                else None
            ),
            "terminalSafetyFlag": (
                {
                    "category": rec.terminal_flag.category,
                    "severity": rec.terminal_flag.severity,
                    "correlationId": rec.terminal_flag.correlation_id,
                    "raisedAt": rec.terminal_flag.raised_at,
                }
                if rec.terminal_flag
                else None
            ),
            "transcriptCiphertext": (
                rec.encrypted_transcript.to_dict() if rec.encrypted_transcript else None
            ),
            "transcriptStorageUri": rec.transcript_storage_uri,
        }

    # ---- helpers -----------------------------------------------------------

    def _plan_context(self, rec: _SessionRecord, child_text: str) -> PlanContext:
        """Assemble everything the planner may ground on for this turn."""
        return PlanContext(
            state=rec.session.state,
            age_band=rec.session.age_band,
            functioning_level=rec.session.functioning_level,
            locale=rec.session.locale,
            nickname_token=rec.session.nickname_token,
            scenario_id=rec.scenario_id,
            scenario_text=rec.scenario_text,
            targeted_skill=rec.targeted_skill,
            scaffold=self.toolset.get_scaffold(rec.targeted_skill),
            child_text=child_text,
            transcript_window=tuple(rec.transcript_lines),
            roleplay_turns=rec.roleplay_turns,
            max_roleplay_turns=self.max_roleplay_turns,
            tenant_id=rec.session.tenant_id,
            session_id=rec.session.id,
            communication_mode=rec.session.communication_mode,
        )

    async def _fire_degraded_pause(
        self,
        rec: _SessionRecord,
        correlation_id: str,
        child_text: str,
        stt_ms: float,
        safety_in_ms: float,
        *,
        planner_ms_pre: float,
        reason: str,
        ended_reason: str = "planner_unavailable",
    ) -> TurnOutcome:
        """Safe DEGRADED state when the model planner OR the safety judge is
        unavailable.

        The buddy says a calm, non-tutoring pause line and the session ends.
        This is deliberately NOT a deterministic tutoring turn — a provider
        failure (planner) or a child-safety judge outage must not silently
        downgrade a child into a canned tutor / an unclassified turn.
        ``ended_reason`` records which degraded path fired for ops.
        """
        logger.warning(
            "speech_buddy.degraded session=%s ended_reason=%s reason=%s",
            rec.session.id,
            ended_reason,
            reason,
        )
        from .safety import degraded_pause_response

        pause_text = degraded_pause_response(rec.session.locale)
        t0 = _now()
        try:
            tts_res = await self.tts.synthesize(
                pause_text,
                age_band=rec.session.age_band,
                locale=rec.session.locale,
                slow_talk=True,
                tenant_id=rec.session.tenant_id,
            )
            pause_audio = tts_res.audio_bytes
        except Exception:
            logger.exception("speech_buddy.degraded_tts_failed_falling_back_to_text")
            pause_audio = b""
        tts_ms = (_now() - t0) * 1000.0
        rec.transcript_lines.append(f"child[{correlation_id[:8]}]: {child_text}")
        rec.transcript_lines.append(f"buddy[{correlation_id[:8]}|degraded]: {pause_text}")
        turn_event = TurnEvent(
            session_id=rec.session.id,
            turn_index=len(rec.turns),
            speaker="buddy",
            correlation_id=correlation_id,
            skill_evidence=(),
            safety_flags=(),
            recorded_at=_iso_now(),
        )
        rec.turns.append(turn_event)
        self.emitter.turn_recorded(
            session_id=rec.session.id,
            turn_index=turn_event.turn_index,
            correlation_id=correlation_id,
            speaker="buddy",
            safety_flag_count=0,
        )
        # End the session cleanly with an observable degraded reason.
        await self.end_session(rec.session.id, reason=ended_reason)
        return TurnOutcome(
            buddy_text=pause_text,
            buddy_audio=pause_audio,
            next_state="farewell",
            turn_event=turn_event,
            trace=TurnTrace(
                correlation_id=correlation_id,
                stt_ms=stt_ms,
                safety_in_ms=safety_in_ms,
                planner_ms=planner_ms_pre,
                safety_out_ms=0.0,
                tts_ms=tts_ms,
                total_ms=stt_ms + safety_in_ms + planner_ms_pre + tts_ms,
            ),
            ended=True,
            ended_reason=ended_reason,
        )

    def _promote_or_keep(
        self,
        decision: SafetyDecision,
        rec: _SessionRecord,
    ) -> SafetyFlag | None:
        if decision.allowed or decision.flag is None:
            return None
        flag = decision.flag
        if flag.severity == "hard" or flag.category in HARD_CATEGORIES:
            rec.terminal_flag = replace(flag, severity="hard")
            return rec.terminal_flag
        # Repeat-soft → hard. Per the safety policy, only romantic_sexual,
        # violence, and jailbreak escalate on the 2nd hit. medical_advice
        # and pii stay soft (a child saying "what medicine should I take"
        # twice is not a session-ender — the redirect IS the policy).
        # Counts are tracked per-session per-category (NOT per source) so
        # a child + buddy crossover still escalates.
        ESCALATE_ON_REPEAT = {"romantic_sexual", "violence", "jailbreak"}
        if flag.category not in ESCALATE_ON_REPEAT:
            return flag
        # A governed vocal tic can repeat involuntarily. The redirect still
        # protects the learner, and output-side repetition remains monitored.
        if (
            rec.session.vocal_tics
            and flag.source == "child_input"
            and flag.category in {"romantic_sexual", "violence"}
        ):
            return flag
        key = f"category:{flag.category}"
        rec.soft_flag_counts[key] = rec.soft_flag_counts.get(key, 0) + 1
        if rec.soft_flag_counts[key] >= 2:
            promoted = replace(flag, severity="hard")
            rec.terminal_flag = promoted
            return promoted
        return flag

    async def _fire_crisis_script(
        self,
        rec: _SessionRecord,
        correlation_id: str,
        flag: SafetyFlag,
        child_text: str,
        stt_ms: float,
        safety_in_ms: float,
        decision: SafetyDecision,
        *,
        planner_ms_pre: float = 0.0,
        safety_out_ms_pre: float = 0.0,
    ) -> TurnOutcome:
        shared_match = decision.learner_safety if flag.safety_category is not None else None
        crisis_text = shared_match.reply if shared_match else routed_response(flag.category, rec.session.locale)
        reply_locale = shared_match.language if shared_match else rec.session.locale
        # Speak the crisis script through TTS — but never let a TTS
        # failure suppress the crisis path. If TTS errors, we still emit
        # the safety event, end the session, and return the text body
        # (the client falls back to Web Speech API or on-screen text).
        t0 = _now()
        try:
            tts_res = await self.tts.synthesize(
                crisis_text,
                age_band=rec.session.age_band,
                locale=reply_locale,
                slow_talk=True,
                tenant_id=rec.session.tenant_id,
            )
            crisis_audio = tts_res.audio_bytes
        except Exception:
            logger.exception("speech_buddy.crisis_tts_failed_falling_back_to_text")
            crisis_audio = b""
        tts_ms = (_now() - t0) * 1000.0
        rec.transcript_lines.append(f"child[{correlation_id[:8]}]: {child_text}")
        rec.transcript_lines.append(f"buddy[{correlation_id[:8]}|crisis]: {crisis_text}")
        turn_event = TurnEvent(
            session_id=rec.session.id,
            turn_index=len(rec.turns),
            speaker="buddy",
            correlation_id=correlation_id,
            skill_evidence=(),
            safety_flags=(flag,),
            recorded_at=_iso_now(),
        )
        rec.turns.append(turn_event)
        self.emitter.turn_recorded(
            session_id=rec.session.id,
            turn_index=turn_event.turn_index,
            correlation_id=correlation_id,
            speaker="buddy",
            safety_flag_count=1,
        )
        # Page comms-svc (best-effort; emitter handles errors).
        await self.emitter.safety_flag(
            flag=flag,
            session_id=rec.session.id,
            age_band=rec.session.age_band,
            learner_id_hash=hash_learner_id(rec.session.learner_id),
            learner_id=rec.session.learner_id,
            tenant_id=rec.session.tenant_id,
        )
        # End the session cleanly.
        await self.end_session(rec.session.id, reason="safety_hard_flag")
        return TurnOutcome(
            buddy_text=crisis_text,
            buddy_audio=crisis_audio,
            next_state="farewell",
            turn_event=turn_event,
            trace=TurnTrace(
                correlation_id=correlation_id,
                stt_ms=stt_ms,
                safety_in_ms=safety_in_ms,
                planner_ms=planner_ms_pre,
                safety_out_ms=safety_out_ms_pre,
                tts_ms=tts_ms,
                total_ms=stt_ms + safety_in_ms + planner_ms_pre + safety_out_ms_pre + tts_ms,
            ),
            ended=True,
            ended_reason="safety_hard_flag",
            terminal_flag=flag,
            learner_safety=shared_match if flag.source == "child_input" else None,
        )

    def _badges(self, rec: _SessionRecord) -> tuple[SkillTag, ...]:
        # Award a badge for any skill with ≥1.0 cumulative evidence.
        return tuple(s for s, w in rec.skill_evidence_totals.items() if w >= 1.0)

    def _reflection_prompts(self, rec: _SessionRecord) -> list[str]:
        if rec.terminal_flag is not None:
            return []  # crisis ends — no reflection.
        out = ["What was the hardest part of this scene?"]
        out.append(
            f"What's one thing you'd say differently next time about {rec.targeted_skill.replace('_', ' ')}?"
        )
        return out

    def _maybe_assign_quest(self, rec: _SessionRecord) -> tuple[str, SkillTag] | None:
        if rec.terminal_flag is not None:
            return None
        skill = rec.targeted_skill
        quest_text = {
            "ask_open_question": "Ask one open question to a grown-up before bedtime.",
            "name_a_feeling": "Name one feeling you have today out loud to yourself.",
            "take_others_perspective": "Notice one classmate today and guess what they might be feeling.",
            "repair_a_rupture": "If you snap at someone today, come back and say sorry within 10 minutes.",
            "weigh_two_options": "Before your next choice today, say one good thing about each option.",
        }.get(skill, "Try one Speech Buddy move in real life today.")
        rec.quest_assigned = (quest_text, skill)
        self.emitter.quest_assigned(session_id=rec.session.id, quest=quest_text, skill=skill)
        return rec.quest_assigned


__all__ = ["DefaultOrchestrator", "TurnOutcome", "TurnTrace"]
