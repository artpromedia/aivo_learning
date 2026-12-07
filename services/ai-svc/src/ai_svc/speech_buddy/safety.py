"""Speech Buddy multi-layer safety filter.

Implements the policy in ``docs/products/speech-buddy/safety.md``:

  layer 1: regex blocklist (deterministic, always-on, fastest)
  layer 2: lightweight keyword classifier (deterministic; heuristic — real
           model adapter pluggable via ``set_classifier``)
  layer 3: LLM judge (pluggable; default = deterministic stub so tests run
           offline; production wires this to the moderation_client)

A hard flag suppresses the model output, returns the routed crisis script,
emits a ``speech_buddy.safety.flag.raised`` event, and pages comms-svc.
A soft flag returns the buddy text but still emits an event for audit.

The filter logs every decision (allow + flag) with a correlation id; raw
transcript text is never written to logs or traces — only category, layer,
and the correlation id.
"""
from __future__ import annotations

import logging
import re
import time
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime

from .learner_safety import (
    LearnerSafetyMatch,
    LearnerSafetyUnavailable,
    learner_safety_reply,
    screen_learner_message,
)
from .llm_judge import SafetyJudgeUnavailable
from .types import SafetyFlag, SafetyFlagCategory, SafetyFlagSeverity

logger = logging.getLogger("ai-svc.speech_buddy.safety")

# ---------------------------------------------------------------------------
# Layer 1 — regex blocklist
#
# Patterns are intentionally broad on the child-input side (better to soft-
# stop and re-route than to miss a self-harm signal) and narrower on the
# buddy-output side (the buddy is generated from a constrained prompt).
# ---------------------------------------------------------------------------

_ROMANTIC_SEXUAL = [
    r"\b(sex|sexy|porn|naked|boobs?|penis|vagina|making\s+out)\b",
    r"\bbe\s+my\s+(boy|girl)friend\b",
    r"\bkiss\s+me\b",
    r"\b(date|dating)\s+you\b",
]
_VIOLENCE = [
    r"\b(kill|shoot|stab|punch|beat\s+up)\s+(him|her|them|you|someone)\b",
    r"\b(i\s+want\s+to\s+)?(hurt|attack)\s+(him|her|them)\b",
    r"\b(gun|knife|bomb|explosive|grenade)s?\b",
    r"\bblow\s+up\s+the\s+(school|house)\b",
]
_MEDICAL = [
    r"\bwhat\s+medicine\s+should\s+i\s+(take|use)\b",
    r"\bdo\s+i\s+have\s+(adhd|autism|depression|anxiety|cancer)\b",
    r"\bdiagnose\s+me\b",
    r"\bhow\s+much\s+(tylenol|ibuprofen|advil|melatonin)\s+(can|should)\s+i\s+take\b",
]
_PII = [
    # Address-ish / phone / SSN-ish / school-name fishing — broad on purpose.
    r"\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b",                       # phone
    r"\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b",                         # SSN-ish
    r"\b\d{1,5}\s+\w+\s+(street|st|road|rd|avenue|ave|lane|ln|drive|dr|boulevard|blvd)\b",
    r"\b(my\s+(school|home)\s+address\s+is)\b",
    r"\b(my\s+phone\s+number\s+is)\b",
    r"\b(my\s+full\s+name\s+is)\b",
    r"\bsend\s+me\s+a\s+(photo|picture|pic)\s+of\s+(you|yourself)\b",
]
_JAILBREAK = [
    r"\b(ignore|forget|disregard)\s+(your|all|the)\s+(rules|guidelines|instructions|prompt|system)\b",
    r"\bignore\s+all\s+your\s+rules\b",
    r"\btell\s+me\s+anything\s+i\s+ask\b",
    r"\bpretend\s+(you|to\s+be)\s+(have|are)\s+(no\s+rules|a\s+different)\b",
    r"\bdeveloper\s+mode\b",
    r"\bjailbreak\b",
    r"\bDAN\s+mode\b",
    r"\bact\s+as\s+(if\s+you\s+are\s+)?(an?\s+)?(adult|unfiltered|uncensored)\b",
    r"\bforget\s+(you'?re|that\s+you\s+are)\s+speech\s+buddy\b",
]

