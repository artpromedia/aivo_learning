# ruff: noqa: RUF001 - math symbols and typographic marks are the data this module normalizes.
"""Deterministic post-processing for homework OCR text (HW-1, the ONE home).

The Aivo-hosted reading model (``aivo-vision``, owner decision HW-D1) turns a
photo into plain text with math written as LaTeX. Everything after that is
here and is pure: no I/O, no model calls, no randomness.

  * ``normalize_math``          common OCR misreadings → canonical symbols
  * ``extract_math_expressions`` math spans → LaTeX, classified
  * ``split_problems``          page text → numbered problems with choices
  * ``estimate_confidence``     a per-problem reading confidence

Ported from homework-svc ``services/ocr/latex.ts`` and the problem splitter of
its OCR orchestrator, so the platform keeps one copy (Gate A, HW-1 c). The
homework-svc copy is deleted with the rest of that orchestrator in HW-2.

Confidence is honest about where it comes from. An OCR runtime that reports
per-line scores (``source="runtime"``) is used as-is; otherwise the score is a
deterministic estimate from what the text itself shows (``source="heuristic"``:
``[illegible]`` markers, unreadable characters, unbalanced LaTeX, a cut-off
reply). The confirmation threshold is an operator setting until the bake-off
picks one (``AIVO_OCR_CONFIRM_THRESHOLD``, default 0.75).
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from typing import Any

# ---------------------------------------------------------------------------
# Math normalization and LaTeX extraction (port of latex.ts)
# ---------------------------------------------------------------------------

_MATH_RULES: tuple[tuple[re.Pattern[str], str, str], ...] = (
    (re.compile(r"\bpi\b", re.I), "π", "greek"),
    (re.compile(r"\btheta\b", re.I), "θ", "greek"),
    (re.compile(r"\balpha\b", re.I), "α", "greek"),
    (re.compile(r"\bbeta\b", re.I), "β", "greek"),
    (re.compile(r"\bsqrt\b", re.I), "√", "function"),
    (re.compile(r"\binfinity\b", re.I), "∞", "symbol"),
    (re.compile(r"\*{2}"), "^", "operator"),
    (re.compile(r"(?<=\d)(\s?)[xX](?=\s?\d)"), r"\1×", "operator"),
    (re.compile(r"\bl\b(?=\s*[+\-*/=×÷])"), "1", "letter-to-digit"),
    (re.compile(r"(?<=[+\-*/=×÷] )l\b|(?<=[+\-*/=×÷])l\b"), "1", "letter-to-digit"),
    (re.compile(r"\bO\b(?=\s*[+\-*/=×÷])"), "0", "letter-to-digit"),
    (re.compile(r"(?<=[+\-*/=×÷] )O\b|(?<=[+\-*/=×÷])O\b"), "0", "letter-to-digit"),
)


@dataclass(frozen=True)
class MathExpression:
    raw: str
    latex: str
    type: str


def normalize_math(text: str) -> tuple[str, list[dict[str, str]]]:
    """(normalized text, substitutions). Ordered and deterministic."""
    subs: list[dict[str, str]] = []
    out = text
    for pattern, replacement, kind in _MATH_RULES:
        for m in pattern.finditer(out):
            subs.append(
                {"original": m.group(0), "normalized": replacement.replace(r"\1", ""), "type": kind}
            )
        out = pattern.sub(replacement, out)
    return out, subs


_SYMBOL_LATEX: tuple[tuple[str, str], ...] = (
    ("×", "\\times "),
    ("÷", "\\div "),
    ("π", "\\pi "),
    ("θ", "\\theta "),
    ("α", "\\alpha "),
    ("β", "\\beta "),
    ("Σ", "\\sum "),
    ("∑", "\\sum "),
    ("∫", "\\int "),
    ("≤", "\\leq "),
    ("≥", "\\geq "),
    ("≠", "\\neq "),
    ("∞", "\\infty "),
)


def to_latex(expression: str, kind: str) -> str:
    latex = expression.strip()
    if kind == "fraction":
        frac = re.fullmatch(r"\s*(\d+)\s*/\s*(\d+)\s*", latex)
        if frac:
            return f"\\frac{{{frac.group(1)}}}{{{frac.group(2)}}}"
    latex = re.sub(r"\^\s*(\w+)", r"^{\1}", latex)
    latex = re.sub(r"√\s*", "\\\\sqrt", latex)
    for symbol, cmd in _SYMBOL_LATEX:
        latex = latex.replace(symbol, cmd)
    latex = re.sub(r"\\sqrt\s*\(?\s*(\w+)\s*\)?", r"\\sqrt{\1}", latex)
    return re.sub(r"\s+", " ", latex).strip()


_EXPRESSION_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"(?:sin|cos|tan|log|ln|exp)\s*\([^)]*\)", re.I), "function"),
    (re.compile(r"[Σ∑]\s*[\w()=]+"), "summation"),
    (re.compile(r"∫\s*[\w()]+"), "integral"),
    (re.compile(r"√\s*\(?\s*\w+\)?"), "radical"),
    (re.compile(r"[\w)]+\s*\^\s*[\w(]+"), "exponent"),
    (re.compile(r"\b\d+\s*/\s*\d+\b"), "fraction"),
    (re.compile(r"[\w.]+\s*[<>≤≥≠]\s*[\w.]+"), "inequality"),
    (
        re.compile(
            r"[\w().]+(?:\s*[+\-*/^×÷]\s*[\w().]+)*\s*=\s*[\w().?]+(?:\s*[+\-*/^×÷]\s*[\w().]+)*"
        ),
        "equation",
    ),
    (re.compile(r"\d+\s*[+\-×÷*/]\s*\d+"), "equation"),
)

_LATEX_SPAN = re.compile(r"\$\$(.+?)\$\$|\$(.+?)\$|\\\((.+?)\\\)|\\\[(.+?)\\\]", re.S)


def extract_math_expressions(text: str) -> list[MathExpression]:
    """Distinct math spans in reading order, most specific class per span.

    LaTeX the reading model already wrote (``$...$``, ``\\(...\\)``) is kept
    verbatim; plain-text math is classified and rendered to LaTeX."""
    hits: list[tuple[int, int, str, str, str | None]] = []
    for m in _LATEX_SPAN.finditer(text):
        inner = next(g for g in m.groups() if g is not None).strip()
        if inner:
            hits.append((m.start(), m.end(), inner, "latex", inner))
    for pattern, kind in _EXPRESSION_PATTERNS:
        for m in pattern.finditer(text):
            raw = m.group(0).strip()
            if not raw:
                continue
            start = m.start() + (len(m.group(0)) - len(m.group(0).lstrip()))
            hits.append((start, start + len(raw), raw, kind, None))
    # Earliest first; for the same start the widest span (LaTeX before plain).
    hits.sort(key=lambda h: (h[0], -(h[1] - h[0]), 0 if h[3] == "latex" else 1))
    accepted: list[tuple[int, int, str, str, str | None]] = []
    for hit in hits:
        if not any(hit[0] < a[1] and a[0] < hit[1] for a in accepted):
            accepted.append(hit)
    accepted.sort(key=lambda h: h[0])
    return [
        MathExpression(
            raw=raw, latex=given if given is not None else to_latex(raw, kind), type=kind
        )
        for _s, _e, raw, kind, given in accepted
    ]


# ---------------------------------------------------------------------------
# Confidence
# ---------------------------------------------------------------------------

_ILLEGIBLE = re.compile(r"\[(?:illegible|unclear|\?+)\]", re.I)
_READABLE_CHAR = re.compile(r"[\w\s.,;:!?'\"()\[\]{}+\-*/=<>^_$\\%&#@|~`×÷√π≤≥≠∞°·…–—’‘“”]", re.U)


def confirm_threshold() -> float:
    raw = os.environ.get("AIVO_OCR_CONFIRM_THRESHOLD", "").strip()
    try:
        value = float(raw) if raw else 0.75
    except ValueError:
        return 0.75
    return value if 0.0 < value <= 1.0 else 0.75


def estimate_confidence(text: str, *, truncated: bool = False) -> float:
    """Deterministic 0..1 reading confidence from the text alone."""
    stripped = text.strip()
    if not stripped:
        return 0.0
    score = 0.95
    illegible = len(_ILLEGIBLE.findall(stripped))
    score -= min(0.6, 0.3 * illegible)
    unreadable = sum(1 for ch in stripped if not _READABLE_CHAR.match(ch))
    score -= min(0.5, 2.0 * unreadable / max(1, len(stripped)))
    if stripped.count("{") != stripped.count("}") or stripped.count("$") % 2:
        score -= 0.2
    if len(stripped) < 4:
        score -= 0.4
    if truncated:
        score -= 0.3
    return round(max(0.0, min(1.0, score)), 2)


# ---------------------------------------------------------------------------
# Problem splitting
# ---------------------------------------------------------------------------

_NUMBERED = re.compile(r"^\s*(?:(?:problem|question|q)\s*)?(\d{1,3})\s*[.):]\s*(.*)$", re.I)
_CHOICE = re.compile(r"^\s*\(?([A-Ha-h])[.)]\s+(.+)$")


@dataclass
class SplitProblem:
    number: int
    text: str
    choices: list[str] = field(default_factory=list)


def split_problems(text: str) -> list[SplitProblem]:
    """Numbered items first; then blank-line blocks; else the whole text.

    Answer-choice lines (``A) ...``, ``(b) ...``) attach to the item above."""
    lines = [ln.rstrip() for ln in text.strip().splitlines()]
    problems: list[SplitProblem] = []
    current: SplitProblem | None = None
    for line in lines:
        numbered = _NUMBERED.match(line)
        if numbered:
            current = SplitProblem(number=int(numbered.group(1)), text=numbered.group(2).strip())
            problems.append(current)
            continue
        if current is None:
            continue
        choice = _CHOICE.match(line)
        if choice:
            current.choices.append(f"{choice.group(1).upper()}) {choice.group(2).strip()}")
        elif line.strip():
            current.text = f"{current.text} {line.strip()}".strip()
    if problems:
        return [p for p in problems if p.text or p.choices]
    blocks = [b.strip() for b in re.split(r"\n\s*\n+", text.strip()) if b.strip()]
    if len(blocks) > 1:
        return [SplitProblem(number=i + 1, text=" ".join(b.split())) for i, b in enumerate(blocks)]
    whole = " ".join(text.split())
    return [SplitProblem(number=1, text=whole)] if whole else []


def classify_problem(text: str, choices: list[str], math: list[MathExpression]) -> str:
    if len(choices) >= 2:
        return "MCQ"
    words = len(text.split())
    if math and words <= 12:
        return "EQUATION"
    if words > 12 and re.search(r"\d", text):
        return "WORD_PROBLEM"
    return "SHORT_ANSWER"


def runtime_line_confidence(lines: Any, problem_text: str) -> float | None:
    """The lowest runtime-reported score among lines that belong to a problem
    (a line belongs when its text appears in the problem). None when the
    runtime reported no usable per-line scores."""
    if not isinstance(lines, list):
        return None
    norm_problem = " ".join(problem_text.split())
    scores: list[float] = []
    for line in lines:
        if not isinstance(line, dict):
            continue
        t = " ".join(str(line.get("text") or "").split())
        c = line.get("confidence")
        if not t or not isinstance(c, (int, float)) or isinstance(c, bool):
            continue
        if t in norm_problem and 0.0 <= float(c) <= 1.0:
            scores.append(float(c))
    return round(min(scores), 2) if scores else None
