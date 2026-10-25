"""Learner context for the gateway application contract (B08).

SERVING_GUARDRAILS.md §4: every learner-bound call to model-serving-svc
carries ``curriculumScope`` (subject, gradeBand, language, jurisdiction,
curriculum), the ``curriculumReferences`` fetched for it from curriculum-svc,
and ``knownIdentifiers`` the response must never contain.

A learner-bound route builds one :class:`LearnerAIContext` after its consent
check and binds it for the request (:func:`bind_learner_context`), so the
gateway and the nested callers (agent loop, homework adapter, OCR) see the
same context without each threading it through.
"""

from __future__ import annotations

import contextvars
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any

from ..routing.taxonomy import normalize_grade_band

DEFAULT_JURISDICTION = "US"
MAX_KNOWN_IDENTIFIERS = 32
MAX_IDENTIFIER_CHARS = 200

#: brain_context / governed-context keys whose values identify a person.
_NAME_KEYS = (
    "learner_name",
    "learner_display_name",
    "display_name",
    "displayName",
    "preferred_name",
    "preferredName",
    "first_name",
    "firstName",
    "last_name",
    "lastName",
    "full_name",
    "nickname",
)
_EMAIL_KEYS = (
    "guardian_emails",
    "guardianEmails",
    "guardian_email",
    "guardianEmail",
    "parent_email",
    "parentEmail",
    "parent_emails",
)
#: Generic keys trusted only inside a nested person object (a top-level
#: ``name`` is as likely the tutor's or the lesson's).
_NESTED_PERSON_KEYS = ("name", "email", "phone")
_ID_KEYS = ("learner_id", "learnerId", "student_id", "studentId", "external_id", "sis_id")
_NESTED_KEYS = ("learner", "profile", "guardian", "guardians", "parent", "parents")

_GRADE_BAND_WIRE = {"k-2": "K-2", "3-5": "3-5", "6-8": "6-8", "9-12": "9-12"}
_SUBJECT_ALIASES = {
    "mathematics": "math",
    "maths": "math",
    "english": "ela",
    "reading": "ela",
    "writing": "ela",
    "english_language_arts": "ela",
}


@dataclass(frozen=True)
class LearnerAIContext:
    learner_id: str
    subject: str | None = None
    grade_band: str | None = None
    language: str | None = None
    jurisdiction: str | None = None
    curriculum: str | None = None
    known_identifiers: tuple[str, ...] = ()
    standard_codes: tuple[str, ...] = ()
    skill_id: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)

    def curriculum_scope(self) -> dict[str, str]:
        """The wire ``curriculumScope``; missing dimensions are omitted (an
        incomplete scope is answered ``ai.unsupported_scope`` by the gateway
        caller, never sent half-empty)."""
        # ``curriculum`` is sent only when the context names one: curriculum-svc
        # fills in the registered curriculum for the scope, and the gateway is
        # handed the provider's scope unchanged.
        scope = {
            "subject": self.subject,
            "gradeBand": self.grade_band,
            "language": self.language,
            "jurisdiction": self.jurisdiction or DEFAULT_JURISDICTION,
            "curriculum": self.curriculum,
        }
        return {k: v for k, v in scope.items() if v}

    def scope_complete(self) -> bool:
        return bool(self.subject and self.grade_band and self.language)


_CURRENT: contextvars.ContextVar[LearnerAIContext | None] = contextvars.ContextVar(
    "aivo_learner_ai_context", default=None
)


def bind_learner_context(ctx: LearnerAIContext | None) -> contextvars.Token:
    return _CURRENT.set(ctx)


def current_learner_context() -> LearnerAIContext | None:
    return _CURRENT.get()


def reset_learner_context(token: contextvars.Token) -> None:
    _CURRENT.reset(token)


def wire_grade_band(value: Any) -> str | None:
    band = normalize_grade_band(value)
    return _GRADE_BAND_WIRE.get(band) if band else None


def normalize_subject(value: Any) -> str | None:
    if not value:
        return None
    text = str(value).strip().lower().replace(" ", "_").replace("-", "_")
    return _SUBJECT_ALIASES.get(text, text) or None


def language_of(locale: Any) -> str | None:
    if not locale:
        return None
    head = re.split(r"[-_]", str(locale).strip())[0].lower()
    return head if head.isalpha() and 2 <= len(head) <= 3 else None


def _strings(value: Any) -> Iterable[str]:
    if isinstance(value, str):
        yield value
    elif isinstance(value, (list, tuple, set)):
        for item in value:
            if isinstance(item, str):
                yield item


