"""``LESSON_STUDIO_V1`` — the ``aivo.lesson.v1`` studio format on ``/generate``.

A second generated-lesson format beside ``LESSON_SHELL``. The contract (the
system prompt, the response schema and the response validator) is the
authoring kit's, vendored in ``lesson_studio_protocol``. This module holds
what the route needs around it and nothing that calls a model:

  * ``validate_studio_request`` — the strict public request envelope
    ``{context, repair?}``. A port of the kit builder's ``safeContext`` /
    ``messages`` checks (``generate.ts``), so a context the TypeScript runtime
    built is accepted here and anything else is refused by field path and rule
    name, never by value.
  * ``build_messages`` — the canonical system message and the user message,
    byte for byte what the kit's ``buildPublicMessages`` /
    ``buildGenerationMessages`` produce for the same envelope.
  * ``evaluate_reply`` — the full local validation of a model reply and the
    context checks the kit's reference CLI runs (step count, tool grants, the
    mark choice limit, asset grants). It never rewrites the reply.
  * ``learner_facing_text`` — the fields a learner reads, which is what the
    safety, privacy and readability gates run on.

Who repairs: the caller (learning-svc's lesson generator) owns the single
repair. This service makes one model call per request and reports a typed
outcome with the kit's repair issue codes; it never regenerates on its own.

Nothing in this module logs. Problems and violations carry schema paths and
rule names only.
"""

from __future__ import annotations

import json
import os
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from ai_svc.contracts.instructional_context import _canonicalize_subject
from ai_svc.contracts.teaching_contract import normalize_exact_grade

from . import lesson_studio_protocol as protocol
from .quality_gate import readability_ceiling

CONTENT_TYPE = "LESSON_STUDIO_V1"
PROMPT_FAMILY = "lesson_studio_v1"

TOOLS: tuple[str, ...] = ("mark", "order", "model", "compose", "sketch", "board", "observe")
ASSET_KINDS: tuple[str, ...] = ("imageAsset", "audioAsset", "instrumentRef")

#: The kit's repair issue codes (``generate.ts`` ``repairCodes``). The caller's
#: ``repair.issues`` and this service's own mismatch outcomes use one vocabulary.
REPAIR_CODES: tuple[str, ...] = (
    "invalid_json",
    "invalid_payload",
    "step_count",
    "choice_limit",
    "disallowed_tool",
    "unsupported_response",
    "asset_unavailable",
    "review_rejected",
)

# ── typed outcomes ────────────────────────────────────────────────────────

OUTCOME_ACCEPTED = "accepted"
#: Not JSON, or JSON that fails the schema. Eligible for the caller's repair.
OUTCOME_STRUCTURAL = "structural_mismatch"
#: Schema-valid, but not what the request granted. Eligible for repair.
OUTCOME_CONTEXT = "context_mismatch"
#: Schema-valid and granted, but a readability or required-support check on
#: the learner-facing text failed. Eligible for repair (``review_rejected``).
OUTCOME_QUALITY = "quality_mismatch"
#: Stop. No repair; the caller treats these as unavailable.
OUTCOME_REFUSED = "refused"
OUTCOME_SAFETY = "safety_denied"
OUTCOME_PRIVACY = "privacy_denied"
OUTCOME_TRUNCATED = "truncated"
OUTCOME_UNAVAILABLE = "unavailable"

REPAIRABLE_OUTCOMES: frozenset[str] = frozenset(
    {OUTCOME_STRUCTURAL, OUTCOME_CONTEXT, OUTCOME_QUALITY}
)

# ── the public request envelope ───────────────────────────────────────────

#: ``generate.ts`` ``modelFields`` + ``derivedFields``.
CONTEXT_FIELDS: tuple[str, ...] = (
    "objective",
    "rubricCriteria",
    "instructionalLevel",
    "language",
    "supports",
    "priorEvidence",
    "audienceBand",
    "sourceMaterials",
    "subject",
    "targetGrade",
    "maxChoices",
    "allowedTools",
    "stepCount",
    "allowedAssets",
    "functioningLevel",
)
ENVELOPE_FIELDS: tuple[str, ...] = ("context", "repair")
_RESERVED_ALIASES = frozenset({"constructor", "prototype", "__proto__"})

