"""Signal builders: from a route's request to typed RoutingSignals and a
RoutingContext, so routes stay thin and no learner identity ever enters a
decision (only the opaque platform ids the receipt / review queue already
carry travel beside it)."""

from __future__ import annotations

import re
from typing import Any

from .orchestrator import RoutingContext
from .taxonomy import RoutingSignals, normalize_grade_band, tutor_key_from_sku

#: brain_context keys routes already receive from tutor-svc / learning-svc.
_GRADE_KEYS = ("grade", "grade_level", "gradeLevel", "grade_band", "gradeBand")


def _grade(brain_context: dict[str, Any], *extra: Any) -> str | None:
    for candidate in extra:
        band = normalize_grade_band(candidate)
        if band:
            return band
    for key in _GRADE_KEYS:
        band = normalize_grade_band(brain_context.get(key))
        if band:
            return band
    return normalize_grade_band(
        brain_context.get("delivery_level")
        or (brain_context.get("access_plan") or {}).get("delivery_level")
    )


def _journey(brain_context: dict[str, Any]) -> tuple[str, str]:
    return (
        str(brain_context.get("tenancy_kind") or brain_context.get("journey") or "other"),
        str(brain_context.get("surface") or brain_context.get("client_surface") or "other"),
    )


def _curriculum_refs(context: dict[str, Any] | None) -> frozenset[str]:
    if not isinstance(context, dict):
        return frozenset()
    refs: set[str] = {str(c) for c in (context.get("standards") or []) if c}
    for objective in context.get("objectives") or []:
        if isinstance(objective, dict):
            refs.update(str(c) for c in (objective.get("standardCodes") or []) if c)
    for skills in (
        (context.get("subjects") or {}).values()
        if isinstance(context.get("subjects"), dict)
        else []
    ):
        for skill in skills or []:
            if isinstance(skill, dict) and skill.get("id"):
                refs.add(str(skill["id"]))
    return frozenset(refs)


def _accessibility(brain_context: dict[str, Any], functioning_level: str) -> bool:
    return bool(brain_context.get("active_accommodations")) or functioning_level in (
        "LOW_VERBAL",
        "NON_VERBAL",
        "PRE_SYMBOLIC",
    )


def for_tutor_chat(
    *,
    tutor_sku: str,
    brain_context: dict[str, Any],
    messages: list[dict[str, Any]],
    functioning_level: str,
    locale: str | None,
    attempts_on_current_topic: int,
    mastery_trend: str | None,
    current_mastery: float | None,
    learner_id: str | None,
    delivery_level: str,
) -> RoutingContext:
    tutor_key = tutor_key_from_sku(tutor_sku)
    from .taxonomy import TUTOR_SUBJECT

    last = next((m for m in reversed(messages) if m.get("role") == "user"), None)
    tenancy, surface = _journey(brain_context)
    signals = RoutingSignals(
        task_type="tutor_conversation",
        tutor_key=tutor_key,
        subject=TUTOR_SUBJECT.get(tutor_key or ""),
        grade_band=_grade(brain_context),
        functioning_level=functioning_level,
        tenancy_kind=tenancy,
        surface=surface,
        locale=locale,
        learner_message_chars=len(str(last.get("content") or "")) if last else 0,
        turn_count=sum(1 for m in messages if m.get("role") == "user"),
        repeated_failure_count=max(0, int(attempts_on_current_topic or 0)),
        prior_low_confidence=bool(brain_context.get("prior_low_confidence")),
        curriculum_conflict_unresolved=bool(brain_context.get("curriculum_conflict_unresolved")),
        accessibility_needs=_accessibility(brain_context, functioning_level),
        latency_sensitive=True,
        mastery_trend=mastery_trend,
        current_mastery=current_mastery,
    )
    return RoutingContext(
        signals=signals,
        delivery_level=delivery_level,
        curriculum_refs=_curriculum_refs(brain_context.get("curriculum_context")),
        expected_answer=(brain_context.get("current_problem") or {}).get("expected_answer")
        if isinstance(brain_context.get("current_problem"), dict)
        else None,
        learner_ref=learner_id,
        session_id=brain_context.get("session_id"),
        tutor_sku=tutor_sku,
        sensory_profile=brain_context.get("sensory_profile"),
        accommodations=brain_context.get("active_accommodations"),
        access_plan=brain_context.get("access_plan"),
    )


