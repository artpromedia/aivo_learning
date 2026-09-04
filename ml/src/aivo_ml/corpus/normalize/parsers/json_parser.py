"""JSON standards parser (CC-25).

Reads a list of standard objects (top-level list, or the list under
``hints["recordsPath"]`` — a JSON pointer — or the first of a small set of
conventional keys) and maps fields through the shared alias table. A
record's locator is its JSON pointer. Nested ``children`` lists are
walked with the enclosing code as parent; an explicit ``parent`` field
wins over nesting. A record without a code is REPORTED (warning with its
pointer) and skipped — never given a code. Grades, dates and strands are
taken only when the source states them.
"""

from __future__ import annotations

import json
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

PARSER = ParserIdentity("json-standards", "1.0.0")

MAX_DEPTH = 64
CONVENTIONAL_LIST_KEYS = ("standards", "items", "records", "data", "nodes", "statements")
METADATA_TEXT_KEYS = ("title", "description", "name", "subtitle", "summary", "notes")


def _pointer_segment(key: str) -> str:
    return key.replace("~", "~0").replace("/", "~1")


def _resolve_pointer(doc: Any, pointer: str) -> Any:
    if not pointer or pointer == "/":
        return doc
    if not pointer.startswith("/"):
        raise ParseRefused([f"recordsPath:not-a-json-pointer:{pointer}"])
    node = doc
    for raw in pointer[1:].split("/"):
        key = raw.replace("~1", "/").replace("~0", "~")
        if isinstance(node, list):
            try:
                node = node[int(key)]
            except (ValueError, IndexError):
                raise ParseRefused([f"recordsPath:unresolvable:{pointer}"]) from None
        elif isinstance(node, dict) and key in node:
            node = node[key]
        else:
            raise ParseRefused([f"recordsPath:unresolvable:{pointer}"])
    return node


def _locate_records(doc: Any, hints: Mapping[str, Any]) -> tuple[list[Any], str]:
    pointer = hints.get("recordsPath")
    if isinstance(pointer, str):
        node = _resolve_pointer(doc, pointer)
        if not isinstance(node, list):
            raise ParseRefused([f"recordsPath:not-a-list:{pointer}"])
        return node, pointer.rstrip("/")
    if isinstance(doc, list):
        return doc, ""
    if isinstance(doc, dict):
        for key in CONVENTIONAL_LIST_KEYS:
            if isinstance(doc.get(key), list):
                return doc[key], f"/{_pointer_segment(key)}"
        if any(normalize_key(k) == "code" for k in doc):
            return [doc], ""
    raise ParseRefused(["no-records-list: give hints.recordsPath (JSON pointer)"])


class _Walker:
    def __init__(self, aliases: dict[str, tuple[str, ...]], doc: ParsedDocument) -> None:
        self.aliases = aliases
        self.doc = doc

    def _get(self, item: dict[str, Any], target: str) -> tuple[str | None, Any]:
        normalized = {normalize_key(k): k for k in item}
        for alias in self.aliases[target]:
            if alias in normalized:
                key = normalized[alias]
                return key, item[key]
        return None, None

    def walk(self, items: list[Any], pointer: str, parent_code: str | None, depth: int) -> None:
        if depth > MAX_DEPTH:
            raise ParseRefused([f"nesting-too-deep:{pointer}"])
        for index, item in enumerate(items):
            here = f"{pointer}/{index}"
            if not isinstance(item, dict):
                self.doc.warnings.append(f"not-an-object:{here}")
                continue
            code_key, code_value = self._get(item, "code")
            code = as_text(code_value)
            desc_key, desc_value = self._get(item, "description")
            description = as_text(desc_value) or ""
            _, children = self._get(item, "children")
            if code is None:
                self.doc.warnings.append(f"record-without-code:{here}")
                if isinstance(children, list):
                    self.walk(children, f"{here}/children", parent_code, depth + 1)
                continue
            _, explicit_parent = self._get(item, "parent")
            record = StructuredRecord(
                code=code,
                description=description,
                item_path=here,
                label=as_text(self._get(item, "label")[1]),
                grade=as_text(self._get(item, "grade")[1]),
                subject=as_text(self._get(item, "subject")[1]),
                strand=as_text(self._get(item, "strand")[1]),
                parent_code=as_text(explicit_parent) or parent_code,
                notes=as_text(self._get(item, "notes")[1]),
                effective_from=as_text(self._get(item, "effectiveFrom")[1]),
                effective_until=as_text(self._get(item, "effectiveUntil")[1]),
                cross_references=cross_references(self._get(item, "crossReferences")[1]),
            )
            text_path = f"{here}/{_pointer_segment(desc_key)}" if desc_key else here
            record.text_item_path = text_path
            self.doc.structured_records.append(record)
            block_text = description if description else code
            self.doc.blocks.append(ParsedBlock("field", block_text, text_path, None))
            if record.notes:
                self.doc.blocks.append(ParsedBlock("field", record.notes, f"{here}/notes", None))
            if isinstance(children, list):
                child_key = self._get(item, "children")[0] or "children"
                self.walk(children, f"{here}/{_pointer_segment(child_key)}", code, depth + 1)
            del code_key


def parse(data: bytes, hints: Mapping[str, Any]) -> ParsedDocument:
    try:
        document = json.loads(data.decode("utf-8"))
    except UnicodeDecodeError:
        raise ParseRefused(["undecodable:utf-8"]) from None
    except json.JSONDecodeError as exc:
        raise ParseRefused([f"invalid-json:line-{exc.lineno}-col-{exc.colno}"]) from None
    doc = ParsedDocument(PARSER, "application/json")
    aliases = field_map(hints)
    if isinstance(document, dict):
        for key in METADATA_TEXT_KEYS:
            value = document.get(key)
            if isinstance(value, str) and value.strip():
                doc.blocks.append(
                    ParsedBlock("field", value.strip(), f"/{_pointer_segment(key)}", None)
                )
                if key in ("title", "name") and doc.title is None:
                    doc.title = value.strip()
    records, pointer = _locate_records(document, hints)
    _Walker(aliases, doc).walk(records, pointer, None, 0)
    build_hierarchy(doc.structured_records)
    if not doc.structured_records:
        doc.warnings.append("no-coded-records")
    return doc


SPEC = ParserSpec(PARSER, parse)
