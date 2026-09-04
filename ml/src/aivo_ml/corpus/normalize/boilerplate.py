"""Reversible boilerplate removal (CC-25).

Removes navigation, cookie banners, site chrome, licence/project
boilerplate (Project Gutenberg header/footer, document-level licence
notices that MATCH the card's licence), running headers/footers and
page numbers of paginated sources, OCR noise lines and scraper
artifacts — and records every removal as a span over the BEFORE text
with its bytes, so ``restore(after, removals) == before`` byte for byte.

What it will NOT remove: a licence notice that names a licence the card
does not carry (that is a separately-licensed component and belongs to
``exclusions.py``), a long block (substantive text is never matched by
the short-label patterns), or anything from a block the caller did not
tag or that no pattern names. Removal is only ever whole blocks or whole
lines, never a substring.
"""

from __future__ import annotations

import math
import re
from collections.abc import Sequence
from dataclasses import dataclass

from .exclusions import licence_markers, marker_compatible
from .parsers.base import ParsedBlock
from .quality import _is_symbol
from .schemas import Detector

BOILERPLATE_VERSION = "1.0.0"
DETECTOR = Detector("boilerplate", BOILERPLATE_VERSION)

BLOCK_SEPARATOR = "\n\n"

GUTENBERG_START_RE = re.compile(r"\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG", re.IGNORECASE)
GUTENBERG_END_RE = re.compile(r"\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG", re.IGNORECASE)
COOKIE_TEXT_RE = re.compile(
    r"\bwe use cookies\b|\bthis (?:site|website) uses cookies\b|\baccept (?:all )?cookies\b|"
    r"\bcookie (?:policy|settings|preferences|consent|notice)\b|\bmanage (?:cookies|preferences)\b|"
    r"\b(?:accept|reject|allow) all\b",
    re.IGNORECASE,
)
NAV_LABEL_RE = re.compile(
    r"^(?:skip to (?:main )?content|home|menu|search|log ?in|sign (?:in|up|out)|register|"
    r"contact(?: us)?|about(?: us)?|sitemap|site map|back to top|print(?: this page)?|share|"
    r"next|previous|prev|toggle navigation|breadcrumbs?|main navigation|footer|header|"
    r"privacy(?: policy)?|terms(?: (?:of|and) (?:use|service|conditions))?|accessibility|"
    r"help|faq|subscribe|newsletter|follow us|donate|my account|cart|language|english|"
    r"you are here|related links|quick links|useful links|"
    r"home\s*[>›»/]\s*.{0,60})$",  # noqa: RUF001
    re.IGNORECASE,
)
LICENCE_NOTICE_RE = re.compile(
    r"\b(?:this (?:work|content|document|publication|resource|material) is licensed under|"
    r"licensed under (?:a |the |an )?(?:creative commons|open government licence|cc[\s-]?by)|"
    r"contains public sector information licensed under|©\s*crown copyright|crown copyright|"
    r"creative commons attribution|except where otherwise noted|all rights reserved|"
    r"©\s*(?:19|20)\d{2}|copyright\s*(?:©|\(c\))?\s*(?:19|20)\d{2}|"
    r"produced by (?:[A-Z][a-z]+ ?){1,4}(?:and the online distributed proofreading team)?)",
    re.IGNORECASE,
)
SCRAPER_RE = re.compile(
    r"^(?:\[edit\]|jump to (?:navigation|search|content)|retrieved from .{0,200}|loading\.{2,}|"
    r"javascript (?:is|must be|seems to be) (?:disabled|enabled|required|turned off).{0,120}|"
    r"share this (?:page|article|post)|print this page|back to top|advertisements?|"
    r"sponsored (?:content|links?)|read more|click here|last (?:updated|modified|reviewed):?.{0,80}|"
    r"page (?:last )?updated.{0,80}|\d+ comments?|rate this (?:page|article)|"
    r"was this (?:page|article) helpful\??|(?:show|hide) (?:all|details)|"
    r"(?:previous|next) (?:page|article|post)|©?\s*(?:19|20)\d{2}\s*[-–]\s*(?:19|20)\d{2}|"  # noqa: RUF001
    r"page \d+ of \d+|\[\d+\]|▲|▼|»|«)$",
    re.IGNORECASE,
)
PAGE_NUMBER_RE = re.compile(
    r"^(?:page\s*)?[-–—]?\s*\d{1,4}\s*[-–—]?(?:\s*(?:of|/)\s*\d{1,4})?$|^[ivxlcdm]{1,7}$",  # noqa: RUF001
    re.IGNORECASE,
)
_SHORT_LABEL_MAX = 60
_NOTICE_HEAD_TAIL = 3
_RUNNING_MAX_CHARS = 120
_RUNNING_MIN_SHARE = 0.3


@dataclass(frozen=True)
class Removal:
    kind: str
    char_start: int
    char_end: int
    page: int | None
    item_path: str
    text: str


@dataclass
class BoilerplateResult:
    before_text: str
    after_text: str
    kept_blocks: list[ParsedBlock]
    removals: list[Removal]


# ── Span arithmetic ──────────────────────────────────────────────────