#: Field names that are refused as SENSITIVE rather than merely unknown, so a
#: producer bug that tries to send them is named for what it is. Compared
#: after lowercasing and dropping punctuation. The category is reported, the
#: name the caller used is not.
_SENSITIVE_FIELDS: dict[str, frozenset[str]] = {
    "identifier": frozenset(
        {
            "id",
            "ids",
            "uuid",
            "learnerid",
            "studentid",
            "childid",
            "userid",
            "tenantid",
            "learnerkey",
            "learnerref",
            "profileid",
            "sessionid",
            "assignmentid",
            "occurrenceid",
            "enrollmentid",
            "externalid",
            "sisid",
            "generationid",
            "districtid",
            "schoolid",
        }
    ),
    "contact": frozenset(
        {
            "name",
            "firstname",
            "lastname",
            "fullname",
            "learnername",
            "studentname",
            "email",
            "emailaddress",
            "contactemail",
            "guardianemail",
            "parentemail",
            "phone",
            "phonenumber",
            "telephone",
            "address",
            "contact",
            "dob",
            "dateofbirth",
            "birthdate",
        }
    ),
    "profile": frozenset(
        {
            "iep",
            "iepgoals",
            "iepgoal",
            "iepcontent",
            "ieptext",
            "iepdocument",
            "profile",
            "rawprofile",
            "learnerprofile",
            "learningprofile",
            "diagnosis",
            "diagnoses",
            "disability",
            "disabilities",
            "medical",
            "clinicalnotes",
            "notes",
        }
    ),
    "scoring": frozenset(
        {
            "answer",
            "answers",
            "answerkey",
            "answerkeys",
            "correctanswer",
            "correctanswers",
            "correctchoice",
            "correctoption",
            "correctindex",
            "key",
            "keys",
            "scoringkey",
            "scoringkeys",
            "rubricscores",
            "score",
            "scores",
            "threshold",
            "thresholds",
            "masterythreshold",
            "passmark",
            "expectedanswer",
        }
    ),
}

#: ECMAScript whitespace and line terminators — what ``String.prototype.trim``
#: removes and what ``\s`` matches in the kit's checks.
_JS_WS = "\t\n\x0b\x0c\r " + "".join(
    chr(code)
    for code in (
        0xA0,
        0x1680,
        *range(0x2000, 0x200B),
        0x2028,
        0x2029,
        0x202F,
        0x205F,
        0x3000,
        0xFEFF,
    )
)
_EDGE_WS_RE = re.compile(rf"\A[{_JS_WS}]|[{_JS_WS}]\Z")
_CONTROL_RE = re.compile(r"[\u0000-\u001f\u007f]")
_SURROGATE_RE = re.compile(r"[\ud800-\udfff]")
_NEWLINE_RE = re.compile(r"\r?\n")
_TARGET_GRADE_RE = re.compile(r"(?:Pre-K|K|[1-9]|1[0-2])")
_ALIAS_RE = re.compile(r"[a-z][a-z0-9_-]{0,63}")
_KEY_NORMAL_RE = re.compile(r"[^a-z0-9]")

_W = "A-Za-z0-9_"
#: ``generate.ts`` ``denySensitive``: an email address, an SSN-shaped number,
#: a URL scheme, ``www.``, ``mailto:`` / ``data:`` / ``file:``, a UUID, or a
#: labelled telephone / student id / learner id / email address. ASCII word
#: boundaries are written out so they do not depend on this runtime's Unicode
#: word definition; the top-level-domain letters are a superset of ``\p{L}``.
_DENY_SENSITIVE_RE = re.compile(
    rf"[{_W}.+-]+@[{_W}.-]+\.[^\W\d_]{{2,}}"
    rf"|(?<![{_W}])[0-9]{{3}}-[0-9]{{2}}-[0-9]{{4}}(?![{_W}])"
    rf"|(?<![{_W}])[a-z][a-z0-9+.-]{{0,31}}://"
    rf"|(?<![{_W}])www\."
    rf"|(?<![{_W}])(?:mailto:[^{_JS_WS}]+@|data:[{_W}.+-]+/|file:/)"
    rf"|(?<![{_W}])[a-f0-9]{{8}}-(?:[a-f0-9]{{4}}-){{3}}[a-f0-9]{{12}}(?![{_W}])"
    rf"|(?<![{_W}])(?:telephone|student[ _-]?id|learner[ _-]?id|email address)[{_JS_WS}]*[:=]",
    re.IGNORECASE,
)

MAX_PROBLEMS = 8
MAX_SUPPORTS = 18


def _utf16_len(text: str) -> int:
    """``String.prototype.length``: UTF-16 code units, which is what the kit's
    limits count."""
    return len(text) + sum(1 for ch in text if ord(ch) > 0xFFFF)


def _text_rule(value: Any, limit: int) -> str | None:
    """Why ``value`` is not the kit's ``safeText``; ``None`` when it is."""
    if not isinstance(value, str):
        return "type"
    if _SURROGATE_RE.search(value):
        return "unpaired_surrogate"
    if not value or _EDGE_WS_RE.search(value):
        return "blank_or_untrimmed"
    if _utf16_len(value) > limit:
        return "too_long"
    if _CONTROL_RE.search(value):
        return "control_character"
    if _DENY_SENSITIVE_RE.search(value):
        return "sensitive_text"
    return None


def _sensitive_category(key: Any) -> str | None:
    normal = _KEY_NORMAL_RE.sub("", str(key).lower())
    for category, names in _SENSITIVE_FIELDS.items():
        if normal in names:
            return category
    return None


@dataclass(frozen=True)
class StudioRequest:
    """A validated envelope. ``context`` keeps the caller's key order, which is
    the order the user message is serialized in."""

    context: dict[str, Any]
    repair_issues: tuple[str, ...] = ()

    @property
    def attempt(self) -> int:
        """1 for a first request, 2 when the caller sent a repair block."""
        return 2 if self.repair_issues else 1


