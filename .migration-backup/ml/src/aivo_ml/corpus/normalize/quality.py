"""Deterministic text-quality scoring (CC-25).

A score in [0, 1] built from named, individually auditable penalties.
The flags are the explanation: a reviewer sees WHY a unit scored low
(replacement characters, symbol noise, fragmented tokens, repetitive
lines …) instead of a bare number. OCR garbage scores low on several
axes at once; clean prose scores near 1.

Only ever used to withhold from training and to route to review; the
score never edits text.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from .schemas import Detector, QualityScore

QUALITY_SCORER_VERSION = "1.0.0"
DETECTOR = Detector("quality", QUALITY_SCORER_VERSION)

MIN_CHARS = 20
_WORD_RE = re.compile(r"[^\W_]+", re.UNICODE)
_ALLOWED_PUNCT = set(".,;:!?'\"()[]-–—/%&$£€°+=*#@’“”«»…")  # noqa: RUF001
#: A digit INSIDE a letter run ("Fract1ons", "0ne", "sh0uld") is the
#: classic OCR substitution; ordinals, units and codes are exempt.
_MIXED_TOKEN_RE = re.compile(r"^(?:[A-Za-z]+\d+[A-Za-z]+|\d+[A-Za-z]{2,}|[A-Za-z]{2,}\d+)$")
_MIXED_EXEMPT_RE = re.compile(
    r"^\d+(?:st|nd|rd|th|s|d|x|k|m|g|kg|cm|mm|km|ml|l|p|am|pm|h|min|hz|mb|gb|kb|px|pt)$",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class QualityMetrics:
    chars: int
    alpha_ratio: float
    replacement_ratio: float
    symbol_ratio: float
    fragment_ratio: float
    mean_word_length: float
    duplicate_line_ratio: float
    digit_only_line_ratio: float
    caps_ratio: float
    mixed_token_ratio: float


def _is_symbol(ch: str) -> bool:
    if ch.isalnum() or ch.isspace() or ch in _ALLOWED_PUNCT:
        return False
    return unicodedata.category(ch)[0] in ("P", "S", "C")


def measure(text: str) -> QualityMetrics:
    stripped = text.strip()
    visible = [c for c in stripped if not c.isspace()]
    n_visible = len(visible) or 1
    letters = sum(1 for c in visible if c.isalpha())
    replacement = stripped.count("�")
    symbols = sum(1 for c in visible if _is_symbol(c))
    words = _WORD_RE.findall(stripped)
    fragments = sum(
        1 for w in words if len(w) == 1 and w.isalpha() and w.lower() not in ("a", "i", "o")
    )
    mean_len = (sum(len(w) for w in words) / len(words)) if words else 0.0
    lines = [ln.strip() for ln in stripped.splitlines() if ln.strip()]
    dup_ratio = (1 - len(set(lines)) / len(lines)) if lines else 0.0
    digit_lines = sum(1 for ln in lines if re.fullmatch(r"[\d\s.,-]+", ln))
    digit_ratio = digit_lines / len(lines) if lines else 0.0
    upper = sum(1 for c in visible if c.isupper())
    caps_ratio = upper / letters if letters else 0.0
    mixed = sum(1 for w in words if _MIXED_TOKEN_RE.match(w) and not _MIXED_EXEMPT_RE.match(w))
    return QualityMetrics(
        chars=len(stripped),
        alpha_ratio=letters / n_visible,
        replacement_ratio=replacement / n_visible,
        symbol_ratio=symbols / n_visible,
        fragment_ratio=(fragments / len(words)) if words else 0.0,
        mean_word_length=mean_len,
        duplicate_line_ratio=dup_ratio,
        digit_only_line_ratio=digit_ratio,
        caps_ratio=caps_ratio,
        mixed_token_ratio=(mixed / len(words)) if words else 0.0,
    )


def score_text(text: str) -> QualityScore:
    """Score + flags. Each penalty is bounded so one axis cannot alone
    zero a text that is otherwise fine, while several together do."""
    m = measure(text)
    flags: list[str] = []
    penalty = 0.0
    if m.chars < MIN_CHARS:
        flags.append("too-short")
        penalty += 0.35
    if m.alpha_ratio < 0.5:
        flags.append("low-alpha-ratio")
        penalty += min(0.4, (0.5 - m.alpha_ratio) * 1.2)
    if m.replacement_ratio > 0:
        flags.append("replacement-characters")
        penalty += min(0.4, 0.15 + m.replacement_ratio * 4)
    if m.symbol_ratio > 0.08:
        flags.append("symbol-noise")
        penalty += min(0.4, (m.symbol_ratio - 0.08) * 3 + 0.1)
    if m.fragment_ratio > 0.2:
        flags.append("fragmented-tokens")
        penalty += min(0.35, (m.fragment_ratio - 0.2) * 1.5 + 0.1)
    if m.mean_word_length and (m.mean_word_length < 2.5 or m.mean_word_length > 14):
        flags.append("abnormal-word-length")
        penalty += 0.15
    if m.duplicate_line_ratio > 0.3:
        flags.append("repetitive-lines")
        penalty += min(0.3, m.duplicate_line_ratio * 0.5)
    if m.digit_only_line_ratio > 0.5:
        flags.append("digit-only-lines")
        penalty += 0.2
    if m.caps_ratio > 0.6 and m.chars > 60:
        flags.append("shouting")
        penalty += 0.1
    if m.mixed_token_ratio > 0.1:
        flags.append("digit-substitutions")
        penalty += min(0.6, m.mixed_token_ratio * 2.0)
    score = max(0.0, min(1.0, 1.0 - penalty))
    return QualityScore(round(score, 4), tuple(flags), QUALITY_SCORER_VERSION)