def spans_for_removed_items(
    items: Sequence[tuple[int, int]], removed: set[int], separator_len: int
) -> list[tuple[int, int]]:
    """Spans (in the joined text) that delete the removed items AND
    exactly one separator each, so that deleting them from
    ``sep.join(items)`` yields ``sep.join(kept items)``."""
    spans: list[tuple[int, int]] = []
    consumed_following: set[int] = set()  # index i whose following separator is consumed
    for index, (start, end) in enumerate(items):
        if index not in removed:
            continue
        if index > 0 and (index - 1) not in consumed_following:
            spans.append((start - separator_len, end))
        elif index + 1 < len(items):
            spans.append((start, end + separator_len))
            consumed_following.add(index)
        else:
            spans.append((start, end))
    return merge_spans(spans)


def merge_spans(spans: Sequence[tuple[int, int]]) -> list[tuple[int, int]]:
    """Merge OVERLAPPING spans only; touching spans stay separate so each
    removal keeps its own kind and item path in the ledger."""
    out: list[tuple[int, int]] = []
    for start, end in sorted(spans):
        if out and start < out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], end))
        else:
            out.append((start, end))
    return out


def delete_spans(text: str, spans: Sequence[tuple[int, int]]) -> str:
    out: list[str] = []
    cursor = 0
    for start, end in sorted(spans):
        out.append(text[cursor:start])
        cursor = end
    out.append(text[cursor:])
    return "".join(out)


def restore(after_text: str, removals: Sequence[Removal]) -> str:
    """Reinsert removed spans (before-text offsets, ascending)."""
    out = after_text
    for removal in sorted(removals, key=lambda r: r.char_start):
        out = out[: removal.char_start] + removal.text + out[removal.char_start :]
    return out


# ── Detectors ────────────────────────────────────────────────────────


def _gutenberg(blocks: Sequence[ParsedBlock]) -> dict[int, str]:
    out: dict[int, str] = {}
    start = next((i for i, b in enumerate(blocks) if GUTENBERG_START_RE.search(b.text)), None)
    end = next((i for i, b in enumerate(blocks) if GUTENBERG_END_RE.search(b.text)), None)
    if start is not None:
        for i in range(start + 1):
            out[i] = "project_boilerplate"
    if end is not None:
        for i in range(end, len(blocks)):
            out[i] = "project_boilerplate"
    return out


def _regions(blocks: Sequence[ParsedBlock]) -> dict[int, str]:
    out: dict[int, str] = {}
    for i, block in enumerate(blocks):
        region = block.attrs.get("region")
        if region == "navigation":
            out[i] = "navigation"
        elif region == "cookie_banner":
            out[i] = "cookie_banner"
        elif region == "site_chrome":
            out[i] = "site_chrome"
        elif block.kind in ("paragraph", "list_item", "table_cell"):
            text = block.text.strip()
            if COOKIE_TEXT_RE.search(text) and len(text) <= 400:
                out[i] = "cookie_banner"
            elif len(text) <= _SHORT_LABEL_MAX and NAV_LABEL_RE.match(text):
                out[i] = "navigation"
    return out


def _licence_notices(blocks: Sequence[ParsedBlock], card_licence_identifier: str) -> dict[int, str]:
    out: dict[int, str] = {}
    total = len(blocks)
    for i, block in enumerate(blocks):
        text = block.text.strip()
        in_margin = i < _NOTICE_HEAD_TAIL or i >= total - _NOTICE_HEAD_TAIL
        if not (in_margin or block.attrs.get("region")):
            continue
        if len(text) > 600 or not LICENCE_NOTICE_RE.search(text):
            continue
        markers = licence_markers(text)
        if markers and not all(marker_compatible(m, card_licence_identifier) for m in markers):
            continue  # names another licence: exclusions.py's business
        out[i] = "licence_boilerplate"
    return out


def _running_header_footer(blocks: Sequence[ParsedBlock], page_count: int | None) -> dict[int, str]:
    out: dict[int, str] = {}
    if not page_count or page_count < 2:
        for i, block in enumerate(blocks):
            if block.page is not None and PAGE_NUMBER_RE.match(block.text.strip()):
                out[i] = "page_number"
        return out
    by_page: dict[int, list[int]] = {}
    for i, block in enumerate(blocks):
        if block.page is not None:
            by_page.setdefault(block.page, []).append(i)
    threshold = max(2, math.ceil(page_count * _RUNNING_MIN_SHARE))

    def key(block: ParsedBlock) -> str:
        return re.sub(r"\d+", "#", block.text.strip().lower())

    for position, kind in ((0, "running_header"), (-1, "running_footer")):
        counts: dict[str, list[int]] = {}
        for indices in by_page.values():
            index = indices[position]
            block = blocks[index]
            if len(block.text) <= _RUNNING_MAX_CHARS:
                counts.setdefault(key(block), []).append(index)
        for indices in counts.values():
            if len(indices) >= threshold:
                for index in indices:
                    out.setdefault(index, kind)
    for i, block in enumerate(blocks):
        if i not in out and PAGE_NUMBER_RE.match(block.text.strip()):
            out[i] = "page_number"
    return out


