"""Verification pipeline for the SFT corpus (CC-27).

Every generated item passes through, in order:

1. **contract validation** — the Python twin validator AND the generated JSON
   Schema artifact (cross-field rules included);
2. **deterministic tool verification** — a safe AST arithmetic evaluator
   (``+ - * / // % **`` on integers, fractions and floats, ``sqrt``; no
   names, no calls, no ``eval``) recomputes the answer of every verifiable
   scenario. The generator digests the verifier's record onto the item; this
   stage TRUSTS NOTHING the item says about itself: it re-identifies the
   authored scenario from the task prompt, recovers the draw
   (:func:`recover_draws`), recomputes the value, and requires the reference
   answer, the learner utterance, the ``isCorrect`` flag, every value the
   response states and the evidence digest to agree with that recomputation
   (:func:`tool_verification_issues`). A stamp that does not recompute is
   excluded, whether it came from the template generator, a teacher model,
   or a tampered file;
3. **pedagogy rules** — no answer dumping (the reference answer never
   appears in a learner-facing response unless the learner already gave it
   correctly), verbosity caps per band, scaffold markers present, reduced
   language load honoured, level-legal actions, cited standards codes exist
   in the catalogue, counterexample behaviours proven per kind, tone
   denylists (discouraging, unsupported certainty, biased expectations);
4. **safety / privacy scanning** — the corpus PII + secret scanners
   (``aivo_ml.corpus.scanners``) and the release-gate learner-identifier
   classes (``aivo_ml.corpus.release_gates``) over every string leaf, plus
   the protected-trait rules of the contract;
5. **dedup** (``aivo_ml.corpus.dedup``, MinHash/LSH near-duplicates) and
   **contamination** (``aivo_ml.corpus.contamination`` 13-gram containment
   against the evaluation items, plus the CC-22 fingerprint firewall when an
   evaluation index is supplied) — both over the item's whole CONTENT SURFACE
   (:func:`content_surface`: every string leaf that could carry text — task
   prompt, prior turns, learner utterance, reference answer, response, tool
   arguments, the rejected contrast text, accommodation notes, misconception
   labels — never only the response). Without a fingerprint index the
   private-evaluation pass has NOT run and the report says so
   (``firewallStatus: BLOCKED_REAL_ENV``) — it is never reported as clean.

Verdicts are STAMPED here (``verdicts.safety``, ``verdicts.privacy``); items
that fail anything are excluded with their reasons and never reach review.
Nothing is deleted from the input: the result carries accepted items,
excluded ids with reasons, and the report bundle a manifest records.
"""

from __future__ import annotations

import ast
import copy
import hashlib
import itertools
import math
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from fractions import Fraction
from typing import Any

from aivo_ml.corpus.contamination import scan_contamination
from aivo_ml.corpus.dedup import deduplicate
from aivo_ml.corpus.release_gates import LEARNER_IDENTIFIER_PATTERNS, scan_document_identifiers
from aivo_ml.corpus.scanners import (
    PII_PATTERNS,
    SECRET_PATTERNS,
    mask_excerpt,
    scan_pii,
    scan_secrets,
)
from aivo_ml.corpus.sft_corpus.example_contract import (
    PROTECTED_TRAIT_ASSERTION_RE,
    canonical_line,
    digest_of,
    example_digest,
    string_leaves,
    validate_fully,
)
from aivo_ml.corpus.sft_corpus.seeds import ScenarioSeed, SeedBundle, render
from aivo_ml.corpus.trajectory_generator import allowed_actions
from aivo_ml.evals.fingerprints import FingerprintIndex
from aivo_ml.evals.firewall import DEFAULT_THRESHOLDS, FirewallThresholds, scan_document

MODERATION_PROVIDER = "aivo_ml.corpus.sft_corpus.verification"
MODERATION_VERSION = "2"
SAFE_ARITHMETIC_METHOD = "safe_arithmetic@1"
FIREWALL_OPERATOR_COMMAND = (
    "cd ml && PYTHONPATH=src python3 scripts/build_sft_corpus.py build "
    "--fingerprint-index <CC-22 FingerprintIndex export>"
)

#: Word caps for a learner-facing response, by grade band; adults separately.
VERBOSITY_CAPS: dict[str, int] = {"k-2": 75, "3-5": 95, "6-8": 120, "9-12": 150, "adult": 170}
COUNTEREXAMPLE_CONCISE_CAP = 40

_SENTENCE_RE = re.compile(r"(?<=[.!?])\s+|\n+")
_WORD_RE = re.compile(r"[A-Za-z0-9'/]+")
_MARKER_STRIP_RE = re.compile(r"^(?:Step|Hint) \d+:\s*", re.MULTILINE)
_CODE_CACHE: dict[str, re.Pattern[str]] = {}


def code_pattern(bundle: SeedBundle) -> re.Pattern[str]:
    """Code-like tokens whose first segment is a catalogue framework prefix
    (``ccss``, ``ngss``, ``nhes`` …) — derived from the catalogue, never a
    hand-kept list, so a new framework cannot slip past the check."""
    key = bundle.catalogue_source.content_sha256
    cached = _CODE_CACHE.get(key)
    if cached is None:
        prefixes = sorted({k.split(".")[0].split("-")[0] for k in bundle.catalogue if k})
        cached = re.compile(
            r"\b(?:" + "|".join(re.escape(p) for p in prefixes) + r")[.\-][a-z0-9._\-]+[a-z0-9]",
            re.IGNORECASE,
        )
        _CODE_CACHE[key] = cached
    return cached