def known_identifiers_from(*sources: Mapping[str, Any] | None, learner_id: str | None = None) -> tuple[str, ...]:
    """Identifier values found in the request context (names, guardian
    emails, ids). Scan input for the gateway only; never logged."""
    found: list[str] = []

    def add(value: str) -> None:
        text = value.strip()
        if len(text) >= 2 and text not in found:
            found.append(text[:MAX_IDENTIFIER_CHARS])

    def walk(source: Mapping[str, Any], depth: int, nested: bool) -> None:
        keys = (*_NAME_KEYS, *_EMAIL_KEYS, *_ID_KEYS, *(_NESTED_PERSON_KEYS if nested else ()))
        for key in keys:
            for value in _strings(source.get(key)):
                add(value)
        if depth > 0:
            for key in _NESTED_KEYS:
                child = source.get(key)
                items = child if isinstance(child, list) else [child]
                for item in items:
                    if isinstance(item, Mapping):
                        walk(item, depth - 1, True)

    if learner_id:
        add(str(learner_id))
    for source in sources:
        if isinstance(source, Mapping):
            walk(source, 1, False)
    return tuple(found[:MAX_KNOWN_IDENTIFIERS])


def _standard_codes(*contexts: Any) -> tuple[str, ...]:
    codes: list[str] = []
    for context in contexts:
        if not isinstance(context, Mapping):
            continue
        for code in context.get("standards") or []:
            if isinstance(code, str) and code and code not in codes:
                codes.append(code)
        for objective in context.get("objectives") or []:
            if isinstance(objective, Mapping):
                for code in objective.get("standardCodes") or []:
                    if isinstance(code, str) and code and code not in codes:
                        codes.append(code)
    return tuple(codes[:12])


def _framework(instructional_context: Mapping[str, Any] | None, brain_context: Mapping[str, Any]) -> str | None:
    objective = (instructional_context or {}).get("classObjective") or {}
    framework = objective.get("curriculumFramework") if isinstance(objective, Mapping) else None
    framework = framework or brain_context.get("curriculum_framework") or brain_context.get("curriculum")
    return str(framework).strip().lower() if isinstance(framework, str) and framework.strip() else None


def _jurisdiction(framework: str | None, brain_context: Mapping[str, Any]) -> str | None:
    explicit = brain_context.get("jurisdiction")
    if isinstance(explicit, str) and explicit.strip():
        return explicit.strip().upper()
    if framework and framework.startswith("us-"):
        return "US"
    return None


def build_learner_context(
    *,
    learner_id: str,
    brain_context: Mapping[str, Any] | None = None,
    instructional_context: Mapping[str, Any] | None = None,
    subject: str | None = None,
    grade: Any = None,
    locale: str | None = None,
    skill_id: str | None = None,
    extra_identifier_sources: Iterable[Mapping[str, Any] | None] = (),
) -> LearnerAIContext:
    """Derive the scope and identifiers from what the route already holds.

    Subject: explicit, else the instructional context's canonical subject /
    area, else brain_context ``subject``. Grade band: explicit, else the
    instructional context's delivery band / curriculum target grade, else the
    brain_context grade keys. Language: the locale's primary subtag, else
    brain_context ``language``/``locale``, else ``en``.
    """
    bc: Mapping[str, Any] = brain_context or {}
    ic: Mapping[str, Any] = instructional_context or {}
    operational = ic.get("operational") if isinstance(ic.get("operational"), Mapping) else {}
    objective = ic.get("classObjective") if isinstance(ic.get("classObjective"), Mapping) else {}

    resolved_subject = normalize_subject(
        subject or ic.get("subjectCanonical") or ic.get("area") or bc.get("subject")
    )
    grade_candidates = [
        grade,
        operational.get("deliveryBand"),
        objective.get("targetCurriculumGrade"),
        objective.get("enrolledGrade"),
        *(bc.get(k) for k in ("grade", "grade_level", "gradeLevel", "grade_band", "gradeBand")),
    ]
    grade_band = next((b for b in (wire_grade_band(c) for c in grade_candidates) if b), None)
    language = (
        language_of(locale)
        or language_of(bc.get("language"))
        or language_of(bc.get("locale"))
        or "en"
    )
    framework = _framework(ic, bc)
    return LearnerAIContext(
        learner_id=learner_id,
        subject=resolved_subject,
        grade_band=grade_band,
        language=language,
        jurisdiction=_jurisdiction(framework, bc),
        curriculum=framework,
        known_identifiers=known_identifiers_from(
            bc, *extra_identifier_sources, learner_id=learner_id
        ),
        standard_codes=_standard_codes(bc.get("curriculum_context"), bc),
        skill_id=skill_id or (str(bc["skill_id"]) if bc.get("skill_id") else None),
    )