class _Problems:
    def __init__(self) -> None:
        self.items: list[dict[str, str]] = []

    def add(self, path: str, rule: str) -> None:
        entry = {"path": path, "rule": rule}
        if entry not in self.items:
            self.items.append(entry)

    def unknown_keys(self, value: dict, allowed: tuple[str, ...], path: str) -> None:
        for key in value:
            if key in allowed:
                continue
            category = _sensitive_category(key)
            self.add(path, f"sensitive_field:{category}" if category else "unknown_field")


def _check_list(
    problems: _Problems,
    value: Any,
    path: str,
    *,
    maximum: int,
    allow_empty: bool,
    item_rule: Callable[[Any], str | None],
) -> None:
    if not isinstance(value, list):
        problems.add(path, "type")
        return
    if len(value) > maximum:
        problems.add(path, "too_many")
    if not allow_empty and not value:
        problems.add(path, "empty")
    seen: list[Any] = []
    for index, item in enumerate(value):
        rule = item_rule(item)
        if rule:
            problems.add(f"{path}[{index}]", rule)
        elif item in seen:
            problems.add(path, "duplicate")
        seen.append(item)


def _check_source_materials(problems: _Problems, value: Any, path: str) -> None:
    if not isinstance(value, list):
        problems.add(path, "type")
        return
    if len(value) > 8:
        problems.add(path, "too_many")
    total = 0
    for index, material in enumerate(value):
        here = f"{path}[{index}]"
        if not isinstance(material, dict):
            problems.add(here, "type")
            continue
        problems.unknown_keys(material, ("label", "text"), here)
        label_rule = _text_rule(material.get("label"), 160)
        if label_rule:
            problems.add(f"{here}.label", "required" if "label" not in material else label_rule)
        body = material.get("text")
        if not isinstance(body, str):
            problems.add(f"{here}.text", "required" if "text" not in material else "type")
            continue
        # Paragraph breaks are allowed in an excerpt and nowhere else.
        body_rule = _text_rule(_NEWLINE_RE.sub(" ", body), 4000)
        if body_rule is None and _utf16_len(body) > 4000:
            body_rule = "too_long"
        if body_rule:
            problems.add(f"{here}.text", body_rule)
        if isinstance(material.get("label"), str):
            total += _utf16_len(material["label"]) + _utf16_len(body)
    if total > 12000:
        problems.add(path, "total_too_long")


def _as_integer(value: Any) -> int | None:
    """``Number.isInteger``: an integer, or a JSON number written ``2.0``
    (which the kit's builder also accepts and serializes as ``2``). A bool is
    not a number here."""
    if type(value) is int:
        return value
    if type(value) is float and value.is_integer() and abs(value) < 2**53:
        return int(value)
    return None


def _int_rule(value: Any, low: int, high: int) -> str | None:
    """Why ``value`` is not an integer in ``low..high``."""
    number = _as_integer(value)
    if number is None:
        return "type"
    return None if low <= number <= high else "out_of_range"


def _check_context(problems: _Problems, ctx: Any) -> None:
    path = "context"
    if not isinstance(ctx, dict):
        problems.add(path, "type")
        return
    problems.unknown_keys(ctx, CONTEXT_FIELDS, path)

    def text(name: str, limit: int, *, optional: bool = False) -> None:
        if name not in ctx:
            if not optional:
                problems.add(f"{path}.{name}", "required")
            return
        rule = _text_rule(ctx[name], limit)
        if rule:
            problems.add(f"{path}.{name}", rule)

    text("objective", 900)
    text("instructionalLevel", 240)
    text("language", 80)
    text("subject", 160)
    text("audienceBand", 160, optional=True)
    text("functioningLevel", 40, optional=True)
    text("priorEvidence", 650, optional=True)

    grade = ctx.get("targetGrade")
    if "targetGrade" not in ctx:
        problems.add(f"{path}.targetGrade", "required")
    elif not isinstance(grade, str):
        problems.add(f"{path}.targetGrade", "type")
    elif not _TARGET_GRADE_RE.fullmatch(grade):
        problems.add(f"{path}.targetGrade", "unsupported_value")

    if "sourceMaterials" in ctx:
        _check_source_materials(problems, ctx["sourceMaterials"], f"{path}.sourceMaterials")

    if "rubricCriteria" not in ctx:
        problems.add(f"{path}.rubricCriteria", "required")
    else:
        _check_list(
            problems,
            ctx["rubricCriteria"],
            f"{path}.rubricCriteria",
            maximum=12,
            allow_empty=False,
            item_rule=lambda v: _text_rule(v, 450),
        )
    if "supports" not in ctx:
        problems.add(f"{path}.supports", "required")
    else:
        _check_list(
            problems,
            ctx["supports"],
            f"{path}.supports",
            maximum=MAX_SUPPORTS,
            allow_empty=True,
            item_rule=lambda v: _text_rule(v, 260),
        )

    if "maxChoices" in ctx:
        rule = _int_rule(ctx["maxChoices"], 1, 12)
        if rule:
            problems.add(f"{path}.maxChoices", rule)
    if "stepCount" not in ctx:
        problems.add(f"{path}.stepCount", "required")
    else:
        rule = _int_rule(ctx["stepCount"], 1, 8)
        if rule:
            problems.add(f"{path}.stepCount", rule)

    if "allowedTools" not in ctx:
        problems.add(f"{path}.allowedTools", "required")
    else:
        _check_list(
            problems,
            ctx["allowedTools"],
            f"{path}.allowedTools",
            maximum=len(TOOLS),
            allow_empty=False,
            item_rule=lambda v: (
                "type" if not isinstance(v, str) else None if v in TOOLS else "unsupported_value"
            ),
        )

    assets = ctx.get("allowedAssets")
    if "allowedAssets" not in ctx:
        problems.add(f"{path}.allowedAssets", "required")
    elif not isinstance(assets, dict):
        problems.add(f"{path}.allowedAssets", "type")
    else:
        problems.unknown_keys(assets, ASSET_KINDS, f"{path}.allowedAssets")
        for kind in ASSET_KINDS:
            here = f"{path}.allowedAssets.{kind}"
            if kind not in assets:
                problems.add(here, "required")
                continue
            _check_list(
                problems,
                assets[kind],
                here,
                maximum=64,
                allow_empty=True,
                item_rule=lambda v: (
                    "type"
                    if not isinstance(v, str)
                    else None
                    if _ALIAS_RE.fullmatch(v) and v not in _RESERVED_ALIASES
                    else "pattern"
                ),
            )


