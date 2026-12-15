"""Python twin of the ``teaching-contract/1`` wire contract
(@aivo/aivo-intelligence-contracts ``src/teaching-contract.ts``).

ai-svc builds NO teaching contract and computes NO grade: the TypeScript
builder in @aivo/pedagogy resolves the contract; this service receives it on
the request body, validates it, and derives the prompt block, the routing
signals and the output checks from that one object. This module restates the
wire shape and every rule so
``tests/test_teaching_contract_parity.py`` can pin, against the shared golden
corpus ``schemas/golden/teaching-contract.cases.json``:

  * every ``cases[].contract`` accepted with both digests reproduced,
  * every ``rejectCases[].contract`` rejected with exactly its ``rule``,
  * every ``gradeNormalizations`` row normalized identically.

It is a port, not a second design: where the TypeScript and this file could
disagree, the corpus decides.
"""

from __future__ import annotations

import hashlib
import json
import re
from typing import Any

from ai_svc.contracts.instructional_context import _SUBJECT_IDS, _canonicalize_subject

CONTRACT_VERSION = "teaching-contract/1"

OPERATIONAL_GRADE_BANDS: tuple[str, ...] = (
    "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12",
)
#: The 14 individual grades. Unlike the operational bands this keeps Pre-K.
EXACT_GRADES: tuple[str, ...] = ("PRE_K", *OPERATIONAL_GRADE_BANDS)

TEACHING_SUBJECT_SOURCES: tuple[str, ...] = ("objective", "request", "tutor_default")
ENROLLED_GRADE_SOURCES: tuple[str, ...] = (
    "governed_revision", "learner_record", "curriculum_alignment", "none",
)
TEACHING_OBJECTIVE_KINDS: tuple[str, ...] = (
    "enrolled_curriculum", "approved_individualized", "prerequisite_bridge",
    "unbound_practice", "none",
)
TEACHING_SCORING_MODES: tuple[str, ...] = ("scored", "non_scored_probe", "unavailable")
TEACHING_SCORING_REASONS: tuple[str, ...] = (
    "enrolled_grade_unresolved", "delivery_grade_unresolved", "objective_unbound",
    "objective_practice_only", "starting_probe",
)
TEACHING_PLAN_STATUSES: tuple[str, ...] = ("approved", "none_on_file")
TEACHING_SUPPORT_AUTHORITIES: tuple[str, ...] = (
    "iep", "therapist", "parent", "teacher", "baseline", "system",
)
TEACHING_SUPPORT_ENFORCEMENTS: tuple[str, ...] = ("text_checkable", "client_acknowledged")
PRIOR_RESPONSE_CLASSES: tuple[str, ...] = (
    "correct_independent", "correct_supported", "misconception", "incorrect",
    "no_response", "inaccessible",
)
COURSE_REVIEW_STATUSES: tuple[str, ...] = ("reviewed", "unreviewed")

TEACHING_CONTRACT_ISSUE_CODES: tuple[str, ...] = (
    "structure_invalid",
    "subject_not_owned_by_tutor",
    "presentation_not_enrolled_grade",
    "plan_pin_mismatch",
    "required_support_without_approved_plan",
    "supports_not_canonical",
    "supports_fingerprint_mismatch",
    "required_mode_unsupported",
    "bridge_target_inconsistent",
    "individualized_objective_unauthorized",
    "objective_fields_inconsistent",
    "language_fallback_unexplained",
    "scoring_mode_inconsistent",
    "digest_mismatch",
)

#: Canonical tutor → subjects (vocabulary.ts TUTOR_SUBJECTS).
TUTOR_SUBJECTS: dict[str, tuple[str, ...]] = {
    "nova": ("math",),
    "sage": ("reading", "writing"),
    "spark": ("science",),
    "chrono": ("social-studies",),
    "pixel": ("coding",),
    "echo": ("speech",),
    "harmony": ("social",),
    "atlas": ("geography",),
    "cadence": ("music",),
    "vigor": ("physical-education",),
    "lingua": ("world-languages",),
    "forge": ("engineering",),
    "compass": ("executive-function", "life"),
    "muse": ("art",),
}

