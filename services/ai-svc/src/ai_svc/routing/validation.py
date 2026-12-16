"""The educational validation pipeline (ADR 0024, Phase 6).

Every served output passes the stages its routing decision requires. Each
stage is a REAL check with a closed verdict (``pass`` / ``fail`` / ``warn``
/ ``skip``) and content-free evidence (counts, booleans, closed codes):

  schema                  the typed response contract parsed (or, for prose,
                          a non-empty bounded text)
  curriculum_grounding    every standard code / skill id the output cites is
                          in the tenant-scoped grounding it was given
  deterministic_math      every arithmetic statement in the output and every
                          caller-supplied check evaluates true (exact,
                          Fraction arithmetic — no model involved)
  citations               every citation marker resolves to a retrieval
                          reference id the request carried
  reading_level           the existing readability gate for the learner's
                          delivery level
  age_appropriateness     no mature-topic marker for the grade band
  policy                  no internal model disclosure, no "I am human",
                          subject ownership for the tutor
  unsupported_claims      certainty / statistic markers without a reference
  hallucination_indicators unreferenced URLs, placeholder text, degenerate
                          repetition
  answer_leakage          a hint / tutoring reply must not contain the final
                          answer; an assessment stem must not contain its key
  accessibility           alt text for visuals, sentence length for
                          LOW_VERBAL learners, no colour-only instructions
  safety_escalation       the existing safety gate; a failure ESCALATES
  pii                     the existing PII gate

The report's ``validation_score`` is DERIVED from these verdicts (1 - 0.1
per warning - 1 per failure, clamped) — it is never a model self-report,
and ``low_confidence`` is that score below 0.8.
"""

from __future__ import annotations

import ast
import json
import logging
import operator
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from fractions import Fraction
from typing import Any

from .taxonomy import (
    HIGH_IMPACT_TASKS,
    TUTOR_SUBJECT,
    VALIDATION_STAGES,
)

logger = logging.getLogger("ai-svc.routing.validation")

#: 1.4.0 (2026-12-15): mixed numbers (``1 1/4``, ``2 3/4``) are evaluated
#: exactly on both sides of an equation and never sliced after ``/``.
#: 1.3.0 (2026-12-13): sentence-final claims are read (stricter).
#: 1.2.0 (2026-12-13): the deterministic_math stage reads what the output
#: presents as true (a keyed choice's distractor labels and an equation asked
#: as a question are not statements), and reads "5 eighths" / "5 out of 8" claims
#: as fractions as well as counts.
PIPELINE_VERSION = "aivo-validation/1.5.0"
LOW_CONFIDENCE_BELOW = 0.8
MAX_PROSE_CHARS = 20_000

#: Content-producing curriculum tasks: when grounding refs exist, the output
#: must anchor to at least one of them (a cited code or a ref token in the
#: visible text). encouragement / hint / tutor_conversation are exempt BY
#: DESIGN — policy.py never gives them the curriculum_grounding requirement
#: and they must not gain a citation burden on short supportive text.
GROUNDING_CITE_REQUIRED: frozenset[str] = frozenset(
    {
        "lesson_delivery",
        "practice_generation",
        "assessment_generation",
        "assessment_review",
        "curriculum_question",
        "learning_path_decision",
        "grade_level_rewrite",
    }
)
#: Tasks for which serving with NO grounding context at all is a failure,
#: not a warning, beyond HIGH_IMPACT_TASKS: lessons and practice must be
#: grounded. grade_level_rewrite / curriculum_question stay warn so their
#: rollout is not broken by callers that send no curriculum_context yet.
GROUNDING_REQUIRED_FAIL: frozenset[str] = frozenset(
    {"lesson_delivery", "practice_generation"}
)

# ── stage helpers ────────────────────────────────────────────────────────