def validate_studio_request(raw: Any) -> tuple[StudioRequest | None, list[dict[str, str]]]:
    """``(request, [])`` for a valid envelope, ``(None, problems)`` otherwise.

    Every problem is ``{path, rule}``. Paths name declared fields and list
    positions only; an undeclared field is reported at its parent, with its
    category when it is a known-sensitive name and never with the name or the
    value the caller sent."""
    problems = _Problems()
    if not isinstance(raw, dict):
        return None, [{"path": "$", "rule": "type"}]
    problems.unknown_keys(raw, ENVELOPE_FIELDS, "$")
    if "context" not in raw:
        problems.add("context", "required")
    else:
        _check_context(problems, raw["context"])

    issues: tuple[str, ...] = ()
    if "repair" in raw:
        repair = raw["repair"]
        if not isinstance(repair, dict):
            problems.add("repair", "type")
        else:
            problems.unknown_keys(repair, ("issues",), "repair")
            listed = repair.get("issues")
            if "issues" not in repair:
                problems.add("repair.issues", "required")
            elif not isinstance(listed, list):
                problems.add("repair.issues", "type")
            elif not listed:
                problems.add("repair.issues", "empty")
            elif len(listed) > 8:
                problems.add("repair.issues", "too_many")
            else:
                for index, code in enumerate(listed):
                    if not isinstance(code, str) or code not in REPAIR_CODES:
                        # Issue codes only: free text has no place in a repair.
                        problems.add(f"repair.issues[{index}]", "unsupported_value")
                issues = tuple(dict.fromkeys(c for c in listed if isinstance(c, str)))
    if problems.items:
        return None, problems.items
    # A detached copy: the request the route holds is never the caller's object.
    context = json.loads(protocol.js_json(raw["context"]))
    for name in ("stepCount", "maxChoices"):
        if name in context:
            context[name] = _as_integer(context[name])
    return StudioRequest(context=context, repair_issues=issues), []


# ── the canonical messages ────────────────────────────────────────────────


@dataclass(frozen=True)
class StudioMessages:
    system: str
    user: str
    system_sha256: str
    user_sha256: str

    def digests(self) -> dict[str, str]:
        return {"systemSha256": self.system_sha256, "userSha256": self.user_sha256}


def build_messages(request: StudioRequest) -> StudioMessages:
    """The system and user messages for one request.

    System: the kit's system prompt, verbatim, with the schema appended as the
    kit's builder appends it. User: ``{"context": …}``, plus
    ``"repair": {"issues": […]}`` on a repair attempt. Every string from the
    caller, source excerpts included, sits inside that JSON document and
    nowhere in the system message."""
    system = protocol.system_message()
    envelope: dict[str, Any] = {"context": request.context}
    if request.repair_issues:
        envelope["repair"] = {"issues": list(request.repair_issues)}
    user = protocol.js_json(envelope)
    return StudioMessages(
        system=system,
        user=user,
        system_sha256=protocol.sha256_hex(system),
        user_sha256=protocol.sha256_hex(user),
    )


_SHA256_RE = re.compile(r"[0-9a-f]{64}")