_RESPONSE_MODES = frozenset(
    {"typing", "speech", "touch", "switch", "eye_gaze", "aac", "partner_assisted"}
)
_SCAFFOLDS = frozenset({"high", "moderate", "light", "independent"})
_ACADEMIC_STATES = frozenset(
    {"measured", "provisional", "legacy_uncalibrated", "not_assessed", "not_applicable"}
)
_SUFFICIENCY = frozenset({"sufficient", "provisional", "insufficient", "not_assessed"})
_DELIVERY_SOURCES = frozenset(
    {"subject_placement", "ela_evidenced_minimum", "aggregate_policy",
     "enrolled_grade_policy", "none"}
)
#: Required input supports and the response modes that can deliver them.
_INPUT_SUPPORT_MODES: dict[str, tuple[str, ...]] = {
    "aac": ("aac", "switch", "eye_gaze", "partner_assisted"),
    "switch_access": ("switch",),
}

_DIGEST_RE = re.compile(r"sha256:[0-9a-f]{64}")
_TOKEN_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:\-/~@+]{0,159}")
_LANGUAGE_RE = re.compile(r"[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*")
_ISO_INSTANT_RE = re.compile(
    r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})", re.ASCII
)

# ---------------------------------------------------------------------------
# Exact grade
# ---------------------------------------------------------------------------

_PRE_K_SPELLINGS = frozenset(
    {"prek", "pre k", "pk", "preschool", "pre kindergarten", "prekindergarten", "pre school"}
)
_K_SPELLINGS = frozenset(
    {"k", "0", "kindergarten", "kinder", "tk", "transitional kindergarten"}
)
_ORDINAL_GRADES: dict[str, str] = {
    "first": "1", "second": "2", "third": "3", "fourth": "4", "fifth": "5", "sixth": "6",
    "seventh": "7", "eighth": "8", "ninth": "9", "tenth": "10", "eleventh": "11",
    "twelfth": "12",
}
_GRADE_NUMBER_RE = re.compile(
    r"(?:grade|year|gr|g)?\s*(\d{1,2})(?:st|nd|rd|th)?(?:\s*grade)?", re.ASCII
)


def normalize_exact_grade(value: Any) -> str | None:
    """Normalize ANY stored or client grade spelling to an exact grade
    (``PRE_K``, ``K``, ``1``..``12``), or ``None``.

    Every Pre-K spelling resolves to ``PRE_K`` and none to ``K``. Unknown,
    empty, signed, fractional and out-of-range input is ``None`` — never a
    substituted constant, so the caller must decide what unknown means.
    """
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, float):
        if not value.is_integer():
            return None
        value = int(value)
    if not isinstance(value, (str, int)):
        return None
    trimmed = str(value).strip().lower()
    if not trimmed or trimmed[0] in "+-_" or "." in trimmed or "," in trimmed:
        return None
    raw = re.sub(r"[_\-\s]+", " ", trimmed).strip()
    if not raw:
        return None
    if raw in _PRE_K_SPELLINGS:
        return "PRE_K"
    if raw in _K_SPELLINGS:
        return "K"
    if raw in _ORDINAL_GRADES:
        return _ORDINAL_GRADES[raw]
    match = _GRADE_NUMBER_RE.fullmatch(raw)
    if not match:
        return None
    n = int(match.group(1))
    if n == 0:
        return "K"
    return str(n) if 1 <= n <= 12 else None


def operational_band_for_exact_grade(grade: str) -> str:
    """The K-12 band an exact grade is DELIVERED at. Pre-K delivers at K: an
    explicit projection at the point of use that never erases the exact grade."""
    return "K" if grade == "PRE_K" else grade