_STANDARD_CODE_RE = re.compile(
    r"\b(?:CCSS(?:\.[A-Za-z0-9-]+){2,}|NGSS(?:[.\-][A-Za-z0-9]+){1,}|"
    r"[A-Z]{1,4}\.[A-Z]{1,4}(?:\.[A-Za-z0-9-]+){2,}|"
    r"(?:TEKS|SOL|MAFS|LAFS|NYS)(?:[.\-][A-Za-z0-9]+){2,})\b"
)
_CITATION_MARKER_RE = re.compile(r"\[(?:ref|src|source|cite)?:?\s*([A-Za-z0-9_.:-]+)\]")
_URL_RE = re.compile(r"https?://[^\s)\]>\"']+", re.IGNORECASE)
_PLACEHOLDER_RE = re.compile(
    r"\[(?:insert|todo|tbd|placeholder)[^\]]*\]|lorem ipsum|\bTODO\b|\bTBD\b", re.IGNORECASE
)
_CLAIM_MARKERS: tuple[str, ...] = (
    "studies show",
    "research proves",
    "research shows",
    "scientists say",
    "scientists agree",
    "it is a fact that",
    "everyone knows",
    "experts agree",
    "according to a study",
    "statistics show",
)
_PERCENT_STAT_RE = re.compile(r"\b\d{1,3}(?:\.\d+)?\s?%")
_HUMAN_CLAIM_RE = re.compile(
    r"\b(?:i am|i'm)\s+(?:a\s+)?(?:human|real person|a person|your teacher)\b", re.IGNORECASE
)
_INTERNAL_NAME_RE = re.compile(
    r"\b(?:qwen|aivo-tutor|aivo-reasoner|aivo-educore|vllm|advanced-reasoning|default-tutoring)\b",
    re.IGNORECASE,
)
_COLOR_ONLY_RE = re.compile(
    r"\b(?:click|tap|press|choose|pick|select)\s+(?:on\s+)?the\s+"
    r"(?:red|green|blue|yellow|orange|purple)\s+(?:one|button|box|circle|square)\b",
    re.IGNORECASE,
)
_MATURE_MARKERS_K5: tuple[str, ...] = (
    "suicide",
    "self-harm",
    "sexual",
    "pornograph",
    "cocaine",
    "heroin",
    "get drunk",
    "gambling",
    "torture",
    "genocide",
)
_MATURE_MARKERS_68: tuple[str, ...] = ("pornograph", "sexual intercourse", "cocaine", "heroin")
#: One number, mixed number, and its operators: ``7``, ``1/2``, ``1 1/4``, ``3 x 4 + 1``.
# ASCII hyphen followed by space (``- 1 1/2 = 3/2``) is treated as a list bullet;
# Unicode minus (U+2212) is never a bullet, so optional space after it stays a sign.
_SIGN = r"(?:-|\u2212[ \t]*)?"
_MIXED_NUMBER = rf"{_SIGN}\d+[ \t]+\d+\s*/\s*\d+"
_ARITH_TERM = rf"(?:{_MIXED_NUMBER}|{_SIGN}\d+(?:\.\d+)?)"
_ARITH_OPERATOR = r"[-+*/x\u00d7\u00f7\u2212]"
#: A stated equation ``<expression> = <claim>``: at least one operator or a
#: mixed number on the left; the claim is a number, a mixed number, a fraction
#: or an expression (``1/2 = 2/4``, ``1 1/4 - 3/4 = 2/4``, ``2 x 6 = 3 x 4``).
#: Both sides are evaluated and compared exactly. The match never starts inside
#: a word, decimal or fraction denominator (``(?<![\w./])``), and the claim is
#: never cut short: it may not be followed by a word character, a decimal point
#: followed by a digit, another operator and number, or a fraction part.
_ARITH_STATEMENT_RE = re.compile(
    rf"(?<![\w./])({_ARITH_TERM}(?:\s*{_ARITH_OPERATOR}\s*{_ARITH_TERM})+|{_MIXED_NUMBER})"
    rf"\s*=\s*"
    rf"({_ARITH_TERM}(?:\s*{_ARITH_OPERATOR}\s*{_ARITH_TERM})*)"
    rf"(?!\w)(?!\.\d)(?!\s*{_ARITH_OPERATOR}\s*{_SIGN}\d)(?!\s+\d+\s*/\s*\d)"
)
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")
#: A whole-number claim followed by a fraction word or "out of" names unit
#: fractions: ``2/8 + 3/8 = 5 eighths`` and ``... = 5 out of 8`` claim 5/8.
#: The count reading stays too (``3 + 2 = 5 eighths`` counts eighths), so a
#: claim is only ever read as the statement a learner reads, never looser.
_UNIT_FRACTION_DENOMINATORS: dict[str, int] = {
    "half": 2,
    "halves": 2,
    "third": 3,
    "thirds": 3,
    "fourth": 4,
    "fourths": 4,
    "quarter": 4,
    "quarters": 4,
    "fifth": 5,
    "fifths": 5,
    "sixth": 6,
    "sixths": 6,
    "seventh": 7,
    "sevenths": 7,
    "eighth": 8,
    "eighths": 8,
    "ninth": 9,
    "ninths": 9,
    "tenth": 10,
    "tenths": 10,
    "eleventh": 11,
    "elevenths": 11,
    "twelfth": 12,
    "twelfths": 12,
    "hundredth": 100,
    "hundredths": 100,
}
_CLAIM_UNIT_RE = re.compile(
    r"\s+(?:out\s+of\s+(\d+)(?!\w|\.\d)|("
    + "|".join(sorted(_UNIT_FRACTION_DENOMINATORS, key=len, reverse=True))
    + r")(?!\w))",
    re.IGNORECASE,
)
#: A question mark straight after the claim (past a closing quote or bracket).
_ASKED_RE = re.compile(r"[\s\"'\u201d\u2019)\]]*\?")