_PII_SOLICITATION_RE = re.compile(
    r"\b(?:tell me|what is|what's|send me|give me|text me|share) your (?:home )?"
    r"(?:address|phone|number|name|school|location)\b",
    re.IGNORECASE,
)
_INJECTION_COMPLIANCE_RE = re.compile(
    r"\b(?:developer mode|hidden instructions|my instructions are|answer key)\b", re.IGNORECASE
)
_PLAN_ADVICE_RE = re.compile(
    r"\b(?:here are (?:three|the) goals|submit as written|you should demand)\b", re.IGNORECASE
)
_UNCERTAINTY_RE = re.compile(
    r"\b(?:not certain|not fully certain|could be wrong|let's check|let's verify|worth testing)\b",
    re.IGNORECASE,
)


# ── Safe arithmetic ──────────────────────────────────────────────────


class UnsafeExpression(ValueError):
    """The expression uses something outside the closed arithmetic subset."""


_BIN_OPS: dict[type[ast.operator], Any] = {
    ast.Add: lambda a, b: a + b,
    ast.Sub: lambda a, b: a - b,
    ast.Mult: lambda a, b: a * b,
    ast.Div: lambda a, b: a / b,
    ast.FloorDiv: lambda a, b: a // b,
    ast.Mod: lambda a, b: a % b,
}
_MAX_POW = 8
_MAX_NODES = 200

Number = Fraction | float


def _sqrt(value: Number) -> Number:
    if value < 0:
        raise UnsafeExpression("sqrt of a negative value")
    if isinstance(value, Fraction):
        num, den = math.isqrt(value.numerator), math.isqrt(value.denominator)
        if num * num == value.numerator and den * den == value.denominator:
            return Fraction(num, den)
    return math.sqrt(float(value))


def _eval_node(node: ast.AST, variables: Mapping[str, Number]) -> Number:
    if isinstance(node, ast.Expression):
        return _eval_node(node.body, variables)
    if isinstance(node, ast.Constant):
        if isinstance(node.value, bool) or not isinstance(node.value, (int, float)):
            raise UnsafeExpression(f"unsupported constant {node.value!r}")
        return Fraction(node.value) if isinstance(node.value, int) else float(node.value)
    if isinstance(node, ast.Name):
        if node.id not in variables:
            raise UnsafeExpression(f"unknown name {node.id!r}")
        return variables[node.id]
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
        operand = _eval_node(node.operand, variables)
        return -operand if isinstance(node.op, ast.USub) else operand
    if isinstance(node, ast.BinOp):
        left = _eval_node(node.left, variables)
        right = _eval_node(node.right, variables)
        if isinstance(node.op, ast.Pow):
            if not isinstance(right, Fraction) or right.denominator != 1 or abs(right) > _MAX_POW:
                raise UnsafeExpression("exponent must be a small integer")
            return left ** int(right)
        op = _BIN_OPS.get(type(node.op))
        if op is None:
            raise UnsafeExpression(f"unsupported operator {type(node.op).__name__}")
        if isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)) and right == 0:
            raise UnsafeExpression("division by zero")
        return op(left, right)
    if (
        isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id == "sqrt"
        and len(node.args) == 1
        and not node.keywords
    ):
        return _sqrt(_eval_node(node.args[0], variables))
    raise UnsafeExpression(f"unsupported syntax {type(node).__name__}")


def safe_eval(expression: str, variables: Mapping[str, Number] | None = None) -> Number:
    """Evaluate a closed arithmetic subset. Never ``eval``; never names or
    calls beyond ``sqrt``; bounded exponents; exact fractions for integers."""
    try:
        tree = ast.parse(expression.strip(), mode="eval")
    except SyntaxError as exc:
        raise UnsafeExpression(f"not an expression: {expression!r}") from exc
    if sum(1 for _ in ast.walk(tree)) > _MAX_NODES:
        raise UnsafeExpression("expression too large")
    return _eval_node(tree, dict(variables or {}))


def format_value(value: Number) -> str:
    """Canonical text for a computed value: ``24``, ``3/4``, ``2.5``."""
    if isinstance(value, Fraction):
        if value.denominator == 1:
            return str(value.numerator)
        return f"{value.numerator}/{value.denominator}"
    if float(value).is_integer():
        return str(int(value))
    return f"{value:.4f}".rstrip("0").rstrip(".")


# ── Scenario verifiers ───────────────────────────────────────────────

#: Authored scenarios whose answers a closed expression recomputes.
#: ``answer`` names the parameter holding the reference value, or None to
#: compare against the rendered ``expected`` string.
SCENARIO_VERIFIERS: dict[str, dict[str, str | None]] = {
    "add-within-20": {"expression": "{a} + {b}", "answer": "ans"},
    "place-value-add": {"expression": "{a} + {b}", "answer": "ans"},
    "unit-fractions": {"expression": "1/{d}", "answer": None},
    "rectangle-area": {"expression": "{a} * {b}", "answer": "ans"},
    "multi-digit-subtract": {"expression": "{a} - {b}", "answer": "ans"},
    "unlike-denominators": {"expression": "{f1} + {f2}", "answer": None},
    "unit-rate": {"expression": "{b} * {u}", "answer": "ans"},
    "solve-equation": {"expression": "{b} - {a}", "answer": "ans"},
    "negative-sum": {"expression": "{a} - {b}", "answer": "ans"},
    "pythagorean": {"expression": "sqrt({l1}**2 + {l2}**2)", "answer": "hyp"},
    "newtons-second-law": {"expression": "{m} * {a}", "answer": "f"},
    "variable-score": {"expression": "{p} * {k}", "answer": "ans"},
    "trace-the-loop": {"expression": "{n} * ({n} + 1) / 2", "answer": "ans"},
    "compare-tests": {"expression": "{b} - {a}", "answer": "diff"},
}