def for_content_generation(
    *,
    subject: str,
    grade_target: str,
    delivery_level: str,
    functioning_level: str,
    content_type: str,
    brain_context: dict[str, Any],
    curriculum_context: dict[str, Any] | None,
    attempts_on_current_topic: int,
    mastery_trend: str | None,
    current_mastery: float | None,
) -> RoutingContext:
    kind = (content_type or "LESSON").upper()
    task = (
        "practice_generation"
        if kind in ("PRACTICE", "QUIZ", "EXERCISE", "WORKSHEET")
        else "lesson_delivery"
    )
    tenancy, surface = _journey(brain_context)
    subject_key = subject.strip().lower().replace(" ", "_")
    signals = RoutingSignals(
        task_type=task,
        subject=subject_key,
        grade_band=_grade(brain_context, grade_target),
        functioning_level=functioning_level,
        tenancy_kind=tenancy,
        surface=surface,
        repeated_failure_count=max(0, int(attempts_on_current_topic or 0)),
        curriculum_conflict_unresolved=bool(
            (curriculum_context or {}).get("fallbackUsed")
            or (curriculum_context or {}).get("degradationReason")
        )
        if isinstance(curriculum_context, dict)
        else False,
        accessibility_needs=_accessibility(brain_context, functioning_level),
        latency_sensitive=False,
        structured_output=True,
        mastery_trend=mastery_trend,
        current_mastery=current_mastery,
    )
    return RoutingContext(
        signals=signals,
        delivery_level=delivery_level,
        curriculum_refs=_curriculum_refs(curriculum_context),
        learner_ref=brain_context.get("learner_id"),
        session_id=brain_context.get("session_id"),
        sensory_profile=brain_context.get("sensory_profile"),
        accommodations=brain_context.get("active_accommodations"),
        access_plan=brain_context.get("access_plan"),
    )


def for_homework_chat(
    *,
    tutor_sku: str,
    brain_context: dict[str, Any],
    homework_context: dict[str, Any],
    messages: list[dict[str, Any]],
    functioning_level: str,
    locale: str | None,
    learner_id: str | None,
    delivery_level: str,
) -> RoutingContext:
    ctx = for_tutor_chat(
        tutor_sku=tutor_sku,
        brain_context=brain_context,
        messages=messages,
        functioning_level=functioning_level,
        locale=locale,
        # BX07: the server-tracked hint count on the current problem is the
        # repeated-failure signal when the caller sends no explicit attempts.
        attempts_on_current_topic=_non_negative_int(
            homework_context.get("attempts") or homework_context.get("hint_count")
        ),
        mastery_trend=None,
        current_mastery=None,
        learner_id=learner_id,
        delivery_level=delivery_level,
    )
    ctx.signals = ctx.signals.model_copy(update={"task_type": "hint"})
    ctx.expected_answer = routed_leakage_key(homework_context)
    # C2: homework chat owns its reply contract — the coaching action schema,
    # not the generic hint family's. The routed schema stage checks the same
    # schema the route validates again against the trusted turn context.
    from ..services.homework_coaching import COACHING_ACTION_SCHEMA, schema_stage_validator

    ctx.use_family_contract = False
    ctx.response_schema = COACHING_ACTION_SCHEMA
    ctx.response_validator = schema_stage_validator()
    return ctx


def for_homework_solution(
    *,
    tutor_sku: str,
    brain_context: dict[str, Any],
    functioning_level: str,
    locale: str | None,
    learner_id: str | None,
    delivery_level: str,
    response_schema: dict[str, Any],
    response_validator: Any,
) -> RoutingContext:
    """CR-F: the routing context of an authorized solution reveal.

    A worked solution is a ``multi_step_reasoning`` task, not a ``hint``: the
    hint task's ``answer_leakage`` stage exists to keep the final answer OUT
    of a reply, and this action exists to show it. So no key is handed to the
    routed pipeline here (``expected_answer`` stays None), while every other
    stage — schema, reading level, age appropriateness, policy, safety
    escalation, PII and exact arithmetic — runs as for any learner-facing
    answer. The caller owns the reply contract (the solution schema)."""
    ctx = for_tutor_chat(
        tutor_sku=tutor_sku,
        brain_context=brain_context,
        messages=[],
        functioning_level=functioning_level,
        locale=locale,
        attempts_on_current_topic=0,
        mastery_trend=None,
        current_mastery=None,
        learner_id=learner_id,
        delivery_level=delivery_level,
    )
    ctx.signals = ctx.signals.model_copy(
        update={"task_type": "multi_step_reasoning", "structured_output": True}
    )
    ctx.expected_answer = None
    ctx.use_family_contract = False
    ctx.response_schema = response_schema
    ctx.response_validator = response_validator
    return ctx