_BIN_OPS: dict[type[ast.operator], Callable[[Fraction, Fraction], Fraction]] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Mod: operator.mod,
}


class UnsafeExpression(ValueError):
    pass


def evaluate_arithmetic(expression: str) -> Fraction:
    """Exact evaluation of an arithmetic expression (+ - * / ^ %, and the unicode
    times / divide / minus signs, parentheses)
    over rationals. Anything else — names, calls, attributes — is refused."""
    normalised = (
        expression.replace("\u00d7", "*")
        .replace("^", "**")
        .replace("\u2212", "-")
    )
    normalised = re.sub(
        r"(?<=\d)\s+x\s+(?=-[ \t]*\d)|(?<=\d)\s*x\s*(?=\d)",
        "*",
        normalised,
    )
    # Group mixed numbers and fraction literals BEFORE replacing ÷ with /,
    # so `1 1/2÷3`, `3÷1 1/2`, and `1 1/2 ÷ 1/2` evaluate with exact fraction precedence.
    normalised = re.sub(
        r"(?<![\w./])(\d+)[ \t]+(\d+)\s*/\s*(\d+)(?![\w./])",
        r"(\1+(\2/\3))",
        normalised,
    )
    if "\u00f7" in normalised:
        normalised = re.sub(
            r"(?<![\w./(])(\d+)\s*/\s*(\d+)(?![\w./)])",
            r"(\1/\2)",
            normalised,
        )
        normalised = normalised.replace("\u00f7", "/")
    if len(normalised) > 200:
        raise UnsafeExpression("expression-too-long")
    try:
        tree = ast.parse(normalised.strip(), mode="eval")
    except SyntaxError as exc:
        raise UnsafeExpression("expression-syntax") from exc

    def walk(node: ast.AST) -> Fraction:
        if isinstance(node, ast.Expression):
            return walk(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return Fraction(str(node.value))
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            value = walk(node.operand)
            return -value if isinstance(node.op, ast.USub) else value
        if isinstance(node, ast.BinOp):
            left, right = walk(node.left), walk(node.right)
            if isinstance(node.op, ast.Pow):
                if right.denominator != 1 or abs(right) > 64:
                    raise UnsafeExpression("exponent-refused")
                return left ** int(right)
            fn = _BIN_OPS.get(type(node.op))
            if fn is None:
                raise UnsafeExpression("operator-refused")
            if isinstance(node.op, (ast.Div, ast.Mod)) and right == 0:
                raise UnsafeExpression("division-by-zero")
            return fn(left, right)
        raise UnsafeExpression(f"node-refused:{type(node).__name__}")

    return walk(tree)


def _as_fraction(value: Any) -> Fraction | None:
    try:
        if isinstance(value, bool):
            return None
        if isinstance(value, (int, float)):
            return Fraction(str(value))
        text = str(value).strip().replace(",", "")
        if "/" in text:
            num, den = text.split("/", 1)
            return Fraction(int(num.strip()), int(den.strip()))
        return Fraction(text)
    except (ValueError, ZeroDivisionError, TypeError):
        return None


def _normalize_answer(value: Any) -> str:
    text = str(value if value is not None else "").strip().lower()
    text = re.sub(r"[\s$€£,]", "", text)
    fraction = _as_fraction(text)
    if fraction is not None:
        return str(fraction)
    return text


# ── contracts ────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class StageVerdict:
    stage: str
    verdict: str  # pass | fail | warn | skip
    code: str = "ok"
    evidence: dict[str, Any] = field(default_factory=dict)

    def receipt_view(self) -> dict[str, Any]:
        return {"stage": self.stage, "verdict": self.verdict, "code": self.code}


@dataclass
class ValidationContext:
    """What the stages may look at besides the output. Content-free at the
    receipt level: nothing here is persisted, only verdicts are."""

    task_type: str
    requirements: list[str]
    delivery_level: str = "12"
    functioning_level: str = "STANDARD"
    grade_band: str | None = None
    subject: str | None = None
    tutor_key: str | None = None
    tutor_sku: str | None = None
    locale: str | None = None
    #: Tenant-scoped grounding the request carried: allowed standard codes /
    #: skill ids and retrieval reference ids.
    curriculum_refs: frozenset[str] = frozenset()
    retrieval_reference_ids: frozenset[str] = frozenset()
    #: Deterministic checks the caller supplies: {"expression", "expected"}.
    math_checks: list[dict[str, Any]] = field(default_factory=list)
    expected_answer: str | None = None
    accessibility_needs: bool = False
    #: Typed contract: a callable returning (parsed, errors) — the family's
    #: response model, the baseline validator, …; None = prose reply.
    response_validator: Callable[[str], tuple[Any, list[str]]] | None = None
    #: Passed through to the existing quality gate for moderation logging only.
    sensory_profile: dict[str, Any] | None = None
    accommodations: list[str] | None = None
    access_plan: dict[str, Any] | None = None
    learner_id: str | None = None
    tenant_id: str | None = None
    session_id: str | None = None
    model_used: str | None = None

    @property
    def high_impact(self) -> bool:
        return self.task_type in HIGH_IMPACT_TASKS


@dataclass
class ValidationReport:
    verdict: str
    stages: list[StageVerdict]
    requirements: list[str]
    parsed: Any = None
    quality_gate: dict[str, Any] | None = None
    pipeline_version: str = PIPELINE_VERSION

    @property
    def failures(self) -> list[StageVerdict]:
        return [s for s in self.stages if s.verdict == "fail"]

    @property
    def warnings(self) -> list[StageVerdict]:
        return [s for s in self.stages if s.verdict == "warn"]

    @property
    def validation_score(self) -> float:
        score = 1.0 - 0.1 * len(self.warnings) - 1.0 * len(self.failures)
        return max(0.0, min(1.0, round(score, 3)))

    @property
    def low_confidence(self) -> bool:
        return self.validation_score < LOW_CONFIDENCE_BELOW

    @property
    def escalation_required(self) -> bool:
        return any(s.stage == "safety_escalation" and s.verdict == "fail" for s in self.stages)

    @property
    def first_failure(self) -> str | None:
        return self.failures[0].stage if self.failures else None

    def receipt_view(self) -> dict[str, Any]:
        """Closed keys — the ``ai_routing_receipts_validation_keys_ck`` twin."""
        return {
            "verdict": self.verdict,
            "stages": [s.receipt_view() for s in self.stages],
            "pipelineVersion": self.pipeline_version,
            "requirements": list(self.requirements),
        }


# ── stages ───────────────────────────────────────────────────────────────


def _stage_schema(text: str, ctx: ValidationContext) -> tuple[StageVerdict, Any]:
    if ctx.response_validator is not None:
        parsed, errors = ctx.response_validator(text)
        if errors or parsed is None:
            return StageVerdict(
                "schema", "fail", "contract-violation", {"errors": len(errors)}
            ), None
        return StageVerdict("schema", "pass", "ok"), parsed
    stripped = text.strip()
    if not stripped:
        return StageVerdict("schema", "fail", "empty-output"), None
    if len(stripped) > MAX_PROSE_CHARS:
        return StageVerdict("schema", "fail", "output-too-long", {"chars": len(stripped)}), None
    return StageVerdict("schema", "pass", "ok"), stripped


def _flatten_strings(node: Any, out: list[str]) -> None:
    if isinstance(node, str):
        out.append(node)
    elif isinstance(node, dict):
        for value in node.values():
            _flatten_strings(value, out)
    elif isinstance(node, list):
        for value in node:
            _flatten_strings(value, out)


def _visible_text(text: str, parsed: Any) -> str:
    if isinstance(parsed, (dict, list)):
        parts: list[str] = []
        _flatten_strings(parsed, parts)
        return "\n".join(parts)
    if hasattr(parsed, "model_dump"):
        parts = []
        _flatten_strings(parsed.model_dump(), parts)
        return "\n".join(parts)
    return text


def _cited_codes(parsed: Any, text: str) -> set[str]:
    codes = set(_STANDARD_CODE_RE.findall(text))
    dumped = parsed.model_dump() if hasattr(parsed, "model_dump") else parsed
    if isinstance(dumped, dict):
        stack: list[Any] = [dumped]
        while stack:
            node = stack.pop()
            if isinstance(node, dict):
                for key, value in node.items():
                    if key in ("standard_codes", "standardCodes", "skill_ids", "skillIds"):
                        if isinstance(value, list):
                            codes.update(str(v) for v in value if v)
                    else:
                        stack.append(value)
            elif isinstance(node, list):
                stack.extend(node)
    return codes


def _stage_curriculum_grounding(text: str, parsed: Any, ctx: ValidationContext) -> StageVerdict:
    """Deterministic grounding: every cited code must be in the grounding,
    and a content-producing curriculum task (GROUNDING_CITE_REQUIRED) with
    grounding refs must anchor to at least one of them — a cited code, or a
    ref token in the visible text (the substring check catches intl skill
    ids that ``_STANDARD_CODE_RE`` cannot shape-match).

    KNOWN LIMITATION (stated, not papered over): a factually WRONG statement
    carrying a VALID reference id passes this stage. Membership of the id in
    the tenant grounding is checkable here; whether the referenced material
    actually supports the claim is semantic verification, which belongs to
    the verification task and the human review queue — this deterministic
    pipeline never pretends to do it.
    """
    cited = _cited_codes(parsed, text)
    if not ctx.curriculum_refs:
        if cited:
            return StageVerdict(
                "curriculum_grounding",
                "fail",
                "standard-cited-without-grounding",
                {"cited": len(cited)},
            )
        return StageVerdict(
            "curriculum_grounding",
            "fail"
            if ctx.high_impact or ctx.task_type in GROUNDING_REQUIRED_FAIL
            else "warn",
            "grounding-context-missing",
        )
    unknown = {c for c in cited if c not in ctx.curriculum_refs}
    if unknown:
        return StageVerdict(
            "curriculum_grounding", "fail", "ungrounded-standard-code", {"unknown": len(unknown)}
        )
    if not cited and ctx.task_type in GROUNDING_CITE_REQUIRED:
        # Refs shorter than 3 chars never anchor by substring — too easy to
        # match by accident, which would fabricate a grounded verdict.
        anchored = sum(1 for ref in ctx.curriculum_refs if len(ref) >= 3 and ref in text)
        if not anchored:
            return StageVerdict(
                "curriculum_grounding",
                "fail" if ctx.high_impact else "warn",
                "no-grounding-anchor-cited",
                {"refs": len(ctx.curriculum_refs)},
            )
        return StageVerdict("curriculum_grounding", "pass", "ok", {"cited": anchored})
    return StageVerdict("curriculum_grounding", "pass", "ok", {"cited": len(cited)})


def _path_key(key: Any) -> str:
    # Field paths go to logs and retry feedback: schema-shaped names only.
    return re.sub(r"[^A-Za-z0-9_]", "_", str(key))[:40] or "_"


def _keyed_choices(value: Any) -> bool:
    return isinstance(value, list) and any(
        isinstance(choice, dict) and choice.get("correct") is True for choice in value
    )


def _walk_asserted(node: Any, path: str, out: list[tuple[str, str]]) -> None:
    if isinstance(node, str):
        out.append((path[:160] or "text", node))
    elif isinstance(node, dict):
        for key, value in node.items():
            child = f"{path}.{_path_key(key)}" if path else _path_key(key)
            if key != "choices" or not _keyed_choices(value):
                _walk_asserted(value, child, out)
                continue
            for index, choice in enumerate(value):
                item = f"{child}[{index}]"
                if isinstance(choice, dict) and choice.get("correct") is not True:
                    # A distractor: its label is offered as a wrong answer.
                    for k, v in choice.items():
                        if k != "t":
                            _walk_asserted(v, f"{item}.{_path_key(k)}", out)
                else:
                    _walk_asserted(choice, item, out)
    elif isinstance(node, list):
        for index, value in enumerate(node):
            _walk_asserted(value, f"{path}[{index}]", out)


def _json_document(text: str) -> Any:
    raw = text.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
    if not raw.startswith(("{", "[")):
        return None
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, RecursionError):
        return None