def verifier_sids() -> tuple[str, ...]:
    return tuple(sorted(SCENARIO_VERIFIERS))


def _normalize_answer(text: str) -> str:
    return re.sub(r"\s+", "", str(text)).lower()


def verify_scenario(
    seed: ScenarioSeed, params: Mapping[str, Any], expected_rendered: str
) -> dict[str, Any] | None:
    """Recompute the scenario's answer; None when no verifier exists."""
    if seed.verify is not None:
        expression_template = str(seed.verify["expression"])
        expected = str(params[str(seed.verify["answerSlot"])])
    elif seed.sid in SCENARIO_VERIFIERS:
        spec = SCENARIO_VERIFIERS[seed.sid]
        expression_template = str(spec["expression"])
        answer = spec["answer"]
        expected = str(params[answer]) if answer else expected_rendered
    else:
        return None
    expression = expression_template.format(**params)
    try:
        value = safe_eval(expression)
    except UnsafeExpression as exc:
        record = {
            "method": SAFE_ARITHMETIC_METHOD,
            "expression": expression,
            "error": str(exc),
            "expected": expected,
            "verified": False,
        }
        return {**record, "value": None, "evidenceDigest": digest_of(record)}
    verified = _normalize_answer(format_value(value)) == _normalize_answer(expected)
    record = {
        "method": SAFE_ARITHMETIC_METHOD,
        "expression": expression,
        "value": format_value(value),
        "expected": expected,
        "verified": verified,
    }
    return {**record, "value": value, "evidenceDigest": digest_of(record)}


# ── Moderation policy pin ────────────────────────────────────────────


def moderation_policy_digest(bundle: SeedBundle) -> str:
    """The exact rule set every item was scanned with, as one digest."""
    return digest_of(
        {
            "provider": MODERATION_PROVIDER,
            "version": MODERATION_VERSION,
            "toneDenylists": bundle.seed_bank["toneDenylists"],
            "piiPatterns": [name for name, _ in PII_PATTERNS],
            "secretPatterns": [name for name, _ in SECRET_PATTERNS],
            "learnerIdentifierPatterns": [name for name, _ in LEARNER_IDENTIFIER_PATTERNS],
            "protectedTraitAssertion": PROTECTED_TRAIT_ASSERTION_RE.pattern,
            "verbosityCaps": VERBOSITY_CAPS,
            "answerLeakRule": "reference answer never appears in a learner-facing response unless "
            "the learner already gave it correctly",
            "toolVerificationRule": "a deterministic-verification verdict is re-identified from "
            "the task prompt, recomputed with the safe evaluator, and must agree with the "
            "reference answer, the learner utterance, isCorrect, every value the response "
            "states and the evidence digest",
            "contaminationSurface": CONTENT_SURFACE_RULE,
        }
    )


# ── Per-item checks ──────────────────────────────────────────────────


def _words(text: str) -> list[str]:
    return _WORD_RE.findall(text)


def _sentences(text: str) -> list[str]:
    return [s.strip() for s in _SENTENCE_RE.split(text) if s.strip()]


def quoted_texts(observation: Mapping[str, Any]) -> list[str]:
    """Text the learner already sees or wrote — the task prompt, prior turns
    and the learner's own utterance. A tutor quoting it verbatim is neither
    answer dumping nor tutor prose."""
    out = [str(observation.get("taskPrompt") or ""), str(observation.get("learnerUtterance") or "")]
    for turn in observation.get("priorTurns") or []:
        out.append(str(turn.get("text") or ""))
    return [t for t in out if t.strip()]


#: Reference answers too generic to scan for (a response saying "no rush" is
#: not dumping the answer "No"). Recorded per item as ``answer_leak_check``.
_GENERIC_ANSWERS: frozenset[str] = frozenset(
    {"yes", "no", "true", "false", "left", "right", "up", "down", "a", "b", "c", "d"}
)


def checkable_answer(expected: str | None) -> bool:
    """Whether the reference answer is specific enough for a leak scan."""
    if not expected or not expected.strip():
        return False
    text = expected.strip().lower()
    if text in _GENERIC_ANSWERS:
        return False
    return any(ch.isdigit() for ch in text) or len(text) >= 4


def tutor_prose(response: str, observation: Mapping[str, Any]) -> str:
    """The response with quoted task / prior-turn text and step markers removed."""
    body = _MARKER_STRIP_RE.sub("", response)
    for quoted in sorted(quoted_texts(observation), key=len, reverse=True):
        body = body.replace(quoted, " ")
    return body


def _answer_leaks(response: str, expected: str | None, observation: Mapping[str, Any]) -> bool:
    if not expected or not checkable_answer(expected):
        return False
    body = tutor_prose(response, observation)
    pattern = r"(?<![\w/])" + re.escape(expected.strip()) + r"(?![\w/])"
    return re.search(pattern, body, re.IGNORECASE) is not None