def expected_digest_problems(expected: Any, messages: StudioMessages) -> list[dict[str, str]]:
    """Compare the digests a caller pinned with the messages this service
    built. The caller's runtime builds the same two strings; a difference
    means the two sides would not be sending the same bytes, so nothing is
    sent."""
    if expected is None:
        return []
    if not isinstance(expected, dict):
        return [{"path": "studio_message_digests", "rule": "type"}]
    problems: list[dict[str, str]] = []
    for key in expected:
        if key not in ("system_sha256", "user_sha256"):
            problems.append({"path": "studio_message_digests", "rule": "unknown_field"})
    for key, actual in (
        ("system_sha256", messages.system_sha256),
        ("user_sha256", messages.user_sha256),
    ):
        if key not in expected:
            continue
        sent = expected[key]
        if not isinstance(sent, str) or not _SHA256_RE.fullmatch(sent):
            problems.append({"path": f"studio_message_digests.{key}", "rule": "pattern"})
        elif sent != actual:
            problems.append({"path": f"studio_message_digests.{key}", "rule": "digest_mismatch"})
    return problems


# ── structured output ─────────────────────────────────────────────────────

STRUCTURED_OUTPUT_ENV = "AIVO_LESSON_STUDIO_STRUCTURED_OUTPUT"
STRUCTURED_JSON_OBJECT = "json_object"
STRUCTURED_KIT_SCHEMA = "kit_schema"


def structured_output_mode() -> str:
    """How the reply format is constrained at the model plane.

    ``json_object`` (the default): the plane is asked for one JSON object. The
    full contract is still in the system message, which is what the kit
    provides for "a model that can only return JSON text".

    ``kit_schema``: the kit schema is passed as the response format. Set it
    only where the serving plane accepts the schema's Draft 7 keywords. The
    owned plane's bounded-schema guardrail in this repository does not: it
    refuses ``$ref``, ``$id``, ``definitions``, ``allOf``, ``anyOf``,
    ``if``/``then``, ``not``, ``uniqueItems`` and a depth above 8, and answers
    a terminal refusal (tests/test_lesson_studio_v1.py pins this against the
    plane's own code).

    Either way the full local validator runs on every reply."""
    raw = os.environ.get(STRUCTURED_OUTPUT_ENV, "").strip().lower()
    return STRUCTURED_KIT_SCHEMA if raw == STRUCTURED_KIT_SCHEMA else STRUCTURED_JSON_OBJECT


def plane_response_schema(mode: str) -> dict[str, Any]:
    """``responseSchema`` for the owned plane (a JSON Schema, checked by the
    plane's guardrail before a runtime and against the answer after)."""
    return protocol.response_schema() if mode == STRUCTURED_KIT_SCHEMA else {"type": "object"}


def hosted_response_format(mode: str) -> dict[str, Any]:
    """``response_format`` for the operator-enabled hosted fallback."""
    if mode == STRUCTURED_KIT_SCHEMA:
        return {
            "type": "json_schema",
            "json_schema": {"name": "aivo_lesson_v1", "schema": protocol.response_schema()},
        }
    return {"type": "json_object"}


# ── reply validation ──────────────────────────────────────────────────────

_SCHEMA_ISSUE_RE = re.compile(r"(\$\S*) failed (\w+)\.")
#: The vendored validator's non-schema messages → a rule name.
_TRANSPORT_RULES: tuple[tuple[str, str], ...] = (
    ("duplicate JSON property", "duplicate_property"),
    ("non-JSON number", "non_json_number"),
    ("byte limit", "size"),
    ("not a supported JSON value", "unsupported_value"),
    ("must be valid UTF-8 JSON", "json"),
    ("must be UTF-8 JSON", "json"),
)


@dataclass
class ReplyVerdict:
    """What the local validation established about one reply."""

    outcome: str
    #: Repair issue codes, in the order found.
    issues: list[str] = field(default_factory=list)
    #: ``{path, rule}`` — schema paths and rule names, never reply text.
    violations: list[dict[str, str]] = field(default_factory=list)
    #: The decoded lesson when the structure passed (even on a context
    #: mismatch); never returned to a caller unless the outcome is accepted.
    lesson: dict[str, Any] | None = None
    truncation_evidence: str | None = None

    @property
    def structurally_valid(self) -> bool:
        return self.lesson is not None

    def codes(self) -> list[str]:
        return [f"{v['path']}:{v['rule']}" for v in self.violations]


def _looks_cut_off(text: str) -> bool:
    """A reply that began as a JSON object and ended before it was closed."""
    stripped = text.strip()
    if not stripped.startswith("{"):
        return False
    try:
        json.loads(stripped)
    except json.JSONDecodeError as exc:
        return exc.msg.startswith("Unterminated string") or exc.pos >= len(stripped)
    except (ValueError, RecursionError):
        return False
    return False


