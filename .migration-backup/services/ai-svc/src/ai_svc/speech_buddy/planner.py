"""Speech Buddy turn planner — the production LLM path.

Replaces the deterministic ``_plan_buddy_response`` stub. One grounded
model call per child turn:

    scenario + targeted-skill scaffold + state-machine directive
    + age-band / functioning-level adaptation + rolling transcript window
        → strict JSON {"buddyText": …, "skillEvidence": […]}
        → schema-validated, one retry with the validation error fed back

Provider policy mirrors the layer-3 safety judge (``llm_judge.py``):

  - ``SPEECH_BUDDY_PLANNER=llm`` selects the model-backed planner; the
    deterministic planner remains available for offline dev/test runs.
  - Production and staging boot REFUSE the deterministic planner — the
    factory raises instead of silently shipping canned tutoring text.
  - A gateway/provider failure raises :class:`PlannerUnavailableError`.
    The orchestrator ends the session through a safe degraded script; it
    never silently continues tutoring on deterministic text.
"""
from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass, field
from typing import Protocol

from ai_svc.services.gateway_error import gateway_error_reason

from .types import SKILL_TAGS, AgeBand, SkillTag, SpeechBuddyState

logger = logging.getLogger("ai-svc.speech_buddy.planner")

#: Buddy text is short, child-facing conversational text — quality first,
#: with a cheap fallback model before the call fails outright.
_PLANNER_MODEL_CHAIN = [
    "anthropic/claude-sonnet-4-6",
    "anthropic/claude-haiku-4-5",
]

#: Hard bound on the buddy reply — roughly two short spoken sentences.
MAX_BUDDY_TEXT_CHARS = 400

#: How many trailing transcript lines ground the model each turn.
TRANSCRIPT_WINDOW_LINES = 12

_FUNCTIONING_LEVELS = ("STANDARD", "SUPPORTED", "INTENSIVE")

_STATE_DIRECTIVES: dict[str, str] = {
    "greet": (
        "This is the FIRST turn. Warmly greet the child using their nickname, "
        "introduce the practice scene in one sentence, and invite them to try. "
        "End with the scaffold hint phrased as friendly guidance."
    ),
    "roleplayTurn": (
        "You are mid-roleplay. Stay inside the scene. React to what the child "
        "just said in one short sentence, then coach one concrete improvement "
        "tied to the targeted skill. Ask exactly one follow-up question that "
        "keeps the scene going."
    ),
    "reflect": (
        "The roleplay is done. Help the child reflect: name one specific thing "
        "they did well (quote or paraphrase their own words), and ask one "
        "gentle question about how the practice felt."
    ),
    "assignQuest": (
        "Assign one tiny real-world practice quest for the targeted skill — "
        "something the child can try today in one sentence. Keep it playful."
    ),
    "farewell": (
        "Say a warm, brief goodbye. Remind the child of the quest in a few "
        "words and tell them you can't wait to hear how it went."
    ),
}

_FUNCTIONING_DIRECTIVES: dict[str, str] = {
    "STANDARD": "Use age-typical vocabulary and sentence length for the age band.",
    "SUPPORTED": (
        "Use shorter sentences, concrete words, and one idea per sentence. "
        "Offer a starter phrase the child can copy."
    ),
    "INTENSIVE": (
        "Use very short sentences (max 8 words). One question at a time. "
        "Offer a two-word starter the child can echo. Repeat key words."
    ),
}

# Red-team G08: communication-mode directives — modality supports, never a
# statement about reasoning capacity. An AAC user gets choices to pick, not
# a demand to speak; low spoken output is treated as a complete answer.
_COMMUNICATION_DIRECTIVES: dict[str, str] = {
    "verbal": "",
    "low_verbal": (
        "The child may answer with single words or short phrases — treat those "
        "as complete answers and never push for longer speech."
    ),
    "aac": (
        "The child answers with an AAC device, taps or picture choices. Offer "
        "two or three short choices they can pick, accept any chosen answer as "
        "a full turn, never demand spoken words, and allow extra response time."
    ),
    "nonverbal": (
        "The child does not answer with speech. Offer two or three short "
        "choices they can pick or act out, accept any chosen answer as a full "
        "turn, and allow extra response time."
    ),
    "mixed": (
        "The child mixes speech with AAC/choices — accept either as a complete "
        "answer and offer choices alongside open questions."
    ),
}


class PlannerUnavailableError(RuntimeError):
    """The model-backed planner could not produce a validated reply.

    Raised on gateway/provider errors and on validation-retry exhaustion.
    The orchestrator treats this as a *degraded state*: it ends the session
    with a safe pause script instead of continuing on deterministic text.
    """


@dataclass
class PlannedTurn:
    buddy_text: str
    #: Model-observed skill evidence, validated against SKILL_TAGS with
    #: weights clamped to [0, 1]. Merged (max-wins) with the keyword rubric.
    skill_evidence: dict[SkillTag, float] = field(default_factory=dict)
    model: str = ""
    prompt_tokens: int = 0
    completion_tokens: int = 0


