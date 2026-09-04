"""CSV / TSV standards parser (CC-25).

Header row required; columns are matched through the shared alias table
(``hints["fieldMap"]`` adds source-specific names). No code column or no
description column ⇒ refused. Each data row is one record located as
``row:N`` (1-based file row; the header is row 1). Hierarchy comes only
from a stated parent column. Blank rows are reported, not silently
dropped.
"""

from __future__ import annotations

import csv
import io
from collections.abc import Mapping
from typing import Any

from ..schemas import ParserIdentity
from .base import (
    ParsedBlock,
    ParsedDocument,
    ParseRefused,
    ParserSpec,
    StructuredRecord,
    as_text,
    build_hierarchy,
    cross_references,
    field_map,
    normalize_key,
)
from .text_parser import decode

PARSER = ParserIdentity("csv-standards", "1.0.0")

MAX_FIELD_CHARS = 1_000_000


def _columns(header: list[str], aliases: dict[str, tuple[str, ...]]) -> dict[str, int]:
    normalized = [normalize_key(h) for h in header]
    out: dict[str, int] = {}
    for target, names in aliases.items():
        for alias in names:
            if alias in normalized:
                out[target] = normalized.index(alias)
                break
    return out


def parse(data: bytes, hints: Mapping[str, Any]) -> ParsedDocument:
    text = decode(data, {"encoding": hints.get("encoding", "utf-8")})
    delimiter = str(hints.get("delimiter", ","))
    if len(delimiter) != 1:
        raise ParseRefused([f"delimiter:not-one-character:{delimiter!r}"])
    csv.field_size_limit(MAX_FIELD_CHARS)
    try:
        rows = list(csv.reader(io.StringIO(text), delimiter=delimiter))
    except csv.Error as exc:
        raise ParseRefused([f"invalid-csv:{exc}"]) from None
    if not rows or not any(cell.strip() for cell in rows[0]):
        raise ParseRefused(["missing-header-row"])
    aliases = field_map(hints)
    columns = _columns(rows[0], aliases)
    if "code" not in columns:
        raise ParseRefused(["no-code-column"])
    if "description" not in columns:
        raise ParseRefused(["no-description-column"])
    doc = ParsedDocument(PARSER, "text/csv")

    def cell(row: list[str], target: str) -> str | None:
        index = columns.get(target)
        if index is None or index >= len(row):
            return None
        return as_text(row[index])

    for number, row in enumerate(rows[1:], start=2):
        path = f"row:{number}"
        if not any(c.strip() for c in row):
            doc.warnings.append(f"blank-row:{path}")
            continue
        code = cell(row, "code")
        if code is None:
            doc.warnings.append(f"record-without-code:{path}")
            continue
        description = cell(row, "description") or ""
        refs_raw = cell(row, "crossReferences")
        refs = cross_references(
            [r.strip() for r in refs_raw.replace(";", "|").split("|") if r.strip()]
            if refs_raw
            else None
        )
        text_path = f"{path}/col:{columns['description'] + 1}"
        record = StructuredRecord(
            code=code,
            description=description,
            item_path=path,
            label=cell(row, "label"),
            grade=cell(row, "grade"),
            subject=cell(row, "subject"),
            strand=cell(row, "strand"),
            parent_code=cell(row, "parent"),
            notes=cell(row, "notes"),
            effective_from=cell(row, "effectiveFrom"),
            effective_until=cell(row, "effectiveUntil"),
            cross_references=refs,
            text_item_path=text_path,
        )
        doc.structured_records.append(record)
        doc.blocks.append(ParsedBlock("field", description or code, text_path, None))
        if record.notes and "notes" in columns:
            doc.blocks.append(
                ParsedBlock("field", record.notes, f"{path}/col:{columns['notes'] + 1}", None)
            )
    build_hierarchy(doc.structured_records)
    if not doc.structured_records:
        doc.warnings.append("no-coded-records")
    return doc


SPEC = ParserSpec(PARSER, parse)
TSV_SPEC = ParserSpec(PARSER, parse, {"delimiter": "\t"})