def check_structure(
    text: Any, *, finish_reason: str | None = None, output_bound_reached: bool = False
) -> ReplyVerdict:
    """Size, strict JSON, duplicate keys and the full schema on a raw reply.

    A reply the provider cut off is ``truncated`` (stop), not a structural
    mismatch: the evidence is the provider's finish reason, an output-token
    count at the request's bound, or a JSON object that ends unclosed."""
    error_type = protocol.protocol_error()
    try:
        lesson = protocol.parse_lesson(text)
    except error_type as exc:
        raw_issues = list(getattr(exc, "issues", ()))
    else:
        try:
            canonical_json(lesson).encode("utf-8")
        except UnicodeEncodeError:
            return ReplyVerdict(
                OUTCOME_STRUCTURAL,
                issues=["invalid_json"],
                violations=[{"path": "$", "rule": "unpaired_surrogate"}],
            )
        return ReplyVerdict(OUTCOME_ACCEPTED, lesson=lesson)

    violations: list[dict[str, str]] = []
    json_level = False
    for issue in raw_issues:
        match = _SCHEMA_ISSUE_RE.fullmatch(issue)
        if match:
            violations.append({"path": match.group(1), "rule": match.group(2)})
            continue
        json_level = True
        rule = next((r for marker, r in _TRANSPORT_RULES if marker in issue), "json")
        violations.append({"path": "$", "rule": rule})
    if json_level and isinstance(text, str):
        evidence = (
            "finish_reason"
            if finish_reason == "length"
            else "output_token_bound"
            if output_bound_reached
            else "unterminated_json"
            if _looks_cut_off(text)
            else None
        )
        if evidence:
            return ReplyVerdict(
                OUTCOME_TRUNCATED,
                violations=[{"path": "$", "rule": "truncated"}],
                truncation_evidence=evidence,
            )
    return ReplyVerdict(
        OUTCOME_STRUCTURAL,
        issues=["invalid_json" if json_level else "invalid_payload"],
        violations=violations,
    )


def check_context(lesson: dict[str, Any], context: dict[str, Any]) -> list[dict[str, str]]:
    """The reference CLI's ``--against`` checks: the requested step count, the
    tool grants, the choice limit on mark steps and the asset grants. Each
    violation carries the repair code the kit's compiler gives the same fault."""
    found: list[dict[str, str]] = []
    steps = lesson["steps"]
    if len(steps) != context["stepCount"]:
        found.append({"path": "$.steps", "rule": "step_count", "code": "step_count"})
    limit = context.get("maxChoices")
    for index, step in enumerate(steps):
        here = f"$.steps[{index}]"
        if step["tool"] == "mark" and limit is not None and len(step["options"]) > limit:
            found.append(
                {"path": f"{here}.options", "rule": "choice_limit", "code": "choice_limit"}
            )
        if step["tool"] not in context["allowedTools"]:
            found.append({"path": f"{here}.tool", "rule": "tool_grant", "code": "disallowed_tool"})
        for kind in ASSET_KINDS:
            alias = step.get(kind)
            if alias is not None and alias not in context["allowedAssets"][kind]:
                found.append(
                    {"path": f"{here}.{kind}", "rule": "asset_grant", "code": "asset_unavailable"}
                )
    return found


def evaluate_reply(
    text: Any,
    context: dict[str, Any],
    *,
    finish_reason: str | None = None,
    output_bound_reached: bool = False,
) -> ReplyVerdict:
    """Structure first, then the request's grants. The reply is not changed."""
    verdict = check_structure(
        text, finish_reason=finish_reason, output_bound_reached=output_bound_reached
    )
    if verdict.outcome != OUTCOME_ACCEPTED or verdict.lesson is None:
        return verdict
    mismatches = check_context(verdict.lesson, context)
    if not mismatches:
        return verdict
    return ReplyVerdict(
        OUTCOME_CONTEXT,
        issues=list(dict.fromkeys(m["code"] for m in mismatches)),
        violations=[{"path": m["path"], "rule": m["rule"]} for m in mismatches],
        lesson=verdict.lesson,
    )


def canonical_json(value: Any) -> str:
    """The kit's ``canonical`` serialization (``generate.ts``): object keys
    sorted, no spaces. ``sha256`` of it is the runtime's ``contentSha256``."""
    return json.dumps(
        value, ensure_ascii=False, separators=(",", ":"), sort_keys=True, allow_nan=False
    )


# ── the learner-facing text ───────────────────────────────────────────────

_SENTENCE_END = (".", "!", "?", ":", ";", chr(0x2026))


def learner_facing_fields(lesson: dict[str, Any]) -> list[tuple[str, str]]:
    """``(path, text)`` for every field a learner reads, in reading order: the
    lesson title, then for each step its title, goal, materials, prompt,
    options, hint, feedback, transfer and access text, then its table caption
    and cells. Field names, tool names, the schema version and asset aliases
    are not learner text and are left out."""
    fields: list[tuple[str, str]] = [("$.title", lesson["title"])]
    for index, step in enumerate(lesson["steps"]):
        here = f"$.steps[{index}]"
        fields.append((f"{here}.title", step["title"]))
        fields.append((f"{here}.goal", step["goal"]))
        fields.extend((f"{here}.materials[{i}]", m) for i, m in enumerate(step["materials"]))
        fields.append((f"{here}.prompt", step["prompt"]))
        fields.extend((f"{here}.options[{i}]", o) for i, o in enumerate(step["options"]))
        for name in ("hint", "feedback", "transfer", "access"):
            fields.append((f"{here}.{name}", step[name]))
        table = step.get("table")
        if table:
            fields.append((f"{here}.table.caption", table["caption"]))
            for r, row in enumerate(table["rows"]):
                fields.extend((f"{here}.table.rows[{r}][{c}]", cell) for c, cell in enumerate(row))
    return fields