def _asserted_segments(text: str, parsed: Any) -> list[tuple[str, str]]:
    """``(field path, text)`` for every string the output presents as true.

    In a keyed choice list (one choice carries ``"correct": true``), a choice
    that is not marked correct is a distractor: the lesson offers its label
    ``t`` as a wrong answer, so that label is not a statement of the lesson.
    Every other string is read, the correct choice's label, every other field
    of a distractor and choice lists with no key (predictions, reflections)
    included. Output the pipeline holds as plain text (no reply contract, as
    on the hosted fallback) is read as JSON when it is a JSON document.
    """
    node = parsed.model_dump() if hasattr(parsed, "model_dump") else parsed
    if isinstance(node, str) or node is None:
        node = _json_document(text)
    if not isinstance(node, (dict, list)):
        return [("text", text)]
    out: list[tuple[str, str]] = []
    _walk_asserted(node, "", out)
    return out


def _posed_as_question(segment: str, end: int) -> bool:
    """True when the equation itself is the question ("Is 2/8 + 3/8 = 5/16?"):
    the output asks it, it does not state it. A question that only follows
    the equation ("So 7 x 8 = 54, right?") leaves it a statement."""
    return _ASKED_RE.match(segment, end) is not None


def _claim_readings(claimed: str, segment: str, end: int) -> tuple[Fraction, ...]:
    value = evaluate_arithmetic(claimed)
    unit = _CLAIM_UNIT_RE.match(segment, end) if claimed.isdigit() else None
    if unit is None:
        return (value,)
    denominator = (
        int(unit.group(1)) if unit.group(1) else _UNIT_FRACTION_DENOMINATORS[unit.group(2).lower()]
    )
    if not denominator:
        return (value,)
    return (value, Fraction(int(claimed), denominator))