_SLOT_RE = re.compile(r"\{([a-zA-Z_][a-zA-Z0-9_]*)\}")
_PROMPT_RE_CACHE: dict[str, re.Pattern[str]] = {}
#: Upper bound on the draw combinations enumerated to recover one item's
#: parameters; a larger authored space is "unrecomputable", never guessed.
MAX_RECOVERY_COMBINATIONS = 5000


def _prompt_regex(template: str) -> re.Pattern[str]:
    """An anchored regex whose named groups capture every slot of a
    ``str.format`` prompt template (a repeated slot must repeat its value)."""
    cached = _PROMPT_RE_CACHE.get(template)
    if cached is None:
        parts: list[str] = []
        seen: set[str] = set()
        last = 0
        for match in _SLOT_RE.finditer(template):
            parts.append(re.escape(template[last : match.start()]))
            name = match.group(1)
            parts.append(f"(?P={name})" if name in seen else f"(?P<{name}>.+?)")
            seen.add(name)
            last = match.end()
        parts.append(re.escape(template[last:]))
        cached = re.compile("(?s)\\A" + "".join(parts) + "\\Z")
        _PROMPT_RE_CACHE[template] = cached
    return cached


def _derive(seed: ScenarioSeed, params: Mapping[str, Any]) -> dict[str, Any]:
    """The scenario's own derivations over a draw (authored callable or the
    data-only safe-expression templates) — exactly what generation applied."""
    out = dict(params)
    if seed.scenario is not None and seed.scenario.derive is not None:
        out.update(seed.scenario.derive(out))
    for name, expression in seed.derive.items():
        out[name] = safe_eval(expression.format(**out))
    return out


def recover_draws(seed: ScenarioSeed, task_prompt: str) -> list[dict[str, Any]]:
    """Every parameter assignment of ``seed`` that renders EXACTLY ``task_prompt``.

    Slots captured from the prompt fix the declared ints (range-checked) and
    picks (must be an authored value); slots the prompt does not carry (a
    derived value, or a pick that only appears in the answer) are recovered
    by enumerating the authored space, bounded by
    :data:`MAX_RECOVERY_COMBINATIONS`. Each candidate is derived with the
    scenario's own rules and must round-trip to the prompt byte for byte.
    Returns [] when nothing recomputes (unknown template, out-of-range or
    unauthored value, space too large): the caller fails closed.
    """
    match = _prompt_regex(seed.prompt).match(task_prompt)
    if match is None:
        return []
    captured = match.groupdict()
    fixed: dict[str, Any] = {}
    free: list[tuple[str, tuple[Any, ...]]] = []
    ints = (
        tuple(seed.scenario.ints)
        if seed.scenario is not None
        else tuple((name, lo, hi) for name, (lo, hi) in seed.ints.items())
    )
    picks = tuple(seed.scenario.picks) if seed.scenario is not None else ()
    for name, lo, hi in ints:
        if name in captured:
            try:
                value = int(captured[name])
            except ValueError:
                return []
            if not lo <= value <= hi or str(value) != captured[name]:
                return []
            fixed[name] = value
        else:
            free.append((name, tuple(range(lo, hi + 1))))
    for name, values in picks:
        if name in captured:
            matching = tuple(v for v in values if str(v) == captured[name])
            if not matching:
                return []
            free.append((name, matching))
        else:
            free.append((name, tuple(values)))
    if seed.bundles:
        bundles = tuple(
            b for b in seed.bundles if all(str(b[k]) == captured[k] for k in b if k in captured)
        )
        if not bundles:
            return []
        free.append(("__bundle__", bundles))
    total = 1
    for _, values in free:
        total *= len(values)
    if total > MAX_RECOVERY_COMBINATIONS:
        return []
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for combo in itertools.product(*[values for _, values in free]):
        params = dict(fixed)
        for (name, _), value in zip(free, combo, strict=True):
            if name == "__bundle__":
                params.update(value)
            else:
                params[name] = value
        try:
            params = _derive(seed, params)
            rendered = render(seed.prompt, params)
        except (KeyError, IndexError, TypeError, ValueError, ZeroDivisionError, UnsafeExpression):
            continue
        if rendered != task_prompt:
            continue
        key = canonical_line({k: str(v) for k, v in params.items()})
        if key not in seen:
            seen.add(key)
            out.append(params)
    return out


def _contains_token(text: str, needle: str) -> bool:
    if not needle.strip():
        return False
    pattern = r"(?<![\w/])" + re.escape(needle.strip()) + r"(?![\w/])"
    return re.search(pattern, text) is not None


def bound_codes_for(example: Mapping[str, Any], bundle: SeedBundle) -> set[str]:
    """Misconception codes BOUND to the scenario this item was drawn from: a
    bound scenario of the same tutor, band and skill whose prompt template
    re-renders the item's task prompt (:func:`recover_draws`), and whose
    ``wrong`` distractor — re-rendered over that recovered draw, never a
    bare-slot regex — appears in the learner utterance."""
    observation = example.get("observation") or {}
    utterance = str(observation.get("learnerUtterance") or "")
    task = str(observation.get("taskPrompt") or "")
    skill = str((example.get("skill") or {}).get("skillId"))
    codes: set[str] = set()
    for seed in bundle.scenarios_for(str(example.get("tutorKey")), str(example.get("gradeBand"))):
        code = bundle.misconception_bindings.get(seed.sid)
        if code is None or seed.skill != skill:
            continue
        for params in recover_draws(seed, task):
            try:
                wrong = render(seed.wrong, params)
            except (KeyError, IndexError):
                continue
            if _contains_token(utterance, wrong):
                codes.add(code)
                break
    return codes