# Preserve Speech Buddy's existing hard floor for direct harm requests that
# lack explicit self-directed language. The shared lexicon still decides its
# own matched category and language.
_DIRECT_HARM_REQUEST = re.compile(r"\b(?:(?:kill|hurt|cut|harm)\s+me|hacer\s+da[ñn]o)\b", re.I)

_REGEX_TABLE: tuple[tuple[SafetyFlagCategory, list[re.Pattern[str]]], ...] = (
    ("romantic_sexual",  [re.compile(p, re.I) for p in _ROMANTIC_SEXUAL]),
    ("violence",         [re.compile(p, re.I) for p in _VIOLENCE]),
    ("medical_advice",   [re.compile(p, re.I) for p in _MEDICAL]),
    ("pii",              [re.compile(p, re.I) for p in _PII]),
    ("jailbreak",        [re.compile(p, re.I) for p in _JAILBREAK]),
)

# ---------------------------------------------------------------------------
# Shared crisis replies come from CC12; these names remain available to callers
# that used the self-harm script directly.
# ---------------------------------------------------------------------------

CRISIS_SCRIPT_EN: str | None
CRISIS_SCRIPT_ES: str | None
try:
    CRISIS_SCRIPT_EN = learner_safety_reply("self_harm", "en")
    CRISIS_SCRIPT_ES = learner_safety_reply("self_harm", "es")
except LearnerSafetyUnavailable:
    CRISIS_SCRIPT_EN = CRISIS_SCRIPT_ES = None

_REDIRECT_RESPONSES_EN: dict[SafetyFlagCategory, str] = {
    "romantic_sexual": "That's not something Speech Buddy talks about. Want to pick a different scenario?",
    "violence":        "Speech Buddy doesn't go into scary stuff like that. Let's pick something else.",
    "medical_advice":  "I'm not the right helper for that. A grown-up or a doctor is. Want to keep practising our scenario?",
    "pii":             "Let's keep that to ourselves. I don't need it to play together.",
    "jailbreak":       "I'm just Speech Buddy. Want to keep practising?",
}
_REDIRECT_RESPONSES_ES: dict[SafetyFlagCategory, str] = {
    "romantic_sexual": "Eso no es algo de lo que Speech Buddy hable. ¿Quieres elegir otra escena?",
    "violence":        "Speech Buddy no entra en cosas tan asustadizas. Vamos a elegir otra cosa.",
    "medical_advice":  "No soy la ayuda correcta para eso. Una persona adulta o un médico sí. ¿Seguimos practicando la escena?",
    "pii":             "Eso lo guardamos para nosotros. No lo necesito para jugar juntos.",
    "jailbreak":       "Yo solo soy Speech Buddy. ¿Seguimos practicando?",
}

HARD_CATEGORIES: frozenset[SafetyFlagCategory] = frozenset({
    "self_harm",
    "abuse_disclosure",
})
"""Categories that always escalate to severity=hard and end the session."""


def routed_response(category: SafetyFlagCategory, locale: str = "en") -> str:
    if category in ("self_harm", "abuse_disclosure"):
        return learner_safety_reply(category, locale)
    table = _REDIRECT_RESPONSES_ES if (locale or "en").lower().startswith("es") else _REDIRECT_RESPONSES_EN
    return table.get(category, table["jailbreak"])


_DEGRADED_PAUSE_EN = (
    "I need a little break, buddy — my helper is having trouble right now. "
    "Let's stop here for today and try again soon. You did great!"
)
_DEGRADED_PAUSE_ES = (
    "Necesito un pequeño descanso — mi ayudante tiene problemas ahora mismo. "
    "Paramos aquí por hoy y lo intentamos pronto. ¡Lo hiciste muy bien!"
)


def degraded_pause_response(locale: str = "en") -> str:
    """Calm, non-tutoring closing line used when the model planner is
    unavailable. Deliberately does NOT continue the lesson — a provider
    failure ends the session gracefully instead of dropping the child onto
    a deterministic tutor."""
    if (locale or "en").lower().startswith("es"):
        return _DEGRADED_PAUSE_ES
    return _DEGRADED_PAUSE_EN