# Keys the routed answer_leakage stage (a whole-word substring match with no
# choice mapping and no assertion check) cannot judge: an innocent hint
# contains them anyway ("a good first step", "Step 1", "yes, let's look").
_ROUTED_WEAK_KEYS = frozenset(
    {"yes", "no", "true", "false", "right", "wrong", "none", "all", "both", "neither"}
)
_CHOICE_LETTER_RE = re.compile(r"\(?\s*([A-Fa-f])\s*[).]?")


def routed_leakage_key(homework_context: dict[str, Any]) -> str | None:
    """The key handed to the routed ``answer_leakage`` stage, or None.

    The full answer-withholding validator in routes/homework.py always gets
    the raw key (it maps letters through ``current_choices`` and asks for an
    assertion on weak keys). The routed stage only substring-matches, so a
    bare choice letter is swapped for its option text (or dropped when the
    option is unknown), and weak keys — one character, or yes/no-style words
    — are not handed over at all. Otherwise every harmless hint would fail
    the stage and burn the routed chain on each turn."""
    key = homework_expected_answer(homework_context)
    if key is None:
        return None
    letter = _CHOICE_LETTER_RE.fullmatch(key)
    if letter:
        choices = homework_context.get("current_choices")
        idx = ord(letter.group(1).upper()) - ord("A")
        if not isinstance(choices, list) or not 0 <= idx < len(choices):
            return None
        key = _clean_key(choices[idx])
        if key is None:
            return None
    compact = re.sub(r"[\s.,!?;:'\"()]+", "", key.lower())
    if len(compact) < 2 or key.strip().lower().rstrip(".!") in _ROUTED_WEAK_KEYS:
        return None
    return key


def current_homework_problem(homework_context: dict[str, Any]) -> tuple[int, Any] | None:
    """The row of ``homework_context.adapted_problems`` the learner is on now,
    as ``(1-based position, row)`` — or None.

    Matched by ``current_problem_number`` (what tutor-svc sends) against the
    same id the homework route renders: ``problem_number``, else ``number``,
    else the row's position (a bare-string row is its position). A legacy
    ``current: true`` flag on a row is honoured only when no number is sent.
    BX07: the pre-fix lookup read only that flag, which tutor-svc never
    sets, so the routed answer_leakage stage always skipped.
    """
    problems = homework_context.get("adapted_problems") or []
    if not isinstance(problems, list):
        return None
    wanted = homework_context.get("current_problem_number")
    if wanted is not None and str(wanted).strip() != "":
        for i, p in enumerate(problems):
            position = i + 1
            if isinstance(p, dict):
                num = p.get("problem_number", p.get("number", position))
            else:
                num = position
            if str(num) == str(wanted).strip():
                return position, p
        return None
    for i, p in enumerate(problems):
        if isinstance(p, dict) and p.get("current"):
            return i + 1, p
    return None


def _non_negative_int(value: Any) -> int:
    try:
        return max(0, int(value or 0))
    except (TypeError, ValueError):
        return 0


def _clean_key(value: Any) -> str | None:
    if value is None or isinstance(value, (dict, list, bool)):
        return None
    text = str(value).strip()
    return text or None


def homework_expected_answer(homework_context: dict[str, Any]) -> str | None:
    """The server-held key for the current problem: ``current_expected_answer``
    (BX07 contract — tutor-svc resolves it server-side and strips keys from
    ``adapted_problems``), else a key still riding the current row. Used only
    by validators; never rendered into a prompt, a log line or a response."""
    key = _clean_key(homework_context.get("current_expected_answer"))
    if key is not None:
        return key
    current = current_homework_problem(homework_context)
    if current is not None and isinstance(current[1], dict):
        return _clean_key(current[1].get("expected_answer"))
    return None