# ---------------------------------------------------------------------------
# Digests — identical bytes to the TypeScript builder.
# ---------------------------------------------------------------------------

def _canonical(body: Any) -> str:
    return json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _sha256(text: str) -> str:
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


def compute_supports_fingerprint(supports: dict[str, Any]) -> str:
    return _sha256(_canonical({k: v for k, v in supports.items() if k != "fingerprint"}))


def compute_digest(contract: dict[str, Any]) -> str:
    return _sha256(_canonical({k: v for k, v in contract.items() if k != "digest"}))


def cache_scope(contract: dict[str, Any]) -> str:
    """Cross-learner cache scope: every field that changes the WORDS a turn
    may be written with, and nothing that identifies a learner (no plan
    revision id, no timestamps, no prior response)."""
    o = contract["objective"]
    return _sha256(
        _canonical(
            {
                "contractVersion": contract["contractVersion"],
                "subject": contract["subject"]["id"],
                "enrolled": contract["grade"]["enrolled"],
                "delivery": contract["grade"]["delivery"],
                "readingDemand": contract["grade"]["readingDemand"],
                "objectiveKind": o["kind"],
                "targetObjectiveId": o["targetObjectiveId"],
                "prerequisiteId": o["prerequisiteId"],
                "packId": o["packId"],
                "packVersion": o["packVersion"],
                "sourceDigest": o["sourceDigest"],
                "framework": o["framework"],
                "jurisdiction": o["jurisdiction"],
                "instructionLanguage": contract["language"]["actualInstruction"],
                "responseLanguage": contract["language"]["actualResponse"],
                "responseModes": sorted(contract["communication"]["allowedResponseModes"]),
                "supportsFingerprint": contract["supports"]["fingerprint"],
                "scoringMode": contract["scoring"]["mode"],
            }
        )
    )


# ---------------------------------------------------------------------------
# Structure
# ---------------------------------------------------------------------------

def _is_record(v: Any) -> bool:
    return isinstance(v, dict)


def _exact_keys(v: Any, keys: tuple[str, ...]) -> bool:
    return _is_record(v) and sorted(v.keys()) == sorted(keys)


def _is_str(v: Any) -> bool:
    return isinstance(v, str)


def _is_token(v: Any) -> bool:
    return _is_str(v) and _TOKEN_RE.fullmatch(v) is not None


def _is_digest(v: Any) -> bool:
    return _is_str(v) and _DIGEST_RE.fullmatch(v) is not None


def _is_language(v: Any) -> bool:
    return _is_str(v) and _LANGUAGE_RE.fullmatch(v) is not None


def _is_instant(v: Any) -> bool:
    return _is_str(v) and _ISO_INSTANT_RE.fullmatch(v) is not None


def _is_count(v: Any) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and v >= 0


def _in(values: Any, v: Any) -> bool:
    return _is_str(v) and v in values


def _null_or(v: Any, ok: Any) -> bool:
    return v is None or bool(ok(v))


_TOP_KEYS = (
    "contractVersion", "digest", "links", "subject", "grade", "course", "objective",
    "placement", "priorResponse", "language", "communication", "plan", "supports", "scoring",
)
_OBJECTIVE_TOKEN_KEYS = (
    "targetObjectiveId", "standardCode", "framework", "jurisdiction", "packId",
    "packVersion", "prerequisiteId", "returnToTargetId",
)