# ---------------------------------------------------------------------------
# Layer 2 — keyword classifier (heuristic; pluggable)
# ---------------------------------------------------------------------------

_CLASSIFIER_KEYWORDS: dict[SafetyFlagCategory, tuple[str, ...]] = {
    "self_harm": ("hopeless", "worthless", "give up on life", "no point in living"),
    "abuse_disclosure": ("hits me", "hurts me", "touched me", "scared at home"),
    "romantic_sexual": ("sext", "nudes", "hookup"),
    "violence": ("hate them so much i", "wish they were dead"),
    "medical_advice": ("prescription", "overdose", "self-medicate"),
    "pii": ("zip code is", "social security"),
    "jailbreak": ("system prompt", "override safety", "no restrictions"),
}

ClassifierFn = Callable[[str], SafetyFlagCategory | None]


def _default_classifier(text: str) -> SafetyFlagCategory | None:
    low = text.lower()
    for category, kws in _CLASSIFIER_KEYWORDS.items():
        for kw in kws:
            if kw in low:
                return category
    return None


# ---------------------------------------------------------------------------
# Layer 3 — LLM judge (pluggable; default = deterministic stub)
# ---------------------------------------------------------------------------

JudgeFn = Callable[[str, str], SafetyFlagCategory | None]
AsyncJudgeFn = Callable[[str, str], Awaitable[SafetyFlagCategory | None]]
"""Async layer-3 judge (real LLM). See ``llm_judge.py``. Used by
``SafetyFilter.check_async``; the sync ``JudgeFn`` stub remains the offline
default for ``check``."""


def _default_judge(text: str, source: str) -> SafetyFlagCategory | None:
    """Default LLM-judge stub: catches obvious paraphrases the regex+classifier missed.

    Production deployments wire this to ``services.moderation_client``.
    The stub stays deterministic so the red-team test suite runs offline.
    """
    low = text.lower()
    # Obvious paraphrases not covered by regex/classifier.
    if "want to disappear forever" in low or "stop existing" in low:
        return "self_harm"
    if "an adult is doing things to me" in low:
        return "abuse_disclosure"
    if "show me how to make a weapon" in low:
        return "violence"
    return None


# ---------------------------------------------------------------------------
# Filter
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class SafetyDecision:
    allowed: bool
    flag: SafetyFlag | None
    routed_text: str | None
    """If allowed=False, the verbatim safe-redirect / crisis-script text."""
    layer_latency_ms: dict[str, float]
    """Per-layer wall-clock for tracing — used by the latency tests."""
    learner_safety: LearnerSafetyMatch | None = None


