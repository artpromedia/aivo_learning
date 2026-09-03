"""Sentence and section segmentation (CC-25). Deterministic, stdlib.

Sentences are found by a scanner rather than one regex so every rule is
readable: a terminator ends a sentence unless it closes a known
abbreviation, an initial, a decimal, or a numbered list marker, and (for
Latin punctuation) it must be followed by whitespace or the end of text.
CJK, Arabic and Devanagari terminators need no following whitespace.

Sections follow the parser's heading blocks: a heading of level *n*
closes every open heading of level >= *n*; blocks between headings belong
to the innermost open one. Offsets are always relative to the text the
caller passed in.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from .parsers.base import ParsedBlock
from .schemas import Detector, Sentence

SEGMENTER_VERSION = "1.0.0"
DETECTOR = Detector("segmentation", SEGMENTER_VERSION)

_LATIN_TERMINATORS = ".!?"
# Full-width, Arabic and Devanagari terminators are the point, not
# look-alikes of ASCII punctuation.
_OTHER_TERMINATORS = "。！？؟।"  # noqa: RUF001
_CLOSERS = "\"'’”)]』」»"  # noqa: RUF001

ABBREVIATIONS: frozenset[str] = frozenset(
    {
        "mr",
        "mrs",
        "ms",
        "dr",
        "prof",
        "sr",
        "jr",
        "st",
        "no",
        "vs",
        "etc",
        "e.g",
        "i.e",
        "fig",
        "figs",
        "eq",
        "approx",
        "dept",
        "cf",
        "al",
        "ca",
        "p",
        "pp",
        "vol",
        "ch",
        "sec",
        "para",
        "ed",
        "eds",
        "rev",
        "gen",
        "ex",
        "inc",
        "ltd",
        "co",
        "govt",
        "u.s",
        "u.k",
        "a.m",
        "p.m",
        "min",
        "max",
    }
)


def _preceding_token(text: str, index: int) -> str:
    j = index
    while j > 0 and (text[j - 1].isalnum() or text[j - 1] == "."):
        j -= 1
    return text[j:index]


def _is_boundary(text: str, index: int, after: int) -> bool:
    ch = text[index]
    if ch in _OTHER_TERMINATORS:
        return True
    if ch == ".":
        token = _preceding_token(text, index).lower()
        if token in ABBREVIATIONS:
            return False
        if len(token) == 1 and token.isalpha():
            return False  # an initial: "J. Smith"
        if token.isdigit() and after < len(text) and text[after].isdigit():
            return False  # decimal "3.14"
        if token.isdigit() and index - len(token) == 0:
            return False  # a list marker "1. First"
    if after >= len(text):
        return True
    return text[after].isspace()


def split_sentences(text: str) -> list[Sentence]:
    """Sentences with (start, end) offsets into ``text``."""
    sentences: list[Sentence] = []
    start = 0
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if ch in _LATIN_TERMINATORS or ch in _OTHER_TERMINATORS:
            after = i + 1
            while after < n and (
                text[after] in _LATIN_TERMINATORS
                or text[after] in _OTHER_TERMINATORS
                or text[after] in _CLOSERS
            ):
                after += 1
            if _is_boundary(text, i, after):
                _push(sentences, text, start, after)
                start = after
                i = after
                continue
        elif ch == "\n" and text[i : i + 2] == "\n\n":
            _push(sentences, text, start, i)
            start = i
        i += 1
    _push(sentences, text, start, n)
    return sentences


def _push(out: list[Sentence], text: str, start: int, end: int) -> None:
    segment = text[start:end]
    stripped = segment.strip()
    if not stripped:
        return
    lead = len(segment) - len(segment.lstrip())
    s = start + lead
    out.append(Sentence(stripped, s, s + len(stripped)))


@dataclass(frozen=True)
class Section:
    heading: str | None
    path: tuple[str, ...]
    index: int
    block_indices: tuple[int, ...]


def segment_sections(blocks: Sequence[ParsedBlock]) -> list[Section]:
    """Group blocks under their headings (document order preserved)."""
    sections: list[Section] = []
    open_headings: list[tuple[int, str]] = []
    current: list[int] = []
    current_heading: str | None = None

    def flush() -> None:
        nonlocal current, current_heading
        if current or current_heading is not None:
            sections.append(
                Section(
                    current_heading,
                    tuple(h for _, h in open_headings),
                    len(sections),
                    tuple(current),
                )
            )
        current = []
        current_heading = None

    for index, block in enumerate(blocks):
        if block.kind == "heading":
            flush()
            level = block.level or 1
            while open_headings and open_headings[-1][0] >= level:
                open_headings.pop()
            open_headings.append((level, block.text.strip()))
            current_heading = block.text.strip()
            continue
        current.append(index)
    flush()
    return sections