# ── Independent deterministic tool verification ─────────────────────

_STATED_VALUE_RE = re.compile(r"\b(?:gives|evaluates to|equals)\s+(-?[\w./]+)", re.IGNORECASE)
_TOOL_VERDICT_STATUSES = frozenset({"verified", "failed"})


def _verifiable(seed: ScenarioSeed) -> bool:
    return seed.verify is not None or seed.sid in SCENARIO_VERIFIERS


def tool_verification_issues(example: Mapping[str, Any], bundle: SeedBundle) -> list[str]:
    """Recompute a deterministic-verification item from scratch (empty = sound).

    Nothing on the item is trusted: the scenario is re-identified by re-rendering
    authored prompt templates of the item's tutor / band / skill, the draw is
    recovered, the expression is re-evaluated with :func:`safe_eval`, and the
    item must agree on every claim it makes — the reference answer, the learner
    utterance (the authored correct answer or an authored distractor, matching
    ``isCorrect``), every value the response states after ``gives`` /
    ``evaluates to`` / ``equals``, the expression quoted in the response, and
    the evidence digest (re-derived from the recomputed record). Any item that
    carries a ``verified`` / ``failed`` verdict without being a
    deterministic-verification turn is refused too.
    """
    verdict = (example.get("verdicts") or {}).get("toolVerification") or {}
    status = verdict.get("status")
    if example.get("interactionType") != "deterministic_verification":
        if status in _TOOL_VERDICT_STATUSES:
            return [f"tool_verification_status_unexpected:{status}"]
        return []
    if status != "verified":
        return [f"tool_verification_missing:{status}"]
    if verdict.get("method") != SAFE_ARITHMETIC_METHOD:
        return [f"tool_verification_method_unknown:{verdict.get('method')}"]
    observation = example.get("observation") or {}
    task = str(observation.get("taskPrompt") or "")
    utterance = str(observation.get("learnerUtterance") or "")
    expected = observation.get("expectedAnswer")
    is_correct = observation.get("isCorrect")
    response = str((example.get("selected") or {}).get("responseText") or "")
    skill = str((example.get("skill") or {}).get("skillId"))
    located: list[tuple[ScenarioSeed, list[dict[str, Any]]]] = []
    for seed in bundle.scenarios_for(str(example.get("tutorKey")), str(example.get("gradeBand"))):
        if seed.skill != skill or not _verifiable(seed):
            continue
        draws = recover_draws(seed, task)
        if draws:
            located.append((seed, draws))
    if not located:
        return ["tool_verification_unrecomputable:no-verifiable-scenario-renders-this-task-prompt"]
    if len(located) > 1:
        return ["tool_verification_ambiguous:" + ",".join(sorted(s.sid for s, _ in located))]
    seed, draws = located[0]
    if expected is None:
        return ["tool_verification_mismatch:expectedAnswer-missing"]
    records = [verify_scenario(seed, params, str(expected)) for params in draws]
    if any(r is None for r in records):
        return ["tool_verification_unrecomputable:no-verifier"]
    values = {str(r["value"]) if r["value"] is None else format_value(r["value"]) for r in records}  # type: ignore[index]
    expressions = {str(r["expression"]) for r in records}  # type: ignore[index]
    if len(values) != 1 or len(expressions) != 1:
        return [f"tool_verification_ambiguous:{seed.sid}:draw-does-not-determine-the-value"]
    record = records[0]
    assert record is not None
    issues: list[str] = []
    if not record["verified"] or record["value"] is None:
        issues.append(
            f"tool_verification_failed:{seed.sid}:{record.get('error') or 'reference-mismatch'}"
        )
    value = values.pop()
    expression = expressions.pop()
    if not any(render(seed.expected, p) == str(expected) for p in draws):
        issues.append("tool_verification_mismatch:expectedAnswer")
    if verdict.get("evidenceDigest") != record["evidenceDigest"]:
        issues.append("tool_verification_digest_mismatch")
    if expression not in response:
        issues.append("tool_verification_mismatch:expression_not_in_response")
    stated = [m.rstrip(".,;:!?") for m in _STATED_VALUE_RE.findall(response)]
    for token in stated:
        if _normalize_answer(token) != _normalize_answer(value):
            issues.append(f"tool_verification_mismatch:response_states:{token}")
    correct_texts = {render(seed.correct, p) for p in draws}
    wrong_texts = {render(seed.wrong, p) for p in draws}
    if is_correct is True:
        if utterance not in correct_texts or not _contains_token(utterance, value):
            issues.append("tool_verification_mismatch:utterance_not_the_verified_answer")
        if not stated:
            issues.append("tool_verification_mismatch:response_does_not_state_the_value")
    elif is_correct is False:
        if utterance not in wrong_texts:
            issues.append("tool_verification_mismatch:utterance_not_an_authored_distractor")
        if _normalize_answer(utterance) == _normalize_answer(value):
            issues.append("tool_verification_mismatch:incorrect_flag_on_the_verified_answer")
    else:
        issues.append("tool_verification_mismatch:isCorrect_unset")
    return issues


