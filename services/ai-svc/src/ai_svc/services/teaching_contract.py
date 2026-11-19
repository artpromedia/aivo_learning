"""Consumer helpers for ``teaching-contract/1``.

ai-svc is where every teaching prompt is assembled and every accepted output
is checked, for the agent turn, tutor chat and ``/generate``. These helpers
make both halves read the SAME validated object:

  * ``resolve_turn_scope`` validates the contract a caller sent and derives
    the readability level, the exact grade, subject and locale for routing,
    and the gate arguments for the required supports. A loose legacy field
    that contradicts the contract loses, and is named in the receipt.
  * ``render_prompt_block`` writes the mandatory block from that object.
  * ``check_supports`` checks the served output against that object and
    separates what the text boundary enforced from what only an acknowledged
    client delivery can establish.

A caller that sends no contract keeps the legacy path, and the receipt says
``legacy_loose_field`` — it is never presented as governed.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from typing import Any

from ai_svc.contracts.teaching_contract import (
    OPERATIONAL_GRADE_BANDS,
    cache_scope,
    normalize_exact_grade,
    operational_band_for_exact_grade,
    teaching_contract_issues,
)

logger = logging.getLogger(__name__)

#: How the readability level for a turn was chosen.
GATE_LEVEL_SOURCES: tuple[str, ...] = (
    "reading_demand",
    "language_complexity",
    "delivery_grade",
    "enrolled_grade",
    "legacy_loose_field",
    "unresolved_default",
)

#: Required support → the quality gate's text-checkable accommodation token.
_GATE_TOKEN_BY_SUPPORT: dict[str, str] = {
    "simplified_language": "simplified_language",
    "chunking": "short_instructions",
}

#: Plain instruction for each required support the model can act on. It says
#: what to do, never who required it.
_SUPPORT_DIRECTIVES: dict[str, str] = {
    "simplified_language": "Use short sentences and everyday words.",
    "reduced_choices": "Offer no more choices than the stated maximum.",
    "chunking": "Give one small step at a time.",
    "read_aloud": (
        "The words are read aloud to the learner. Write text that reads naturally when spoken."
    ),
    "visual_supports": "Refer to a picture, model or diagram for every idea you introduce.",
    "aac": (
        "The learner answers with AAC. Ask for responses that can be selected, "
        "never typed or spoken sentences."
    ),
    "switch_access": "The learner answers by switch. Ask for one selectable response at a time.",
    "breaks": "Offer a break when the learner shows fatigue or frustration.",
    "extended_time": "Never hurry the learner or refer to time running out.",
    "alternative_response": "Accept the learner's approved alternative way of answering.",
}

#: Keys under which a structured action or lesson step lists selectable options.
_CHOICE_KEYS: tuple[str, ...] = ("choices", "options")


class TeachingContractError(ValueError):
    """A present contract failed validation — a producer bug, never ignored."""


def parse_contract(raw: Any) -> dict[str, Any] | None:
    """Return the contract unchanged (byte-exact, so its digest stays valid),
    or ``None`` when absent. Raises ``TeachingContractError`` when a contract
    is present but invalid."""
    if raw is None:
        return None
    issues = teaching_contract_issues(raw)
    if issues:
        codes = ",".join(sorted({i["code"] for i in issues}))
        paths = ",".join(sorted({i["path"] for i in issues})[:6])
        raise TeachingContractError(f"{codes} at {paths}")
    return raw


def _lowest_band(*bands: str | None) -> str | None:
    """The most protective (lowest) of the given K-12 bands."""
    known = [b for b in bands if b in OPERATIONAL_GRADE_BANDS]
    if not known:
        return None
    return min(known, key=OPERATIONAL_GRADE_BANDS.index)


@dataclass
class TurnScope:
    """What one turn is composed from and validated against."""

    contract: dict[str, Any] | None
    state: str  # 'present' | 'absent' | 'invalid'
    #: Level the readability gate and the prompt's stated ceiling both use.
    gate_level: str
    gate_level_source: str
    #: Exact grade (PRE_K, K, 1..12) for routing and the receipt; None = unknown.
    exact_grade: str | None = None
    #: Level the routing band is derived from.
    routing_level: str | None = None
    subject: str | None = None
    locale: str | None = None
    #: Quality-gate accommodation tokens for the required supports.
    accommodations: list[str] = field(default_factory=list)
    #: Quality-gate access plan carrying the choice limit, when one applies.
    access_plan: dict[str, Any] | None = None
    #: Loose request fields that contradicted the contract and were ignored.
    ignored_loose_fields: list[str] = field(default_factory=list)
    error: str | None = None

    @property
    def governed(self) -> bool:
        return self.contract is not None


def resolve_turn_scope(
    raw: Any,
    *,
    loose_delivery_level: Any = None,
    loose_locale: Any = None,
    legacy_level: str,
) -> TurnScope:
    """Resolve the scope of one turn.

    A present, valid contract is the single source of the grade, subject,
    locale and supports. ``loose_delivery_level`` / ``loose_locale`` are the
    legacy top-level request fields: when they contradict the contract they
    are ignored and named. An absent contract keeps ``legacy_level``. An
    invalid contract is reported so the route can fail closed.
    """
    try:
        contract = parse_contract(raw)
    except TeachingContractError as exc:
        logger.warning("teaching_contract invalid: %s", exc)
        return TurnScope(None, "invalid", legacy_level, "legacy_loose_field", error=str(exc))
    if contract is None:
        return TurnScope(
            None,
            "absent",
            legacy_level,
            "legacy_loose_field",
            exact_grade=normalize_exact_grade(loose_delivery_level),
            routing_level=str(loose_delivery_level) if loose_delivery_level else None,
            locale=str(loose_locale) if loose_locale else None,
        )

    grade = contract["grade"]
    floor = contract["supports"]["floor"]
    enrolled = grade["enrolled"]
    enrolled_band = operational_band_for_exact_grade(enrolled) if enrolled else None

    # The readability level is the most protective limit the contract states.
    protective = _lowest_band(grade["readingDemand"], floor["languageComplexity"])
    if protective is not None:
        source = (
            "reading_demand" if protective == grade["readingDemand"] else "language_complexity"
        )
        gate_level = protective
    elif grade["delivery"] is not None:
        gate_level, source = grade["delivery"], "delivery_grade"
    elif enrolled_band is not None:
        gate_level, source = enrolled_band, "enrolled_grade"
    else:
        # Nothing resolved. The contract already says instructional proof is
        # unavailable; text still needs a ceiling, and the receipt names it
        # as an unresolved default instead of a grade.
        gate_level, source = legacy_level, "unresolved_default"
    # Pre-K keeps its own stricter tier even though it is delivered at K:
    # K is the floor of the band vocabulary, not the learner's grade.
    if enrolled == "PRE_K" and gate_level == "K":
        gate_level = "PRE_K"

    ignored: list[str] = []
    if loose_delivery_level not in (None, ""):
        loose = normalize_exact_grade(loose_delivery_level)
        governed = normalize_exact_grade(gate_level)
        if loose != governed and loose != grade["delivery"]:
            ignored.append("delivery_level")
    locale = contract["language"]["actualResponse"]
    if loose_locale not in (None, "") and str(loose_locale).lower() != locale.lower():
        ignored.append("locale")

    accommodations: list[str] = []
    for support in contract["supports"]["required"]:
        accommodations.append(_GATE_TOKEN_BY_SUPPORT.get(support["key"], support["key"]))
    access_plan = (
        {"choiceCount": floor["maxChoices"]} if isinstance(floor["maxChoices"], int) else None
    )

    return TurnScope(
        contract,
        "present",
        gate_level,
        source,
        exact_grade=enrolled,
        routing_level=grade["delivery"] or enrolled_band,
        subject=contract["subject"]["id"],
        locale=locale,
        accommodations=accommodations,
        access_plan=access_plan,
        ignored_loose_fields=ignored,
    )


def resolve_generation_scope(
    *,
    teaching_contract: Any,
    instructional_context: dict[str, Any] | None,
    curriculum_context: dict[str, Any] | None,
    loose_delivery_level: str,
    loose_locale: str | None,
    brain_context: dict[str, Any] | None,
) -> TurnScope:
    """The scope a generated lesson is PROMPTED and VALIDATED under.

    Precedence, most governed first:

      1. ``teaching_contract`` — a learner-bound generation;
      2. ``instructional_context`` — the validated ``instructional-context/1``
         (the caller has already validated it; pass ``None`` when absent);
      3. ``curriculum_context.accessConstraints`` when the block carries an
         ``instructionContractDigest`` — the learner-free access slice of the
         ``lesson-instruction-contract`` a shared, cacheable cell is built
         from. It names no learner, so it can ride in a cross-learner request;
      4. the loose ``delivery_level`` / ``brain_context`` fields (legacy).

    Before this, 1-3 shaped the prompt while the output was validated against
    4, so a lesson could be written for a grade 5 reading demand and accepted
    at a grade 9 ceiling. Whatever is chosen here feeds both.
    """
    brain = brain_context or {}
    scope = resolve_turn_scope(
        teaching_contract,
        loose_delivery_level=loose_delivery_level,
        loose_locale=loose_locale,
        legacy_level=loose_delivery_level,
    )
    if scope.state != "absent":
        return scope

    loose_accommodations = [
        str(a) for a in (brain.get("active_accommodations") or []) if isinstance(a, str)
    ]
    loose_plan = brain.get("access_plan") if isinstance(brain.get("access_plan"), dict) else None

    if instructional_context is not None:
        op = instructional_context["operational"]
        plan = instructional_context["access"]["accessPlan"]
        level = (
            op.get("readingDemandBand")
            or op.get("deliveryBand")
            or instructional_context["classObjective"].get("enrolledGrade")
        )
        source = (
            "reading_demand"
            if op.get("readingDemandBand")
            else "delivery_grade"
            if op.get("deliveryBand")
            else "enrolled_grade"
        )
        choice = plan.get("choiceCount") if isinstance(plan, dict) else None
        return TurnScope(
            None,
            "absent",
            str(level or loose_delivery_level),
            source if level else "unresolved_default",
            exact_grade=normalize_exact_grade(
                instructional_context["classObjective"].get("enrolledGrade")
            ),
            routing_level=op.get("deliveryBand") or loose_delivery_level,
            subject=instructional_context.get("subjectCanonical"),
            locale=loose_locale,
            accommodations=sorted(
                {*loose_accommodations, *instructional_context["access"]["supports"]}
            ),
            access_plan={"choiceCount": choice} if isinstance(choice, int) else loose_plan,
            ignored_loose_fields=(
                ["delivery_level"]
                if level and normalize_exact_grade(loose_delivery_level) != normalize_exact_grade(level)
                and str(loose_delivery_level) != str(op.get("deliveryBand") or "")
                else []
            ),
        )

    constraints = (curriculum_context or {}).get("accessConstraints")
    if isinstance(constraints, dict) and (curriculum_context or {}).get("instructionContractDigest"):
        level = _lowest_band(
            _band_or_none(constraints.get("readingDemand")),
            _band_or_none(constraints.get("languageComplexity")),
        )
        required = [
            str(a) for a in (constraints.get("requiredAccommodations") or []) if isinstance(a, str)
        ]
        choice = constraints.get("choiceCount")
        return TurnScope(
            None,
            "absent",
            level or loose_delivery_level,
            "reading_demand" if level else "legacy_loose_field",
            exact_grade=normalize_exact_grade((curriculum_context or {}).get("gradeTarget")),
            routing_level=loose_delivery_level,
            locale=loose_locale,
            accommodations=sorted({*loose_accommodations, *required}),
            access_plan=(
                {"choiceCount": choice}
                if isinstance(choice, int) and not isinstance(choice, bool) and choice >= 1
                else loose_plan
            ),
            ignored_loose_fields=(
                ["delivery_level"]
                if level
                and OPERATIONAL_GRADE_BANDS.index(level)
                < _band_index_or_top(loose_delivery_level)
                else []
            ),
        )

    scope.accommodations = loose_accommodations
    scope.access_plan = loose_plan
    return scope


def _band_or_none(value: Any) -> str | None:
    exact = normalize_exact_grade(value)
    if exact is None:
        return None
    return operational_band_for_exact_grade(exact)


def _band_index_or_top(value: Any) -> int:
    band = _band_or_none(value)
    return OPERATIONAL_GRADE_BANDS.index(band) if band else len(OPERATIONAL_GRADE_BANDS)


#: How a generation scope was governed, for the serving receipt.
def generation_governance(
    scope: TurnScope,
    *,
    instructional_context: dict[str, Any] | None,
    curriculum_context: dict[str, Any] | None,
) -> str:
    if scope.governed:
        return "teaching_contract"
    if instructional_context is not None:
        return "instructional_context"
    if isinstance((curriculum_context or {}).get("accessConstraints"), dict) and (
        curriculum_context or {}
    ).get("instructionContractDigest"):
        return "lesson_instruction_contract"
    return "legacy_loose_field"


# ---------------------------------------------------------------------------
# Prompt block
# ---------------------------------------------------------------------------

def _grade_label(grade: str | None) -> str:
    if grade is None:
        return "not resolved"
    if grade == "PRE_K":
        return "Pre-K"
    return "Kindergarten" if grade == "K" else f"Grade {grade}"


def render_prompt_block(contract: dict[str, Any]) -> str:
    """The compact mandatory block every teaching turn carries.

    It states what to honour, not who decided it: no plan id, no authority,
    no diagnosis, no assessment date. It is rendered from the same contract
    ``check_supports`` later validates the output against.
    """
    g = contract["grade"]
    o = contract["objective"]
    lines: list[str] = ["## Teaching contract (mandatory)"]
    lines.append(f"Subject: {contract['subject']['id']}.")
    lines.append(
        f"Learner's grade: {_grade_label(g['enrolled'])}. Write examples, tone and interests "
        "for a learner of this age, even when the skill is an earlier one."
    )
    if g["delivery"] is not None:
        lines.append(f"Teach this subject at: {_grade_label(g['delivery'])}.")
    if g["readingDemand"] is not None:
        lines.append(
            f"Reading demand: keep every sentence at or below a {_grade_label(g['readingDemand'])} "
            "reading level. This limits the WORDS, never the idea."
        )
    kind = o["kind"]
    if kind == "prerequisite_bridge":
        lines.append(
            f"Teach the prerequisite {o['prerequisiteId']} now. The goal is still "
            f"{o['returnToTargetId']}; say that this step leads back to it. "
            "Do not claim the goal is met."
        )
    elif kind in ("enrolled_curriculum", "approved_individualized"):
        standard = f" ({o['standardCode']})" if o["standardCode"] else ""
        lines.append(
            f"Objective: {o['targetObjectiveId']}{standard}. Teach this objective and no other."
        )
    else:
        lines.append(
            "No curriculum objective is bound. This is practice: do not claim a standard "
            "was taught or mastered."
        )
    prior = contract["priorResponse"]
    if prior and prior["class"] == "misconception":
        ref = f" ({prior['misconceptionId']})" if prior["misconceptionId"] else ""
        lines.append(
            f"The learner's last answer showed a known misconception{ref}. Reteach with a "
            "DIFFERENT representation from the one already used."
        )
    elif prior and prior["class"] == "inaccessible":
        lines.append(
            "The learner could not use the last response method. That is not a wrong answer: "
            "offer another allowed way to respond."
        )
    lang = contract["language"]
    lines.append(
        f"Write in: {lang['actualInstruction']}. The learner responds in: {lang['actualResponse']}."
    )
    modes = contract["communication"]["allowedResponseModes"]
    if modes:
        lines.append(f"Ask only for responses the learner can give by: {', '.join(modes)}.")
    required = contract["supports"]["required"]
    if required:
        lines.append("Required supports (never remove, weaken or describe as optional):")
        for support in required:
            directive = _SUPPORT_DIRECTIVES.get(support["key"])
            lines.append(f"- {support['key']}" + (f": {directive}" if directive else ""))
    floor = contract["supports"]["floor"]
    if floor["maxChoices"] is not None:
        lines.append(f"Maximum choices in any question: {floor['maxChoices']}.")
    if floor["examplesRequired"]:
        lines.append(
            f"Give at least {floor['examplesRequired']} worked example(s) before asking the "
            "learner to try alone."
        )
    if contract["scoring"]["mode"] != "scored":
        lines.append(
            "This turn is not scored. Do not tell the learner a skill was mastered or a "
            "grade earned."
        )
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Output boundary
# ---------------------------------------------------------------------------

@dataclass
class SupportsVerdict:
    """What the output boundary established about the required supports."""

    #: Text-checkable requirements the served output violated.
    violations: list[str] = field(default_factory=list)
    #: Required supports the boundary checked and found respected.
    enforced: list[str] = field(default_factory=list)
    #: Required supports this boundary CANNOT verify, each with the delivery
    #: it depends on. They are never reported as met.
    unverified: list[dict[str, str]] = field(default_factory=list)

    @property
    def passed(self) -> bool:
        return not self.violations

    def as_receipt(self) -> dict[str, Any]:
        return {
            "passed": self.passed,
            "enforced": sorted(self.enforced),
            "violations": len(self.violations),
            "unverified": sorted(u["support"] for u in self.unverified),
        }


def _choice_violations(node: Any, max_choices: int, path: str = "$") -> list[str]:
    found: list[str] = []
    if isinstance(node, dict):
        for key in _CHOICE_KEYS:
            options = node.get(key)
            if isinstance(options, list) and len(options) > max_choices:
                label = node.get("id") or path
                found.append(
                    f"'{label}' offers {len(options)} {key}; the learner's plan allows at most "
                    f"{max_choices}"
                )
        for key, value in node.items():
            if key not in _CHOICE_KEYS:
                found.extend(_choice_violations(value, max_choices, f"{path}.{key}"))
    elif isinstance(node, list):
        for i, value in enumerate(node):
            found.extend(_choice_violations(value, max_choices, f"{path}[{i}]"))
    return found


def _structured(payload: Any) -> Any:
    """A structured view of the served output: a dict/list as given, or JSON
    text parsed defensively. Plain prose returns None."""
    if isinstance(payload, (dict, list)):
        return payload
    if not isinstance(payload, str):
        return None
    text = payload.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        text = text[:-3] if text.endswith("```") else text
        text = text.strip()
    if not text.startswith(("{", "[")):
        return None
    try:
        return json.loads(text)
    except (ValueError, TypeError):
        return None


def check_supports(
    contract: dict[str, Any],
    payload: Any,
    *,
    gate_verdict: dict[str, Any] | None = None,
) -> SupportsVerdict:
    """Check served output against the contract's required supports.

    ``payload`` is the served action/lesson (dict, list or text).
    ``gate_verdict`` is the quality gate's result for the same output, whose
    compliance gate already ran the text checks for simplified language and
    chunking; its failures are folded in here.

    Read-aloud, visual presentation, AAC/switch input, timing and breaks are
    reported as ``unverified``: text that mentions a support does not deliver
    it. Only a frontend or service delivery report can.
    """
    verdict = SupportsVerdict()
    floor = contract["supports"]["floor"]
    required = contract["supports"]["required"]

    compliance_issues: list[str] = []
    for gate in (gate_verdict or {}).get("gates", []):
        if gate.get("gate") == "compliance":
            compliance_issues = [str(i) for i in (gate.get("details") or {}).get("issues", [])]

    structured = _structured(payload)
    max_choices = floor["maxChoices"]
    if isinstance(max_choices, int):
        if structured is not None:
            choice_issues = _choice_violations(structured, max_choices)
            verdict.violations.extend(choice_issues)
            if not choice_issues:
                verdict.enforced.append("max_choices")
        else:
            verdict.unverified.append(
                {"support": "max_choices", "reason": "output is prose; no selectable choice set"}
            )

    for support in required:
        key = support["key"]
        if key == "reduced_choices":
            # Covered by the max-choices check above when a limit is stated.
            if not isinstance(max_choices, int):
                verdict.unverified.append(
                    {"support": key, "reason": "no maximum choice count on the plan"}
                )
            continue
        if support["enforcement"] == "text_checkable":
            token = _GATE_TOKEN_BY_SUPPORT.get(key, key)
            hits = [i for i in compliance_issues if f"'{token}'" in i]
            if hits:
                verdict.violations.extend(hits)
            elif gate_verdict is not None:
                verdict.enforced.append(key)
            else:
                verdict.unverified.append({"support": key, "reason": "no text gate ran"})
        else:
            verdict.unverified.append(
                {"support": key, "reason": "needs an acknowledged client or service delivery"}
            )

    for ref in contract["supports"]["unmappedRequired"]:
        verdict.unverified.append({"support": ref, "reason": "no catalogue meaning; adult review"})
    if floor["examplesRequired"]:
        verdict.unverified.append(
            {"support": "examples_required", "reason": "not checkable on a single output"}
        )
    if floor["scaffold"] not in (None, "independent"):
        verdict.unverified.append(
            {"support": "scaffold", "reason": "not checkable on a single output"}
        )
    return verdict


# ---------------------------------------------------------------------------
# Receipt
# ---------------------------------------------------------------------------

def receipt_view(scope: TurnScope) -> dict[str, Any]:
    """Content-free provenance for a serving receipt: which contract a turn
    used, at which exact grade, subject and locale, under which supports —
    or that it ran on the legacy loose fields."""
    view: dict[str, Any] = {
        "state": scope.state,
        "gradeProvenance": "teaching_contract" if scope.governed else "legacy_loose_field",
        "gateLevel": scope.gate_level,
        "gateLevelSource": scope.gate_level_source,
        "exactGrade": scope.exact_grade,
        "subject": scope.subject,
        "locale": scope.locale,
    }
    if scope.ignored_loose_fields:
        view["ignoredLooseFields"] = list(scope.ignored_loose_fields)
    contract = scope.contract
    if contract is None:
        return view
    o = contract["objective"]
    view.update(
        {
            "contractVersion": contract["contractVersion"],
            "digest": contract["digest"],
            "cacheScope": cache_scope(contract),
            "deliveryGrade": contract["grade"]["delivery"],
            "instructionLanguage": contract["language"]["actualInstruction"],
            "responseLanguage": contract["language"]["actualResponse"],
            "requestedInstructionLanguage": contract["language"]["requestedInstruction"],
            "objectiveKind": o["kind"],
            "targetObjectiveId": o["targetObjectiveId"],
            "prerequisiteId": o["prerequisiteId"],
            "planStatus": contract["plan"]["status"],
            "planRevisionId": contract["plan"]["revisionId"],
            "supportsFingerprint": contract["supports"]["fingerprint"],
            "requiredSupports": [s["key"] for s in contract["supports"]["required"]],
            "scoringMode": contract["scoring"]["mode"],
        }
    )
    return view