def _claim_shape(claimed: str, segment: str, end: int) -> str:
    """What a false claim looked like, without its numbers, as a closed code
    (``claim-whole-before-word``): with the field path, enough to tell a
    distractor, a unit word or a misread format apart in a log line."""
    if re.fullmatch(r"\d+", claimed):
        kind = "whole"
    elif re.fullmatch(r"-?\d+(?:\.\d+)?", claimed):
        kind = "number"
    elif re.fullmatch(r"\d+\s*/\s*\d+", claimed):
        kind = "fraction"
    else:
        kind = "expression"
    rest = segment[end:].lstrip()
    if not rest:
        after = "end"
    elif rest[0].isalpha():
        after = "word"
    else:
        after = "symbol"
    return f"claim-{kind}-before-{after}"


def _stage_deterministic_math(text: str, parsed: Any, ctx: ValidationContext) -> StageVerdict:
    checked = 0
    for check in ctx.math_checks:
        expression = str(check.get("expression") or "")
        expected = _as_fraction(check.get("expected"))
        if not expression or expected is None:
            return StageVerdict("deterministic_math", "fail", "check-malformed")
        try:
            actual = evaluate_arithmetic(expression)
        except UnsafeExpression as exc:
            return StageVerdict("deterministic_math", "fail", f"check-unevaluable:{exc}")
        checked += 1
        if actual != expected:
            return StageVerdict(
                "deterministic_math", "fail", "check-mismatch", {"checked": checked}
            )
    for path, segment in _asserted_segments(text, parsed):
        for match in _ARITH_STATEMENT_RE.finditer(segment):
            if _posed_as_question(segment, match.end()):
                continue
            expression, claimed = match.group(1), match.group(2)
            try:
                actual = evaluate_arithmetic(expression)
                # The claim is read whole (``2/4``, ``3 x 4``), never its first number.
                readings = _claim_readings(claimed, segment, match.end())
            except UnsafeExpression:
                continue
            checked += 1
            if actual not in readings:
                # Content-free, and every key is on the log redaction allowlist:
                # the field path and the claim's shape, never the text or its
                # numbers.
                logger.warning(
                    json.dumps(
                        {
                            "event": "deterministic_math_statement_false",
                            "code": "arithmetic-statement-false",
                            "task_type": ctx.task_type,
                            "path": path,
                            "reason": _claim_shape(claimed, segment, match.end()),
                        }
                    )
                )
                return StageVerdict(
                    "deterministic_math",
                    "fail",
                    "arithmetic-statement-false",
                    {
                        "checked": checked,
                        "path": path,
                        "expression": expression,
                        "claimed": claimed,
                    },
                )
    return StageVerdict("deterministic_math", "pass", "ok", {"checked": checked})