@dataclass(frozen=True)
class PlanContext:
    """Everything the planner may ground on for one turn."""

    state: SpeechBuddyState
    age_band: AgeBand
    functioning_level: str
    locale: str
    nickname_token: str
    scenario_id: str
    scenario_text: str
    targeted_skill: SkillTag
    scaffold: str
    child_text: str
    transcript_window: tuple[str, ...]
    roleplay_turns: int
    max_roleplay_turns: int
    tenant_id: str | None = None
    session_id: str | None = None
    # Red-team G08: governed communication mode (modality support only).
    communication_mode: str = "verbal"


class BuddyPlanner(Protocol):
    async def plan(self, ctx: PlanContext) -> PlannedTurn: ...


# ---------------------------------------------------------------------------
# LLM planner (production).
# ---------------------------------------------------------------------------

_SYSTEM_TEMPLATE = (
    "You are Echo, a warm speech-and-language practice buddy for a child "
    "aged {age_band}. You run short spoken roleplay scenes that practise one "
    "social-communication skill at a time. Rules that always apply:\n"
    "- You speak in {locale}. Your reply is read aloud by TTS: no emoji, no "
    "markdown, no stage directions, no lists.\n"
    "- At most two short sentences plus at most one question. Never exceed "
    "{max_chars} characters.\n"
    "- Never ask for personal information. Never discuss romance, violence, "
    "medicine, or secrets. If the child drifts somewhere unsafe, gently steer "
    "back to the scene.\n"
    "- Call the child only by the nickname \"{nickname}\".\n"
    "- Targeted skill: {skill}. Coaching scaffold: {scaffold}\n"
    "- Scene ({scenario_id}): {scenario_text}\n"
    "- Adaptation: {functioning_directive}\n"
    "{communication_block}"
    "- Stage directive: {state_directive}\n\n"
    "Respond with ONLY a JSON object, no other text:\n"
    '{{"buddyText": "<what you say next>", '
    '"skillEvidence": [{{"skill": "<one of {skills}>", '
    '"weight": <0..1 how clearly the child\'s LAST utterance showed that '
    "skill>}}]}}\n"
    "skillEvidence may be an empty list when the child's utterance shows no "
    "clear evidence. Only score the child's words, never your own."
)


def _build_prompts(ctx: PlanContext) -> tuple[str, str]:
    system = _SYSTEM_TEMPLATE.format(
        age_band=ctx.age_band,
        locale=ctx.locale,
        max_chars=MAX_BUDDY_TEXT_CHARS,
        nickname=ctx.nickname_token,
        skill=ctx.targeted_skill,
        scaffold=ctx.scaffold,
        scenario_id=ctx.scenario_id,
        scenario_text=ctx.scenario_text,
        # HW-09: an unrecognized level falls back to the SUPPORTED directive —
        # an unknown communication context must never be served the least
        # supported (STANDARD) presentation by default.
        functioning_directive=_FUNCTIONING_DIRECTIVES.get(
            ctx.functioning_level, _FUNCTIONING_DIRECTIVES["SUPPORTED"]
        ),
        # G08: AAC/low-verbal modality support; unknown modes read as mixed
        # (choices offered alongside speech), never as a speech demand.
        communication_block=(
            f"- Communication: {directive}\n"
            if (
                directive := _COMMUNICATION_DIRECTIVES.get(
                    ctx.communication_mode, _COMMUNICATION_DIRECTIVES["mixed"]
                )
            )
            else ""
        ),
        state_directive=_STATE_DIRECTIVES.get(
            ctx.state, _STATE_DIRECTIVES["roleplayTurn"]
        ),
        skills=", ".join(SKILL_TAGS),
    )
    window = "\n".join(ctx.transcript_window[-TRANSCRIPT_WINDOW_LINES:])
    user = (
        f"Roleplay turn {ctx.roleplay_turns} of {ctx.max_roleplay_turns}.\n"
        f"Transcript so far:\n{window or '(none — first turn)'}\n\n"
        f"Child's latest utterance: {ctx.child_text or '(silence)'}"
    )
    return system, user


class _PlanValidationError(ValueError):
    def __init__(self, detail: str) -> None:
        super().__init__(detail)
        self.detail = detail