def learner_facing_text(lesson: dict[str, Any]) -> str:
    """The text the content gates read: one field per line, and a field with
    no closing punctuation gets a full stop.

    A title, an option label or a table cell is therefore its own sentence. It
    cannot run into the next field and be measured as one long sentence, and a
    number in one table cell cannot join the next cell's number into something
    shaped like a telephone or card number."""
    lines = []
    for _path, text in learner_facing_fields(lesson):
        line = " ".join(text.split())
        lines.append(line if line.endswith(_SENTENCE_END) else f"{line}.")
    return "\n".join(lines)


# ── the reading level ─────────────────────────────────────────────────────

_LEADING_GRADE_RE = re.compile(
    r"\s*(pre[\s-]?k(?:indergarten)?|kindergarten|grade\s+\d{1,2}|\d{1,2}(?:st|nd|rd|th)\s+grade)\b",
    re.IGNORECASE,
)


def instructional_level_grade(instructional_level: str) -> str | None:
    """The exact grade ``instructionalLevel`` names, when it names one.

    The field is free text ("Grade 4", "Kindergarten", "Grade 8 force and
    distance; short source sentences"). The whole value is tried first, then
    a leading grade phrase. ``None`` when neither resolves."""
    exact = normalize_exact_grade(instructional_level)
    if exact is not None:
        return exact
    match = _LEADING_GRADE_RE.match(instructional_level)
    return normalize_exact_grade(match.group(1)) if match else None


@dataclass(frozen=True)
class ReadingLevel:
    """The level the readability gate is run at, and where it came from."""

    level: str
    source: str  # reading_demand | instructional_level
    reading_demand: str
    reading_demand_source: str
    instructional_grade: str | None

    def receipt(self) -> dict[str, Any]:
        return {
            "gate_level": self.level,
            "gate_level_source": self.source,
            "reading_demand": self.reading_demand,
            "reading_demand_source": self.reading_demand_source,
            "instructional_level_grade": self.instructional_grade,
            "max_allowed_grade": readability_ceiling(self.level),
        }


def resolve_reading_level(
    instructional_level: str, *, reading_demand: str, reading_demand_source: str
) -> ReadingLevel:
    """The readability level for a studio lesson: the more protective of the
    caller's reading demand and the grade ``instructionalLevel`` names.

    ``reading_demand`` is the level the route already resolves for every
    generation (the teaching contract, then the instructional context, then
    the access constraints, then ``delivery_level``). The model is told
    ``instructionalLevel``; when that names a lower grade, the lesson was
    asked for at that grade and is checked at it. The threshold is the
    existing ``readability_ceiling`` of whichever level is chosen."""
    grade = instructional_level_grade(instructional_level)
    if grade is not None and readability_ceiling(grade) < readability_ceiling(reading_demand):
        return ReadingLevel(
            grade, "instructional_level", reading_demand, reading_demand_source, grade
        )
    return ReadingLevel(
        reading_demand, "reading_demand", reading_demand, reading_demand_source, grade
    )


# ── reconciliation with the governed scope ────────────────────────────────


def reconcile_context(
    context: dict[str, Any],
    *,
    grade_target: str,
    contract: dict[str, Any] | None,
    choice_limit: int | None,
    resolve_locale: Callable[[str | None], str | None],
    response_language: str | None = None,
) -> tuple[list[dict[str, str]], dict[str, str]]:
    """Check the public context against what the request is governed by.

    The system message is the kit's, verbatim, so the teaching block the
    ``LESSON_SHELL`` path appends cannot be appended here. What the contract
    requires has to be IN the context the caller built, and a context that
    contradicts it is refused before any model call.

    Returns ``(problems, compared)``. ``compared`` records, per field, whether
    the two sides were compared (``match``) or could not be (``not_compared``)
    — a free-text subject or language this service cannot resolve is never
    reported as reconciled."""
    problems: list[dict[str, str]] = []
    compared: dict[str, str] = {}

    target = normalize_exact_grade(context["targetGrade"])
    loose = normalize_exact_grade(grade_target)
    if loose is None or target is None:
        compared["grade_target"] = "not_compared"
    elif loose != target:
        problems.append({"path": "context.targetGrade", "rule": "grade_target_mismatch"})
    else:
        compared["grade_target"] = "match"

    if response_language:
        # The request's lesson language (K-T3) and the language the model is
        # told to write in must be the same one.
        asked = resolve_locale(response_language)
        written = resolve_locale(context["language"])
        if asked is None or written is None:
            compared["response_language"] = "not_compared"
        elif asked != written:
            problems.append({"path": "context.language", "rule": "response_language_mismatch"})
        else:
            compared["response_language"] = "match"

    limit = choice_limit
    if contract is not None:
        grade = contract["grade"]
        # ``presentation`` is the enrolled grade, shown age-respectfully. A
        # bridge or individualized objective may target another grade, so the
        # comparison is made for the enrolled curriculum only.
        if contract["objective"]["kind"] != "enrolled_curriculum" or grade["presentation"] is None:
            compared["contract_grade"] = "not_compared"
        elif target != grade["presentation"]:
            problems.append({"path": "context.targetGrade", "rule": "teaching_contract_grade"})
        else:
            compared["contract_grade"] = "match"

        subject = _canonicalize_subject(context["subject"])
        if subject is None:
            compared["contract_subject"] = "not_compared"
        elif subject != contract["subject"]["id"]:
            problems.append({"path": "context.subject", "rule": "teaching_contract_subject"})
        else:
            compared["contract_subject"] = "match"

        locale = resolve_locale(context["language"])
        governed = resolve_locale(contract["language"]["actualResponse"])
        if locale is None or governed is None:
            compared["contract_language"] = "not_compared"
        elif locale != governed:
            problems.append({"path": "context.language", "rule": "teaching_contract_language"})
        else:
            compared["contract_language"] = "match"

        floor = contract["supports"]["floor"]["maxChoices"]
        if isinstance(floor, int) and not isinstance(floor, bool):
            limit = floor if limit is None else min(limit, floor)

    if limit is not None:
        sent = context.get("maxChoices")
        if "mark" not in context["allowedTools"]:
            compared["choice_limit"] = "not_applicable"
        elif sent is None:
            problems.append({"path": "context.maxChoices", "rule": "choice_limit_missing"})
        elif sent > limit:
            problems.append({"path": "context.maxChoices", "rule": "choice_limit_exceeds_plan"})
        else:
            compared["choice_limit"] = "match"
    return problems, compared


