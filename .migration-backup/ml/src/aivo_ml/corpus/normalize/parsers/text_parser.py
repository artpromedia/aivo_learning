"""Plain-text / Markdown parser (CC-25).

Paragraphs are runs of non-blank lines; form feeds separate pages. A
paragraph is a heading when it is a single short line without terminal
punctuation that is Markdown-hashed, ALL CAPS, numbered (``1.2 Title``)
or starts with a structural word (Chapter / Section / Unit / Lesson …).
A paragraph whose every line is a bullet or numbered marker becomes one
``list_item`` block per line. Locators are ``line:<first>-<last>``
(1-based, whole file).

The classifier is shared with the PDF parser so the two formats segment
identically once text has been extracted.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

from ..schemas import ParserIdentity
from .base import ParsedBlock, ParsedDocument, ParseRefused, ParserSpec

PARSER = ParserIdentity("text", "1.0.0")

_MD_HEADING_RE = re.compile(r"^(#{1,6})\s+(\S.*)$")
_NUMBERED_HEADING_RE = re.compile(r"^(\d+(?:\.\d+)*)\.?\s+[A-Z][^\n]{0,90}$")
_WORD_HEADING_RE = re.compile(
    r"^(?:Chapter|Section|Unit|Part|Lesson|Module|Topic|Appendix|Introduction|Summary|"
    r"Key Stage|Grade|Year)\b[^\n]{0,90}$"
)
_LIST_RE = re.compile(r"^\s*(?:[-*•‣▪]|\d{1,3}[.)]|[a-z][.)]|\([a-z0-9]{1,2}\))\s+\S")
_TERMINAL_PUNCT = ".;:,"


def classify_paragraph(text: str) -> tuple[str, int | None, str]:
    """(kind, heading level, cleaned text) for one paragraph."""
    lines = text.split("\n")
    if len(lines) == 1:
        line = lines[0].strip()
        md = _MD_HEADING_RE.match(line)
        if md:
            return "heading", len(md.group(1)), md.group(2).strip()
        letters = [c for c in line if c.isalpha()]
        if len(line) <= 100 and letters and line[-1] not in _TERMINAL_PUNCT:
            if len(letters) >= 3 and all(c.isupper() for c in letters):
                return "heading", 1, line
            numbered = _NUMBERED_HEADING_RE.match(line)
            if numbered and len(line.split()) <= 12:
                return "heading", numbered.group(1).count(".") + 1, line
            if _WORD_HEADING_RE.match(line) and len(line.split()) <= 12:
                return "heading", 2, line
    return "paragraph", None, text


def blocks_from_text(
    text: str, page: int | None, path_prefix: str, line_offset: int
) -> list[ParsedBlock]:
    """Paragraph / heading / list-item blocks for one page of text.

    ``line_offset`` is the 1-based number of the page's first line so the
    ``line:`` locators count from the top of the file.
    """
    blocks: list[ParsedBlock] = []
    lines = text.split("\n")
    run: list[tuple[int, str]] = []

    def flush() -> None:
        if not run:
            return
        first, last = run[0][0], run[-1][0]
        body = "\n".join(ln for _, ln in run)
        if all(_LIST_RE.match(ln) for _, ln in run):
            for number, ln in run:
                blocks.append(
                    ParsedBlock(
                        "list_item", ln.strip(), f"{path_prefix}line:{number}-{number}", page
                    )
                )
        else:
            kind, level, cleaned = classify_paragraph(body)
            blocks.append(
                ParsedBlock(kind, cleaned.strip(), f"{path_prefix}line:{first}-{last}", page, level)
            )
        run.clear()

    for offset, raw in enumerate(lines):
        line = raw.rstrip()
        if line.strip():
            run.append((line_offset + offset, line))
        else:
            flush()
    flush()
    return blocks


def decode(data: bytes, hints: Mapping[str, Any]) -> str:
    encoding = str(hints.get("encoding", "utf-8"))
    try:
        text = data.decode(encoding)
    except (UnicodeDecodeError, LookupError) as exc:
        raise ParseRefused([f"undecodable:{encoding}:{type(exc).__name__}"]) from None
    if text.startswith("﻿"):
        text = text[1:]
    return text.replace("\r\n", "\n").replace("\r", "\n")


def parse(data: bytes, hints: Mapping[str, Any]) -> ParsedDocument:
    text = decode(data, hints)
    doc = ParsedDocument(PARSER, "text/plain")
    pages = text.split("\f")
    paged = len(pages) > 1
    line_no = 1
    for index, page_text in enumerate(pages, start=1):
        page = index if paged else None
        prefix = f"page:{index}/" if paged else ""
        doc.blocks.extend(blocks_from_text(page_text, page, prefix, line_no))
        line_no += page_text.count("\n")
    doc.page_count = len(pages) if paged else None
    for block in doc.blocks:
        if block.kind == "heading":
            doc.title = block.text
            break
    return doc


SPEC = ParserSpec(PARSER, parse)
