"""Python port of `compareTypedMath` (packages/scoring/src/math-equivalence.ts).

The handwriting evaluation (scorer v2) judges a reading by the same
equivalence rules the product uses for a typed answer, so a reading of
`0.5` for a written `1/2` counts as the same value, and `5/16` for `5/8`
does not. This module mirrors the TypeScript line for line; it is not a
second definition of equivalence.

Parity: `typed_math_parity.json` holds cases whose verdicts come from the
TypeScript. `tests/test_handwriting_ink_eval_v2.py` checks this port against
them, and `scripts/ci/__tests__/handwriting-typed-math-parity.test.mjs`
checks the TypeScript against the same file, so a change on either side
that is not made on the other fails CI.

JavaScript number behaviour is kept where Python differs: division by zero
gives an infinity or NaN instead of raising, a negative base with a
fractional exponent gives NaN, and only a finite final value is a value.
"""

# ruff: noqa: RUF001 - the printed multiplication sign, minus sign and dashes are the point of this file.
from __future__ import annotations

import math
import re
import unicodedata
from collections.abc import Sequence

Token = tuple[str, float | str]  # ("num", 3.0) | ("var", "x") | ("op", "+")

SAMPLE_POINTS = (-2.5, -1.0, 0.5, 1.75, 3.0, 7.25)
_NUM_RE = re.compile(r"\d+(?:\.\d+)?|\.\d+")
_MIXED_RE = re.compile(r"^([+-]?)(\d+)\s+(\d+)/(\d+)$")
_FRACTION_RE = re.compile(r"^\s*(-?\d+)\s*/\s*(\d+)\s*$")
_NUMERIC_FORM_RE = re.compile(
    r"^(?:[+-]?(?:\d+(?:\.\d+)?|\.\d+)|[+-]?\d+\s*/\s*\d+|[+-]?\d+\s+\d+\s*/\s*\d+|[+-]?(?:\d+(?:\.\d+)?|\.\d+)%)$"
)


def normalize_typed_math(raw: str, variables: Sequence[str] = ()) -> str:
    text = unicodedata.normalize("NFKC", raw).strip()
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"[×·]", "*", text)
    text = text.replace("÷", "/")
    text = re.sub(r"[−–‐]", "-", text)
    if not any(v.lower() == "x" for v in variables):
        text = re.sub(r"(\d+(?:\.\d+)?)\s*[xX]\s*(?=\d)", r"\1*", text)
    return text


def _tokenize(src: str, variables: Sequence[str]) -> list[Token] | None:
    text = re.sub(r"\s+", "", normalize_typed_math(src, variables))
    normalized_vars = [v.lower() for v in variables]
    out: list[Token] = []
    i = 0
    while i < len(text):
        c = text[i]
        num = _NUM_RE.match(text, i)
        if num:
            out.append(("num", float(num.group(0))))
            i = num.end()
            if i < len(text) and text[i] == "%":
                out.extend([("op", "/"), ("num", 100.0)])
                i += 1
            continue
        if re.match(r"[a-z]", c, re.IGNORECASE):
            if c.lower() not in normalized_vars:
                return None
            out.append(("var", c.lower()))
            i += 1
            continue
        if c in "+-*/^()":
            out.append(("op", c))
            i += 1
            continue
        return None
    with_implicit: list[Token] = []
    for tok in out:
        prev = with_implicit[-1] if with_implicit else None
        prev_ends_value = prev is not None and (prev[0] in ("num", "var") or prev == ("op", ")"))
        starts_value = tok[0] in ("num", "var") or tok == ("op", "(")
        if prev_ends_value and starts_value and not (prev is not None and prev[0] == "num" and tok[0] == "num"):
            with_implicit.append(("op", "*"))
        with_implicit.append(tok)
    return with_implicit


def _js_div(a: float, b: float) -> float:
    if b == 0:
        if a == 0 or math.isnan(a):
            return math.nan
        negative = (a < 0) != (math.copysign(1.0, b) < 0)
        return -math.inf if negative else math.inf
    return a / b


def _js_pow(a: float, b: float) -> float:
    try:
        return math.pow(a, b)
    except ValueError:
        return math.nan
    except OverflowError:
        return math.inf