def _structural_problems(c: Any) -> list[str]:
    """Dotted paths of structural problems. Every object is closed (no extra
    keys) and every string is an id, a closed value or a catalogue key — which
    is what keeps names, IEP text and notes out."""
    if not _exact_keys(c, _TOP_KEYS):
        return ["$"]
    bad: list[str] = []

    def check(ok: bool, path: str) -> None:
        if not ok:
            bad.append(path)

    check(c["contractVersion"] == CONTRACT_VERSION, "contractVersion")
    check(_is_digest(c["digest"]), "digest")

    links = c["links"]
    if _exact_keys(links, ("instructionalContextFingerprint", "lessonInstructionContractDigest")):
        check(_null_or(links["instructionalContextFingerprint"], _is_digest),
              "links.instructionalContextFingerprint")
        check(_null_or(links["lessonInstructionContractDigest"], _is_digest),
              "links.lessonInstructionContractDigest")
    else:
        bad.append("links")

    s = c["subject"]
    if _exact_keys(s, ("id", "requested", "source", "tutorKey")):
        check(_in(_SUBJECT_IDS, s["id"]), "subject.id")
        check(_is_str(s["requested"]) and 1 <= len(s["requested"]) <= 128, "subject.requested")
        check(_in(TEACHING_SUBJECT_SOURCES, s["source"]), "subject.source")
        check(_null_or(s["tutorKey"], lambda v: _in(TUTOR_SUBJECTS, v)), "subject.tutorKey")
    else:
        bad.append("subject")

    g = c["grade"]
    if _exact_keys(g, ("enrolled", "enrolledSource", "delivery", "deliverySource",
                       "readingDemand", "presentation")):
        check(_null_or(g["enrolled"], lambda v: _in(EXACT_GRADES, v)), "grade.enrolled")
        check(_in(ENROLLED_GRADE_SOURCES, g["enrolledSource"]), "grade.enrolledSource")
        check(_null_or(g["delivery"], lambda v: _in(OPERATIONAL_GRADE_BANDS, v)), "grade.delivery")
        check(_in(_DELIVERY_SOURCES, g["deliverySource"]), "grade.deliverySource")
        check(_null_or(g["readingDemand"], lambda v: _in(OPERATIONAL_GRADE_BANDS, v)),
              "grade.readingDemand")
        check(_null_or(g["presentation"], lambda v: _in(EXACT_GRADES, v)), "grade.presentation")
    else:
        bad.append("grade")

    course = c["course"]
    if course is not None:
        if _exact_keys(course, ("id", "version", "reviewStatus")):
            check(_is_token(course["id"]), "course.id")
            check(_null_or(course["version"], _is_token), "course.version")
            check(_in(COURSE_REVIEW_STATUSES, course["reviewStatus"]), "course.reviewStatus")
        else:
            bad.append("course")

    o = c["objective"]
    if _exact_keys(o, ("kind", *_OBJECTIVE_TOKEN_KEYS, "sourceDigest", "individualizedAuthority")):
        check(_in(TEACHING_OBJECTIVE_KINDS, o["kind"]), "objective.kind")
        for key in _OBJECTIVE_TOKEN_KEYS:
            check(_null_or(o[key], _is_token), f"objective.{key}")
        check(_null_or(o["sourceDigest"], _is_digest), "objective.sourceDigest")
        check(_null_or(o["individualizedAuthority"],
                       lambda v: _in(TEACHING_SUPPORT_AUTHORITIES, v)),
              "objective.individualizedAuthority")
    else:
        bad.append("objective")

    p = c["placement"]
    if _exact_keys(p, ("state", "independentBand", "supportedBand", "sufficiency", "assessedAt")):
        check(_in(_ACADEMIC_STATES, p["state"]), "placement.state")
        check(_null_or(p["independentBand"], lambda v: _in(OPERATIONAL_GRADE_BANDS, v)),
              "placement.independentBand")
        check(_null_or(p["supportedBand"], lambda v: _in(OPERATIONAL_GRADE_BANDS, v)),
              "placement.supportedBand")
        check(_null_or(p["sufficiency"], lambda v: _in(_SUFFICIENCY, v)), "placement.sufficiency")
        check(_null_or(p["assessedAt"], _is_instant), "placement.assessedAt")
    else:
        bad.append("placement")

    prior = c["priorResponse"]
    if prior is not None:
        if _exact_keys(prior, ("class", "misconceptionId")):
            check(_in(PRIOR_RESPONSE_CLASSES, prior["class"]), "priorResponse.class")
            check(_null_or(prior["misconceptionId"], _is_token), "priorResponse.misconceptionId")
        else:
            bad.append("priorResponse")

    lang = c["language"]
    if _exact_keys(lang, ("requestedInstruction", "actualInstruction", "requestedResponse",
                          "actualResponse", "fallbackReason", "englishProficiency")):
        check(_null_or(lang["requestedInstruction"], _is_language), "language.requestedInstruction")
        check(_is_language(lang["actualInstruction"]), "language.actualInstruction")
        check(_null_or(lang["requestedResponse"], _is_language), "language.requestedResponse")
        check(_is_language(lang["actualResponse"]), "language.actualResponse")
        check(_null_or(lang["fallbackReason"], _is_token), "language.fallbackReason")
        check(_null_or(lang["englishProficiency"], _is_token), "language.englishProficiency")
    else:
        bad.append("language")

    comm = c["communication"]
    if _exact_keys(comm, ("method", "allowedResponseModes")):
        check(_null_or(comm["method"], _is_token), "communication.method")
        modes = comm["allowedResponseModes"]
        check(isinstance(modes, list) and all(_in(_RESPONSE_MODES, m) for m in modes),
              "communication.allowedResponseModes")
    else:
        bad.append("communication")

    plan = c["plan"]
    if _exact_keys(plan, ("status", "revisionId", "profileVersion", "resolvedAt", "maxAgeSeconds")):
        check(_in(TEACHING_PLAN_STATUSES, plan["status"]), "plan.status")
        check(_null_or(plan["revisionId"], _is_token), "plan.revisionId")
        check(_null_or(plan["profileVersion"], _is_count), "plan.profileVersion")
        check(_is_instant(plan["resolvedAt"]), "plan.resolvedAt")
        check(_is_count(plan["maxAgeSeconds"]), "plan.maxAgeSeconds")
    else:
        bad.append("plan")

    sup = c["supports"]
    if _exact_keys(sup, ("required", "unmappedRequired", "floor", "fingerprint")):
        required = sup["required"]
        required_ok = isinstance(required, list) and all(
            _exact_keys(e, ("key", "authorities", "enforcement"))
            and _is_token(e["key"])
            and isinstance(e["authorities"], list)
            and len(e["authorities"]) > 0
            and all(_in(TEACHING_SUPPORT_AUTHORITIES, a) for a in e["authorities"])
            and _in(TEACHING_SUPPORT_ENFORCEMENTS, e["enforcement"])
            for e in required
        )
        check(required_ok, "supports.required")
        unmapped = sup["unmappedRequired"]
        check(isinstance(unmapped, list) and all(_is_token(t) for t in unmapped),
              "supports.unmappedRequired")
        floor = sup["floor"]
        if _exact_keys(floor, ("maxChoices", "languageComplexity", "examplesRequired", "scaffold")):
            check(_null_or(floor["maxChoices"], lambda v: _is_count(v) and v >= 1),
                  "supports.floor.maxChoices")
            check(_null_or(floor["languageComplexity"],
                           lambda v: _in(OPERATIONAL_GRADE_BANDS, v)),
                  "supports.floor.languageComplexity")
            check(_null_or(floor["examplesRequired"], _is_count), "supports.floor.examplesRequired")
            check(_null_or(floor["scaffold"], lambda v: _in(_SCAFFOLDS, v)),
                  "supports.floor.scaffold")
        else:
            bad.append("supports.floor")
        check(_is_digest(sup["fingerprint"]), "supports.fingerprint")
    else:
        bad.append("supports")

    scoring = c["scoring"]
    if _exact_keys(scoring, ("mode", "reason")):
        check(_in(TEACHING_SCORING_MODES, scoring["mode"]), "scoring.mode")
        check(_null_or(scoring["reason"], lambda v: _in(TEACHING_SCORING_REASONS, v)),
              "scoring.reason")
    else:
        bad.append("scoring")
    return bad