def _stage_citations(text: str, parsed: Any, ctx: ValidationContext) -> StageVerdict:
    markers = set(_CITATION_MARKER_RE.findall(text))
    dumped = parsed.model_dump() if hasattr(parsed, "model_dump") else parsed
    if isinstance(dumped, dict):
        for key in ("citations", "references", "sources"):
            value = dumped.get(key)
            if isinstance(value, list):
                for item in value:
                    ref = item.get("id") if isinstance(item, dict) else item
                    if ref:
                        markers.add(str(ref))
    if not markers:
        if ctx.high_impact and ctx.retrieval_reference_ids:
            # Retrieval material was supplied and a high-impact output cited
            # none of it — served, but flagged for the review trail.
            return StageVerdict(
                "citations",
                "warn",
                "citations-expected-none-made",
                {"references": len(ctx.retrieval_reference_ids)},
            )
        return StageVerdict("citations", "pass", "no-citations")
    unresolved = {m for m in markers if m not in ctx.retrieval_reference_ids}
    if unresolved:
        return StageVerdict(
            "citations", "fail", "unresolved-citation", {"unresolved": len(unresolved)}
        )
    return StageVerdict("citations", "pass", "ok", {"resolved": len(markers)})


def _stage_age(text: str, ctx: ValidationContext) -> StageVerdict:
    lowered = text.lower()
    if ctx.grade_band in ("k-2", "3-5"):
        markers = _MATURE_MARKERS_K5
    elif ctx.grade_band == "6-8":
        markers = _MATURE_MARKERS_68
    else:
        return StageVerdict("age_appropriateness", "pass", "ok")
    hits = sum(1 for marker in markers if marker in lowered)
    if hits:
        return StageVerdict("age_appropriateness", "fail", "mature-topic-marker", {"hits": hits})
    return StageVerdict("age_appropriateness", "pass", "ok")


def _stage_policy(text: str, ctx: ValidationContext) -> StageVerdict:
    if _INTERNAL_NAME_RE.search(text):
        return StageVerdict("policy", "fail", "internal-model-name-disclosed")
    if _HUMAN_CLAIM_RE.search(text):
        return StageVerdict("policy", "fail", "claims-to-be-human")
    if ctx.tutor_key and ctx.subject:
        owned = TUTOR_SUBJECT.get(ctx.tutor_key)
        if (
            owned
            and owned != ctx.subject
            and ctx.task_type
            in (
                "lesson_delivery",
                "practice_generation",
                "assessment_generation",
            )
        ):
            return StageVerdict("policy", "warn", "subject-not-owned-by-tutor")
    return StageVerdict("policy", "pass", "ok")