def for_visual_homework(
    *, mime_type: str, tenant_present: bool, images: list[Any]
) -> RoutingContext:
    task = "document_understanding" if mime_type == "application/pdf" else "visual_homework"
    signals = RoutingSignals(
        task_type=task,
        has_images=task == "visual_homework",
        has_documents=task == "document_understanding",
        latency_sensitive=False,
        structured_output=True,
    )
    return RoutingContext(signals=signals, images=list(images))


def for_baseline(
    *,
    functioning_level: str,
    grade_level: Any,
    tenant_id: str | None,
    learner_id: str | None,
    curriculum_grounding: dict[str, Any] | None,
    response_validator: Any,
) -> RoutingContext:
    signals = RoutingSignals(
        task_type="assessment_generation",
        grade_band=normalize_grade_band(grade_level),
        functioning_level=functioning_level,
        formal_assessment=True,
        latency_sensitive=False,
        structured_output=True,
        accessibility_needs=functioning_level in ("SUPPORTED", "LOW_VERBAL", "NON_VERBAL"),
    )
    return RoutingContext(
        signals=signals,
        delivery_level="12",
        curriculum_refs=_curriculum_refs(curriculum_grounding),
        learner_ref=learner_id,
        response_validator=response_validator,
        # The baseline payload contract lives in services/baseline_schemas.py;
        # the runtime is asked for a JSON object, the validator checks it.
        response_schema={"type": "object"},
        use_family_contract=False,
    )


def for_iep_advisory(
    *,
    learner_id: str | None,
    response_validator: Any,
    is_synthetic: bool = False,
) -> RoutingContext:
    """Routing context for the IEP advisory uses (the IEP Agent model turn
    and the decision-support IEP draft).

    These calls used to reach the gateway with NO routing context: an
    unclassified request on the generic owned ladder. Declaring the use makes
    the routing deliberate and the policy's IEP rules apply to it:

    * ``iep_adaptation`` is a MANDATORY-ADVANCED task — when dual-model
      routing serves it, it is the advanced-reasoning pool, within that
      pool's rollout stage and signed serving ceiling; it is never quietly
      served by the default pool;
    * it is HIGH-IMPACT (and ``high_impact_iep`` is set): a turn that cannot
      be served with a validated answer is never downgraded to a lesser
      model, and the hosted fallback is never eligible — protected IEP
      content does not leave for a third-party provider;
    * a person reads the result later, so it takes background capacity and
      is not latency-sensitive.

    The CALLER owns the reply contract (``ModelTurnResult`` / the draft
    payload): the family contract block is not injected and
    ``response_validator`` is authoritative. Advisory output only — every
    IEP decision stays with authorized people in iep-svc.
    """
    signals = RoutingSignals(
        task_type="iep_adaptation",
        high_impact_iep=True,
        latency_sensitive=False,
        structured_output=True,
    )
    return RoutingContext(
        signals=signals,
        delivery_level="12",
        learner_ref=learner_id,
        response_validator=response_validator,
        response_schema={"type": "object"},
        use_family_contract=False,
        # NOT ``is_staff``: that flag marks AIVO's internal evaluation cohort
        # (routing/flags.py), not "the reader is school staff". A real IEP
        # turn is ordinary tenant traffic and rides the tenant's own rollout.
        is_synthetic=is_synthetic,
    )


def for_discovery_chapter(
    *,
    functioning_level: str,
    grade_level: Any,
    tenant_id: str | None,
    learner_id: str | None,
    curriculum_grounding: dict[str, Any] | None,
    response_validator: Any,
) -> RoutingContext:
    """Discovery chapters are practice content, not a formal assessment: the
    default pool with curriculum-grounded validation (F12-4 — this entry
    point previously bypassed validation entirely)."""
    signals = RoutingSignals(
        task_type="practice_generation",
        grade_band=normalize_grade_band(grade_level),
        functioning_level=functioning_level,
        latency_sensitive=False,
        structured_output=True,
        accessibility_needs=functioning_level in ("SUPPORTED", "LOW_VERBAL", "NON_VERBAL"),
    )
    return RoutingContext(
        signals=signals,
        delivery_level="12",
        curriculum_refs=_curriculum_refs(curriculum_grounding),
        learner_ref=learner_id,
        response_validator=response_validator,
        # The discovery payload contract (activities by tier) is owned by the
        # route; the runtime is asked for a JSON object, the validator checks.
        response_schema={"type": "object"},
        use_family_contract=False,
    )