def _evaluate(tokens: list[Token], scope: dict[str, float]) -> float | None:
    pos = 0

    def peek() -> Token | None:
        return tokens[pos] if pos < len(tokens) else None

    def is_op(v: str) -> bool:
        tok = peek()
        return tok is not None and tok[0] == "op" and tok[1] == v

    def primary() -> float | None:
        nonlocal pos
        tok = peek()
        if tok is None:
            return None
        if tok[0] == "num":
            pos += 1
            return float(tok[1])
        if tok[0] == "var":
            pos += 1
            return scope.get(str(tok[1]))
        if is_op("("):
            pos += 1
            v = add()
            if not is_op(")"):
                return None
            pos += 1
            return v
        if is_op("-"):
            pos += 1
            v = power()
            return None if v is None else -v
        if is_op("+"):
            pos += 1
            return power()
        return None

    def power() -> float | None:
        nonlocal pos
        base = primary()
        if base is None:
            return None
        if is_op("^"):
            pos += 1
            exp = power()
            return None if exp is None else _js_pow(base, exp)
        return base

    def product() -> float | None:
        nonlocal pos
        v = power()
        while v is not None and (is_op("*") or is_op("/")):
            op = tokens[pos][1]
            pos += 1
            r = power()
            if r is None:
                return None
            v = v * r if op == "*" else _js_div(v, r)
        return v

    def add() -> float | None:
        nonlocal pos
        v = product()
        while v is not None and (is_op("+") or is_op("-")):
            op = tokens[pos][1]
            pos += 1
            r = product()
            if r is None:
                return None
            v = v + r if op == "+" else v - r
        return v

    value = add()
    if value is not None and pos == len(tokens) and math.isfinite(value):
        return value
    return None


def _read_mixed(text: str) -> str:
    return _MIXED_RE.sub(lambda m: f"{m.group(1)}({m.group(2)}+{m.group(3)}/{m.group(4)})", text.strip())


def values_of(expr: str, variables: Sequence[str] = ()) -> list[float] | None:
    tokens = _tokenize(_read_mixed(normalize_typed_math(expr, variables)), variables)
    if not tokens:
        return None
    used = {str(t[1]) for t in tokens if t[0] == "var"}
    points = SAMPLE_POINTS if used else (0.0,)
    normalized_vars = [v.lower() for v in variables]
    out: list[float] = []
    for p in points:
        scope = {v: p + i * 0.37 for i, v in enumerate(normalized_vars)}
        v = _evaluate(tokens, scope)
        if v is None:
            return None
        out.append(v)
    return out


def close(a: float, b: float) -> bool:
    return abs(a - b) <= 1e-9 * max(1.0, abs(a), abs(b))


def same_values(a: Sequence[float], b: Sequence[float]) -> bool:
    return len(a) == len(b) and all(close(x, y) for x, y in zip(a, b, strict=True))


def is_unsimplified_fraction(raw: str) -> bool:
    m = _FRACTION_RE.match(normalize_typed_math(raw))
    return bool(m and math.gcd(abs(int(m.group(1))), abs(int(m.group(2)))) > 1)


def _is_numeric_answer_form(response: str, normalized: str) -> bool:
    if "÷" in response:
        return False
    return _NUMERIC_FORM_RE.match(normalized) is not None


def _js_string(value: object) -> str:
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def compare_typed_math(
    response: object,
    accepted: str | float | int | Sequence[str | float | int],
    *,
    require_simplified: bool = False,
    variables: Sequence[str] | None = None,
    allow_expressions: bool = False,
) -> str:
    """Returns "equivalent", "not_equivalent", "not_simplified" or "unreadable"."""
    if not isinstance(response, str):
        return "unreadable"
    variables = list(variables or [])
    answer = normalize_typed_math(response, variables)
    if not answer:
        return "unreadable"
    got = values_of(answer, variables)
    if got is None:
        return "unreadable"
    if not variables and not allow_expressions and not _is_numeric_answer_form(response, answer):
        return "not_equivalent"
    answers = list(accepted) if isinstance(accepted, (list, tuple)) else [accepted]
    expected = [v for v in (values_of(_js_string(a), variables) for a in answers) if v is not None]
    if not expected:
        return "unreadable"
    if not any(same_values(v, got) for v in expected):
        return "not_equivalent"
    if require_simplified and is_unsimplified_fraction(answer):
        return "not_simplified"
    return "equivalent"