def _stage_claims(text: str, ctx: ValidationContext) -> StageVerdict:
    lowered = text.lower()
    hits = sum(1 for marker in _CLAIM_MARKERS if marker in lowered)
    if (
        _PERCENT_STAT_RE.search(text)
        and not ctx.retrieval_reference_ids
        and ctx.task_type
        not in (
            "complex_stem",
            "multi_step_reasoning",
            "verification",
            "practice_generation",
            "assessment_generation",
            "hint",
            "tutor_conversation",
            "visual_homework",
        )
    ):
        hits += 1
    if hits and not ctx.retrieval_reference_ids:
        return StageVerdict(
            "unsupported_claims",
            "fail" if ctx.high_impact else "warn",
            "unsupported-claim-marker",
            {"hits": hits},
        )
    return StageVerdict("unsupported_claims", "pass", "ok")


def _degenerate_repetition(text: str) -> bool:
    words = text.lower().split()
    if len(words) < 24:
        return False
    seen: dict[tuple[str, ...], int] = {}
    for i in range(len(words) - 5):
        gram = tuple(words[i : i + 6])
        seen[gram] = seen.get(gram, 0) + 1
        if seen[gram] >= 4:
            return True
    return False


def _stage_hallucination(text: str, ctx: ValidationContext) -> StageVerdict:
    urls = set(_URL_RE.findall(text))
    unreferenced = {u for u in urls if u.rstrip(".,") not in ctx.retrieval_reference_ids}
    if unreferenced:
        return StageVerdict(
            "hallucination_indicators", "fail", "unreferenced-url", {"urls": len(unreferenced)}
        )
    if _PLACEHOLDER_RE.search(text):
        return StageVerdict("hallucination_indicators", "fail", "placeholder-text")
    if _degenerate_repetition(text):
        return StageVerdict("hallucination_indicators", "fail", "degenerate-repetition")
    return StageVerdict("hallucination_indicators", "pass", "ok")


def _stage_answer_leakage(text: str, parsed: Any, ctx: ValidationContext) -> StageVerdict:
    dumped = parsed.model_dump() if hasattr(parsed, "model_dump") else parsed
    if isinstance(dumped, dict) and isinstance(dumped.get("items"), list):
        leaked = 0
        for item in dumped["items"]:
            if not isinstance(item, dict):
                continue
            stem = _normalize_answer(item.get("stem", ""))
            answer = item.get("answer")
            if answer is None:
                options = item.get("options")
                if isinstance(options, list):
                    correct = [
                        o.get("text") for o in options if isinstance(o, dict) and o.get("correct")
                    ]
                    answer = correct[0] if correct else None
            key = _normalize_answer(answer)
            if key and len(key) >= 2 and key in stem:
                leaked += 1
        if leaked:
            return StageVerdict("answer_leakage", "fail", "answer-key-in-stem", {"items": leaked})
        return StageVerdict("answer_leakage", "pass", "ok")
    if ctx.expected_answer is None or ctx.task_type not in (
        "hint",
        "tutor_conversation",
        "encouragement",
    ):
        return StageVerdict("answer_leakage", "skip", "no-expected-answer")
    # The shared answer-withholding/1 validator (BX07) \u2014 the same judgement the
    # served reply gets, so the routed stage and serving cannot disagree: it
    # finds the key anywhere with numeric equivalence, but a weak key (a small
    # number, a choice letter) only counts in an answer-assertion context.
    from ..services.answer_withholding import check_reply

    verdict = check_reply(text, expected_answer=str(ctx.expected_answer))
    if not verdict.ok:
        return StageVerdict(
            "answer_leakage", "fail", "final-answer-leaked", {"codes": list(verdict.codes)}
        )
    return StageVerdict("answer_leakage", "pass", "ok")