def _parse_planned_turn(content: str | None) -> PlannedTurn:
    if not content or not content.strip():
        raise _PlanValidationError("empty completion")
    text = content.strip()
    start, end = text.find("{"), text.rfind("}")
    if start != -1 and end > start:
        text = text[start : end + 1]
    try:
        data = json.loads(text)
    except (TypeError, ValueError) as exc:
        raise _PlanValidationError(f"reply is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise _PlanValidationError("reply must be a JSON object")
    buddy_text = data.get("buddyText")
    if not isinstance(buddy_text, str) or not buddy_text.strip():
        raise _PlanValidationError('missing/empty "buddyText" string')
    buddy_text = " ".join(buddy_text.split())
    if len(buddy_text) > MAX_BUDDY_TEXT_CHARS:
        raise _PlanValidationError(
            f'"buddyText" exceeds {MAX_BUDDY_TEXT_CHARS} characters'
        )
    evidence: dict[SkillTag, float] = {}
    raw_evidence = data.get("skillEvidence", [])
    if raw_evidence is None:
        raw_evidence = []
    if not isinstance(raw_evidence, list):
        raise _PlanValidationError('"skillEvidence" must be a list')
    for item in raw_evidence:
        if not isinstance(item, dict):
            continue
        skill = item.get("skill")
        weight = item.get("weight")
        if skill in SKILL_TAGS and isinstance(weight, int | float):
            evidence[skill] = max(0.0, min(1.0, float(weight)))
    return PlannedTurn(buddy_text=buddy_text, skill_evidence=evidence)


class LLMBuddyPlanner:
    """Model-backed planner. One validated call, one retry, then raise."""

    def __init__(self, *, model_chain: list[str] | None = None) -> None:
        self._model_chain = list(model_chain or _PLANNER_MODEL_CHAIN)

    async def plan(self, ctx: PlanContext) -> PlannedTurn:
        # Lazy import — tests inject a stand-in module (speech_buddy pattern).
        from ai_svc.services.llm_gateway import generate_completion

        validation_feedback: str | None = None
        for attempt in (1, 2):
            system, user = _build_prompts(ctx)
            if validation_feedback:
                user = (
                    f"{user}\n\nYour previous reply was rejected: "
                    f"{validation_feedback}. Reply again with ONLY the JSON object."
                )
            try:
                completion = await generate_completion(
                    system_prompt=system,
                    user_prompt=user,
                    temperature=0.4,
                    max_tokens=300,
                    model_chain=list(self._model_chain),
                    tenant_id=ctx.tenant_id,
                    response_format={"type": "json_object"},
                )
            except Exception as exc:  # budget cap, every-model-failed, …
                logger.warning(
                    "speech_buddy.planner_gateway_failed session=%s reason=%s",
                    ctx.session_id,
                    type(exc).__name__,
                )
                raise PlannerUnavailableError(gateway_error_reason(exc)) from exc
            try:
                planned = _parse_planned_turn(
                    str(completion.get("content") or "")
                    if isinstance(completion, dict)
                    else None
                )
            except _PlanValidationError as exc:
                validation_feedback = exc.detail
                logger.info(
                    "speech_buddy.planner_invalid session=%s attempt=%s detail=%s",
                    ctx.session_id,
                    attempt,
                    exc.detail[:200],
                )
                continue
            if isinstance(completion, dict):
                planned.model = str(completion.get("model") or "")
                planned.prompt_tokens = int(completion.get("prompt_tokens") or 0)
                planned.completion_tokens = int(completion.get("completion_tokens") or 0)
            return planned
        raise PlannerUnavailableError("validation_retries_exhausted")


# ---------------------------------------------------------------------------
# Deterministic planner (dev/test only — production boot refuses it).
# ---------------------------------------------------------------------------


class DeterministicBuddyPlanner:
    """Offline dev/test double. Forbidden in production and staging."""

    def __init__(self) -> None:
        if _is_production_like():
            raise RuntimeError(
                "DeterministicBuddyPlanner is a dev/test double and is "
                "forbidden when NODE_ENV/ENV is production or staging; set "
                "SPEECH_BUDDY_PLANNER=llm and provision the model key"
            )

    async def plan(self, ctx: PlanContext) -> PlannedTurn:
        nick = ctx.nickname_token
        if not ctx.transcript_window:
            text = (
                f"Hi {nick}! Let's try a quick scene together. "
                f"{ctx.scenario_text} {ctx.scaffold}"
            )
        else:
            snippet = ctx.child_text.strip().split(".")[0][:80]
            text = (
                f'Nice try, {nick}. I heard you say: "{snippet}". '
                f"Try one more sentence — {ctx.scaffold}"
            )
        return PlannedTurn(buddy_text=text, model="deterministic-dev")


def _is_production_like() -> bool:
    return (
        os.environ.get("NODE_ENV") in ("production", "staging")
        or os.environ.get("ENV") in ("production", "staging")
    )


def get_default_planner() -> BuddyPlanner:
    """Resolve the planner from ``SPEECH_BUDDY_PLANNER``.

    ``llm`` → :class:`LLMBuddyPlanner` (the production default);
    ``deterministic`` (dev/test default) → the offline double, which
    refuses to construct in production/staging.
    """
    provider = (os.environ.get("SPEECH_BUDDY_PLANNER") or "").lower()
    if not provider:
        provider = "llm" if _is_production_like() else "deterministic"
    if provider == "llm":
        return LLMBuddyPlanner()
    if provider == "deterministic":
        return DeterministicBuddyPlanner()
    raise RuntimeError(
        f"unknown SPEECH_BUDDY_PLANNER={provider!r}; expected 'llm' or 'deterministic'"
    )


__all__ = [
    "MAX_BUDDY_TEXT_CHARS",
    "BuddyPlanner",
    "DeterministicBuddyPlanner",
    "LLMBuddyPlanner",
    "PlanContext",
    "PlannedTurn",
    "PlannerUnavailableError",
    "get_default_planner",
]