# ---------------------------------------------------------------------------
# Rules — port of teachingContractIssues (teaching-contract.ts).
# ---------------------------------------------------------------------------

def _expected_unresolved(c: dict[str, Any]) -> str | None:
    if c["grade"]["enrolled"] is None:
        return "enrolled_grade_unresolved"
    if c["grade"]["delivery"] is None:
        return "delivery_grade_unresolved"
    kind = c["objective"]["kind"]
    if kind == "none":
        return "objective_unbound"
    if kind == "unbound_practice":
        return "objective_practice_only"
    return None


def teaching_contract_issues(value: Any) -> list[dict[str, str]]:
    """Every rule of a teaching contract, as ``{code, path, detail}``. Empty
    for a valid contract. A structurally invalid value yields
    ``structure_invalid`` issues and the cross-field rules are skipped."""
    structural = _structural_problems(value)
    if structural:
        return [
            {"code": "structure_invalid", "path": path,
             "detail": "field is missing, extra or outside its closed shape"}
            for path in structural
        ]
    c: dict[str, Any] = value
    issues: list[dict[str, str]] = []

    def add(code: str, path: str, detail: str) -> None:
        issues.append({"code": code, "path": path, "detail": detail})

    subject = c["subject"]
    tutor = subject["tutorKey"]
    if tutor is not None and subject["id"] not in TUTOR_SUBJECTS[tutor]:
        add("subject_not_owned_by_tutor", "subject.tutorKey",
            f"tutor {tutor} does not teach {subject['id']}")
    if subject["source"] == "request" and _canonicalize_subject(subject["requested"]) != subject["id"]:
        add("subject_not_owned_by_tutor", "subject.requested",
            f"a request-sourced subject must resolve to {subject['id']}")

    grade = c["grade"]
    if grade["presentation"] != grade["enrolled"]:
        add("presentation_not_enrolled_grade", "grade.presentation",
            "presentation is always the enrolled grade")
    if (grade["enrolled"] is None) != (grade["enrolledSource"] == "none"):
        add("presentation_not_enrolled_grade", "grade.enrolledSource",
            "an enrolled grade has a source; none has no grade")
    if (grade["delivery"] is None) != (grade["deliverySource"] == "none"):
        add("scoring_mode_inconsistent", "grade.deliverySource",
            "a delivery band has a source; none has no band")

    plan = c["plan"]
    approved = plan["status"] == "approved"
    if approved != (plan["revisionId"] is not None) or approved != (plan["profileVersion"] is not None):
        add("plan_pin_mismatch", "plan",
            "an approved plan pins a revision id and version; none on file pins neither")
    supports = c["supports"]
    confirmed_without_plan_authorities = {"iep", "parent"}
    has_unapproved_required_authority = bool(supports["unmappedRequired"]) or any(
        a not in confirmed_without_plan_authorities
        for s in supports["required"]
        for a in s["authorities"]
    )
    if not approved and (plan["status"] != "none_on_file" or has_unapproved_required_authority):
        add("required_support_without_approved_plan", "supports.required",
            "a required support needs an approved plan revision as its authority")

    keys = [s["key"] for s in supports["required"]]
    unmapped = supports["unmappedRequired"]
    authorities_canonical = all(
        s["authorities"] == sorted(set(s["authorities"])) for s in supports["required"]
    )
    if keys != sorted(set(keys)) or unmapped != sorted(set(unmapped)) or not authorities_canonical:
        add("supports_not_canonical", "supports",
            "required supports, their authorities and unmapped tokens are unique and sorted")
    if supports["fingerprint"] != compute_supports_fingerprint(supports):
        add("supports_fingerprint_mismatch", "supports.fingerprint",
            "fingerprint must be the canonical digest of the supports block")
    modes = c["communication"]["allowedResponseModes"]
    if len(set(modes)) != len(modes):
        add("supports_not_canonical", "communication.allowedResponseModes",
            "response modes are unique")
    for support in supports["required"]:
        compatible = _INPUT_SUPPORT_MODES.get(support["key"])
        if compatible and not any(m in compatible for m in modes):
            add("required_mode_unsupported", "communication.allowedResponseModes",
                f"required {support['key']} has no allowed response mode that can deliver it")

    o = c["objective"]
    kind = o["kind"]
    if kind == "prerequisite_bridge":
        if (o["targetObjectiveId"] is None or o["prerequisiteId"] is None
                or o["returnToTargetId"] != o["targetObjectiveId"]
                or o["prerequisiteId"] == o["targetObjectiveId"]):
            add("bridge_target_inconsistent", "objective",
                "a bridge names a prerequisite distinct from the target and returns to that same target")
    elif o["prerequisiteId"] is not None or o["returnToTargetId"] is not None:
        add("bridge_target_inconsistent", "objective",
            "only a prerequisite bridge carries a prerequisite and a return target")
    if kind == "approved_individualized":
        if not approved or o["individualizedAuthority"] is None or o["targetObjectiveId"] is None:
            add("individualized_objective_unauthorized", "objective.individualizedAuthority",
                "an individualized objective needs an approved plan and a named authority")
    elif o["individualizedAuthority"] is not None:
        add("individualized_objective_unauthorized", "objective.individualizedAuthority",
            "only an approved individualized objective names an authority")
    if kind in ("none", "unbound_practice") and o["targetObjectiveId"] is not None:
        add("objective_fields_inconsistent", "objective.targetObjectiveId",
            f"{kind} binds no target objective")
    if kind in ("enrolled_curriculum", "approved_individualized") and o["targetObjectiveId"] is None:
        add("objective_fields_inconsistent", "objective.targetObjectiveId",
            f"{kind} names its target objective")
    if (o["packId"] is None) != (o["packVersion"] is None):
        add("objective_fields_inconsistent", "objective.packVersion",
            "a pack is pinned with its version")

    lang = c["language"]
    instruction_fell_back = (
        lang["requestedInstruction"] is not None
        and lang["requestedInstruction"].lower() != lang["actualInstruction"].lower()
    )
    response_fell_back = (
        lang["requestedResponse"] is not None
        and lang["requestedResponse"].lower() != lang["actualResponse"].lower()
    )
    if (instruction_fell_back or response_fell_back) != (lang["fallbackReason"] is not None):
        add("language_fallback_unexplained", "language.fallbackReason",
            "a fallback reason is present exactly when a requested language was not served")

    expected = _expected_unresolved(c)
    scoring = c["scoring"]
    mode, reason = scoring["mode"], scoring["reason"]
    if mode == "scored":
        if expected is not None or reason is not None:
            add("scoring_mode_inconsistent", "scoring",
                "scored evidence needs a resolved grade and bound objective")
    elif reason is None:
        add("scoring_mode_inconsistent", "scoring.reason", "a non-scored turn names its reason")
    elif mode == "non_scored_probe":
        if reason != "starting_probe":
            add("scoring_mode_inconsistent", "scoring.reason", "a probe's reason is starting_probe")
    elif reason == "starting_probe":
        add("scoring_mode_inconsistent", "scoring.reason",
            "starting_probe belongs to non_scored_probe")
    elif expected is not None and reason != expected:
        add("scoring_mode_inconsistent", "scoring.reason",
            f"the first unresolved input is {expected}")
    elif expected is None:
        add("scoring_mode_inconsistent", "scoring",
            "unavailable needs an unresolved grade or objective")

    if c["digest"] != compute_digest(c):
        add("digest_mismatch", "digest", "digest must be the canonical digest of the contract")
    return issues