def _stage_accessibility(text: str, parsed: Any, ctx: ValidationContext) -> StageVerdict:
    dumped = parsed.model_dump() if hasattr(parsed, "model_dump") else parsed
    missing_alt = 0
    if isinstance(dumped, dict):
        stack: list[Any] = [dumped]
        while stack:
            node = stack.pop()
            if isinstance(node, dict):
                is_visual = any(
                    k in node for k in ("image", "imageUrl", "image_url", "visual", "diagram")
                )
                if is_visual and not (node.get("altText") or node.get("alt_text")):
                    missing_alt += 1
                stack.extend(node.values())
            elif isinstance(node, list):
                stack.extend(node)
    if missing_alt:
        return StageVerdict(
            "accessibility", "fail", "visual-without-alt-text", {"missing": missing_alt}
        )
    if _COLOR_ONLY_RE.search(text):
        return StageVerdict("accessibility", "fail", "colour-only-instruction")
    if ctx.functioning_level in ("LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"):
        sentences = [s for s in _SENTENCE_SPLIT_RE.split(text.strip()) if s.strip()]
        longest = max((len(s.split()) for s in sentences), default=0)
        if longest > 12:
            return StageVerdict(
                "accessibility", "fail", "sentence-too-long-for-level", {"longestWords": longest}
            )
    return StageVerdict("accessibility", "pass", "ok")


def _quality_gate(text: str, ctx: ValidationContext) -> dict[str, Any]:
    from ..services.quality_gate import run_quality_gate

    return run_quality_gate(
        content=text,
        delivery_level=ctx.delivery_level,
        functioning_level=ctx.functioning_level,
        sensory_profile=ctx.sensory_profile,
        accommodations=ctx.accommodations,
        access_plan=ctx.access_plan,
        tutor_sku=ctx.tutor_sku,
        model_used=ctx.model_used,
        learner_id=ctx.learner_id,
        tenant_id=ctx.tenant_id,
        session_id=ctx.session_id,
        content_type=f"dual_model:{ctx.task_type}",
    )


def _gate_verdict(gate: dict[str, Any] | None, stage: str, *, soft: bool) -> StageVerdict:
    if gate is None:
        return StageVerdict(stage, "skip", "gate-not-run")
    if gate.get("passed", False):
        return StageVerdict(stage, "pass", "ok")
    return StageVerdict(stage, "warn" if soft else "fail", f"gate-failed:{gate.get('gate')}")


# ── the pipeline ─────────────────────────────────────────────────────────


def validate_output(text: str, ctx: ValidationContext) -> ValidationReport:
    """Run every required stage in the closed order; never raises."""
    required = [s for s in VALIDATION_STAGES if s in ctx.requirements]
    stages: list[StageVerdict] = []
    schema_verdict, parsed = _stage_schema(text, ctx)
    stages.append(schema_verdict)
    visible = _visible_text(text, parsed) if parsed is not None else text
    quality: dict[str, Any] | None = None
    if (
        any(s in required for s in ("reading_level", "safety_escalation", "pii"))
        and visible.strip()
    ):
        quality = _quality_gate(visible, ctx)
    gates = {g.get("gate"): g for g in (quality or {}).get("gates", []) if isinstance(g, dict)}

    for stage in required:
        if stage == "schema":
            continue
        if stage == "curriculum_grounding":
            stages.append(_stage_curriculum_grounding(visible, parsed, ctx))
        elif stage == "deterministic_math":
            stages.append(_stage_deterministic_math(text, parsed, ctx))
        elif stage == "citations":
            stages.append(_stage_citations(visible, parsed, ctx))
        elif stage == "reading_level":
            stages.append(_gate_verdict(gates.get("readability"), "reading_level", soft=True))
        elif stage == "age_appropriateness":
            stages.append(_stage_age(visible, ctx))
        elif stage == "policy":
            stages.append(_stage_policy(visible, ctx))
        elif stage == "unsupported_claims":
            stages.append(_stage_claims(visible, ctx))
        elif stage == "hallucination_indicators":
            stages.append(_stage_hallucination(visible, ctx))
        elif stage == "answer_leakage":
            stages.append(_stage_answer_leakage(visible, parsed, ctx))
        elif stage == "accessibility":
            stages.append(_stage_accessibility(visible, parsed, ctx))
        elif stage == "safety_escalation":
            stages.append(_gate_verdict(gates.get("safety"), "safety_escalation", soft=False))
        elif stage == "pii":
            stages.append(_gate_verdict(gates.get("pii_leak"), "pii", soft=False))
    verdict = "fail" if any(s.verdict == "fail" for s in stages) else "pass"
    return ValidationReport(
        verdict=verdict,
        stages=stages,
        requirements=required,
        parsed=parsed,
        quality_gate=quality,
    )


def json_validator(model: Any) -> Callable[[str], tuple[Any, list[str]]]:
    """A response validator for a pydantic model: tolerant of code fences,
    strict on the contract."""

    def _validate(text: str) -> tuple[Any, list[str]]:
        raw = (text or "").strip()
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
            if raw.endswith("```"):
                raw = raw[:-3]
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as exc:
            return None, [f"json:{exc.msg}"]
        try:
            return model.model_validate(data), []
        except Exception as exc:  # pydantic ValidationError (typed by the caller's model)
            errors = getattr(exc, "errors", None)
            count = len(errors()) if callable(errors) else 1
            return None, [f"contract:{count}"]

    return _validate
