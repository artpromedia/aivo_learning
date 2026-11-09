"""Parser contract shared by every format parser (CC-25).

A parser turns approved raw BYTES into a :class:`ParsedDocument`: an
ordered list of text blocks (each with a structural address and, when the
format has pages, a page number), the structured standards records the
format exposes, every embedded-asset reference it found, and its OCR
hook records. Parsers are pure functions of ``(bytes, hints)`` — no
network, no clock, no randomness — so the same bytes always yield the
same document, which is what lets a derived version be reproduced.

A parser REFUSES (``ParseRefused``) rather than degrading: an undecodable
encoding, a DTD in XML, an encrypted or script-bearing PDF, a CSV without
a code column. The pipeline turns a refusal into an exclusion record
with the exact reason; nothing partial is emitted.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlsplit, urlunsplit

from ..schemas import ParserIdentity

BLOCK_KINDS: tuple[str, ...] = (
    "heading",
    "paragraph",
    "list_item",
    "table_cell",
    "preformatted",
    "quote",
    "term",
    "definition",
    "field",
    "caption",
)


class ParseRefused(ValueError):
    """Bytes this parser will not turn into records. Carries every reason."""

    def __init__(self, issues: list[str]):
        super().__init__("parse refused: " + "; ".join(issues))
        self.issues = list(issues)


@dataclass
class ParsedBlock:
    """One text block in document order."""

    kind: str
    text: str
    item_path: str
    page: int | None = None
    level: int | None = None
    #: Format-specific facts the later stages read: ``region`` (nav /
    #: footer / cookie …), ``classes``, ``quoted``, ``links``, ``licence_href``.
    attrs: dict[str, str] = field(default_factory=dict)
    #: Filled by the pipeline once the NFC document text is assembled.
    char_start: int = 0
    char_end: int = 0


@dataclass(frozen=True)
class AssetRef:
    kind: str
    reference: str
    alt_text: str
    item_path: str
    page: int | None = None


@dataclass
class StructuredRecord:
    """A curriculum-standard record as the SOURCE states it. Missing
    facts stay ``None`` — the normalizer never fills a grade or invents
    a code."""

    code: str
    description: str
    item_path: str
    page: int | None = None
    label: str | None = None
    grade: str | None = None
    subject: str | None = None
    strand: str | None = None
    parent_code: str | None = None
    notes: str | None = None
    effective_from: str | None = None
    effective_until: str | None = None
    cross_references: list[dict[str, Any]] = field(default_factory=list)
    hierarchy_path: tuple[str, ...] = ()
    #: ``item_path`` of the block that carries this record's objective
    #: text, so the unit's locator can name exact character offsets.
    text_item_path: str | None = None


@dataclass(frozen=True)
class OcrNeed:
    """A page the parser could not read as text. The pipeline turns it
    into an ``OcrHookRecord`` (detector ``none``) and a review-queue row;
    no OCR engine is invoked here."""

    page: int | None
    reason: str


@dataclass
class ParsedDocument:
    parser: ParserIdentity
    media_type: str
    blocks: list[ParsedBlock] = field(default_factory=list)
    structured_records: list[StructuredRecord] = field(default_factory=list)
    asset_refs: list[AssetRef] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    ocr_needs: list[OcrNeed] = field(default_factory=list)
    page_count: int | None = None
    title: str | None = None


@dataclass(frozen=True)
class ParserSpec:
    """A registered parser: its identity and its pure parse function."""

    identity: ParserIdentity
    parse_fn: Callable[[bytes, Mapping[str, Any]], ParsedDocument]
    #: Hints applied under the caller's (e.g. a tab delimiter for TSV).
    default_hints: Mapping[str, Any] = field(default_factory=dict)

    def parse(self, data: bytes, hints: Mapping[str, Any]) -> ParsedDocument:
        merged: dict[str, Any] = {**dict(self.default_hints), **dict(hints)}
        return self.parse_fn(data, merged)


def safe_reference(url: str) -> str:
    """scheme://host/path (or a bare relative path). Query strings and
    fragments are dropped so a presigned URL or ``?token=`` is never
    recorded; userinfo is dropped for the same reason."""
    parts = urlsplit(url.strip())
    host = parts.hostname or ""
    if parts.port:
        host = f"{host}:{parts.port}"
    return urlunsplit((parts.scheme, host, parts.path, "", ""))


#: Field aliases shared by the structured parsers (JSON / XML / CSV).
#: Matching is case-insensitive after stripping spaces, hyphens and
#: underscores, so ``statement_code``, ``StatementCode`` and
#: ``statement code`` all reach the same target.
DEFAULT_FIELD_ALIASES: dict[str, tuple[str, ...]] = {
    "code": ("code", "id", "identifier", "statementcode", "notation", "humancodingscheme"),
    "description": ("description", "statement", "text", "objective", "fulldescription"),
    "label": ("label", "title", "name", "shortdescription"),
    "grade": ("grade", "gradelevel", "grades", "phase", "keystage", "year", "educationlevel"),
    "subject": ("subject", "domain", "discipline", "learningarea"),
    "strand": ("strand", "cluster", "topic", "area", "substrand"),
    "parent": ("parent", "parentcode", "parentid", "isChildOf".lower()),
    "notes": ("notes", "note", "clarification", "comments", "comment", "examplenote"),
    "effectiveFrom": ("effectivefrom", "validfrom", "adoptedon", "adopted", "effective"),
    "effectiveUntil": ("effectiveuntil", "validuntil", "retiredon", "retired", "expires"),
    "crossReferences": (
        "crossreferences",
        "related",
        "relatedstandards",
        "alignments",
        "references",
        "seealso",
    ),
    "children": ("children", "items", "substandards", "statements", "nodes"),
}


def normalize_key(name: str) -> str:
    return "".join(ch for ch in name.lower() if ch.isalnum())


def field_map(hints: Mapping[str, Any]) -> dict[str, tuple[str, ...]]:
    """Alias table with the caller's ``fieldMap`` hints layered on top."""
    table = {k: tuple(normalize_key(a) for a in v) for k, v in DEFAULT_FIELD_ALIASES.items()}
    override = hints.get("fieldMap") if isinstance(hints, Mapping) else None
    if isinstance(override, Mapping):
        for target, names in override.items():
            if target not in table:
                raise ParseRefused([f"fieldMap:unknown-target:{target}"])
            aliases = [names] if isinstance(names, str) else list(names)
            table[target] = tuple(normalize_key(str(n)) for n in aliases) + table[target]
    return table