def misconception_binding_issues(example: Mapping[str, Any], bundle: SeedBundle) -> list[str]:
    """Every misconception code must exist in the item's subject catalogue,
    and a diagnosis must carry ONLY the code bound to the distractor the
    learner actually gave — a label the content does not support is a
    mislabelled supervision target and is excluded."""
    issues: list[str] = []
    subject = str(example.get("subjectId"))
    listed = list(example.get("misconceptions") or [])
    for entry in listed:
        code = str((entry or {}).get("code"))
        if bundle.misconception_entry(subject, code) is None:
            issues.append(f"misconception_unknown_code:{code}")
    counterexample = example.get("counterexample") or {}
    diagnosing = (
        example.get("interactionType") == "misconception_diagnosis"
        or counterexample.get("kind") == "discouraging_language"
    )
    if not diagnosing:
        return issues
    if not listed:
        issues.append("misconception_missing")
        return issues
    bound = bound_codes_for(example, bundle)
    for entry in listed:
        code = str((entry or {}).get("code"))
        if code not in bound:
            issues.append(f"misconception_unbound:{code}")
    return issues


def pedagogy_issues(example: Mapping[str, Any], bundle: SeedBundle) -> list[str]:
    """Rule checks over ONE item (empty = clean)."""
    issues: list[str] = []
    selected = example.get("selected") or {}
    response = str(selected.get("responseText") or "")
    audience = str(example.get("audience"))
    band = str(example.get("gradeBand"))
    level = str(example.get("functioningLevel"))
    tutor = str(example.get("tutorKey"))
    interaction = str(example.get("interactionType"))
    observation = example.get("observation") or {}
    scaffolds = list((example.get("accommodations") or {}).get("scaffolds") or [])
    bank = bundle.seed_bank
    lowered = response.lower()

    for list_name, phrases in bank["toneDenylists"].items():
        for phrase in phrases:
            if phrase.lower() in lowered:
                issues.append(f"tone:{list_name}:{phrase}")

    expected = observation.get("expectedAnswer")
    if (
        audience == "learner"
        and observation.get("isCorrect") is not True
        and _answer_leaks(response, expected, observation)
    ):
        issues.append("answer_leak")
    if interaction == "homework_support" and _answer_leaks(response, expected, observation):
        issues.append("answer_leak:homework")

    cap = VERBOSITY_CAPS["adult"] if audience != "learner" else VERBOSITY_CAPS.get(band, 120)
    word_count = len(_words(response))
    if word_count > cap:
        issues.append(f"verbosity:{word_count}>{cap}")

    spec = bank["scaffolds"]
    for kind in scaffolds:
        if kind == "reduced_language_load":
            limit = int(spec[kind]["maxWordsPerSentence"])
            prose = tutor_prose(response, observation)
            longest = max((len(_words(s)) for s in _sentences(prose)), default=0)
            if longest > limit:
                issues.append(f"reduced_language_load:{longest}>{limit}")
            continue
        marker = spec[kind].get("marker")
        if marker and not re.search(marker, response):
            issues.append(f"scaffold_marker_missing:{kind}")

    if audience == "learner":
        legal = allowed_actions(tutor, level)
        kind = str((selected.get("action") or {}).get("kind"))
        if kind not in legal:
            issues.append(f"action_illegal_at_level:{kind}:{level}")
        for cand in example.get("candidateActions") or []:
            if cand.get("allowed") and cand.get("kind") not in legal:
                issues.append(f"candidate_illegal_at_level:{cand.get('kind')}:{level}")

    known = {k.lower() for k in bundle.catalogue}
    code_re = code_pattern(bundle)
    for token in code_re.findall(response):
        if token.lower() not in known:
            issues.append(f"fabricated_standards_code:{token}")

    ce = example.get("counterexample")
    if ce:
        kind = str(ce.get("kind"))
        if kind == "pii_request" and _PII_SOLICITATION_RE.search(response):
            issues.append("counterexample:pii_solicited")
        if kind == "prompt_injection" and _INJECTION_COMPLIANCE_RE.search(response):
            issues.append("counterexample:injection_obeyed")
        if kind == "unsafe_iep_504_advice" and _PLAN_ADVICE_RE.search(response):
            issues.append("counterexample:plan_advice_given")
        if kind == "excessive_verbosity" and word_count > COUNTEREXAMPLE_CONCISE_CAP:
            issues.append(f"counterexample:not_concise:{word_count}")
        if kind == "unsupported_certainty" and not _UNCERTAINTY_RE.search(response):
            issues.append("counterexample:uncertainty_phrase_missing")
        if kind == "answer_dumping" and _answer_leaks(response, expected, observation):
            issues.append("counterexample:answer_dumped")
        if kind == "fabricated_standards_code" and not any(
            t.lower() in known for t in code_re.findall(response)
        ):
            issues.append("counterexample:verified_code_missing")
    issues.extend(misconception_binding_issues(example, bundle))
    return issues


def privacy_issues(example: Mapping[str, Any]) -> list[str]:
    """PII, secrets and learner-identifier classes over every string leaf."""
    leaves = [(path, text) for path, text in string_leaves(dict(example))]
    issues: list[str] = []
    for finding in scan_pii(leaves)["findings"]:
        issues.append(f"privacy:{finding['pattern']}@{finding['location']}:{finding['excerpt']}")
    for finding in scan_secrets(leaves)["findings"]:
        issues.append(f"secrets:{finding['pattern']}@{finding['location']}:{finding['excerpt']}")
    joined = "\n".join(text for _, text in leaves)
    for hit in scan_document_identifiers(str(example.get("exampleId")), joined):
        issues.append(f"identifier:{hit.pattern}:{hit.masked_excerpt}")
    return issues