def _scraper_artifacts(blocks: Sequence[ParsedBlock]) -> dict[int, str]:
    out: dict[int, str] = {}
    for i, block in enumerate(blocks):
        text = block.text.strip()
        if len(text) <= 240 and SCRAPER_RE.match(text):
            out[i] = "scraper_artifact"
    return out


def line_noise_ratio(line: str) -> float:
    visible = [c for c in line if not c.isspace()]
    if not visible:
        return 0.0
    noisy = sum(1 for c in visible if _is_symbol(c) or c == "�")
    tokens = re.findall(r"\S+", line)
    fragments = sum(
        1 for t in tokens if len(t) == 1 and t.isalpha() and t.lower() not in ("a", "i", "o")
    )
    noisy += fragments
    return noisy / len(visible)


def is_noise_line(line: str) -> bool:
    stripped = line.strip()
    if not stripped:
        return False
    if not any(c.isalnum() for c in stripped):
        return True  # rules, scene breaks, scanner streaks: no text at all
    return line_noise_ratio(stripped) > 0.5


def _ocr_noise(blocks: Sequence[ParsedBlock], skip: set[int]) -> dict[tuple[int, int], str]:
    """(block index, line index) → kind for noise lines in kept blocks."""
    out: dict[tuple[int, int], str] = {}
    for i, block in enumerate(blocks):
        if i in skip:
            continue
        for j, line in enumerate(block.text.split("\n")):
            if is_noise_line(line):
                out[(i, j)] = "ocr_noise"
    return out


# ── Orchestration ────────────────────────────────────────────────────


def remove_boilerplate(
    blocks: Sequence[ParsedBlock],
    before_text: str,
    card_licence_identifier: str,
    page_count: int | None,
) -> BoilerplateResult:
    """Apply every detector; return kept blocks + the removal ledger.

    ``blocks`` must carry ``char_start``/``char_end`` into ``before_text``
    (blocks joined by :data:`BLOCK_SEPARATOR`).
    """
    block_kinds: dict[int, str] = {}
    for detector in (
        lambda: _gutenberg(blocks),
        lambda: _regions(blocks),
        lambda: _licence_notices(blocks, card_licence_identifier),
        lambda: _running_header_footer(blocks, page_count),
        lambda: _scraper_artifacts(blocks),
    ):
        for index, kind in detector().items():
            block_kinds.setdefault(index, kind)
    line_kinds = _ocr_noise(blocks, set(block_kinds))

    removals: list[Removal] = []
    items = [(b.char_start, b.char_end) for b in blocks]
    block_spans = spans_for_removed_items(items, set(block_kinds), len(BLOCK_SEPARATOR))
    span_kind = _kind_for_spans(block_spans, items, block_kinds)
    for start, end in block_spans:
        first = next(
            i for i, (s, e) in enumerate(items) if i in block_kinds and s >= start and e <= end
        )
        removals.append(
            Removal(
                span_kind[(start, end)],
                start,
                end,
                blocks[first].page,
                blocks[first].item_path,
                before_text[start:end],
            )
        )

    kept_blocks: list[ParsedBlock] = []
    line_spans: list[tuple[int, int]] = []
    for i, block in enumerate(blocks):
        if i in block_kinds:
            continue
        removed_lines = {j for (bi, j) in line_kinds if bi == i}
        if not removed_lines:
            kept_blocks.append(block)
            continue
        lines = block.text.split("\n")
        offsets: list[tuple[int, int]] = []
        cursor = block.char_start
        for line in lines:
            offsets.append((cursor, cursor + len(line)))
            cursor += len(line) + 1
        spans = spans_for_removed_items(offsets, removed_lines, 1)
        for start, end in spans:
            removals.append(
                Removal(
                    "ocr_noise", start, end, block.page, block.item_path, before_text[start:end]
                )
            )
        line_spans.extend(spans)
        kept_text = "\n".join(ln for j, ln in enumerate(lines) if j not in removed_lines)
        if kept_text.strip():
            kept_blocks.append(
                ParsedBlock(
                    block.kind,
                    kept_text,
                    block.item_path,
                    block.page,
                    block.level,
                    dict(block.attrs),
                    block.char_start,
                    block.char_end,
                )
            )
    all_spans = merge_spans([*block_spans, *line_spans])
    after_text = delete_spans(before_text, all_spans)
    removals.sort(key=lambda r: r.char_start)
    return BoilerplateResult(before_text, after_text, kept_blocks, removals)


def _kind_for_spans(
    spans: Sequence[tuple[int, int]],
    items: Sequence[tuple[int, int]],
    block_kinds: dict[int, str],
) -> dict[tuple[int, int], str]:
    """A merged span covering several removed blocks takes the kind of
    its FIRST block; each block's own kind stays visible in the ledger
    through the item_path of that first block. Deterministic."""
    out: dict[tuple[int, int], str] = {}
    for start, end in spans:
        for index, (s, e) in enumerate(items):
            if index in block_kinds and s >= start and e <= end:
                out[(start, end)] = block_kinds[index]
                break
    return out