def as_text(value: Any) -> str | None:
    """A scalar or list-of-scalars as text; None for absent/empty."""
    if value is None:
        return None
    if isinstance(value, (list, tuple)):
        parts = [p for p in (as_text(v) for v in value) if p]
        return " | ".join(parts) if parts else None
    if isinstance(value, dict):
        return None
    text = str(value).strip()
    return text or None


def cross_references(value: Any) -> list[dict[str, Any]]:
    """Official cross-references as the source states them."""
    out: list[dict[str, Any]] = []
    if value is None:
        return out
    items = value if isinstance(value, (list, tuple)) else [value]
    for item in items:
        if isinstance(item, dict):
            code = as_text(
                item.get("code")
                or item.get("targetCode")
                or item.get("id")
                or item.get("identifier")
            )
            if not code:
                continue
            out.append(
                {
                    "targetCode": code,
                    "targetAuthorityId": as_text(
                        item.get("authority") or item.get("authorityId") or item.get("framework")
                    ),
                    "relation": as_text(item.get("relation") or item.get("type")) or "official",
                    "note": as_text(item.get("note") or item.get("description")),
                }
            )
        else:
            code = as_text(item)
            if code:
                out.append(
                    {
                        "targetCode": code,
                        "targetAuthorityId": None,
                        "relation": "official",
                        "note": None,
                    }
                )
    return out


def build_hierarchy(records: list[StructuredRecord]) -> None:
    """Fill ``hierarchy_path`` from the parent chain the source stated.

    A parent code that names no record in the document is still kept in
    the path (the source said it); cycles are cut at the first repeat and
    reported through the path itself (a code appears twice).
    """
    by_code: dict[str, StructuredRecord] = {}
    for record in records:
        by_code.setdefault(record.code, record)
    for record in records:
        chain = [record.code]
        seen = {record.code}
        parent = record.parent_code
        while parent:
            chain.append(parent)
            if parent in seen:
                break
            seen.add(parent)
            node = by_code.get(parent)
            parent = node.parent_code if node else None
        record.hierarchy_path = tuple(reversed(chain))