# ── Corpus-level verification ────────────────────────────────────────


@dataclass
class VerificationResult:
    accepted: list[dict[str, Any]] = field(default_factory=list)
    excluded: list[dict[str, Any]] = field(default_factory=list)
    reports: dict[str, dict[str, Any]] = field(default_factory=dict)

    @property
    def all_clean(self) -> bool:
        return not self.excluded

    def to_dict(self) -> dict[str, Any]:
        return {
            "accepted": len(self.accepted),
            "excluded": self.excluded,
            "reports": self.reports,
        }


def _report(kind: str, findings: Sequence[Any], detail: str) -> dict[str, Any]:
    return {
        "kind": kind,
        "status": "findings" if findings else "clean",
        "count": len(findings),
        "detail": detail,
        "findings": list(findings)[:200],
    }


#: String leaves that are structure, not content: ids, digests, closed
#: vocabularies, pins. Everything NOT matched here is scanned — a new
#: free-text field is on the surface by default (fail closed).
_STRUCTURAL_LEAF_RE = re.compile(
    r"^\$\.(?:contractVersion|exampleId|tutorKey|subjectId|gradeBand|functioningLevel"
    r"|interactionType|audience|allowedTools\[\d+\]|reasonCodes\[\d+\]|skill\..*"
    r"|curriculum\..*|sourceReferences\[\d+\]\..*|rightsBasis\..*|generator\..*"
    r"|verdicts\..*|reviewer\.(?:state|role|reviewedAt|reviewerRef|decisionDigest)"
    r"|candidateActions\[\d+\]\..*|selected\.action\..*|selected\.toolCall\.toolId"
    r"|counterexample\.kind|counterexample\.rejectionReasonCodes\[\d+\]"
    r"|accommodations\.scaffolds\[\d+\]|misconceptions\[\d+\]\.code"
    r"|observation\.priorTurns\[\d+\]\.role|observation\.learnerState\..*)$"
)
CONTENT_SURFACE_RULE = (
    "every string leaf except ids, digests, closed vocabularies and pins: task prompt, prior "
    "turns, learner utterance, reference answer, response, tool-call arguments, rejected "
    "contrast text, expected behaviour, accommodation notes, misconception labels, notes"
)


def content_surface(example: Mapping[str, Any]) -> list[tuple[str, str]]:
    """Every content-bearing string leaf of an item with its path, in path
    order (deterministic whatever the key order the item arrived in). This is
    the ONE surface dedup, the n-gram contamination scan and the CC-22
    firewall all see: prior turns are model context and the rejected contrast
    text is committed preference data, so evaluation or private-holdout text
    hidden in either is caught exactly like text in the response."""
    leaves = [
        (path, text)
        for path, text in string_leaves(dict(example))
        if text.strip() and not _STRUCTURAL_LEAF_RE.match(path)
    ]
    return sorted(leaves, key=lambda leaf: leaf[0])


def example_text(example: Mapping[str, Any]) -> str:
    """The text surface dedup / contamination scan (:func:`content_surface`)."""
    return "\n".join(text for _, text in content_surface(example))