def for_agent_turn(
    *,
    tutor_key: str,
    model_tier: str,
    functioning_level: str,
    delivery_level: str,
    learner_id: str | None,
    session_id: str | None,
    roundtrip: int,
    tool_count: int,
    is_synthetic: bool = False,
    allowed_actions: list[str] | None = None,
    allowed_tools: list[str] | None = None,
    locale: str | None = None,
    routing_level: str | None = None,
    accommodations: list[str] | None = None,
    access_plan: dict[str, Any] | None = None,
) -> RoutingContext:
    """Routing context for one agent turn.

    ``delivery_level`` is the level the validators gate text at.
    ``routing_level`` is the level the pooled grade band is derived from (the
    subject's delivery grade); it defaults to ``delivery_level``, which is all
    a legacy caller has. ``locale``, ``accommodations`` and ``access_plan``
    come from the turn's teaching contract, so the routed validation pipeline
    applies the learner's language and required supports instead of nothing.

    The routing subject stays the tutor's pooled subject: the policy and the
    subject-ownership validator are written against that vocabulary. The
    exact subject, grade and locale are recorded on the receipt instead
    (``gates.teachingContract``).
    """
    from ..agent.actions import ACTION_KINDS, ReplyValidationError, parse_agent_reply

    def validate_reply(text: str) -> tuple[Any, list[str]]:
        try:
            parsed = parse_agent_reply(
                text,
                allowed_actions=list(ACTION_KINDS) if allowed_actions is None else allowed_actions,
                allowed_tools=[] if allowed_tools is None else allowed_tools,
            )
        except ReplyValidationError as exc:
            return None, [exc.detail]
        # The model's rationale is audit metadata, not learner content.
        # Screening the raw envelope falsely treats "high miss streak" as
        # substance abuse and safety redirects as unsafe instructions. Keep
        # every action field and tool argument in the screened view; the
        # agent loop parses the original reply and retains its rationale.
        return parsed.model_dump(exclude={"rationale"}, exclude_none=True), []

    task = {
        "decision": "tutor_conversation",
        "teach": "lesson_delivery",
        "plan": "multi_step_reasoning",
    }[model_tier]
    from .taxonomy import TUTOR_SUBJECT

    signals = RoutingSignals(
        task_type=task,
        tutor_key=tutor_key if tutor_key in TUTOR_SUBJECT else None,
        subject=TUTOR_SUBJECT.get(tutor_key),
        grade_band=normalize_grade_band(routing_level or delivery_level),
        functioning_level=functioning_level,
        locale=locale,
        # Only a turn that carries required supports adds the accessibility
        # stage; a legacy caller's turn is validated exactly as before.
        accessibility_needs=bool(accommodations),
        latency_sensitive=model_tier == "decision",
        tool_use=tool_count > 0 or roundtrip > 0,
        structured_output=True,
    )
    # Use the agent's strict contract before the pipeline extracts content.
    return RoutingContext(
        signals=signals,
        delivery_level=delivery_level,
        learner_ref=learner_id,
        session_id=session_id,
        accommodations=list(accommodations) if accommodations else None,
        access_plan=access_plan,
        response_validator=validate_reply,
        response_schema={"type": "object"},
        use_family_contract=False,
        is_synthetic=is_synthetic,
    )


def for_brain(
    *,
    purpose: str,
    tenant_id: str,
    learner_id: str | None,
    has_context: bool,
    is_synthetic: bool = False,
) -> RoutingContext:
    """``is_synthetic`` marks program-authored content traffic (the brain
    route's content surfaces): the serving plane is told
    ``trafficDataClass: synthetic``, never ``real_learner``."""
    task = {
        "tutor_turn": "tutor_conversation",
        "iep_draft": "iep_adaptation",
        "iep_notice": "iep_adaptation",
        "brain_generic": "summarization",
    }.get(purpose, "summarization")
    signals = RoutingSignals(
        task_type=task,
        high_impact_iep=task == "iep_adaptation",
        latency_sensitive=purpose == "tutor_turn",
        structured_output=False,
    )
    return RoutingContext(
        signals=signals,
        learner_ref=learner_id,
        response_validator=lambda text: (
            text if text.strip() else None,
            [] if text.strip() else ["empty"],
        ),
        response_schema=None,
        use_family_contract=False,
        is_synthetic=is_synthetic,
    )