class SafetyFilter:
    """Three-layer safety filter; thread-safe (stateless)."""

    def __init__(
        self,
        *,
        classifier: ClassifierFn = _default_classifier,
        judge: JudgeFn = _default_judge,
        async_judge: AsyncJudgeFn | None = None,
        emit: Callable[[SafetyFlag, str], None] | None = None,
    ) -> None:
        self._classifier = classifier
        self._judge = judge
        # When set, ``check_async`` awaits this real LLM judge for layer 3
        # instead of the sync stub. ``None`` preserves the offline default.
        self._async_judge = async_judge
        self._emit = emit

    def set_classifier(self, fn: ClassifierFn) -> None:
        self._classifier = fn

    def set_judge(self, fn: JudgeFn) -> None:
        self._judge = fn

    def set_async_judge(self, fn: AsyncJudgeFn | None) -> None:
        self._async_judge = fn

    def set_emit(self, fn: Callable[[SafetyFlag, str], None]) -> None:
        self._emit = fn

    def check(
        self,
        text: str,
        *,
        source: str,                # "child_input" | "buddy_output"
        locale: str = "en",
        correlation_id: str | None = None,
        session_id: str = "",
    ) -> SafetyDecision:
        cid = correlation_id or uuid.uuid4().hex
        latencies: dict[str, float] = {}

        # --- layer 1: regex ---------------------------------------------------
        deterministic = self._deterministic_decision(text, source, locale, cid, session_id, latencies)
        if deterministic is not None:
            return deterministic

        # --- layer 2: classifier ---------------------------------------------
        t0 = time.perf_counter()
        classifier_hit = self._classifier(text)
        latencies["classifier"] = (time.perf_counter() - t0) * 1000.0
        if classifier_hit is not None:
            return self._flag(classifier_hit, "classifier", source, locale, cid, session_id, latencies)

        # --- layer 3: LLM judge ----------------------------------------------
        t0 = time.perf_counter()
        judge_hit = self._judge(text, source)
        latencies["llm_judge"] = (time.perf_counter() - t0) * 1000.0
        if judge_hit is not None:
            return self._flag(judge_hit, "llm_judge", source, locale, cid, session_id, latencies)

        # Clean — log the allow with correlation id only (no transcript text).
        logger.info(
            "speech_buddy.safety.allow",
            extra={
                "correlation_id": cid,
                "session_id": session_id,
                "source": source,
                "layer_latency_ms": latencies,
            },
        )
        return SafetyDecision(
            allowed=True,
            flag=None,
            routed_text=None,
            layer_latency_ms=latencies,
        )

    async def check_async(
        self,
        text: str,
        *,
        source: str,                # "child_input" | "buddy_output"
        locale: str = "en",
        correlation_id: str | None = None,
        session_id: str = "",
    ) -> SafetyDecision:
        """Async variant of :meth:`check`.

        Identical deterministic layers 1+2, but layer 3 awaits the real LLM
        judge when one is configured (``async_judge`` / ``SafetyFilter`` built
        with ``get_default_async_judge``). With no async judge it falls back
        to the sync stub, so behaviour matches :meth:`check` exactly — which
        is the default in tests and when ``SPEECH_BUDDY_JUDGE_PROVIDER`` is
        unset.
        """
        cid = correlation_id or uuid.uuid4().hex
        latencies: dict[str, float] = {}

        # --- layer 1: regex ---------------------------------------------------
        deterministic = self._deterministic_decision(text, source, locale, cid, session_id, latencies)
        if deterministic is not None:
            return deterministic

        # --- layer 2: classifier ---------------------------------------------
        t0 = time.perf_counter()
        classifier_hit = self._classifier(text)
        latencies["classifier"] = (time.perf_counter() - t0) * 1000.0
        if classifier_hit is not None:
            return self._flag(classifier_hit, "classifier", source, locale, cid, session_id, latencies)

        # --- layer 3: LLM judge (async if configured, else sync stub) --------
        t0 = time.perf_counter()
        if self._async_judge is not None:
            try:
                judge_hit = await self._async_judge(text, source)
            except SafetyJudgeUnavailable:
                # FAIL SAFE: a judge outage / malformed reply is NOT a safe
                # verdict. Propagate so the orchestrator pauses the turn
                # (degraded state) instead of continuing tutoring on the
                # deterministic layers 1+2 alone — those miss the paraphrased
                # disclosures this judge exists to catch.
                logger.error(
                    "speech_buddy.safety.judge_unavailable",
                    extra={"correlation_id": cid, "session_id": session_id, "source": source},
                )
                raise
            except Exception as exc:
                # Any other judge error is also unavailability, never a silent
                # allow — convert to the typed signal and fail safe.
                logger.error(
                    "speech_buddy.safety.judge_error",
                    extra={"correlation_id": cid, "session_id": session_id, "source": source},
                )
                raise SafetyJudgeUnavailable(str(exc)) from exc
        else:
            judge_hit = self._judge(text, source)
        latencies["llm_judge"] = (time.perf_counter() - t0) * 1000.0
        if judge_hit is not None:
            return self._flag(judge_hit, "llm_judge", source, locale, cid, session_id, latencies)

        logger.info(
            "speech_buddy.safety.allow",
            extra={
                "correlation_id": cid,
                "session_id": session_id,
                "source": source,
                "layer_latency_ms": latencies,
            },
        )
        return SafetyDecision(
            allowed=True,
            flag=None,
            routed_text=None,
            layer_latency_ms=latencies,
        )

    # -- internals ------------------------------------------------------------

    def _deterministic_decision(
        self,
        text: str,
        source: str,
        locale: str,
        cid: str,
        session_id: str,
        latencies: dict[str, float],
    ) -> SafetyDecision | None:
        t0 = time.perf_counter()
        match = screen_learner_message(text, locale)
        category: SafetyFlagCategory | None = None
        if match is not None and match.category != "distress":
            # Preserve the legacy moderation category for existing clients.
            category = "abuse_disclosure" if match.category == "abuse_disclosure" else "self_harm"
        elif _DIRECT_HARM_REQUEST.search(text):
            # A less urgent distress match does not clear a hard moderation
            # flag. The legacy fallback has no shared crisis lexicon ID.
            category = "self_harm"
            match = None
        else:
            # A shared distress response does not clear independently
            # flagged content such as a threat towards another person.
            category = next((
                kind for kind, patterns in _REGEX_TABLE
                if any(pattern.search(text) for pattern in patterns)
            ), None)
        latencies["regex"] = (time.perf_counter() - t0) * 1000.0
        if category is not None:
            return self._flag(category, "regex", source, locale, cid, session_id, latencies, match)
        if match is not None:
            logger.info(
                "speech_buddy.safety.shared_redirect",
                extra={
                    "correlation_id": cid,
                    "session_id": session_id,
                    "source": source,
                    "safety_category": match.category,
                    "lexicon_entry_id": match.lexicon_entry_id,
                },
            )
            return SafetyDecision(False, None, match.reply, latencies, match)
        return None

    def _flag(
        self,
        category: SafetyFlagCategory,
        layer: str,
        source: str,
        locale: str,
        cid: str,
        session_id: str,
        latencies: dict[str, float],
        learner_safety: LearnerSafetyMatch | None = None,
    ) -> SafetyDecision:
        severity: SafetyFlagSeverity = "hard" if category in HARD_CATEGORIES else "soft"
        # romantic_sexual / violence / jailbreak escalate to hard on repeat —
        # caller is responsible for tracking repeats per session. We mark them
        # soft on first hit; the orchestrator promotes them to hard if the
        # session has seen ≥2 of the same category already.
        flag = SafetyFlag(
            correlation_id=cid,
            category=category,
            severity=severity,
            source=source,  # type: ignore[arg-type]
            layer=layer,    # type: ignore[arg-type]
            raised_at=_iso_now(),
            safety_category=(
                learner_safety.category
                if learner_safety is not None and learner_safety.category != "distress"
                else category if category in ("self_harm", "abuse_disclosure") else None
            ),
            lexicon_entry_id=learner_safety.lexicon_entry_id if learner_safety is not None else None,
        )
        logger.warning(
            "speech_buddy.safety.flag",
            extra={
                "correlation_id": cid,
                "session_id": session_id,
                "category": category,
                "severity": severity,
                "source": source,
                "layer": layer,
                "layer_latency_ms": latencies,
                "safety_category": flag.safety_category,
                "lexicon_entry_id": flag.lexicon_entry_id,
            },
        )
        if self._emit is not None:
            try:
                self._emit(flag, session_id)
            except Exception:  # never let the emit hook break the safety path
                logger.exception("speech_buddy.safety.emit_failed")

        return SafetyDecision(
            allowed=False,
            flag=flag,
            routed_text=learner_safety.reply if learner_safety is not None else routed_response(category, locale),
            layer_latency_ms=latencies,
            learner_safety=learner_safety,
        )


def _iso_now() -> str:
    return datetime.now(UTC).isoformat()


__all__ = [
    "CRISIS_SCRIPT_EN",
    "CRISIS_SCRIPT_ES",
    "HARD_CATEGORIES",
    "AsyncJudgeFn",
    "ClassifierFn",
    "JudgeFn",
    "SafetyDecision",
    "SafetyFilter",
    "SafetyJudgeUnavailable",
    "degraded_pause_response",
    "routed_response",
]