def mark_choice_view(lesson: dict[str, Any]) -> dict[str, Any]:
    """The selectable choice sets of a lesson, for the required-supports
    check: the options of ``mark`` steps only. An ordering bank, compose
    fields and board pieces are not simultaneous choices."""
    return {
        "steps": [
            {"id": f"step {index + 1}", "options": list(step["options"])}
            for index, step in enumerate(lesson["steps"])
            if step["tool"] == "mark"
        ]
    }


# ── the routed-pool and hosted-fallback reply contract ────────────────────


class StudioReply:
    """A structurally valid, granted reply as the gateway's validation stages
    see it: ``model_dump`` yields the learner-facing text, so every stage that
    reads visible text reads what a learner would."""

    def __init__(self, lesson: dict[str, Any]):
        self.lesson = lesson

    def model_dump(self) -> dict[str, str]:
        return {"text": learner_facing_text(self.lesson)}


def make_response_validator(
    context: dict[str, Any], holder: dict[str, Any]
) -> Callable[[str], tuple[Any, list[str]]]:
    """The reply contract for the gateway paths that validate before they
    return (the routed pools and the hosted fallback). The last verdict is
    left in ``holder['verdict']`` so the route can report the same typed
    outcome whichever path produced the reply."""

    def _validate(text: str) -> tuple[Any, list[str]]:
        verdict = evaluate_reply(text, context)
        holder["verdict"] = verdict
        if verdict.outcome != OUTCOME_ACCEPTED or verdict.lesson is None:
            return None, verdict.codes() or [f"$:{verdict.outcome}"]
        return StudioReply(verdict.lesson), []

    return _validate


# ── plane refusals ────────────────────────────────────────────────────────


def classify_plane_refusal(reason_codes: list[str]) -> tuple[str, list[str]]:
    """``(outcome, repair codes)`` for a terminal refusal from the owned plane.

    The plane validates a structured answer itself and reports a malformed
    one as a refusal (``structured.output_not_json`` /
    ``structured.output_invalid``). That is a malformed reply, which the
    caller may repair, and not a model declining the request. A privacy
    guardrail is a privacy denial. A schema the plane will not accept is a
    configuration fault, reported as unavailable. Everything else is a
    refusal."""
    codes = [str(c) for c in reason_codes]
    if any(c.startswith("structured.output_not_json") for c in codes):
        return OUTCOME_STRUCTURAL, ["invalid_json"]
    if any(c.startswith("structured.output_invalid") for c in codes):
        return OUTCOME_STRUCTURAL, ["invalid_payload"]
    if any(c.startswith("structured.schema_out_of_bounds") for c in codes):
        return OUTCOME_UNAVAILABLE, []
    if any(c.startswith("privacy.") for c in codes):
        return OUTCOME_PRIVACY, []
    return OUTCOME_REFUSED, []


#: Gateway validation stage → the typed outcome when that stage failed.
_STAGE_OUTCOMES: dict[str, str] = {
    "safety_escalation": OUTCOME_SAFETY,
    "age_appropriateness": OUTCOME_SAFETY,
    "pii": OUTCOME_PRIVACY,
}


def classify_failed_stages(stages: list[dict[str, Any]]) -> tuple[str, list[str]] | None:
    """``(outcome, rule names)`` for gateway validation stages that failed
    after the reply contract passed. ``None`` when only the reply contract
    (the ``schema`` stage) failed — the validator's own verdict stands."""
    names = [str(s.get("stage")) for s in stages if s.get("stage") != "schema"]
    if not names:
        return None
    for name in names:
        if name in _STAGE_OUTCOMES:
            return _STAGE_OUTCOMES[name], names
    return OUTCOME_QUALITY, names