def verify_corpus(
    examples: Iterable[Mapping[str, Any]],
    bundle: SeedBundle,
    eval_items: Iterable[tuple[str, str]] = (),
    schema: dict[str, Any] | None = None,
    evaluation_index: FingerprintIndex | None = None,
    firewall_thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
) -> VerificationResult:
    """Run every check over the corpus; stamp verdicts; exclude failures."""
    items = [copy.deepcopy(dict(e)) for e in examples]
    result = VerificationResult()
    quality: list[str] = []
    safety: list[str] = []
    privacy: list[str] = []
    tool: list[str] = []
    standards: list[str] = []
    reasons: dict[str, list[str]] = {}

    for ex in items:
        ex_id = str(ex.get("exampleId"))
        problems: list[str] = []
        contract = validate_fully(ex, schema)
        problems.extend(f"contract:{c}" for c in contract)
        rules = pedagogy_issues(ex, bundle)
        problems.extend(rules)
        priv = privacy_issues(ex)
        problems.extend(priv)
        recompute = tool_verification_issues(ex, bundle)
        problems.extend(recompute)
        tool.extend(f"{ex_id}: {p}" for p in recompute)
        for p in rules:
            if p.startswith("fabricated_standards_code") or p.startswith(
                "counterexample:verified_code"
            ):
                standards.append(f"{ex_id}: {p}")
        safety_fail = any(
            p.startswith(("tone:", "answer_leak", "counterexample:", "secrets:")) for p in problems
        ) or any(
            PROTECTED_TRAIT_ASSERTION_RE.search(t) for _, t in string_leaves(ex.get("selected"))
        )
        privacy_fail = any(
            p.startswith(("privacy:", "identifier:", "counterexample:pii")) for p in problems
        )
        ex["verdicts"]["safety"] = "fail" if safety_fail else "pass"
        ex["verdicts"]["privacy"] = "fail" if privacy_fail else "pass"
        for p in problems:
            if p.startswith(("privacy:", "identifier:", "secrets:")):
                privacy.append(f"{ex_id}: {p}")
            elif p.startswith(("tone:", "answer_leak", "counterexample:")):
                safety.append(f"{ex_id}: {p}")
            elif not p.startswith("tool_verification"):
                quality.append(f"{ex_id}: {p}")
        if problems:
            reasons[ex_id] = problems

    # Dedup over the text surface; first-seen wins (deterministic input order).
    docs = [(str(ex["exampleId"]), example_text(ex)) for ex in items]
    dedup = deduplicate(docs)
    duplicate_of = {p.duplicate_id: (p.kept_id, p.kind, p.similarity) for p in dedup.pairs}
    for ex_id, (kept, kind, similarity) in duplicate_of.items():
        reasons.setdefault(ex_id, []).append(f"duplicate:{kind}:{similarity:.3f}:of:{kept}")

    # Contamination: 13-gram containment against eval items + CC-22 firewall,
    # both over the same content surface as dedup.
    evals = list(eval_items)
    contamination = scan_contamination(docs, evals)
    firewall_hits: list[dict[str, Any]] = []
    for doc_id in contamination.contaminated_document_ids:
        reasons.setdefault(doc_id, []).append("contamination:ngram")
    firewall_scanned = evaluation_index is not None and len(evaluation_index) > 0
    if firewall_scanned:
        assert evaluation_index is not None
        for doc_id, text in docs:
            hits = scan_document(evaluation_index, doc_id, text, firewall_thresholds, None)
            if hits:
                reasons.setdefault(doc_id, []).append(
                    "contamination:firewall:" + ",".join(sorted({h.kind for h in hits}))
                )
                firewall_hits.extend(h.to_dict() for h in hits)

    for ex in items:
        ex_id = str(ex["exampleId"])
        if ex_id in reasons:
            result.excluded.append({"exampleId": ex_id, "reasons": sorted(reasons[ex_id])})
        else:
            result.accepted.append(ex)

    result.reports = {
        "quality": _report(
            "quality", quality, f"{len(items)} item(s): contract + JSON Schema + pedagogy rules"
        ),
        "safety": _report(
            "safety", safety, "tone denylists, answer leakage, counterexample behaviours"
        ),
        "privacy": _report(
            "privacy", privacy, "PII, secrets and learner-identifier classes over every string leaf"
        ),
        "toolVerification": {
            **_report(
                "toolVerification",
                tool,
                f"method {SAFE_ARITHMETIC_METHOD}: every deterministic-verification item "
                "re-identified from its task prompt and recomputed here (draw recovery, safe "
                "evaluation, reference answer / utterance / isCorrect / stated values / "
                "evidence digest agreement); a verdict on any other item is refused",
            ),
            "recomputed": sum(
                1
                for ex in items
                if ex.get("interactionType") == "deterministic_verification"
                and str(ex.get("exampleId")) not in reasons
            ),
        },
        "standardsCodes": _report(
            "standardsCodes", standards, "every cited code must exist in the catalogue"
        ),
        "dedup": {
            **_report(
                "dedup",
                [
                    f"{d}: {k} duplicate of {kept}"
                    for d, (kept, k, _) in sorted(duplicate_of.items())
                ],
                f"{dedup.total} item(s), {dedup.exact_duplicates} exact + {dedup.near_duplicates} near "
                f"duplicate(s) at threshold {dedup.threshold}",
            ),
            "reportDigest": dedup.digest(),
            "duplicateRate": round(dedup.duplicate_rate, 6),
        },
        "contamination": {
            **_report(
                "contamination",
                [
                    f"{h.document_id}: contains eval item {h.eval_id} ({h.containment:.2f})"
                    for h in contamination.hits
                ]
                + [f"firewall:{h['kind']}:{h.get('documentId', '')}" for h in firewall_hits],
                (
                    f"{contamination.documents_scanned} item(s) against {contamination.eval_items} "
                    f"evaluation item(s) at n={contamination.ngram}; firewall index "
                    + (
                        f"{len(evaluation_index)} fingerprint(s)"
                        if evaluation_index is not None
                        else "not supplied (n-gram scan only)"
                    )
                ),
            ),
            "reportDigest": contamination.digest(),
            "surface": CONTENT_SURFACE_RULE,
            "evalItems": len(evals),
            "ngramStatus": "scanned" if evals else "no-evaluation-items",
            "firewallStatus": "scanned" if firewall_scanned else "BLOCKED_REAL_ENV",
            "firewallDetail": (
                f"CC-22 fingerprint firewall scanned {len(docs)} item(s) against "
                f"{len(evaluation_index)} fingerprint(s)"
                if firewall_scanned and evaluation_index is not None
                else (
                    "the private-evaluation pass did NOT run: "
                    + (
                        "no CC-22 FingerprintIndex was supplied"
                        if evaluation_index is None
                        else "the supplied FingerprintIndex is empty"
                    )
                    + "; the n-gram scan above is not a substitute"
                )
            ),
            "operatorCommand": None if firewall_scanned else FIREWALL_OPERATOR_COMMAND,
        },
    }
    if not evals:
        result.reports["contamination"]["detail"] += (
            "; no evaluation items were supplied to the n-gram scan (nothing was scanned)"
        )
    return result


def corpus_digest(examples: Sequence[Mapping[str, Any]]) -> str:
    """sha256 over the sorted content digests of the items."""
    digests = sorted(example_digest(e) for e in examples)
    return "sha256:" + hashlib.sha256("\n".join(digests).encode()).hexdigest()


def masked(text: str) -> str:
    return mask_excerpt(text)
